import { createHmac, timingSafeEqual } from "node:crypto";

/** Requests with a timestamp older than this are rejected (replay protection, per HubSpot's docs). */
export const MAX_WEBHOOK_AGE_MS = 5 * 60 * 1000;

/** Only these percent-encodings are decoded, and only in the query string (per HubSpot's v3 spec). */
const QUERY_DECODE: Record<string, string> = {
  "%3A": ":", "%2F": "/", "%3F": "?", "%40": "@", "%21": "!", "%24": "$",
  "%27": "'", "%28": "(", "%29": ")", "%2A": "*", "%2C": ",", "%3B": ";",
};

/** https://host/path?query with the fragment removed and the query partially decoded. */
export function canonicalUri(url: string): string {
  const noFragment = url.split("#")[0];
  const q = noFragment.indexOf("?");
  if (q < 0) return noFragment;
  const query = noFragment.slice(q + 1).replace(/%[0-9a-fA-F]{2}/g, (m) => QUERY_DECODE[m.toUpperCase()] ?? m);
  return `${noFragment.slice(0, q)}?${query}`;
}

export function signV3(secret: string, method: string, uri: string, rawBody: string, timestamp: string): string {
  return createHmac("sha256", secret)
    .update(`${method}${canonicalUri(uri)}${rawBody}${timestamp}`, "utf8")
    .digest("base64");
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

/**
 * Validates X-HubSpot-Signature-v3. Uses the RAW body exactly as received:
 * re-serialising parsed JSON can reorder or re-escape characters and break
 * the hash.
 */
export function verifyV3(params: {
  secret: string;
  method: string;
  uri: string;
  rawBody: string;
  signature: string | null;
  timestamp: string | null;
  now?: number;
}): VerifyResult {
  const { secret, method, uri, rawBody, signature, timestamp } = params;
  if (!secret) return { ok: false, reason: "client secret not configured" };
  if (!signature || !timestamp) return { ok: false, reason: "missing signature headers" };

  const ts = Number(timestamp);
  const now = params.now ?? Date.now();
  if (!Number.isFinite(ts) || Math.abs(now - ts) > MAX_WEBHOOK_AGE_MS) {
    return { ok: false, reason: "timestamp outside the allowed window" };
  }

  const expected = Buffer.from(signV3(secret, method, uri, rawBody, timestamp));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { ok: false, reason: "signature mismatch" };
  }
  return { ok: true };
}
