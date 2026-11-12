import { createContext, use, useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/i18n"

/*
 * Confirmations in an ivory window over the table (Tapis), instead of the
 * browser's own: `if (!(await confirm({ title, body, confirmLabel }))) return`.
 * Escape or the cancel button answer no. A destructive action puts the
 * focus on cancel, so Enter never deletes by accident.
 */

export interface ConfirmOptions {
  readonly title: string
  readonly body?: string
  readonly confirmLabel: string
  readonly cancelLabel?: string
  /** Red confirm button, focus on cancel. */
  readonly destructive?: boolean
}

type Ask = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<Ask | null>(null)

export function ConfirmProvider({ children }: { readonly children: ReactNode }) {
  const [pending, setPending] = useState<(ConfirmOptions & { readonly resolve: (ok: boolean) => void }) | null>(null)
  const ask = useCallback<Ask>((options) => new Promise((resolve) => setPending({ ...options, resolve })), [])
  const answer = (ok: boolean) => {
    pending?.resolve(ok)
    setPending(null)
  }
  return (
    <ConfirmContext value={ask}>
      {children}
      {pending && <ConfirmDialog options={pending} onAnswer={answer} />}
    </ConfirmContext>
  )
}

/** Ask the person to confirm. Resolves true on confirm, false on cancel or Escape. */
export const useConfirm = (): Ask => {
  const ask = use(ConfirmContext)
  if (!ask) throw new Error("useConfirm needs a <ConfirmProvider> above it")
  return ask
}

function ConfirmDialog({ options, onAnswer }: { readonly options: ConfirmOptions; readonly onAnswer: (ok: boolean) => void }) {
  const { t } = useI18n()
  const cancel = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") onAnswer(false)
  })

  useEffect(() => {
    ;(options.destructive ? cancel : confirm).current?.focus()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [options.destructive])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-felt-night/75 p-4 backdrop-blur-[2px] print:hidden">
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={options.body ? "confirm-body" : undefined} className="surface flex w-full max-w-lg -rotate-[0.4deg] flex-col gap-3 rounded-2xl p-6 shadow-[0_8px_0_var(--felt-night),0_24px_60px_rgb(0_0_0/0.4)]">
        <h2 id="confirm-title" className="text-[1.75rem]">
          {options.title}
        </h2>
        {options.body && (
          <p id="confirm-body" className="leading-relaxed">
            {options.body}
          </p>
        )}
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <Button ref={cancel} variant="ghost" onClick={() => onAnswer(false)}>
            {options.cancelLabel ?? t("common.cancel")}
          </Button>
          <Button ref={confirm} variant={options.destructive ? "destructive" : "default"} onClick={() => onAnswer(true)}>
            {options.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
