import { createClient, type Session } from "@supabase/supabase-js"

export type { Session }

/*
 * Supabase is used for signing in, and for nothing else (TECH-SPEC §5.4).
 * Every piece of data goes through our API; reading tables, RPC, storage or
 * realtime from here is forbidden by lint. This is the only file that may
 * import @supabase/supabase-js.
 */
const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined
const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined

export const supabase = createClient(url ?? "http://127.0.0.1:54321", key ?? "missing-publishable-key", {
  auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

/** The current access token, refreshed by supabase-js when needed; null when signed out. */
export const accessToken = async (): Promise<string | null> => (await supabase.auth.getSession()).data.session?.access_token ?? null

/** Google is the only way in (decision D7). The account picker always shows, for shared computers (SPEC CPT-09). */
export const signInWithGoogle = (redirectTo = `${window.location.origin}/`) =>
  supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo, queryParams: { prompt: "select_account" } } })

/** Ends the app session only; the Google session stays (SPEC CPT-09). */
export const signOut = () => supabase.auth.signOut()

/**
 * Development only (`pnpm dev:login`, see AGENTS.md): stores a session minted for a local test
 * account, as supabase-js would after a Google sign-in, so the signed-in screens can be tried
 * without a Google client. The local API accepts it because the local stack's key signed it.
 */
export const storeDevSession = (session: unknown): void => {
  if (!import.meta.env.DEV) return
  const storageKey = (supabase.auth as unknown as { readonly storageKey: string }).storageKey
  localStorage.setItem(storageKey, JSON.stringify(session))
}
