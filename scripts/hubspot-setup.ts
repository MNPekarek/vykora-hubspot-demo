/**
 * One-time HubSpot setup: creates the two custom unique-value properties the
 * idempotency strategy relies on. Safe to run again (existing properties are
 * reported and skipped).
 *
 *   npm run hubspot:setup
 */
import { HubSpotClient, HubSpotError, ObjectType, DEFAULT_API_VERSION } from "../lib/hubspot/client";
import { DEAL_SUBMISSION_KEY } from "../lib/hubspot/deals";
import { COMPANY_DOMAIN_KEY } from "../lib/hubspot/companies";

const hs = new HubSpotClient({
  accessToken: process.env.HUBSPOT_ACCESS_TOKEN ?? "",
  apiVersion: process.env.HUBSPOT_API_VERSION || DEFAULT_API_VERSION,
});

const properties = [
  {
    objectType: ObjectType.deal,
    body: {
      name: DEAL_SUBMISSION_KEY,
      label: "Demo submission ID",
      description: "Idempotency key: one form submission maps to exactly one deal.",
      groupName: "dealinformation",
      type: "string",
      fieldType: "text",
      hasUniqueValue: true,
    },
  },
  {
    objectType: ObjectType.company,
    body: {
      name: COMPANY_DOMAIN_KEY,
      label: "Demo domain key",
      description: "Unique normalized domain used to upsert companies without duplicates.",
      groupName: "companyinformation",
      type: "string",
      fieldType: "text",
      hasUniqueValue: true,
    },
  },
];

async function main() {
  for (const { objectType, body } of properties) {
    try {
      await hs.request("POST", hs.propertiesPath(objectType), body);
      console.log(`✔ created ${objectType}.${body.name}`);
    } catch (err) {
      if (err instanceof HubSpotError && err.status === 409) {
        console.log(`• ${objectType}.${body.name} already exists`);
        continue;
      }
      throw err;
    }
  }
}

main().catch((err) => {
  console.error(err instanceof HubSpotError ? `${err.status} ${err.message}` : err);
  process.exit(1);
});
