"""Step 09: Export web JSON bundles, phonemes.json, and minimal_pairs.json."""

from __future__ import annotations

import json
import re
import shutil
from collections import defaultdict
from pathlib import Path

import yaml

from pipeline.lib.flags import load_flags
from pipeline.lib.inflect import inflections
from pipeline.lib.ipa import ARPABET_TO_IPA

ROOT = Path(__file__).resolve().parent.parent
LEXICON_PATH = ROOT / "data" / "processed" / "lexicon.jsonl"
UNITS_DIR = ROOT / "content" / "units"
PHONEMES_OUT = ROOT / "data" / "processed" / "phonemes.json"
MINIMAL_PAIRS_OUT = ROOT / "data" / "processed" / "minimal_pairs.json"
WEB_DATA_DIR = ROOT / "app" / "web" / "public" / "data"

# Fields that copy the licensed frequency list (CC BY-NC-ND) and are never published.
# The list's own inflections are replaced by rule-based ones (pipeline/lib/inflect.py).
LIST_ONLY_FIELDS = ("rank", "freq", "inflections")


def public_word(w: dict) -> dict:
    """A lexicon entry safe to publish: no rank, raw frequency or list inflections."""
    out = {k: v for k, v in w.items() if k not in LIST_ONLY_FIELDS}
    out["inflections"] = inflections(w["lemma"], w["pos"], int(w.get("syllables") or 1))
    return out


def _strip_stress(arpabet_token: str) -> str:
    return re.sub(r"[012]$", "", arpabet_token)


def export_phonemes_and_pairs(words: list[dict]) -> tuple[dict, list[dict]]:
    """Build phonemes.json and minimal_pairs.json from the 5,062-word lexicon."""
    phoneme_words: dict[str, list[str]] = defaultdict(list)
    by_length: dict[int, list[tuple[dict, list[str]]]] = defaultdict(list)

    for w in words:
        raw_ph = w.get("phonemes") or []
        if not raw_ph:
            continue
        base_ph = [_strip_stress(p) for p in raw_ph]
        seen = set()
        for p in base_ph:
            if p not in seen:
                seen.add(p)
                if len(phoneme_words[p]) < 25:
                    phoneme_words[p].append(w["id"])
        if w["rank"] <= 2500:
            by_length[len(base_ph)].append((w, base_ph))

    phonemes_data = {}
    for arp, wids in sorted(phoneme_words.items()):
        phonemes_data[arp] = {
            "arpabet": arp,
            "ipa": ARPABET_TO_IPA.get(arp, arp.lower()),
            "word_ids": wids[:10],
        }

    # Find minimal pairs differing by exactly 1 phoneme (limit to clean top-200 pairs)
    pairs: list[dict] = []
    seen_pairs: set[tuple[str, str]] = set()
    for _length, group in by_length.items():
        if len(pairs) >= 200:
            break
        for i in range(len(group)):
            w1, p1 = group[i]
            for j in range(i + 1, len(group)):
                w2, p2 = group[j]
                if w1["lemma"].lower() == w2["lemma"].lower():
                    continue
                diffs = [k for k in range(len(p1)) if p1[k] != p2[k]]
                if len(diffs) == 1:
                    key = tuple(sorted([w1["lemma"].lower(), w2["lemma"].lower()]))
                    if key in seen_pairs:
                        continue
                    seen_pairs.add(key)
                    idx = diffs[0]
                    pairs.append(
                        {
                            "a": {"id": w1["id"], "lemma": w1["lemma"], "ipa": w1["ipa"]},
                            "b": {"id": w2["id"], "lemma": w2["lemma"], "ipa": w2["ipa"]},
                            "contrast": [
                                ARPABET_TO_IPA.get(p1[idx], p1[idx]),
                                ARPABET_TO_IPA.get(p2[idx], p2[idx]),
                            ],
                        }
                    )
                    if len(pairs) >= 200:
                        break
            if len(pairs) >= 200:
                break

    PHONEMES_OUT.write_text(json.dumps(phonemes_data, ensure_ascii=False, indent=2), encoding="utf-8")
    MINIMAL_PAIRS_OUT.write_text(json.dumps(pairs, ensure_ascii=False, indent=2), encoding="utf-8")
    return phonemes_data, pairs


def export_web_bundles(
    lexicon_path: Path = LEXICON_PATH,
    units_dir: Path = UNITS_DIR,
    web_data_dir: Path = WEB_DATA_DIR,
) -> dict:
    """Export compact per-unit JSON (<50 KB) + index.json + phonemes.json for Next.js."""
    words = [
        json.loads(line)
        for line in lexicon_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    # Read the flags fresh, so editing flags.txt needs only this step again.
    flags = load_flags()
    for w in words:
        w["flags"] = flags.get(w["lemma"].lower(), [])
    lexicon = {w["id"]: w for w in words}

    phonemes_data, pairs = export_phonemes_and_pairs(words)

    units_out_dir = web_data_dir / "units"
    if units_out_dir.exists():
        shutil.rmtree(units_out_dir)
    units_out_dir.mkdir(parents=True, exist_ok=True)

    unit_summaries: list[dict] = []
    authored_gloss: dict[str, str] = {}
    authored_example: dict[str, str] = {}
    authored_example_vi: dict[str, str] = {}
    authored_accepted: dict[str, list[str]] = {}
    for u_dir in sorted(units_dir.iterdir()):
        unit_file = u_dir / "unit.yaml"
        if not unit_file.exists():
            continue
        unit = yaml.safe_load(unit_file.read_text(encoding="utf-8"))
        drills_file = u_dir / "drills.yaml"
        resources_file = u_dir / "resources.yaml"

        drills = yaml.safe_load(drills_file.read_text(encoding="utf-8")) if drills_file.exists() else []
        resources = yaml.safe_load(resources_file.read_text(encoding="utf-8")) if resources_file.exists() else []

        # Authored lessons correct glosses/examples per word; overlay them on the lexicon.
        notes = unit.get("word_notes") or {}
        unit_words = []
        for wid in unit["words"]:
            if wid not in lexicon:
                continue
            w = public_word(lexicon[wid])
            note = notes.get(wid)
            if note:
                authored_gloss[wid] = note.get("gloss_vi", w["gloss_vi"])
                if note.get("example"):
                    authored_example[wid] = note["example"]
                if note.get("example_vi"):
                    authored_example_vi[wid] = note["example_vi"]
                if note.get("accepted"):
                    authored_accepted[wid] = list(note["accepted"])
                w["accepted"] = list(note.get("accepted") or [])
                w["gloss_vi"] = note.get("gloss_vi", w["gloss_vi"])
                w["natural_example"] = note.get("example", w.get("natural_example"))
                w["example_vi"] = note.get("example_vi")
                w["chunks"] = note.get("chunks", w["chunks"])
                w["note_vi"] = note.get("note_vi")
                w["dialogue_exempt"] = bool(note.get("dialogue_exempt"))
            unit_words.append(w)
        unit = {k: v for k, v in unit.items() if k != "word_notes"}
        bundle = {
            **unit,
            "word_details": unit_words,
            "drills": drills,
            "resources": resources,
        }
        (units_out_dir / f"{unit['id']}.json").write_text(
            json.dumps(bundle, ensure_ascii=False),
            encoding="utf-8",
        )
        unit_summaries.append(
            {
                "id": unit["id"],
                "level": unit["level"],
                "theme": unit["theme"],
                "title_en": unit["title_en"],
                "title_vi": unit["title_vi"],
                "theme_title_vi": unit.get("theme_title_vi"),
                "authored": bool(unit.get("authored")),
                "names": unit.get("names") or [],
                "word_count": len(unit_words),
                "drill_count": len(drills),
                "resource_count": len(resources),
                "word_ids": unit["words"],
            }
        )

    # Compact word-map summary for the 5,062-cell Word Map, in lesson order
    # (units in order, words alphabetical inside a unit) rather than list rank.
    word_map = [
        {
            "id": wid,
            "lemma": lexicon[wid]["lemma"],
            "pos": lexicon[wid]["pos"],
            "level": lexicon[wid]["level"],
            "unit": summary["id"],
            "ipa": lexicon[wid]["ipa"],
            "gloss_vi": authored_gloss.get(wid, lexicon[wid]["gloss_vi"]),
            # Our rule-based forms; the lexicon's come from the licensed list.
            "inflections": public_word(lexicon[wid])["inflections"],
            "example": authored_example.get(wid)
            or lexicon[wid].get("natural_example")
            or lexicon[wid].get("example"),
            # Our own labels (pipeline/lib/flags.txt); games use them to filter words.
            "flags": lexicon[wid]["flags"],
            # The Model Sentence's translation and other right wordings (Sentence Battle).
            **({"example_vi": authored_example_vi[wid]} if wid in authored_example_vi else {}),
            **({"accepted": authored_accepted[wid]} if wid in authored_accepted else {}),
        }
        for summary in unit_summaries
        for wid in sorted(
            (w for w in summary["word_ids"] if w in lexicon),
            key=lambda w: (lexicon[w]["lemma"].lower(), w),
        )
    ]
    if len(word_map) != len(words) or len({w["id"] for w in word_map}) != len(words):
        raise ValueError("word map must hold every lexicon id exactly once")

    (web_data_dir / "index.json").write_text(
        json.dumps({"units": unit_summaries, "total_words": len(words)}, ensure_ascii=False),
        encoding="utf-8",
    )
    (web_data_dir / "word_map.json").write_text(
        json.dumps(word_map, ensure_ascii=False),
        encoding="utf-8",
    )
    (web_data_dir / "phonemes.json").write_text(
        json.dumps({"phonemes": phonemes_data, "minimal_pairs": pairs}, ensure_ascii=False),
        encoding="utf-8",
    )

    return {"units": len(unit_summaries), "words": len(words)}


def main() -> None:
    res = export_web_bundles()
    print(f"Exported {res['units']} units and {res['words']} words to {WEB_DATA_DIR}")


if __name__ == "__main__":
    main()
