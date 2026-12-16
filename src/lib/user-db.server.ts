/** Server-only helpers for acting as a verified user inside raw HTTP routes. */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Builds a Supabase client that runs Data API calls as the owner of the given
 * access token (RLS applies as that user). Used by raw server routes such as
 * /api/chat, which sit outside the createServerFn auth middleware.
 */
export function userDb(accessToken: string | null): SupabaseClient<Database> {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        // Opaque sb_ keys are not JWTs: drop the default bearer and send apikey.
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/**
 * Verifies the Bearer token on a request and returns the user id, or null when
 * the request is anonymous / the token is no longer valid. Never throws.
 */
export async function userIdFromRequest(
  request: Request,
): Promise<{ userId: string; token: string } | null> {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  const client = userDb(token);
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return { userId: data.user.id, token };
}
