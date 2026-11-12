import { ImagePlus, Trash2 } from "lucide-react"
import { useId, useRef } from "react"
import { usePutImage } from "@/api/queries"
import { CardImage } from "@/components/game/card-image"
import { Button } from "@/components/ui/button"
import { FieldError, FieldHint } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useI18n } from "@/i18n"

/** Longest side kept: sharp over a whole TV screen when zoomed, and a fraction of a camera photo's weight. */
const MAX_SIDE = 1600

/** Redraw any picture the browser can read as a PNG, the one format the bank stores, no larger than it is ever shown. */
const toPng = async (file: File): Promise<Uint8Array> => {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext("2d")
  if (context) {
    context.imageSmoothingQuality = "high"
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  }
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (!blob) throw new Error("PNG conversion failed")
  return new Uint8Array(await blob.arrayBuffer())
}

/** A fresh, unguessable-enough file name for a card's picture. */
const freshName = (stem: string) => `${stem.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 40)}-${Date.now().toString(36)}.png`

/**
 * The card's picture in the editor: shown, replaced or removed (SPEC ADM-20).
 * A chosen file is sent at once; the card points at it when it is saved.
 */
export function ImageField({ value, stem, onChange }: { readonly value: string | null; readonly stem: string; readonly onChange: (path: string | null) => void }) {
  const { t } = useI18n()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const put = usePutImage()

  const choose = async (file: File | undefined) => {
    if (!file) return
    try {
      const bytes = await toPng(file)
      put.mutate({ name: freshName(stem), bytes }, { onSuccess: ({ name }) => onChange(`images/${name}`) })
    } catch {
      put.reset()
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{t("admin.image")}</Label>
      {value && <CardImage path={value} className="max-w-sm" />}
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={input}
          id={id}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => {
            void choose(e.target.files?.[0])
            e.target.value = ""
          }}
        />
        <Button type="button" size="sm" variant="outline" disabled={put.isPending} onClick={() => input.current?.click()}>
          <ImagePlus />
          {value ? t("admin.imageReplace") : t("admin.imageChoose")}
        </Button>
        {value && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
            <Trash2 />
            {t("admin.imageRemove")}
          </Button>
        )}
      </div>
      <FieldHint>{t("admin.imageHint")}</FieldHint>
      {put.isError && <FieldError role="alert">{t("admin.imageFailed")}</FieldError>}
    </div>
  )
}
