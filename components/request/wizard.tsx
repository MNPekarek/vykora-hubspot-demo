"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { STEPS, useRequestStore } from "@/lib/form/store";
import { ContactForm, LocationForm, ServiceForm } from "./steps";
import { Review } from "./review";
import { Button } from "@/components/ui";

/** Rehydrates the persisted answers in the browser (never during SSR, so no mismatch). */
function useHydratedStore() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    Promise.resolve(useRequestStore.persist.rehydrate()).then(() => {
      useRequestStore.getState().ensureSubmissionId();
      setHydrated(true);
    });
  }, []);
  return hydrated;
}

export function RequestWizard() {
  const hydrated = useHydratedStore();
  const { step, submitted, reset } = useRequestStore();

  if (!hydrated) {
    return <div className="h-80 animate-pulse rounded-lg border border-border bg-surface" aria-busy="true" />;
  }

  if (submitted) {
    return (
      <div className="space-y-4 rounded-lg border border-border bg-surface p-6">
        <p className="font-medium">This request was already sent.</p>
        <p className="text-sm text-muted">
          Sending it again wouldn’t create anything new. Start a fresh request if you need something else.
        </p>
        <div className="flex gap-3">
          <Button type="button" onClick={reset}>
            Start a new request
          </Button>
          <Link href="/activity" className="self-center text-sm text-accent hover:underline">
            See it in the activity log
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <ol className="grid grid-cols-4 gap-2" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className="space-y-1.5">
            <div className={`h-1 rounded-full ${i <= step ? "bg-accent" : "bg-border"}`} />
            <p className={`text-xs ${i === step ? "font-medium" : "text-muted"}`}>
              {i + 1}. {label}
            </p>
          </li>
        ))}
      </ol>

      {step === 0 && <ContactForm />}
      {step === 1 && <LocationForm />}
      {step === 2 && <ServiceForm />}
      {step === 3 && <Review />}
    </div>
  );
}
