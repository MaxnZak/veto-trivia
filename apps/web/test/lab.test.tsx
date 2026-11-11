import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { I18nProvider } from "@/i18n"
import { Lab } from "@/lab/lab"

/* The animation lab (/lab): the game's own dice, pack and card, replayed at will. */

beforeEach(() => {
  localStorage.setItem("vet-rounds.locale", "fr")
  localStorage.setItem("vet-rounds.sound", "off")
})
afterEach(cleanup)

const show = () =>
  render(
    <I18nProvider>
      <Lab />
    </I18nProvider>,
  )

describe("the animation lab", () => {
  it("TRV-12 throws the dice on the faces asked for, as often as wanted, through the engine", async () => {
    const user = userEvent.setup()
    const { container } = show()
    expect(container.querySelector(".die-thrown")).toBeNull()

    await user.selectOptions(screen.getByRole("combobox", { name: "Discipline" }), "neuro")
    await user.selectOptions(screen.getByRole("combobox", { name: "Difficulté" }), "choose")
    await user.click(screen.getByRole("button", { name: "Lancer" }))
    expect(container.querySelectorAll(".die-thrown")).toHaveLength(2)
    expect(container.querySelector(".die-thrown figcaption")?.textContent).toBe("Neurologie")
    const first = container.querySelector(".die-thrown")

    // Again: new dice are thrown, not the same ones left lying.
    await user.click(screen.getByRole("button", { name: "Lancer" }))
    expect(container.querySelectorAll(".die-thrown")).toHaveLength(2)
    expect(container.querySelector(".die-thrown")).not.toBe(first)
  })

  it("TRV-12 a one-discipline game throws the difficulty die alone", async () => {
    const user = userEvent.setup()
    const { container } = show()
    await user.click(screen.getByRole("radio", { name: "Un dé" }))
    expect(screen.queryByRole("combobox", { name: "Discipline" })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Lancer" }))
    expect(container.querySelectorAll(".die-thrown")).toHaveLength(1)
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

  it("TRV-12 simulated reduced motion stills the table", async () => {
    const user = userEvent.setup()
    const { container } = show()
    await user.click(screen.getByRole("radio", { name: "Réduit" }))
    expect(container.querySelector(".motion-still")).toBeTruthy()
  })
})
