import { AuthClient, type Session } from "@supabase/auth-js"

export type { Session }

/*
 * Supabase is used for signing in, and for nothing else (TECH-SPEC §5.4).
 * Every piece of data goes through our API, so only Supabase's auth client is
 * loaded (not supabase-js with its database, storage and realtime clients).
 * This is the only file that may import a @supabase package.
 */
const url = (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ?? "http://127.0.0.1:54321"
const key = (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) ?? "missing-publishable-key"
const base = new URL(url.trim().endsWith("/") ? url.trim() : `${url.trim()}/`)

/** Where the session is kept: the name supabase-js gave it, so a session saved before stays signed in. */
const storageKey = `sb-${base.hostname.split(".")[0] ?? ""}-auth-token`

export const auth = new AuthClient({
  url: new URL("auth/v1", base).href,
  headers: { Authorization: `Bearer ${key}`, apikey: key },
  storageKey,
  flowType: "pkce",
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: true,
})

/** The current access token, refreshed by the auth client when needed; null when signed out. */
export const accessToken = async (): Promise<string | null> => (await auth.getSession()).data.session?.access_token ?? null

/** Google is the only way in (decision D7). The account picker always shows, for shared computers (SPEC CPT-09). */
export const signInWithGoogle = (redirectTo = `${window.location.origin}/`) =>
  auth.signInWithOAuth({ provider: "google", options: { redirectTo, queryParams: { prompt: "select_account" } } })

/** Ends the app session only; the Google session stays (SPEC CPT-09). */
export const signOut = () => auth.signOut()

/**
 * Development only (`pnpm dev:login`, see AGENTS.md): stores a session minted for a local test
 * account, as the auth client would after a Google sign-in, so the signed-in screens can be tried
 * without a Google client. The local API accepts it because the local stack's key signed it.
 */
export const storeDevSession = (session: unknown): void => {
  if (!import.meta.env.DEV) return
  localStorage.setItem(storageKey, JSON.stringify(session))
}
