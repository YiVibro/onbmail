import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "./crypto";

describe("crypto (AES-256-GCM)", () => {
  it("round-trips a secret", () => {
    expect(decrypt(encrypt("smtp-password-123"))).toBe("smtp-password-123");
  });

  it("uses a fresh IV, so the same input encrypts differently each time", () => {
    expect(encrypt("same")).not.toBe(encrypt("same"));
  });

  it("rejects tampered data instead of returning garbage", () => {
    const buf = Buffer.from(encrypt("secret"), "base64");
    buf[buf.length - 1] ^= 1; // flip one bit of the ciphertext
    expect(() => decrypt(buf.toString("base64"))).toThrow();
  });
});
