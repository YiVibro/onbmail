import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { enqueueJobs } from "./queue";

// Self-healing safety net, NOT the scheduler. BullMQ delayed jobs do the scheduling;
// this repairs the gaps between Postgres (truth) and Redis (queue):
//   - API crashed after the DB commit but before enqueueing  -> enqueuedAt is null
//   - Redis lost its data                                    -> job missing from the queue
//   - a worker died mid-send                                  -> lease expired while SENDING
// Re-adding an existing jobId is a no-op, so this can never create duplicates.
export async function reconcile(opts: { full: boolean }) {
  const recovered = await prisma.emailJob.updateMany({
    where: { status: "SENDING", leaseUntil: { lt: new Date() } },
    data: { status: "SCHEDULED", leaseUntil: null },
  });

  const where: Prisma.EmailJobWhereInput = opts.full
    ? { status: "SCHEDULED" }
    : { status: "SCHEDULED", OR: [{ enqueuedAt: null }, { scheduledAt: { lte: new Date() } }] };

  let cursor: string | undefined;
  let total = 0;
  for (;;) {
    const rows = await prisma.emailJob.findMany({
      where,
      orderBy: { id: "asc" },
      take: 500,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      select: { id: true, scheduledAt: true },
    });
    if (rows.length === 0) break;
    await enqueueJobs(rows);
    total += rows.length;
    cursor = rows[rows.length - 1].id;
  }
  if (recovered.count > 0 || (opts.full && total > 0)) {
    console.log(`[reconcile] recovered ${recovered.count} stuck jobs, checked ${total} scheduled jobs`);
  }
}
