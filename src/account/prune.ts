import type { Payload, PayloadRequest } from "payload";
import { freshLabel } from "./labels";
import { DAY_MS, EMPTY_DAYS, IDLE_DAYS } from "./rules";

/**
 * Accounts nobody visits any more go, with everything in them: after
 * IDLE_DAYS without a visit, or after EMPTY_DAYS if nothing is online in
 * them – no cookie, no short link – unless kept forever in the admin.
 * Their short links go along (collections/accounts.ts).
 */
export const pruneAccounts = async (payload: Payload, now = Date.now()) => {
  const before = (days: number) => new Date(now - days * DAY_MS).toISOString();

  const pruneable = { keep: { not_equals: true } };

  const idle = await payload.delete({
    collection: "accounts",
    where: {
      and: [pruneable, { lastSeenAt: { less_than: before(IDLE_DAYS) } }],
    },
    overrideAccess: true,
  });

  // Nothing online: no cookies – and no short links either.
  const { docs: empty } = await payload.find({
    collection: "accounts",
    where: {
      and: [
        pruneable,
        { lastSeenAt: { less_than: before(EMPTY_DAYS) } },
        { cookies: { equals: 0 } },
      ],
    },
    limit: 0,
    depth: 0,
    overrideAccess: true,
  });
  let unused = 0;
  for (const account of empty) {
    const { totalDocs } = await payload.count({
      collection: "online-cookies",
      where: { account: { equals: account.id } },
      overrideAccess: true,
    });
    if (totalDocs > 0) continue;
    await payload.delete({
      collection: "accounts",
      id: account.id,
      overrideAccess: true,
    });
    unused++;
  }

  return { idle: idle.docs.length, unused };
};

/** An account's id as a page view holds it – populated or not. */
const idOf = (account: unknown) =>
  account && typeof account === "object" && "id" in account
    ? String(account.id)
    : account
      ? String(account)
      : null;

/**
 * Page views of these accounts anonymous again: the views stay (pruned
 * after RETENTION_DAYS like all), only their link to the account goes.
 * Run when an account is deleted (collections/accounts.ts), whichever way.
 */
export const unlinkViews = async (
  payload: Payload,
  ids: (string | number)[],
  req?: PayloadRequest
) => {
  if (ids.length === 0) return 0;
  const { docs } = await payload.update({
    collection: "page-views",
    where: { account: { in: ids.map(String) } },
    data: { account: null },
    depth: 0,
    overrideAccess: true,
    ...(req ? { req } : {}),
  });
  return docs.length;
};

/**
 * Links to accounts that are gone – a browser that still had the login
 * cookie of an account deleted meanwhile counts it once more before its
 * next visit signs it out. Daily, with the pruning.
 */
export const unlinkGone = async (payload: Payload) => {
  const { docs } = await payload.find({
    collection: "page-views",
    where: { account: { exists: true } },
    select: { account: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  });
  const linked = [
    ...new Set(docs.map((view) => idOf(view.account)).filter(Boolean)),
  ] as string[];
  if (linked.length === 0) return 0;
  const { docs: present } = await payload.find({
    collection: "accounts",
    where: { id: { in: linked } },
    select: { lastSeenAt: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  });
  const known = new Set(present.map((account) => String(account.id)));
  return unlinkViews(
    payload,
    linked.filter((id) => !known.has(id))
  );
};

/** Accounts without a label – from before labels were made – get one. */
export const labelUnlabeled = async (payload: Payload) => {
  const { docs } = await payload.find({
    collection: "accounts",
    select: { label: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  });
  const unlabeled = docs.filter((account) => !account.label?.trim());
  for (const account of unlabeled) {
    await payload.update({
      collection: "accounts",
      id: account.id,
      data: { label: await freshLabel(payload) },
      depth: 0,
      overrideAccess: true,
    });
  }
  return unlabeled.length;
};
