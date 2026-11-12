# @vet-rounds/judge

Scores an answer said out loud or typed (SPEC §5.4, §5.5). Pure: text in, verdict out.

## API

- `makeIndex(cards)`: build once per bank; term weights depend on rarity across the bank.
- `score(heard, { question, answer, accept }, { index, need, lang? })` for open cards.
  `need` is `barFor(difficulty)`. Returns `pass`, `near` and the score.
- `judgePick(heard, cardLocale, { index, lang })` for true/false and multiple choice:
  one shot, graded on the option named. `judgeTap(choice, cardLocale)` for a tapped option.
- `matchTrueFalse`, `matchChoice`, `detect`.

## Rules for changing it

- `test/bank.test.ts` measures the scorer on all 1,429 cards. Its floors are a contract:
  reading the answer passes 100%, and "rejects the nearest wrong answer" must not drop.
  A change that makes the scorer more generous shows up there first.
- `test/cases.test.ts` holds a player's real words in three languages. Add a case
  for every bug you fix.
- Card type and right answer are data (`CardLocale.type`, `choices`, `correctIndex`).
  Never re-parse options out of the question text here.
- Known limitation: synonyms. That is what the table's overrule and the card's
  `accept` field are for.
