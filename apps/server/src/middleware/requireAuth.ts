import type { NextFunction, Request, Response } from "express";
import { SESSION_COOKIE, verifySession } from "../modules/auth/session";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const userId = verifySession(req.cookies?.[SESSION_COOKIE] ?? "");
  if (!userId) return res.status(401).json({ error: "Not authenticated" });
  req.userId = userId;
  next();
}
