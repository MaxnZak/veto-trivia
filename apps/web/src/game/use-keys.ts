import { useEffect, useEffectEvent } from "react"

/**
 * Space or Enter triggers the screen's main action; 1 to 5 pick an option
 * (SPEC TRV-22). Never while typing in a field, and Space/Enter are left to a
 * focused button so a press never counts twice.
 */
export function useKeys(handlers: { primary?: (() => void) | undefined; option?: ((index: number) => void) | undefined }) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null
    if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return
    // A dialog over the game (the card editor) keeps the game's keys quiet.
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
    if ((e.key === " " || e.key === "Enter") && handlers.primary) {
      if (target?.closest("button, a")) return
      e.preventDefault()
      handlers.primary()
    } else if (/^[1-5]$/.test(e.key) && handlers.option) {
      e.preventDefault()
      handlers.option(Number(e.key) - 1)
    }
  })
  useEffect(() => {
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
}
