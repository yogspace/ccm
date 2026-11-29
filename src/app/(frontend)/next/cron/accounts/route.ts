import configPromise from "@payload-config";
import { NextResponse } from "next/server";
import { getPayload } from "payload";
import { labelUnlabeled, pruneAccounts, unlinkGone } from "@/account/prune";
import { denyUnlessAuthorized } from "@/stats/auth";

/**
 * Accounts nobody visits any more go, with everything in them
 * (account/prune.ts) – called daily by a cron on the server
 * (scripts/setup-cron.sh). Besides, page views linked to an account that is
 * gone lose the link, and accounts without a label get one.
 */
export const dynamic = "force-dynamic";

export const GET = async (request: Request) => {
  const payload = await getPayload({ config: configPromise });
  const denied = await denyUnlessAuthorized(request, {
    payload,
    secret: process.env.CRON_SECRET,
  });
  if (denied) return denied;

  const pruned = await pruneAccounts(payload);
  return NextResponse.json({
    ...pruned,
    unlinked: await unlinkGone(payload),
    labeled: await labelUnlabeled(payload),
  });
};
