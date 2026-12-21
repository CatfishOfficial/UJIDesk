import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * The Supabase project behind accounts, or null when this build has none set up
 * (SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY missing; see vite.config.ts). Then
 * accounts stay hidden and UJI works exactly as it does without them, on this
 * device only. The publishable key is meant to be public: row-level security in
 * supabase/migrations decides who can read and write what.
 */
const url = __SUPABASE_URL__ || undefined;
const key = __SUPABASE_PUBLISHABLE_KEY__ || undefined;

/**
 * What brought the page here, read before the client tidies the address bar:
 * "signup" for an email-confirmation link, "recovery" for a forgot-password link.
 */
export const arrivedVia = typeof location === 'undefined' ? null : new URLSearchParams(location.hash.slice(1)).get('type');

export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;

/**
 * The signed-in student's token, for the photo reader and the Terminal's AI:
 * with it, the server counts their limits per student rather than per network
 * (a whole class can share one school address). Nothing when signed out.
 */
export async function authHeaders(): Promise<Record<string, string>> {
  if (!supabase) return {};
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
