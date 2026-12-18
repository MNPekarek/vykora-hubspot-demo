export type Properties = Record<string, string | number | boolean | null | undefined>;

export interface CrmRecord {
  id: string;
  properties: Record<string, string | null>;
  createdAt?: string;
  updatedAt?: string;
  archived?: boolean;
}

/** POST .../batch/upsert response. `new` tells created vs updated. */
export interface BatchUpsertResponse {
  status: "COMPLETE" | "PENDING" | "PROCESSING" | "CANCELED";
  results: Array<CrmRecord & { new?: boolean }>;
  numErrors?: number;
  errors?: unknown[];
}

/** POST .../search response. */
export interface SearchResponse {
  total: number;
  results: CrmRecord[];
}

export interface UpsertResult {
  id: string;
  created: boolean;
}
