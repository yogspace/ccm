/**
 * A shape's fingerprint for the statistics: the first 12 hex digits of
 * SHA-256 over its model (a link's `s`). The same shape gives the same
 * fingerprint – so the admin sees which cutters are opened again and again –
 * but the drawing cannot be read back from it; name, dimensions and
 * embossed words are not part of it. Computed in the browser (analytics.ts)
 * and in the admin for the shapes it knows (gallery, short links).
 */
export const shapeFingerprint = async (model: string) => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(model)
  );
  return [...new Uint8Array(digest)]
    .slice(0, 6)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
};

export const isFingerprint = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{12}$/.test(value);
