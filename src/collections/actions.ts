import type { CollectionConfig } from "payload";
import { authenticated } from "../access/authenticated";
import { ACTION_NAMES, ORIGINS } from "../stats/actions";

/**
 * What people do – one row per action (a download, a card created …), with
 * the page it happened on and the device class. Anonymous like the page
 * views (see there): no IP, no cookie. Like them, linked only by the page
 * load's random visit id; the creation as a fingerprint of its shape and
 * where it came from (stats/fingerprint.ts, `ORIGINS`).
 *
 * Written only by /next/action (local API). Pruned with the page views.
 */
export const Actions: CollectionConfig = {
  slug: "actions",
  admin: {
    hidden: true,
    useAsTitle: "name",
    defaultColumns: ["name", "path", "device", "createdAt"],
  },
  access: {
    create: () => false,
    delete: authenticated,
    read: authenticated,
    update: () => false,
  },
  fields: [
    {
      name: "name",
      type: "select",
      required: true,
      index: true,
      options: [...ACTION_NAMES],
    },
    { name: "path", type: "text" },
    { name: "device", type: "text" },
    // The page load's visit – the same random id as its page views
    // (analytics.ts), so an action finds its place in the visit.
    { name: "visit", type: "text", index: true },
    // The creation's shape as a fingerprint (stats/fingerprint.ts) – never
    // the shape itself.
    { name: "shape", type: "text", index: true },
    { name: "origin", type: "select", options: [...ORIGINS] },
    // A template's id or a short link's code.
    { name: "ref", type: "text" },
  ],
};
