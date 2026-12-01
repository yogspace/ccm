import { describe, expect, it } from "vitest";
import {
  applyFilters,
  cutterKey,
  visitFacts,
} from "../src/fields/analytics/filters";

const views = [
  {
    id: 1,
    createdAt: "2026-11-30T10:00:00Z",
    visit: "a",
    step: 1,
    referrer: "Pinterest",
    device: "mobile",
    os: "iOS 18",
    browser: "Safari 27",
    country: "DE",
    language: "de",
  },
  {
    id: 2,
    createdAt: "2026-11-30T10:05:00Z",
    visit: "a",
    step: 2,
    referrer: "internal",
    device: "mobile",
    os: "iOS 18",
    browser: "Safari 27",
    country: "DE",
    language: "de",
    account: "acc1",
  },
  {
    id: 3,
    createdAt: "2026-11-30T11:00:00Z",
    visit: "b",
    step: 1,
    referrer: "Google",
    device: "desktop",
    os: "Windows",
    browser: "Chrome 154",
    country: "AT",
    language: "de",
  },
];
const actions = [
  { name: "cutter-opened", visit: "a", shape: "aaaaaaaaaaaa", origin: "link" },
  { name: "download-3mf", visit: "a", shape: "aaaaaaaaaaaa" },
  { name: "template", visit: "b", origin: "template", ref: "heart" },
  { name: "cutter-opened", visit: "b", origin: "short-link", ref: "7vBJbde" },
  { name: "download-stl" },
];
const codes = new Map([["7vBJbde", "bbbbbbbbbbbb"]]);

describe("analytics filters", () => {
  it("names the cutter an action is about", () => {
    expect(cutterKey(actions[0], codes)).toBe("aaaaaaaaaaaa");
    expect(cutterKey(actions[2], codes)).toBeNull();
    expect(cutterKey(actions[3], codes)).toBe("bbbbbbbbbbbb");
    expect(cutterKey(actions[4], codes)).toBeNull();
  });

  it("takes a visit's facts from its first page view, its account from any", () => {
    const facts = visitFacts(views, actions, codes);
    expect(facts.get("a")).toMatchObject({
      source: "Pinterest",
      deviceClass: "mobile",
      profile: "mobile · iOS 18 · Safari 27",
      account: "acc1",
    });
    expect([...(facts.get("b")?.cutters ?? [])]).toEqual(["bbbbbbbbbbbb"]);
  });

  it("keeps all rows without filters, actions without a visit too", () => {
    const out = applyFilters(views, actions, {}, codes);
    expect(out.views).toHaveLength(3);
    expect(out.actions).toHaveLength(5);
  });

  it("narrows to the matching visits – page views and actions alike", () => {
    const pinterest = applyFilters(
      views,
      actions,
      { source: "Pinterest" },
      codes
    );
    expect(pinterest.views.map((v) => v.id)).toEqual([1, 2]);
    expect(pinterest.actions.map((a) => a.name)).toEqual([
      "cutter-opened",
      "download-3mf",
    ]);
    expect(
      applyFilters(views, actions, { login: "in" }, codes).views.map(
        (v) => v.id
      )
    ).toEqual([1, 2]);
    expect(
      applyFilters(views, actions, { login: "out" }, codes).views.map(
        (v) => v.id
      )
    ).toEqual([3]);
    expect(
      applyFilters(views, actions, { cutter: "bbbbbbbbbbbb" }, codes).views.map(
        (v) => v.id
      )
    ).toEqual([3]);
    expect(
      applyFilters(
        views,
        actions,
        { source: "Pinterest", country: "AT" },
        codes
      ).views
    ).toHaveLength(0);
  });
});
