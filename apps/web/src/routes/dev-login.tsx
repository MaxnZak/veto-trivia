import { createFileRoute, Navigate } from "@tanstack/react-router"
import { useState } from "react"
import { storeDevSession } from "@/lib/supabase"

/*
 * Development only: the link printed by `pnpm dev:login` lands here with a
 * session for a local test account in its hash. It is stored, and the app
 * reloads signed in. A production build sends this address to the home page.
 */
export const Route = createFileRoute("/dev-login")({ component: DevLogin })

function DevLogin() {
  const [failed] = useState(() => {
    if (!import.meta.env.DEV) return true
    try {
      const encoded = new URLSearchParams(window.location.hash.slice(1)).get("session")
      if (!encoded) return true
      storeDevSession(JSON.parse(atob(encoded.replace(/-/g, "+").replace(/_/g, "/"))))
      // A full reload, so the auth client reads the stored session from the start.
      window.location.replace("/home")
      return false
    } catch {
      return true
    }
  })
  if (failed) return <Navigate to="/" />
  return null
}
