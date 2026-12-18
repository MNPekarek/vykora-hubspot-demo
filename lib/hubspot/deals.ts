import { ObjectType, type HubSpotClient } from "./client";
import { findOneByProperty, upsertByUniqueProperty } from "./records";
import type { UpsertResult } from "./types";

/** Custom deal property with hasUniqueValue=true, created by scripts/hubspot-setup.ts. */
export const DEAL_SUBMISSION_KEY = "demo_submission_id";

export interface DealInput {
  submissionId: string;
  name: string;
  amount?: number;
  pipeline: string;
  stage: string;
  description?: string;
}

/**
 * One form submission = one deal, no matter how many times it is sent.
 *
 * The browser generates `submissionId` when the form starts; it travels with
 * every retry. The deal stores it in a unique property, so:
 *
 * - Found by search: return it untouched. A retry must never move a deal
 *   back to the first stage after sales already advanced it.
 * - Not found: upsert by the unique property. If the search index lagged
 *   behind a create that already happened, or two requests race, the upsert
 *   lands on the same record instead of creating a second one.
 */
export async function ensureDeal(hs: HubSpotClient, d: DealInput): Promise<UpsertResult> {
  const existing = await findOneByProperty(hs, ObjectType.deal, DEAL_SUBMISSION_KEY, d.submissionId);
  if (existing) return { id: existing.id, created: false };

  return upsertByUniqueProperty(hs, ObjectType.deal, DEAL_SUBMISSION_KEY, d.submissionId, {
    [DEAL_SUBMISSION_KEY]: d.submissionId,
    dealname: d.name,
    amount: d.amount,
    pipeline: d.pipeline,
    dealstage: d.stage,
    description: d.description,
  });
}
