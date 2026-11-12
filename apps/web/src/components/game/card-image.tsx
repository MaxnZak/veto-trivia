import { imageName } from "@vet-rounds/domain"
import { Maximize2, X } from "lucide-react"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { useI18n } from "@/i18n"
import { cn } from "cn"

/** Where a card's picture is served (SPEC ADM-20). */
export const imageUrl = (path: string | null | undefined): string | null => {
  const name = imageName(path)
  return name ? `/api/images/${name}` : null
}

/**
 * A card's picture (ECG, ultrasound, posture), printed on the card. A tap
 * shows it over the whole screen, for a table reading it from a distance.
 */
export function CardImage({ path, className }: { readonly path: string | null | undefined; readonly className?: string | undefined }) {
  const { t } = useI18n()
  const [failed, setFailed] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  const src = imageUrl(path)
  if (!src) return null
  if (failed) return <p className="text-sm text-muted-foreground">{t("game.imageMissing")}</p>
  return (
    <>
      <button type="button" onClick={() => setZoomed(true)} aria-label={t("game.imageZoom")} className={cn("group relative shrink-0 cursor-zoom-in overflow-hidden rounded-xl border-2 border-[#d6cdb2] bg-white", className)}>
        {/*
          Width and height give the box a shape (a 4:3 guess) before the picture arrives, so the card jumps less
          when it loads; once loaded, the picture's own shape takes over (height: auto). Every card picture
          is on screen when drawn, so it loads at once, and is decoded off the main thread.
        */}
        <img src={src} alt={t("game.cardImage")} width={4} height={3} decoding="async" onError={() => setFailed(true)} className="mx-auto h-auto max-h-48 w-full object-contain" />
        <span aria-hidden="true" className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-felt text-ivory opacity-80 transition-opacity duration-150 ease-ui group-hover:opacity-100">
          <Maximize2 className="size-4" />
        </span>
      </button>
      {zoomed && <Zoom src={src} alt={t("game.cardImage")} onClose={() => setZoomed(false)} />}
    </>
  )
}

function Zoom({ src, alt, onClose }: { readonly src: string; readonly alt: string; readonly onClose: () => void }) {
  const { t } = useI18n()
  const close = useRef<HTMLButtonElement>(null)
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") onClose()
  })
  useEffect(() => {
    close.current?.focus()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  return (
    <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-50 grid place-items-center bg-felt-night/90 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <img src={src} alt={alt} decoding="async" className="max-h-full max-w-full rounded-xl bg-white object-contain shadow-[0_8px_0_var(--felt-night)]" />
      <button ref={close} type="button" aria-label={t("common.dismiss")} onClick={onClose} className="absolute top-4 right-4 grid size-12 cursor-pointer place-items-center rounded-full bg-ivory text-ink shadow-[0_4px_0_#c7bea3]">
        <X className="size-6" />
      </button>
    </div>
  )
}
