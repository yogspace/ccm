import path from "node:path";
import type { CollectionConfig } from "payload";
import { authenticated } from "../access/authenticated";
import { MEDIA_DIR } from "../media";

/**
 * Online cookies' pictures (collections/online-cookies.ts): the cutter of
 * each, drawn on the server (export/server-preview.ts) – for every new one,
 * by “Render preview again”, or the Seeds page for all of them. For the
 * admin only –
 * unlike Media, never public: a visitor's online cookie is theirs. Hidden,
 * so its slug and folder kept their old name (short-link-previews): its
 * files are on the media volume.
 */
export const ShortLinkPreviews: CollectionConfig = {
  slug: "short-link-previews",
  labels: {
    singular: "Online cookie preview",
    plural: "Online cookie previews",
  },
  access: {
    read: authenticated,
    create: authenticated,
    update: authenticated,
    delete: authenticated,
  },
  admin: {
    group: "Accounts",
    // Seen through their short links only.
    hidden: true,
  },
  upload: {
    staticDir: path.join(MEDIA_DIR, "short-link-previews"),
    // The picture a PNG, its thumbnail WebP – both have to be allowed.
    mimeTypes: ["image/png", "image/webp"],
    adminThumbnail: "thumbnail",
    imageSizes: [
      {
        // The short link's picture in the list – Media's card shape.
        name: "thumbnail",
        width: 300,
        height: 245,
        position: "centre",
        formatOptions: { format: "webp", options: { quality: 82 } },
      },
    ],
  },
  fields: [],
};
