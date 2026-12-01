import { describe, expect, it } from "vitest";
import { isFingerprint, shapeFingerprint } from "../src/stats/fingerprint";

describe("shape fingerprint", () => {
  it("is 12 hex digits, the same for the same shape", async () => {
    const a = await shapeFingerprint("42JgsFvAqDSFfQKrHisfKxs7w3VGVnZe");
    expect(isFingerprint(a)).toBe(true);
    expect(await shapeFingerprint("42JgsFvAqDSFfQKrHisfKxs7w3VGVnZe")).toBe(a);
  });

  it("differs for another shape", async () => {
    const a = await shapeFingerprint("42JgsFvAqDSFfQKrHisfKxs7w3VGVnZe");
    const b = await shapeFingerprint("42JgsFvAqDSFfQKrHisfKxs7w3VGVnZf");
    expect(a).not.toBe(b);
  });

  it("refuses anything else", () => {
    expect(isFingerprint("A3F2")).toBe(false);
    expect(isFingerprint("0123456789abcdef")).toBe(false);
    expect(isFingerprint(42)).toBe(false);
  });
});
