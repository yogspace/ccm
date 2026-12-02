import { describe, expect, it } from "vitest";
import { BOM, pageViewsCsv } from "../src/stats/archive";

describe("pageViewsCsv", () => {
  const lines = (csv: string) => csv.slice(BOM.length).trim().split("\r\n");

  it("writes a head and one line per view, the hour in Berlin time", () => {
    const [head, row] = lines(
      pageViewsCsv([
        {
          createdAt: "2026-12-02T09:47:12.000Z",
          path: "/de",
          referrer: "Google",
          device: "mobile",
          os: "iOS 18",
          browser: "Safari 18",
          country: "DE",
          language: "de",
          step: 1,
        },
      ])
    );
    expect(head).toBe(
      "hour,path,source,device,os,browser,country,language,step"
    );
    expect(row).toBe(
      "2026-12-02 10:00,/de,Google,mobile,iOS 18,Safari 18,DE,de,1"
    );
  });

  it("starts with a BOM so spreadsheets read UTF-8", () => {
    expect(pageViewsCsv([]).startsWith(BOM)).toBe(true);
  });

  it("groups old sources, leaves out what is missing", () => {
    const [, row] = lines(
      pageViewsCsv([
        { createdAt: "2026-07-01T22:10:00.000Z", referrer: "old.reddit.com" },
      ])
    );
    // 22:10 UTC is past midnight in Berlin (summer time).
    expect(row).toBe("2026-07-02 00:00,,Reddit,,,,,,");
  });

  it("quotes commas and quotes, and never starts a formula", () => {
    const [, row] = lines(
      pageViewsCsv([
        {
          createdAt: "2026-12-02T09:00:00.000Z",
          path: '/a,"b"',
          referrer: "=cmd()",
        },
      ])
    );
    expect(row).toBe(`2026-12-02 10:00,"/a,""b""",'=cmd(),,,,,,`);
  });
});
