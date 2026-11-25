import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../../middleware/requireAuth";
import { MAX_RECIPIENTS, extractEmails } from "./extract";

export const csvRouter = Router();

// In-memory is fine at a 2 MB cap and avoids temp files on disk.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

csvRouter.post("/api/csv/preview", requireAuth, upload.single("file"), (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: "Upload a file in the 'file' field" });
  if (!/\.(csv|txt)$/i.test(file.originalname)) {
    return res.status(400).json({ error: "Only .csv and .txt files are supported" });
  }
  const result = extractEmails(file.buffer.toString("utf8"));
  if (result.emails.length > MAX_RECIPIENTS) {
    return res.status(400).json({ error: `Too many recipients (max ${MAX_RECIPIENTS})` });
  }
  res.json({ count: result.emails.length, ...result });
});
