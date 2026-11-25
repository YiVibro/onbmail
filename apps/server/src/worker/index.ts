import { Worker } from "bullmq";
import { env } from "../lib/env";
import { prisma } from "../lib/prisma";
import { createRedis } from "../lib/redis";
import { INDEX_QUEUE, indexQueue } from "../queue/indexQueue";
import { EMAIL_QUEUE, emailQueue } from "../queue/queue";
import { reconcile } from "../queue/reconciler";
import { indexEmailById } from "../modules/search/search.service";
import { processEmailJob } from "./processor";

const worker = new Worker(EMAIL_QUEUE, processEmailJob, {
  connection: createRedis(),
  concurrency: env.WORKER_CONCURRENCY,
});

// Separate worker + queue for search indexing, so Elasticsearch trouble never affects sending.
const indexWorker = new Worker(INDEX_QUEUE, (job) => indexEmailById(job.data.emailJobId), {
  connection: createRedis(),
  concurrency: 5,
});
indexWorker.on("failed", (job, err) => console.warn(`[index] job ${job?.id} failed: ${err.message}`));
indexWorker.on("error", (err) => console.error("[index] error", err));

worker.on("failed", (job, err) => console.warn(`[worker] job ${job?.id} failed: ${err.message}`));
worker.on("error", (err) => console.error("[worker] error", err));

async function start() {
  console.log(`Worker started (concurrency=${env.WORKER_CONCURRENCY})`);
  await reconcile({ full: true }); // restart safety: make sure every SCHEDULED row is in Redis
  setInterval(() => reconcile({ full: false }).catch((e) => console.error("[reconcile]", e)), 60_000);
}
start().catch((e) => {
  console.error(e);
  process.exit(1);
});

async function shutdown() {
  console.log("Shutting down worker...");
  await worker.close(); // waits for in-flight jobs
  await indexWorker.close();
  await emailQueue.close();
  await indexQueue.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
