import { Card, type CardLocale } from "@vet-rounds/domain"
import { Schema } from "effect"
import data from "../../../docs/spec/data/questions.json" with { type: "json" }
import { makeIndex } from "../src/index.ts"

/** The real bank, and the index the game builds from it. Shared by the tests. */
export const cards = Schema.decodeUnknownSync(Schema.Array(Card))(data.questions)
export const textOf = (l: CardLocale) => ({ question: l.sourceText, answer: l.answer, accept: l.accept })
export const index = makeIndex(cards.map((c) => textOf(c.locales.en)))
