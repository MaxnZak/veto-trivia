import type { AdminCard } from "@vet-rounds/api"
import {
  cardIssues,
  DIFFICULTIES,
  DISCIPLINES,
  draftToCard,
  MAX_CHOICES,
  POINTS,
  type CardDraft,
  type CardIssueCode,
  type CardLocale,
  type CardStatus,
  type CardType,
  type Locale,
} from "@vet-rounds/domain"
import { Link } from "@tanstack/react-router"
import { useDeferredValue, useState, type ReactNode } from "react"
import { ApiError } from "@/api/client"
import { useCreateCard, useUpdateCard } from "@/api/queries"
import { Check, Plus, TriangleAlert, X } from "lucide-react"
import { Banner } from "@/components/ui/banner"
import { Button } from "@/components/ui/button"
import { Panel } from "@/components/ui/panel"
import { Segmented } from "@/components/ui/segmented"
import { FieldError, FieldHint, Input, Select, Textarea } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useLabels } from "@/game/labels"
import { useI18n } from "@/i18n"
import type { MessageKey } from "@/i18n/messages"
import { cn } from "cn"
import { addTranslation, aligned, removeTranslation, withType } from "../draft"
import { nearDuplicates } from "../filters"
import { CardPreview } from "./card-preview"
import { OralTest } from "./oral-test"

type Translated = Exclude<Locale, "en">
const TYPES: ReadonlyArray<CardType> = ["open", "true_false", "mcq"]

/**
 * One form to create and edit a card (SPEC ADM-20..24). The rules are those of
 * @vet-rounds/domain, the same the server applies; issues show after the first
 * save attempt, next to their field, and nothing typed is ever lost.
 */
export function CardForm({
  initial,
  existing,
  bank,
  onSaved,
  onReload,
}: {
  readonly initial: CardDraft
  /** null when creating. */
  readonly existing: AdminCard | null
  /** Every card, for duplicates and the oral judge. */
  readonly bank: ReadonlyArray<AdminCard>
  readonly onSaved: (saved: AdminCard, andNew: boolean) => void
  /** Drop this edit and load the version someone else saved (after a conflict). */
  readonly onReload?: () => void
}) {
  const { t } = useI18n()
  const labels = useLabels()
  const [draft, setDraft] = useState(initial)
  const [status, setStatus] = useState<CardStatus>("draft")
  const [tab, setTab] = useState<Locale>("en")
  const [tried, setTried] = useState(false)
  // The version this edit started from: a save over someone else's is refused.
  const [baseVersion, setBaseVersion] = useState(existing?.version ?? 0)
  const create = useCreateCard()
  const update = useUpdateCard(existing?.card.id ?? "")
  const pending = create.isPending || update.isPending
  const error = create.error ?? update.error

  const issues = cardIssues(aligned(draft))
  const shown = tried ? issues : []
  const issueIn = (lang: Locale, ...codes: Array<CardIssueCode>) => shown.find((i) => i.lang === lang && codes.includes(i.code))
  const prompt = useDeferredValue(draft.locales.en.prompt)
  const duplicates = nearDuplicates(prompt, bank, existing?.card.id ?? null)
  const preview = draftToCard(existing?.card.id ?? "new", aligned(draft))

  const set = (patch: Partial<CardDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const setLocale = (lang: Locale, patch: Partial<CardLocale>) =>
    setDraft((d) => {
      const current = d.locales[lang]
      return current ? { ...d, locales: { ...d.locales, [lang]: { ...current, ...patch } } } : d
    })

  const save = (andNew: boolean) => {
    setTried(true)
    const ready = aligned(draft)
    if (cardIssues(ready).length) return
    if (existing) {
      update.mutate(
        { draft: ready, status: existing.status, version: baseVersion },
        {
          onSuccess: (s) => {
            setBaseVersion(s.version)
            onSaved(s, false)
          },
        },
      )
    } else {
      create.mutate({ draft: ready, status }, { onSuccess: (s) => onSaved(s, andNew) })
    }
  }

  const serverMessage: MessageKey | null =
    error instanceof ApiError ? (error.tag === "Conflict" ? "admin.conflict" : error.tag === "CardInvalid" ? "admin.invalid" : "error.generic") : error ? "error.generic" : null

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <form
        // An ivory sheet on the felt; inside the fix dialog, already ivory, it melts into it.
        className="surface flex flex-col gap-6 rounded-2xl p-6 shadow-(--card-shadow) sm:p-8 [.surface_&]:p-0 [.surface_&]:shadow-none"
        onSubmit={(e) => {
          e.preventDefault()
          save(false)
        }}
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label={t("admin.bank")} id="bank">
            <Select id="bank" className="w-full" value={draft.bank} onChange={(e) => set({ bank: e.target.value as CardDraft["bank"] })}>
              <option value="full">{t("admin.bank.full")}</option>
              <option value="demo">{t("admin.bank.demo")}</option>
            </Select>
          </Field>
          <Field label={t("record.discipline")} id="discipline">
            <Select id="discipline" className="w-full" value={draft.category} onChange={(e) => set({ category: e.target.value as CardDraft["category"] })}>
              {DISCIPLINES.map((d) => (
                <option key={d} value={d}>
                  {labels.discipline(d)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("admin.difficulty")} id="difficulty">
            <Select id="difficulty" className="w-full" value={draft.difficulty} onChange={(e) => set({ difficulty: e.target.value as CardDraft["difficulty"] })}>
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {labels.difficulty(d)} · +{POINTS[d]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("admin.image")} id="image">
            <Input id="image" value={draft.image ?? ""} placeholder="images/…" onChange={(e) => set({ image: e.target.value || null })} />
          </Field>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-bold">{t("admin.type")}</legend>
          <Segmented size="sm" className="self-start" label={t("admin.type")} value={draft.type} onChange={(type) => setDraft((d) => withType(d, type))} options={TYPES.map((type) => ({ value: type, label: t(`admin.type.${type}` as MessageKey) }))} />
        </fieldset>

        <div className="flex flex-col gap-4">
          <div className="flex gap-4 overflow-x-auto border-b-2" role="tablist" aria-label={t("admin.languages")}>
            {(["en", "fr", "es"] as const).map((l) => (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={tab === l}
                onClick={() => setTab(l)}
                className={cn(
                  "-mb-0.5 shrink-0 cursor-pointer border-b-[3px] py-2 text-sm whitespace-nowrap transition-colors duration-150 ease-ui",
                  tab === l ? "border-felt font-bold text-heading" : "border-transparent font-semibold text-muted-foreground hover:text-foreground",
                )}
              >
                {t(`admin.lang.${l}` as MessageKey)}
                {l !== "en" && <span className="ml-1 text-xs text-muted-foreground">· {t(`admin.translation.${draft.translationStatus[l]}` as MessageKey)}</span>}
                {shown.some((i) => i.lang === l) && <i aria-hidden="true" className="ml-2 inline-block size-2 rounded-full bg-card-red align-middle" />}
              </button>
            ))}
          </div>
          {tab === "en" ? (
            <LocaleFields lang="en" draft={draft} setLocale={setLocale} issueIn={issueIn} />
          ) : draft.locales[tab] ? (
            <>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Label htmlFor={`status-${tab}`}>{t("admin.translationStatus")}</Label>
                <Select
                  id={`status-${tab}`}
                  value={draft.translationStatus[tab]}
                  onChange={(e) => set({ translationStatus: { ...draft.translationStatus, [tab]: e.target.value } as CardDraft["translationStatus"] })}
                >
                  {(["reviewed", "machine", "stale"] as const).map((s) => (
                    <option key={s} value={s}>
                      {t(`admin.translation.${s}` as MessageKey)}
                    </option>
                  ))}
                </Select>
                <Button type="button" size="sm" variant="ghost" onClick={() => setDraft((d) => removeTranslation(d, tab))}>
                  {t("admin.removeTranslation")}
                </Button>
              </div>
              <LocaleFields lang={tab} draft={draft} setLocale={setLocale} issueIn={issueIn} />
            </>
          ) : (
            <div className="flex flex-col items-start gap-2 text-sm">
              <p className="text-muted-foreground">{t("admin.noTranslation")}</p>
              <Button type="button" variant="outline" onClick={() => setDraft((d) => addTranslation(d, tab as Translated))}>
                {t(`admin.addTranslation.${tab}` as MessageKey)}
              </Button>
            </div>
          )}
        </div>

        {draft.flags.length > 0 && (
          <section className="flex flex-col gap-2 text-sm">
            <h2 className="font-sans font-bold text-foreground">{t("admin.flags")}</h2>
            <ul className="flex flex-wrap gap-2">
              {draft.flags.map((f) => (
                <li key={f} className="flex items-center gap-1 rounded-xl border-2 py-1 pr-1 pl-3">
                  <span className="font-mono text-xs">{f}</span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => set({ flags: draft.flags.filter((x) => x !== f) })}>
                    {t("admin.flagResolved")}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tried && issues.length > 0 && (
          <Banner tone="error" role="alert" icon={<TriangleAlert />}>
            {t("admin.fixIssues", { n: issues.length })}
          </Banner>
        )}
        {serverMessage && (
          <Banner
            tone="error"
            role="alert"
            icon={<TriangleAlert />}
            actions={
              serverMessage === "admin.conflict" &&
              onReload && (
                <Button type="button" size="sm" variant="secondary" onClick={onReload}>
                  {t("admin.reload")}
                </Button>
              )
            }
          >
            {t(serverMessage)}
          </Banner>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!existing && (
            <Select value={status} onChange={(e) => setStatus(e.target.value as CardStatus)} aria-label={t("admin.status")}>
              <option value="draft">{t("admin.status.draft")}</option>
              <option value="published">{t("admin.status.published")}</option>
            </Select>
          )}
          <Button type="submit" disabled={pending}>
            {existing ? t("admin.saveChanges") : t("admin.save")}
          </Button>
          {!existing && (
            <Button type="button" variant="outline" disabled={pending} onClick={() => save(true)}>
              {t("admin.saveAndNew")}
            </Button>
          )}
        </div>
      </form>

      <aside className="flex flex-col gap-4">
        <CardPreview card={preview} />
        {duplicates.length > 0 && (
          <Panel className="flex flex-col gap-2 text-sm" role="status">
            <h2 className="font-sans font-bold text-foreground">{t("admin.duplicates")}</h2>
            <ul className="flex flex-col gap-2">
              {duplicates.map(({ card, similarity }) => (
                <li key={card.card.id}>
                  <Link to="/admin/cards/$id" params={{ id: card.card.id }} className="font-mono text-xs font-bold underline underline-offset-4">
                    {card.card.id}
                  </Link>{" "}
                  <span className="text-xs text-muted-foreground">({Math.round(similarity * 100)} %)</span>
                  <p>{card.card.locales.en.prompt}</p>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {draft.type === "open" && <OralTest card={preview} bank={bank} />}
      </aside>
    </div>
  )
}

function Field({ label, id, children, hint, error }: { readonly label: string; readonly id: string; readonly children: ReactNode; readonly hint?: string; readonly error?: string | undefined }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <FieldHint>{hint}</FieldHint>}
      {error && <FieldError>{error}</FieldError>}
    </div>
  )
}

/** The texts of one language. Options and the right answer are set in English; translations follow them. */
function LocaleFields({
  lang,
  draft,
  setLocale,
  issueIn,
}: {
  readonly lang: Locale
  readonly draft: CardDraft
  readonly setLocale: (lang: Locale, patch: Partial<CardLocale>) => void
  readonly issueIn: (lang: Locale, ...codes: Array<CardIssueCode>) => { readonly code: CardIssueCode } | undefined
}) {
  const { t } = useI18n()
  const loc = draft.locales[lang]
  if (!loc) return null
  const en = draft.locales.en
  const message = (...codes: Array<CardIssueCode>) => {
    const issue = issueIn(lang, ...codes)
    return issue ? t(`admin.issue.${issue.code}` as MessageKey) : undefined
  }
  const id = (field: string) => `${field}-${lang}`
  const choices = loc.choices ?? []

  return (
    <div className="flex flex-col gap-4">
      <Field label={t("game.question")} id={id("prompt")} error={message("promptRequired")}>
        <Textarea id={id("prompt")} value={loc.prompt} aria-invalid={!!message("promptRequired")} onChange={(e) => setLocale(lang, { prompt: e.target.value })} />
      </Field>

      {draft.type === "true_false" && lang === "en" && (
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-bold">{t("admin.verdict")}</legend>
          <div className="flex gap-4">
            {[0, 1].map((i) => (
              <label key={i} className="flex cursor-pointer items-center gap-2 font-semibold">
                <input type="radio" className="size-5 accent-felt" name="verdict" checked={loc.correctIndex === i} onChange={() => setLocale("en", { correctIndex: i })} />
                {t(i === 0 ? "game.true" : "game.false")}
              </label>
            ))}
          </div>
          {message("verdictRequired") && <p className="text-sm font-semibold text-error-text">{message("verdictRequired")}</p>}
        </fieldset>
      )}

      {draft.type === "mcq" && (
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-bold">{t("game.options")}</legend>
          {choices.map((c, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-6 shrink-0 font-display text-heading">{"ABCDE"[i]}.</span>
              <Input value={c} aria-label={t("admin.option", { letter: "ABCDE"[i] ?? "" })} onChange={(e) => setLocale(lang, { choices: choices.map((x, j) => (j === i ? e.target.value : x)) })} />
              {lang === "en" ? (
                <>
                  <label className="flex cursor-pointer items-center gap-2 font-semibold whitespace-nowrap">
                    <input type="radio" className="size-5 accent-felt" name="correct" checked={loc.correctIndex === i} onChange={() => setLocale("en", { correctIndex: i })} />
                    {t("admin.correct")}
                  </label>
                  {choices.length > 2 && (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t("admin.removeOption", { letter: "ABCDE"[i] ?? "" })}
                      onClick={() =>
                        setLocale("en", {
                          choices: choices.filter((_, j) => j !== i),
                          correctIndex: loc.correctIndex === null || loc.correctIndex === i ? null : loc.correctIndex > i ? loc.correctIndex - 1 : loc.correctIndex,
                        })
                      }
                    >
                      <X />
                    </Button>
                  )}
                </>
              ) : (
                i === en.correctIndex && <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground">
                    <Check className="size-4" />
                    {t("admin.correct")}
                  </span>
              )}
            </div>
          ))}
          {lang === "en" && choices.length < MAX_CHOICES && (
            <div>
              <Button type="button" size="sm" variant="outline" onClick={() => setLocale("en", { choices: [...choices, ""] })}>
                <Plus />
                {t("admin.addOption")}
              </Button>
            </div>
          )}
          {lang !== "en" && <p className="text-xs text-muted-foreground">{t("admin.optionsFollowEnglish")}</p>}
          {message("choicesCount", "choiceEmpty", "choicesDuplicate", "correctRequired", "choicesMismatch", "correctMismatch") && (
            <p className="text-sm font-semibold text-error-text">{message("choicesCount", "choiceEmpty", "choicesDuplicate", "correctRequired", "choicesMismatch", "correctMismatch")}</p>
          )}
        </fieldset>
      )}

      <Field label={t("game.answer")} id={id("answer")} hint={t("admin.answerHint")} error={message("answerRequired")}>
        <Textarea id={id("answer")} value={loc.answer} aria-invalid={!!message("answerRequired")} onChange={(e) => setLocale(lang, { answer: e.target.value })} />
      </Field>
      <Field label={t("admin.explanation")} id={id("explanation")}>
        <Textarea id={id("explanation")} value={loc.explanation ?? ""} onChange={(e) => setLocale(lang, { explanation: e.target.value || null })} />
      </Field>
      {draft.type === "open" && (
        <Field label={t("admin.accept")} id={id("accept")} hint={t("admin.acceptHint")}>
          <Input id={id("accept")} value={loc.accept ?? ""} onChange={(e) => setLocale(lang, { accept: e.target.value || null })} />
        </Field>
      )}
    </div>
  )
}
