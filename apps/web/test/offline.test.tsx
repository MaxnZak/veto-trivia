import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fakeServer } from "./app"

/* Opening the app without a network (SPEC CPT-35): the last profile of the same account stands in. */

const auth = vi.hoisted(() => ({ sub: "u-petra" }))
const jwt = (sub: string) => `h.${btoa(JSON.stringify({ sub })).replace(/=+$/, "")}.s`
vi.mock("@/lib/supabase", () => ({ accessToken: () => Promise.resolve(jwt(auth.sub)) }))
const { useMe, forgetMe } = await import("@/api/queries")

const petra = {
  userId: "u-petra",
  email: "petra@practice.test",
  isAdmin: false,
  membership: { practiceId: "p1", practiceName: "Riverside Vets", country: "GB", timeZone: "Europe/London", role: "member" as const, displayName: "Petra", closingAt: null },
}
const wrapper = ({ children }: { readonly children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)
const offline = () => vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))))

beforeEach(() => {
  localStorage.clear()
  auth.sub = "u-petra"
})
afterEach(() => vi.unstubAllGlobals())

describe("the profile without a network", () => {
  it("is the one last fetched, for the same account", async () => {
    fakeServer({ "GET /api/me": () => ({ status: 200, body: petra }) })
    const online = renderHook(() => useMe(true), { wrapper })
    await waitFor(() => expect(online.result.current.data?.membership?.practiceName).toBe("Riverside Vets"))

    offline()
    const later = renderHook(() => useMe(true), { wrapper })
    await waitFor(() => expect(later.result.current.data?.userId).toBe("u-petra"))
  })

  it("is never another account's", async () => {
    localStorage.setItem("vet-rounds.me.v1", JSON.stringify(petra))
    auth.sub = "u-someone-else"
    offline()
    const { result } = renderHook(() => useMe(true), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it("never stands in for a session the server refused", async () => {
    localStorage.setItem("vet-rounds.me.v1", JSON.stringify(petra))
    fakeServer({ "GET /api/me": () => ({ status: 401, body: { _tag: "Unauthorized", message: "expired" } }) })
    const { result } = renderHook(() => useMe(true), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it("leaves the device on sign-out", () => {
    localStorage.setItem("vet-rounds.me.v1", JSON.stringify(petra))
    forgetMe()
    expect(localStorage.getItem("vet-rounds.me.v1")).toBeNull()
  })
})
