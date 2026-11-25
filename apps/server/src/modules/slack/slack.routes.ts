import crypto from "node:crypto";
import { Router } from "express";
import jwt from "jsonwebtoken";
import { asyncHandler } from "../../lib/asyncHandler";
import { env } from "../../lib/env";
import { requireAuth } from "../../middleware/requireAuth";
import { disconnectSlack, getSlackIntegration, saveSlackIntegration, sendSlackMessage } from "./slack.service";

export const slackRouter = Router();

const TX_COOKIE = "slack_tx";
const cookieOpts = { httpOnly: true, sameSite: "lax", secure: env.NODE_ENV === "production", path: "/" } as const;

function slackConfig() {
  const { SLACK_CLIENT_ID, SLACK_CLIENT_SECRET, SLACK_REDIRECT_URI } = env;
  if (!SLACK_CLIENT_ID || !SLACK_CLIENT_SECRET || !SLACK_REDIRECT_URI) {
    throw new Error("Slack OAuth is not configured (SLACK_CLIENT_ID/SECRET/REDIRECT_URI)");
  }
  return { clientId: SLACK_CLIENT_ID, clientSecret: SLACK_CLIENT_SECRET, redirectUri: SLACK_REDIRECT_URI };
}

// 1) "Connect Slack": bind a random state to THIS logged-in user, then send them to Slack.
slackRouter.get(
  "/integrations/slack/install",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { clientId, redirectUri } = slackConfig();
    const state = crypto.randomBytes(24).toString("hex");
    res.cookie(TX_COOKIE, jwt.sign({ state, userId: req.userId }, env.SESSION_SECRET, { expiresIn: 600 }), {
      ...cookieOpts,
      maxAge: 600_000,
    });
    const url = new URL("https://slack.com/oauth/v2/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("scope", "incoming-webhook");
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", state);
    res.redirect(url.toString());
  }),
);

// 2) Slack sends the user back with ?code&state. Exchange the code for the webhook URL.
slackRouter.get(
  "/integrations/slack/callback",
  requireAuth,
  asyncHandler(async (req, res) => {
    const back = (result: string) => res.redirect(`${env.WEB_URL}/?slack=${encodeURIComponent(result)}`);
    const code = typeof req.query.code === "string" ? req.query.code : null;
    const state = typeof req.query.state === "string" ? req.query.state : null;

    let tx: { state?: string; userId?: string } = {};
    try {
      tx = jwt.verify(req.cookies?.[TX_COOKIE] ?? "", env.SESSION_SECRET) as typeof tx;
    } catch {}
    res.clearCookie(TX_COOKIE, cookieOpts);

    if (req.query.error) return back("denied");
    // state must match AND belong to the currently logged-in user (stops cross-account linking)
    if (!code || !state || tx.state !== state || tx.userId !== req.userId) return back("invalid_state");

    const { clientId, clientSecret, redirectUri } = slackConfig();
    const resp = await fetch("https://slack.com/api/oauth.v2.access", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await resp.json()) as {
      ok: boolean;
      error?: string;
      team?: { name?: string };
      incoming_webhook?: { url?: string; channel?: string };
    };
    if (!data.ok || !data.incoming_webhook?.url) {
      console.error("Slack oauth failed:", data.error);
      return back("failed");
    }

    await saveSlackIntegration(req.userId!, {
      webhookUrl: data.incoming_webhook.url,
      channel: data.incoming_webhook.channel,
      teamName: data.team?.name,
    });
    back("connected");
  }),
);

slackRouter.get(
  "/api/integrations/slack",
  requireAuth,
  asyncHandler(async (req, res) => {
    const i = await getSlackIntegration(req.userId!);
    res.json(i ? { connected: true, channel: i.channel, teamName: i.teamName } : { connected: false });
  }),
);

slackRouter.delete(
  "/api/integrations/slack",
  requireAuth,
  asyncHandler(async (req, res) => {
    await disconnectSlack(req.userId!);
    res.status(204).end();
  }),
);

// Sends a real message right now, so the connection can be verified without a rate-limit hit.
slackRouter.post(
  "/api/integrations/slack/test",
  requireAuth,
  asyncHandler(async (req, res) => {
    try {
      await sendSlackMessage(req.userId!, ":white_check_mark: Slack is connected to the Email Scheduler.");
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  }),
);
