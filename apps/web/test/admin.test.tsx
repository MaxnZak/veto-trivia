import type { AdminCard } from "@vet-rounds/api"
import type { Card } from "@vet-rounds/domain"
import { cleanup, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fakeServer, renderApp } from "./app"

/* The admin space through the real routes (SPEC §6.4). Google and the server are stand-ins. */

const google = vi.hoisted(() => ({ session: { access_token: "t", user: { id: "u-max", user_metadata: {} } } }))
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: google.session } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  },
  accessToken: () => Promise.resolve("t"),
  signInWithGoogle: vi.fn(),
  signOut: () => Promise.resolve(),
}))

const meAs = (isAdmin: boolean) => ({ userId: "u-max", email: "max@vet-rounds.test", isAdmin, membership: null })

const card = (id: string, prompt: string, answer: string): Card => ({
  id,
  category: "cardio",
  difficulty: "yellow",
  points: 2,
  type: "open",
  image: null,
  locales: { en: { type: "open", prompt, sourceText: prompt, answer, explanation: null, accept: null, choices: null, correctIndex: null }, fr: null, es: null },
  translationStatus: { fr: "missing", es: "missing" },
  flags: [],
})
const admin = (c: Card, version = 1): AdminCard => ({ card: c, bank: "full", status: "published", version, statsVersion: 1, updatedAt: Date.UTC(2026, 10, 1), updatedBy: "max@vet-rounds.test" })
const BANK = [admin(card("cardio-0001", "What is the first-line diuretic in congestive heart failure?", "Furosemide.")), admin(card("cardio-0002", "Which breed is predisposed to DCM?", "Dobermann."))]

const adminServer = (extra: Parameters<typeof fakeServer>[0] = {}) =>
  fakeServer({
    "GET /api/me": () => ({ status: 200, body: meAs(true) }),
    "GET /api/admin/cards": () => ({ status: 200, body: BANK }),
    "GET /api/admin/cards/cardio-0001/history": () => ({ status: 200, body: [] }),
    ...extra,
  })

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("vet-rounds.locale", "en")
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("ADM-01 access", () => {
  it("does not exist for someone who is not an administrator", async () => {
    fakeServer({ "GET /api/me": () => ({ status: 200, body: meAs(false) }) })
    const router = renderApp("/admin/cards")
    await vi.waitFor(() => expect(router.state.location.pathname.startsWith("/admin")).toBe(false))
    expect(screen.queryByRole("link", { name: "Admin" })).toBeNull()
  })
})

describe("ADM-12 the card list", () => {
  it("lists every card and searches them", async () => {
    const user = userEvent.setup()
    adminServer()
    const router = renderApp("/admin/cards")
    expect(await screen.findByText("2 of 2 cards")).toBeTruthy()
    await user.type(screen.getByRole("searchbox", { name: "Search the cards" }), "dobermann{Enter}")
    expect(await screen.findByText("1 of 2 cards")).toBeTruthy()
    expect(screen.getByRole("link", { name: "cardio-0002" })).toBeTruthy()
    expect(screen.queryByRole("link", { name: "cardio-0001" })).toBeNull()
    expect(router.state.location.search).toMatchObject({ q: "dobermann" })
  })
})

describe("ADM-20..22 writing a card", () => {
  it("names what is missing without losing anything, then saves and opens the new card", async () => {
    const user = userEvent.setup()
    const created = admin(card("cardio-0003", "Which drug is a positive inotrope and vasodilator?", "Pimobendan."))
    const requests = adminServer({
      "POST /api/admin/cards": () => ({ status: 200, body: created }),
      "GET /api/admin/cards/cardio-0003/history": () => ({ status: 200, body: [] }),
    })
    const router = renderApp("/admin/cards/new")

    const prompt = await screen.findByRole("textbox", { name: "Question" })
    await user.type(prompt, "Which drug is a positive inotrope and vasodilator?")
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(screen.getByText("Write the answer.")).toBeTruthy()
    expect((prompt as HTMLTextAreaElement).value).toBe("Which drug is a positive inotrope and vasodilator?")
    expect(requests.some((r) => r.method === "POST")).toBe(false)

    await user.type(screen.getByRole("textbox", { name: "Answer" }), "Pimobendan.")
    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "published")
    // The live preview shows the card as players will (ADM-21).
    expect(within(screen.getByRole("region", { name: "As players will see it" })).getByText("Pimobendan.")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Save" }))

    const post = requests.find((r) => r.method === "POST")
    const body = (await post?.json()) as { draft: { locales: { en: { prompt: string; answer: string } } }; status: string }
    expect(body.status).toBe("published")
    expect(body.draft.locales.en).toMatchObject({ prompt: "Which drug is a positive inotrope and vasodilator?", answer: "Pimobendan." })
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/admin/cards/cardio-0003"))
  })

  it("ADM-23 warns about a near duplicate while the question is typed", async () => {
    const user = userEvent.setup()
    adminServer()
    renderApp("/admin/cards/new")
    await user.type(await screen.findByRole("textbox", { name: "Question" }), "What is the first-line diuretic in heart failure?")
    expect(await screen.findByText("Similar cards already in the bank")).toBeTruthy()
    expect(screen.getByRole("link", { name: "cardio-0001" })).toBeTruthy()
  })
})

describe("ADM-27, ADM-28 editing a card", () => {
  it("saves from the version it started from, and says so when someone else saved first", async () => {
    const user = userEvent.setup()
    const requests = adminServer({ "PUT /api/admin/cards/cardio-0001": () => ({ status: 409, body: { _tag: "Conflict", message: "meanwhile" } }) })
    renderApp("/admin/cards/cardio-0001")

    const answer = await screen.findByRole("textbox", { name: "Answer" })
    await user.clear(answer)
    await user.type(answer, "Furosemide, then pimobendan.")
    await user.click(screen.getByRole("button", { name: "Save the changes" }))

    const put = requests.find((r) => r.method === "PUT")
    expect(((await put?.json()) as { version: number }).version).toBe(1)
    expect((await screen.findByText(/Someone else saved this card meanwhile/)).textContent).toMatch(/not saved/)
    expect(screen.getByRole("button", { name: "Load their version" })).toBeTruthy()
    // What was typed is still there.
    expect((answer as HTMLTextAreaElement).value).toBe("Furosemide, then pimobendan.")
  })
})

describe("ADM-10 the inventory", () => {
  it("shows each pile's published cards and opens the matching list", async () => {
    const user = userEvent.setup()
    adminServer()
    const router = renderApp("/admin")
    const pile = await screen.findByRole("link", { name: "Cardiology, Medium: 2 published cards" })
    expect(pile.textContent).toMatch(/weak/)
    expect(screen.getByRole("link", { name: "Neurology, Easy: 0 published cards" }).textContent).toMatch(/empty/)
    await user.click(pile)
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/admin/cards"))
    expect(router.state.location.search).toMatchObject({ bank: "full", discipline: "cardio", difficulty: "yellow", status: "published" })
    expect(await screen.findByText("2 of 2 cards")).toBeTruthy()
  })
})

describe("ADM-19 a card's calibration", () => {
  it("shows the real pass rate against its colour, and keeps earlier wordings apart", async () => {
    adminServer({
      "GET /api/admin/stats": () => ({
        status: 200,
        body: [
          { cardId: "cardio-0001", statsVersion: 1, draws: 30, escapes: 4, answers: 25, correct: 8, steals: 3, stealsCorrect: 1 },
          { cardId: "cardio-0001", statsVersion: 0, draws: 5, escapes: 0, answers: 5, correct: 5, steals: 0, stealsCorrect: 0 },
        ],
      }),
    })
    renderApp("/admin/cards/cardio-0001")
    const panel = await screen.findByRole("region", { name: "Calibration" })
    expect(await within(panel).findByText("Harder than its colour")).toBeTruthy()
    // Yellow expects 65 %; 8 of 25 is 32 %.
    expect(within(panel).getByText("32 % / 65 %")).toBeTruthy()
    expect(within(panel).getByText("1/3")).toBeTruthy()
    expect(within(panel).getByText("Earlier wordings (1)")).toBeTruthy()
  })
})
