import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Confetti } from "@/game/components/confetti"
import { SoundToggle } from "@/game/components/sound-toggle"
import { playSound, soundSettings } from "@/game/sound"
import { I18nProvider } from "@/i18n"

/* Sounds and confetti (SPEC TRV-11, TRV-12). What is heard is not tested, only when and whether. */

const reducedMotion = (reduce: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduce && query.includes("reduce"), media: query }))

beforeEach(() => localStorage.setItem("vet-rounds.locale", "en"))
afterEach(() => {
  cleanup()
  soundSettings.set(true)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("the sound switch", () => {
  it("TRV-11 mutes the game from the table and remembers it on the device", async () => {
    const user = userEvent.setup()
    render(
      <I18nProvider>
        <SoundToggle />
      </I18nProvider>,
    )
    expect(soundSettings.isOn()).toBe(true)
    await user.click(screen.getByRole("button", { name: "Mute the sounds" }))
    expect(soundSettings.isOn()).toBe(false)
    expect(localStorage.getItem("vet-rounds.sound")).toBe("off")

    await user.click(screen.getByRole("button", { name: "Turn the sounds on" }))
    expect(soundSettings.isOn()).toBe(true)
    expect(localStorage.getItem("vet-rounds.sound")).toBeNull()
  })

  it("TRV-11 a device without Web Audio plays nothing and breaks nothing", () => {
    expect(() => playSound("win")).not.toThrow()
  })
})

describe("confetti", () => {
  it("TRV-12 renders nothing under prefers-reduced-motion", () => {
    reducedMotion(true)
    expect(render(<Confetti size="small" />).container.innerHTML).toBe("")
    expect(render(<Confetti size="big" />).container.innerHTML).toBe("")
  })
})
