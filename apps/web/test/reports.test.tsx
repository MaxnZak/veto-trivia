import type { CardReport, NewReport } from "@vet-rounds/api"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fakeServer, renderApp } from "./app"
import { makeCards } from "./fixtures"

/*
 * Reports on cards (SPEC ADM-50..54): made in the game without stopping it,
 * kept on the device until sent, and handled in the admin inbox.
 */

const google = vi.hoisted(() => ({
  session: { access_token: "t", user: { id: "u-petra", user_metadata: {} } } as null | { access_token: string; user: { id: string; user_metadata: Record<string, unknown> } },
}))
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: google.session } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  },
  accessToken: () => Promise.resolve(google.session?.access_token ?? null),
  signInWithGoogle: vi.fn(),
  signOut: () => Promise.resolve(),
}))

const { reportOutbox, flushReports } = await import("@/reports/outbox")
const { AnswerBlock, CardActions } = await import("@/game/components/question")
const { I18nProvider } = await import("@/i18n")
const { SessionProvider } = await import("@/lib/auth")

const report = (over: Partial<NewReport> = {}): NewReport => ({ id: crypto.randomUUID(), cardId: "cardio-0001", lang: "en", reason: "clinical", comment: null, at: 1, ...over })

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("vet-rounds.locale", "en")
  google.session = { access_token: "t", user: { id: "u-petra", user_metadata: {} } }
  reportOutbox.claim("nobody")
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("the outbox (TECH-SPEC §9)", () => {
  it("keeps reports until the server has them, offline included", async () => {
    reportOutbox.add("u-petra", report())
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))))
    await expect(flushReports()).resolves.toBe(false)
    expect(reportOutbox.get().items).toHaveLength(1)

    const requests = fakeServer({ "POST /api/reports": () => ({ status: 200, body: { stored: 1 } }) })
    await expect(flushReports()).resolves.toBe(true)
    expect(reportOutbox.get().items).toHaveLength(0)
    expect(((await requests[0]?.json()) as { reports: Array<NewReport> }).reports).toHaveLength(1)
  })

  it("never sends one account's reports under another (SPEC CPT-33)", () => {
    reportOutbox.add("u-petra", report())
    reportOutbox.claim("u-petra")
    expect(reportOutbox.get().items).toHaveLength(1)
    reportOutbox.claim("u-someone-else")
    expect(reportOutbox.get().items).toHaveLength(0)
  })
})

describe("ADM-50 reporting from the game", () => {
  const card = makeCards("open")[0]
  if (!card) throw new Error("fixture")
  const answer = () =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SessionProvider>
          <I18nProvider>
            <AnswerBlock card={card} />
            <CardActions card={card} />
          </I18nProvider>
        </SessionProvider>
      </QueryClientProvider>,
    )

  it("a signed-in player reports a revealed card, with the language shown, and the game is not held up", async () => {
    const user = userEvent.setup()
    const requests = fakeServer({ "POST /api/reports": () => ({ status: 200, body: { stored: 1 } }) })
    answer()
    await user.click(await screen.findByRole("button", { name: "Report this card" }))
    const send = screen.getByRole("button", { name: "Send the report" })
    expect((send as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByRole("radio", { name: "Translation" }))
    await user.type(screen.getByRole("textbox", { name: "Comment (optional)" }), "Wrong drug name")
    await user.click(send)

    expect(screen.getByRole("status").textContent).toMatch(/Thank you/)
    const sends = () => requests.filter((r) => r.method === "POST" && r.url.endsWith("/api/reports"))
    await waitFor(() => expect(sends()).toHaveLength(1))
    const [sent] = ((await sends()[0]?.json()) as { reports: Array<NewReport> }).reports
    expect(sent).toMatchObject({ cardId: card.id, lang: "en", reason: "translation", comment: "Wrong drug name" })
  })

  it("ADM-30 an administrator can fix the card right there; the game's keys stay quiet behind the editor", async () => {
    const user = userEvent.setup()
    fakeServer({
      "GET /api/me": () => ({ status: 200, body: { userId: "u-max", email: "max@vet-rounds.test", isAdmin: true, membership: null } }),
      "GET /api/admin/cards": () => ({ status: 200, body: [{ card, bank: "full", status: "published", version: 1, statsVersion: 1, updatedAt: 0, updatedBy: null }] }),
      "GET /api/admin/stats": () => ({ status: 200, body: [] }),
    })
    answer()
    await user.click(await screen.findByRole("button", { name: "Fix this card" }))
    const dialog = screen.getByRole("dialog", { name: `Fix ${card.id}` })
    expect(((await within(dialog).findByRole("textbox", { name: "Question" })) as HTMLTextAreaElement).value).toBe(card.locales.en.prompt)
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("does not offer the fix to a player", async () => {
    fakeServer({ "GET /api/me": () => ({ status: 200, body: { userId: "u-petra", email: "p@x.test", isAdmin: false, membership: null } }) })
    answer()
    expect(await screen.findByRole("button", { name: "Report this card" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Fix this card" })).toBeNull()
  })

  it("is not offered without an account", async () => {
    google.session = null
    answer()
    expect(await screen.findByRole("region", { name: "Answer" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Report this card" })).toBeNull()
  })
})

describe("ADM-51..54 the admin inbox", () => {
  const adminCard = (c: (typeof cards)[number]) => ({ card: c, bank: "full" as const, status: "published" as const, version: 3, statsVersion: 1, updatedAt: 0, updatedBy: null })
  const cards = makeCards("open").slice(0, 2)
  const inboxReport = (over: Partial<CardReport>): CardReport => ({
    id: crypto.randomUUID(),
    cardId: cards[0]?.id ?? "",
    cardVersion: 3,
    lang: "fr",
    reason: "clinical",
    comment: null,
    reporterName: "Petra",
    practiceName: "Riverside Vets",
    createdAt: Date.UTC(2026, 10, 9, 20),
    status: "new",
    handledBy: null,
    handledAt: null,
    ...over,
  })

  it("groups reports by card, counts the new ones everywhere, moves them along, and opens the card alongside", async () => {
    const user = userEvent.setup()
    const a = inboxReport({ comment: "Dose is wrong" })
    const b = inboxReport({ cardVersion: 2, reason: "translation", reporterName: "Paul", createdAt: Date.UTC(2026, 10, 8) })
    const done = inboxReport({ cardId: cards[1]?.id ?? "", status: "resolved", handledBy: "max@vet-rounds.test", handledAt: Date.UTC(2026, 10, 9) })
    const requests = fakeServer({
      "GET /api/me": () => ({ status: 200, body: { userId: "u-max", email: "max@vet-rounds.test", isAdmin: true, membership: null } }),
      "GET /api/admin/cards": () => ({ status: 200, body: cards.map(adminCard) }),
      "GET /api/admin/reports": () => ({ status: 200, body: [a, b, done] }),
      [`POST /api/admin/reports/${a.id}/status`]: () => ({ status: 200, body: { ...a, status: "in_progress", handledBy: "max@vet-rounds.test", handledAt: Date.now() } }),
    })
    const router = renderApp("/admin/inbox")

    expect(await screen.findByLabelText("2 new reports")).toBeTruthy()
    // Only what is still to handle, by default: one card, two reports, newest first.
    expect(screen.getByText("2 report(s)")).toBeTruthy()
    expect(screen.queryByText(cards[1]?.id ?? "?")).toBeNull()
    expect(screen.getByText("Dose is wrong")).toBeTruthy()
    expect(screen.getByText(/From Paul, Riverside Vets · about version 2/)).toBeTruthy()

    await user.click(screen.getAllByRole("button", { name: "Take it" })[0] as HTMLElement)
    const status = requests.find((r) => r.url.endsWith(`/api/admin/reports/${a.id}/status`))
    expect(await status?.json()).toEqual({ status: "in_progress" })
    expect(await screen.findByLabelText("1 new reports")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Open the card alongside" }))
    expect(router.state.location.search).toMatchObject({ card: cards[0]?.id })
    expect(await screen.findByRole("textbox", { name: "Question" })).toBeTruthy()
  })
})
