import "server-only";
import { db } from "./supabase";

export interface WebhookEventRow {
  event_id: string;
  subscription_type: string;
  object_id: string | null;
  property_name: string | null;
  property_value: string | null;
  occurred_at: string | null;
  attempt_number: number | null;
  received_at: string;
}

export interface WebhookEventInsert {
  event_id: string;
  subscription_type: string;
  object_id: string | null;
  property_name: string | null;
  property_value: string | null;
  occurred_at: string | null;
  attempt_number: number | null;
  payload: unknown;
}

/**
 * HubSpot delivers at least once: the same event can arrive again after a
 * timeout or a 5xx. `event_id` is the primary key and duplicates are
 * ignored, so processing stays exactly-once from the app's point of view.
 * Returns how many events were new.
 */
export async function saveWebhookEvents(events: WebhookEventInsert[]): Promise<number | null> {
  const supabase = db();
  if (!supabase || events.length === 0) return supabase ? 0 : null;
  const { data, error } = await supabase
    .from("webhook_events")
    .upsert(events, { onConflict: "event_id", ignoreDuplicates: true })
    .select("event_id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

export async function recentWebhookEvents(limit = 20): Promise<WebhookEventRow[] | null> {
  const supabase = db();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("webhook_events")
    .select("event_id, subscription_type, object_id, property_name, property_value, occurred_at, attempt_number, received_at")
    .order("received_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data as WebhookEventRow[];
}
