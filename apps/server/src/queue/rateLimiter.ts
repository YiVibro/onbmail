import { env } from "../lib/env";
import { redis } from "../lib/redis";

// Slot allocator: one atomic Lua script per send decides WHEN this email may go out.
//
// Two rules, both per sender, shared by every worker/instance via Redis:
//   1) min delay      - slots are chained: next slot >= previous slot + minDelay
//   2) hourly limit   - at most `limit` slots per fixed window (clock-aligned)
// If the slot lands in a full window, it is pushed to the start of the next window that has
// room. Because slots are handed out in the order jobs ask for them, order is preserved as much
// as concurrency allows. Redis TIME is used so worker clock skew is irrelevant.
const LUA = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local minDelay = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local win = tonumber(ARGV[4])
local nextAt = tonumber(redis.call('GET', KEYS[1]) or '0')
local slot = math.max(now, nextAt)
local spilledFrom = 0
for i = 1, 1000 do
  local w = slot - (slot % win)
  local ckey = ARGV[1] .. w
  local c = tonumber(redis.call('GET', ckey) or '0')
  if c < limit then
    redis.call('INCR', ckey)
    redis.call('PEXPIRE', ckey, (slot - now) + 2 * win)
    redis.call('SET', KEYS[1], slot + minDelay, 'PX', (slot - now) + minDelay + 3600000)
    return {slot, spilledFrom}
  end
  if spilledFrom == 0 then spilledFrom = w end
  slot = w + win
end
return redis.error_reply('no capacity found')
`;

export interface Reservation {
  slotMs: number; // when the email may be sent
  spilledFromWindowMs: number | null; // set when the current window was full (limit reached)
}

export async function reserveSlot(senderId: string, minDelaySeconds: number, hourlyLimit: number): Promise<Reservation> {
  const [slotMs, spilled] = (await redis.eval(
    LUA,
    1,
    `rl:next:${senderId}`,
    `rl:count:${senderId}:`,
    minDelaySeconds * 1000,
    hourlyLimit,
    env.RATE_LIMIT_WINDOW_SECONDS * 1000,
  )) as [number, number];
  return { slotMs, spilledFromWindowMs: spilled > 0 ? spilled : null };
}
