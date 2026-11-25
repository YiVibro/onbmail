import { DelayedError, type Job } from "bullmq";
import nodemailer, { type Transporter } from "nodemailer";
import { decrypt } from "../lib/crypto";
import { env } from "../lib/env";
import { prisma } from "../lib/prisma";
import { notifyRateLimitHit } from "../modules/slack/notify";
import { reindexSoon } from "../queue/indexQueue";
import { MAX_ATTEMPTS } from "../queue/queue";
import { reserveSlot } from "../queue/rateLimiter";

const transporters = new Map<string, Transporter>();

function getTransporter(sender: { id: string; smtpHost: string; smtpPort: number; smtpUser: string; smtpPassEnc: string }) {
  let t = transporters.get(sender.id);
  if (!t) {
    t = nodemailer.createTransport({
      host: sender.smtpHost,
      port: sender.smtpPort,
      secure: sender.smtpPort === 465,
      auth: { user: sender.smtpUser, pass: decrypt(sender.smtpPassEnc) },
    });
    transporters.set(sender.id, t);
  }
  return t;
}

interface SmtpError extends Error {
  responseCode?: number;
  code?: string;
}

// 5xx replies and auth/envelope problems will not fix themselves; everything else may.
function isPermanent(err: SmtpError) {
  return (err.responseCode !== undefined && err.responseCode >= 500) || err.code === "EAUTH" || err.code === "EENVELOPE";
}

export async function processEmailJob(job: Job<{ emailJobId: string }>, token?: string) {
  const id = job.data.emailJobId;

  // ---- Step 1: throttle. Ask the Redis slot allocator WHEN this email may be sent. ----
  const pre = await prisma.emailJob.findUnique({
    where: { id },
    select: {
      status: true,
      slotReserved: true,
      userId: true,
      senderId: true,
      sender: { select: { fromEmail: true } },
      campaign: { select: { delaySeconds: true, hourlyLimit: true } },
    },
  });
  if (!pre) return { skipped: true };

  if (pre.status === "SCHEDULED" && !pre.slotReserved) {
    const r = await reserveSlot(pre.senderId, pre.campaign.delaySeconds, pre.campaign.hourlyLimit);
    // Persist the slot first; the CAS on status means a concurrent cancel wins cleanly.
    const saved = await prisma.emailJob.updateMany({
      where: { id, status: "SCHEDULED" },
      data: { slotReserved: true, scheduledAt: new Date(r.slotMs) },
    });
    if (saved.count === 0) return { skipped: true };
    await reindexSoon(id); // search/dashboard see the allocated send time

    if (r.spilledFromWindowMs !== null) {
      await notifyRateLimitHit({
        userId: pre.userId,
        senderEmail: pre.sender.fromEmail,
        limit: pre.campaign.hourlyLimit,
        windowStartMs: r.spilledFromWindowMs,
        nextSlotMs: r.slotMs,
      }).catch((e) => console.error("[notify] failed", e)); // a notification problem must never block sending
    }

    if (r.slotMs - Date.now() > 50) {
      // Not our turn yet: park the job until its slot. This frees the worker immediately,
      // so a full/slow sender never blocks other senders' jobs, and it does not count as a retry.
      await job.moveToDelayed(r.slotMs, token);
      throw new DelayedError();
    }
  }

  // ---- Step 2: claim + send ----
  const now = new Date();

  // Atomic claim (compare-and-set). Only one worker can flip SCHEDULED -> SENDING.
  // An expired SENDING lease is also claimable: that worker died.
  const claimed = await prisma.emailJob.updateMany({
    where: {
      id,
      OR: [{ status: "SCHEDULED" }, { status: "SENDING", leaseUntil: { lt: now } }],
    },
    data: {
      status: "SENDING",
      leaseUntil: new Date(now.getTime() + env.SENDING_LEASE_SECONDS * 1000),
      attempts: { increment: 1 },
    },
  });
  if (claimed.count === 0) return { skipped: true }; // already sent, cancelled, or owned by another worker

  const email = await prisma.emailJob.findUniqueOrThrow({
    where: { id },
    include: { campaign: true, sender: true },
  });

  if (!email.sender.isActive) {
    await prisma.emailJob.update({
      where: { id },
      data: { status: "FAILED", leaseUntil: null, lastError: "Sender is inactive" },
    });
    await reindexSoon(id);
    return { failed: true };
  }

  try {
    const info = await getTransporter(email.sender).sendMail({
      from: `"${email.sender.name}" <${email.sender.fromEmail}>`,
      to: email.toEmail,
      subject: email.campaign.subject,
      html: email.campaign.bodyHtml,
      text: email.campaign.bodyText,
      // Deterministic: if a crash causes a retry after a send that succeeded, the recipient's
      // client sees the same Message-ID and can de-duplicate. Narrows, not eliminates, the duplicate window.
      messageId: `<${email.id}@scheduler.local>`,
    });
    await prisma.emailJob.update({
      where: { id },
      data: {
        status: "SENT",
        sentAt: new Date(),
        leaseUntil: null,
        lastError: null,
        messageId: info.messageId,
        smtpResponse: String(info.response).slice(0, 500),
        previewUrl: nodemailer.getTestMessageUrl(info) || null,
      },
    });
    await reindexSoon(id);
    return { sent: true };
  } catch (e) {
    const err = e as SmtpError;
    const message = (err.message || "Unknown SMTP error").slice(0, 500);
    const finalAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? MAX_ATTEMPTS);

    if (isPermanent(err) || finalAttempt) {
      await prisma.emailJob.update({
        where: { id },
        data: { status: "FAILED", leaseUntil: null, lastError: message },
      });
      await reindexSoon(id);
      return { failed: true }; // don't throw: BullMQ must not retry a terminal failure
    }
    // Transient: back to SCHEDULED and let BullMQ retry with exponential backoff.
    await prisma.emailJob.update({
      where: { id },
      // slotReserved=false: the retry is another SMTP attempt, so it must pass the limiter again.
      data: { status: "SCHEDULED", leaseUntil: null, lastError: message, slotReserved: false },
    });
    throw err;
  }
}
