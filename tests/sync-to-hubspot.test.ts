import { beforeEach, describe, expect, it } from "vitest";
import { syncToHubSpot } from "@/lib/submit/sync-to-hubspot";
import { ObjectType } from "@/lib/hubspot/client";
import type { Submission } from "@/lib/form/schema";
import { FakeHubSpot } from "./support/fake-hubspot";

const opts = { pipeline: "default", dealStage: "appointmentscheduled" };

function submission(overrides: Partial<{ id: string; email: string; company: string }> = {}): Submission {
  return {
    submissionId: overrides.id ?? "6f1c1f3e-8f7a-4f55-9c3e-2b1d0f6a9a11",
    contact: {
      firstName: "Ada",
      lastName: "Lovelace",
      email: overrides.email ?? "ada@acme.io",
      company: overrides.company ?? "Acme",
      phone: "",
    },
    location: { state: "Texas", city: "Austin" },
    service: { serviceId: "bookkeeping", timeline: "asap", message: "" },
  };
}

describe("syncToHubSpot", () => {
  let fake: FakeHubSpot;
  beforeEach(() => {
    fake = new FakeHubSpot();
  });

  it("creates contact, company and deal, and links them", async () => {
    const r = await syncToHubSpot(fake.client(), submission(), opts);

    expect(r.created).toEqual({ contact: true, company: true, deal: true });
    expect(fake.all(ObjectType.contact)).toHaveLength(1);
    expect(fake.all(ObjectType.company)).toHaveLength(1);
    expect(fake.all(ObjectType.deal)).toHaveLength(1);
    expect(fake.all(ObjectType.deal)[0]).toMatchObject({
      demo_submission_id: submission().submissionId,
      dealstage: "appointmentscheduled",
      amount: "900",
    });
    expect([...fake.associations].sort()).toEqual(
      [
        `0-1:${r.contactId}->0-2:${r.companyId}`,
        `0-3:${r.dealId}->0-1:${r.contactId}`,
        `0-3:${r.dealId}->0-2:${r.companyId}`,
      ].sort(),
    );
  });

  it("is idempotent: the same submission sent three times leaves one of everything", async () => {
    const first = await syncToHubSpot(fake.client(), submission(), opts);
    const second = await syncToHubSpot(fake.client(), submission(), opts);
    const third = await syncToHubSpot(fake.client(), submission(), opts);

    expect(second.dealId).toBe(first.dealId);
    expect(third.dealId).toBe(first.dealId);
    expect(second.created).toEqual({ contact: false, company: false, deal: false });
    expect(fake.all(ObjectType.contact)).toHaveLength(1);
    expect(fake.all(ObjectType.company)).toHaveLength(1);
    expect(fake.all(ObjectType.deal)).toHaveLength(1);
    expect(fake.associations.size).toBe(3);
  });

  it("does not reset the stage of a deal that sales already moved", async () => {
    const first = await syncToHubSpot(fake.client(), submission(), opts);
    fake.records.get(ObjectType.deal)!.get(first.dealId)!.dealstage = "contractsent";

    await syncToHubSpot(fake.client(), submission(), opts);

    expect(fake.all(ObjectType.deal)[0].dealstage).toBe("contractsent");
  });

  it("still converges to one deal when the search index lags behind the first write", async () => {
    await syncToHubSpot(fake.client(), submission(), opts);
    fake.searchLag = true; // search returns nothing, as right after a create
    await syncToHubSpot(fake.client(), submission(), opts);

    expect(fake.all(ObjectType.deal)).toHaveLength(1);
    expect(fake.all(ObjectType.company)).toHaveLength(1);
  });

  it("two concurrent submissions from the same domain share one company", async () => {
    await Promise.all([
      syncToHubSpot(fake.client(), submission({ id: "11111111-1111-4111-8111-111111111111", email: "a@acme.io" }), opts),
      syncToHubSpot(fake.client(), submission({ id: "22222222-2222-4222-8222-222222222222", email: "b@acme.io" }), opts),
    ]);

    expect(fake.all(ObjectType.company)).toHaveLength(1);
    expect(fake.all(ObjectType.contact)).toHaveLength(2);
    expect(fake.all(ObjectType.deal)).toHaveLength(2);
  });

  it("reuses a company that already exists in HubSpot (created by sales, without our key)", async () => {
    const existing = fake.seed(ObjectType.company, { domain: "acme.io", name: "ACME Inc." });

    const r = await syncToHubSpot(fake.client(), submission(), opts);

    expect(r.companyId).toBe(existing);
    expect(fake.all(ObjectType.company)).toHaveLength(1);
  });

  it("same person, new request: one contact, two deals", async () => {
    await syncToHubSpot(fake.client(), submission({ id: "11111111-1111-4111-8111-111111111111" }), opts);
    await syncToHubSpot(fake.client(), submission({ id: "22222222-2222-4222-8222-222222222222", email: "ADA@acme.io" }), opts);

    expect(fake.all(ObjectType.contact)).toHaveLength(1);
    expect(fake.all(ObjectType.deal)).toHaveLength(2);
  });

  it("does not create a company for personal email providers", async () => {
    const r = await syncToHubSpot(fake.client(), submission({ email: "ada@gmail.com" }), opts);

    expect(r.companyId).toBeNull();
    expect(fake.all(ObjectType.company)).toHaveLength(0);
    expect(fake.associations.size).toBe(1); // deal -> contact only
  });

  it("survives transient HubSpot errors through retries", async () => {
    fake.failNext = [429, 503];
    const r = await syncToHubSpot(fake.client(), submission(), opts);

    expect(r.dealId).toBeTruthy();
    expect(fake.all(ObjectType.deal)).toHaveLength(1);
  });
});
