import { Queue } from "bullmq";
import { prisma } from "../lib/prisma";
import { createRedis } from "../lib/redis";

export const EMAIL_QUEUE = "email-send";
export const MAX_ATTEMPTS = 5;

export const emailQueue = new Queue(EMAIL_QUEUE, {
  connection: createRedis(),
  defaultJobOptions: {
    attempts: MAX_ATTEMPTS,
    backoff: { type: "exponential", delay: 30_000 },
    // Postgres is the source of truth for history. Removing finished jobs also frees the
    // jobId so the reconciler can re-add a job if it ever has to.
    removeOnComplete: true,
    removeOnFail: true,
  },
});

export interface EnqueueRow {
  id: string;
  scheduledAt: Date;
}

// jobId === EmailJob.id, so adding the same email twice is a no-op in BullMQ.
// That makes this function safe to call repeatedly (campaign creation, reconciler).
export async function enqueueJobs(rows: EnqueueRow[]) {
  const now = Date.now();
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    await emailQueue.addBulk(
      chunk.map((r) => ({
        name: "send",
        data: { emailJobId: r.id },
        opts: { jobId: r.id, delay: Math.max(0, r.scheduledAt.getTime() - now) },
      })),
    );
    await prisma.emailJob.updateMany({
      where: { id: { in: chunk.map((r) => r.id) } },
      data: { enqueuedAt: new Date() },
    });
  }
}
