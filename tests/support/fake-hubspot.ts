import { HubSpotClient } from "@/lib/hubspot/client";

/**
 * In-memory stand-in for the slice of the HubSpot API this app uses:
 * batch upsert, search (EQ filters), create, default associations.
 * Unique properties behave like HubSpot's: upsert by the same value hits the
 * same record. `searchLag` simulates the search index lagging behind writes.
 */
export class FakeHubSpot {
  records = new Map<string, Map<string, Record<string, string>>>(); // objectType -> id -> props
  associations = new Set<string>();
  calls: string[] = [];
  searchLag = false;
  /** Responses to return before handling normally, e.g. [429, 500]. */
  failNext: number[] = [];
  private nextId = 1000;

  client(): HubSpotClient {
    return new HubSpotClient({
      accessToken: "test-token",
      apiVersion: "2026-09",
      fetch: this.fetch,
      sleep: async () => {},
    });
  }

  all(objectType: string): Array<Record<string, string> & { id: string }> {
    return [...(this.records.get(objectType)?.entries() ?? [])].map(([id, p]) => ({ id, ...p }));
  }

  seed(objectType: string, props: Record<string, string>): string {
    const id = String(this.nextId++);
    this.table(objectType).set(id, { createdate: new Date(0).toISOString(), ...props });
    return id;
  }

  private table(objectType: string) {
    if (!this.records.has(objectType)) this.records.set(objectType, new Map());
    return this.records.get(objectType)!;
  }

  fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    this.calls.push(`${method} ${url.pathname}`);

    const status = this.failNext.shift();
    if (status) return json({ message: `fake ${status}`, category: "FAKE" }, status, { "retry-after": "0" });

    let m: RegExpMatchArray | null;
    if ((m = url.pathname.match(/^\/crm\/objects\/[^/]+\/([^/]+)\/batch\/upsert$/)) && method === "POST") {
      const table = this.table(m[1]);
      const results = body.inputs.map((input: { id: string; idProperty: string; properties: Record<string, string> }) => {
        const hit = [...table.entries()].find(([, p]) => p[input.idProperty] === input.id);
        if (hit) {
          Object.assign(hit[1], input.properties);
          return { id: hit[0], properties: hit[1], new: false };
        }
        const id = String(this.nextId++);
        table.set(id, { createdate: new Date().toISOString(), [input.idProperty]: input.id, ...input.properties });
        return { id, properties: table.get(id), new: true };
      });
      return json({ status: "COMPLETE", results });
    }

    if ((m = url.pathname.match(/^\/crm\/objects\/[^/]+\/([^/]+)\/search$/)) && method === "POST") {
      if (this.searchLag) return json({ total: 0, results: [] });
      const f = body.filterGroups[0].filters[0];
      const results = [...this.table(m[1]).entries()]
        .filter(([, p]) => p[f.propertyName] === f.value)
        .sort(([, a], [, b]) => a.createdate.localeCompare(b.createdate))
        .slice(0, body.limit ?? 10)
        .map(([id, properties]) => ({ id, properties }));
      return json({ total: results.length, results });
    }

    if ((m = url.pathname.match(/^\/crm\/objects\/[^/]+\/([^/]+)\/(\d+)\/associations\/default\/([^/]+)\/(\d+)$/)) && method === "PUT") {
      this.associations.add(`${m[1]}:${m[2]}->${m[3]}:${m[4]}`);
      return json({ status: "COMPLETE", results: [] });
    }

    return json({ message: `fake: unhandled ${method} ${url.pathname}` }, 404);
  };
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}
