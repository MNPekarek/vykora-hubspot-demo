"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ContactStep, LocationStep, ServiceStep } from "./schema";

export const STEPS = ["About you", "Location", "Service", "Review"] as const;

interface RequestState {
  /** Idempotency key. Created once per request and reused on every retry. */
  submissionId: string;
  step: number;
  contact: Partial<ContactStep>;
  location: Partial<LocationStep>;
  service: Partial<ServiceStep>;
  /** Set once HubSpot confirmed; blocks a second submit of the same answers. */
  submitted: { dealId: string; at: string } | null;

  saveContact: (v: Partial<ContactStep>) => void;
  saveLocation: (v: Partial<LocationStep>) => void;
  saveService: (v: Partial<ServiceStep>) => void;
  goTo: (step: number) => void;
  markSubmitted: (dealId: string) => void;
  ensureSubmissionId: () => void;
  reset: () => void;
}

// The id is assigned in the browser after hydration (ensureSubmissionId),
// never during server rendering.
const fresh = (submissionId = "") => ({
  submissionId,
  step: 0,
  contact: {},
  location: {},
  service: {},
  submitted: null,
});

/**
 * Each step writes here and the state is persisted to sessionStorage,
 * so a refresh or an accidental back navigation loses nothing.
 * sessionStorage (not localStorage): answers don't outlive the tab, which
 * matters on shared computers.
 */
export const useRequestStore = create<RequestState>()(
  persist(
    (set) => ({
      ...fresh(),
      saveContact: (v) => set((s) => ({ contact: { ...s.contact, ...v } })),
      saveLocation: (v) => set((s) => ({ location: { ...s.location, ...v } })),
      saveService: (v) => set((s) => ({ service: { ...s.service, ...v } })),
      goTo: (step) => set({ step: Math.max(0, Math.min(step, STEPS.length - 1)) }),
      markSubmitted: (dealId) => set({ submitted: { dealId, at: new Date().toISOString() } }),
      ensureSubmissionId: () =>
        set((s) => (s.submissionId ? s : { submissionId: crypto.randomUUID() })),
      reset: () => set(fresh(crypto.randomUUID())),
    }),
    {
      name: "hubspot-demo-request-v1",
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: true,
    },
  ),
);
