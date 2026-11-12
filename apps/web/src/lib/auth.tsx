import { createContext, use, useEffect, useState, type ReactNode } from "react"
import { supabase, type Session } from "./supabase"

/** The Supabase session, or null when signed out; `undefined` while it is being restored. */
const SessionContext = createContext<Session | null | undefined>(undefined)

export function SessionProvider({ children }: { readonly children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])
  return <SessionContext value={session}>{children}</SessionContext>
}

export const useSession = (): Session | null | undefined => use(SessionContext)
