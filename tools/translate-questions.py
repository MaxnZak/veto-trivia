#!/usr/bin/env python3
"""
Translate the cards that need it — and only those.

English is the single source of truth. Every translation entry carries `src`,
a fingerprint of the English it was made from (see tools/build-translations.py).
This script translates exactly the cards whose translation is missing, or whose
fingerprint no longer matches, and leaves everything else alone. Edit five cards
in Notion and five cards get re-translated.

    python3 tools/translate-questions.py --adopt
        Stamp entries that predate fingerprinting with the current fingerprint
        and mark them reviewed: true. Run once, after hand-writing translations.

    python3 tools/translate-questions.py --dry-run
        Say what would be translated, and what it would cost, without calling
        the API or writing anything.

    python3 tools/translate-questions.py [--lang fr] [--category cardio] [--limit 50]
        Do the work. Needs ANTHROPIC_API_KEY and `pip install anthropic`.

`reviewed: true` entries are NEVER overwritten. If the English changes under a
reviewed translation, this script reports it and moves on — a proofread card is
not silently downgraded back to machine output.

Machine output lands in data/translations/<category>-auto.<lang>.json, kept
apart from the hand-written files so the two never mix.
"""

import argparse
import importlib.util
import json
import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "data" / "translations"
GLOSSARY = SRC_DIR / "GLOSSARY.md"

# One definition of the fingerprint, imported rather than copied: three
# implementations of the same hash is how this kind of thing rots.
_spec = importlib.util.spec_from_file_location(
    "build_translations", ROOT / "tools" / "build-translations.py")
_bt = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_bt)

fingerprint, load_bank = _bt.fingerprint, _bt.load_bank

LANG_NAMES = {"fr": "French", "es": "Spanish"}
DEFAULT_MODEL = "claude-opus-5"     # --model claude-sonnet-5 is cheaper
BATCH = 10

SYSTEM = """You are translating a veterinary continuing-education trivia bank \
from English into {language}, for qualified veterinary surgeons.

The answers are the reference text an automatic scorer grades spoken answers \
against, and they are quoted into CPD records. A loose synonym is not cosmetic: \
it can mark a correct answer wrong, and it can end up in someone's evidence pack. \
Translate as a veterinary specialist writing for colleagues, not as a generalist.

Rules:
- Use the exact terminology in the glossary below. It overrides your own preference.
- Where the English uses a legacy term and the glossary gives the current one, use \
the current one.
- Never translate numbers, units, doses, gene names, drug abbreviations, or staging \
labels (ACVIM stage B, LA/Ao, mmHg, MyBPC3). Apply the decimal comma: 1.6 -> 1,6.
- Breed names stay as proper nouns unless the glossary gives a local form.
- A true/false question MUST contain the exact phrase from the glossary, verbatim. \
The game detects true/false cards by matching that phrase literally; any other \
wording silently breaks the card.
- Keep list structure, numbering and dashes exactly as in the source.
- Translate meaning, not word order. Write natural clinical {language}.

Return ONLY a JSON object mapping each card id to {{"q": ..., "a": ...}}. \
No commentary, no markdown fence.

--- GLOSSARY ---
{glossary}
"""


def load_entries(lang):
    """Every existing translation for `lang`, and which file each came from."""
    entries, origin = {}, {}
    for path in sorted(SRC_DIR.glob(f"*.{lang}.json")):
        for cid, e in json.loads(path.read_text(encoding="utf-8")).items():
            entries[cid] = e
            origin[cid] = path
    return entries, origin


def classify(cards, entries):
    """Split the bank into what needs work and what does not."""
    todo, stale_reviewed, ok, untagged = [], [], 0, []
    for cid, card in cards.items():
        e = entries.get(cid)
        fp = fingerprint(card)
        if e is None:
            todo.append(cid)
        elif e.get("src") is None:
            untagged.append(cid)
        elif e["src"] == fp:
            ok += 1
        elif e.get("reviewed"):
            stale_reviewed.append(cid)
        else:
            todo.append(cid)
    return todo, stale_reviewed, ok, untagged


def adopt(lang):
    """Stamp pre-fingerprint entries in place and mark them reviewed."""
    cards, _, _ = load_bank()
    changed_files = {}
    stamped = skipped = 0

    for path in sorted(SRC_DIR.glob(f"*.{lang}.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        dirty = False
        for cid, e in data.items():
            card = cards.get(cid)
            if card is None:
                skipped += 1
                continue
            if e.get("src") is None:
                e["src"] = fingerprint(card)
                e["reviewed"] = True
                stamped += 1
                dirty = True
        if dirty:
            changed_files[path] = data

    for path, data in changed_files.items():
        path.write_text(
            json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True) + "\n",
            encoding="utf-8")

    print(f"{lang}: stamped {stamped} entr(ies) as reviewed across "
          f"{len(changed_files)} file(s)"
          + (f", {skipped} unknown id(s) left alone" if skipped else ""))


def translate_batch(client, model, lang, cards, ids):
    payload = {cid: {"q": cards[cid]["question"], "a": cards[cid]["answer"]} for cid in ids}
    msg = client.messages.create(
        model=model,
        max_tokens=8000,
        # The glossary is the same on every call and dwarfs the cards themselves —
        # left uncached it is ~70% of all input tokens across a full run. Marking
        # it cached means it is billed in full once and read cheaply thereafter.
        system=[{
            "type": "text",
            "text": SYSTEM.format(
                language=LANG_NAMES[lang],
                glossary=GLOSSARY.read_text(encoding="utf-8") if GLOSSARY.is_file() else "(none)"),
            "cache_control": {"type": "ephemeral"},
        }],
        messages=[{"role": "user", "content": json.dumps(payload, ensure_ascii=False, indent=1)}],
    )
    text = "".join(b.text for b in msg.content if getattr(b, "type", "") == "text").strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
    return json.loads(text), msg.usage


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", choices=("fr", "es"), action="append")
    ap.add_argument("--category")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--adopt", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    langs = args.lang or ["fr", "es"]

    if args.adopt:
        for lang in langs:
            adopt(lang)
        print("\nNow re-run: python3 tools/build-translations.py")
        return

    cards, applied, _ = load_bank()
    if args.category:
        cards = {k: v for k, v in cards.items() if v.get("category") == args.category}
    print(f"bank: {len(cards)} cards"
          + (f", {applied} correction(s) overlaid" if applied else "") + "\n")

    plan, origins = {}, {}
    for lang in langs:
        entries, origin = load_entries(lang)
        origins[lang] = origin
        todo, stale_reviewed, ok, untagged = classify(cards, entries)
        if args.limit:
            todo = todo[: args.limit]
        plan[lang] = todo
        print(f"{lang}: {ok} current · {len(todo)} to translate"
              + (f" · {len(untagged)} unstamped (run --adopt)" if untagged else "")
              + (f" · {len(stale_reviewed)} reviewed-but-stale" if stale_reviewed else ""))
        for cid in stale_reviewed:
            print(f"    ! {cid}: reviewed translation, English has changed —"
                  f" needs a human, not the machine")

    total = sum(len(v) for v in plan.values())
    if not total:
        print("\nNothing to do.")
        return
    if args.dry_run:
        chars = sum(len(cards[c]["question"]) + len(cards[c]["answer"])
                    for v in plan.values() for c in v)
        print(f"\n--dry-run: {total} card(s), ~{chars:,} source characters. Nothing written.")
        return

    if not os.environ.get("ANTHROPIC_API_KEY"):
        sys.exit("\nANTHROPIC_API_KEY is not set. Export it, or use --dry-run.")
    try:
        import anthropic
    except ImportError:
        sys.exit("\n`pip install anthropic` first, or use --dry-run.")

    client = anthropic.Anthropic()
    for lang, todo in plan.items():
        if not todo:
            continue
        origin = origins[lang]
        fallback = SRC_DIR / f"{args.category or 'bank'}-auto.{lang}.json"
        files, recheck = {}, []

        def target(cid):
            """The file this card's translation already lives in — updated in
            place. Writing a re-translation to the -auto file instead would
            leave the same id in two files, which the build calls a duplicate
            and drops."""
            path = origin.get(cid, fallback)
            if path not in files:
                files[path] = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
            return files[path]

        for i in range(0, len(todo), BATCH):
            ids = todo[i : i + BATCH]
            try:
                got, usage = translate_batch(client, args.model, lang, cards, ids)
            except Exception as e:                      # keep what already worked
                print(f"    ! {lang} batch {i // BATCH + 1} failed: {e}")
                continue
            for cid in ids:
                t = got.get(cid)
                if not t or not t.get("q") or not t.get("a"):
                    print(f"    ! {lang} {cid}: no usable translation returned")
                    continue
                data = target(cid)
                prev = data.get(cid, {})
                # Merged, never replaced. Only q and a are re-derivable from a
                # translation call; k (accept), x (explanation) and c (choices)
                # are tuned per card — usually to stop the grader picking the
                # wrong option — and replacing the entry wholesale threw them
                # away silently, un-fixing the card the next time it was stale.
                if prev.get("k"):
                    recheck.append(cid)
                data[cid] = {**prev, "q": t["q"], "a": t["a"], "src": fingerprint(cards[cid])}
            # Written after every batch, so an interrupted run loses nothing.
            for path, data in files.items():
                path.write_text(
                    json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True) + "\n",
                    encoding="utf-8")
            # Three separate counters, and the difference is the whole point of
            # caching: `input_tokens` excludes the cached block entirely, so a
            # run that only printed it would look 4x cheaper than it is on the
            # first batch and give no evidence the cache ever paid off.
            wrote = getattr(usage, "cache_creation_input_tokens", 0) or 0
            read = getattr(usage, "cache_read_input_tokens", 0) or 0
            print(f"    {lang}: {min(i + BATCH, len(todo))}/{len(todo)}"
                  f"  (cards {usage.input_tokens}, glossary "
                  + (f"cached→{read}" if read else f"written {wrote}")
                  + f", out {usage.output_tokens})")

        for cid in recheck:
            print(f"    ! {lang} {cid}: kept its short answer (k) across a re-translation"
                  f" — check it still matches the new wording")
        print(f"{lang}: wrote {', '.join(sorted(p.name for p in files)) or '(nothing)'}")

    print("\nNow re-run: python3 tools/build-translations.py")


if __name__ == "__main__":
    main()
