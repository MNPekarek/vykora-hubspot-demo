import type { HubSpotClient, ObjectTypeId } from "./client";

/**
 * Default (unlabeled) association between two records:
 * PUT /crm/objects/{version}/{fromType}/{fromId}/associations/default/{toType}/{toId}
 *
 * A PUT that links two already-linked records leaves them linked, so
 * re-running it on a retry is harmless.
 */
export async function associateDefault(
  hs: HubSpotClient,
  from: { type: ObjectTypeId; id: string },
  to: { type: ObjectTypeId; id: string },
): Promise<void> {
  await hs.request("PUT", hs.objectsPath(from.type, `/${from.id}/associations/default/${to.type}/${to.id}`));
}
