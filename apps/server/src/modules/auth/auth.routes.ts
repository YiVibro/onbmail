import crypto from "node:crypto";
import { Router } from "express";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { asyncHandler } from "../../lib/asyncHandler";
import { env } from "../../lib/env";
import { prisma } from "../../lib/prisma";
import { requireAuth } from "../../middleware/requireAuth";
import { ensureDefaultSenders } from "../senders/senders.service";
import {
  OAUTH_TX_COOKIE,
  clearOAuthTx,
  clearSessionCookie,
  readOAuthTx,
  setOAuthTx,
  setSessionCookie,
} from "./session";

export const authRouter = Router();

function googleClient(): OAuth2Client {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } = env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) {
    throw new Error("Google OAuth is not configured (GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI)");
  }
  return new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI);
}

// 1) Send the user to Google. `state` defends against CSRF; PKCE defends against code interception.
authRouter.get(
  "/auth/google",
  asyncHandler(async (_req, res) => {
    const client = googleClient();
    const state = crypto.randomBytes(24).toString("hex");
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
    setOAuthTx(res, state, codeVerifier);
    const url = client.generateAuthUrl({
      access_type: "online",
      scope: ["openid", "email", "profile"],
      state,
      code_challenge: codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
      prompt: "select_account",
    });
    res.redirect(url);
  }),
);

// 2) Google sends the user back with ?code&state.
authRouter.get(
  "/auth/google/callback",
  asyncHandler(async (req, res) => {
    const fail = (reason: string) => res.redirect(`${env.WEB_URL}/login?error=${encodeURIComponent(reason)}`);

    if (req.query.error) return fail("access_denied");
    const code = typeof req.query.code === "string" ? req.query.code : null;
    const state = typeof req.query.state === "string" ? req.query.state : null;
    const tx = readOAuthTx(req.cookies?.[OAUTH_TX_COOKIE]);
    clearOAuthTx(res);

    if (!code || !state || !tx || state !== tx.state) {
      return fail("invalid_state");
    }

    const client = googleClient();
    const { tokens } = await client.getToken({ code, codeVerifier: tx.codeVerifier });
    if (!tokens.id_token) return fail("no_id_token");

    // Verifies signature, issuer, expiry and that the audience is OUR client id.
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: env.GOOGLE_CLIENT_ID });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email || !p.email_verified) return fail("unverified_email");

    const user = await prisma.user.upsert({
      where: { googleId: p.sub },
      create: { googleId: p.sub, email: p.email, name: p.name ?? p.email, avatarUrl: p.picture ?? null },
      update: { email: p.email, name: p.name ?? p.email, avatarUrl: p.picture ?? null },
    });

    // Best effort: login must not fail because Ethereal is unreachable (/api/senders retries).
    await ensureDefaultSenders(user.id).catch((e) => console.error("Default sender setup failed", e));

    setSessionCookie(res, user.id);
    res.redirect(env.WEB_URL);
  }),
);

authRouter.post("/auth/logout", (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get(
  "/api/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, email: true, name: true, avatarUrl: true },
    });
    if (!user) return res.status(401).json({ error: "Not authenticated" });
    res.json(user);
  }),
);
