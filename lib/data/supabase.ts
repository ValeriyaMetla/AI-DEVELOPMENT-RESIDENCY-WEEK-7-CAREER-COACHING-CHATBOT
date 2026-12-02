import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client for the O*NET data layer.
 *
 * Security (OWASP: secure config / access control):
 *  - Uses the SERVICE-ROLE key, which must NEVER reach the browser. The
 *    `import "server-only"` above turns any client-side import of this module
 *    into a build error, and the key is read from a non-public env var
 *    (not prefixed NEXT_PUBLIC_), so Next.js never bundles it for the client.
 *  - The reference tables have RLS enabled with no policies, so only this
 *    service-role client can read them — the anon/public key is blocked.
 *
 * This module is the ONLY place that talks to Supabase (data-layer boundary).
 */

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (client) return client;

  // Tolerate a dashboard-copied URL with a trailing slash or "/rest/v1".
  const url = process.env.SUPABASE_URL?.trim()
    .replace(/\/+$/, "")
    .replace(/\/rest\/v1$/i, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in the server environment.",
    );
  }

  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}
