import { HubSpotError, type HubSpotClient, type ObjectTypeId } from "./client";
import type { BatchUpsertResponse, CrmRecord, Properties, SearchResponse, UpsertResult } from "./types";

/** Drop undefined/empty values so an upsert never blanks a field the user left empty. */
export function compact(props: Properties): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    const s = String(v).trim();
    if (s !== "") out[k] = s;
  }
  return out;
}

/** Create-or-update one record by a unique property (email, or a custom hasUniqueValue property). */
export async function upsertByUniqueProperty(
  hs: HubSpotClient,
  objectType: ObjectTypeId,
  idProperty: string,
  idValue: string,
  properties: Properties,
): Promise<UpsertResult> {
  const res = await hs.request<BatchUpsertResponse>("POST", hs.objectsPath(objectType, "/batch/upsert"), {
    inputs: [{ id: idValue, idProperty, properties: compact(properties) }],
  });
  const record = res.results?.[0];
  if (!record) {
    throw new HubSpotError(`Upsert on ${objectType} returned no result`, 502, undefined, undefined, res);
  }
  return { id: record.id, created: record.new === true };
}

/** First record whose property equals value, oldest first (the oldest is the canonical one). */
export async function findOneByProperty(
  hs: HubSpotClient,
  objectType: ObjectTypeId,
  propertyName: string,
  value: string,
  properties: string[] = [],
): Promise<CrmRecord | null> {
  const res = await hs.request<SearchResponse>("POST", hs.objectsPath(objectType, "/search"), {
    filterGroups: [{ filters: [{ propertyName, operator: "EQ", value }] }],
    sorts: [{ propertyName: "createdate", direction: "ASCENDING" }],
    properties: [propertyName, ...properties],
    limit: 1,
  });
  return res.results?.[0] ?? null;
}
