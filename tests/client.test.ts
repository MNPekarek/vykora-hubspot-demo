import { describe, expect, it, vi } from "vitest";
import { HubSpotClient, HubSpotError } from "@/lib/hubspot/client";

function client(responses: Array<Response | Error>, sleep = vi.fn(async () => {})) {
  const fetch = vi.fn(async () => {
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next!;
  });
  return { hs: new HubSpotClient({ accessToken: "t", fetch: fetch as unknown as typeof globalThis.fetch, sleep }), fetch, sleep };
}

const res = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

describe("HubSpotClient", () => {
  it("uses date-versioned object paths", () => {
    const { hs } = client([]);
    expect(hs.objectsPath("0-3", "/batch/upsert")).toBe("/crm/objects/2026-09/0-3/batch/upsert");
  });

  it("sends the bearer token and JSON body", async () => {
    const { hs, fetch } = client([res(200, { ok: true })]);
    await hs.request("POST", "/x", { a: 1 });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.hubapi.com/x");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer t");
    expect(init.body).toBe('{"a":1}');
  });

  it("retries 429 honouring Retry-After, then succeeds", async () => {
    const { hs, fetch, sleep } = client([res(429, {}, { "retry-after": "2" }), res(200, { id: "1" })]);
    await expect(hs.request("GET", "/x")).resolves.toEqual({ id: "1" });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it("retries 5xx and network errors", async () => {
    const { hs, fetch } = client([new TypeError("fetch failed"), res(502), res(200, {})]);
    await hs.request("GET", "/x");
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("does not retry 4xx validation errors and exposes HubSpot's details", async () => {
    const { hs, fetch } = client([
      res(400, { message: "Property values were not valid", category: "VALIDATION_ERROR", correlationId: "abc" }),
    ]);
    const err = await hs.request("POST", "/x", {}).catch((e) => e);
    expect(err).toBeInstanceOf(HubSpotError);
    expect(err).toMatchObject({ status: 400, category: "VALIDATION_ERROR", correlationId: "abc", retryable: false });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("gives up after maxAttempts", async () => {
    const { hs, fetch } = client([res(503), res(503), res(503), res(503), res(200)]);
    await expect(hs.request("GET", "/x")).rejects.toMatchObject({ status: 503, retryable: true });
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
