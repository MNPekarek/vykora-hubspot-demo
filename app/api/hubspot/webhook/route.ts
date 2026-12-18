import { verifyV3 } from "@/lib/hubspot/webhook-signature";
import { toRow, webhookBatch } from "@/lib/hubspot/webhook-events";
import { saveWebhookEvents } from "@/lib/db/webhook-events";

/**
 * HubSpot → app. Subscribed in HubSpot to deal changes (e.g. dealstage).
 *
 * 1. Verify X-HubSpot-Signature-v3 against the raw body (401 if invalid).
 * 2. Validate the shape.
 * 3. Store events keyed by eventId; redeliveries are ignored (at-least-once → exactly-once).
 * 4. Answer fast. HubSpot retries on non-2xx/timeouts, so heavy work belongs
 *    in a queue, not here.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();

  const verdict = verifyV3({
    secret: process.env.HUBSPOT_CLIENT_SECRET ?? "",
    method: "POST",
    uri: publicUrl(request),
    rawBody,
    signature: request.headers.get("x-hubspot-signature-v3"),
    timestamp: request.headers.get("x-hubspot-request-timestamp"),
  });
  if (!verdict.ok) {
    console.warn("[webhook] rejected:", verdict.reason);
    return Response.json({ error: "invalid signature" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }
  const parsed = webhookBatch.safeParse(json);
  if (!parsed.success) {
    // Signed by HubSpot but not what we expect: acknowledge so it isn't retried forever.
    console.warn("[webhook] unexpected payload shape", parsed.error.issues.slice(0, 3));
    return Response.json({ received: 0 });
  }

  try {
    const fresh = await saveWebhookEvents(parsed.data.map(toRow));
    console.info("[webhook] events", { received: parsed.data.length, new: fresh });
    return Response.json({ received: parsed.data.length, new: fresh });
  } catch (err) {
    // A 5xx makes HubSpot redeliver later; dedupe by eventId makes that safe.
    console.error("[webhook] storage failed", err);
    return Response.json({ error: "storage unavailable" }, { status: 503 });
  }
}

/**
 * HubSpot signs the URL it called. Behind Vercel or a tunnel the request may
 * reach Next under another host, so prefer the explicit public URL when set,
 * then the forwarded host.
 */
function publicUrl(request: Request): string {
  if (process.env.HUBSPOT_WEBHOOK_URL) return process.env.HUBSPOT_WEBHOOK_URL;
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  return `https://${host}${url.pathname}${url.search}`;
}
