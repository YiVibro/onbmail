import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../lib/asyncHandler";
import { prisma } from "../../lib/prisma";
import { requireAuth } from "../../middleware/requireAuth";
import { DEFAULT_SENDER_COUNT, createEtherealSender, ensureDefaultSenders, listSenders } from "./senders.service";

export const sendersRouter = Router();
sendersRouter.use("/api/senders", requireAuth);

sendersRouter.get(
  "/api/senders",
  asyncHandler(async (req, res) => {
    let senders = await listSenders(req.userId!);
    if (senders.length < DEFAULT_SENDER_COUNT) {
      try {
        await ensureDefaultSenders(req.userId!);
        senders = await listSenders(req.userId!);
      } catch (err) {
        console.error("Ethereal provisioning failed", err);
        if (senders.length === 0) {
          return res.status(502).json({ error: "Could not create Ethereal sender accounts. Try again." });
        }
      }
    }
    res.json(senders);
  }),
);

sendersRouter.post(
  "/api/senders/ethereal",
  asyncHandler(async (req, res) => {
    const count = await prisma.sender.count({ where: { userId: req.userId! } });
    if (count >= 10) return res.status(400).json({ error: "Sender limit reached" });
    try {
      res.status(201).json(await createEtherealSender(req.userId!, `Ethereal Sender ${count + 1}`));
    } catch (err) {
      console.error("Ethereal provisioning failed", err);
      res.status(502).json({ error: "Could not create Ethereal sender account." });
    }
  }),
);

const patchSchema = z.object({ isActive: z.boolean() });

sendersRouter.patch(
  "/api/senders/:id",
  asyncHandler(async (req, res) => {
    const body = patchSchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "Invalid body" });
    // updateMany with userId in the filter = ownership check without a separate lookup
    const result = await prisma.sender.updateMany({
      where: { id: req.params.id, userId: req.userId! },
      data: { isActive: body.data.isActive },
    });
    if (result.count === 0) return res.status(404).json({ error: "Sender not found" });
    res.json({ ok: true });
  }),
);
