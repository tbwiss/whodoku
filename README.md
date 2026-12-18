# Whodoku: Sudoku with a body count

A murder-mystery logic puzzle for the phone, in English and German, built on the Floordoku shell.

Place every person in the house, the victim too: exactly one person in each row and each column.
Every statement is true. Nobody stands on the grey squares (tables, stoves, pianos, desks, bookcases, bathtubs);
armchairs, sofas, beds and rugs are fine. "Next to" means directly left, right, above or below, in the same room.
The killer is the only other person in the victim's room. Accuse them to close the case, ideally before
everyone is placed.

## Files
- `index.html`: the game (markup, CSS, JS)
- `engine.js`: the rules, the uniqueness solver and the step-by-step solver used by hints. Shared with the tools.
- `packs/classic.js`: the 7 cases
- `tools/gen.js`, `tools/aha.js`, `tools/make-pack.js`, `tools/check-pack.js`, `tools/spec-classic.json`: case generator, play-quality measure and checker
- `fonts/`: Inter and Source Serif 4

## Making cases
```
node tools/make-pack.js tools/spec-classic.json packs/classic.js   # slow: ~10 min for the two hard cases
node tools/check-pack.js packs/classic.js
```
Every case has exactly one solution (checked by `engine.js`, the same code the game uses) and can be solved
without guessing. Cases are also built around an aha (`tools/aha.js` measures this with the hint solver):
at most two people (three in 7×7 cases) can be placed straight from their own statement, at least one step
needs two or more statements together, and the killer only becomes clear late in the solve.
Hard cases take a few minutes each to generate; the tool uses one worker per CPU.
