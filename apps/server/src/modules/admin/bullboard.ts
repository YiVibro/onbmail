import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { asyncHandler } from "../../lib/asyncHandler";
import { env } from "../../lib/env";
import { prisma } from "../../lib/prisma";
import { indexQueue } from "../../queue/indexQueue";
import { emailQueue } from "../../queue/queue";

export const BULL_BOARD_PATH = "/admin/queues";

// Live queue dashboard (waiting / delayed / active / failed jobs, per queue).
export function createBullBoardRouter() {
  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath(BULL_BOARD_PATH);
  createBullBoard({
    queues: [new BullMQAdapter(emailQueue), new BullMQAdapter(indexQueue)],
    serverAdapter,
  });
  return serverAdapter.getRouter();
}

// The board shows every user's jobs, so it is not open to all logged-in users in production.
export const requireAdmin = asyncHandler(async (req, res, next) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { email: true } });
  const admins = env.ADMIN_EMAILS.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  const allowed = admins.length > 0 ? admins.includes(user?.email.toLowerCase() ?? "") : env.NODE_ENV !== "production";
  if (!allowed) return res.status(403).json({ error: "Forbidden" });
  next();
});
