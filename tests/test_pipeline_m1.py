"""Milestone 1 tests: verify all 5,062 lemma IDs survive, IPA coverage, and Hard Rule 6."""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
import pytest

from pipeline.lib.constraints import build_rank_index, check_example_constraint

ROOT = Path(__file__).resolve().parent.parent
PARQUET_PATH = ROOT / "data" / "interim" / "words.parquet"
LEXICON_PATH = ROOT / "data" / "processed" / "lexicon.jsonl"

if not LEXICON_PATH.exists():
    # lexicon.jsonl copies the licensed list (rank, frequency) and is not in git.
    pytest.skip("data/processed/lexicon.jsonl is built locally", allow_module_level=True)

# words.parquet is built locally from the licensed raw list (never committed), so CI
# has no copy. The local lexicon carries the same 5,062 IDs and ranks.
needs_parquet = pytest.mark.skipif(
    not PARQUET_PATH.exists(), reason="data/interim/words.parquet needs the local raw list"
)


def _lexicon() -> list[dict]:
    lines = LEXICON_PATH.read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def test_lexicon_has_all_5062_ids() -> None:
    items = _lexicon()
    ids = [item["id"] for item in items]
    assert len(ids) == 5062
    assert len(set(ids)) == 5062
    assert [item["rank"] for item in items] == list(range(1, 5063))
    levels = [item["level"] for item in items]
    assert (levels.count("L1"), levels.count("L2"), levels.count("L3")) == (1000, 1500, 2562)


@needs_parquet
def test_clean_parquet_has_all_5062_ids() -> None:
    df = pd.read_parquet(PARQUET_PATH)
    assert len(df) == 5062
    assert df["id"].is_unique
    assert list(df["rank"]) == list(range(1, 5063))
    assert set(df["level"].unique()) == {"L1", "L2", "L3"}
    assert (df["level"] == "L1").sum() == 1000
    assert (df["level"] == "L2").sum() == 1500
    assert (df["level"] == "L3").sum() == 2562


@needs_parquet
def test_lexicon_preserves_all_5062_ids_and_constraints() -> None:
    df = pd.read_parquet(PARQUET_PATH)
    expected_ids = list(df["id"])

    items = [json.loads(line) for line in LEXICON_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
    assert len(items) == 5062
    assert [item["id"] for item in items] == expected_ids

    rank_index = build_rank_index(df.to_dict(orient="records"))

    for item in items:
        assert item["reviewed"] is False
        assert isinstance(item["chunks"], list) and len(item["chunks"]) >= 1
        if item["example"] is not None:
            target_forms = {item["lemma"].lower(), *(inf.lower() for inf in item["inflections"])}
            valid, bad = check_example_constraint(item["example"], item["rank"], target_forms, rank_index)
            assert valid, f"{item['id']} (rank {item['rank']}) failed constraint on {bad}: {item['example']}"


def test_l1_gate_ipa_and_examples() -> None:
    items = [json.loads(line) for line in LEXICON_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
    l1 = [item for item in items if item["level"] == "L1"]
    assert len(l1) == 1000
    missing_ipa = [x["id"] for x in l1 if not x["ipa"]]
    missing_ex = [x["id"] for x in l1 if not x["example"]]
    assert not missing_ipa, f"L1 words missing IPA: {missing_ipa[:10]}"
    assert not missing_ex, f"L1 words missing example: {missing_ex[:10]}"


def test_lexicon_examples_respect_rank_budget() -> None:
    """Hard rule 6 on the lexicon alone (without the parquet)."""
    items = _lexicon()
    rank_index = build_rank_index(items)
    for item in items:
        assert item["reviewed"] is False
        if item["example"] is not None:
            forms = {item["lemma"].lower(), *(inf.lower() for inf in item["inflections"])}
            valid, bad = check_example_constraint(item["example"], item["rank"], forms, rank_index)
            assert valid, f"{item['id']} (rank {item['rank']}) breaks the budget on {bad}"
