/**
 * Cloudflare Turnstile server-side validation.
 * https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 *
 * Tokens are single-use and expire after 300 s, so the browser must ask the
 * widget for a fresh token before every attempt (including retries). That is
 * fine: HubSpot idempotency hangs off submissionId, not off this token.
 */

export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export const TURNSTILE_ACTION = "quote_request";

export interface SiteverifyResponse {
  success: boolean;
  "error-codes"?: string[];
  action?: string;
  hostname?: string;
  challenge_ts?: string;
}

export type TurnstileResult =
  | { ok: true; skipped?: boolean }
  | { ok: false; reason: "missing-token" | "not-configured" | "failed" | "unavailable"; codes?: string[] };

export async function verifyTurnstile(params: {
  secret: string | undefined;
  token: string | undefined;
  remoteip?: string | null;
  /** Without a secret: skip in dev/preview, refuse in production (fail closed). */
  production: boolean;
  fetch?: typeof fetch;
}): Promise<TurnstileResult> {
  const { secret, token, remoteip, production } = params;
  if (!secret) {
    return production ? { ok: false, reason: "not-configured" } : { ok: true, skipped: true };
  }
  if (!token) return { ok: false, reason: "missing-token" };

  let data: SiteverifyResponse;
  try {
    const res = await (params.fetch ?? fetch)(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token, ...(remoteip ? { remoteip } : {}) }),
      cache: "no-store",
    });
    data = (await res.json()) as SiteverifyResponse;
  } catch {
    return { ok: false, reason: "unavailable" };
  }

  if (!data.success) return { ok: false, reason: "failed", codes: data["error-codes"] ?? [] };
  // Test keys return no action; real ones echo what the widget sent.
  if (data.action && data.action !== TURNSTILE_ACTION) {
    return { ok: false, reason: "failed", codes: ["action-mismatch"] };
  }
  return { ok: true };
}
