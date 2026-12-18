/**
 * Minimal, typed HubSpot REST client built on `fetch`.
 *
 * Why not the official SDK? This demo wants every request to be visible and
 * explainable: paths, bodies, retries and errors. The surface we need is small
 * (upsert, search, create, associate, properties), so a thin wrapper is less
 * code than the SDK's configuration and keeps retry behaviour explicit.
 */

export const HUBSPOT_BASE_URL = "https://api.hubapi.com";

/** Date-based API version, e.g. /crm/objects/2026-09/... Override with HUBSPOT_API_VERSION. */
export const DEFAULT_API_VERSION = "2026-09";

/** HubSpot object type ids. Ids are stable across API versions, unlike names. */
export const ObjectType = {
  contact: "0-1",
  company: "0-2",
  deal: "0-3",
} as const;
export type ObjectTypeId = (typeof ObjectType)[keyof typeof ObjectType];

export class HubSpotError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly category?: string,
    readonly correlationId?: string,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "HubSpotError";
  }

  /** Rate limits, lock contention and server errors are worth retrying. */
  get retryable(): boolean {
    return this.status === 429 || this.status === 423 || this.status >= 500;
  }
}

export interface HubSpotClientOptions {
  accessToken: string;
  apiVersion?: string;
  maxAttempts?: number;
  baseDelayMs?: number;
  /** Injected for tests. */
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class HubSpotClient {
  readonly apiVersion: string;
  private readonly token: string;
  private readonly maxAttempts: number;
  private readonly baseDelayMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(opts: HubSpotClientOptions) {
    if (!opts.accessToken) throw new Error("HubSpot access token is missing");
    this.token = opts.accessToken;
    this.apiVersion = opts.apiVersion ?? DEFAULT_API_VERSION;
    this.maxAttempts = opts.maxAttempts ?? 4;
    this.baseDelayMs = opts.baseDelayMs ?? 500;
    this.fetchImpl = opts.fetch ?? fetch;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** /crm/objects/{version}/{objectType}{suffix} */
  objectsPath(objectType: ObjectTypeId, suffix = ""): string {
    return `/crm/objects/${this.apiVersion}/${objectType}${suffix}`;
  }

  /** /crm/properties/{version}/{objectType}{suffix} */
  propertiesPath(objectType: ObjectTypeId, suffix = ""): string {
    return `/crm/properties/${this.apiVersion}/${objectType}${suffix}`;
  }

  async request<T>(method: Method, path: string, body?: unknown): Promise<T> {
    let attempt = 0;
    // Retries are safe here because every write this app makes is idempotent
    // (upserts keyed by unique values, PUT associations). See README.
    for (;;) {
      attempt++;
      let res: Response;
      try {
        res = await this.fetchImpl(`${HUBSPOT_BASE_URL}${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${this.token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          cache: "no-store",
        });
      } catch (networkError) {
        if (attempt >= this.maxAttempts) throw networkError;
        await this.sleep(this.backoff(attempt));
        continue;
      }

      if (res.ok) {
        if (res.status === 204) return undefined as T;
        const text = await res.text();
        return (text ? JSON.parse(text) : undefined) as T;
      }

      const error = await toError(res);
      if (!error.retryable || attempt >= this.maxAttempts) throw error;
      await this.sleep(this.backoff(attempt, res.headers.get("retry-after")));
    }
  }

  /** Exponential backoff with full jitter; honours Retry-After (seconds) when present. */
  private backoff(attempt: number, retryAfter?: string | null): number {
    const fromHeader = retryAfter ? Number(retryAfter) * 1000 : NaN;
    if (Number.isFinite(fromHeader) && fromHeader > 0) return fromHeader;
    const cap = this.baseDelayMs * 2 ** (attempt - 1);
    return Math.round(cap / 2 + Math.random() * (cap / 2));
  }
}

async function toError(res: Response): Promise<HubSpotError> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = undefined;
  }
  const b = (body ?? {}) as { message?: string; category?: string; correlationId?: string };
  return new HubSpotError(
    b.message ?? `HubSpot request failed with ${res.status}`,
    res.status,
    b.category,
    b.correlationId,
    body,
  );
}

/** Server-side singleton built from env. */
export function hubspotFromEnv(): HubSpotClient {
  return new HubSpotClient({
    accessToken: process.env.HUBSPOT_ACCESS_TOKEN ?? "",
    apiVersion: process.env.HUBSPOT_API_VERSION || DEFAULT_API_VERSION,
  });
}
