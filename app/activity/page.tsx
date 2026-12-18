import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { recentSubmissions, type SubmissionRow } from "@/lib/db/submissions";
import { recentWebhookEvents, type WebhookEventRow } from "@/lib/db/webhook-events";
import { serviceById } from "@/lib/form/config";
import { AutoRefresh } from "./auto-refresh";

export const metadata: Metadata = { title: "Live activity" };

/** Labels for HubSpot's default sales pipeline stages; unknown ids are shown as-is. */
const STAGES: Record<string, string> = {
  appointmentscheduled: "Appointment scheduled",
  qualifiedtobuy: "Qualified to buy",
  presentationscheduled: "Presentation scheduled",
  decisionmakerboughtin: "Decision maker bought-in",
  contractsent: "Contract sent",
  closedwon: "Closed won",
  closedlost: "Closed lost",
};

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : "—";

export default function ActivityPage() {
  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Live activity</h1>
          <p className="text-sm text-muted">
            Form submissions going to HubSpot, and HubSpot webhooks coming back. Only first names and email domains are
            shown.
          </p>
        </div>
        <AutoRefresh seconds={5} />
      </div>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg border border-border bg-surface" />}>
        <ActivityData />
      </Suspense>
    </div>
  );
}

async function ActivityData() {
  await connection(); // always read fresh at request time
  const [submissions, events] = await Promise.all([recentSubmissions(), recentWebhookEvents()]);

  if (submissions === null || events === null) {
    return (
      <p className="rounded-lg border border-border bg-surface p-5 text-sm text-muted">
        Activity logging is off: set <code>SUPABASE_URL</code> and <code>SUPABASE_SECRET_KEY</code> to enable it. The
        HubSpot sync works without it.
      </p>
    );
  }

  const byDeal = new Map(submissions.filter((s) => s.deal_id).map((s) => [s.deal_id!, s]));

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">App → HubSpot</h2>
        {submissions.length === 0 && <Empty>No submissions yet.</Empty>}
        <ul className="space-y-2">
          {submissions.map((s) => (
            <SubmissionItem key={s.submission_id} s={s} />
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">HubSpot → App (webhooks)</h2>
        {events.length === 0 && <Empty>No webhook events yet. Move a deal to another stage in HubSpot.</Empty>}
        <ul className="space-y-2">
          {events.map((e) => (
            <EventItem key={e.event_id} e={e} submission={e.object_id ? byDeal.get(e.object_id) : undefined} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted">{children}</p>;
}

function SubmissionItem({ s }: { s: SubmissionRow }) {
  const tone =
    s.status === "synced" ? "text-accent" : s.status === "failed" ? "text-danger" : "text-muted";
  return (
    <li className="rounded-md border border-border bg-surface p-3 text-sm">
      <div className="flex justify-between gap-2">
        <span className="font-medium">
          {s.first_name ?? "Someone"} <span className="font-normal text-muted">@{s.email_domain}</span>
        </span>
        <span className={`text-xs font-medium ${tone}`}>{s.status}</span>
      </div>
      <p className="text-muted">
        {serviceById(s.service_id ?? "")?.label ?? s.service_id} · {s.state}
      </p>
      <p className="mt-1 font-mono text-xs text-muted">
        deal {s.deal_id ?? "—"} · company {s.company_id ?? "none"} · attempts {s.attempts}
      </p>
      <p className="text-xs text-muted">{time(s.created_at)}</p>
    </li>
  );
}

function EventItem({ e, submission }: { e: WebhookEventRow; submission?: SubmissionRow }) {
  const isStage = e.property_name === "dealstage";
  return (
    <li className="rounded-md border border-border bg-surface p-3 text-sm">
      <p className="font-medium">
        {isStage
          ? `Deal moved to “${STAGES[e.property_value ?? ""] ?? e.property_value}”`
          : `${e.subscription_type}${e.property_name ? ` · ${e.property_name} = ${e.property_value}` : ""}`}
      </p>
      <p className="text-muted">{submission ? `${submission.first_name}’s request` : `Object ${e.object_id ?? "—"}`}</p>
      <p className="mt-1 font-mono text-xs text-muted">
        event {e.event_id} · attempt {e.attempt_number ?? 1}
      </p>
      <p className="text-xs text-muted">{time(e.occurred_at ?? e.received_at)}</p>
    </li>
  );
}
