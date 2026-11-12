import { cleanup, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fakeServer, renderApp } from "./app"

/* The Account page (docs/spec/RGPD.md §5): deleting one's account, and the owner who must close the practice first. */

const jwt = (sub: string) => `h.${btoa(JSON.stringify({ sub })).replace(/=+$/, "")}.s`
const google = vi.hoisted(() => ({ signOut: vi.fn(() => Promise.resolve()) }))
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: { access_token: "h.eyJzdWIiOiJ1LW1pYSJ9.s", user: { id: "u-mia", user_metadata: {} } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  },
  accessToken: () => Promise.resolve(jwt("u-mia")),
  signInWithGoogle: vi.fn(),
  signOut: google.signOut,
}))

const me = (role: "owner" | "member") => ({
  userId: "u-mia",
  email: "mia@practice.test",
  isAdmin: false,
  membership: { practiceId: "p1", practiceName: "Riverside Vets", country: "GB", timeZone: "Europe/London", role, displayName: "Mia", closingAt: null },
})

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("vet-rounds.locale", "en")
  google.signOut.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const confirmDelete = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole("button", { name: "Delete my account" }))
  await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete my account" }))
}

describe("deleting one's account", () => {
  it("a member's account goes after a confirmation; the device is signed out", async () => {
    const user = userEvent.setup()
    const requests = fakeServer({
      "GET /api/me": () => ({ status: 200, body: me("member") }),
      "POST /api/me/delete": () => ({ status: 200, body: { status: "deleted" } }),
      "POST /api/sync": () => ({ status: 200, body: { sessions: [], cursor: 0 } }),
    })
    const router = renderApp("/account")
    expect(await screen.findByText("Signed in as mia@practice.test")).toBeTruthy()
    await confirmDelete(user)
    // Signed out and sent home (the mocked Google session lingers, so the landing then moves on).
    await vi.waitFor(() => expect(google.signOut).toHaveBeenCalled())
    await vi.waitFor(() => expect(router.state.location.pathname).not.toBe("/account"))
    expect(await screen.findByText("Your account has been deleted.")).toBeTruthy()
    expect(requests.some((r) => r.method === "POST" && new URL(r.url).pathname === "/api/me/delete")).toBe(true)
    expect(google.signOut).toHaveBeenCalled()
  })

  it("an owner is told to close the practice first, and stays signed in", async () => {
    const user = userEvent.setup()
    fakeServer({
      "GET /api/me": () => ({ status: 200, body: me("owner") }),
      "POST /api/me/delete": () => ({ status: 200, body: { status: "close_practice_first" } }),
      "POST /api/sync": () => ({ status: 200, body: { sessions: [], cursor: 0 } }),
    })
    renderApp("/account")
    await confirmDelete(user)
    expect((await screen.findByRole("alert")).textContent).toMatch(/close the practice first/)
    expect(google.signOut).not.toHaveBeenCalled()
  })
})
