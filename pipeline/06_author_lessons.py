"""Step 06: Draft authored lessons with an LLM, gated by the lesson quality check.

For each unit without content/lessons/<id>.yaml, ask the configured LLM (see
pipeline/lib/llm.py: LLM_API_KEY / GEMINI_API_KEY / OPENAI_API_KEY / OLLAMA_MODEL) to
write a lesson in the same format as the hand-written samples. The draft is checked
with pipeline.lib.lesson_quality; problems are sent back for up to MAX_ATTEMPTS
rounds. Only passing lessons are written to content/lessons/ (always reviewed: false,
Hard Rule 5). Failing drafts go to .cache/lesson_drafts/ with their problem list so a
teacher can finish them by hand.

Usage:
  python -m pipeline.06_author_lessons --level L1 --limit 5
  python -m pipeline.06_author_lessons L1-U011-people-3 L1-U012-people-4
Then: make units drills export
"""

from __future__ import annotations

import argparse
import datetime as dt
import sys
from pathlib import Path

import yaml

from pipeline.check_lessons import LESSONS_DIR, load_context
from pipeline.lib.lesson_quality import LEVEL_BUDGET, check_lesson
from pipeline.lib.llm import call_llm

ROOT = Path(__file__).resolve().parent.parent
DRAFTS_DIR = ROOT / ".cache" / "lesson_drafts"
STYLE_SAMPLE = LESSONS_DIR / "L1-U001-actions-1.yaml"
MAX_ATTEMPTS = 3

SYSTEM = """You write English-speaking lessons for Vietnamese adult learners (General American).
You write like a good ESL textbook author and a native speaker: dialogues sound like real
people talking (short turns, contractions, reactions like "Oh no", "Got it", "No way!"),
never like a vocabulary list. Vietnamese translations are natural Vietnamese, not word-for-word.
You answer with a single YAML document and nothing else."""

PROMPT = """Write the lesson for unit {uid} ({level}).

## Words to teach (id: lemma, part of speech, frequency rank, IPA, dictionary gloss)
The dictionary glosses are often WRONG or archaic (first dictionary sense). Write the
gloss_vi for the sense an American actually uses most in everyday speech.
{word_lines}

## Story
The series follows Boy, a Vietnamese student who just moved to Chicago, her roommate Jake
and his sister Chloe (Chloe's dog is called Captain). Earlier episodes: {previous}.
Invent a fresh everyday situation in which ALL of these words come up naturally.
Group
odd words into a believable scene rather than forcing them.

## Hard requirements (an automatic checker enforces them; a lesson that fails is rejected)
1. `words` has an entry for EVERY id above (exactly those ids) with: gloss_vi, chunks
   (1–4 real collocations), example (4–20 words, everyday, contains the word or an
   inflected form), example_vi. Add note_vi for register warnings, pronunciation traps or
   false friends. Words flagged offensive may set `dialogue_exempt: true`
   (then note_vi is required).
2. 1–4 dialogues, each 6–16 lines, at least 2 speakers, each line has `en` and natural `vi`.
   Every word (except dialogue_exempt ones) must appear in at least one dialogue line.
   Lines are short enough to say in one breath (max 28 words).
3. Vocabulary budget: besides the unit words, names and numbers, use only words within the
   {budget} most frequent English words. If you truly need a rarer word, list it in
   `extra_vocab` with a short Vietnamese gloss. Declare characters in `cast` and other
   proper nouns (places, brands, nationalities) in `names`.
4. 3 `missions`: personal speaking tasks (prompt_vi, prompt_en, targets = 2+ unit ids,
   sample = a short, simple model answer a learner could actually say).
5. 3 `resources`, each with url, title, kind (pronunciation|search|article|video|podcast),
   source and task_vi (a concrete task: what to listen for, what to say afterwards).
   ONLY use URLs that are guaranteed to exist: YouGlish
   (https://youglish.com/pronounce/<phrase>/english/us), YouTube search
   (https://www.youtube.com/results?search_query=...), Simple English Wikipedia articles
   for common nouns, or https://learningenglish.voanews.com/. Never invent video IDs.
6. `reviewed: false`.

## Format: copy the structure of this sample lesson exactly
```yaml
{sample}
```

Answer with the YAML for unit {uid} only.
"""

FEEDBACK = """Your lesson for {uid} failed the automatic checker:
{problems}

Here is your previous YAML. Fix every problem and answer with the complete corrected YAML only.
```yaml
{previous}
```
"""


def _strip_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines)
    return text


def _word_lines(unit: dict, lexicon: dict[str, dict]) -> str:
    out = []
    for wid in dict.fromkeys(unit["words"]):
        w = lexicon[wid]
        flags = f" [{', '.join(w['flags'])}]" if w.get("flags") else ""
        out.append(
            f"- {wid}: {w['lemma']} ({w['pos']}), rank {w['rank']}, {w.get('ipa') or ''}, "
            f"dictionary: {str(w.get('gloss_vi') or '')[:80]}{flags}"
        )
    return "\n".join(out)


def author_unit(uid: str, unit: dict, lexicon: dict, rank_index: dict, previous: str) -> bool:
    prompt = PROMPT.format(
        uid=uid,
        level=unit["level"],
        word_lines=_word_lines(unit, lexicon),
        previous=previous or "none yet",
        budget=LEVEL_BUDGET.get(unit["level"], 5062),
        sample=STYLE_SAMPLE.read_text(encoding="utf-8"),
    )
    raw_yaml = ""
    problems: list[str] = []
    for attempt in range(1, MAX_ATTEMPTS + 1):
        raw = call_llm(prompt, system=SYSTEM, timeout=240)
        if raw is None:
            print(f"  ✗ {uid}: no LLM configured or the call failed (see pipeline/lib/llm.py)")
            return False
        raw_yaml = _strip_fences(raw)
        try:
            lesson = yaml.safe_load(raw_yaml)
        except yaml.YAMLError as exc:
            lesson, problems = None, [f"YAML does not parse: {exc}"]
        if isinstance(lesson, dict):
            lesson["unit"] = uid
            lesson["reviewed"] = False  # Hard Rule 5: never trust the model on this.
            lesson["source"] = (
                f"machine-authored (LLM, pipeline/06_author_lessons.py), {dt.date.today()}"
                " — needs teacher review"
            )
            problems = check_lesson(lesson, unit, lexicon, rank_index)
            if not problems:
                out = LESSONS_DIR / f"{uid}.yaml"
                dumped = yaml.safe_dump(lesson, allow_unicode=True, sort_keys=False, width=110)
                out.write_text(dumped, encoding="utf-8")
                print(f"  ✓ {uid}: passed on attempt {attempt}")
                return True
        elif lesson is not None:
            problems = ["answer is not a YAML mapping"]
        print(f"  … {uid}: attempt {attempt} has {len(problems)} problem(s)")
        prompt = FEEDBACK.format(
            uid=uid, problems="\n".join(f"- {p}" for p in problems), previous=raw_yaml
        )

    DRAFTS_DIR.mkdir(parents=True, exist_ok=True)
    (DRAFTS_DIR / f"{uid}.yaml").write_text(raw_yaml, encoding="utf-8")
    (DRAFTS_DIR / f"{uid}.problems.txt").write_text("\n".join(problems), encoding="utf-8")
    print(f"  ✗ {uid}: still failing; draft saved to {DRAFTS_DIR / (uid + '.yaml')}")
    return False


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("units", nargs="*", help="unit ids (default: every unit without a lesson)")
    ap.add_argument("--level", choices=["L1", "L2", "L3"])
    ap.add_argument("--limit", type=int, default=0, help="stop after this many units")
    ap.add_argument("--force", action="store_true", help="overwrite existing lessons")
    args = ap.parse_args(argv)

    lexicon, units, rank_index = load_context()
    LESSONS_DIR.mkdir(parents=True, exist_ok=True)
    targets = args.units or sorted(units)
    if args.level:
        targets = [u for u in targets if units[u]["level"] == args.level]
    if not args.force:
        targets = [u for u in targets if not (LESSONS_DIR / f"{u}.yaml").exists()]
    if args.limit:
        targets = targets[: args.limit]

    passed = 0
    for uid in targets:
        if uid not in units:
            print(f"  ✗ {uid}: unknown unit id")
            continue
        done = sorted(p.stem for p in LESSONS_DIR.glob("*.yaml"))
        previous = "; ".join(
            str(yaml.safe_load((LESSONS_DIR / f"{d}.yaml").read_text(encoding="utf-8"))["title_en"])
            for d in done[-5:]
        )
        passed += author_unit(uid, units[uid], lexicon, rank_index, previous)
    print(f"\n{passed}/{len(targets)} lessons written. Next: make units drills export && make test")
    return 0 if passed == len(targets) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
