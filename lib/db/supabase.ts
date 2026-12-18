import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client using the secret (service role) key.
 * The tables have RLS enabled and no policies, so the public anon key
 * can't read or write them: only this server can.
 *
 * Supabase is optional. Without it the HubSpot sync still works; the
 * activity page and the webhook log are simply disabled.
 */
let client: SupabaseClient | null | undefined;

export function db(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  client = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return client;
}
