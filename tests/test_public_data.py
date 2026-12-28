"""The published web data keeps every word but none of the licensed list's own fields."""

from __future__ import annotations

import json
from pathlib import Path

from pipeline.lib.inflect import inflections

ROOT = Path(__file__).resolve().parent.parent
WEB_DATA = ROOT / "app" / "web" / "public" / "data"
LIST_ONLY_FIELDS = {"rank", "freq"}


def _keys(obj: object) -> set[str]:
    if isinstance(obj, dict):
        return set(obj) | {k for v in obj.values() for k in _keys(v)}
    if isinstance(obj, list):
        return {k for v in obj for k in _keys(v)}
    return set()


def test_web_data_has_no_rank_or_frequency() -> None:
    files = sorted(WEB_DATA.rglob("*.json"))
    assert len(files) > 200
    for path in files:
        leaked = _keys(json.loads(path.read_text(encoding="utf-8"))) & LIST_ONLY_FIELDS
        assert not leaked, f"{path.relative_to(ROOT)} publishes {sorted(leaked)}"


def test_word_map_keeps_all_5062_ids() -> None:
    words = json.loads((WEB_DATA / "word_map.json").read_text(encoding="utf-8"))
    ids = [w["id"] for w in words]
    assert len(ids) == 5062
    assert len(set(ids)) == 5062


def test_word_map_carries_the_curated_flags() -> None:
    """Games use these to keep offensive words out."""
    curated: dict[str, set[str]] = {}
    for line in (ROOT / "pipeline" / "lib" / "flags.txt").read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.startswith("#"):
            lemma, flag = line.split("\t")
            curated.setdefault(lemma, set()).add(flag)

    words = json.loads((WEB_DATA / "word_map.json").read_text(encoding="utf-8"))
    published = {w["id"]: w["flags"] for w in words}
    for w in words:
        assert set(w["flags"]) == curated.get(w["lemma"].lower(), set()), w["id"]

    # Spot checks that do not depend on how the list above is read.
    assert published["shit|n"] == ["offensive"]
    assert published["beer|n"] == ["sensitive"]
    assert published["dude|n"] == ["slang"]
    assert published["water|n"] == []


def test_published_inflections_are_our_own() -> None:
    """Word forms come from pipeline/lib/inflect.py, never from the licensed list."""
    syllables: dict[str, int] = {}
    unit_forms: dict[str, list[str]] = {}
    for path in sorted((WEB_DATA / "units").glob("*.json")):
        for w in json.loads(path.read_text(encoding="utf-8"))["word_details"]:
            syllables[w["id"]] = int(w.get("syllables") or 1)
            unit_forms[w["id"]] = w["inflections"]
    words = json.loads((WEB_DATA / "word_map.json").read_text(encoding="utf-8"))
    for w in words:
        expected = inflections(w["lemma"], w["pos"], syllables[w["id"]])
        assert w["inflections"] == expected, w["id"]
        assert unit_forms[w["id"]] == expected, w["id"]


def test_every_authored_word_publishes_its_translation_and_lessons_their_names() -> None:
    units = json.loads((WEB_DATA / "index.json").read_text(encoding="utf-8"))["units"]
    authored = [u for u in units if u["authored"]]
    assert authored
    assert all(u["names"] for u in authored), "an authored lesson lost its declared names"
    word_map = json.loads((WEB_DATA / "word_map.json").read_text(encoding="utf-8"))
    words = {w["id"]: w for w in word_map}
    for u in authored:
        for wid in u["word_ids"]:
            assert words[wid].get("example_vi"), f"{wid} has no published translation"
