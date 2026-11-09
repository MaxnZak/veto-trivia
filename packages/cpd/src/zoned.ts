/** A moment as read on a clock in a given IANA time zone. */
export interface ZonedTime {
  /** YYYY-MM-DD */
  readonly date: string
  /** HH:MM, 24-hour */
  readonly time: string
  readonly year: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

export const zoned = (at: number, timeZone: string): ZonedTime => {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    formatters.set(timeZone, f)
  }
  const part = (type: Intl.DateTimeFormatPartTypes) => f.formatToParts(at).find((p) => p.type === type)?.value ?? ""
  return { date: `${part("year")}-${part("month")}-${part("day")}`, time: `${part("hour")}:${part("minute")}`, year: Number(part("year")) }
}
