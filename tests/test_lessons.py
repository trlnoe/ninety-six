"""Authored lessons (content/lessons/*.yaml) must pass the quality gate and reach the web bundle."""

from __future__ import annotations

import copy
import json
from pathlib import Path

import pytest
import yaml

from pipeline.check_lessons import load_context, load_lessons
from pipeline.lib.lesson_quality import check_lesson

ROOT = Path(__file__).resolve().parent.parent
UNITS_DIR = ROOT / "content" / "units"
WEB_UNITS = ROOT / "app" / "web" / "public" / "data" / "units"

LEXICON_PATH = ROOT / "data" / "processed" / "lexicon.jsonl"
if not LEXICON_PATH.exists():
    # The lexicon copies the licensed frequency list and is not in git (decisions.md),
    # so the gate tests only run where the pipeline has been run locally.
    pytest.skip("data/processed/lexicon.jsonl is built locally", allow_module_level=True)

LEXICON, UNITS, RANK_INDEX = load_context()
LESSONS = load_lessons()


def test_at_least_ten_sample_lessons() -> None:
    # Milestone 2 gate: 10 sample units for teacher rating.
    assert len(LESSONS) >= 10


@pytest.mark.parametrize("uid", sorted(LESSONS))
def test_lesson_passes_quality_gate(uid: str) -> None:
    assert uid in UNITS, f"{uid}.yaml does not match a unit in clusters.json"
    problems = check_lesson(LESSONS[uid], UNITS[uid], LEXICON, RANK_INDEX)
    assert not problems, "\n".join(problems)


@pytest.mark.parametrize("uid", sorted(LESSONS))
def test_authored_lesson_reaches_web_bundle(uid: str) -> None:
    unit = yaml.safe_load((UNITS_DIR / uid / "unit.yaml").read_text(encoding="utf-8"))
    assert unit["authored"] is True
    assert unit["reviewed"] is False
    bundle = json.loads((WEB_UNITS / f"{uid}.json").read_text(encoding="utf-8"))
    assert [w["id"] for w in bundle["word_details"]] == unit["words"]
    lesson_words = LESSONS[uid]["words"]
    for w in bundle["word_details"]:
        assert w["gloss_vi"] == lesson_words[w["id"]]["gloss_vi"]
        assert w["natural_example"] == lesson_words[w["id"]]["example"]
    assert len(bundle["missions"]) >= 3
    assert all(r.get("task_vi") for r in bundle["resources"])


def test_draft_units_have_no_template_dialogues() -> None:
    for u_dir in UNITS_DIR.iterdir():
        unit = yaml.safe_load((u_dir / "unit.yaml").read_text(encoding="utf-8"))
        if unit.get("authored"):
            continue
        assert unit["conversations"] == [], f"{unit['id']} still has generated dialogues"
        assert not any("try to " in c for c in unit["chunks"]), unit["id"]


# --- the gate itself must catch the failure modes we had -----------------------------

def _sample() -> tuple[dict, dict]:
    uid = "L1-U001-actions-1"
    return copy.deepcopy(LESSONS[uid]), UNITS[uid]


def test_gate_catches_uncovered_word() -> None:
    lesson, unit = _sample()
    for d in lesson["dialogues"]:
        d["lines"] = [ln for ln in d["lines"] if "computer" not in ln["en"].lower()]
    problems = check_lesson(lesson, unit, LEXICON, RANK_INDEX)
    assert any("computer|n: not used in any dialogue" in p for p in problems)


def test_gate_catches_template_translation() -> None:
    lesson, unit = _sample()
    lesson["words"]["be|v"]["example_vi"] = "Từ trọng tâm: be (Đang)"
    problems = check_lesson(lesson, unit, LEXICON, RANK_INDEX)
    assert any("be|v: example_vi contains template marker" in p for p in problems)


def test_gate_catches_out_of_budget_vocabulary() -> None:
    lesson, unit = _sample()
    lesson["dialogues"][0]["lines"][0]["en"] = (
        "Jake, my computer is experiencing catastrophic malfunctions."
    )
    problems = check_lesson(lesson, unit, LEXICON, RANK_INDEX)
    assert any("out-of-budget" in p and "catastrophic" in p for p in problems)


def test_gate_refuses_reviewed_true() -> None:
    lesson, unit = _sample()
    lesson["reviewed"] = True
    assert any("Hard Rule 5" in p for p in check_lesson(lesson, unit, LEXICON, RANK_INDEX))

