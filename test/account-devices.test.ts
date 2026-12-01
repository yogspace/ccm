import { describe, expect, it } from "vitest";
import {
  ACCOUNT_DEVICES,
  type AccountDevice,
  accountDevices,
  deviceOf,
  deviceTotals,
  profileOf,
  withDevice,
} from "../src/account/devices";
import { journeysOf } from "../src/stats/journeys";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

const DAY = Date.UTC(2026, 10, 29, 15, 30);
const NEXT_DAY = DAY + 24 * 60 * 60 * 1000;

const device = (
  os: string,
  seen: string,
  extra: Partial<AccountDevice> = {}
): AccountDevice => ({
  device: "desktop",
  os,
  browser: "Chrome 141",
  seen,
  ...extra,
});

describe("deviceOf", () => {
  it("keeps only the statistics' coarse labels and the day", () => {
    const seen = deviceOf(IPHONE, DAY);
    expect(seen).toEqual({
      device: "mobile",
      os: "iOS 18",
      browser: "Safari 18",
      seen: "2026-11-29",
    });
    // Nothing of the user agent itself.
    expect(Object.keys(seen).sort()).toEqual([
      "browser",
      "device",
      "os",
      "seen",
    ]);
    expect(profileOf(seen)).toBe("mobile · iOS 18 · Safari 18");
  });
});

describe("withDevice", () => {
  it("notes the first device", () => {
    expect(withDevice([], deviceOf(IPHONE, DAY))).toEqual([
      deviceOf(IPHONE, DAY),
    ]);
    // Nothing stored yet, or junk – the same.
    expect(withDevice(null, deviceOf(IPHONE, DAY))).toHaveLength(1);
    expect(withDevice("junk", deviceOf(IPHONE, DAY))).toHaveLength(1);
  });

  it("writes a profile at most once a day", () => {
    const stored = withDevice([], deviceOf(IPHONE, DAY));
    expect(withDevice(stored, deviceOf(IPHONE, DAY + 60_000))).toBeNull();
    const later = withDevice(stored, deviceOf(IPHONE, NEXT_DAY));
    expect(later).toEqual([deviceOf(IPHONE, NEXT_DAY)]);
  });

  it("keeps one entry per profile, the one seen last first", () => {
    let stored = withDevice([], deviceOf(IPHONE, DAY));
    stored = withDevice(stored, deviceOf(MAC_CHROME, DAY));
    stored = withDevice(stored, deviceOf(IPHONE, NEXT_DAY));
    expect(stored?.map(profileOf)).toEqual([
      "mobile · iOS 18 · Safari 18",
      "desktop · macOS · Chrome 141",
    ]);
    expect(stored?.[0].seen).toBe("2026-11-30");
  });

  it(`keeps ${ACCOUNT_DEVICES} – the one seen longest ago goes`, () => {
    const stored = Array.from({ length: ACCOUNT_DEVICES }, (_, i) =>
      device(`System ${i}`, `2026-11-${String(10 + i).padStart(2, "0")}`)
    );
    const next = withDevice(stored, deviceOf(IPHONE, DAY));
    expect(next).toHaveLength(ACCOUNT_DEVICES);
    expect(next?.[0].os).toBe("iOS 18");
    expect(next?.some((d) => d.os === "System 0")).toBe(false);
    expect(next?.some((d) => d.os === "System 1")).toBe(true);
  });
});

describe("accountDevices", () => {
  it("drops anything that isn't a coarse device", () => {
    expect(
      accountDevices([
        device("iOS 18", "2026-11-29"),
        { device: "mobile", os: "iOS 18", browser: "Safari 18" },
        device("iOS 18", "29.11.2026"),
        device("x".repeat(200), "2026-11-29"),
        "mobile",
        null,
      ])
    ).toEqual([device("iOS 18", "2026-11-29")]);
  });
});

describe("deviceTotals", () => {
  it("counts accounts per profile and class – each account once", () => {
    const totals = deviceTotals([
      [
        device("macOS", "2026-11-29"),
        device("iOS 18", "2026-11-28", {
          device: "mobile",
          browser: "Safari 18",
        }),
      ],
      [device("macOS", "2026-11-20")],
      [],
      null,
    ]);
    expect(totals.accounts).toBe(2);
    // Counted without the browser's version (stats/visit-matrix.ts `deviceProfile`).
    expect(totals.profiles.get("desktop · macOS · Chrome")).toBe(2);
    expect(totals.profiles.get("mobile · iOS 18 · Safari")).toBe(1);
    expect(totals.classes.get("desktop")).toBe(2);
    expect(totals.classes.get("mobile")).toBe(1);
  });
});

describe("journeysOf", () => {
  it("takes a visit's account and counts its pages logged in", () => {
    const at = (minute: number) =>
      new Date(DAY + minute * 60_000).toISOString();
    const [journey] = journeysOf(
      [
        { createdAt: at(0), path: "/de", visit: "aaaaaaaa1", step: 1 },
        {
          createdAt: at(1),
          path: "/de",
          visit: "aaaaaaaa1",
          step: 2,
          account: "6650a1b2c3d4e5f6a7b8c9d0",
        },
      ],
      (path) => path
    );
    expect(journey.account).toBe("6650a1b2c3d4e5f6a7b8c9d0");
    expect(journey.loggedIn).toBe(1);
    expect(journey.steps.map((step) => step.account)).toEqual([
      null,
      "6650a1b2c3d4e5f6a7b8c9d0",
    ]);
  });

  it("leaves a visit without a login anonymous", () => {
    const [journey] = journeysOf(
      [
        {
          createdAt: new Date(DAY).toISOString(),
          path: "/de",
          visit: "b1b1b1b1",
        },
      ],
      (path) => path
    );
    expect(journey.account).toBeNull();
    expect(journey.loggedIn).toBe(0);
  });
});
