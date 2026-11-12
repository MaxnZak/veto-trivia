import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { ConfirmProvider, useConfirm, type ConfirmOptions } from "@/components/confirm"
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

