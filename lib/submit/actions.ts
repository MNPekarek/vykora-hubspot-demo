"use server";

import { HubSpotError, hubspotFromEnv } from "@/lib/hubspot/client";
import { companyDomainFromEmail } from "@/lib/hubspot/companies";
import { submissionSchema } from "@/lib/form/schema";
import { markProcessing, markResult } from "@/lib/db/submissions";
import { allowSubmission } from "@/lib/db/rate-limit";
import { clientIp, hashIp } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { headers } from "next/headers";
import { syncToHubSpot } from "./sync-to-hubspot";

export type SubmitResult =
  | { ok: true; dealId: string; created: boolean }
  | {
      ok: false;
      error: string;
      retryable: boolean;
      /** The Turnstile token was rejected: the widget must produce a new one. */
      reverify?: boolean;
      fieldErrors?: Record<string, string[]>;
    };

/**
 * Server Function called once, from the review step. The browser sends the
 * whole form plus its submissionId; the server re-validates everything
 * (never trust the client) and only then talks to HubSpot.
 */
export async function submitRequest(input: unknown, turnstileToken?: unknown): Promise<SubmitResult> {
  const parsed = submissionSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return { ok: false, error: "Some fields are invalid.", retryable: false, fieldErrors };
  }
  const s = parsed.data;

  // Abuse protection, cheapest first: a bot without a valid Turnstile token
  // never reaches the rate-limit table or HubSpot.
  const ip = clientIp(await headers());
  const human = await verifyTurnstile({
    secret: process.env.TURNSTILE_SECRET_KEY,
    token: typeof turnstileToken === "string" ? turnstileToken : undefined,
    remoteip: ip,
    production: process.env.VERCEL_ENV === "production",
  });
  if (!human.ok) {
    console.warn("[submit] turnstile rejected", { reason: human.reason, codes: human.codes });
    return {
      ok: false,
      error: "We couldn't verify you're human. Please complete the check and try again.",
      retryable: true,
      reverify: true,
    };
  }

  const salt = process.env.RATE_LIMIT_SALT || "vykora-hubspot-demo";
  if (ip && !(await allowSubmission(hashIp(ip, salt), s.submissionId))) {
    return {
      ok: false,
      error: "Too many requests from your network. Please try again in an hour.",
      retryable: false,
    };
  }

  await markProcessing({
    submission_id: s.submissionId,
    email_domain: s.contact.email.split("@")[1] ?? null,
    first_name: s.contact.firstName,
    service_id: s.service.serviceId,
    state: s.location.state,
  });

  try {
    const result = await syncToHubSpot(hubspotFromEnv(), s, {
      pipeline: process.env.HUBSPOT_DEAL_PIPELINE || "default",
      dealStage: process.env.HUBSPOT_DEAL_STAGE || "appointmentscheduled",
    });
    await markResult(s.submissionId, {
      status: "synced",
      contact_id: result.contactId,
      company_id: result.companyId,
      deal_id: result.dealId,
    });
    console.info("[submit] synced", {
      submissionId: s.submissionId,
      corporateDomain: companyDomainFromEmail(s.contact.email) !== null,
      ...result.created,
    });
    return { ok: true, dealId: result.dealId, created: result.created.deal };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await markResult(s.submissionId, { status: "failed", last_error: message.slice(0, 500) });
    console.error("[submit] failed", { submissionId: s.submissionId, err });
    const retryable = err instanceof HubSpotError ? err.retryable : true;
    // Never leak HubSpot internals to the browser.
    return {
      ok: false,
      error: retryable
        ? "We couldn't reach our CRM. Your answers are saved: please try again."
        : "We couldn't process your request. Please contact us directly.",
      retryable,
    };
  }
}
