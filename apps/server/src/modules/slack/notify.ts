import { redis } from "../../lib/redis";
import { getSlackIntegration, sendSlackMessage } from "./slack.service";

export interface RateLimitHit {
  userId: string;
  senderEmail: string;
  limit: number;
  windowStartMs: number;
  nextSlotMs: number;
}

// Called by the worker the moment a sender's window is full and an email is pushed later.
// Not connected => silently nothing (no crash). Connected later => works on the next hit,
// because the integration is looked up from Postgres at call time (no redeploy needed).
export async function notifyRateLimitHit(hit: RateLimitHit) {
  if (!(await getSlackIntegration(hit.userId))) return;

  // One message per sender per window, even if hundreds of jobs spill over at once.
  const key = `slack:ratelimit:${hit.senderEmail}:${hit.windowStartMs}`;
  if ((await redis.set(key, "1", "EX", 7200, "NX")) !== "OK") return;

  const next = Math.floor(hit.nextSlotMs / 1000);
  const text =
    `:warning: *Email rate limit reached*\n` +
    `Sender \`${hit.senderEmail}\` hit its limit of ${hit.limit} emails per window. ` +
    `Remaining emails are rescheduled (not dropped), next send at ` +
    `<!date^${next}^{date_short_pretty} {time_secs}|${new Date(hit.nextSlotMs).toISOString()}>.`;
  try {
    await sendSlackMessage(hit.userId, text);
  } catch (err) {
    await redis.del(key); // let the next spill-over try again
    throw err;
  }
}
