import { NextResponse } from "next/server";
import { isActionName, isOrigin } from "@/stats/actions";
import { cleanPath, counting } from "@/stats/count";
import { deviceClass } from "@/stats/device-class";
import { isFingerprint } from "@/stats/fingerprint";
import { clientIp, rateLimit } from "@/stats/rate-limit";

/**
 * Anonymous action beacon (analytics.ts): which action, on which page, the
 * device class – and, where sent, the page load's random visit id, the
 * creation's shape as a fingerprint and where it came from. Nothing else;
 * unknown names are refused, malformed extras dropped.
 */
export const dynamic = "force-dynamic";

const ok = () => new NextResponse(null, { status: 204 });

/** A short id as the browser makes them – letters, digits, - and _. */
const token = (value: unknown, max: number) =>
  typeof value === "string" && value.length <= max && /^[\w-]+$/.test(value);

// More than anyone clicks in a minute – so nobody can fill the statistics.
// Beyond it the beacon is answered as usual, just not counted.
const tooMany = rateLimit({ limit: 60, windowMs: 60 * 1000 });

export const POST = async (request: Request) => {
  if (tooMany(clientIp(request))) return ok();
  const payload = await counting(request);
  if (!payload) return ok();

  let body: {
    name?: unknown;
    path?: unknown;
    visit?: unknown;
    shape?: unknown;
    origin?: unknown;
    ref?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  if (!isActionName(body.name)) {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }

  try {
    await payload.create({
      collection: "actions",
      overrideAccess: true,
      data: {
        name: body.name,
        path: cleanPath(body.path),
        device: deviceClass(request.headers.get("user-agent") ?? ""),
        ...(token(body.visit, 64) && { visit: body.visit as string }),
        ...(isFingerprint(body.shape) && { shape: body.shape }),
        ...(isOrigin(body.origin) && { origin: body.origin }),
        ...(token(body.ref, 40) && { ref: body.ref as string }),
      },
    });
  } catch (error) {
    console.error("[action] could not record the action:", error);
  }
  return ok();
};
