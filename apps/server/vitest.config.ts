import { defineConfig } from "vitest/config";

// Tests run against throw-away config. The rate limiter tests use the real Redis from
// docker-compose, with a 10-second window so they run fast.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    testTimeout: 15_000,
    env: {
      NODE_ENV: "test",
      WEB_URL: "http://localhost:5173",
      API_URL: "http://localhost:4000",
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      REDIS_URL: process.env.REDIS_URL ?? "redis://localhost:6379",
      ELASTICSEARCH_URL: "http://localhost:9200",
      SESSION_SECRET: "test-session-secret-0123456789",
      ENCRYPTION_KEY: "a".repeat(64),
      RATE_LIMIT_WINDOW_SECONDS: "10",
    },
  },
});
