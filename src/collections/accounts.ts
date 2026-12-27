import type { CollectionConfig } from "payload";
import { authenticated } from "../access/authenticated";
import { ACCOUNT_DEVICES } from "../account/devices";
import { keyOf, newPassphrase } from "../account/keys";
import { unlinkViews } from "../account/prune";
import { EMPTY_DAYS, IDLE_DAYS } from "../account/rules";

/**
 * Visitors' accounts (account/server.ts) – no name, no email: a passphrase
 * only, kept as its key. They keep the cookies put online, each with a short
 * link. Made on the site, never here; the admin sees when each was made and
 * last visited, how many cookies it keeps online and the coarse device
 * profiles it was used on (account/devices.ts), finds one by its
 * passphrase (nothing kept), labels it – each gets a made-up label like
 * “Brave Albatross” (account/labels.ts), its name in Analytics too – can
 * keep it forever (no deleting when idle) – label and keeping the only
 * things to change here – and can delete it; its short links go along and
 * its page views are unlinked (account/prune.ts). A kept one – your own –
 * can get a new passphrase here, which is then kept with it to look up; no
 * other account ever has its passphrase stored.
 */
export const Accounts: CollectionConfig = {
  slug: "accounts",
  labels: { singular: "Account", plural: "Accounts" },
  access: {
    read: authenticated,
    create: () => false,
    // Only label and “keep forever” – every other field refuses changes.
    update: authenticated,
    delete: authenticated,
  },
  admin: {
    group: "Accounts",
    // By their label – the made-up name, or what the admin made of it.
    useAsTitle: "label",
    listSearchableFields: ["label"],
    defaultColumns: [
      "label",
      "deletedIn",
      "cookies",
      "devices",
      "lastSeenAt",
      "lastLoginAt",
      "createdAt",
    ],
    // Above the list: find an account by its passphrase.
    components: {
      beforeListTable: ["@/fields/account-finder#AccountFinder"],
    },
    description: `Visitors' accounts – no names, no email, a passphrase only (stored as a key, never readable). They keep the cookies their owners put online, each with a short link, and the coarse device profiles they were used on; page views made while logged in are linked to them. Gone after ${IDLE_DAYS} days without a visit (after ${EMPTY_DAYS} with nothing online) unless kept forever – or when deleted here or in the account.`,
  },
  fields: [
    {
      // The admin's name for an account – made up when it is made
      // (account/labels.ts), free to change, never sent to the site
      // (account/server.ts `accountData`). Its chip in the account color,
      // as in Analytics – inside the input, at its start.
      name: "label",
      type: "text",
      label: "Label",
      admin: {
        description:
          "Its name here and in Analytics – made up when it was made, change it as you like. Visitors never see it.",
        components: {
          Cell: "@/fields/account-name#AccountLabelCell",
          Field: "@/fields/account-name#AccountLabelField",
        },
      },
    },
    {
      // scrypt of the passphrase – what a login finds the account by.
      name: "key",
      type: "text",
      required: true,
      unique: true,
      index: true,
      access: { read: () => false, update: () => false },
      admin: { hidden: true },
    },
    {
      name: "lastSeenAt",
      type: "date",
      label: "Last visit",
      required: true,
      index: true,
      access: { update: () => false },
      admin: {
        readOnly: true,
        date: { pickerAppearance: "dayAndTime" },
      },
    },
    {
      // Set when made, and at every login with the passphrase.
      name: "lastLoginAt",
      type: "date",
      label: "Last login",
      access: { update: () => false },
      admin: {
        readOnly: true,
        date: { pickerAppearance: "dayAndTime" },
      },
    },
    {
      // Set when made, or at a login since – both say so (account-dialog.tsx):
      // only then are its page views linked to it (track/route.ts).
      name: "statsConsentAt",
      type: "date",
      label: "Statistics consent",
      access: { update: () => false },
      admin: {
        readOnly: true,
        date: { pickerAppearance: "dayAndTime" },
        description:
          "When it agreed – as it was made, or at a login since – that its page views are linked to it while logged in. Empty: they stay anonymous.",
      },
    },
    {
      // The devices it is used on, as coarse as the statistics name them
      // (account/devices.ts) – written by the site only, at most once a day
      // per profile; shown as a small table.
      name: "devices",
      type: "json",
      label: "Devices",
      access: { update: () => false },
      admin: {
        readOnly: true,
        description: `Where it was made, logged into or visited: device class, system and browser with their major versions, and the day last seen – nothing finer, no IP. Many devices share a profile. The ${ACCOUNT_DEVICES} seen last.`,
        components: {
          Cell: "@/fields/account-devices#AccountDevicesCell",
          Field: "@/fields/account-devices#AccountDevicesField",
        },
      },
    },
    {
      // The cookies put online, as the browser keeps them (cookie-jar.ts),
      // each with its short link's code.
      name: "jar",
      type: "json",
      access: { update: () => false },
      admin: { hidden: true },
    },
    {
      name: "cookies",
      type: "number",
      label: "Cookies",
      defaultValue: 0,
      access: { update: () => false },
      admin: { readOnly: true },
    },
    {
      // Its online cookies, listed from their side – nothing stored here.
      name: "onlineCookies",
      type: "join",
      label: "Online cookies",
      collection: "online-cookies",
      on: "account",
      admin: { defaultColumns: ["code", "createdAt"] },
    },
    {
      // When it goes (prune.ts) – a dot at a glance, in the list too.
      name: "deletedIn",
      type: "ui",
      label: "Deleted in",
      admin: {
        position: "sidebar",
        components: {
          Cell: "@/fields/account-end#AccountEndCell",
          Field: "@/fields/account-end#AccountEndField",
        },
      },
    },
    {
      // Set here only: never deleted for being idle or empty (prune.ts).
      name: "keep",
      type: "checkbox",
      label: "Keep forever",
      defaultValue: false,
      index: true,
      admin: {
        position: "sidebar",
        description: `Never deleted automatically – not after ${IDLE_DAYS} days without a visit, nor when empty. Deleting it here or in the account still works.`,
      },
    },
    {
      // Kept only for accounts kept forever, set only by “Generate new”
      // (the hook below guards it) – no other passphrase is ever stored.
      name: "passphrase",
      type: "text",
      label: "Passphrase",
      admin: {
        position: "sidebar",
        readOnly: true,
        condition: (data) => Boolean(data?.keep),
        description:
          "Kept accounts only. “Generate new” replaces it – the old one stops working then.",
        components: {
          Field: "@/fields/passphrase-field#PassphraseField",
        },
      },
    },
  ],
  endpoints: [
    {
      // “Generate new” (fields/passphrase-field.tsx): for an account kept
      // forever – your own – a fresh passphrase, kept with it to look up.
      path: "/:id/passphrase",
      method: "post",
      handler: async (req) => {
        if (!req.user) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        const id = String(req.routeParams?.id ?? "");
        const account = await req.payload
          .findByID({
            collection: "accounts",
            id,
            depth: 0,
            overrideAccess: true,
          })
          .catch(() => null);
        if (!account) {
          return Response.json({ error: "Not found" }, { status: 404 });
        }
        if (!account.keep) {
          return Response.json(
            { error: "Kept accounts only" },
            { status: 400 }
          );
        }
        // Two alike are next to impossible – but then, another one.
        for (let attempt = 0; attempt < 3; attempt++) {
          const passphrase = newPassphrase("de");
          const key = await keyOf(passphrase);
          const { totalDocs } = await req.payload.count({
            collection: "accounts",
            where: { key: { equals: key } },
            overrideAccess: true,
          });
          if (totalDocs > 0) continue;
          await req.payload.update({
            collection: "accounts",
            id,
            data: { key, passphrase },
            depth: 0,
            overrideAccess: true,
            context: { newPassphrase: true },
          });
          return Response.json({ passphrase });
        }
        return Response.json({ error: "No passphrase found" }, { status: 500 });
      },
    },
    {
      // The admin's search (fields/account-finder.tsx): the account a
      // passphrase belongs to – its key computed, nothing kept.
      path: "/find",
      method: "post",
      handler: async (req) => {
        if (!req.user) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }
        const body = await req.json?.().catch(() => null);
        const phrase =
          typeof body?.passphrase === "string" ? body.passphrase : "";
        if (!phrase.trim() || phrase.length > 300) {
          return Response.json({ error: "No passphrase" }, { status: 400 });
        }
        const { docs } = await req.payload.find({
          collection: "accounts",
          where: { key: { equals: await keyOf(phrase) } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        });
        return docs[0]
          ? Response.json({ id: docs[0].id })
          : Response.json({ error: "Not found" }, { status: 404 });
      },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, originalDoc, req }) => {
        // The passphrase changes only through “Generate new”, and goes as
        // soon as the account is no longer kept.
        if (!req.context?.newPassphrase) {
          data.passphrase = originalDoc?.passphrase ?? null;
        }
        if (!(data.keep ?? originalDoc?.keep)) data.passphrase = null;
        return data;
      },
    ],
    afterDelete: [
      // However it goes – in the account, pruned, here: its short links
      // with it, its page views anonymous again (kept until pruned).
      async ({ id, req }) => {
        await req.payload.delete({
          collection: "online-cookies",
          where: { account: { equals: id } },
          overrideAccess: true,
          req,
        });
        await unlinkViews(req.payload, [id], req);
      },
    ],
  },
  timestamps: true,
};
