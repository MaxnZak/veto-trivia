import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fakeServer } from "./app"
import { playedSession } from "./fixtures"

/* SPEC D10: the names already on a practice's records are offered when a player is added. */

vi.mock("@/lib/supabase", () => ({ accessToken: () => Promise.resolve("token-123"), signOut: () => Promise.resolve() }))

const { cpdStore } = await import("@/cpd/store")
const { useKnownNames } = await import("@/cpd/known-names")

const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>

const me = (role: "owner" | "member", displayName: string) => ({
  userId: "u1",
  email: "someone@practice.test",
  isAdmin: false,
  membership: { practiceId: "p1", practiceName: "Riverside", country: "GB", timeZone: "Europe/London", role, displayName, closingAt: null },
})

beforeEach(() => cpdStore.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("known names", () => {
  it("gathers the owner's name, the members and the names on the records, one spelling per person", async () => {
    cpdStore.add(playedSession())
    fakeServer({
      "GET /api/me": () => ({ status: 200, body: me("owner", "yann") }),
      "GET /api/practice/members": () => ({ status: 200, body: [{ userId: "u2", displayName: "Inès Moreau", role: "member", joinedAt: 0 }] }),
    })
    const { result } = renderHook(() => useKnownNames(true), { wrapper })
    await waitFor(() => expect(result.current).toContain("Inès Moreau"))
    const names = result.current
    // "yann" (the profile) and "Yann" (the records) are one person.
    expect(names.filter((n) => n.toLowerCase() === "yann")).toHaveLength(1)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
  })

  it("offers nothing when signed out or in a demo", () => {
    cpdStore.add(playedSession())
    const { result } = renderHook(() => useKnownNames(false), { wrapper })
    expect(result.current).toEqual([])
  })
})
