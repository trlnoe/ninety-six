"""The published web data keeps every word but none of the licensed list's own fields."""

from __future__ import annotations

import json
from pathlib import Path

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
