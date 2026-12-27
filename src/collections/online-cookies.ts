import type { CollectionConfig, Payload, Where } from "payload";
import { authenticated } from "../access/authenticated";
import { newCode } from "../account/keys";
import { isCode, isSavedCookie, isShape, modelOf } from "../account/rules";
import { FILAMENTS } from "../filaments";
import { GREETING_KEYS, MAKERWORLD_GREETING } from "../greeting";
import { currentForm, linkQuery } from "../link-keys";
import type { OnlineCookie } from "../payload-types";
import { SITE } from "../seo";

/** A creation's hash with its model stood in for by `code`. */
const shortHash = (hash: string, code: string) => {
  const query = new URLSearchParams(hash.replace(/^#/, ""));
  query.delete("s");
  query.set("k", code);
  return `#${linkQuery(query)}`;
};

/** A relationship's or upload's id – populated or not. */
const idOf = (value: unknown) =>
  value && typeof value === "object" && "id" in value
    ? String(value.id)
    : typeof value === "string"
      ? value
      : null;

/**
 * A short link's creation, whole: one made here as it was made or
 * downloaded last, a visitor's as their online cookie has it – else the
 * model alone.
 */
const creationOf = async (payload: Payload, link: OnlineCookie) => {
  if (link.link) return `${SITE}/${link.link}`;
  const account = idOf(link.account);
  if (account) {
    const found = await payload
      .findByID({
        collection: "accounts",
        id: account,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null);
    const cookie = (Array.isArray(found?.jar) ? found.jar : [])
      .filter(isSavedCookie)
      .find(({ code }) => code === link.code);
    if (cookie) return `${SITE}/${currentForm(cookie.hash)}`;
  }
  return `${SITE}/#k=${link.code}`;
};

/** The same, its model in it (`s`) – nothing to fetch to build it. */
export const wholeCreationOf = async (payload: Payload, link: OnlineCookie) => {
  const url = new URL(await creationOf(payload, link));
  const query = new URLSearchParams(url.hash.replace(/^#/, ""));
  if (!query.has("s")) {
    query.delete("k");
    query.set("s", link.shape);
  }
  return `${url.origin}${url.pathname}#${linkQuery(query)}`;
};

/**
 * A link's or hash's creation as the editor writes it, its model in it:
 * a short link's code made whole, a card's greeting left out – so the
 * editor's link and a card's of one drawing are the same creation. Null
 * without a model.
 */
export const creationHashOf = async (payload: Payload, linkOrHash: string) => {
  const query = new URLSearchParams(linkOrHash.trim().replace(/^[^#]*#?/, ""));
  for (const key of [...Object.values(GREETING_KEYS), "to", "from"]) {
    query.delete(key);
  }
  const code = query.get("k");
  query.delete("k");
  if (!query.has("s") && isCode(code)) {
    const { docs } = await payload.find({
      collection: "online-cookies",
      where: { code: { equals: code } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });
    if (docs[0]) query.set("s", docs[0].shape);
  }
  const hash = currentForm(`#${query}`);
  return isShape(modelOf(hash)) ? hash : null;
};

/**
 * The admin's own short link for a creation (`hash`, as creationHashOf
 * writes it) – one per model, never a visitor's: found or made, then
 * named, linked and colored as given last – or, `fillOnly`, only where it
 * has nothing yet (a kit saved: several kits may share a drawing, the one
 * downloaded decides). Null if no code could be found.
 */
export const adminShortLinkFor = async (
  payload: Payload,
  {
    hash,
    name: given,
    color: givenColor,
    fillOnly = false,
  }: {
    hash: string;
    name?: string | null;
    color?: string | null;
    fillOnly?: boolean;
  }
) => {
  const shape = modelOf(hash);
  if (!isShape(shape)) return null;
  const name = given?.trim().slice(0, 200) || null;
  const color =
    givenColor && /^#[0-9a-f]{6}$/i.test(givenColor) ? givenColor : null;
  const { docs } = await payload.find({
    collection: "online-cookies",
    where: {
      and: [{ shape: { equals: shape } }, { account: { exists: false } }],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });
  let link: OnlineCookie | undefined = docs[0];
  if (link) {
    const data = fillOnly
      ? {
          name: link.name || name,
          link: link.link || shortHash(hash, link.code),
          color: link.color || color,
        }
      : {
          name: name ?? link.name,
          link: shortHash(hash, link.code),
          color: color ?? link.color,
        };
    if (
      data.name !== link.name ||
      data.link !== link.link ||
      data.color !== link.color
    ) {
      link = await payload.update({
        collection: "online-cookies",
        id: link.id,
        data,
        depth: 0,
        overrideAccess: true,
      });
    }
  }
  // A code taken already (next to impossible): another one.
  for (let attempt = 0; !link && attempt < 3; attempt++) {
    const code = newCode();
    try {
      link = await payload.create({
        collection: "online-cookies",
        data: { code, shape, name, link: shortHash(hash, code), color },
        depth: 0,
        overrideAccess: true,
      });
    } catch {
      // The unique index said no – try again.
    }
  }
  return link ?? null;
};

const unauthorized = () =>
  Response.json({ error: "Unauthorized" }, { status: 401 });

/**
 * Online cookies: the model of a creation behind a short link, stood in for
 * in links by its code (`#…&k=<code>` instead of `&s=…`) – named for what
 * people put online, the link being how it is reached. Until 2026-12 the
 * collection was “short-links” (migrations/20261227-online-cookies.ts moved
 * it). The page fetches the model by its code
 * (app/(frontend)/next/shape/[code]/route.ts). Made when a visitor puts a
 * cookie online (account/client.ts) – the rest of the link (name, size, for
 * whom, the message) never comes here – and gone when it is taken back or
 * with their account. Or made here, without an account and kept for good:
 * for each cutter of a MakerWorld kit (fields/makerworld-kit.tsx) – named
 * after kit and cutter, the kit's texts link to it – or from a link above
 * the list (fields/short-links-tools.tsx); the whole creation kept. Each
 * can have a picture of its cutter, for the admin only
 * (short-link-previews.ts), drawn on the server for every new short link
 * and new version (export/server-preview.ts) – or by the “Create preview”
 * button, the Seeds page and a kit's download. Ticked in the list, short
 * links become a new kit.
 */
export const OnlineCookies: CollectionConfig = {
  slug: "online-cookies",
  labels: { singular: "Online cookie", plural: "Online cookies" },
  typescript: { interface: "OnlineCookie" },
  access: {
    read: authenticated,
    create: () => false,
    // Only the preview – every other field refuses changes.
    update: authenticated,
    delete: authenticated,
  },
  admin: {
    group: "Accounts",
    useAsTitle: "code",
    listSearchableFields: ["code", "name"],
    defaultColumns: ["preview", "name", "code", "open", "account", "createdAt"],
    description:
      "The cookies put online – each the model behind a short link (…&k=<code> in a link), made when a visitor puts a cookie online, gone when it is taken back or with the account. Only the model: names and messages stay in the links. Those without an account are made here – by MakerWorld kits or from a link above – and kept until deleted. Tick some to make a MakerWorld kit of them; Seeds renders the pictures.",
    // Above the list: a short link from a link, the ticked ones as a kit.
    components: {
      beforeListTable: ["@/fields/short-links-tools#ShortLinksTools"],
    },
  },
  fields: [
    {
      name: "code",
      type: "text",
      required: true,
      unique: true,
      index: true,
      access: { update: () => false },
      // Not among the list's filters – the search finds a code.
      admin: { readOnly: true, disableListFilter: true },
    },
    {
      // Its address on the site, to open.
      name: "open",
      type: "ui",
      label: "Open",
      admin: {
        components: {
          Field: "@/fields/short-link-open#ShortLinkOpen",
          // In the list too – a click opens the creation, not the document.
          Cell: "@/fields/short-link-open#ShortLinkOpenCell",
        },
      },
    },
    {
      // The model as links carry it (`s`, url-state.ts).
      name: "shape",
      type: "text",
      required: true,
      access: { update: () => false },
      admin: { readOnly: true, hidden: true },
    },
    {
      name: "account",
      type: "relationship",
      relationTo: "accounts",
      index: true,
      access: { update: () => false },
      admin: {
        readOnly: true,
        // Not among the list's filters.
        disableListFilter: true,
        description: "None: made here – for a MakerWorld kit or from a link.",
      },
    },
    {
      // Made here: the kit's and the cutter's name (“Halloween – Pumpkin”),
      // or the creation's own – visitors' have none.
      name: "name",
      type: "text",
      label: "Name",
      access: { update: () => false },
      admin: { readOnly: true },
    },
    {
      // Made here: the creation as linked to last (`#n=…&k=…`) – name, size
      // and the rest, what a kit made of it again takes.
      name: "link",
      type: "text",
      access: { update: () => false },
      admin: { readOnly: true, hidden: true },
    },
    {
      // A kit's: its color (#rrggbb) – the picture's, drawn again.
      name: "color",
      type: "text",
      access: { update: () => false },
      admin: { readOnly: true, hidden: true },
    },
    {
      // Its cutter, for the admin only – a new one replaces the old.
      name: "preview",
      type: "upload",
      relationTo: "short-link-previews",
      label: "Preview",
      admin: { readOnly: true },
    },
    {
      // Draw its picture now, on the server (/:id/preview) – or again.
      name: "createPreview",
      type: "ui",
      admin: {
        components: {
          Field: "@/fields/short-link-preview-button#ShortLinkPreviewButton",
        },
      },
    },
  ],
  endpoints: [
    {
      // “Create preview” / “Render preview again”
      // (fields/short-link-preview-button.tsx): the picture drawn on the
      // server now – `force` replaces one it has. Waits until it is there.
      path: "/:id/preview",
      method: "post",
      handler: async (req) => {
        if (!req.user) return unauthorized();
        const id = req.routeParams?.id;
        if (typeof id !== "string") {
          return Response.json({ error: "Invalid id" }, { status: 400 });
        }
        const body = await req.json?.().catch(() => null);
        const { createPreview } = await import("../export/server-preview");
        try {
          const created = await createPreview(req.payload, id, {
            force: body?.force === true,
          });
          return Response.json({ created });
        } catch (error) {
          return Response.json(
            {
              error: error instanceof Error ? error.message : "Preview failed",
            },
            { status: 500 }
          );
        }
      },
    },
    {
      // A creation (`hash`) of a MakerWorld kit (fields/makerworld-kit.tsx)
      // or given above the list: the short link for its model – the
      // admin's own, one per model, made once – named, linked and colored
      // as it was given last.
      path: "/kit",
      method: "post",
      handler: async (req) => {
        if (!req.user) return unauthorized();
        const body = await req.json?.().catch(() => null);
        const hash =
          typeof body?.hash === "string" && body.hash.length <= 17000
            ? await creationHashOf(req.payload, body.hash)
            : null;
        if (!hash) {
          return Response.json({ error: "Invalid shape" }, { status: 400 });
        }
        const link = await adminShortLinkFor(req.payload, {
          hash,
          name: typeof body?.name === "string" ? body.name : "",
          color: typeof body?.color === "string" ? body.color : null,
        });
        if (!link) {
          return Response.json({ error: "No code found" }, { status: 500 });
        }
        return Response.json({
          id: link.id,
          code: link.code,
          preview: Boolean(link.preview),
        });
      },
    },
    {
      // Every short link – or those of `ids` or `codes`, only the admin's
      // own (`own`), only those without a picture (`missing`) – with its
      // creation, whole, and the color to draw it in: for the Seeds page's
      // pictures (admin/previews-runner.tsx), a kit's saved
      // (fields/kit-previews.tsx), a code typed above the list and the short
      // links picked in a kit (fields/makerworld-kit.tsx).
      path: "/creations",
      method: "post",
      handler: async (req) => {
        if (!req.user) return unauthorized();
        const body = await req.json?.().catch(() => null);
        const codes: string[] | null = Array.isArray(body?.codes)
          ? body.codes.filter(isCode)
          : null;
        const ids: string[] | null = Array.isArray(body?.ids)
          ? body.ids.filter((id: unknown) => typeof id === "string")
          : null;
        const where: Where[] = [];
        if (ids) where.push({ id: { in: ids } });
        else if (codes) where.push({ code: { in: codes } });
        if (body?.own === true) where.push({ account: { exists: false } });
        if (body?.missing === true) where.push({ preview: { exists: false } });
        const { docs } = await req.payload.find({
          collection: "online-cookies",
          where: { and: where },
          pagination: false,
          depth: 0,
          overrideAccess: true,
          sort: "createdAt",
        });
        const links = [];
        for (const link of docs) {
          links.push({
            id: link.id,
            code: link.code,
            creation: await wholeCreationOf(req.payload, link),
            color: link.color ?? null,
            preview: Boolean(link.preview),
          });
        }
        return Response.json({ links });
      },
    },
    {
      // “Make a MakerWorld kit” above the list (fields/short-links-tools.tsx):
      // the ticked short links, in the list's order, as a new kit's cutters
      // – first among the kits, in the usual color and with the usual card
      // text.
      path: "/set",
      method: "post",
      handler: async (req) => {
        if (!req.user) return unauthorized();
        const body = await req.json?.().catch(() => null);
        const ids: string[] = Array.isArray(body?.ids)
          ? body.ids.filter((id: unknown) => typeof id === "string")
          : [];
        if (ids.length === 0 || ids.length > 100) {
          return Response.json({ error: "No short links" }, { status: 400 });
        }
        const { docs } = await req.payload.find({
          collection: "online-cookies",
          where: { id: { in: ids } },
          pagination: false,
          depth: 0,
          overrideAccess: true,
        });
        const cutters = ids
          .filter((id) => docs.some((doc) => doc.id === id))
          .map((id) => ({ shortLink: id }));
        if (cutters.length === 0) {
          return Response.json({ error: "Not found" }, { status: 404 });
        }
        const { kits } = await req.payload.findGlobal({
          slug: "makerworld",
          depth: 0,
          overrideAccess: true,
        });
        await req.payload.updateGlobal({
          slug: "makerworld",
          data: {
            kits: [
              {
                color: FILAMENTS[1],
                message: MAKERWORLD_GREETING.message,
                cutters,
              },
              ...(kits ?? []),
            ],
          },
          depth: 0,
          overrideAccess: true,
        });
        return Response.json({ cutters: cutters.length });
      },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        // Switched to a new version (links/route.ts): its picture is the
        // old one's – gone, until drawn again.
        const keptPicture =
          data.preview === undefined ||
          idOf(data.preview) === idOf(originalDoc?.preview);
        if (data.shape && data.shape !== originalDoc?.shape && keptPicture) {
          data.preview = null;
        }
        return data;
      },
    ],
    afterChange: [
      async ({ doc, operation, previousDoc, req }) => {
        // New, or switched to a new version (its picture dropped above):
        // drawn on the server, in the background – the request does not
        // wait. Visitors' and the admin's own (kits, a link above the list)
        // alike.
        const newShape =
          operation === "update" && doc.shape !== previousDoc?.shape;
        if (!doc.preview && (operation === "create" || newShape)) {
          const { queuePreview } = await import("../export/server-preview");
          queuePreview(req.payload, String(doc.id));
        }
      },
      async ({ doc, previousDoc, req }) => {
        // A new picture: the old one goes.
        const before = idOf(previousDoc?.preview);
        if (!before || before === idOf(doc.preview)) return;
        await req.payload
          .delete({
            collection: "short-link-previews",
            id: before,
            overrideAccess: true,
            req,
          })
          .catch(() => undefined);
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        // Its picture goes along.
        const preview = idOf(doc.preview);
        if (!preview) return;
        await req.payload
          .delete({
            collection: "short-link-previews",
            id: preview,
            overrideAccess: true,
            req,
          })
          .catch(() => undefined);
      },
    ],
  },
  timestamps: true,
};
