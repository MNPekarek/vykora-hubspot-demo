import { createHash } from "node:crypto";

/** Distinct submissions allowed per IP per window. Retries of one submission count once. */
export const RATE_LIMIT_MAX = 5;
export const RATE_LIMIT_WINDOW_MINUTES = 60;

/**
 * Client IP as seen by the platform. On Vercel, x-forwarded-for is set by the
 * edge and its first entry is the client; x-real-ip is the fallback.
 */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || null;
}

/** IPs are personal data: store only a salted hash, enough to count, useless to identify. */
export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}
