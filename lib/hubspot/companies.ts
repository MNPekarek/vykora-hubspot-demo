import { ObjectType, type HubSpotClient } from "./client";
import { findOneByProperty, upsertByUniqueProperty } from "./records";
import type { UpsertResult } from "./types";

/** Custom company property with hasUniqueValue=true, created by scripts/hubspot-setup.ts. */
export const COMPANY_DOMAIN_KEY = "demo_domain_key";

/** Personal mailbox providers: a gmail.com address does not mean the person works at "Gmail". */
const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.com.ar", "ymail.com", "hotmail.com",
  "hotmail.com.ar", "outlook.com", "live.com", "msn.com", "icloud.com", "me.com", "mac.com",
  "aol.com", "proton.me", "protonmail.com", "gmx.com", "gmx.net", "zoho.com", "yandex.com",
  "mail.com", "fastmail.com", "hey.com", "pm.me",
]);

/** Domain from an email, lowercased, without a leading "www.". Null for personal providers. */
export function companyDomainFromEmail(email: string): string | null {
  const at = email.lastIndexOf("@");
  if (at < 0) return null;
  const domain = email.slice(at + 1).trim().toLowerCase().replace(/^www\./, "");
  if (!domain.includes(".") || FREE_EMAIL_DOMAINS.has(domain)) return null;
  return domain;
}

/**
 * HubSpot's API does not deduplicate companies by domain (the UI and the
 * auto-association setting do, the API does not). Strategy:
 *
 * 1. Search by `domain`: reuses companies created by sales, imports or
 *    HubSpot's own auto-association, which never carry our custom key.
 * 2. Not found: upsert by `demo_domain_key` (unique). Two concurrent
 *    submissions from the same domain converge on one record instead of
 *    racing two creates, and a search index that lags behind a fresh create
 *    can't cause a duplicate either.
 */
export async function findOrCreateCompany(
  hs: HubSpotClient,
  domain: string,
  name?: string,
): Promise<UpsertResult> {
  const existing = await findOneByProperty(hs, ObjectType.company, "domain", domain);
  if (existing) return { id: existing.id, created: false };

  return upsertByUniqueProperty(hs, ObjectType.company, COMPANY_DOMAIN_KEY, domain, {
    domain,
    name: name || domain,
  });
}
