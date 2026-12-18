import { describe, expect, it } from "vitest";
import { canonicalUri, signV3, verifyV3 } from "@/lib/hubspot/webhook-signature";

const secret = "test-client-secret";
const uri = "https://demo.example.com/api/hubspot/webhook";
const body = '[{"eventId":1,"subscriptionType":"deal.propertyChange","propertyName":"dealstage","propertyValue":"closedwon"}]';
const now = 1_766_000_000_000;
const ts = String(now - 1000);

const signed = (overrides: Partial<Parameters<typeof verifyV3>[0]> = {}) =>
  verifyV3({ secret, method: "POST", uri, rawBody: body, timestamp: ts, signature: signV3(secret, "POST", uri, body, ts), now, ...overrides });

describe("HubSpot v3 webhook signature", () => {
  it("accepts a correctly signed request", () => {
    expect(signed()).toEqual({ ok: true });
  });

  it("rejects a tampered body", () => {
    expect(signed({ rawBody: body.replace("closedwon", "closedlost") })).toMatchObject({ ok: false, reason: "signature mismatch" });
  });

  it("rejects a different secret", () => {
    expect(signed({ secret: "other" })).toMatchObject({ ok: false });
  });

  it("rejects requests older than 5 minutes (replay)", () => {
    const old = String(now - 6 * 60 * 1000);
    expect(
      signed({ timestamp: old, signature: signV3(secret, "POST", uri, body, old) }),
    ).toMatchObject({ ok: false, reason: "timestamp outside the allowed window" });
  });

  it("rejects missing headers", () => {
    expect(signed({ signature: null })).toMatchObject({ ok: false, reason: "missing signature headers" });
  });

  it("decodes only the documented characters, only in the query string, and drops the fragment", () => {
    expect(canonicalUri("https://h.com/a%3Ab?x=%3A%2F%40%20#frag")).toBe("https://h.com/a%3Ab?x=:/@%20");
  });

  it("matches a known HMAC-SHA256/base64 value", () => {
    // Computed with OpenSSL: base64(hmac_sha256("secret", "POSThttps://h.com/p{}1700000000000"))
    expect(signV3("secret", "POST", "https://h.com/p", "{}", "1700000000000")).toBe(
      "RkHb6a6/MSHOHGOrJyIctG3fvVnBU21pdWH1cUdnG3E=",
    );
  });
});
