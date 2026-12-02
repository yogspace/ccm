import { describe, expect, it } from "vitest";
import { sourceGroup, sourceOf } from "../src/stats/device-class";

const own = "ccm.mxwr.de";

describe("sourceOf", () => {
  it("names no referrer direct, the own site internal", () => {
    expect(sourceOf(undefined, own)).toBe("direct");
    expect(sourceOf("https://ccm.mxwr.de/en", own)).toBe("internal");
  });

  it("groups a site's subdomains with it", () => {
    expect(sourceOf("https://old.reddit.com/r/3Dprinting/", own)).toBe(
      "Reddit"
    );
    expect(sourceOf("https://out.reddit.com/t3_x", own)).toBe("Reddit");
    expect(sourceOf("https://lm.facebook.com/", own)).toBe("Facebook");
    expect(sourceOf("https://www.google.co.uk/", own)).toBe("Google");
    expect(sourceOf("https://pinterest.fr/", own)).toBe("Pinterest");
  });

  it("knows the most specific domain best", () => {
    expect(sourceOf("https://mail.google.com/", own)).toBe("Gmail");
  });

  it("names Android apps by their package", () => {
    expect(sourceOf("android-app://com.reddit.frontpage/", own)).toBe("Reddit");
    expect(sourceOf("android-app://com.google.android.gm/", own)).toBe("Gmail");
    expect(sourceOf("android-app://com.example.unknown/", own)).toBe(
      "com.example.unknown"
    );
  });

  it("names Teams in the browser and the app", () => {
    expect(sourceOf("https://teams.public.onecdn.static.microsoft/", own)).toBe(
      "Teams"
    );
    expect(sourceOf("https://teams.microsoft.com/", own)).toBe("Teams");
    expect(sourceOf("https://teams.live.com/", own)).toBe("Teams");
  });

  it("keeps unknown hosts as they are", () => {
    expect(sourceOf("https://example.org/page", own)).toBe("example.org");
    expect(sourceOf("not a url", own)).toBe("other");
  });
});

describe("sourceGroup", () => {
  it("groups sources stored before their site had a group", () => {
    expect(sourceGroup("old.reddit.com")).toBe("Reddit");
    expect(sourceGroup("com.reddit.frontpage")).toBe("Reddit");
    expect(sourceGroup("teams.public.onecdn.static.microsoft")).toBe("Teams");
  });

  it("leaves groups and unknown hosts alone", () => {
    expect(sourceGroup("Google")).toBe("Google");
    expect(sourceGroup("direct")).toBe("direct");
    expect(sourceGroup("internal")).toBe("internal");
    expect(sourceGroup("mxwr.de")).toBe("mxwr.de");
    expect(sourceGroup("example.org")).toBe("example.org");
    expect(sourceGroup(null)).toBe(null);
  });
});
