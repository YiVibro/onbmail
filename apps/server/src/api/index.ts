import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { env } from "../lib/env";
import { prisma } from "../lib/prisma";
import { redis } from "../lib/redis";
import multer from "multer";
import { requireAuth } from "../middleware/requireAuth";
import { BULL_BOARD_PATH, createBullBoardRouter, requireAdmin } from "../modules/admin/bullboard";
import { authRouter } from "../modules/auth/auth.routes";
import { campaignsRouter } from "../modules/campaigns/campaigns.routes";
import { csvRouter } from "../modules/csv/csv.routes";
import { devRouter } from "../modules/dev/dev.routes";
import { emailsRouter } from "../modules/emails/emails.routes";
import { slackRouter } from "../modules/slack/slack.routes";
import { searchRouter } from "../modules/search/search.routes";
import { sendersRouter } from "../modules/senders/senders.routes";

const app = express();
app.use(cors({ origin: env.WEB_URL, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/health", async (_req, res) => {
  const checks = { postgres: false, redis: false };
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.postgres = true;
  } catch {}
  try {
    checks.redis = (await redis.ping()) === "PONG";
  } catch {}
  const ok = checks.postgres && checks.redis;
  res.status(ok ? 200 : 503).json({ ok, checks });
});

// Non-sensitive limits, so the UI can show real placeholders and validate before submitting.
app.get("/api/config", (_req, res) => {
  res.json({
    minDelaySeconds: env.MIN_DELAY_SECONDS,
    maxHourlyLimit: env.MAX_EMAILS_PER_HOUR_PER_SENDER,
    windowSeconds: env.RATE_LIMIT_WINDOW_SECONDS,
  });
});

app.use(BULL_BOARD_PATH, requireAuth, requireAdmin, createBullBoardRouter());

app.use(authRouter);
app.use(sendersRouter);
app.use(csvRouter);
app.use(campaignsRouter);
app.use(emailsRouter);
app.use(slackRouter);
app.use(searchRouter);
if (env.NODE_ENV !== "production") app.use(devRouter);

// Central error handler: log details server-side, never leak them to the client.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(env.PORT, () => {
  console.log(`API listening on :${env.PORT}`);
});
