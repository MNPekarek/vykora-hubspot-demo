import { ObjectType, type HubSpotClient } from "@/lib/hubspot/client";
import { associateDefault } from "@/lib/hubspot/associations";
import { companyDomainFromEmail, findOrCreateCompany } from "@/lib/hubspot/companies";
import { upsertContact } from "@/lib/hubspot/contacts";
import { ensureDeal } from "@/lib/hubspot/deals";
import { serviceById, timelineLabel } from "@/lib/form/config";
import type { Submission } from "@/lib/form/schema";

export interface SyncOptions {
  pipeline: string;
  dealStage: string;
}

export interface SyncResult {
  contactId: string;
  companyId: string | null;
  dealId: string;
  created: { contact: boolean; company: boolean; deal: boolean };
}

/**
 * Pushes one confirmed submission to HubSpot. Every step is idempotent, so
 * the whole function can be re-run with the same input (double click, network
 * retry, user pressing "try again") and HubSpot ends in the same state:
 *
 *   contact  upsert by email
 *   company  search by domain, else upsert by unique domain key (skipped for gmail & co.)
 *   deal     search by submission id, else upsert by that unique id
 *   links    PUT default associations (re-linking is a no-op)
 *
 * Pure orchestration: no env, no framework, no database, so it's unit-testable
 * against a fake HubSpot.
 */
export async function syncToHubSpot(
  hs: HubSpotClient,
  s: Submission,
  opts: SyncOptions,
): Promise<SyncResult> {
  const service = serviceById(s.service.serviceId);
  const domain = companyDomainFromEmail(s.contact.email);

  // Contact and company don't depend on each other: run them together.
  const [contact, company] = await Promise.all([
    upsertContact(hs, {
      email: s.contact.email,
      firstName: s.contact.firstName,
      lastName: s.contact.lastName,
      phone: s.contact.phone || undefined,
      company: s.contact.company || undefined,
      state: s.location.state,
      city: s.location.city,
      country: "United States",
    }),
    domain ? findOrCreateCompany(hs, domain, s.contact.company || undefined) : Promise.resolve(null),
  ]);

  const deal = await ensureDeal(hs, {
    submissionId: s.submissionId,
    name: `${service?.label ?? s.service.serviceId} – ${s.contact.firstName} ${s.contact.lastName}`,
    amount: service?.estimatedValue,
    pipeline: opts.pipeline,
    stage: opts.dealStage,
    description: [
      `Timeline: ${timelineLabel(s.service.timeline)}`,
      `Location: ${s.location.city}, ${s.location.state}`,
      s.service.message ? `Message: ${s.service.message}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
  });

  const deal_ = { type: ObjectType.deal, id: deal.id };
  const contact_ = { type: ObjectType.contact, id: contact.id };
  await Promise.all([
    associateDefault(hs, deal_, contact_),
    company && associateDefault(hs, deal_, { type: ObjectType.company, id: company.id }),
    company && associateDefault(hs, contact_, { type: ObjectType.company, id: company.id }),
  ]);

  return {
    contactId: contact.id,
    companyId: company?.id ?? null,
    dealId: deal.id,
    created: { contact: contact.created, company: company?.created ?? false, deal: deal.created },
  };
}
