import { DIFFICULTIES, DISCIPLINES, type CpdRecord, type CpdSession } from "@vet-rounds/domain"
import { bandVerb, footer, OUTCOME_COUNT, outcomesPreamble, outcomeText } from "@vet-rounds/cpd"
import { useEffect, useRef, useState } from "react"
import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/input"
import { useLabels } from "@/game/labels"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { useCpdFormat } from "../format"
import { cpdStore } from "../store"
import { requestSync } from "../sync"

/** Typing pauses this long before the reflection is saved (SPEC CPD-40). */
const SAVE_DELAY_MS = 700

const ROLE: Record<CpdRecord["misses"][number]["role"], MessageKey> = { turn: "record.role.turn", steal: "record.role.steal", bonus: "record.role.bonus" }

/**
 * One participant's CPD record, as printed: one A4 page per person (SPEC §7.4).
 * Labels follow the interface language; the card texts and the reflection stay
 * as they were written that night (CPD-34). Only the reflection can change.
 */
export function RecordSheet({ session, record, onPrint }: { readonly session: CpdSession; readonly record: CpdRecord; readonly onPrint?: (() => void) | undefined }) {
  const { t, locale } = useI18n()
  const labels = useLabels()
  const f = useCpdFormat()
  const confirmed = record.confirmedAt !== null
  const pct = f.percent(record.correct, record.faced)

  return (
    <article className="surface record-sheet flex flex-col gap-6 rounded-2xl p-8 shadow-(--card-shadow) print:gap-3 print:rounded-none print:p-0 print:shadow-none" aria-label={record.name}>
      {/* On paper, the header is a felt-green band, printed in colour like a club score card. */}
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-3 text-sm [print-color-adjust:exact] print:border-0 print:bg-felt print:px-6 print:py-4 print:text-ivory">
        <span className="font-display text-xl text-heading print:text-ivory">{t("app.name")}</span>
        <span className="text-muted-foreground print:text-ivory">
          {t("record.id")} <span className="font-mono">{record.recordId}</span> · {t("record.issued", { stamp: f.stamp(session.issuedAt) })}
        </span>
      </header>

      <div className="flex items-start justify-between gap-4">
        <h2 className="text-2xl">{t("record.title")}</h2>
        {onPrint && (
          <Button size="sm" variant="outline" className="print:hidden" onClick={onPrint}>
            <Printer />
            {t("record.printOne")}
          </Button>
        )}
      </div>

      <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
        <Fact label={t("record.participant")}>{record.name}</Fact>
        <Fact label={t("record.attendance")}>
          {confirmed ? t("record.confirmedAt", { stamp: f.stamp(record.confirmedAt ?? 0) }) : <strong>{t("record.notConfirmed")}</strong>}
        </Fact>
        <Fact label={t("record.activity")}>{t("record.activityName", { challenge: labels.challengeName(session.challenge) })}</Fact>
        <Fact label={t("record.activityType")}>{t("record.activityTypeText")}</Fact>
        <Fact label={t("record.date")}>{f.date(session.startedAt)}</Fact>
        <Fact label={t("record.times")}>
          {f.time(session.startedAt)} – {f.time(session.endedAt)}
        </Fact>
        <Fact label={t("record.duration")}>
          {f.hours(session.hours)} · {t("record.elapsed", { mins: session.minutes })}
        </Fact>
        <Fact label={t("record.questions")}>{record.faced ? t("record.questionsValue", { faced: record.faced, correct: record.correct, pct }) : t("record.noQuestions")}</Fact>
        {record.byDiscipline.length > 0 && (
          <Fact label={t("record.disciplines")}>
            {record.byDiscipline.map((d) => t("record.disciplineRatio", { cat: labels.discipline(d.discipline), correct: d.correct, faced: d.faced })).join(" · ")}
          </Fact>
        )}
        <Fact label={t("record.outcomesEngaged")}>{t("record.outcomesValue", { n: record.outcomes.length, all: OUTCOME_COUNT })}</Fact>
        <Fact label={t("record.sessionRef")}>
          <span className="font-mono">{session.id}</span>
        </Fact>
      </dl>

      {record.grid.length > 0 && <Coverage record={record} />}

      {record.outcomes.length > 0 && (
        <section className="flex flex-col gap-2 text-sm">
          <h3 className="font-display text-lg text-heading">{t("record.outcomes")}</h3>
          <p className="text-muted-foreground">{outcomesPreamble(locale)}</p>
          <ul className="flex flex-col gap-1">
            {record.outcomes.map((o) => (
              <li key={`${o.discipline}/${o.difficulty}`}>
                <span className="font-medium">
                  {labels.discipline(o.discipline)}, {labels.difficulty(o.difficulty)}:
                </span>{" "}
                {bandVerb(o.difficulty, locale)} — {outcomeText(o.discipline, o.difficulty, locale)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {record.misses.length > 0 && (
        <section className="flex flex-col gap-2 text-sm">
          <h3 className="font-display text-lg text-heading">{t("record.misses")}</h3>
          <p className="text-muted-foreground">{t("record.missesLead")}</p>
          <ol className="flex flex-col gap-3">
            {record.misses.map((m, i) => (
              <li key={`${m.cardId}-${i}`} className="break-inside-avoid border-t pt-2">
                <p className="font-bold">{m.question}</p>
                {m.answer && (
                  <p>
                    <span className="text-muted-foreground">{t("game.answer")}:</span> {m.answer}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {labels.discipline(m.discipline)} · {labels.difficulty(m.difficulty)} · {t(ROLE[m.role])}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <Reflection session={session} record={record} />

      <footer className="flex flex-col gap-2 border-t pt-3 text-xs text-muted-foreground">
        {footer(locale, confirmed).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </footer>
    </article>
  )
}

function Fact({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

/** Discipline × difficulty, read as correct/faced, with totals (SPEC §7.4). */
function Coverage({ record }: { readonly record: CpdRecord }) {
  const { t } = useI18n()
  const labels = useLabels()
  const disciplines = DISCIPLINES.filter((d) => record.byDiscipline.some((x) => x.discipline === d))
  const cell = (d: (typeof DISCIPLINES)[number], b: (typeof DIFFICULTIES)[number]) => record.grid.find((g) => g.discipline === d && g.difficulty === b)
  const ratio = (x: { readonly correct: number; readonly faced: number } | undefined) => (x ? `${x.correct}/${x.faced}` : "—")
  return (
    <section className="flex flex-col gap-2 text-sm">
      <h3 className="font-display text-lg text-heading">{t("record.coverage")}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left tabular-nums">
          <thead>
            <tr className="border-b-2 border-felt">
              <th className="py-2 pr-2 font-bold">{t("record.discipline")}</th>
              {DIFFICULTIES.map((b) => (
                <th key={b} className="px-2 py-2 text-right font-bold">
                  {labels.difficulty(b)}
                </th>
              ))}
              <th className="px-2 py-2 text-right font-bold">{t("record.total")}</th>
            </tr>
          </thead>
          <tbody>
            {disciplines.map((d) => (
              <tr key={d} className="border-b">
                <td className="py-2 pr-2">{labels.discipline(d)}</td>
                {DIFFICULTIES.map((b) => (
                  <td key={b} className="px-2 text-right">
                    {ratio(cell(d, b))}
                  </td>
                ))}
                <td className="px-2 text-right font-bold">{ratio(record.byDiscipline.find((x) => x.discipline === d))}</td>
              </tr>
            ))}
            <tr>
              <td className="py-2 pr-2 font-bold">{t("record.total")}</td>
              {DIFFICULTIES.map((b) => (
                <td key={b} className="px-2 text-right font-bold">
                  {ratio(record.byBand.find((x) => x.difficulty === b))}
                </td>
              ))}
              <td className="px-2 text-right font-bold">{ratio(record)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{t("record.coverageNote")}</p>
    </section>
  )
}

/**
 * The draft is the participant's to edit. It saves itself as they type and
 * prints in full (SPEC CPD-40, CPD-33).
 */
function Reflection({ session, record }: { readonly session: CpdSession; readonly record: CpdRecord }) {
  const { t } = useI18n()
  const f = useCpdFormat()
  const [text, setText] = useState(record.reflection)
  const [seen, setSeen] = useState(record.reflection)
  const area = useRef<HTMLTextAreaElement>(null)

  // A newer edit arrives from another device through sync: take it, unless
  // this screen holds unsaved typing (React's "previous props" pattern).
  if (record.reflection !== seen) {
    setSeen(record.reflection)
    if (text === seen) setText(record.reflection)
  }

  useEffect(() => {
    if (text === record.reflection) return
    const id = setTimeout(() => {
      cpdStore.editReflection(session.id, record.recordId, text, Date.now())
      requestSync()
    }, SAVE_DELAY_MS)
    return () => clearTimeout(id)
  }, [text, record.reflection, session.id, record.recordId])

  // Grow with the text, so nothing hides behind a scrollbar.
  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
  }, [text])

  const id = `reflection-${record.recordId}`
  return (
    <section className="flex flex-col gap-2 text-sm">
      <h3 className="font-display text-lg text-heading">
        <label htmlFor={id}>{t("record.reflection")}</label>
      </h3>
      <p className="text-muted-foreground">{t("record.reflectionLead")}</p>
      <Textarea
        id={id}
        ref={area}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="min-h-40 resize-none print:hidden"
      />
      <div className="hidden whitespace-pre-wrap leading-relaxed print:block">{text}</div>
      {record.reflectionEditedAt !== null && <p className="text-xs text-muted-foreground">{t("record.reflectionEdited", { stamp: f.stamp(record.reflectionEditedAt) })}</p>}
    </section>
  )
}
