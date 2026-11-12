import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { ConfirmProvider, useConfirm, type ConfirmOptions } from "@/components/confirm"
import { ThemeSwitch } from "@/components/theme-switch"
import { Segmented } from "@/components/ui/segmented"
import { Status } from "@/components/ui/status"
import { I18nProvider } from "@/i18n"

/* The base components of the Tapis direction. */

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("vet-rounds.locale", "en")
  document.documentElement.classList.remove("light")
})
afterEach(cleanup)

/** A button that asks, and writes down the answer. */
function Asker({ options }: { readonly options: ConfirmOptions }) {
  const confirm = useConfirm()
  const [answer, setAnswer] = useState("none")
  return (
    <>
      <button onClick={async () => setAnswer(String(await confirm(options)))}>Ask</button>
      <output>{answer}</output>
    </>
  )
}
const ask = (options: ConfirmOptions) =>
  render(
    <I18nProvider>
      <ConfirmProvider>
        <Asker options={options} />
      </ConfirmProvider>
    </I18nProvider>,
  )

describe("the confirmation window", () => {
  it("answers yes on confirm, with the focus on confirm for a harmless action", async () => {
    const user = userEvent.setup()
    ask({ title: "Sign out", body: "Your Google session stays open.", confirmLabel: "Sign out" })
    await user.click(screen.getByRole("button", { name: "Ask" }))
    const dialog = screen.getByRole("alertdialog", { name: "Sign out" })
    expect(dialog.getAttribute("aria-modal")).toBe("true")
    expect(document.activeElement?.textContent).toBe("Sign out")
    await user.keyboard("{Enter}")
    expect(screen.getByText("true")).toBeTruthy()
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("answers no on Escape, and a destructive action starts on Cancel", async () => {
    const user = userEvent.setup()
    ask({ title: "Retire", confirmLabel: "Retire", destructive: true })
    await user.click(screen.getByRole("button", { name: "Ask" }))
    expect(document.activeElement?.textContent).toBe("Cancel")
    await user.keyboard("{Escape}")
    expect(screen.getByText("false")).toBeTruthy()
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })
})

describe("the theme", () => {
  it("switches between the felt and the light theme, and remembers it", async () => {
    const user = userEvent.setup()
    render(
      <I18nProvider>
        <ThemeSwitch />
      </I18nProvider>,
    )
    await user.click(screen.getByRole("button", { name: "Light theme" }))
    expect(document.documentElement.classList.contains("light")).toBe(true)
    expect(localStorage.getItem("vet-rounds.theme")).toBe("light")
    await user.click(screen.getByRole("button", { name: "Felt theme" }))
    expect(document.documentElement.classList.contains("light")).toBe(false)
    expect(localStorage.getItem("vet-rounds.theme")).toBe("felt")
  })
})

describe("the segmented control and the status", () => {
  it("is a radio group with one choice checked", async () => {
    const user = userEvent.setup()
    function Picker() {
      const [v, setV] = useState<"short" | "long">("short")
      return <Segmented label="Length" value={v} onChange={setV} options={[{ value: "short", label: "Short" }, { value: "long", label: "Long" }]} />
    }
    render(<Picker />)
    expect(screen.getByRole("radiogroup", { name: "Length" })).toBeTruthy()
    await user.click(screen.getByRole("radio", { name: "Long" }))
    expect(screen.getByRole("radio", { name: "Long" }).getAttribute("aria-checked")).toBe("true")
    expect(screen.getByRole("radio", { name: "Short" }).getAttribute("aria-checked")).toBe("false")
  })

  it("shows a status as a dot and plain text, the dot hidden from screen readers", () => {
    render(<Status tone="alert">stale</Status>)
    const status = screen.getByText("stale")
    expect(status.querySelector("i")?.getAttribute("aria-hidden")).toBe("true")
  })
})
