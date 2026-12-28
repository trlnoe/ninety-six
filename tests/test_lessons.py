"""Authored lessons (content/lessons/*.yaml) must pass the quality gate and reach the web bundle."""

from __future__ import annotations

import copy
import importlib
import json
import shutil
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


def test_gate_accepts_a_good_accepted_answer() -> None:
    lesson, unit = _sample()
    lesson["words"]["look|v"]["accepted"] = ["Look at that dog! It is so big."]
    assert check_lesson(lesson, unit, LEXICON, RANK_INDEX) == []


@pytest.mark.parametrize(
    ("answer", "problem"),
    [
        ("See that dog! It is so big.", "does not contain the word"),
        ("Look!", "4–20 words"),
        ("Look at that dog! It's so big.", "repeats the Model Sentence"),
        ("Look at that magnificent dog over there.", "out-of-budget"),
    ],
)
def test_gate_checks_accepted_answers(answer: str, problem: str) -> None:
    lesson, unit = _sample()
    lesson["words"]["look|v"]["accepted"] = [answer]
    problems = check_lesson(lesson, unit, LEXICON, RANK_INDEX)
    assert any(p.startswith("look|v: accepted") and problem in p for p in problems), problems


def test_accepted_answer_reaches_the_word_map(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An Accepted Answer in a lesson travels through the units into the published data."""
    build = importlib.import_module("pipeline.05_build_units")
    export = importlib.import_module("pipeline.09_export")
    lesson, unit = _sample()
    lesson["words"]["look|v"]["accepted"] = ["Look at that dog! It is so big."]
    fields = build._authored_fields({**unit, "word_ids": unit["words"]}, lesson)
    assert fields["word_notes"]["look|v"]["accepted"] == ["Look at that dog! It is so big."]

    units_dir = tmp_path / "units"
    shutil.copytree(UNITS_DIR, units_dir)
    unit_file = units_dir / "L1-U001-actions-1" / "unit.yaml"
    data = yaml.safe_load(unit_file.read_text(encoding="utf-8"))
    data["word_notes"]["look|v"]["accepted"] = fields["word_notes"]["look|v"]["accepted"]
    unit_file.write_text(yaml.safe_dump(data, allow_unicode=True), encoding="utf-8")
    monkeypatch.setattr(export, "PHONEMES_OUT", tmp_path / "phonemes.json")
    monkeypatch.setattr(export, "MINIMAL_PAIRS_OUT", tmp_path / "pairs.json")

    export.export_web_bundles(units_dir=units_dir, web_data_dir=tmp_path / "web")
    words = json.loads((tmp_path / "web" / "word_map.json").read_text(encoding="utf-8"))
    look = next(w for w in words if w["id"] == "look|v")
    assert look["accepted"] == ["Look at that dog! It is so big."]
    assert look["example_vi"] == "Nhìn con chó kia kìa! To quá."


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

