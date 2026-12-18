import { describe, expect, it, vi } from "vitest";
import { SITEVERIFY_URL, verifyTurnstile } from "@/lib/security/turnstile";
import { clientIp, hashIp } from "@/lib/security/rate-limit";

const reply = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body)));

describe("verifyTurnstile", () => {
  it("skips in dev/preview when no secret is configured", async () => {
    expect(await verifyTurnstile({ secret: undefined, token: undefined, production: false })).toEqual({ ok: true, skipped: true });
  });

  it("fails closed in production when no secret is configured", async () => {
    expect(await verifyTurnstile({ secret: undefined, token: "t", production: true })).toMatchObject({ ok: false, reason: "not-configured" });
  });

  it("rejects a missing token without calling Cloudflare", async () => {
    const fetch = reply({ success: true });
    expect(await verifyTurnstile({ secret: "s", token: "", production: true, fetch })).toMatchObject({ reason: "missing-token" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("posts secret, token and IP to siteverify and accepts success", async () => {
    const fetch = reply({ success: true, action: "quote_request" });
    const r = await verifyTurnstile({ secret: "s", token: "XXXX.DUMMY.TOKEN.XXXX", remoteip: "203.0.113.7", production: true, fetch });
    expect(r).toEqual({ ok: true });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(SITEVERIFY_URL);
    expect(JSON.parse(String(init.body))).toEqual({ secret: "s", response: "XXXX.DUMMY.TOKEN.XXXX", remoteip: "203.0.113.7" });
  });

  it("reports Cloudflare's error codes (e.g. a reused token)", async () => {
    const fetch = reply({ success: false, "error-codes": ["timeout-or-duplicate"] });
    expect(await verifyTurnstile({ secret: "s", token: "t", production: true, fetch })).toEqual({
      ok: false,
      reason: "failed",
      codes: ["timeout-or-duplicate"],
    });
  });

  it("rejects a token minted for another action", async () => {
    const fetch = reply({ success: true, action: "login" });
    expect(await verifyTurnstile({ secret: "s", token: "t", production: true, fetch })).toMatchObject({ ok: false, codes: ["action-mismatch"] });
  });

  it("treats a network failure as unavailable", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await verifyTurnstile({ secret: "s", token: "t", production: true, fetch })).toMatchObject({ ok: false, reason: "unavailable" });
  });
});

describe("rate-limit helpers", () => {
  it("takes the first x-forwarded-for entry, then x-real-ip", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBeNull();
  });

  it("hashes IPs with a salt (stable, not reversible by eye, salt-dependent)", () => {
    const a = hashIp("203.0.113.7", "salt-a");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIp("203.0.113.7", "salt-a")).toBe(a);
    expect(hashIp("203.0.113.7", "salt-b")).not.toBe(a);
    expect(a).not.toContain("203");
  });
});
