import { afterAll, describe, expect, it } from "vitest";
import { redis } from "../lib/redis";
import { reserveSlot } from "./rateLimiter";

// Integration test: needs the Redis from `docker compose up -d redis`.
const WINDOW_MS = 10_000; // matches RATE_LIMIT_WINDOW_SECONDS in vitest.config.ts
const run = Date.now();
const senders: string[] = [];
const newSender = (name: string) => {
  const id = `test-${run}-${name}`;
  senders.push(id);
  return id;
};
const byWindow = (slots: number[]) =>
  slots.reduce<Record<number, number>>((acc, s) => {
    const w = Math.floor(s / WINDOW_MS);
    acc[w] = (acc[w] ?? 0) + 1;
    return acc;
  }, {});

afterAll(async () => {
  await Promise.all(senders.map((id) => redis.del(`rl:next:${id}`)));
  await redis.quit();
});

describe("reserveSlot (Redis Lua slot allocator)", () => {
  it("spaces sends by at least the minimum delay", async () => {
    const id = newSender("delay");
    const slots: number[] = [];
    for (let i = 0; i < 4; i++) slots.push((await reserveSlot(id, 2, 1000)).slotMs);
    for (let i = 1; i < slots.length; i++) expect(slots[i] - slots[i - 1]).toBeGreaterThanOrEqual(2000);
  });

  it("never gives out more than the limit per window and reports the overflow", async () => {
    const id = newSender("limit");
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await reserveSlot(id, 0, 2)); // 5 > 2 per window
    const slots = results.map((r) => r.slotMs);

    for (const count of Object.values(byWindow(slots))) expect(count).toBeLessThanOrEqual(2);
    const spilled = results.filter((r) => r.spilledFromWindowMs !== null);
    expect(spilled.length).toBeGreaterThan(0);
    // an overflowing email is moved to the START of a later window, never dropped
    for (const r of spilled) expect(r.slotMs % WINDOW_MS).toBe(0);
  });

  it("keeps order: slots never go backwards", async () => {
    const id = newSender("order");
    const slots: number[] = [];
    for (let i = 0; i < 6; i++) slots.push((await reserveSlot(id, 1, 2)).slotMs);
    expect([...slots].sort((a, b) => a - b)).toEqual(slots);
  });

  it("is safe under concurrency (20 simultaneous callers, limit 5)", async () => {
    const id = newSender("concurrent");
    const results = await Promise.all(Array.from({ length: 20 }, () => reserveSlot(id, 0, 5)));
    for (const count of Object.values(byWindow(results.map((r) => r.slotMs)))) {
      expect(count).toBeLessThanOrEqual(5);
    }
  });

  it("keeps senders independent", async () => {
    const slow = newSender("slow");
    const other = newSender("other");
    for (let i = 0; i < 3; i++) await reserveSlot(slow, 3600, 1000); // pushes slow's chain far ahead
    const r = await reserveSlot(other, 2, 1000);
    expect(r.slotMs - Date.now()).toBeLessThan(2000);
  });
});
