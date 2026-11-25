import { z } from "zod";

export const MAX_RECIPIENTS = 10_000;
const emailSchema = z.string().email().max(254);

export interface ExtractResult {
  emails: string[]; // valid, lowercased, de-duplicated, in first-seen order
  invalid: string[]; // tokens that contained "@" but failed validation
  duplicates: number;
}

// Works for CSV and plain text alike: split on anything that cannot be part of an address,
// keep tokens containing "@". Trade-off: no column awareness, but no header/format guessing either.
export function extractEmails(text: string): ExtractResult {
  const tokens = text.split(/[\s,;"'<>()\[\]{}|]+/).filter((t) => t.includes("@"));
  const seen = new Set<string>();
  const invalid: string[] = [];
  let duplicates = 0;

  for (const raw of tokens) {
    const token = raw.replace(/^[.:]+|[.:]+$/g, "").toLowerCase();
    if (!emailSchema.safeParse(token).success) {
      invalid.push(raw);
      continue;
    }
    if (seen.has(token)) duplicates++;
    else seen.add(token);
  }
  return { emails: [...seen], invalid: invalid.slice(0, 50), duplicates };
}
