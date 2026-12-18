import "server-only";
import { db } from "./supabase";
import { RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MINUTES } from "@/lib/security/rate-limit";

/**
 * True when this IP may submit. Without Supabase there is no limit (local dev).
 * If the check itself fails, allow: Turnstile still stands in front, and
 * losing a real lead is worse than letting one extra request through.
 */
export async function allowSubmission(ipHash: string, submissionId: string): Promise<boolean> {
  const supabase = db();
  if (!supabase) return true;
  const { data, error } = await supabase.rpc("check_rate_limit", {
    p_ip_hash: ipHash,
    p_submission_id: submissionId,
    p_max: RATE_LIMIT_MAX,
    p_window_minutes: RATE_LIMIT_WINDOW_MINUTES,
  });
  if (error) {
    console.error("[rate-limit] check failed, allowing", error.message);
    return true;
  }
  return data === true;
}
