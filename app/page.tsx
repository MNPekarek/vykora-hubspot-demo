import Link from "next/link";
import { brand } from "@/lib/form/config";

const points = [
  ["Saved at every step", "Answers persist in the browser between steps and survive a refresh. Nothing reaches the CRM until you confirm."],
  ["Contact by email", "Contacts are upserted by email: the same person submitting twice updates one record."],
  ["Deals that never duplicate", "Each submission carries a unique ID stored on the deal, so double clicks and retries resolve to the same deal."],
  ["Companies by domain", "Work emails find or create a company by domain; Gmail-style addresses don't create fake companies."],
  ["Webhook back to the app", "HubSpot notifies the app when a deal changes stage. Signatures are verified and redeliveries ignored."],
];

export default function Home() {
  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <p className="text-sm font-medium text-accent">Next.js + TypeScript + HubSpot</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{brand.name}</h1>
        <p className="max-w-xl text-muted">{brand.tagline}</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/request"
            className="rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground hover:opacity-90"
          >
            Request a quote
          </Link>
          <Link
            href="/activity"
            className="rounded-md border border-border bg-surface px-4 py-2.5 text-sm font-medium hover:border-foreground/30"
          >
            See live activity
          </Link>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface p-6">
        <h2 className="mb-4 font-semibold">What this demo shows</h2>
        <ul className="space-y-3 text-sm">
          {points.map(([title, body]) => (
            <li key={title}>
              <span className="font-medium">{title}.</span> <span className="text-muted">{body}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
