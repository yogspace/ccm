import { NextRequest, NextResponse } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

// server.ts loads the Payload config for its routes – not needed here.
vi.mock("@payload-config", () => ({ default: {} }));

const { loggedInAccount, signIn } = await import("../src/account/server");

beforeAll(() => {
  process.env.PAYLOAD_SECRET ||= "test-secret";
});

const ID = "6650a1b2c3d4e5f6a7b8c9d0";

/** A request carrying the given login cookie. */
const withCookie = (value?: string) =>
  new NextRequest("http://localhost/next/track", {
    method: "POST",
    headers: value ? { cookie: `ccm-account=${value}` } : {},
  });

const loginCookie = (id = ID) =>
  signIn(NextResponse.json({}), id).cookies.get("ccm-account")?.value ?? "";

describe("loggedInAccount", () => {
  it("gives the account's id from the cookie a login sets", () => {
    expect(loggedInAccount(withCookie(loginCookie()))).toBe(ID);
  });

  it("refuses none and a forged one", () => {
    expect(loggedInAccount(withCookie())).toBeNull();
    const [, until, signature] = loginCookie().split(".");
    // Another account's id under this signature – the signature says no.
    expect(
      loggedInAccount(
        withCookie(`6650a1b2c3d4e5f6a7b8c9ff.${until}.${signature}`)
      )
    ).toBeNull();
    expect(
      loggedInAccount(withCookie(`${ID}.${until}.x${signature}`))
    ).toBeNull();
    // A later end, so it would last longer.
    expect(
      loggedInAccount(withCookie(`${ID}.${Number(until) + 1}.${signature}`))
    ).toBeNull();
  });

  it("refuses one run out, signed as it was", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(Date.now() - 200 * 24 * 60 * 60 * 1000);
      const old = loginCookie();
      vi.useRealTimers();
      expect(loggedInAccount(withCookie(old))).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
