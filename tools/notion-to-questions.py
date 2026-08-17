#!/usr/bin/env python3
"""
Convert the "VETERINARY TRIVIA - version véto" Notion page into the game's
question bank.

The Notion page stores each question as a toggle:

    <details>
    <summary><span color="orange_bg">The question text</span></summary>
        The answer text
    </details>

and the difficulty is the background colour on the question span. Each section
carries its own legend confirming the mapping:

    green_bg = Easy · yellow_bg = Moderate · orange_bg = Hard · red_bg = Very hard

Only the "Reviewed with Dr ..." (blue_bg) sections are used — the plain
yellow_bg sections are the older, uncoloured drafts.

Any fixes made in the game with "✎ Fix this card" are folded back in from
data/corrections.json, so a re-export never loses them.

Usage:
    python3 tools/notion-to-questions.py <notion-page-dump.txt>

Reads (if present):
    data/corrections.json   fixes made while playing, applied on top

Writes:
    data/questions.json     the bank, also importable through the setup screen
    js/questions.js         the same bank baked in so the game needs no import
"""

import json
import os
import re
import sys
import collections

# Notion section number -> game category id
CATEGORY_BY_SECTION = {
    '1': 'cardio',     # Cardiology / Respiratory
    '2': 'neuro',      # Neurology
    '3': 'infect',     # Infectious diseases
    '4': 'git',        # Gastro-intestinal
    '5': 'nephro',     # Nephrology
    '6': 'endo',       # Endocrine diseases
    '7': 'emergency',  # Emergency medicine
}

DIFFICULTY_BY_COLOR = {
    'green_bg': 'green',    # Easy
    'yellow_bg': 'yellow',  # Moderate
    'orange_bg': 'orange',  # Hard
    'red_bg': 'red',        # Very hard
}

DETAILS = re.compile(r'<details>\s*<summary>(.*?)</summary>(.*?)</details>', re.S)
# Greedy on purpose, to the *last* </span> of the summary. Notion breaks a line
# into a fresh run wherever the formatting changes, and each run comes out as
# its own span — so a question that italicises a species name arrives as
# `<span …>What is the treatment for </span><span …>Babesia</span><span …>?</span>`.
# A non-greedy match stops at the first closing tag and silently drops the rest
# of the question; clean() strips the inner tags anyway.
COLOUR_SPAN = re.compile(
    r'<span color="(green_bg|yellow_bg|orange_bg|red_bg)">(.*)</span>', re.S)
HEADING = re.compile(r'^## .*$', re.M)
IMAGE = re.compile(r'!\[\]\((https?://[^)]+)\)')


def clean(text):
    """Strip Notion markup down to the plain text a player should hear."""
    text = re.sub(r'<span[^>]*>|</span>', '', text)   # keep inner text
    text = re.sub(r'<[^>]+/?>', '', text)             # any other tags
    text = text.replace('\\\\', '\\')
    text = re.sub(r'\\([~<>*_`#\[\]()+-])', r'\1', text)   # markdown escapes
    text = re.sub(r'\*\*(.*?)\*\*', r'\1', text, flags=re.S)  # bold
    text = re.sub(r'`([^`]*)`', r'\1', text)                  # inline code
    text = text.replace('\u00a0', ' ')
    text = re.sub(r'[*_]{3,}', '', text)              # trailing ***** noise
    text = re.sub(r'\s+', ' ', text)
    return text.strip()


def parse(raw):
    # The dump is a single JSON-ish line with escaped newlines.
    text = raw.replace('\\n', '\n').replace('\\t', '\t').replace('\\"', '"')

    heads = [(m.start(), m.group(0)) for m in HEADING.finditer(text)]
    questions, images, skipped = [], [], collections.Counter()

    for i, (pos, head) in enumerate(heads):
        end = heads[i + 1][0] if i + 1 < len(heads) else len(text)
        title = re.sub(r'<[^>]+>', '', head).replace('## ', '').strip()

        m = re.match(r'^(\d)\.', title)
        if not m:
            continue
        # Only the reviewed/corrected copies carry colour-coded questions.
        if 'blue_bg' not in head:
            continue
        category = CATEGORY_BY_SECTION[m.group(1)]
        section = text[pos:end]

        for n, det in enumerate(DETAILS.finditer(section)):
            span = COLOUR_SPAN.search(det.group(1))
            if not span:
                skipped[category] += 1     # notes-to-self, not questions
                continue

            question = clean(span.group(2))
            answer = clean(det.group(2))
            if not question or not answer:
                skipped[category] += 1
                continue

            entry = {
                'id': f'{category}-{len(questions) + 1:04d}',
                'category': category,
                'difficulty': DIFFICULTY_BY_COLOR[span.group(1)],
                'question': question,
                'answer': answer,
            }

            # An image placed directly after a toggle belongs to that question
            # ("what is the arrhythmia on this ECG?"). Notion's S3 links are
            # signed and expire within minutes, so record them for download.
            # The window has to be generous: signed S3 links run ~1500 chars,
            # and the regex needs the closing paren inside it.
            tail = section[det.end():det.end() + 4000].lstrip()
            img = IMAGE.match(tail)
            if img:
                entry['image'] = f'data/images/{entry["id"]}.png'
                images.append((entry['id'], img.group(1)))

            questions.append(entry)

    return questions, images, skipped


# The fields "✎ Fix this card" is allowed to overwrite.
CORRECTABLE = ('question', 'answer', 'explanation', 'category', 'difficulty', 'accept')


def apply_corrections(questions, path):
    """Overlay data/corrections.json onto a freshly parsed bank.

    Ids are positional, so a question added in Notion shifts every id below it.
    Each correction therefore remembers the question text it was made against,
    and that text is trusted over the id. A correction that matches neither is
    reported rather than applied — usually it means you have since fixed the
    same question in Notion itself, and it can be deleted.
    """
    try:
        with open(path, encoding='utf-8') as f:
            store = json.load(f)
    except FileNotFoundError:
        return questions, 0, []
    except (OSError, ValueError) as e:
        print(f'⚠️  ignoring data/corrections.json — {e}\n')
        return questions, 0, []

    if not isinstance(store, dict) or not store:
        return questions, 0, []

    by_id = {q['id']: q for q in questions}
    by_text = {}
    for q in questions:
        by_text.setdefault(q['question'], q)

    applied, stale, retired = 0, [], set()
    for qid, c in store.items():
        if not isinstance(c, dict):
            continue
        was = c.get('was')
        q = by_id.get(qid)
        if was is not None and (q is None or q['question'] != was):
            q = by_text.get(was)
        if q is None:
            stale.append(qid)
            continue

        applied += 1
        if c.get('retired'):
            retired.add(id(q))
            continue
        for field in CORRECTABLE:
            if field not in c:
                continue
            if c[field] is None:
                q.pop(field, None)
            else:
                q[field] = c[field]

    if retired:
        questions = [q for q in questions if id(q) not in retired]

    print(f'{applied} correction(s) applied from data/corrections.json'
          + (f', {len(retired)} card(s) retired' if retired else ''))
    if stale:
        print(f'⚠️  {len(stale)} correction(s) no longer match any question — '
              'already fixed in Notion? Remove them from data/corrections.json:')
        for qid in stale:
            print(f'      {qid}  {(store[qid].get("was") or "")[:70]}')
    print()
    return questions, applied, stale


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    questions, images, skipped = parse(open(sys.argv[1]).read())

    if not questions:
        sys.exit('No questions found — is that the right page dump?')

    questions, _, _ = apply_corrections(
        questions, os.path.join(root, 'data', 'corrections.json'))

    os.makedirs(os.path.join(root, 'data'), exist_ok=True)
    with open(os.path.join(root, 'data', 'questions.json'), 'w') as f:
        json.dump(questions, f, ensure_ascii=False, indent=1)

    with open(os.path.join(root, 'js', 'questions.js'), 'w') as f:
        f.write('/* Generated by tools/notion-to-questions.py — do not edit by hand.\n'
                '   Source: the "VETERINARY TRIVIA - version véto" Notion page.\n'
                f'   {len(questions)} questions. Re-run the script to refresh.\n'
                '   Fixes belong in data/corrections.json — use "✎ Fix this card"\n'
                '   in the game, and they will survive the next re-export. */\n\n')
        f.write('window.VETO_QUESTIONS = ')
        json.dump(questions, f, ensure_ascii=False, indent=1)
        f.write(';\n')

    with open(os.path.join(root, 'data', 'image-urls.txt'), 'w') as f:
        for qid, url in images:
            f.write(f'{qid}\t{url}\n')

    grid = collections.Counter((q['category'], q['difficulty']) for q in questions)
    cats = ['cardio', 'neuro', 'infect', 'git', 'nephro', 'endo', 'emergency']
    diffs = ['green', 'yellow', 'orange', 'red']
    print(f'{len(questions)} questions written\n')
    print(f'{"":10} {"easy":>6}{"med":>6}{"hard":>6}{"vhard":>7}{"total":>8}')
    for c in cats:
        row = [grid[(c, d)] for d in diffs]
        print(f'{c:10} {row[0]:6}{row[1]:6}{row[2]:6}{row[3]:7}{sum(row):8}')
    print(f'\n{len(images)} image questions, {sum(skipped.values())} non-question toggles skipped')


if __name__ == '__main__':
    main()
