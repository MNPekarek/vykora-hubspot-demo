import { z } from "zod";

/**
 * HubSpot sends a JSON array of events per request (batched).
 * Only the fields this app uses are required; the rest is kept in `payload`.
 */
export const webhookEvent = z.looseObject({
  eventId: z.union([z.number(), z.string()]),
  subscriptionType: z.string(),
  objectId: z.union([z.number(), z.string()]).optional(),
  propertyName: z.string().optional(),
  propertyValue: z.string().optional(),
  occurredAt: z.number().optional(),
  attemptNumber: z.number().optional(),
});
export const webhookBatch = z.array(webhookEvent);
export type WebhookEvent = z.infer<typeof webhookEvent>;

export function toRow(e: WebhookEvent) {
  return {
    event_id: String(e.eventId),
    subscription_type: e.subscriptionType,
    object_id: e.objectId === undefined ? null : String(e.objectId),
    property_name: e.propertyName ?? null,
    property_value: e.propertyValue ?? null,
    occurred_at: e.occurredAt ? new Date(e.occurredAt).toISOString() : null,
    attempt_number: e.attemptNumber ?? null,
    payload: e,
  };
}
