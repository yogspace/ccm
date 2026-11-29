import { createHmac, timingSafeEqual } from "node:crypto";
import configPromise from "@payload-config";
import { type NextRequest, NextResponse } from "next/server";
import { getPayload, type Payload } from "payload";
import { currentForm } from "../link-keys";
import type { Account } from "../payload-types";
import { deviceOf, withDevice } from "./devices";
import {
  keyOf,
  newCode,
  newPassphrase,
  normalizePassphrase,
  secret,
} from "./keys";
import { freshLabel } from "./labels";
import {
  type AccountData,
  DAY_MS,
  EMPTY_DAYS,
  goneAt,
  isSavedCookie,
  SESSION_DAYS,
} from "./rules";

export { keyOf, newCode, newPassphrase, normalizePassphrase };

/**
 * Accounts on the server: no name, no email – a passphrase of three plain
 * words, some with a number, made here and shown once; the account follows
 * once it is noted. The database keeps only its key: scrypt,
 * peppered with the server's secret – from the database alone no passphrase
 * can be guessed back. A login is a signed cookie (httpOnly) with the
 * account's id and when it runs out. Besides, an account notes the coarse
 * device profiles it is used on (devices.ts) – never more of a device – and
 * carries the admin's label for it (labels.ts), which the site never gets:
 * what the browser receives is `accountData` alone.
 */

export const getAccountsPayload = () => getPayload({ config: configPromise });

// ─── The login cookie ───────────────────────────────────────────────────────

const COOKIE = "ccm-account";

const sign = (payload: string) =>
  createHmac("sha256", secret())
    .update(`account:${payload}`)
    .digest("base64url");

/** A signature as it should be – compared in constant time. */
const matches = (expected: string, given: string) => {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
};

// ─── Proposals ──────────────────────────────────────────────────────────────

/** How long a proposed passphrase can still become an account. */
const PROPOSAL_MS = 60 * 60 * 1000;

const proposal = (phrase: string, until: string | number) =>
  sign(`proposal:${normalizePassphrase(phrase)}.${until}`);

/**
 * A passphrase proposed, not kept: the account is made only once it is
 * noted (create/route.ts) – with this token, so only passphrases made here
 * become accounts.
 */
export const proposalToken = (phrase: string) => {
  const until = Date.now() + PROPOSAL_MS;
  return `${until}.${proposal(phrase, until)}`;
};

/** Proposed here, not too long ago? */
export const isProposed = (phrase: string, token: string) => {
  const [until, signature] = token.split(".");
  if (!(until && signature) || Number(until) < Date.now()) return false;
  return matches(proposal(phrase, until), signature);
};

/** Is a passphrase's key taken already? */
export const isTaken = async (payload: Payload, key: string) =>
  (
    await payload.count({
      collection: "accounts",
      where: { key: { equals: key } },
      overrideAccess: true,
    })
  ).totalDocs > 0;

/** The account's id from the login cookie – null if none, or not ours. */
const sessionOf = (request: NextRequest) => {
  const value = request.cookies.get(COOKIE)?.value;
  const [id, until, signature] = value?.split(".") ?? [];
  if (!(id && until && signature)) return null;
  if (!matches(sign(`${id}.${until}`), signature)) return null;
  return Number(until) > Date.now() ? id : null;
};

/**
 * The logged-in account's id as far as the cookie says – signed by us and
 * not run out, no database asked. A page view is linked to it only if the
 * account agreed (track/route.ts looks that up).
 */
export const loggedInAccount = (request: NextRequest) => sessionOf(request);

/** Logged in (again): the cookie for another SESSION_DAYS. */
export const signIn = (response: NextResponse, id: string) => {
  const until = Date.now() + SESSION_DAYS * DAY_MS;
  response.cookies.set(COOKIE, `${id}.${until}.${sign(`${id}.${until}`)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return response;
};

export const signOut = (response: NextResponse) => {
  response.cookies.delete(COOKIE);
  return response;
};

/**
 * The account's devices with the one a request came from – its user agent
 * read for the coarse profile, then dropped. Null if that profile was seen
 * today already (nothing to write).
 */
export const devicesSeen = (stored: unknown, request: Request) =>
  withDevice(stored, deviceOf(request.headers.get("user-agent") ?? ""));

/**
 * The logged-in account – null without a login, or if it is gone. A visit
 * counts: it is seen now (at most once an hour written), and so is its
 * device (at most once a day per profile). One from before labels gets its
 * made-up one now (labels.ts) – one the admin set stays.
 */
export const currentAccount = async (
  request: NextRequest,
  payload: Payload
): Promise<Account | null> => {
  const id = sessionOf(request);
  if (!id) return null;
  try {
    const account = await payload.findByID({
      collection: "accounts",
      id,
      depth: 0,
      overrideAccess: true,
    });
    const devices = devicesSeen(account.devices, request);
    const label = account.label?.trim() ? null : await freshLabel(payload);
    if (
      devices ||
      label ||
      Date.now() - new Date(account.lastSeenAt).getTime() > 60 * 60 * 1000
    ) {
      return await payload.update({
        collection: "accounts",
        id,
        data: {
          lastSeenAt: new Date().toISOString(),
          ...(devices ? { devices } : {}),
          ...(label ? { label } : {}),
        },
        depth: 0,
        overrideAccess: true,
      });
    }
    return account;
  } catch {
    return null;
  }
};

/** The cookies an account keeps online – each with its short link's code. */
export const onlineJar = (account: Account) =>
  (Array.isArray(account.jar) ? account.jar : [])
    .filter(isSavedCookie)
    // Put online from older links: their hash as written today.
    .map((cookie) => ({ ...cookie, hash: currentForm(cookie.hash) }));

/**
 * What the browser gets of the account: its online cookies, its end – with
 * something online, and without (it may put some online or take all back).
 */
export const accountData = (account: Account): AccountData => ({
  jar: onlineJar(account),
  goneAt: account.keep ? null : goneAt(account.lastSeenAt).toISOString(),
  emptyGoneAt: account.keep
    ? null
    : goneAt(account.lastSeenAt, EMPTY_DAYS).toISOString(),
});

// ─── Requests ───────────────────────────────────────────────────────────────

/**
 * Sent by this site's own pages? Changes come only from there – with the
 * login cookie being SameSite=Lax, a second line against forged requests.
 */
export const fromThisSite = (request: Request) => {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
};

export const failure = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

/** The request's JSON body – an empty object if it has none. */
export const bodyOf = async (request: Request) => {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object"
      ? (body as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};
