import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

// Load the repo-root .env when running from apps/server.
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  WEB_URL: z.string().url(),
  API_URL: z.string().url(),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  ELASTICSEARCH_URL: z.string().url(),

  SESSION_SECRET: z.string().min(16),
  // 32 bytes as 64 hex chars, used for AES-256-GCM
  ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, "must be 64 hex chars"),

  // Optional until the auth / Slack phases need them (checked at point of use).
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  SLACK_CLIENT_ID: z.string().optional(),
  SLACK_CLIENT_SECRET: z.string().optional(),
  SLACK_REDIRECT_URI: z.string().optional(),

  // Comma-separated emails allowed to open /admin/queues. Empty = any logged-in user in development, nobody in production.
  ADMIN_EMAILS: z.string().default(""),

  WORKER_CONCURRENCY: z.coerce.number().int().min(1).default(5),
  MIN_DELAY_SECONDS: z.coerce.number().int().min(0).default(2),
  MAX_EMAILS_PER_HOUR_PER_SENDER: z.coerce.number().int().min(1).default(200),
  // Length of the rate-limit window. 3600 = hourly (production). Lower it (e.g. 120) to demo spill-over quickly.
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(10).default(3600),
  SENDING_LEASE_SECONDS: z.coerce.number().int().min(10).default(120),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
