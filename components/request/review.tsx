"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { serviceById, timelineLabel } from "@/lib/form/config";
import { submissionSchema } from "@/lib/form/schema";
import { useRequestStore } from "@/lib/form/store";
import { submitRequest } from "@/lib/submit/actions";
import { Button } from "@/components/ui";
import { Turnstile, TURNSTILE_SITE_KEY } from "./turnstile";

function Section(props: { title: string; step: number; rows: [string, string | undefined][] }) {
  const goTo = useRequestStore((s) => s.goTo);
  return (
    <section className="space-y-2 border-b border-border pb-4 last:border-0 last:pb-0">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{props.title}</h3>
        <button type="button" onClick={() => goTo(props.step)} className="text-xs text-accent hover:underline">
          Edit
        </button>
      </div>
      <dl className="grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
        {props.rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="whitespace-pre-line break-words">{v}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}

export function Review() {
  const router = useRouter();
  const { submissionId, contact, location, service, markSubmitted } = useRequestStore();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const payload = { submissionId, contact, location, service };
  const complete = submissionSchema.safeParse(payload).success;
  const verified = !TURNSTILE_SITE_KEY || token !== null;

  function confirm() {
    setError(null);
    startTransition(async () => {
      // The same submissionId goes with every attempt: retrying can't duplicate the deal.
      const res = await submitRequest(payload, token ?? undefined);
      if (res.ok) {
        markSubmitted(res.dealId);
        router.push("/request/thanks");
      } else {
        setError(res.error);
        // Turnstile tokens are single-use: get a fresh one for the next attempt.
        setResetKey((k) => k + 1);
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
        <Section
          title="About you"
          step={0}
          rows={[
            ["Name", `${contact.firstName ?? ""} ${contact.lastName ?? ""}`.trim()],
            ["Email", contact.email],
            ["Company", contact.company],
            ["Phone", contact.phone],
          ]}
        />
        <Section title="Location" step={1} rows={[["City", location.city], ["State", location.state]]} />
        <Section
          title="Service"
          step={2}
          rows={[
            ["Service", service.serviceId && serviceById(service.serviceId)?.label],
            ["Timeline", service.timeline && timelineLabel(service.timeline)],
            ["Message", service.message],
          ]}
        />
      </div>

      {!complete && (
        <p role="alert" className="text-sm text-danger">
          Some answers are missing. Use “Edit” to complete them.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
          {error}
        </p>
      )}

      <Turnstile onToken={setToken} resetKey={resetKey} />

      <p className="text-xs text-muted">
        By confirming, your details are sent to our CRM (HubSpot) so we can prepare a quote.
      </p>

      <div className="flex justify-between">
        <Button type="button" variant="ghost" onClick={() => useRequestStore.getState().goTo(2)} disabled={pending}>
          Back
        </Button>
        <Button type="button" onClick={confirm} disabled={!complete || !verified || pending}>
          {pending ? "Sending…" : error ? "Try again" : "Confirm and send"}
        </Button>
      </div>
    </div>
  );
}
