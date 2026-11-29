import type { Payload } from "payload";
import { accountName, newAccountName } from "../stats/visit-name";

/**
 * An account's label – the admin's name for it, never sent to the site
 * (collections/accounts.ts). Each account gets one when it is made, older
 * ones at their next visit or by the daily cron (prune.ts): a made-up name
 * like the visitors' (stats/visit-name.ts), with animals of its own. The
 * admin may change it; Analytics shows it as it is.
 *
 * Import-free apart from the names and a type – the admin and the mail
 * report use it too.
 */

/** What an account is called: its label, else the name from its id. */
export const accountTitle = (label: unknown, id: unknown) =>
  typeof label === "string" && label.trim()
    ? label.trim()
    : id
      ? accountName(String(id))
      : "";

/** A made-up name no other account carries yet – a few tries, then any. */
export const freshLabel = async (payload: Payload) => {
  let name = newAccountName();
  for (let attempt = 0; attempt < 5; attempt++) {
    const { totalDocs } = await payload.count({
      collection: "accounts",
      where: { label: { equals: name } },
      overrideAccess: true,
    });
    if (totalDocs === 0) return name;
    name = newAccountName();
  }
  return name;
};
