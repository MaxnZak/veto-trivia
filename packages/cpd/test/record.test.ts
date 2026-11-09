import { CpdSession } from "@vet-rounds/domain"
import { Schema } from "effect"
import { describe, expect, it } from "vitest"
import { buildSession, editReflection, footer, hoursOf, mergeRecord, outcomesCovered, people, recordsOf, toCsv, topicOf, years } from "../src/index.ts"
import { cardText, finishedGame, START } from "./fixture.ts"

const MIN = 60_000
const plays = [
  { seat: 0, discipline: "emergency", difficulty: "green", correct: true },
  { seat: 0, discipline: "cardio", difficulty: "orange", correct: false },
  { seat: 0, discipline: "nephro", difficulty: "yellow", correct: false },
  { seat: 0, discipline: "cardio", difficulty: "yellow", correct: true },
  { seat: 1, discipline: "neuro", difficulty: "red", correct: false, role: "steal" },
] as const
const build = (lang: "en" | "fr" | "es" = "en", confirmations: Record<string, number> = { p1: START + 93 * MIN }) =>
  buildSession(finishedGame(["Camille Roussel", "Yann Le Goff", "Inès"], [...plays]), { confirmations, cardText, lang, now: START + 94 * MIN })

describe("records", () => {
  it("is a valid CpdSession with every block stored (fix for B1)", () => {
    expect(() => Schema.decodeUnknownSync(CpdSession)(build())).not.toThrow()
  })

  it("CPD-21 numbers each record by seat under the session id", () => {
    const s = build()
    expect(s.records.map((r) => r.recordId)).toEqual([1, 2, 3].map((n) => `${s.id}-0${n}`))
  })

  it("CPD-12 produces a record for a participant who did not confirm, marked as such", () => {
    const s = build()
    expect(s.records.map((r) => r.confirmedAt !== null)).toEqual([true, false, false])
    expect(footer("en", false)[0]).toMatch(/did not confirm/)
    expect(footer("en", true)[0]).toMatch(/confirmed their own attendance/)
  })

  it("CPD-22 counts hours to the nearest quarter, never zero after a minute", () => {
    expect([hoursOf(30_000), hoursOf(11 * MIN), hoursOf(92 * MIN), hoursOf(150 * MIN)]).toEqual([0, 0.25, 1.5, 2.5])
    expect(build()).toMatchObject({ minutes: 92, hours: 1.5 })
  })

  it("CPD-02 keeps the text of each missed card as it was shown, with how it was faced", () => {
    const [camille, yann] = build().records
    expect(camille?.misses.map((m) => [m.question, m.answer])).toEqual([
      ["What is the name of the gene predisposing Maine Coons to HCM?", "MyBPC3."],
      ["Which staging system is used for chronic kidney disease in dogs and cats?", "The IRIS staging system."],
    ])
    expect(yann?.misses[0]?.role).toBe("steal")
  })

  it("§7.4 tallies discipline × difficulty, in game order", () => {
    const camille = build().records[0]
    expect(camille).toMatchObject({ faced: 4, correct: 2, points: 3 })
    expect(camille?.byDiscipline.map((d) => [d.discipline, d.correct, d.faced])).toEqual([["cardio", 1, 2], ["nephro", 0, 1], ["emergency", 1, 1]])
    expect(camille?.grid).toHaveLength(4)
  })

  it("§7.5 lists each outcome once, disciplines then easy to very hard", () => {
    expect(outcomesCovered([{ discipline: "nephro", difficulty: "red" }, { discipline: "cardio", difficulty: "orange" }, { discipline: "cardio", difficulty: "orange" }, { discipline: "cardio", difficulty: "green" }]))
      .toEqual([{ discipline: "cardio", difficulty: "green" }, { discipline: "cardio", difficulty: "orange" }, { discipline: "nephro", difficulty: "red" }])
  })

  it("CPD-31/40 only the reflection changes after issue, stamped with its edit time", () => {
    const s = build()
    const id = s.records[0]?.recordId as string
    const edited = editReflection(s, id, "My own words.", START + 200 * MIN)
    expect(edited.records[0]).toMatchObject({ reflection: "My own words.", reflectionEditedAt: START + 200 * MIN, faced: 4 })
    expect(edited.records[1]).toEqual(s.records[1])
  })

  it("CPD-42 two copies of a record keep the newest reflection edit", () => {
    const s = build()
    const base = s.records[0]
    if (!base) throw new Error()
    const older = { ...base, reflection: "older", reflectionEditedAt: 10 }
    const newer = { ...base, reflection: "newer", reflectionEditedAt: 20 }
    expect(mergeRecord(older, newer).reflection).toBe("newer")
    expect(mergeRecord(newer, older).reflection).toBe("newer")
  })
})

describe("reflection draft", () => {
  it("§7.6 is written in the first person from the participant's own evening", () => {
    const text = build().records[0]?.reflection ?? ""
    expect(text).toMatch(/^I took part in a structured clinical knowledge session \(The Critical Care Resident\) lasting 92 minutes, with 2 colleagues/)
    expect(text).toMatch(/What went well: the hardest question I answered correctly was at medium level/)
    expect(text).toMatch(/Where the gaps were: Cardiology \(1 of 2\) and Nephrology \(0 of 1\)/)
    expect(text).toMatch(/they sat in Cardiology and Nephrology rather than being scattered/)
    expect(text).toMatch(/• the gene predisposing Maine Coons to HCM — Cardiology, hard/)
    expect(text).toMatch(/The answer was: MyBPC3\./)
    expect(text).toMatch(/7 December 2026/) // four weeks after 9 November
  })

  it("§7.6 notices when most misses came from steals", () => {
    const s = buildSession(
      finishedGame(["Camille", "Yann"], [
        { seat: 0, discipline: "neuro", difficulty: "red", correct: false, role: "steal" },
        { seat: 0, discipline: "nephro", difficulty: "red", correct: false, role: "steal" },
      ]),
      { confirmations: {}, cardText, lang: "en", now: START + 100 * MIN },
    )
    expect(s.records[0]?.reflection).toMatch(/2 of them were questions I buzzed in for on somebody else's turn/)
    expect(s.records[0]?.reflection).toMatch(/hard end/)
  })

  it("§7.6 a clean sheet gets a plan of reach, not revision", () => {
    const s = buildSession(finishedGame(["Camille", "Yann"], [{ seat: 0, discipline: "endo", difficulty: "green", correct: true }]), { confirmations: {}, cardText, lang: "en", now: START + 100 * MIN })
    expect(s.records[0]?.reflection).toMatch(/I did not miss a question all evening/)
    expect(s.records[0]?.reflection).toMatch(/I saw least of Endocrinology tonight/)
  })

  it("B21 a one-player session never says “with 0 colleagues”", () => {
    const s = buildSession(finishedGame(["Camille"], [{ seat: 0, discipline: "endo", difficulty: "green", correct: true }]), { confirmations: {}, cardText, lang: "en", now: START + 100 * MIN })
    expect(s.records[0]?.reflection).toMatch(/on my own/)
    expect(s.records[0]?.reflection).not.toMatch(/0 colleague/)
  })

  it("CPD-34 is generated in the session's language, dates day before month", () => {
    const fr = build("fr").records[0]?.reflection ?? ""
    expect(fr).toMatch(/^J’ai participé à une séance structurée/)
    expect(fr).toMatch(/7 décembre 2026/)
    expect(build("es").records[0]?.reflection).toMatch(/7 de diciembre de 2026/)
  })

  it("§7.6 cuts a question down to its topic, keeping the bank's capitals", () => {
    expect(topicOf("What is the name of the gene predisposing Maine Coons to HCM?")).toBe("the gene predisposing Maine Coons to HCM")
    expect(topicOf("At what approximate diameter of left atrial dilation is a cat considered at risk for thrombus formation: ~5mm? ~10mm? ~15mm?"))
      .toBe("At what approximate diameter of left atrial dilation is a cat considered at risk for thrombus…")
    expect(topicOf("What is a PDA?")).toBe("What is a PDA?")
    expect(topicOf("True or false? ACTH stimulation is the test of choice for Addison's disease.")).toBe("ACTH stimulation is the test of choice for Addison's disease")
  })
})

describe("dashboard", () => {
  const s2026 = build()
  const s2025 = { ...build(), id: "VT-20250301-AAAAAA", startedAt: Date.UTC(2025, 2, 1), endedAt: Date.UTC(2025, 2, 1) + 60 * MIN, hours: 1 }

  it("CPD-51 lists the years with a session, newest first", () => {
    expect(years([s2025, s2026], "Europe/Paris")).toEqual([2026, 2025])
  })

  it("CPD-50/52 sums person-hours, sorts by hours then name, and flags unconfirmed records", () => {
    const all = people([s2025, s2026], { timeZone: "Europe/Paris" })
    expect(all.map((p) => [p.name, p.hours, p.sessions])).toEqual([["Camille Roussel", 2.5, 2], ["Inès", 2.5, 2], ["Yann Le Goff", 2.5, 2]])
    expect(all.find((p) => p.name === "Camille Roussel")?.unconfirmed).toBe(0)
    expect(people([s2025, s2026], { timeZone: "Europe/Paris", year: 2025 }).every((p) => p.hours === 1)).toBe(true)
  })

  it("CPD-56 gathers one person's records, newest first", () => {
    expect(recordsOf([s2025, s2026], "camille roussel").map((x) => x.session.id)).toEqual([s2026.id, s2025.id])
  })

  it("CPD-57 exports one CSV row per participant per session, CRLF, quoted when needed", () => {
    const csv = toCsv([s2026], { timeZone: "Europe/Paris" })
    const lines = csv.split("\r\n")
    expect(lines[0]).toBe("Record ID,Session ID,Date,Start,End,Hours,Participant,Attendance confirmed,Confirmed at,Activity,Questions faced,Answered correctly,Disciplines covered,Learning outcomes engaged,Reflection recorded,Record issued")
    expect(lines).toHaveLength(5) // header, 3 rows, trailing empty
    expect(lines[1]).toContain("Camille Roussel,yes,")
    expect(lines[1]).toContain("Cardiology; Nephrology; Emergency")
    expect(toCsv([s2026], { timeZone: "Europe/Paris", year: 2025 }).split("\r\n")).toHaveLength(2)
  })

  it("CPD-57 writes date and times on the practice's clock, whatever the device", () => {
    // The session starts at 19:02 in Paris (18:02 UTC) and ends 92 minutes later.
    const row = (tz: string) => toCsv([s2026], { timeZone: tz }).split("\r\n")[1]?.split(",").slice(2, 5)
    expect(row("Europe/Paris")).toEqual(["2026-11-09", "19:02", "20:34"])
    expect(row("Europe/London")).toEqual(["2026-11-09", "18:02", "19:34"])
  })

  it("CPD-51 a session late on 31 December belongs to the year on the practice's clock", () => {
    const nye = { ...s2026, startedAt: Date.UTC(2025, 11, 31, 23, 30) } // 00:30 on 1 January in Paris
    expect(years([nye], "Europe/Paris")).toEqual([2026])
    expect(years([nye], "Europe/London")).toEqual([2025])
  })
})
