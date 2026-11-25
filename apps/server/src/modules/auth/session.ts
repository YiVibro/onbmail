import type { CookieOptions, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../../lib/env";

export const SESSION_COOKIE = "sid";
export const OAUTH_TX_COOKIE = "oauth_tx";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const baseCookie: CookieOptions = {
  httpOnly: true,
  sameSite: "lax", // blocks cross-site POSTs carrying the cookie (basic CSRF protection)
  secure: env.NODE_ENV === "production",
  path: "/",
};

export function signSession(userId: string): string {
  return jwt.sign({ sub: userId }, env.SESSION_SECRET, { expiresIn: SESSION_TTL_SECONDS });
}

export function verifySession(token: string): string | null {
  try {
    const payload = jwt.verify(token, env.SESSION_SECRET);
    return typeof payload === "object" && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, userId: string) {
  res.cookie(SESSION_COOKIE, signSession(userId), { ...baseCookie, maxAge: SESSION_TTL_SECONDS * 1000 });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, baseCookie);
}

// Short-lived cookie carrying the OAuth state + PKCE verifier between redirect and callback.
export function setOAuthTx(res: Response, state: string, codeVerifier: string) {
  const token = jwt.sign({ state, codeVerifier }, env.SESSION_SECRET, { expiresIn: 600 });
  res.cookie(OAUTH_TX_COOKIE, token, { ...baseCookie, maxAge: 600_000 });
}

export function readOAuthTx(token: string | undefined): { state: string; codeVerifier: string } | null {
  if (!token) return null;
  try {
    const p = jwt.verify(token, env.SESSION_SECRET) as { state?: string; codeVerifier?: string };
    return p.state && p.codeVerifier ? { state: p.state, codeVerifier: p.codeVerifier } : null;
  } catch {
    return null;
  }
}

export function clearOAuthTx(res: Response) {
  res.clearCookie(OAUTH_TX_COOKIE, baseCookie);
}
