import type { CpdSession } from "@vet-rounds/domain"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { playedGame, playedSession } from "./fixtures"

/*
 * CPD records on the device: nothing is lost offline, the server copy is
 * merged without dropping a field, another practice's copy never leaks, and
 * the screens behave as SPEC §7 says.
 */

const token = vi.hoisted(() => ({ value: "token-123" as string | null }))
vi.mock("@/lib/supabase", () => ({ accessToken: () => Promise.resolve(token.value), signOut: () => Promise.resolve() }))

const { cpdStore, mergeSession } = await import("@/cpd/store")
const { syncNow } = await import("@/cpd/sync")
const { Attendance } = await import("@/game/components/attendance")
const { RecordSheet } = await import("@/cpd/components/record-sheet")
const { I18nProvider } = await import("@/i18n")

const withReflection = (session: CpdSession, text: string, at: number): CpdSession => ({
  ...session,
  updatedAt: at,
  records: session.records.map((r, i) => (i === 0 ? { ...r, reflection: text, reflectionEditedAt: at } : r)),
})

const screenWith = (node: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider>{node}</I18nProvider>
    </QueryClientProvider>,
  )

const serverReturns = (sessions: ReadonlyArray<CpdSession>) => {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ sessions, cursor: 1 }), { status: 200, headers: { "content-type": "application/json" } }))
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

beforeEach(() => {
  localStorage.setItem("vet-rounds.locale", "en")
  token.value = "token-123"
  cpdStore.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("the device copy (SPEC CPT-30..33)", () => {
  it("keeps a new session as unsent until the server acknowledges it", () => {
    const session = playedSession()
    cpdStore.add(session)
    expect(cpdStore.get().unsent).toEqual([session.id])
    cpdStore.receive([session], new Map([[session.id, session.updatedAt]]))
    expect(cpdStore.get().unsent).toEqual([])
  })

  it("keeps a session unsent when it changed again while the request was in flight", () => {
    const session = playedSession()
    cpdStore.add(session)
    const sentAt = session.updatedAt
    cpdStore.editReflection(session.id, session.records[0]?.recordId ?? "", "Edited mid-flight", sentAt + 5_000)
    cpdStore.receive([session], new Map([[session.id, sentAt]]))
    expect(cpdStore.get().unsent).toEqual([session.id])
    expect(cpdStore.get().sessions[0]?.records[0]?.reflection).toBe("Edited mid-flight")
  })

  it("merges without losing a record, and the newest reflection wins (CPT-31, CPD-42)", () => {
    const local = playedSession()
    // A member's server copy holds only their own record.
    const remote = withReflection({ ...local, records: local.records.slice(0, 1) }, "Written on the phone", local.updatedAt + 60_000)
    const merged = mergeSession(local, remote)
    expect(merged.records).toHaveLength(2)
    expect(merged.records[0]?.reflection).toBe("Written on the phone")
    const older = withReflection(local, "Older text", local.updatedAt - 60_000)
    expect(mergeSession(merged, older).records[0]?.reflection).toBe("Written on the phone")
  })

  it("removes another practice's copy before anything is sent (CPT-33)", () => {
    expect(cpdStore.bindPractice("practice-a")).toBe(false)
    cpdStore.add(playedSession())
    expect(cpdStore.bindPractice("practice-a")).toBe(false)
    expect(cpdStore.get().sessions).toHaveLength(1)
    expect(cpdStore.bindPractice("practice-b")).toBe(true)
    expect(cpdStore.get()).toEqual({ practiceId: "practice-b", sessions: [], unsent: [], cursor: null })
  })

  it("survives a reload: the copy is read back from storage", async () => {
    cpdStore.bindPractice("practice-a")
    const session = playedSession()
    cpdStore.add(session)
    vi.resetModules()
    const reloaded = await import("@/cpd/store")
    expect(reloaded.cpdStore.get().sessions[0]?.id).toBe(session.id)
    expect(reloaded.cpdStore.get().unsent).toEqual([session.id])
  })
})

describe("sync (TECH-SPEC §9)", () => {
  it("sends the unsent sessions and takes the server's answer", async () => {
    cpdStore.bindPractice("practice-a")
    const session = playedSession()
    cpdStore.add(session)
    const fetchMock = serverReturns([withReflection(session, "From the owner's laptop", session.updatedAt + 1)])
    await expect(syncNow()).resolves.toBe(true)
    const [input, init] = fetchMock.mock.calls[0] ?? []
    const request = input instanceof Request ? input : new Request(String(input), init)
    expect(new URL(request.url).pathname).toBe("/api/sync")
    expect(((await request.json()) as { sessions: Array<{ id: string }> }).sessions.map((s) => s.id)).toEqual([session.id])
    expect(cpdStore.get().unsent).toEqual([])
    expect(cpdStore.get().sessions[0]?.records[0]?.reflection).toBe("From the owner's laptop")
  })

  it("keeps everything on the device when the server cannot be reached (CPT-30)", async () => {
    cpdStore.bindPractice("practice-a")
    const session = playedSession()
    cpdStore.add(session)
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))))
    await expect(syncNow()).resolves.toBe(false)
    expect(cpdStore.get().unsent).toEqual([session.id])
  })

  it("sends nothing before a practice has claimed the copy, or when signed out", async () => {
    cpdStore.add(playedSession())
    const fetchMock = serverReturns([])
    await expect(syncNow()).resolves.toBe(false)
    cpdStore.bindPractice("practice-a")
    token.value = null
    await expect(syncNow()).resolves.toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("attendance (SPEC CPD-10..14)", () => {
  it("each person confirms with one tap, reversibly, and the count shows on the button", async () => {
    const user = userEvent.setup()
    const { state } = playedGame()
    const onCreate = vi.fn()
    screenWith(<Attendance state={state} onCreate={onCreate} onSkip={() => undefined} />)

    const yann = screen.getByRole("switch", { name: /^Yann/ })
    await user.click(yann)
    expect(yann.getAttribute("aria-checked")).toBe("true")
    await user.click(screen.getByRole("switch", { name: /^Camille/ }))
    await user.click(screen.getByRole("switch", { name: /^Camille/ }))
    await user.click(screen.getByRole("button", { name: "Create the records (1 of 2 confirmed)" }))

    const [confirmations] = onCreate.mock.calls[0] as [Record<string, number>]
    expect(Object.keys(confirmations)).toEqual([state.players[0]?.id])
  })
})

describe("the record (SPEC §7.4)", () => {
  it("states attendance honestly, lists the miss with the text shown that night, and saves the reflection as it is typed", () => {
    vi.useFakeTimers()
    const session = playedSession()
    cpdStore.add(session)
    const [yann, camille] = session.records
    if (!yann || !camille) throw new Error("two records expected")

    screenWith(<RecordSheet session={session} record={camille} />)
    expect(screen.getByText("Not confirmed by the participant at the end of the session")).toBeTruthy()
    expect(screen.getByText(/did not confirm their own attendance/)).toBeTruthy()
    expect(screen.getByText("none — this participant did not face a question")).toBeTruthy()
    cleanup()

    screenWith(<RecordSheet session={session} record={yann} />)
    expect(screen.getByText(/^Self-confirmed by the participant at/)).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Questions not answered correctly" })).toBeTruthy()
    expect(screen.getByText(yann.misses[0]?.question ?? "?")).toBeTruthy()

    const box = screen.getByRole("textbox", { name: "Reflection" })
    fireEvent.change(box, { target: { value: "My own words." } })
    expect(cpdStore.get().sessions[0]?.records[0]?.reflection).not.toBe("My own words.")
    act(() => vi.advanceTimersByTime(800))
    const saved = cpdStore.get().sessions[0]?.records[0]
    expect(saved?.reflection).toBe("My own words.")
    expect(saved?.reflectionEditedAt).not.toBeNull()
    expect(cpdStore.get().unsent).toEqual([session.id])
  })
})
