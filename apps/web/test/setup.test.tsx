import { cleanup, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fakeServer, renderApp } from "./app"
import { makeCards } from "./fixtures"

/* Preparing a game (SPEC §3), through the real screen, on the demo bank. */

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
  },
  accessToken: () => Promise.resolve(null),
  signInWithGoogle: vi.fn(),
  signOut: () => Promise.resolve(),
}))

const { gameStore } = await import("@/game/store")

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("vet-rounds.locale", "en")
  gameStore.clear()
  fakeServer({ "GET /api/bank/demo": () => ({ status: 200, body: { version: "1", cards: makeCards("open") } }) })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("preparing a demo game", () => {
  it("gathers the table, refuses the same name twice, sets the game and the rules, and deals", async () => {
    const user = userEvent.setup()
    const router = renderApp("/setup?demo=true")
    expect(await screen.findByText(/Demo: 56 sample questions/)).toBeTruthy()

    const add = async (name: string) => {
      await user.type(screen.getByRole("textbox", { name: "Add a player…" }), name)
      await user.click(screen.getByRole("button", { name: "Add" }))
    }
    await add("Yann")
    await add("Camille")
    await add("camille")
    expect(screen.getByText("Somebody with this name is already at the table.")).toBeTruthy()
    expect(within(screen.getByRole("list", { name: "Players" })).getAllByRole("listitem")).toHaveLength(2)

    await user.click(within(screen.getByRole("radiogroup", { name: "How long you have" })).getByRole("radio", { name: "Standard" }))
    await user.click(screen.getByRole("radio", { name: /^The Critical Care Resident/ }))
    expect(screen.getByRole("radio", { name: /^The Critical Care Resident/ }).getAttribute("aria-checked")).toBe("true")

    // Rules: one more Escape makes the preset custom; the timer is a segmented choice.
    await user.click(within(screen.getByRole("group", { name: "Escapes" })).getByRole("button", { name: "More" }))
    expect(screen.getByRole("radio", { name: "Custom" }).getAttribute("aria-checked")).toBe("true")
    await user.click(screen.getByRole("radio", { name: "60 s" }))

    await user.click(await screen.findByRole("button", { name: "Start the game" }))
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/game"))
    const game = gameStore.get()
    expect(game?.source).toBe("demo")
    expect(game?.state.players.map((p) => p.name)).toEqual(["Yann", "Camille"])
    expect(game?.state.challenge.id).toBe("ch-std-2")
    expect(game?.state.rules.timerSeconds).toBe(60)
  })
})
