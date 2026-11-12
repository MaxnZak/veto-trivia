import { cleanup, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fakeServer, renderApp } from "./app"

/*
 * Joining a practice through an invitation link (SPEC CPT-16, CPT-17), through
 * the real routes. Google is mocked: a session is present or not.
 */

const google = vi.hoisted(() => ({
  session: null as null | { access_token: string; user: { id: string; user_metadata: Record<string, unknown> } },
  signIn: vi.fn(),
}))
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: google.session } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  },
  accessToken: () => Promise.resolve(google.session?.access_token ?? null),
  signInWithGoogle: google.signIn,
  signOut: () => Promise.resolve(),
}))

const TOKEN = "s3cret-link"
const EXPIRES = Date.UTC(2026, 10, 16, 18)
const newcomer = { userId: "u-mia", email: "mia@practice.test", isAdmin: false, membership: null }
const joined = {
  ...newcomer,
  membership: { practiceId: "p1", practiceName: "Riverside Vets", country: "GB", timeZone: "Europe/London", role: "member" as const, displayName: "Mia Moreau", closingAt: null },
}
const preview = { [`GET /api/invitations/${TOKEN}`]: () => ({ status: 200, body: { practiceName: "Riverside Vets", expiresAt: EXPIRES } }) }

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("vet-rounds.locale", "en")
  google.session = null
  google.signIn.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("an invitation link (SPEC CPT-16)", () => {
  it("names the practice, warns that the owner reads the records, and signs in back to the same link", async () => {
    const user = userEvent.setup()
    fakeServer(preview)
    renderApp(`/join/${TOKEN}`)

    expect(await screen.findByText("Riverside Vets")).toBeTruthy()
    expect(screen.getByText(/practice owner will be able to read your CPD records, including the questions you missed/)).toBeTruthy()
    expect(screen.getByText(/valid until 16 November 2026/)).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Sign in with Google" }))
    expect(google.signIn).toHaveBeenCalledWith(`${window.location.origin}/join/${TOKEN}`)
  })

  it("lets a signed-in newcomer confirm the name from Google and join as a member", async () => {
    const user = userEvent.setup()
    google.session = { access_token: "t", user: { id: "u-mia", user_metadata: { full_name: "Mia Moreau" } } }
    let member = false
    const requests = fakeServer({
      ...preview,
      "GET /api/me": () => ({ status: 200, body: member ? joined : newcomer }),
      "POST /api/invitations/accept": () => {
        member = true
        return { status: 200, body: joined }
      },
      "GET /api/bank": () => ({ status: 200, body: { version: "1", cards: [] } }),
      "POST /api/sync": () => ({ status: 200, body: { sessions: [], cursor: 0 } }),
    })
    const router = renderApp(`/join/${TOKEN}`)

    const name = await screen.findByRole("textbox", { name: "Your name on CPD records" })
    expect((name as HTMLInputElement).value).toBe("Mia Moreau")
    await user.click(screen.getByRole("button", { name: "Join Riverside Vets" }))

    const accept = requests.find((r) => r.method === "POST" && r.url.endsWith("/api/invitations/accept"))
    expect(await accept?.json()).toEqual({ token: TOKEN, displayName: "Mia Moreau" })
    expect(await screen.findByText(/Mia Moreau · Member/)).toBeTruthy()
    expect(router.state.location.pathname).toBe("/home")
  })
})

describe("a link that cannot be used (SPEC CPT-17)", () => {
  it("says the link has expired", async () => {
    fakeServer({
      [`GET /api/invitations/${TOKEN}`]: () => ({ status: 410, body: { _tag: "InvitationInvalid", reason: "expired", message: "expired" } }),
    })
    renderApp(`/join/${TOKEN}`)
    expect((await screen.findByRole("alert")).textContent).toBe("This invitation link has expired. Ask the practice for a new one.")
  })

  it("changes nothing for someone already in a practice", async () => {
    google.session = { access_token: "t", user: { id: "u-mia", user_metadata: {} } }
    fakeServer({ ...preview, "GET /api/me": () => ({ status: 200, body: { ...joined, membership: { ...joined.membership, practiceName: "Hilltop Clinic" } } }), "POST /api/sync": () => ({ status: 200, body: { sessions: [], cursor: 0 } }) })
    renderApp(`/join/${TOKEN}`)
    expect((await screen.findByRole("alert")).textContent).toMatch(/^You already belong to Hilltop Clinic/)
    expect(screen.queryByRole("button", { name: /^Join/ })).toBeNull()
  })

  it("asks for another name when someone in the practice already uses it", async () => {
    const user = userEvent.setup()
    google.session = { access_token: "t", user: { id: "u-mia", user_metadata: { full_name: "Owen" } } }
    fakeServer({
      ...preview,
      "GET /api/me": () => ({ status: 200, body: newcomer }),
      "POST /api/invitations/accept": () => ({ status: 409, body: { _tag: "Conflict", message: "taken" } }),
    })
    renderApp(`/join/${TOKEN}`)
    await user.click(await screen.findByRole("button", { name: "Join Riverside Vets" }))
    expect((await screen.findByRole("alert")).textContent).toMatch(/already uses this name/)
  })
})

describe("the owner's page (SPEC CPT-11, CPT-18)", () => {
  it("makes a link shown once, withdraws links, and removes a member after confirming", async () => {
    const user = userEvent.setup()
    google.session = { access_token: "t", user: { id: "u-owen", user_metadata: {} } }
    const owner = { ...joined, userId: "u-owen", membership: { ...joined.membership, role: "owner" as const, displayName: "Owen" } }
    const made = { id: "i-1", createdAt: Date.UTC(2026, 10, 9), expiresAt: EXPIRES }
    let links: Array<typeof made> = []
    const requests = fakeServer({
      "GET /api/me": () => ({ status: 200, body: owner }),
      "POST /api/sync": () => ({ status: 200, body: { sessions: [], cursor: 0 } }),
      "GET /api/practice/invitations": () => ({ status: 200, body: links }),
      "POST /api/practice/invitations": () => {
        links = [made]
        return { status: 200, body: { ...made, token: TOKEN } }
      },
      "DELETE /api/practice/invitations/i-1": () => {
        links = []
        return { status: 204 }
      },
      "GET /api/practice/members": () => ({
        status: 200,
        body: [
          { userId: "u-owen", displayName: "Owen", role: "owner", joinedAt: made.createdAt },
          { userId: "u-mia", displayName: "Mia", role: "member", joinedAt: made.createdAt },
        ],
      }),
      "DELETE /api/practice/members/u-mia": () => ({ status: 204 }),
    })
    renderApp("/practice")

    expect(await screen.findByText("No active links.")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Create an invitation link" }))
    expect(((await screen.findByRole("textbox", { name: "Invitation link" })) as HTMLInputElement).value).toBe(`${window.location.origin}/join/${TOKEN}`)

    await user.click(await screen.findByRole("button", { name: "Withdraw" }))
    // Confirmed in the Tapis window, not the browser's: withdrawing is destructive, so focus starts on Cancel.
    const ask = await screen.findByRole("alertdialog", { name: "Withdraw" })
    expect(document.activeElement?.textContent).toBe("Cancel")
    await user.click(within(ask).getByRole("button", { name: "Withdraw" }))
    expect(await screen.findByText("No active links.")).toBeTruthy()
    expect(screen.queryByRole("textbox", { name: "Invitation link" })).toBeNull()

    // Only members can be removed: the owner has no button.
    expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(1)
    await user.click(screen.getByRole("button", { name: "Remove" }))
    await user.click(within(await screen.findByRole("alertdialog", { name: "Remove" })).getByRole("button", { name: "Remove" }))
    expect(requests.some((r) => r.method === "DELETE" && r.url.endsWith("/api/practice/members/u-mia"))).toBe(true)
  })
})
