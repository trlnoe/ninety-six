# Ninety-Six — Project Brief for Coding Agents

> **"5,000 words. 96% of spoken English."**
> An open, no-login web resource that teaches the 5,000 most frequent words of spoken American English through clustered lessons, speaking drills, IPA/pronunciation practice and links to real articles and videos.

This file is the single source of truth for any agent working on this repo. Read it fully before writing code. When something here conflicts with your defaults, this file wins. When something is unspecified, choose the simplest option that respects the **Hard rules** and note the decision in `docs/decisions.md`.

---

## 1. Product goals

1. Learners **speak** the words, not just recognise them. A word counts as "learned" only when the learner has produced it in a self-made spoken sentence on 2 different days.
2. Fully open: **no accounts, no login, no server-side storage of learner data.** Everything personal lives in the learner's browser and can be downloaded.
3. Near-zero running cost on Vercel: static pages + a tiny optional API.
4. Content is plain text (YAML/JSON/Markdown) so teachers can review and edit it through pull requests.

Primary audience: Vietnamese students (UI in Vietnamese, with English toggle). Accent target: General American.

### Success criteria (v1)
- ~200–250 lessons covering all 5,062 lemmas, each with ≥ 6 speaking drills and ≥ 3 vetted real-world resources.
- Every word has IPA, stress, Vietnamese gloss, one constrained example sentence and 1+ chunk/collocation.
- Lighthouse mobile Performance ≥ 90 on lesson pages.
- A learner can do a full lesson offline after first load (PWA).

---

## 2. Hard rules (never violate)

1. **Never commit the raw frequency list** (`data/raw/Frequency_List.xlsx`). It is licensed CC BY-NC-ND 4.0 (© Fabien Snauwaert, frequencylist.com). It must be in `.gitignore`. Pipeline scripts read it from a local path. Add a `data/raw/README.md` explaining where to download it. Before publishing any derived dataset (clusters, glosses), flag the licence question to the maintainer in `docs/decisions.md` — do not resolve it yourself.
2. **No login, no database, no analytics that identify users.** Learner progress, recordings and scores stay in the browser (IndexedDB). Nothing personal is sent to any server except the optional pronunciation fallback and AI role-play calls, which must not persist audio or text.
3. **No secrets in the client.** LLM keys live only in Vercel env vars, used from server Route Handlers.
4. **Do not store full text or video files of third-party content.** Store URL + metadata + computed metrics + timestamps only.
5. **Machine-generated content is marked `reviewed: false`** until a human flips it. Never auto-set `reviewed: true`.
6. **Example sentences are vocabulary-constrained**: an example for the word ranked N may only use words ranked ≤ N (plus the target word, names and numbers). Enforce with an automated check; reject violators.
7. Tests must keep proving that **all 5,062 lemma IDs survive** every pipeline step.

---

## 3. Input data

File: `data/raw/Frequency_List.xlsx` (exported from Apple Numbers).

- Use sheet **`The List - Frequency List`**. Row 1 is a title, row 2 is the header, data starts at row 3.
- Columns: `LEMMA|POS`, `LEMMA`, `POS`, `FREQUENCY`, `INFLECTIONS` (comma-separated string).
- 5,062 data rows. The last row is a copyright line with empty FREQUENCY — drop rows where FREQUENCY is empty.
- POS codes: `n` noun (2,688), `v` verb (1,042), `j` adjective (692), `r` adverb (214), `fw` function word (167), `u` interjection (99), `m` numeral (84), `K` proper noun used as common word (62), `abbr` (14).
- The same lemma can appear with different POS (`book|n`, `book|v`). **ID = `LEMMA|POS`.** Rank = row order (1-based).
- Cumulative coverage (share of all list tokens): top 100 = 67.9%, 500 = 86.9%, 1,000 = 92.3%, 2,000 = 96.3%, 3,000 = 98.2%.

---

## 4. Architecture

Offline (local / GitHub Actions) -> Vercel (Next.js static pages ~250 lessons, Vercel Blob TTS audio, optional Route Handler AI role-play) -> Learner's browser (PWA: IndexedDB progress/FSRS/recordings, on-device ASR + phoneme model, download .zip / progress.json) -> optional speech/ fallback (GPU, HF Spaces or Modal, stateless).

---

## 13. Milestones (each ends with a gate; do not start the next until the gate passes)

| # | Milestone | Deliverables | Gate |
|---|-----------|--------------|------|
| 1 | Data | 01–02 for all words; tests; `missing_pron.csv` | 100% of L1 words have IPA and a valid example |
| 2 | Cluster L1 + samples | 03–05 for L1; review tool; 10 sample units; drill + pronunciation templates | Teacher rates 10 sample units ≥ 4/5 |
| 3 | Speaking MVP | Web app: lesson flow, recording, on-device scoring, FSRS, zip/progress download, Anki export | 10 students use it 2 weeks; ≥ 60% return |
| 4 | Real content + L2–L3 | 06 for all units; clustering for remaining words | Every unit has ≥ 3 resources with checked links |
| 5 | Engagement | Role-play, word map, badges, streaks, `/teacher` page | Learners use ≥ 70% of each unit's words when speaking |

Work milestone by milestone. At the end of each, update `docs/progress.md` with what was done, what's left and any decisions taken.

---

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature-slug>/` (git-ignored). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` at the repo root; decisions live in `docs/decisions.md`. See `docs/agents/domain.md`.
