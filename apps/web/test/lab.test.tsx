import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { I18nProvider, loadLocale } from "@/i18n"
import { GAME_SHUFFLE, SHUFFLES } from "@/components/game/deck"
import { Lab } from "@/lab/lab"

/* The animation lab (/lab): the game's own dice, pack and card, replayed at will. */

beforeEach(async () => {
  localStorage.setItem("vet-rounds.locale", "fr")
  localStorage.setItem("vet-rounds.sound", "off")
  // French is fetched when chosen; once in, the table draws at once.
  await loadLocale("fr")
})
afterEach(cleanup)

const show = () =>
  render(
    <I18nProvider>
      <Lab />
    </I18nProvider>,
  )

describe("the animation lab", () => {
  it("TRV-12 offers both ways of clearing the dice off a phone's table, the game's one first", async () => {
    const user = userEvent.setup()
    show()
    expect((screen.getByRole("radio", { name: "Balayés" }) as HTMLInputElement).checked || screen.getByRole("radio", { name: "Balayés" }).getAttribute("aria-checked") === "true").toBe(true)
    await user.click(screen.getByRole("radio", { name: "Dans les coins" }))
    expect((screen.getByRole("radio", { name: "Dans les coins" }) as HTMLInputElement).checked || screen.getByRole("radio", { name: "Dans les coins" }).getAttribute("aria-checked") === "true").toBe(true)
  })

  it("TRV-12 throws the dice on the faces asked for, as often as wanted, through the engine", async () => {
    const user = userEvent.setup()
    const { container } = show()
    expect(container.querySelector(".die-flown")).toBeNull()

    await user.selectOptions(screen.getByRole("combobox", { name: "Discipline" }), "neuro")
    await user.selectOptions(screen.getByRole("combobox", { name: "Difficulté" }), "choose")
    await user.click(screen.getByRole("button", { name: "Lancer" }))
    expect(container.querySelectorAll(".die-flown")).toHaveLength(2)
    expect(container.querySelector(".die-flown figcaption")?.textContent).toBe("Neurologie")
    const first = container.querySelector(".die-flown")

    // Again: new dice are thrown, not the same ones left lying.
    await user.click(screen.getByRole("button", { name: "Lancer" }))
    expect(container.querySelectorAll(".die-flown")).toHaveLength(2)
    expect(container.querySelector(".die-flown")).not.toBe(first)
  })

  it("TRV-12 a one-discipline game throws the difficulty die alone", async () => {
    const user = userEvent.setup()
    const { container } = show()
    await user.click(screen.getByRole("radio", { name: "Un dé" }))
    expect(screen.queryByRole("combobox", { name: "Discipline" })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Lancer" }))
    expect(container.querySelectorAll(".die-flown")).toHaveLength(1)
  })

  it("TRV-12 shuffles the pack again, turns the card over and puts it back", async () => {
    const user = userEvent.setup()
    const { container } = show()
    expect(container.querySelector(".deck-shuffle")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Retourner la carte" }))
    expect(container.querySelector(".card-flip")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Reposer la carte" }))
    expect(container.querySelector(".card-flip")).toBeNull()
    expect(container.querySelector(".deck-shuffle")).toBeNull()
    await user.click(screen.getByRole("button", { name: "Mélanger à nouveau" }))
    expect(container.querySelector(".deck-shuffle")).toBeTruthy()
  })

  it("TRV-12 shows each shuffle to choose from, starting with the game's", async () => {
    const user = userEvent.setup()
    const { container } = show()
    expect(container.querySelector(`.deck-${GAME_SHUFFLE}`)).toBeTruthy()
    for (const kind of SHUFFLES) {
      await user.selectOptions(screen.getByRole("combobox", { name: "Mélange" }), kind)
      expect(container.querySelector(`.deck-shuffle.deck-${kind}`)).toBeTruthy()
      expect(container.querySelectorAll(".deck-card")).toHaveLength(8)
    }
  })

  it("TRV-12 offers the dice drawn by three.js next to the CSS die", () => {
    show()
    expect(screen.getByRole("radio", { name: "three.js" })).toBeTruthy()
    expect(screen.getByRole("radio", { name: "CSS (secours)" })).toBeTruthy()
  })

  it("TRV-12 shows the last throw again, drawn the other way, to compare the two", async () => {
    const user = userEvent.setup()
    const { container } = show()
    expect((screen.getByRole("button", { name: "Même lancer en CSS" }) as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByRole("button", { name: "Lancer" }))
    const timed = () => [...container.querySelectorAll<HTMLElement>(".die-flown, .dice-flight")].map((el) => el.getAttribute("style"))
    const first = timed()
    // The same dice fall the same way: same faces, same flights, same instants.
    await user.click(screen.getByRole("button", { name: "Même lancer en CSS" }))
    expect((screen.getByRole("radio", { name: "CSS (secours)" }) as HTMLInputElement).checked || screen.getByRole("radio", { name: "CSS (secours)" }).getAttribute("aria-checked") === "true").toBe(true)
    expect(timed()).toEqual(first)
    expect(screen.getByRole("button", { name: "Même lancer en three.js" })).toBeTruthy()
  })

  it("TRV-12 says what each throw was really shown with: here, without WebGL, the CSS die", async () => {
    const user = userEvent.setup()
    show()
    expect(screen.getByRole("status").textContent).toContain("three.js indisponible")
    await user.click(screen.getByRole("button", { name: "Lancer" }))
    expect(screen.getByRole("status").textContent).toContain("Dernier lancer : CSS (three.js indisponible)")
  })

  it("TRV-12 simulated reduced motion stills the table", async () => {
    const user = userEvent.setup()
    const { container } = show()
    await user.click(screen.getByRole("radio", { name: "Réduit" }))
    expect(container.querySelector(".motion-still")).toBeTruthy()
  })
})
