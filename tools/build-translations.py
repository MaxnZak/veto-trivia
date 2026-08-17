#!/usr/bin/env python3
"""
Assemble the per-discipline translation files into the two packs the game
loads at runtime.

    data/translations/<category>.fr.json   ->  js/questions.fr.js
    data/translations/<category>.es.json   ->  js/questions.es.js

Each source file is a flat map of card id to translated fields:

    {
      "cardio-0001": { "q": "…", "a": "…" },
      "cardio-0004": { "q": "…", "a": "…", "x": "…", "k": "…" }
    }

      q = question   a = answer   x = explanation   k = accepted short answer
      c = choices (a complete list, or it is ignored)

Translating is incremental by design: a discipline is done when its file
exists, and the game falls back to English for every card that is not in
here yet. Re-run this after finishing any discipline.

Usage:
    python3 tools/build-translations.py
"""

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "data" / "translations"
BANK = ROOT / "js" / "questions.js"

LANGS = {
    "fr": {
        "out": ROOT / "js" / "questions.fr.js",
        "global": "VETO_QUESTIONS_FR",
        "header": (
            "/* Traduction française de la banque de questions.\n"
            "   Générée par tools/build-translations.py — ne pas éditer à la main.\n"
            "   Source : data/translations/*.fr.json\n\n"
            "   Une entrée par carte, indexée sur l'identifiant de js/questions.js :\n"
            "     q = question   a = réponse   x = explication   k = réponse courte\n"
            "   Toute carte absente reste en anglais : js/judge.js détecte la langue\n"
            "   de chaque carte, une banque à moitié traduite se corrige donc\n"
            "   normalement, chaque carte dans sa propre langue. */\n"
        ),
    },
    "es": {
        "out": ROOT / "js" / "questions.es.js",
        "global": "VETO_QUESTIONS_ES",
        "header": (
            "/* Traducción española del banco de preguntas.\n"
            "   Generada por tools/build-translations.py — no editar a mano.\n"
            "   Fuente: data/translations/*.es.json\n\n"
            "   Una entrada por carta, indexada por el identificador de\n"
            "   js/questions.js:\n"
            "     q = pregunta   a = respuesta   x = explicación   k = respuesta corta\n"
            "   Cualquier carta ausente permanece en inglés: js/judge.js detecta el\n"
            "   idioma de cada carta, de modo que un banco traducido a medias se\n"
            "   corrige con normalidad, cada carta en su propio idioma. */\n"
        ),
    },
}

FIELDS = ("q", "a", "x", "k", "c", "src", "reviewed")

CORRECTIONS = ROOT / "data" / "corrections.json"
# The same list js/bank.js overlays from data/corrections.json.
CORRECTABLE = ("question", "answer", "explanation", "category", "difficulty", "accept")


def fnv1a(s):
    """Must agree exactly with fnv1a() in js/qlang.js."""
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return format(h, "08x")


def _f(v):
    return "" if v is None else str(v).strip()


def fingerprint(card):
    """Must agree exactly with fingerprint() in js/qlang.js — same fields,
    same order, same NUL / SOH separators."""
    return fnv1a(
        "\x00".join(
            [
                _f(card.get("question")),
                _f(card.get("answer")),
                _f(card.get("explanation")),
                _f(card.get("accept")),
                "\x01".join(_f(c) for c in (card.get("choices") or [])),
            ]
        )
    )


def load_bank():
    """The bank as the browser actually sees it: js/questions.js with
    data/corrections.json overlaid, in the same order js/bank.js applies it.
    Fingerprinting the raw file instead would miss every card fixed with ✎,
    which is precisely the edit most likely to invalidate a translation."""
    text = BANK.read_text(encoding="utf-8")
    cards = json.loads(text[text.index("[") : text.rindex("]") + 1])
    by_id = {c["id"]: c for c in cards}

    applied = retired = 0
    if CORRECTIONS.is_file():
        try:
            store = json.loads(CORRECTIONS.read_text(encoding="utf-8")) or {}
        except json.JSONDecodeError:
            store = {}
        for cid, c in store.items():
            card = by_id.get(cid)
            if not card:
                continue
            # bank.js drops a correction whose source question has moved.
            if c.get("was") is not None and card.get("question") != c["was"]:
                continue
            if c.get("retired"):
                by_id.pop(cid, None)
                retired += 1
                continue
            for f in CORRECTABLE:
                if f in c:
                    card[f] = c[f]
            applied += 1

    return by_id, applied, retired


def build(lang, spec, cards):
    total = len(cards)
    merged = {}
    files = sorted(SRC_DIR.glob(f"*.{lang}.json"))
    problems, stale, untagged = [], [], []

    for path in files:
        data = json.loads(path.read_text(encoding="utf-8"))
        for cid, entry in data.items():
            card = cards.get(cid)
            if card is None:
                problems.append(f"{path.name}: unknown card id {cid!r}")
                continue
            if cid in merged:
                problems.append(f"{path.name}: {cid!r} already translated elsewhere")
                continue
            clean = {k: v for k, v in entry.items() if k in FIELDS and v not in (None, "")}
            if not clean.get("q") or not clean.get("a"):
                problems.append(f"{path.name}: {cid!r} needs both q and a")
                continue

            fp = fingerprint(card)
            got = clean.get("src")
            if got is None:
                # Pre-fingerprint entry. Emitted, but it cannot be checked
                # until it is stamped — run translate-questions.py --adopt.
                untagged.append(f"{path.name}:{cid}")
            elif got != fp:
                # The English moved since this was translated. Withholding it
                # makes the card fall back to English, which is the safe
                # direction; shipping it would state something the source
                # no longer says.
                stale.append((path.name, cid, "reviewed" if clean.get("reviewed") else "machine"))
                continue
            merged[cid] = clean

    body = json.dumps(merged, ensure_ascii=False, indent=1, sort_keys=True)
    spec["out"].write_text(
        f"{spec['header']}\nwindow.{spec['global']} = {body};\n", encoding="utf-8"
    )

    pct = 100 * len(merged) / total if total else 0
    print(f"{lang}: {len(merged)}/{total} cards ({pct:.0f}%) -> {spec['out'].relative_to(ROOT)}")
    print(f"    from {', '.join(p.name for p in files) or '(none)'}")
    if untagged:
        print(f"    · {len(untagged)} entr(ies) carry no src fingerprint — run"
              f" 'python3 tools/translate-questions.py --adopt' to stamp them")
    for name, cid, kind in stale:
        why = ("reviewed translation is now stale — needs a human, not the machine"
               if kind == "reviewed" else "English changed since translation")
        print(f"    ! STALE {cid} ({name}): {why}")
    for p in problems:
        print(f"    ! {p}")
    return problems, stale


def main():
    if not SRC_DIR.is_dir():
        sys.exit(f"no {SRC_DIR.relative_to(ROOT)} directory")

    cards, applied, retired = load_bank()
    note = f"{len(cards)} cards"
    if applied:
        note += f", {applied} correction(s) overlaid"
    if retired:
        note += f", {retired} retired"
    print(f"bank: {note}\n")

    problems, stale = [], []
    for lang, spec in LANGS.items():
        p, s = build(lang, spec, cards)
        problems += p
        stale += s

    if stale:
        sys.exit(f"\n{len(stale)} stale translation(s) withheld — those cards will be"
                 f" dealt in English until re-translated.")
    if problems:
        sys.exit(f"\n{len(problems)} problem(s) above — packs were still written.")


if __name__ == "__main__":
    main()
