# Architectural & Product Decisions

## 2026-12-07 — Initial project parameters & licence flag
- **Target audience:** Adult learners (Vietnamese primary UI, English toggle). Keep `flags` (`sensitive`, `slang`, `offensive`) on words so filtering remains optional, rather than stripping adult vocabulary by default.
- **Repository visibility:** Public repository.
- **Licence flag (OPEN — requires maintainer decision before publishing derived data):** `data/raw/Frequency_List.xlsx` is licensed **CC BY-NC-ND 4.0** (NoDerivatives). Per Hard Rule 1, `data/raw/Frequency_List.xlsx` is gitignored and never committed. However, clustering, Vietnamese glosses, and constrained example sentences derived from the list may constitute derivative works under CC BY-NC-ND 4.0. **Do not publish `data/processed/` or `content/` to the public repo until the maintainer resolves whether to:**
  1. Keep only pipeline scripts in the public repo and generate/host content privately or locally, or
  2. Switch the input word list to a frequency list with a permissive licence (e.g. CC BY-SA / MIT / public domain).
- **Webapp & custom lesson resources:** Build a simple, practical Next.js webapp (PWA, no login, IndexedDB storage). Support adding supplementary resources (YouTube links, reading links, etc.) both via `content/units/*/resources.yaml` (teacher/PR-curated) and directly in the browser (learner-added links saved to IndexedDB per unit, respecting the no-login / no-server-storage rule).

## 2026-12-07 — Authored lessons replace template-generated dialogues
- **Problem found:** `05_build_units.py` built dialogues and reading passages by slotting unit words into fixed frames ("Did you get a chance to {verb}?", "the whole {noun} felt {adj}"). With real word lists this produced nonsense ("Did you get a chance to *be*", "try to *shall*"). Lexicon glosses use the first dictionary sense ("can = đóng hộp", "stay = néo cột buồm"). Model-sentence translations were placeholders ("Từ trọng tâm: …"). Most units had no resources.
- **Decision:** a unit's teaching content now comes from an **authored lesson** in `content/lessons/<unit-id>.yaml` (per-word gloss/example/translation/chunks/usage note, 1–4 dialogues, 3 speaking missions, 3 resources with a task). `05_build_units.py` merges it; `09_export.py` overlays the corrected glosses and examples on the lexicon in the web bundle and the word map.
- **Units without a lesson are shown as drafts:** words, natural examples, games and YouGlish links only — **no generated dialogues**. Showing nothing is better than teaching ungrammatical English. Old `try to X` / `X together` chunks are dropped.
- **Quality gate** (`pipeline/lib/lesson_quality.py`, `make check-lessons`, `tests/test_lessons.py`): every unit word has gloss + example (containing the word) + translation; every word appears in a dialogue line; 6–16 lines per dialogue, all translated; ≥ 3 missions and ≥ 3 resources with tasks; `reviewed: false`.
- **Vocabulary budget for lessons:** dialogue and example tokens must be unit words, declared names, numbers, words ranked ≤ 2,000 (L1) / 3,500 (L2) / 5,062 (L3), or listed in `extra_vocab` with a Vietnamese gloss (shown to learners). This is deliberately looser than Hard Rule 6, which still applies unchanged to the lexicon's constrained `example` field: rank ≤ N makes natural dialogue impossible for the top-100 words.
- **Offensive words** (`flags: offensive`) may set `dialogue_exempt: true` with a `note_vi` warning: taught for recognition, never a speaking target or a game target.
- **"Used" now means self-made:** only recordings from speaking missions and the 60-second talk add a spoken day. Reading a scripted dialogue line or shadowing marks a word `recalled` without a spoken day. This matches Product goal 1; previously every recording counted.
- **Resources:** authored lessons only use URLs that cannot be fabricated: YouGlish phrase pages, YouTube *search* pages, VOA Learning English, Simple English Wikipedia articles for common nouns. No invented video IDs. One legacy sample link (`youtube.com/watch?v=9L-5f8h7X1A`) returned 404 and was removed. Wikipedia could not be reached from the build machine on 2026-12-07, so those links have no `checked_at` yet.
- **XP and day streak** live in IndexedDB (`meta` store) and are included in `progress.json` export/import. Nothing leaves the browser.

### Open — needs maintainer decision
- **Clustering quality:** L1 units U001–U007 are grab-bags labelled "Everyday Actions" (e.g. *be, bird, computer, four*). The 10 sample lessons work around this with story scenes, but re-clustering L1 by situation would make later lessons easier to write. Re-clustering changes unit IDs, so authored lessons would need to be re-keyed; decide before generating lessons for the remaining units.
- **Licence:** authored glosses, examples and dialogues are derived from the CC BY-NC-ND list's word selection like the rest of `content/`; the existing licence flag above applies to `content/lessons/` too.

## 2026-12-09 — Vercel builds from app/web; review page is a two-way quiz; CI
- **Vercel git builds were failing** (red check on GitHub for commit c24543a: `Module not found: '@/lib/db'`). The Vercel project had no Root Directory, so the git build ran at the repo root, and the root `.vercelignore` pattern `data/` also stripped `app/web/public/data`. Fixed: Root Directory = `app/web` in the Vercel project settings; `.vercelignore` patterns are anchored with a leading `/`. CLI deploys now run from the **repo root** (`npx vercel --prod --yes`), not from `app/web`.
- **Review page replaced.** The FSRS card queue and the "4 dynamic exercises" are gone. `/review` is now a random multiple-choice quiz over the learner's own learned words (state above `new`), in both directions (EN→VI picks the Vietnamese meaning, VI→EN picks the English word), with a mixed / EN→VI / VI→EN switch. The least-recently-practised half of learned words is sampled, so every word comes back over time; distractors share the target's part of speech where possible; a missed word returns once at the end of the round in the other direction. A correct answer marks the word `recognised` (never `used`; only self-made speech counts) and gives 2 XP. With fewer than 4 learned words, the 40 most frequent words are used as a starter set. Logic in `app/web/src/lib/reviewQuiz.ts`. `ts-fsrs` was removed; the optional `fsrsCard` field stays in `WordProgress` so old exports still import.
- **CI** (`.github/workflows/ci.yml`): pytest + lesson gate + web typecheck/build on every push and PR. `words.parquet` is built from the licensed raw list and never committed, so the two tests that read it skip when it is absent; a new test proves all 5,062 IDs and the rank budget on the committed `lexicon.jsonl`, so Hard Rules 6–7 are still checked in CI.

### Open — needs maintainer decision
- **The GitHub repo `trlnoe/ninety-six` is public** and contains `data/processed/` and `content/`, and the live site serves the derived bundles. The licence flag at the top of this file (CC BY-NC-ND derived data) is still unresolved. The maintainer should decide whether to keep them public, make the repo private, or move to a permissively licensed word list.

## 2026-12-09 — Main character renamed Mai → Boy
- At the maintainer's request the main character is now **Boy**, still female (she/her, "cô ấy", "chị Boy"). All 53 L1 lessons, the README, the authoring guide and the LLM authoring prompt were updated. Eight Vietnamese lines where "Mai" means "tomorrow" ("Mai gặp nhé") were left unchanged.
- "Boy" is also the L1 word boy|n. The quality gate now ignores capitalised names listed in `CHARACTER_NAMES` (`pipeline/lib/lesson_quality.py`), so the name never counts as using the word. Role names such as Mom, Dad or Waiter are not listed, because in dialogue they are the word itself. L1-U011 has a note telling learners the two apart.

## 2026-12-09 — Non-profit statement and attribution on the site
- The site footer and README now state that Ninety-Six is fully non-profit (free, no ads, no accounts, no data collection), and the footer credits the Frequency List (© Fabien Snauwaert, CC BY-NC-ND 4.0) and CMUdict. This documents compliance with BY and NC. It does **not** settle ND (derived data); the licence flag above stays open. A permission request email to the list's author was drafted for the maintainer to send; record the reply here.

## 2026-12-09 — Published data no longer copies the list's ranks, counts or inflections
- To keep the published material clear of the CC BY-NC-ND list's own data (ND clause), the web export (`pipeline/09_export.py`) drops `rank` and `freq` from every word, and replaces the list's `inflections` with rule-based forms from `pipeline/lib/inflect.py` (regular rules + irregular tables; checked locally against the list: about 99% of verb forms, 97% of noun forms). `word_map.json` is ordered by lesson (unit order, then alphabetical) and carries the word's unit, not its rank. The word map links each word to its lesson; the review quiz picks distractors by level instead of rank.
- `data/processed/lexicon.jsonl` is no longer tracked in git (`.gitignore`). It stays the pipeline's local working file. Tests and the lesson gate that need it skip when it is absent, so **CI now checks only the web build, the published data (5,062 IDs, no rank/freq fields), text rules and schemas**; run `make test check-lessons` locally before pushing lessons.
- Old commits still contain `lexicon.jsonl`. Removing it from history needs a history rewrite and force push; not done, maintainer's call.
- Level labels (L1 = top 1,000, etc.) and the unit order still reflect the list's ordering at a coarse level; this is the remaining dependency on the list.

## 2026-12-25 — Games: Balloon Game and Sentence Battle
Agreed with the maintainer in a design interview. Terms are defined in `GLOSSARY.md`. Built so far: the section with its ticking screen (`/games/words`), and all 10 stages of the Balloon Game (`/games/balloon`) with stars, New Words, a second chance at missed words, and a trial below 10 Met Words. So are Coins, Diamonds, Critters, slow motion, hints and revival, and the Shop with the choice of Hero (`/games/shop`). The Sentence Battle is not built yet.

- **Milestone exception:** the games are engagement work (milestone 5), but the maintainer chose to build them now, before the M2 gate (teacher rating of the 10 sample units) is recorded as passed. The gate itself still stands.
- **Own section:** a "Trò chơi" menu entry opens `/games`, with both games and the screen for ticking Met Words. Separate from `/review`. Build order: ticking + Balloon Game, then Sentence Battle.
- **Ticking:** by whole lesson, or word by word inside a lesson, with search. A tick moves a new word to `seen`, never higher. Unticking only keeps the word out of the games; progress and review are not touched. Unticked words are in `progress.json`, and a word unticked on either side stays unticked after an import.
- **Changing computers:** no server sync (Hard Rule 2). Learners re-tick or import `progress.json`. Import **merges** (since 2026-12-25; it used to overwrite), keeping the higher state per word, and refuses a damaged file without changing anything. The lesson to continue is the one opened last on either side. XP is the higher total with its own streak, never a sum. Added links and finished resource tasks (in the file since version 3) are kept from both sides, so one removed or unticked on only one side comes back. Stages opened, stars and the chosen Hero are included; the better result wins; old files still import.
- **Progress rule:** a correct answer gives `recognised` (Balloon Game) or `recalled` (Sentence Battle). Games never add a spoken day (Product goal 1). `/review` sentence *writing* used to add a spoken day, which broke the same rule; fixed on 2026-12-25. Spoken days already given that way cannot be told apart from real ones and were left alone.
- **A day** runs from midnight to midnight in Vietnam (GMT+7) for every learner, whatever their device says: spoken days, the streak and the daily gift. Until 2026-12-25 days were counted in UTC, so a new one began at 07:00 in Vietnam and one morning could count as two. Days already recorded are left as they are.
- **Stages:** 10 per game, 3 lives (hearts), 1–3 stars by hearts left; finishing one opens the next, and old ones can be replayed. Stages change difficulty only, never the L1/L2/L3 word band.
- **Balloon Game** (updated after playing the prototype): 20 words per stage. Soap bubbles drift up in one **continuous stream**; a new word changes only the prompt, and bubbles in the air carry on. The next word is preferably one already on screen. Two bubbles must never both be correct (148 L1 words share a first gloss with another), so two words that share a spelling, or where one's shown meaning is any meaning of the other, never appear in the same stage.

  | Stage | Bubbles on screen | Seconds to cross | New element |
  |---|---|---|---|
  | 1 | 5 | 12 | Vietnamese meaning → English word |
  | 4 | 7 | 10 | distractors with the same part of speech |
  | 7 | 8 | 8.5 | the last 10 words are audio only, bubbles carry Vietnamese meanings |
  | 10 | 10 | 7 | as stage 7, fastest |

  The stages in between step evenly. While listening, a right answer is shown in writing instead of being read aloud again, since the next word is already being said; the second chances at the end stay in listening; with sound off the English word is shown. Words that sound the same (*see, sea*) never share a listening stage, as both would be right, and meanings over 40 letters stay out of one, as they do not fit on a bubble. The number of bubbles is what a stage aims for: after quick shots new ones rise faster until it is reached again. A wrong pop costs a life every time, except the first miss on a New Word and the replay at the end; the right bubble then glows until it is popped. Letting the right bubble escape costs a life only if its prompt was up for more than 55% of the crossing time.
- **Aiming:** the Hero (pig by default) holds a gun. Hold to aim along a dotted line to the bubble, slide to change target, release to shoot; with a mouse, hover and click.
- **Screen:** the word to find stands at the top, under the lives and savings; the help for sale and the progress bar are at the bottom, beside the Hero (the maintainer's choice, 2026-12-25; the prompt used to be at the bottom).
- **Critters:** a pig, a duck and a chicken fly past in turn. A hit drops a Coin worth 5 (bronze, 60%), 10 (silver, 30%) or 20 (gold, 10%) and is never harmful: the pig swells, spins and whizzes off like a leaking balloon; the duck bursts into hearts with ducklings behind it; the chicken lays an egg that hatches.
- **Coins and Diamonds:** kept across games, in the browser and `progress.json`; separate from XP, which rewards learning only. A correct word gives 1 Coin; every 4 in a row release a Diamond bubble, except on the last word, when the stage is over. In play, Coins buy slow motion (10) or a hint (15), and 2 Diamonds buy one more life, with the time allowed for the word starting again. Help already in effect is not sold again, and a hint's 4 seconds run only while the right bubble is up, so no Coin is wasted. In a trial, what is earned can be spent there and is then gone. A word answered with a hint still counts in full: the hint was paid for. Importing keeps the higher Coins and the higher Diamonds, never a sum, so an older file can bring back Coins already spent. A heart bubble sometimes appears when lives are missing.
- **Shop:** in-game currency only, never real money, and what it sells is decoration only. Party hat 20 Coins, conical hat 50, sunglasses 80, crown 5 Diamonds; star gun 50, carrot gun 100, rainbow gun 200; 50 Coins buy 1 Diamond. The gift box (80) always holds an item not yet owned. One free daily gift of 10, 15, 20 or 30 Coins, equally likely. What is bought is worn at once; one hat, one pair of glasses and one gun at a time, and taking a gun off brings back the bubble gun everyone has. The Hero can be changed in the Shop and before each stage. Importing keeps items from both sides, the later gift day, and this computer's Hero and outfit if one was ever chosen here. For half a second after a tap the Shop ignores another, so a double tap never buys twice.

- **Sentence Battle:** 6 sentences per stage; each correct one takes 1 of the Monster's 6 health, each mistake costs a heart. Heroes: chicken, duck or pig, equal in strength. Monsters: worm in stages 1–5, zombie in 6–10, cartoon style without gore.

  | Stage | Sentence | New element |
  |---|---|---|
  | 1–3 | up to 5 words | correct tiles only |
  | 4–6 | 6–7 words | 2 distractor tiles |
  | 7–9 | 8+ words | 3–4 distractor tiles; the Monster advances and costs a heart on arrival |
  | 10 | mixed | type the whole sentence; the Monster advances |

- **Sentences:** only the 1,056 L1 Model Sentences, because each belongs to one word (corrected 2026-12-28: dialogue lines have translations too, but are not used). L2/L3 open as lessons are authored.
- **Marking sentences:** tiles accept any order on the sentence's accepted-answers list (default: the model sentence). Typing ignores case and punctuation and treats contractions as equal. A miss shows the model sentence and a "Câu của tui cũng đúng" button that spares the heart. No AI marking.
- **New Words:** about 20% of a stage (4 of 20 words; 1 of 6 sentences), with an off switch. Taken from the unfinished lesson, then the next one, authored lessons only (lessons still to be written are passed over; with every opened lesson finished: the one after the lesson opened last); no offensive, sensitive or slang words. They fall within the first 10 prompts of a Balloon Game stage. An intro card comes first and, once the stage is started, moves the word to `seen` (only opening the page would otherwise use up New Words); the first miss costs no heart. The switch is in `progress.json`, but an import never changes a choice already made on this computer.
- **XP:** Balloon Game 2 per Met Word, 5 per New Word; Sentence Battle 3 and 8. The New Word bonus is paid once per word.
- **Misses:** asked once more at the end of the stage without costing a heart, listed with audio, and favoured in the next stage. The list of words to favour stays on the device; it is not in `progress.json`.
- **Word safety:** offensive words never appear in a game. Sensitive and slang words appear only once met. The export must therefore carry `flags` in `word_map.json`.
- **Flag list** (2026-12-25): the maintainer approved 136 more entries in `pipeline/lib/flags.txt`. Mild insults (*dumb, jerk, loser*…) are `slang`; words for people (*gay, lesbian, homosexual, queer*) are not flagged. The export reads the list directly, so changing it needs only `make export`.
- **Too few words:** a game needs 10 Met Words. Below that, offer ticking a lesson or a trial with lesson 1's words that saves nothing.
- **Art and sound:** own SVG drawings and Web Audio effects with a mute button; correct answers are read aloud. No game library.
- **Prototype:** a throwaway build, variant D; its local branch was deleted on 2026-12-25, once the real game was in `main`. Rising balloons per question, a sideways gallery and inflating balloons (A–C) were tried and dropped, because restarting the balloons for each word felt jerky. The real game was written from scratch.
- **Tests:** Vitest for the web logic (word choice, marking, hearts and XP, progress merge), run in CI.

## 2026-12-28 — Sentence Battle: the rules left open
Agreed with the maintainer in a design interview. Spec and tickets: `.scratch/sentence-battle/`. Terms (**Model Sentence**, **Tile**, **Accepted Answer**) are in `GLOSSARY.md`.

- **Sentences:** Model Sentences only, not dialogue lines. A sentence is used when its word is a Met Word or the Stage's New Word; other words in it may be unmet. A sentence with an offensive word anywhere never appears; one with a sensitive or slang word only once that word is met.
- **Too few of the right length** (298 sentences have up to 5 words, 549 have 6–7, 209 have 8 or more): borrow the nearest length band, shorter first; then repeat, never twice in a row, earning only once.
- **Accepted Answers:** lesson YAML gets an optional per-word `accepted:` list, empty for now and checked by the lesson gate like the Model Sentence.
- **Tiles:** a contraction is one Tile; punctuation is not a Tile (the end mark is added, commas are ignored); Tiles keep the capitals of names and "I", and the first word is shown in lower case; identical Tiles are interchangeable.
- **Distractors:** other forms of the sentence's words first (go/went, is/are, a/an), then Met Words of the same part of speech; never one that completes an Accepted Answer.
- **The Monster's walk** (Stages 7–10): 4 seconds + 1.5 seconds per word, 1.5 times that in Stage 10, restarting each sentence. Arrival costs a heart, the Monster steps back, and the sentence returns at the end. Numbers to be tuned after play.
- **"Câu của tui cũng đúng":** gives the heart back and counts as an attack, but earns no XP or Coins, does not move the word, and the sentence is not replayed.
- **Money and help:** 1 Coin per sentence right first time, a Diamond for 4 in a row; hint 15 Coins (next right Tile, or the next word's first letter when typing); freeze 10 Coins, Stages 7–10, stops the Monster for 6 seconds; one more life 2 Diamonds. No Critters.
- **Sound:** a right sentence is read aloud in English; the Vietnamese prompt is not read; no listening Stages.
- **As in the Balloon Game:** stars, opening and replaying Stages, keeping what was earned after a loss, merging stars on import, the trial below 10 Met Words, missed sentences favoured on this device only.
- **Found while planning:** `word_map.json` publishes the lexicon's inflections, which come from the licensed list, against the 2026-12-09 decision. Ticket 01 switches it to `pipeline/lib/inflect.py`'s forms and adds a test.
- **Settled while building Stage 1** (ticket 03), small enough not to ask:
  - A right answer to a missed sentence in the replay moves nothing: the learner has just been shown it. A repeat that is right counts for the combo but earns nothing again.
  - A wrong check keeps the learner's Tiles on screen next to the Model Sentence until they go on. "Câu của tui cũng đúng" still works after the last heart is lost; the Stage ends only when they go on.
  - A Stage also needs 2 sentences, not only 10 Met Words: Met Words of lessons still to be written have no Model Sentence to ask.
  - On a computer, Backspace takes back the last Tile and Enter checks or goes on, besides Tab and Enter on the Tiles themselves.
  - Until ticket 04, only Stages 1–3 (up to 5 words, no distractors) exist.
- **Settled while building Stages 2–9** (ticket 04):
  - **No other tense as a distractor.** Vietnamese seldom marks tense, so "Đường bị đóng vì tuyết" is both "the road is closed" and "the road was closed". A distractor of the other tense of a verb in the sentence (is/was, go/went, can/could, will/would) would make a second right answer the Accepted Answers do not list, so it is never given. Forms wrong in either tense stay (were for was, been, going, goes for go).
  - **No guessed spellings.** `pipeline/lib/inflect.py` over-generates on purpose, which is safe for the vocabulary checks but not on screen: it gives every adjective and adverb -er and -est ("tooer", "femaler"), and both spellings where stress decides doubling ("visited" and "visitted"). Distractors take an adjective's or adverb's -er/-est only if it is a word in the list of its own (better, further), and neither spelling of a doubled pair.
  - Singular and plural swaps (dog/dogs) stay as distractors; when one is also right, "Câu của tui cũng đúng" covers it.
  - When the Monster arrives, the Model Sentence is shown as after a wrong check, but without "Câu của tui cũng đúng": nothing was checked.
- **Settled while building Stage 10** (ticket 05):
  - "Mixed" lengths means one sentence of each length band in turn (up to 5 words, 6–7, 8 or more), so a Stage of 6 asks two of each when it can, in random order.
  - The answer box is a two-line text box with phone help switched off (no auto-capitals, autocorrect, spellcheck or suggestions); Enter checks, Shift+Enter is ignored. A pause keeps what was typed; a new sentence clears it.
  - While typing, the game shrinks to the part of the screen the phone keyboard leaves (`visualViewport`), so the Vietnamese sentence and the Monster stay in sight.
  - Spelling must be right: as agreed, no typo tolerance. "Câu của tui cũng đúng" is offered after a wrong typed sentence as after wrong Tiles.
- **Settled while building New Words, misses and the trial** (ticket 06):
  - **The New Word** is taken as the Balloon Game takes them (a plain word of an authored lesson, not yet met, from the lesson the learner is on, then the ones after it), but it must have a Model Sentence with a translation. Of the first lesson that has such words, one whose sentence fits the Stage's length is preferred. It comes among the first 3 sentences, so its card is fresh in mind.
  - **Its card shows the word, IPA and meaning, but not its sentence**, unlike the Balloon Game's card: the sentence is what the learner is about to build. While its sentence is asked, a "Từ mới: <word>" label reminds the learner which word is new.
  - **Missed sentences are favoured within their length band**, never in place of a sentence of the Stage's length. They are kept apart from the Balloon Game's missed words: missing a meaning says nothing about building a sentence, and the other way round. A sentence leaves the list once built right first time; "Câu của tui cũng đúng" does not take it off, since it moves nothing.
  - **The trial** is offered both below 10 Met Words and when the Met Words have too few sentences. It is Stage 1 with lesson 1's plain words; it saves nothing, not even the Hero chosen, and shows no XP or stars.
- **Settled while building Coins, help and one more life** (ticket 07):
  - A sentence pays its Coin with its XP: once, right first time, never for a repeat or a replay. A Diamond comes straight away for every 4 right in a row (no Diamond to catch, unlike the Balloon Game); repeats count towards the row.
  - **A sentence built with hints still pays**, as a word found with a hint does in the Balloon Game: each hint costs 15 Coins and the sentence gives 1.
  - **A hint follows the Model Sentence:** it keeps the Tiles placed so far that begin it, takes back any after them, and places the next one. A learner building another Accepted Answer loses those Tiles to a hint. In Stage 10 it shows the first letter of the word after the part of the typed text that begins the Model Sentence; the same letter is not sold twice.
  - **The freeze keeps running into the next sentence** if a sentence is answered while it lasts; it holds while paused and while a Model Sentence is shown. A frozen Monster turns blue and stands still, and does not tremble or tick.
  - One more life goes on with the next sentence, the missed one waiting at the end as usual.
  - There is no help in a trial, which has no money.
- **Capitals on the Tiles** (found while playing, 2026-12-28): keeping the capitals of the Model Sentence gave the order away when it holds two sentences ("Oh! You scared me!": "You" must follow "oh"). Now every word that begins a sentence, anywhere in the answer or after an opening quote, is shown in lower case. It keeps its capital only if it is "I", a declared name, a word written with other capitals (TV, OK, T-shirt), or a word always written with one (every word of that spelling in the list has a capital, as Monday and English do; May does not, because of "may"). "Mr." and like titles end no sentence. This changes the spec's "Tiles keep the capitals they have inside the Model Sentence". After a right answer, the Model Sentence is now shown as written, with its capitals and punctuation, not rebuilt from the Tiles.

## 2026-12-28 — Sentence Battle: the Monster walks in every Stage
The maintainer asked for more suspense: a countdown on every sentence, shown by the Monster coming to eat the Hero. This replaces "the Monster walks in Stages 7–10".

- The Monster walks in every Stage, from the start of each sentence: 4 seconds + 1.5 seconds per word, times 1.5 in Stages 1–3 (to learn the game) and in Stage 10 (typing). Numbers to be tuned after play.
- Reaching the Hero, it eats it, cartoon style: the Hero vanishes into its open mouth with "Ăm!" and pops out again unhurt. As before, that costs a heart, the Model Sentence is shown, the Monster steps back and the sentence returns at the end.
- In its last 3 seconds it trembles and a clock ticks each second.
- The freeze (ticket 07) follows the walk: it is sold in every Stage, not only 7–10.

## 2026-12-28 — Background music in both Games
The maintainer asked for background music to make the Games more fun.

- **Our own tunes, made in the browser** with Web Audio, like the sound effects: no music files to download and no one else's music to license. Three short loops: a bouncy one for the Balloon Game, an adventure for the worm (Sentence Battle Stages 1–5) and a creeping one for the zombie (Stages 6–10).
- **English always comes first:** the music drops to a fifth of its volume while a word or sentence is read aloud, and plays well under the sound effects.
- **The sound button silences the music too**; there is no separate music switch, to keep the top bar uncrowded on a phone. A learner who wants effects without music cannot have that yet; add a switch if they ask.
- **Music switch added (the same day, on request).** A music button (a note, struck through when off) sits beside the sound button in both Games; at 360 px wide the top bar still fits. It turns off only the music; the sound button still silences everything. The choice is one setting for both Games, kept in `gameSettings.music` (missing means on, so older progress files still import) and saved even in a trial, since it is a preference, not progress. Unlike the sound button, which resets with each visit, it is remembered: someone who dislikes the music should not have to turn it off every time.
- It plays only during play: it holds on pause or when the tab is left, and stops at the end of a Stage. In the Sentence Battle it speeds up in the Monster's last 3 seconds, with the ticking clock.
- iPhones let sound start only from a tap: if the music cannot start, the learner's next tap starts it.

