"""Step 07: Generate speaking drills (drills.yaml) for each unit."""

from __future__ import annotations

import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
LEXICON_PATH = ROOT / "data" / "processed" / "lexicon.jsonl"
UNITS_DIR = ROOT / "content" / "units"


def generate_drills(
    lexicon_path: Path = LEXICON_PATH,
    units_dir: Path = UNITS_DIR,
) -> int:
    """Populate drills.yaml with >= 6 speaking drill types per unit."""
    lexicon = {
        w["id"]: w
        for line in lexicon_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
        for w in [json.loads(line)]
    }

    count = 0
    for u_dir in sorted(units_dir.iterdir()):
        unit_file = u_dir / "unit.yaml"
        if not unit_file.exists():
            continue
        unit = yaml.safe_load(unit_file.read_text(encoding="utf-8"))
        notes = unit.get("word_notes") or {}
        words = []
        for wid in unit["words"]:
            if wid not in lexicon:
                continue
            w = dict(lexicon[wid])
            note = notes.get(wid) or {}
            if note.get("dialogue_exempt"):
                continue  # offensive words are for recognition only, never a speaking target
            w["gloss_vi"] = note.get("gloss_vi", w["gloss_vi"])
            # Prefer the authored natural example, then the lexicon's natural one; the
            # constrained `example` ("Be.", "You get.") is too thin to shadow.
            w["example"] = note.get("example") or w.get("natural_example") or w.get("example")
            words.append(w)
        if not words:
            continue

        drills: list[dict] = []

        # 1. Shadowing
        for w in words[:3]:
            if w.get("example"):
                drills.append(
                    {
                        "type": "shadowing",
                        "prompt": w["example"],
                        "target_ids": [w["id"]],
                        "answer": w["example"],
                    }
                )

        # 2. Cue to sentence
        for w in words[3:6] or words[:2]:
            drills.append(
                {
                    "type": "cue_to_sentence",
                    "prompt": f"Nói một câu tiếng Anh dùng từ '{w['lemma']}' ({w['gloss_vi']}).",
                    "target_ids": [w["id"]],
                    "accept": [w["lemma"], *w.get("inflections", [])],
                    "time_limit_s": 15,
                }
            )

        # 3. Rapid Q&A
        w_qa = words[min(6, len(words) - 1)]
        drills.append(
            {
                "type": "rapid_qa",
                "prompt": (
                    "Trả lời nhanh trong 10 giây: kể một việc thật của bạn hôm nay "
                    f"có dùng '{w_qa['lemma']}' ({w_qa['gloss_vi']})."
                ),
                "target_ids": [w_qa["id"]],
                "time_limit_s": 10,
            }
        )

        # 4. Taboo
        w_taboo = words[min(7, len(words) - 1)]
        drills.append(
            {
                "type": "taboo",
                "prompt": f"Giải thích nghĩa của '{w_taboo['lemma']}' bằng tiếng Anh đơn giản mà KHÔNG nói trực tiếp từ '{w_taboo['lemma']}'.",
                "target_ids": [w_taboo["id"]],
                "time_limit_s": 30,
            }
        )

        # 5. 4-3-2 Fluency
        sample_ids = [w["id"] for w in words[:5]]
        sample_lemmas = ", ".join(w["lemma"] for w in words[:5])
        drills.append(
            {
                "type": "four_three_two",
                "prompt": f"Nói về chủ đề '{unit['title_en']}' (dùng các từ: {sample_lemmas}) trong 60 giây — thử lặp lại nhanh hơn ở lần 2.",
                "target_ids": sample_ids,
                "time_limit_s": 60,
            }
        )

        # 6. Roleplay
        drills.append(
            {
                "type": "roleplay",
                "prompt": f"Đóng vai hội thoại ngắn về '{unit['title_en']}' và cố gắng dùng ít nhất 3 từ mới trong bài.",
                "target_ids": sample_ids[:3],
                "time_limit_s": 60,
            }
        )

        (u_dir / "drills.yaml").write_text(
            yaml.safe_dump(drills, allow_unicode=True, sort_keys=False),
            encoding="utf-8",
        )
        count += 1

    return count


def main() -> None:
    n = generate_drills()
    print(f"Generated drills.yaml for {n} units")


if __name__ == "__main__":
    main()
