import { Queue } from "bullmq";
import { createRedis } from "../lib/redis";

export const INDEX_QUEUE = "email-index";

// Indexing is its own queue so an Elasticsearch outage can never delay or fail an email send.
export const indexQueue = new Queue(INDEX_QUEUE, {
  connection: createRedis(),
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: true,
    removeOnFail: 100,
  },
});

export async function enqueueIndex(ids: string[]) {
  for (let i = 0; i < ids.length; i += 500) {
    await indexQueue.addBulk(
      ids.slice(i, i + 500).map((id) => ({ name: "index", data: { emailJobId: id } })),
    );
  }
}

// Fire-and-forget: a failure here is logged, never thrown into the send path.
// (`npm run search:reindex` repairs any gap.)
export async function reindexSoon(...ids: string[]) {
  try {
    await enqueueIndex(ids);
  } catch (err) {
    console.error("[index] enqueue failed", err);
  }
}
