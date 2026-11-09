"""Generate src/messages.generated.ts from docs/spec/data/ui-strings.json and game-config.json.

Run from the repository root:  python3 packages/cpd/scripts/extract-messages.py
The English text is the source; French and Spanish come from the old app's dictionary.
Fails if any translation is missing.
"""
import json, sys

UI = json.load(open("docs/spec/data/ui-strings.json"))["strings"]
CFG = json.load(open("docs/spec/data/game-config.json"))

KEYS = {
    "peer.one": "{n} colleague",
    "peer.many": "{n} colleagues",
    "session": "I took part in a structured clinical knowledge session ({session}) lasting {mins} minutes, with {peers}, covering {disciplines}. I was asked {faced} questions and answered {correct} of them correctly.",
    "noDiscipline": "no discipline",
    "well.hardest": "the hardest question I answered correctly was at {band} level, on {topic}",
    "well.cleared": "I answered everything I was asked in {disciplines}",
    "well": "What went well: {text}.",
    "joinAnd": ", and ",
    "clean.gaps": "Where the gaps were: I did not miss a question all evening. That tells me the level I was asked at sat inside what I already knew, which is comfortable rather than useful.",
    "clean.plan": "What I will do about it: the honest weakness here is reach, not recall. I saw least of {cat} tonight, so next session I will call for it deliberately and take it at very hard level, where I have least to lose and most to learn. Before {date} I will also write down the one thing from tonight's discussion — not from my own questions — that changed how I would manage a case.",
    "clean.planNoCat": "What I will do about it: the honest weakness here is reach, not recall. Next session I will call for the very hard cards rather than banking easy ones, and before {date} I will write down the one thing from tonight's discussion that changed how I would manage a case.",
    "gaps.ratio": "{cat} ({correct} of {faced})",
    "gaps": "Where the gaps were: {summary}.",
    "gaps.intro": "The specific things I could not answer were:",
    "gaps.bullet": "  • {topic} — {cat}, {band}",
    "gaps.more": "  • …and {n} more, listed in full above.",
    "shape.focused": "they sat in {disciplines} rather than being scattered across the evening, so this is a specific hole rather than a general one",
    "shape.spread": "they were spread across {n} disciplines rather than concentrated in one, so this is less a hole in a subject than the breadth of the evening finding its edges",
    "shape.mixed": "they were spread across {n} disciplines, with {cat} accounting for most of them",
    "level.deep": "and they sat mainly at the hard end, which is where I am asked to differentiate and appraise rather than simply recall — reading alone is unlikely to close that",
    "level.shallow": "and they sat mainly at the easy and medium end, which is recall and routine application — that is closeable by reading, and it is on me to close it",
    "level.mixed": "and they sat at a mix of levels, so part of this is recall and part of it is judgement",
    "tells": "What this tells me: {text}.",
    "joinComma": ", ",
    "tells.steals": "{n} of them were questions I buzzed in for on somebody else's turn, which is a different thing from being caught out on my own.",
    "plan": "What I will do about it: I will read around {disciplines} — specifically {topics} — and I will have done it before {date}.",
    "plan.deep": "Because these sat at the hard end, I will take at least one of them to a clinical meeting rather than only reading about it — the point is to hear how someone else reasons through it.",
    "plan.shallow": "These are things I should simply know, so this is reading rather than discussion, and there is no excuse for the same card catching me twice.",
    "one.withAnswer": "The one I most want to be sure of is {topic}. The answer was: {answer} I will check that against my own approach the next time I see a case like it in {cat}.",
    "one": "The one I most want to be sure of is {topic}, and I will check my own approach against it the next time I see a case like it in {cat}.",
    "nextTime": "Next time I will call for {cat} deliberately instead of steering around it, and take it at {band} level, so I can see whether any of this has actually stuck.",
    "listAnd": "{list} and {last}",
    "footer.attested": "This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant confirmed their own attendance at the end of play.",
    "footer.unattested": "This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant did not confirm their own attendance at the end of play, so the attendance shown rests on whoever ran the session rather than on the participant.",
    "footer.limits": "Hours shown are elapsed session time, not an estimate. This is a record of participation in a structured learning activity: it is not an RCVS-accredited qualification, it is not awarded by any veterinary regulator or awarding body, and it does not by itself constitute compliance with any CPD requirement.",
    "footer.responsibility": "Responsibility for logging CPD — in the RCVS 1CPD platform, or the equivalent in your jurisdiction — and for the accuracy of the reflection it contains remains with the participant.",
    "difficulty.green": "Easy",
    "difficulty.yellow": "Medium",
    "difficulty.orange": "Hard",
    "difficulty.red": "Very Hard",
}

out, missing = {}, []
for key, en in KEYS.items():
    entry = UI.get(en)
    if not entry or not entry.get("fr") or not entry.get("es"):
        missing.append(key)
        continue
    out[key] = {"en": en, "fr": entry["fr"], "es": entry["es"]}
for d in CFG["disciplines"]:
    out[f"discipline.{d['id']}"] = {"en": d["label"], "fr": d["label_fr"], "es": d["label_es"]}
if missing:
    sys.exit("missing translations: " + ", ".join(missing))

body = json.dumps(out, ensure_ascii=False, indent=2)
open("packages/cpd/src/messages.generated.ts", "w").write(
    "// Generated by packages/cpd/scripts/extract-messages.py from docs/spec/data. Do not edit by hand.\n"
    "// English is the source; French and Spanish were proofread in the previous app.\n\n"
    f"export const GENERATED = {body} as const\n"
)

O = json.load(open("docs/spec/data/learning-outcomes.json"))
outcomes = {f"{r['category']}/{r['difficulty']}": {"en": r["en"], "fr": r["fr"], "es": r["es"]} for r in O["outcomes"]}
bands = {}
for d, b in O["bands"].items():
    e = UI.get(b["verb"], {})
    bands[d] = {"en": b["verb"], "fr": e.get("fr"), "es": e.get("es")}
    if not bands[d]["fr"] or not bands[d]["es"]:
        sys.exit(f"missing band translation: {d}")
open("packages/cpd/src/outcomes.generated.ts", "w").write(
    "// Generated by packages/cpd/scripts/extract-messages.py from docs/spec/data. Do not edit by hand.\n\n"
    f"export const PREAMBLE = {json.dumps(O['preamble'], ensure_ascii=False, indent=2)} as const\n\n"
    f"export const BANDS = {json.dumps(bands, ensure_ascii=False, indent=2)} as const\n\n"
    f"export const STATEMENTS = {json.dumps(outcomes, ensure_ascii=False, indent=2)} as const\n"
)
print("messages", len(out), "outcomes", len(outcomes))
