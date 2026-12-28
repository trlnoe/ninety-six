# Progress Log

## 2026-12-28 — Sentence Battle (Đấu câu), the second Game
Milestone 5 work, done early at the maintainer's choice. Spec and tickets 01–08 in `.scratch/sentence-battle/` (not in git); rules in `docs/decisions.md`, "2026-12-28 — Sentence Battle".

### Done
- Published data: `example_vi`, `accepted` and lesson names in the web data; `word_map.json` inflections now come from `pipeline/lib/inflect.py`, not the licensed list.
- Marking (`app/web/src/lib/battle/marking.ts`) and a pure Battle engine (`app/web/src/lib/battle/engine.ts`).
- 10 Stages: Tiles in Stages 1–9 (longer sentences, then distractor Tiles that never make a second right answer), typing in Stage 10; a worm, then a zombie, that walks to eat the Hero on every sentence.
- New Words, missed sentences favoured next time (on this device only), a trial for learners with fewer than 10 Met Words.
- Coins, Diamonds, hint, freeze and one more life, shared with the Balloon Game.
- The progress file (version 4) carries the Sentence Battle's stars; import keeps the better result per Stage; older files still import.

### Open / Next
- Play on a real phone: Tile tapping at 375 px, typing on a phone keyboard, the Monster's walk, reduced motion.
- Tune the Monster's timing (4 s + 1.5 s a word, ×1.5 in Stages 1–3 and 10) after learners play.
- Accepted Answers for existing lessons are still empty: teachers add them in the lesson files.

## 2026-12-09 — Main character renamed; non-profit footer; list data removed from the web
- Mai → Boy across all lessons (still female). Gate ignores the name "Boy" for boy|n.
- Footer: non-profit statement + attribution (Frequency List CC BY-NC-ND 4.0, CMUdict).
- Web data no longer publishes rank, frequency or the list's inflections; `lexicon.jsonl` untracked. See decisions.md.
- 124 tests pass locally; 53/53 lessons pass the gate. Deployed.

## 2026-12-09 — Fix GitHub/Vercel build, two-way review quiz, repo polish
- Fixed the failing Vercel git build (red check on GitHub): Root Directory set to `app/web`, `.vercelignore` anchored. Deploy from the repo root.
- `/review` is now "Ôn tập từ đã học": a random EN↔VI multiple-choice quiz over learned words (see decisions.md 2026-12-09). Nav label "Ôn tập". `ts-fsrs` removed.
- Repo: new README (badges, screenshots, architecture, quality gate, contributing, licence notes), `.github` CI workflow, issue templates (lesson feedback, bug), PR template.
- 120 tests pass locally; in a fresh clone without local data, 118 pass and 2 skip. 53/53 lessons pass the gate. Deployed.
- Open: the licence decision for derived data now matters, because the repo is public (decisions.md).

## 2026-12-08 — Milestone 2: all 53 L1 lessons authored
- Lessons U031–U053 written (`reviewed: false`), so every L1 unit (53 units, 1,056 words) now has an authored lesson. The story runs through Mai's year in Chicago and ends with "One Year Later" in U053. The function-word units (U045–U053) are set at Mai's museum internship. Offensive words bastard|n and shit|n/bitch|n are recognition-only. asshole|n is not flagged offensive in the lexicon, so it is used once in dialogue with a strong register note. The maintainer may want to flag it.
- Gate fix: `text_mentions` now matches the clitic `'s` ("Jake's") and the parts of hyphenated words ("non-stop" → non). Covered by a new test.
- 53/53 lessons pass the gate. 118 tests pass. Deployed.
- Next: teacher review of L1 (gate M2), then L2 units (U054+).

## 2026-12-08 — Milestone 2 (in progress): lessons U021–U030 authored
- 10 more lessons, `reviewed: false`: opinions (Tet or stay?), Chloe and Dan's wedding plans, Walter's surprise party, buying a used bike and game night, "two truths and a lie", Mom's big news, Jake late for a date, and Mom's visit to Chicago (arrival, sightseeing, last day). Offensive words shit|n and bitch|n are recognition-only (dialogue_exempt + note). Slang (screw up, suck, butt, crap) has register notes.
- 30/30 lessons pass the gate. 71 tests pass. Deployed.

## 2026-12-08 — Milestone 2 (in progress): lessons U011–U020 authored
### Done
- 10 more lessons (`content/lessons/L1-U011…U020`), machine-authored, `reviewed: false`. The story continues: Christmas at Jake's family, Grandma's questions, study group and test results, Mai's coffee-shop job, Jake asks for a raise, Dan's proposal plan, the new neighbor Walter and his party. Sensitive words have usage notes: Jew (prefer "Jewish"), boob ("boob tube", register warning), idiot (self-directed only), crap and dumb (register warnings).
- All 20 lessons pass the gate. `make units drills export test`: 51 tests pass. Deployed to https://ninety-six-speak.vercel.app.

### Open / Next
- Lessons U021+ (same process). Teacher review of U001–U020.
- Licence: `data/processed/` and `app/web/public/data/` are derived from the CC BY-NC-ND list. The maintainer must decide before the repo or site is made public (see decisions.md).

## 2026-12-07 — Milestone 2 (in progress): authored lessons, quality gate, active-learning lesson page
### Done
- **10 sample lessons** (`content/lessons/L1-U001…U010`), machine-authored, `reviewed: false`, ready for the teacher rating gate. A continuing story (Mai, a Vietnamese student in Chicago, with Jake, Chloe and Captain the dog), 219 words, 218 dialogue lines. Every word has a corrected gloss, a natural example with translation, collocations, and usage notes where needed; every word is spoken in a dialogue (2 offensive words are recognition-only).
- **Quality gate**: `pipeline/lib/lesson_quality.py`, `make check-lessons`, `tests/test_lessons.py` (31 tests pass). The tests also prove the gate rejects the old failure modes (uncovered words, placeholder translations, rare vocabulary, `reviewed: true`).
- **Pipeline**: `05` merges lessons and no longer generates template dialogues; `07` uses corrected glosses/examples; `09` overlays them on the web bundle and word map. New `06_author_lessons.py` (`make lessons ARGS="--level L1 --limit 5"`) drafts the remaining units with the configured LLM and only writes lessons that pass the gate.
- **Lesson page redesigned** into 5 steps: vocabulary cards → quick games (meaning / fill-the-gap from dialogue lines / listen-and-pick, combos, missed words re-asked) → dialogue listening + **role-play with speech scoring** (partner lines spoken by TTS, learner sees Vietnamese + optional first-letter hint) → **personal speaking missions** + 60-second talk → real-world resources with concrete tasks, "done" check-off and per-word YouGlish links. XP and day streak, home-page "✨ Bài hoàn chỉnh" filter, draft banner for unauthored units.
- Decisions recorded in `docs/decisions.md` (2026-12-07 "Authored lessons…").

### Open / Next
- **Gate M2:** teacher rates the 10 sample units (target ≥ 4/5) and flips `reviewed` by hand.
- Maintainer decisions: re-cluster L1 before mass generation? Licence flag (unchanged).
- Generate the remaining 253 lessons: set an LLM key (see `pipeline/lib/llm.py`), run `make lessons`, then `make units drills export test`. Failing drafts land in `.cache/lesson_drafts/` with their problem list.
- Verify the Simple English Wikipedia links (Wikipedia was unreachable from the build machine).
- Speech scoring uses the browser's Web Speech API (Chrome/Edge); other browsers fall back to self-assessment.

## 2026-12-07 — Milestone 1 + L1/Full Clustering + Speaking Webapp MVP
### Done
- Created conda env `ninety-six` (Python 3.12) and documented setup in `docs/setup.md`.
- Implemented `pipeline/01_clean.py`: cleaned `data/raw/Frequency_List.xlsx` into `data/interim/words.parquet` (5,062 unique `LEMMA|POS` IDs, levels L1/L2/L3, curated flags).
- Implemented `pipeline/02_enrich.py` + `pipeline/lib/ipa.py` + `pipeline/lib/constraints.py`:
  - Generated General American IPA, ARPAbet phonemes, stress, and syllable counts from CMUdict (1,000/1,000 L1 words have IPA; missing pronunciations logged to `evaluation/missing_pron.csv`).
  - Enforced Hard Rule 6 (`rank <= N`) on all example sentences (1,000/1,000 L1 words have valid constrained examples).
  - Marked all generated content `reviewed: false`.
- Implemented `pipeline/04_cluster.py`, `pipeline/05_build_units.py`, `pipeline/07_generate_drills.py`, `pipeline/09_export.py`:
  - Clustered all 5,062 words into **268 units** (`data/processed/clusters.json` + `evaluation/clusters_report.md`).
  - Built 268 unit folders (`unit.yaml`, `drills.yaml`, `resources.yaml`) and exported compact JSON bundles + `phonemes.json` + `word_map.json` to `app/web/public/data/`.
- Built `app/web` (Next.js App Router + TypeScript + Tailwind + IndexedDB):
  - Home dashboard with L1/L2/L3 filters, search, and `progress.json` export/import.
  - 6-step Lesson page (`/unit/[id]`) with voice recording, Web Speech API word detection, hidden VI gloss cards, shadowing, speaking drills, **custom YouTube/reading resource adder** (persisted in IndexedDB), and `.zip` submission download.
  - Interactive General American IPA & Minimal Pairs page (`/pronunciation`).
  - 5,062-cell Word Map (`/word-map`) and `ts-fsrs` Spaced Repetition Review (`/review`).
- Verified with `pytest` (5/5 passed).

### Open / Next
- Maintainer decision in `docs/decisions.md` regarding CC BY-NC-ND 4.0 licence before publishing derived data (`data/processed/`, `content/`) to the public repo.
- Run `02_enrich.py` with a Gemini/Ollama model if richer natural Vietnamese glosses & examples are desired (all responses are cached and `reviewed: false`).
- Deploy `app/web` to Vercel (Root Directory = `app/web`) and add pre-generated TTS audio to Vercel Blob.
