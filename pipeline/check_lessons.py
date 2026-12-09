"""Run the lesson quality gate on every content/lessons/*.yaml and print a report.

Usage: python -m pipeline.check_lessons [unit-id ...]
Exit code 1 if any lesson fails.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import yaml

from pipeline.lib.constraints import build_rank_index
from pipeline.lib.lesson_quality import check_lesson

ROOT = Path(__file__).resolve().parent.parent
LEXICON_PATH = ROOT / "data" / "processed" / "lexicon.jsonl"
CLUSTERS_PATH = ROOT / "data" / "processed" / "clusters.json"
LESSONS_DIR = ROOT / "content" / "lessons"


def load_context() -> tuple[dict[str, dict], dict[str, dict], dict[str, int]]:
    words = [
        json.loads(line)
        for line in LEXICON_PATH.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    lexicon = {w["id"]: w for w in words}
    units = {u["id"]: u for u in json.loads(CLUSTERS_PATH.read_text(encoding="utf-8"))["units"]}
    # clusters.json stores word_ids; check_lesson expects "words".
    units = {uid: {**u, "words": u["word_ids"]} for uid, u in units.items()}
    return lexicon, units, build_rank_index(words)


def load_lessons(lessons_dir: Path = LESSONS_DIR) -> dict[str, dict]:
    lessons: dict[str, dict] = {}
    if not lessons_dir.exists():
        return lessons
    for path in sorted(lessons_dir.glob("*.yaml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        lessons[path.stem] = data
    return lessons


def main(argv: list[str]) -> int:
    lexicon, units, rank_index = load_context()
    lessons = load_lessons()
    selected = argv or sorted(lessons)
    failed = 0
    for uid in selected:
        lesson = lessons.get(uid)
        if lesson is None:
            print(f"✗ {uid}: no lesson file")
            failed += 1
            continue
        unit = units.get(uid)
        if unit is None:
            print(f"✗ {uid}: lesson file name does not match any unit in clusters.json")
            failed += 1
            continue
        problems = check_lesson(lesson, unit, lexicon, rank_index)
        if problems:
            failed += 1
            print(f"✗ {uid}: {len(problems)} problem(s)")
            for p in problems:
                print(f"    - {p}")
        else:
            n_lines = sum(len(d["lines"]) for d in lesson["dialogues"])
            print(f"✓ {uid}: {len(unit['words'])} words, {n_lines} dialogue lines")
    print(f"\n{len(selected) - failed}/{len(selected)} lessons pass the quality gate")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
