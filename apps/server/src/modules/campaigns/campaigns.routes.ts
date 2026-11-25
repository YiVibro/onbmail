import crypto from "node:crypto";
import { Router } from "express";
import sanitizeHtml from "sanitize-html";
import { z } from "zod";
import { asyncHandler } from "../../lib/asyncHandler";
import { env } from "../../lib/env";
import { prisma } from "../../lib/prisma";
import { requireAuth } from "../../middleware/requireAuth";
import { reindexSoon } from "../../queue/indexQueue";
import { enqueueJobs } from "../../queue/queue";
import { MAX_RECIPIENTS } from "../csv/extract";

export const campaignsRouter = Router();

const bodySchema = z.object({
  senderId: z.string().min(1),
  subject: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((s) => !/[\r\n]/.test(s), "Subject must be a single line"), // header-injection guard
  bodyHtml: z.string().min(1).max(200_000),
  recipients: z.array(z.string()).min(1).max(MAX_RECIPIENTS),
  startAt: z.coerce.date().optional(),
  delaySeconds: z.number().int().min(0).max(3600).optional(),
  hourlyLimit: z.number().int().min(1).optional(),
});

const emailSchema = z.string().email().max(254);

function cleanHtml(html: string) {
  return sanitizeHtml(html, {
    allowedAttributes: { ...sanitizeHtml.defaults.allowedAttributes, "*": ["style"] },
    allowedStyles: { "*": { "text-align": [/^(left|right|center|justify)$/] } },
  });
}

function htmlToText(html: string) {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

campaignsRouter.post(
  "/api/campaigns",
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid request", details: parsed.error.flatten() });
    const body = parsed.data;
    const userId = req.userId!;

    const sender = await prisma.sender.findFirst({ where: { id: body.senderId, userId, isActive: true } });
    if (!sender) return res.status(400).json({ error: "Sender not found or inactive" });

    // Never trust the client's list: re-validate, lowercase, de-duplicate.
    const recipients = [...new Set(body.recipients.map((r) => r.trim().toLowerCase()))].filter(
      (r) => emailSchema.safeParse(r).success,
    );
    if (recipients.length === 0) return res.status(400).json({ error: "No valid recipients" });

    // Env values are platform guard-rails: you can be slower/lower than them, never faster/higher.
    const delaySeconds = Math.max(body.delaySeconds ?? env.MIN_DELAY_SECONDS, env.MIN_DELAY_SECONDS);
    const hourlyLimit = Math.min(body.hourlyLimit ?? env.MAX_EMAILS_PER_HOUR_PER_SENDER, env.MAX_EMAILS_PER_HOUR_PER_SENDER);
    const startAt = body.startAt && body.startAt.getTime() > Date.now() ? body.startAt : new Date();

    const bodyHtml = cleanHtml(body.bodyHtml);
    const bodyText = htmlToText(bodyHtml);

    const campaignId = crypto.randomUUID();
    // Initial plan only: spread sends by the configured delay. The worker's rate limiter
    // (next phase) is what actually enforces delay + hourly limits across workers.
    const rows = recipients.map((toEmail, sequence) => ({
      id: crypto.randomUUID(),
      campaignId,
      userId,
      senderId: sender.id,
      toEmail,
      sequence,
      scheduledAt: new Date(startAt.getTime() + sequence * delaySeconds * 1000),
    }));

    // 1) Commit to Postgres first (truth) ...
    await prisma.$transaction([
      prisma.campaign.create({
        data: {
          id: campaignId,
          userId,
          senderId: sender.id,
          subject: body.subject,
          bodyHtml,
          bodyText,
          startAt,
          delaySeconds,
          hourlyLimit,
          totalRecipients: recipients.length,
        },
      }),
      prisma.emailJob.createMany({ data: rows }),
    ]);

    // 2) ... then enqueue. If this fails the rows stay SCHEDULED with enqueuedAt=null
    // and the reconciler enqueues them, so nothing is lost.
    let enqueued = true;
    try {
      await enqueueJobs(rows.map((r) => ({ id: r.id, scheduledAt: r.scheduledAt })));
    } catch (err) {
      enqueued = false;
      console.error("Enqueue failed; reconciler will retry", err);
    }

    await reindexSoon(...rows.map((r) => r.id));

    res.status(201).json({ id: campaignId, totalRecipients: recipients.length, delaySeconds, hourlyLimit, startAt, enqueued });
  }),
);
