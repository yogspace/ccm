import type { MigrateDownArgs, MigrateUpArgs } from "@payloadcms/db-mongodb";
import type { Payload } from "payload";

/**
 * The collection “short-links” became “online-cookies”
 * (collections/online-cookies.ts): its MongoDB collection moves along, with
 * the admin's list settings for it (preference `collection-<slug>`), the
 * accounts' list of them (`accounts-<join field>`) and any document lock.
 *
 * Run in production on start, before the first request (`prodMigrations`
 * in payload.config.ts); locally `pnpm payload migrate`. Safe to run again:
 * without the old collection it only renames what is left. Mongoose may
 * have made the new collection empty already when this runs – that one is
 * replaced; should it hold documents, nothing is moved and the log says so,
 * rather than the site failing to start.
 */

const move = async (
  payload: Payload,
  from: { slug: string; join: string },
  to: { slug: string; join: string }
) => {
  const db = payload.db.connection?.db;
  if (!db) throw new Error("No database connection");
  const names = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map(
      (collection) => collection.name
    )
  );
  if (names.has(from.slug)) {
    const taken = names.has(to.slug)
      ? await db.collection(to.slug).countDocuments()
      : 0;
    if (taken > 0) {
      payload.logger.error(
        `Not renamed: “${from.slug}” and “${to.slug}” both hold documents (${taken} in the new one) – merge them by hand.`
      );
      return;
    }
    const count = await db.collection(from.slug).countDocuments();
    await db.collection(from.slug).rename(to.slug, { dropTarget: true });
    payload.logger.info(`Renamed “${from.slug}” → “${to.slug}” (${count}).`);
  }
  await db
    .collection("payload-preferences")
    .updateMany(
      { key: `collection-${from.slug}` },
      { $set: { key: `collection-${to.slug}` } }
    );
  await db
    .collection("payload-preferences")
    .updateMany(
      { key: `accounts-${from.join}` },
      { $set: { key: `accounts-${to.join}` } }
    );
  await db
    .collection("payload-locked-documents")
    .updateMany(
      { "document.relationTo": from.slug },
      { $set: { "document.relationTo": to.slug } }
    );
};

const OLD = { slug: "short-links", join: "shortLinks" };
const NEW = { slug: "online-cookies", join: "onlineCookies" };

export async function up({ payload }: MigrateUpArgs): Promise<void> {
  await move(payload, OLD, NEW);
}

export async function down({ payload }: MigrateDownArgs): Promise<void> {
  await move(payload, NEW, OLD);
}
