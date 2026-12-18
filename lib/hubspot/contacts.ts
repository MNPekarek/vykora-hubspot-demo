import { ObjectType, type HubSpotClient } from "./client";
import { upsertByUniqueProperty } from "./records";
import type { UpsertResult } from "./types";

export interface ContactInput {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  company?: string;
  state?: string;
  city?: string;
  country?: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Email is HubSpot's natural unique key for contacts, so batch upsert with
 * idProperty=email creates the contact once and updates it on every later
 * submission. No search-then-create race.
 */
export function upsertContact(hs: HubSpotClient, c: ContactInput): Promise<UpsertResult> {
  const email = normalizeEmail(c.email);
  return upsertByUniqueProperty(hs, ObjectType.contact, "email", email, {
    email,
    firstname: c.firstName,
    lastname: c.lastName,
    phone: c.phone,
    company: c.company,
    state: c.state,
    city: c.city,
    country: c.country,
  });
}
