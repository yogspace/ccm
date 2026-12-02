import path from "node:path";
import type { CollectionConfig } from "payload";
import { authenticated } from "../access/authenticated";
import { MEDIA_DIR } from "../media";

/**
 * The page views kept beyond the 90 days: every 90 days the cron
 * (next/cron/stats-digest, stats/archive.ts) writes the views since the
 * last file into a CSV here – anonymous: no visit id, no account, only the
 * hour – and each by mail to MAIL_STATS_RECIPIENT. On the media volume, so
 * they survive deploys and come along with
 * `pnpm payload:media:sync`. Made by the server only; for the admin only.
 */
export const StatsArchives: CollectionConfig = {
  slug: "stats-archives",
  labels: { singular: "Statistics archive", plural: "Statistics archive" },
  access: {
    read: authenticated,
    create: () => false,
    update: () => false,
    delete: authenticated,
  },
  admin: {
    group: "Settings",
    useAsTitle: "filename",
    defaultColumns: ["filename", "from", "to", "rows", "filesize"],
    description:
      "Page views beyond the 90 days the analytics keep: every 90 days a CSV of the views since the last one – anonymous (no visit id, no account, the hour only). Made by the daily cron (the first one on its first run) and sent by mail to the report's recipient as well.",
  },
  defaultSort: "-to",
  upload: {
    staticDir: path.join(MEDIA_DIR, "stats-archives"),
    mimeTypes: ["text/csv"],
  },
  fields: [
    {
      name: "from",
      type: "date",
      required: true,
      admin: {
        readOnly: true,
        date: { pickerAppearance: "dayAndTime", displayFormat: "dd.MM.yyyy" },
      },
    },
    {
      name: "to",
      type: "date",
      required: true,
      index: true,
      admin: {
        readOnly: true,
        date: { pickerAppearance: "dayAndTime", displayFormat: "dd.MM.yyyy" },
      },
    },
    {
      name: "rows",
      type: "number",
      label: "Page views",
      admin: { readOnly: true },
    },
  ],
};
