import { describe, expect, it } from "vitest";
import { extractEmails } from "./extract";

describe("extractEmails", () => {
  it("finds addresses in any CSV column, lowercased", () => {
    const csv = 'name,email\nAda,ada@example.com\nBob,"BOB@Example.com"\n';
    expect(extractEmails(csv).emails).toEqual(["ada@example.com", "bob@example.com"]);
  });

  it("removes duplicates and reports how many", () => {
    const r = extractEmails("a@example.com, A@example.com\na@example.com");
    expect(r.emails).toEqual(["a@example.com"]);
    expect(r.duplicates).toBe(2);
  });

  it("reports invalid addresses instead of silently dropping them", () => {
    const r = extractEmails("ok@example.com, bad@, x@y");
    expect(r.emails).toEqual(["ok@example.com"]);
    expect(r.invalid).toEqual(["bad@", "x@y"]);
  });

  it("handles plain text with names, angle brackets and semicolons", () => {
    const r = extractEmails("John <john@example.com>; Jane <JANE@example.com>");
    expect(r.emails).toEqual(["john@example.com", "jane@example.com"]);
  });

  it("ignores trailing punctuation", () => {
    expect(extractEmails("write to a@b.com.").emails).toEqual(["a@b.com"]);
  });

  it("returns nothing for text without addresses", () => {
    const r = extractEmails("name,age\nAda,36");
    expect(r).toEqual({ emails: [], invalid: [], duplicates: 0 });
  });
});
