/**
 * End-to-end check against a real HubSpot account (use a test account):
 * sends one submission, retries it, then fires the same one concurrently,
 * and verifies HubSpot holds exactly one deal for it.
 *
 *   npm run hubspot:smoke
 */
import { randomUUID } from "node:crypto";
import { HubSpotClient, ObjectType, DEFAULT_API_VERSION } from "../lib/hubspot/client";
import { DEAL_SUBMISSION_KEY } from "../lib/hubspot/deals";
import type { SearchResponse } from "../lib/hubspot/types";
import { syncToHubSpot } from "../lib/submit/sync-to-hubspot";
import type { Submission } from "../lib/form/schema";

const hs = new HubSpotClient({
  accessToken: process.env.HUBSPOT_ACCESS_TOKEN ?? "",
  apiVersion: process.env.HUBSPOT_API_VERSION || DEFAULT_API_VERSION,
});
const opts = {
  pipeline: process.env.HUBSPOT_DEAL_PIPELINE || "default",
  dealStage: process.env.HUBSPOT_DEAL_STAGE || "appointmentscheduled",
};

const submission: Submission = {
  submissionId: randomUUID(),
  contact: {
    firstName: "Smoke",
    lastName: "Test",
    email: "smoke.test@acme-demo.io",
    company: "Acme Demo",
    phone: "",
  },
  location: { state: "Texas", city: "Austin" },
  service: { serviceId: "web", timeline: "asap", message: "Created by scripts/hubspot-smoke.ts" },
};

async function countDeals(): Promise<number> {
  const res = await hs.request<SearchResponse>("POST", hs.objectsPath(ObjectType.deal, "/search"), {
    filterGroups: [{ filters: [{ propertyName: DEAL_SUBMISSION_KEY, operator: "EQ", value: submission.submissionId }] }],
    limit: 10,
  });
  return res.total;
}

async function main() {
  console.log(`submissionId ${submission.submissionId}`);

  const first = await syncToHubSpot(hs, submission, opts);
  console.log("1st send   ", first);

  const retry = await syncToHubSpot(hs, submission, opts);
  console.log("retry      ", { dealId: retry.dealId, created: retry.created });

  const concurrent = await Promise.all([syncToHubSpot(hs, submission, opts), syncToHubSpot(hs, submission, opts)]);
  console.log("concurrent ", concurrent.map((r) => r.dealId));

  const ids = new Set([first.dealId, retry.dealId, ...concurrent.map((r) => r.dealId)]);
  console.log(ids.size === 1 ? "✔ every attempt resolved to the same deal" : `✘ ${ids.size} different deals!`);

  await new Promise((r) => setTimeout(r, 5000)); // let the search index catch up
  const n = await countDeals();
  console.log(n === 1 ? "✔ HubSpot search finds exactly 1 deal" : `✘ HubSpot search finds ${n} deals`);
  if (ids.size !== 1 || n !== 1) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
