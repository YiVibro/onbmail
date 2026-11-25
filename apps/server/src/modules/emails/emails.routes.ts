import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../lib/asyncHandler";
import { prisma } from "../../lib/prisma";
import { requireAuth } from "../../middleware/requireAuth";
import { reindexSoon } from "../../queue/indexQueue";
import { emailQueue } from "../../queue/queue";

export const emailsRouter = Router();
emailsRouter.use("/api/emails", requireAuth);

const GROUPS = {
  scheduled: ["SCHEDULED", "SENDING"],
  sent: ["SENT", "FAILED"],
} as const;

const listSchema = z.object({
  status: z.enum(["scheduled", "sent"]),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

emailsRouter.get(
  "/api/emails",
  asyncHandler(async (req, res) => {
    const q = listSchema.safeParse(req.query);
    if (!q.success) return res.status(400).json({ error: "Invalid query" });
    const { status, page, pageSize } = q.data;
    const where = { userId: req.userId!, status: { in: [...GROUPS[status]] } };

    const [total, rows] = await Promise.all([
      prisma.emailJob.count({ where }),
      prisma.emailJob.findMany({
        where,
        orderBy: status === "scheduled" ? { scheduledAt: "asc" } : { updatedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          toEmail: true,
          status: true,
          scheduledAt: true,
          sentAt: true,
          previewUrl: true,
          lastError: true,
          campaign: { select: { subject: true, bodyText: true } },
        },
      }),
    ]);

    res.json({
      total,
      page,
      pageSize,
      items: rows.map(({ campaign, ...r }) => ({
        ...r,
        subject: campaign.subject,
        preview: campaign.bodyText.slice(0, 120),
      })),
    });
  }),
);

// Sidebar badges (Scheduled N / Sent N)
emailsRouter.get(
  "/api/emails/counts",
  asyncHandler(async (req, res) => {
    const grouped = await prisma.emailJob.groupBy({
      by: ["status"],
      where: { userId: req.userId! },
      _count: { _all: true },
    });
    const n = (s: string) => grouped.find((g) => g.status === s)?._count._all ?? 0;
    res.json({
      scheduled: n("SCHEDULED") + n("SENDING"),
      sent: n("SENT") + n("FAILED"),
    });
  }),
);

emailsRouter.get(
  "/api/emails/:id",
  asyncHandler(async (req, res) => {
    const email = await prisma.emailJob.findFirst({
      where: { id: req.params.id, userId: req.userId! }, // ownership enforced in the query
      select: {
        id: true,
        toEmail: true,
        status: true,
        scheduledAt: true,
        sentAt: true,
        previewUrl: true,
        lastError: true,
        attempts: true,
        campaign: { select: { subject: true, bodyHtml: true } },
        sender: { select: { name: true, fromEmail: true } },
      },
    });
    if (!email) return res.status(404).json({ error: "Not found" });
    res.json(email);
  }),
);

emailsRouter.post(
  "/api/emails/:id/cancel",
  asyncHandler(async (req, res) => {
    // Only a still-SCHEDULED email can be cancelled. The CAS update means a worker that
    // already claimed it (SENDING) wins the race, and we report that honestly.
    const result = await prisma.emailJob.updateMany({
      where: { id: req.params.id, userId: req.userId!, status: "SCHEDULED" },
      data: { status: "CANCELLED" },
    });
    if (result.count === 0) return res.status(409).json({ error: "Email can no longer be cancelled" });
    await emailQueue.remove(req.params.id).catch(() => {}); // best effort; worker also skips non-SCHEDULED rows
    await reindexSoon(req.params.id);
    res.json({ ok: true });
  }),
);
