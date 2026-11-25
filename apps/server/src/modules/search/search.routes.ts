import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { searchEmails } from "./search.service";

export const searchRouter = Router();

const querySchema = z.object({
  q: z.string().max(200).optional(),
  status: z.enum(["scheduled", "sent"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

searchRouter.get(
  "/api/search",
  requireAuth,
  asyncHandler(async (req, res) => {
    const q = querySchema.safeParse(req.query);
    if (!q.success) return res.status(400).json({ error: "Invalid query" });
    try {
      res.json(await searchEmails({ userId: req.userId!, ...q.data }));
    } catch (err) {
      // Search is a convenience: if Elasticsearch is down, say so instead of crashing the API.
      console.error("Search failed", err);
      res.status(503).json({ error: "Search is temporarily unavailable" });
    }
  }),
);
