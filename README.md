# 🐾 The Vet Rounds

A shared-screen veterinary trivia game for **2–15 players**. Two dice, seven disciplines,
one challenge to finish.

## Run it

**Double-click `Play The Vet Rounds.command`.**

It starts a small local web server in this folder and opens the game in your browser.
A Terminal window stays open while you play — leave it there, and close it (or press
Ctrl-C) when you're done, which stops the server. If a server was ever left running
by a crash or a force-quit, the next launch finds it and shuts it down first, so you
never end up with a pile of them.

Handy: drag `Play The Vet Rounds.command` onto your Dock, or right-click it →
*Make Alias* and drop the alias on your Desktop.

Two alternatives, if you ever want them:

- **Double-click `index.html`.** The game is built to work straight off the file system —
  no server needed. Two things you lose: an imported question bank is stored per-origin,
  so a bank loaded via the server won't show up here (and vice versa), and corrections
  made with ✎ — along with your CPD records — stay inside the browser instead of being
  written to `data/corrections.json` and `data/cpd-sessions.json`.
- **Start it by hand**, e.g. to let other devices on your wifi see the screen:

  ```bash
  cd "/Users/maximilienbozon/Desktop/Trivia Veto" && python3 tools/serve.py 4173
  ```

  Then open <http://localhost:4173>. `tools/serve.py` is `python3 -m http.server` plus two
  routes that save your corrections and your CPD records to disk; plain
  `http.server` works too, minus those.

---

## How it plays

Everyone sits around **one screen** (laptop, TV, projector) and takes turns. The screen is
the board: it rolls the dice, deals the question, tracks every player's points and decides
when someone has won. The table judges whether an answer was good enough — that keeps
open-ended clinical answers workable, which a strict string match never would.

**A turn:**

1. The active player throws both dice.
   - 🎲 **Die N-1 — Category** (10 faces): Cardio · Neuro · Infect · GIT · Nephro · Endo · Emergency · Choose ×3
   - 🎲 **Die N-2 — Difficulty** (6 faces): 🟢 Easy · 🟡 Medium · 🟠 Hard · 🔴 Very Hard · Choose ×2
   - In a **one discipline** game (below) only the difficulty die is thrown.
2. Any **Choose** face opens a picker.
3. The question is dealt. Answer it out loud — **or tap it**, if the card came with
   buttons on it (below).
4. The table votes **✓ Got it** or **✕ Missed it** — *before* the answer is shown.
5. Correct → you take that category's card, worth its colour. Missed → it goes up for
   grabs (below).
6. The answer and explanation are shown to everyone, then play passes on.

**First player to complete their challenge wins.**

### 💎 A card is worth its colour

| | 🟢 Easy | 🟡 Medium | 🟠 Hard | 🔴 Very Hard |
|---|---|---|---|---|
| **Points** | 1 | 2 | 3 | 4 |

A challenge asks for **points in a discipline**, not a number of cards — *4 points of
cardiology* is one 🟠 and one 🟢, or two 🟡, or a single 🔴 with one to spare.
Overshooting is free and never wasted.

This is the whole reason the difficulty die has **Choose** faces. Under card counting
there was no reason to pick anything but 🟢; now the question is how greedy you feel,
and the maths is deliberately close to a coin flip:

| Pick | Points | Roughly answered | Points per roll |
|---|---|---|---|
| 🟢 Easy | 1 | 85% | 0.85 |
| 🟡 Medium | 2 | 65% | 1.30 |
| 🟠 Hard | 3 | 45% | 1.35 |
| 🔴 Very Hard | 4 | 30% | 1.20 |

Nearly flat, so there is no difficulty that is simply *correct*. What tips it is how
good you are at that discipline, how close you are to closing the goal — and that a
missed 🔴 hands the table a shot at **four points**. Call for red and the room leans in.

> **Why judge before revealing?** Because a steal is worthless if everyone has already
> seen the answer. If the table genuinely can't judge from memory, **👁 Show answer**
> reveals it — but that forfeits the steal for this question, by design.

### ⚡ Steal on a miss

When the active player misses, the question goes **up for grabs**. Whoever shouts first
gets tapped on the screen and takes one shot at the *same* question — no helps, no dice.
Get it right and the card is theirs. Get it wrong and nobody scores. "Nobody went for it"
skips straight on.

This is the single biggest change to table energy: it removes dead turns and gives all
14 other players a reason to think during someone else's question. It also cuts the game
length by a quarter to a third — *Ward Cover* runs 85 questions with steals off and 63
with them on (`node tools/simulate.js --no-steal`). Toggle it off in House Rules if you
want the original feel.

### 👆 Some cards you tap

**413 of the 1429 cards — nearly three in ten — are answered by choosing**, and those
arrive with buttons on them: **True / False**, or the options laid out A B C. Tap one and
that is your answer. The game knows which button was right, so it settles the card there
and then — correct books it, wrong is a miss — the same way the microphone rule does. The
table's **✓ / ✕ stay on screen as an overrule**, for the card the bank has wrong.
**1 – 5 on the keyboard** works too, for a table sitting well back from the screen.

**One tap, one shot.** There is no more precise second go at a list of options, only the
next option along.

Only 222 of these were ever written as a tidy `true or false`. The other 191 hide their
options inside the question, the way anyone typing questions into a document does:

> At what approximate diameter of left atrial dilation is a cat considered at risk for
> thrombus formation: ~5mm? ~10mm? ~15mm?

`js/judge.js` pulls those back out — the question on one side, the buttons on the other —
and reads which one is right off the card's own answer. **A card it cannot be sure about
is left completely alone**, as an ordinary spoken question: 13 lists it could not parse or
could not grade, and 2 true/false cards whose answer never says which. Buttons the game
cannot grade would be worse than no buttons.

> **A missed two-option card is not up for grabs.** Get a true/false wrong and the table
> has just watched the other option become the answer; letting someone steal that is
> giving away a card for knowing how to count to two. Three options or more is still a
> guess, so those go up for grabs as normal.

`node tools/judge-test.js` reports what was found and what was left alone, and names any
card whose options are too alike to tell apart by ear — those are still exact to tap.

### The three helps

| Help | Default | What it does |
|---|---|---|
| 🐒 **Monkey** | 2 | Ask a named friend for a hint. If the table agrees their hint genuinely got you there, **that friend immediately gets a free question** — any category, any difficulty, no dice. |
| 🪂 **Escape** | 3 | Throw the dice again. Usable before you draw, or after you've seen the question (the discarded question is burned). |
| ⏱️ **Timer** | off | Optional 30 / 60 / 90 s per question. Buzzes at zero but does **not** reveal — the table still judges, so the steal stays live. Stops once a player starts speaking, with the microphone rule on. |

A monkey called *during* a monkey-reward question doesn't chain into another reward —
otherwise two players could feed each other free cards forever. The stealer gets no
helps on their steal attempt.

### 🎤 Say it out loud

Off by default. Turned on in House Rules, the player **answers into the microphone** and
the game scores what it heard against the card, instead of the table deciding.

**How much you have to get right depends on the colour** — and it tightens as the card
gets easier, which sounds backwards and is not. An easy answer is one or two words; you
either know them or you don't. A very hard one is a paragraph nobody recites out loud, so
hitting its substance is the most that can fairly be asked.

| Card | Bar |
|---|---|
| 🟢 Easy | **90%** of the answer |
| 🟡 Medium | **80%** |
| 🟠 Hard | **70%** |
| 🔴 Very hard | **60%** |

**Two tries each.** Clear the bar and the card books itself — the same as the table
pressing *Got it*. Miss and you are told which kind of miss it was:

- **"On the right track, but not precise enough"** — you are within reach of the bar.
- **"That's not the answer"** — you are not.

Miss twice and it counts as a miss like any other, which means **the card goes up for
grabs**. The stealer then gets their own two tries at the microphone. The table's own
*Got it* / *Missed it* buttons never go away — they become **Overrule**, because a
microphone mishears and a scorer does not know that "complete AV block" and
"third-degree AV block" are the same thing.

**One shot on a true/false or a multiple choice.** A card whose answer is a *pick* is not
scored out of the answer at all — tap the button, or say *true*, *false*, or the option
you mean (its letter does), and that is your answer. No percentage, no bar, no second go:
a second try at two options is not a more precise answer, it is the other option, and two
tries at a true/false is a coin nobody can lose. The game reads the everyday ways of
saying it — *that's false*, *it's not true*, *ce n'est pas vrai*, *no es cierto* — and
"no idea" is not an answer either way. A true/false card whose answer never actually says
which it is stays an ordinary card, on two tries.

**English, French and Spanish.** The language is picked per card from the card itself, or
pinned in House Rules. Number words are understood as numbers in all three — *quinze
millimètres*, *uno coma seis*, *ninety to a hundred* — and initials count either way
round, so **HCM** and *hypertrophic cardiomyopathy* are the same answer.

> Needs Chrome, Edge or Safari (Firefox has no speech recognition), and the game served
> over `http://localhost` — which is what **Play The Vet Rounds.command** does. Opened as a
> file off the disk, the microphone is blocked and the panel says so. Nothing is recorded
> or sent anywhere: the transcript lives as long as the question is on screen.

### Challenges

Eight challenges in three tiers. Either everyone races the **same** challenge, each player
is dealt **their own** at random, or the whole table spends the night in **one discipline**
(below). Each card shows a measured estimate — the average number of **questions** a
4-player game takes, from `tools/simulate.js`.

| Tier | Challenges | Length |
|---|---|---|
| **Short** | Triage · First Opinion · Ward Round | 21–31 questions, ~30–45 min |
| **Standard** | The Internist · The Critical Care Resident · Ward Cover | 34–63 questions, ~45 min–1.5 h |
| **Marathon** | The Diplomate · The Referral Clinician | 67–90 questions, 2 h+ |

Your original example — *cardiology and neurology to the hilt, plus infectious disease* —
is in there as **The Referral Clinician** (11 · 11 · 6 points), still the deepest goal
in the box.

> **Measuring:** run `node tools/simulate.js` for the table above, `--compare` to check a
> change against the old card-count goals, or `--sweep` to see what a whole set of targets
> does. Its assumptions are at the top of the file; **its success rates are the knob** if
> your table runs faster or slower than the numbers here. It counts questions, not
> minutes — the wall-clock figure on each card assumes 90 s per question ([ui.js:74](js/ui.js:74)).

> **The one rule for editing challenges:** game length is driven by the **largest single
> category target**, not the point total. The dice land on any given discipline about 1
> roll in 2.5 (counting Choose faces), so 11 points of cardiology is far more expensive
> than 2 points in each of five disciplines. Breadth is cheap, depth is expensive — though
> less lopsided than it was under card counts, since a 🔴 banks four at once.
> Re-measure after you change a goal.

### 🎯 One discipline all night

Set **The Challenge → One discipline** and pick a subject: the whole table plays nothing
but cardiology, or nothing but nephrology, all evening. It is the mode for a practice that
wants one topic covered properly rather than a tour of the hospital.

What changes:

- **Only the difficulty die is thrown.** The category die stays in the box — every
  question, on every turn, is in the discipline you picked. The screen shows it as a
  locked tile next to the die rather than pretending to roll for it.
- **A Choose face on the difficulty die still opens the difficulty picker**, and a
  monkey's free question is still a free pick — of difficulty only.
- **The challenge is still points, and a card is still worth its colour** — 🟢1 🟡2 🟠3 🔴4,
  exactly as everywhere else. All of them are simply owed to the one discipline.

| Target | Points | Length |
|---|---|---|
| **Rotation** | 16 | ≈ 20 questions, ~30 min |
| **The Deep Dive** | 24 | ≈ 33 questions, ~45 min |
| **The Specialist** | 44 | ≈ 70 questions, ~1.8 h |

The targets are bigger than a spread challenge's for the same evening, and that is the
point: nothing is ever drawn off-target and no roll is wasted, so a point costs about
1.6 questions instead of 2.2. The picker prints how many cards the bank holds in each
discipline (≈200 each), which is what to check before choosing **The Specialist** on a
bank you have trimmed. Measure changes with `node tools/simulate.js --solo` — it also
prints the whole point scale, so a new target can be read straight off it.

---

## 📋 CPD records

A practice does not buy a quiz. It buys the evening *and* the paperwork the
evening should have produced — which is why the game can turn a finished
session into **one record per person**, and keep those records so whoever holds
the training budget can produce a year's evidence in one click.

Nothing here is invented. Every figure comes from something the engine already
watched happen: who faced which question, at what difficulty, in which
discipline, and how the table judged it.

### At the end of a game

Either route ends in the same place:

- **Someone wins** → *📋 Create CPD records* on the victory screen.
- **You call it a night** → **✕** now offers *End and create records*, as well as
  ending without them.

Then **one tap per player**: each person confirms *"I took part in this
session"* before anything is generated. That is what makes the record
self-attested by the participant rather than asserted by whoever was holding the
laptop — a meaningfully stronger position in front of an assessor, for one
screen. **A record is still produced for anyone who does not tap**, marked as
unconfirmed, and its footer says plainly that attendance there rests on the
organiser. Nobody is quietly dropped from a session they sat through.

### What a record says

| | |
|---|---|
| **Record id** | `VT-20260816-7Q3K9F-01` — the day, the session, the seat |
| **Issued** | a timestamp, stamped once |
| **Duration** | elapsed session time, to the nearest quarter hour |
| **What was covered** | discipline × difficulty, answered correctly / faced |
| **Learning outcomes engaged** | the stated outcomes those questions map onto |
| **Questions not answered correctly** | each one, with the card's own answer |
| **Reflection** | a draft seeded from that person's own misses — editable |
| **Footer** | what this is, and what it is not |

**🖨 Print / Save as PDF** gives one A4 page per participant, or *🖨 this one* for
a single record.

### The 28 learning outcomes

One outcome statement per discipline × difficulty band — 7 × 4 — in
`js/outcomes.js`. This is what makes the record read as education rather than as
a scoreboard, and the difficulty die is what makes it honest: a card's colour is
not decoration, it says what level of thinking the question asked for.

| Band | Verb | Level |
|---|---|---|
| 🟢 Easy | Recall and recognise | day-one knowledge |
| 🟡 Medium | Apply | routine first-opinion practice |
| 🟠 Hard | Differentiate | the complex or ambiguous case |
| 🔴 Very Hard | Critically appraise | referral-level, and its limits |

Every statement opens with a verb that can be evidenced — which is the point.
The RCVS outcomes-based model asks what the learner can now *do*; the French
**Qualiopi** framework asks for *measurable objectives*; "played a quiz" answers
neither. Read the whole set on the dashboard, under **The learning outcomes**.

They are translated in full into French and Spanish, like the rest of the
interface.

### The reflection draft

Generic reflection text is worthless and every assessor can tell. So the draft
is written in the first person from that person's own evening, in five moves:

1. **What the session was** — length, who was there, what it covered, the score.
2. **What went well** — the hardest card they got right, *named*, and any
   discipline they cleared outright.
3. **Where the gaps were** — each discipline with its ratio, then the specific
   topics, pulled out of the questions themselves.
4. **What this tells me** — the part an assessor is actually reading for. Not
   the list of misses but the *shape* of it, on two axes, because they call for
   different work:

   | | |
   |---|---|
   | Misses in one or two disciplines | a specific hole — read it up |
   | Misses across four or more | breadth finding its edges, not a hole |
   | Mostly 🟠🔴 | judgement, not recall — reading alone will not close it |
   | Mostly 🟢🟡 | recall — closeable by reading, and no excuse twice |

   It also notices when most of the misses came from buzzing in on somebody
   else's turn, which is a different admission from being caught out on your own.

5. **What I will do about it** — actual commitments, not a prompt: the
   disciplines and topics to read, **a real date four weeks out**, a clinical
   meeting if the gaps were at the hard end, the single miss they most want to be
   sure of *with the card's own answer beside it*, and a promise to call for that
   discipline deliberately next session.

A clean sheet gets its own version: nothing to revise, so the plan is reach —
call for the very hard cards in whatever discipline you saw least of.

The reflection is **the only editable part of a record**. It saves as it is
typed and notes when it was last touched; the record id, the timestamps and
every figure above it are fixed at issue. It is generated once, in the language
of the session, and a later language switch never rewrites it.

> **It is a draft, and it should read like one.** Every number and topic in it is
> that person's own, which is what makes it worth editing rather than worth
> deleting — but a reflection nobody put their own thinking into is still a
> weak reflection, and an assessor who reads fifteen of them will notice the
> shared skeleton. The point of the draft is to make the last ten minutes of the
> evening productive, not to remove them.

### The dashboard

**Setup screen → 📋 CPD records.** Who attended which session, hours per person
for the year, and the export:

- **Export the lot (CSV)** — one row per participant per session, ready to
  filter by name and hand over.
- **All records (JSON)** — the underlying evidence pack, reflections included.
- **Records** next to a person opens their **personal CPD pack**: every record
  they hold, printable as one PDF for an appraisal.

> **People are matched by the name typed at setup**, tidied for case, spacing
> and accents. So "Anne-Marie" and "anne-marie " are the same vet across
> sessions, and "A. Patel" and "Anita Patel" are two different ones. Worth
> knowing before the hours column is used in an appraisal.

Records live in `data/cpd-sessions.json` — written by the local server the same
way corrections are, and kept in the browser too, so playing from `index.html`
with no server still works and still remembers.

### What this is not

The footer on every record says it, and saying it is the point:

> This is a record of participation in a structured learning activity: it is not
> an RCVS-accredited qualification, it is not awarded by any veterinary
> regulator or awarding body, and it does not by itself constitute compliance
> with any CPD requirement. Responsibility for logging CPD — in the RCVS 1CPD
> platform, or the equivalent in your jurisdiction — and for the accuracy of the
> reflection it contains remains with the participant.

Overclaiming is the fastest way to lose a professional audience. Stating the
limits plainly is what makes the rest of the page trustworthy.

---

## The question bank

**Your real bank is already in the game — 1429 questions, nothing to load.**
It was extracted from the *VETERINARY TRIVIA - version véto* Notion page.

| Category | Easy | Medium | Hard | Very hard | Total |
|---|---|---|---|---|---|
| Cardiology | 52 | 66 | 52 | 30 | 200 |
| Neurology | 50 | 70 | 49 | 36 | 205 |
| Infectious | 51 | 75 | 50 | 30 | 206 |
| Gastro-intestinal | 51 | 72 | 50 | 31 | 204 |
| Nephrology | 51 | 73 | 50 | 30 | 204 |
| Endocrine | 51 | 71 | 53 | 34 | 209 |
| Emergency | 53 | 70 | 51 | 27 | 201 |

Difficulty comes from your Notion colour coding, using the legend at the top of each
section: `green = Easy`, `yellow = Moderate`, `orange = Hard`, `red = Very hard` —
which maps 1:1 onto the difficulty die.

Only the **"Reviewed with Dr …"** (blue) sections were used. The older plain-yellow
copies of each section have no colour coding and were ignored.

**Nine questions have images** (7 ECG/ultrasound in cardiology, 2 neurological postures).
Notion serves those from signed S3 links that expire after five minutes, so they were
downloaded into `data/images/` and are referenced locally. They render inside the
question card.

### Fixing a wrong question, mid-game

Every revealed answer carries a **✎ Fix this card** button — on the question card after
*Show answer*, and again on the turn verdict. It opens the question, the answer, the
explanation and the two tags for editing. Save, and the card is corrected instantly: the
table reads the right answer, and the fix is remembered.

Corrections are **not** written into `js/questions.js`. That file is regenerated from
Notion, so a hand-edit there dies at the next export. They go into `data/corrections.json`
instead — a small overlay applied on top of the bank, keyed by question id:

```json
{
 "cardio-0028": {
  "was": "What is afterload?",
  "answer": "Afterload is the resistance the ventricle must overcome to eject blood.",
  "difficulty": "yellow",
  "ts": 1786645698192
 }
}
```

Only the fields you actually changed are recorded, alongside `was` — the question text the
fix was made against. So the file reads as a plain list of *what you corrected and why it
needed correcting*, which is exactly what you need in front of you when you go back and
fix the same question in Notion.

- **`Accepted out loud`** is the one field that only matters with the microphone rule on.
  Most cards do not need it — the scorer reads the answer. It is there for the card the
  scorer keeps getting wrong: put the short form a player actually says, several
  alternatives separated by `/`, and that becomes what gets scored instead of the prose.
  Also importable as an `accept` column — see `data/template.csv`.
- **`🗑 Retire this card`** takes a duplicate or an unanswerable question out of the deal
  for good, without deleting anything.
- **`↺ Revert to original`** puts a card back exactly as Notion had it.
- The setup screen's Question Bank panel counts your corrections, and offers **Download**
  (a copy of `corrections.json`) and **Clear all**.

Every save goes to two places: this browser, instantly, and `data/corrections.json` via
the local server. Playing from `index.html` with no server means only the first happens —
the game says so when it saves, and **Download** gets the file out.

Re-tagging a card's discipline or difficulty moves it to that pile for future draws. The
turn in progress keeps the category it was rolled for, and cards already won keep the
colour they were won at — so re-tagging a question as harder never quietly repoints
somebody's score.

### Refreshing after you edit Notion

The extractor is `tools/notion-to-questions.py`. Ask Claude to re-fetch the Notion page
and re-run it, or run it yourself against a saved copy of the page:

```bash
python3 tools/notion-to-questions.py path/to/notion-page-dump.txt
```

It rewrites `js/questions.js` (what the game loads) and `data/questions.json`, and prints
the coverage table. Any new image links land in `data/image-urls.txt` for download —
do that promptly, the links expire fast.

**Your ✎ corrections are folded back in automatically**, and the script says how many.
Question ids are positional, so inserting a question in Notion shifts every id below it —
which is why each correction remembers the question text it was made against, and is
matched on that text before its id. A correction that matches neither is reported and
skipped, never guessed at; that normally means you have since fixed the same question in
Notion, and the line can be deleted from `data/corrections.json`.

### Loading a different file instead

**Setup screen → Question Bank** (click the strip to unfold it) **→ "Load a different file…"**
takes a `.csv` or `.json` and
overrides the built-in bank (remembered in the browser). **"Reset to Notion bank"** clears it.

The importer is deliberately forgiving. It accepts commas, semicolons or tabs; English or
French column names and values; and any of these spellings:

| Field | Accepted values |
|---|---|
| `category` | cardiology/cardio · neurology/neuro · infectious/infect/ID · GIT/GI/gastro/digestif · nephrology/nephro/renal · endocrinology/endo · emergency/urgences/ECC |
| `difficulty` | easy/facile/green/1 · medium/moyen/yellow/2 · hard/difficile/orange/3 · very hard/expert/red/4 |

Minimum columns: `category`, `difficulty`, `question`, `answer`.
Optional: `explanation`, and `choice_a…choice_e` + `correct` (letter, number or the answer
text) to make a question multiple-choice. Rows missing the essentials are skipped and
counted for you. See `data/template.csv`.

Unfolding the Question Bank panel shows a **coverage grid** — category × difficulty counts —
so you can spot any hole in the bank before you start.

---

## Translating the cards

The interface is translated in `js/i18n.js`. The **cards** are a separate problem, and
work differently: **English is the single source of truth**, and the French and Spanish
packs are derived from it. Nothing is ever translated back the other way.

```bash
python3 tools/notion-to-questions.py notion-dump.txt   # refresh English from Notion
python3 tools/translate-questions.py                   # translate only what changed
python3 tools/build-translations.py                    # assemble the packs
```

Every translation carries `src` — a fingerprint of the English it was made from. When you
edit a card, its fingerprint changes and the translation no longer matches, so:

- `build-translations.py` **withholds** it and exits non-zero, and
- `Cards.view()` in the browser re-checks at runtime and falls back to English anyway.

The result is that an edited card is dealt in English until it is re-translated, rather
than confidently showing a translation of a question that no longer says that. Forgetting
to rebuild degrades to English; it cannot ship stale French.

`reviewed: true` on an entry means a human wrote or checked it, and the machine will never
overwrite it. If the English later changes under a reviewed card, it is reported as needing
a person rather than being quietly downgraded to machine output.

Sources live in `data/translations/<category>.<lang>.json`; machine output is written to
`<category>-auto.<lang>.json` so the two never mix. Terminology is fixed in
`data/translations/GLOSSARY.md` — **read it before translating anything**, because
consistency across 1429 cards matters more than any single card's wording. Note in
particular that a true/false card must contain `vrai ou faux` / `verdadero o falso`
verbatim: `js/judge.js` matches that phrase literally to give the card its True/False
buttons.

### The demo bank

The 56 sample questions in `js/questions.sample.js` are translated too, so a visitor who
switches the demo into French or Spanish gets French or Spanish cards rather than English
ones. Their packs are separate files — `js/questions.sample.fr.js` and `.es.js` — because
they are a separate entitlement: the sample bank is public, so its translations are public,
fetched as plain files even on the hosted site where the real packs sit behind a session.
`Cards` merges the two, and the ids cannot collide (`sample-0001` vs `cardio-0001`).

The tables live in the build script, since 56 cards do not need a pipeline:

```bash
python3 tools/build-sample-translations.py             # rebuild both sample packs
```

It stamps the same `src` fingerprints as the main packs, so editing an English sample card
without rebuilding deals that one card in English — the same safe direction as above.

---

## Files

```
Play The Vet Rounds.command   double-click launcher
index.html                 markup for the three screens
css/styles.css             all styling
js/config.js               categories, colours, dice faces, challenges, defaults  ← tune the game here
js/questions.js            YOUR 1429 questions, generated from Notion — do not hand-edit
js/questions.sample.js     56 placeholder questions — the demo bank, and the fallback
js/questions.sample.*.js   the demo bank in French and Spanish
js/corrections.js          your ✎ fixes: storing, merging, saving
js/bank.js                 import, normalisation, no-repeat dealing
js/game.js                 the rules engine (no DOM), and what each player faced
js/judge.js                scores an answer against a card, and works out which cards
                           are answered by tapping a button (no DOM, no mic)
js/speech.js               the microphone, wrapped
js/outcomes.js             the 28 learning outcome statements
js/cpd.js                  session records, reflection drafts, the store, exports
js/fx.js                   WebAudio sounds + confetti
js/ui.js                   rendering and event wiring
js/cpd-ui.js               the attendance, record and dashboard screens
tools/notion-to-questions.py   Notion page -> question bank
tools/serve.py             the local server: http.server + saving corrections and records
tools/simulate.js          measures how long a challenge takes  ← run after editing a goal
tools/judge-test.js        measures the answer scoring and the tappable cards  ← run after editing judge.js
data/questions.json        the same bank as JSON
data/corrections.json      YOUR fixes, applied on top of the bank  ← hand-editable
data/cpd-sessions.json     YOUR CPD records, one entry per session
data/images/               the 9 question images
data/template.csv          import format example
```

`js/config.js` is the knob box: category colours and icons, what each difficulty is worth
in points, the exact faces on each die, the challenge list, and the default number of
monkeys and escapes.

Keyboard: **Space** or **Enter** triggers the main button (roll, draw, reveal, next);
**1 – 5** answers a card that came with option buttons on it.

---

## How a spoken answer is scored

`js/judge.js`, and it is worth knowing what it does before you change a bar, because the
answers in this bank are prose. *"Cats are at increased risk of thrombus formation when
the left atrial diameter exceeds approximately 15–16 mm"* is a card whose correct spoken
answer is **"fifteen millimetres"**. Comparing strings would be hopeless, so it doesn't:

1. **The answer is pulled apart into terms**, and each is weighed by how rare it is across
   all 1429 cards. `pimobendan` is most of a card; `dog` is nearly none of it.
2. **Terms the question already contains are worth almost nothing.** Repeating the
   question back is not knowing the answer, so what gets scored is what you *added* —
   which is why "mitral" fully answers *"which heart valve…"*.
3. **A question asking for a figure is answered by the figure.** The prose around it stops
   counting, and a question that lists the options (*~5mm? ~10mm? ~15mm?*) still counts,
   because picking the right one is the whole task.
4. **Each sentence is scored on its own too**, and the best one wins — the first sentence
   of a card is the answer and the rest is usually explanation.
5. **Lists are alternatives.** *"Persian - maine coon - ragdoll - sphynx"* answers to any
   one of them.
6. Numbers said as words, ranges, units, initials and recogniser typos are all folded
   together first, in whichever of the three languages the card is written in.

Then padding is penalised, so shouting six diseases and hoping does not score.

```bash
node tools/judge-test.js
```

Measured over the whole bank, plus 69 hand-written cases in English, French and Spanish:

| | Easy 90% | Medium 80% | Hard 70% | Very hard 60% |
|---|---|---|---|---|
| Reading the card's answer out loud passes | 100% | 100% | 100% | 100% |
| Saying only the part that matters passes | 97% | 100% | 100% | 100% |
| The **nearest wrong answer** in the same discipline is rejected | 96% | 94% | 91% | 87% |

That last row is the honest one: it does not test a random wrong answer, it tests the
single most similar other card in the discipline. Re-run it after touching `judge.js`,
and watch that column — anything that makes the scorer more generous shows up there first.

The same run checks the **closed cards** — the ones with buttons, which get a single try.
It reports how many true/false cards were recognised as such (222 of the 224 asked that
way; the other two never say which they are, so they stay open), how many option lists
were read out of their own question text (191 of the 204 written that way), that saying
the card's verdict passes and the other one does not, that naming an option lands on that
option, and that the 25 spoken forms of *true* and *false* across the three languages are
read the way they were meant. Everything else in the bank — 1016 cards — is left open on
two tries.

**What it cannot do:** synonyms. "Complete AV block" and "third-degree AV block" are the
same diagnosis and share no words, so the scorer marks it wrong. That is what *Overrule*
and the `Accepted out loud` field are for.

---

## Ideas not built yet

Steal-on-a-miss is in, and so is the point system. These are the remaining levers, all
small changes in `js/config.js` plus a little engine work:

1. **Wildcard rule.** A card outside your challenge counts as a joker: any 3 trade for
   1 card of your choice. Keeps off-target answers meaningful.
2. **Chain steals.** If the first stealer misses too, it passes to the next person rather
   than dying. Livelier, but slower with a big table.
3. **A floor on the easy stuff.** If it turns out people hide in 🟢, cap how many green
   cards count per discipline. Only worth doing if a real table actually does it — the
   maths says greens are not the efficient play, but tables are not simulations.

Worth playtesting one at a time.
