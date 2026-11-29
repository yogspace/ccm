import type { Payload } from "payload";
import { describe, expect, it, vi } from "vitest";
import { accountTitle, freshLabel } from "../src/account/labels";
import { labelUnlabeled, unlinkGone, unlinkViews } from "../src/account/prune";
import {
  ACCOUNT_ANIMALS,
  accountName,
  newAccountName,
  visitName,
} from "../src/stats/visit-name";

const ids = Array.from({ length: 3000 }, (_, i) =>
  i.toString(16).padStart(24, "0")
);

describe("accountName", () => {
  it("is stable for the same id, adjective and animal", () => {
    const id = "6650a1b2c3d4e5f6a7b8c9d0";
    expect(accountName(id)).toBe(accountName(id));
    expect(accountName(id)).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
  });

  it("never meets a visit's name – its animals are others", () => {
    const visits = new Set(ids.map(visitName));
    for (const id of ids) {
      const name = accountName(id);
      expect(visits.has(name)).toBe(false);
      expect(ACCOUNT_ANIMALS).toContain(name.split(" ")[1]);
    }
    // Random ones too.
    for (let i = 0; i < 200; i++) {
      expect(visits.has(newAccountName())).toBe(false);
    }
  });

  it("spreads ids over many names", () => {
    expect(new Set(ids.map(accountName)).size).toBeGreaterThan(1000);
  });
});

describe("accountTitle", () => {
  it("is the label as given, else the name from the id", () => {
    expect(accountTitle("  Max's iPhone ", "x")).toBe("Max's iPhone");
    expect(accountTitle("", "abc")).toBe(accountName("abc"));
    expect(accountTitle(null, "abc")).toBe(accountName("abc"));
  });
});

/** Just what the helpers call on Payload – each call noted. */
const stubPayload = (found: Record<string, { docs: unknown[] }> = {}) => {
  const payload = {
    count: vi.fn(async () => ({ totalDocs: 0 })),
    find: vi.fn(async ({ collection }: { collection: string }) => ({
      docs: found[collection]?.docs ?? [],
    })),
    update: vi.fn(async (_args: { id?: string }) => ({
      docs: [{}],
      errors: [],
    })),
  };
  return { payload, as: payload as unknown as Payload };
};

describe("freshLabel", () => {
  it("tries again while another account carries the name", async () => {
    const { payload, as } = stubPayload();
    payload.count
      .mockResolvedValueOnce({ totalDocs: 1 })
      .mockResolvedValueOnce({ totalDocs: 0 });
    const label = await freshLabel(as);
    expect(payload.count).toHaveBeenCalledTimes(2);
    expect(ACCOUNT_ANIMALS).toContain(label.split(" ")[1]);
  });
});

describe("unlinkViews", () => {
  it("takes the account off its page views – the views stay", async () => {
    const { payload, as } = stubPayload();
    await unlinkViews(as, ["a1"]);
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "page-views",
        where: { account: { in: ["a1"] } },
        data: { account: null },
      })
    );
    // Nothing to do – nothing asked.
    await unlinkViews(as, []);
    expect(payload.update).toHaveBeenCalledTimes(1);
  });
});

describe("unlinkGone", () => {
  it("unlinks only accounts that are gone", async () => {
    const { payload, as } = stubPayload({
      "page-views": {
        docs: [{ account: "a1" }, { account: "gone" }, { account: "a1" }],
      },
      accounts: { docs: [{ id: "a1" }] },
    });
    await unlinkGone(as);
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { account: { in: ["gone"] } } })
    );
  });
});

describe("labelUnlabeled", () => {
  it("labels the unlabeled, keeps what is set", async () => {
    const { payload, as } = stubPayload({
      accounts: {
        docs: [
          { id: "a", label: "" },
          { id: "b", label: "Mine" },
          { id: "c", label: null },
        ],
      },
    });
    expect(await labelUnlabeled(as)).toBe(2);
    const updated = payload.update.mock.calls.map(([args]) => args.id);
    expect(updated).toEqual(["a", "c"]);
  });
});
