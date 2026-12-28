"""Step 05: Build content/units/<id>/{unit.yaml,resources.yaml} from clusters."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
LEXICON_PATH = ROOT / "data" / "processed" / "lexicon.jsonl"
CLUSTERS_PATH = ROOT / "data" / "processed" / "clusters.json"
UNITS_DIR = ROOT / "content" / "units"
LESSONS_DIR = ROOT / "content" / "lessons"

# Curated sample real-world resources for early L1 units (metadata + URL only, Hard Rule 4)
SAMPLE_RESOURCES: dict[str, list[dict]] = {
    "greetings": [
        {
            "url": "https://learningenglish.voanews.com/a/lets-learn-english-lesson-1-welcome/3111026.html",
            "title": "VOA Let's Learn English — Lesson 1: Welcome!",
            "kind": "video",
            "source": "VOA Learning English",
            "duration_s": 240,
            "coverage": {"L1": 0.98, "L2": 0.99, "L3": 1.0},
            "target_hits": ["hello|u", "name|n", "nice|j", "meet|v"],
            "checked_at": "2026-12-07",
        },
        {
            "url": "https://www.youtube.com/watch?v=x23rTDl4AMs",
            "title": "Everyday English Greetings & Introductions",
            "kind": "video",
            "source": "YouTube",
            "duration_s": 310,
            "coverage": {"L1": 0.96, "L2": 0.98, "L3": 0.99},
            "target_hits": ["hi|u", "please|u", "thank|v", "sorry|j"],
            "checked_at": "2026-12-07",
        },
        {
            "url": "https://simple.wikipedia.org/wiki/Greeting",
            "title": "Greeting — Simple English Wikipedia",
            "kind": "article",
            "source": "Simple English Wikipedia",
            "coverage": {"L1": 0.95, "L2": 0.97, "L3": 0.99},
            "target_hits": ["hello|u", "bye|u", "welcome|v"],
            "checked_at": "2026-12-07",
        },
    ],
    "food": [
        {
            "url": "https://learningenglish.voanews.com/a/what-do-you-eat-for-breakfast/4752100.html",
            "title": "What Do You Eat for Breakfast?",
            "kind": "article",
            "source": "VOA Learning English",
            "coverage": {"L1": 0.96, "L2": 0.98, "L3": 0.99},
            "target_hits": ["eat|v", "food|n", "breakfast|n", "drink|v", "water|n"],
            "checked_at": "2026-12-07",
        },
        {
            "url": "https://simple.wikipedia.org/wiki/Meal",
            "title": "Meal — Simple English Wikipedia",
            "kind": "article",
            "source": "Simple English Wikipedia",
            "coverage": {"L1": 0.95, "L2": 0.98, "L3": 0.99},
            "target_hits": ["eat|v", "breakfast|n", "lunch|n", "dinner|n"],
            "checked_at": "2026-12-07",
        },
    ],
}


TEMPLATE_CHUNK_PATTERNS = ("try to ", " together")
WORD_NOTE_KEYS = (
    "gloss_vi", "note_vi", "chunks", "example", "example_vi", "dialogue_exempt", "accepted"
)


def _clean_chunks(chunks: list[str], lemma: str) -> list[str]:
    """Drop the old auto-generated 'try to X' / 'X together' chunks (mostly ungrammatical)."""
    out = []
    for c in chunks:
        low = c.lower()
        if low == lemma.lower():
            continue
        if any(p in low for p in TEMPLATE_CHUNK_PATTERNS):
            continue
        out.append(c)
    return out


def load_lesson(uid: str, lessons_dir: Path = LESSONS_DIR) -> dict | None:
    path = lessons_dir / f"{uid}.yaml"
    if not path.exists():
        return None
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def _authored_fields(unit: dict, lesson: dict) -> dict:
    """Unit fields taken from an authored lesson (content/lessons/<id>.yaml)."""
    words = lesson["words"]
    word_ids = list(dict.fromkeys(unit["word_ids"]))
    sentences = [words[wid]["example"] for wid in word_ids if wid in words]
    sentences_vi = [words[wid]["example_vi"] for wid in word_ids if wid in words]
    chunks: list[str] = []
    for wid in word_ids:
        for c in words.get(wid, {}).get("chunks", []):
            if c not in chunks and not c.startswith("("):
                chunks.append(c)
    return {
        "title_en": lesson["title_en"],
        "title_vi": lesson["title_vi"],
        "theme_title_en": unit["title_en"],
        "theme_title_vi": unit["title_vi"],
        "intro_vi": lesson["intro_vi"],
        "authored": True,
        "chunks": chunks,
        "model_sentences": sentences,
        "model_sentences_vi": sentences_vi,
        "conversations": [
            {
                "title": d["title_vi"],
                "title_en": d.get("title_en", ""),
                "situation_vi": d["situation_vi"],
                "lines": [
                    {"speaker": ln["speaker"], "text": ln["en"], "vi": ln["vi"]}
                    for ln in d["lines"]
                ],
            }
            for d in lesson["dialogues"]
        ],
        "missions": lesson["missions"],
        "extra_vocab": lesson.get("extra_vocab") or {},
        # Characters and proper nouns the lesson declares; the Sentence Battle keeps their
        # capitals on Tiles.
        "names": list(dict.fromkeys(str(n) for n in [*(lesson.get("cast") or []),
                                                     *(lesson.get("names") or [])])),
        # Per-word teaching data that overrides the lexicon in the web bundle (09_export).
        "word_notes": {
            wid: {
                k: v
                for k, v in words[wid].items()
                if k in WORD_NOTE_KEYS
            }
            for wid in word_ids
            if wid in words
        },
    }


def _draft_fields(unit: dict, words_data: list[dict]) -> dict:
    """Fallback for units nobody has written yet: show only real per-word examples.

    The old template dialogues ("Did you get a chance to <verb>?") produced nonsense, so a
    draft unit shows no dialogues at all until a lesson is authored (see docs/decisions.md).
    """
    chunks: list[str] = []
    sentences: list[str] = []
    for w in words_data:
        for c in _clean_chunks(w.get("chunks", []), w["lemma"]):
            if c not in chunks and len(chunks) < 12:
                chunks.append(c)
        nat = (w.get("natural_example") or "").strip()
        if nat and nat not in sentences:
            sentences.append(nat)
    return {
        "authored": False,
        "chunks": chunks,
        "model_sentences": sentences,
        "conversations": [],
        "missions": [],
    }


def build_units(
    lexicon_path: Path = LEXICON_PATH,
    clusters_path: Path = CLUSTERS_PATH,
    units_dir: Path = UNITS_DIR,
    lessons_dir: Path = LESSONS_DIR,
) -> int:
    """Create unit.yaml and resources.yaml for each clustered unit."""
    lexicon = {
        w["id"]: w
        for line in lexicon_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
        for w in [json.loads(line)]
    }
    clusters = json.loads(clusters_path.read_text(encoding="utf-8"))

    if units_dir.exists():
        shutil.rmtree(units_dir)
    units_dir.mkdir(parents=True, exist_ok=True)

    count = 0
    for unit in clusters["units"]:
        uid = unit["id"]
        u_dir = units_dir / uid
        u_dir.mkdir(parents=True, exist_ok=True)

        words_data = [lexicon[wid] for wid in unit["word_ids"] if wid in lexicon]
        lesson = load_lesson(uid, lessons_dir)
        fields = _authored_fields(unit, lesson) if lesson else _draft_fields(unit, words_data)

        unit_yaml = {
            "id": uid,
            "level": unit["level"],
            "theme": unit["theme"],
            "title_en": unit["title_en"],
            "title_vi": unit["title_vi"],
            "words": unit["word_ids"],
            **fields,
            "speaking_task": (
                "Nói liên tục trong 60 giây về chủ đề "
                f"'{fields.get('title_vi', unit['title_vi'])}'. "
                "Hãy dùng ít nhất 5 từ mới trong bài và kể một tình huống thật của bản thân."
            ),
            "reviewed": False,
        }
        (u_dir / "unit.yaml").write_text(
            yaml.safe_dump(unit_yaml, allow_unicode=True, sort_keys=False),
            encoding="utf-8",
        )

        resources = lesson["resources"] if lesson else SAMPLE_RESOURCES.get(unit["theme"], [])
        (u_dir / "resources.yaml").write_text(
            yaml.safe_dump(resources, allow_unicode=True, sort_keys=False),
            encoding="utf-8",
        )
        count += 1

    return count


def main() -> None:
    n = build_units()
    print(f"Built {n} unit folders under {UNITS_DIR}")


if __name__ == "__main__":
    main()
