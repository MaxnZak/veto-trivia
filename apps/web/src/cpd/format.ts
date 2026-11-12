import { DATE_LOCALE } from "@vet-rounds/cpd/locale"
import { useMemo } from "react"
import { useMe } from "@/api/queries"
import { useI18n } from "@/i18n"
import { useSession } from "@/lib/auth"

/*
 * Dates and hours on records and the dashboard. They are read on the
 * practice's clock, day before month in every language (SPEC CPD-34), so a
 * record printed on a laptop abroad still shows the evening it was played.
 */

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function useCpdFormat() {
  const { locale, t } = useI18n()
  const session = useSession()
  const me = useMe(!!session)
  const timeZone = me.data?.membership?.timeZone ?? browserZone()
  return useMemo(() => {
    const tag = DATE_LOCALE[locale]
    const day = new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", year: "numeric", timeZone })
    const short = new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", year: "numeric", timeZone })
    const clock = new Intl.DateTimeFormat(tag, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone })
    const number = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 })
    return {
      timeZone,
      date: (at: number) => day.format(at),
      shortDate: (at: number) => short.format(at),
      time: (at: number) => clock.format(at),
      stamp: (at: number) => `${day.format(at)}, ${clock.format(at)}`,
      hours: (h: number) => t(h === 1 ? "cpd.hour" : "cpd.hours", { h: number.format(h) }),
      percent: (correct: number, faced: number) => (faced ? Math.round((correct / faced) * 100) : 0),
    }
  }, [locale, t, timeZone])
}

/** Save text as a file the person downloads (CSV and JSON exports). */
export const download = (filename: string, text: string, type: string) => {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
