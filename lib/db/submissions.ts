import "server-only";
import { db } from "./supabase";

export type SubmissionStatus = "processing" | "synced" | "failed";

export interface SubmissionRow {
  submission_id: string;
  status: SubmissionStatus;
  email_domain: string | null;
  first_name: string | null;
  service_id: string | null;
  state: string | null;
  contact_id: string | null;
  company_id: string | null;
  deal_id: string | null;
  attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

/** Record that a sync attempt started. Keyed by submission_id, so retries update the same row. */
export async function markProcessing(row: {
  submission_id: string;
  email_domain: string | null;
  first_name: string;
  service_id: string;
  state: string;
}): Promise<void> {
  const supabase = db();
  if (!supabase) return;
  const { error } = await supabase.rpc("start_submission_attempt", {
    p_submission_id: row.submission_id,
    p_email_domain: row.email_domain,
    p_first_name: row.first_name,
    p_service_id: row.service_id,
    p_state: row.state,
  });
  if (error) console.error("[db] markProcessing", error.message);
}

export async function markResult(
  submissionId: string,
  patch:
    | { status: "synced"; contact_id: string; company_id: string | null; deal_id: string }
    | { status: "failed"; last_error: string },
): Promise<void> {
  const supabase = db();
  if (!supabase) return;
  const { error } = await supabase.from("submissions").update(patch).eq("submission_id", submissionId);
  if (error) console.error("[db] markResult", error.message);
}

export async function recentSubmissions(limit = 20): Promise<SubmissionRow[] | null> {
  const supabase = db();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("submissions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data as SubmissionRow[];
}
