"""Step 04: Four-layer clustering of lexicon into themed 15-25 word units."""

from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import yaml
from sklearn.cluster import AgglomerativeClustering
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

ROOT = Path(__file__).resolve().parent.parent
LEXICON_PATH = ROOT / "data" / "processed" / "lexicon.jsonl"
THEMES_PATH = ROOT / "pipeline" / "lib" / "themes.yaml"
CONFUSABLES_PATH = ROOT / "pipeline" / "lib" / "confusables.txt"
OUT_CLUSTERS = ROOT / "data" / "processed" / "clusters.json"
OUT_REPORT = ROOT / "evaluation" / "clusters_report.md"


def load_themes(path: Path = THEMES_PATH) -> list[dict]:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return data["themes"]


def load_confusables(path: Path = CONFUSABLES_PATH) -> dict[str, set[str]]:
    pairs: dict[str, set[str]] = defaultdict(set)
    if not path.exists():
        return pairs
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) == 2:
            a, b = parts[0].strip(), parts[1].strip()
            pairs[a].add(b)
            pairs[b].add(a)
    return pairs


def _slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def assign_themes(words: list[dict], themes: list[dict]) -> dict[str, str]:
    """Assign each non-fw word to its best matching communication theme."""
    theme_docs = [f"{t['title_en']} {' '.join(str(k) for k in t['keywords'])}" for t in themes]
    word_docs = [
        f"{w['lemma']} {w.get('example') or ''} {' '.join(w.get('chunks', []))}"
        for w in words
    ]

    vectorizer = TfidfVectorizer(lowercase=True, stop_words=None)
    all_vecs = vectorizer.fit_transform(theme_docs + word_docs)
    theme_vecs = all_vecs[: len(themes)]
    word_vecs = all_vecs[len(themes) :]
    sims = cosine_similarity(word_vecs, theme_vecs)

    keyword_sets = [{str(k).lower() for k in t["keywords"]} for t in themes]
    assignments: dict[str, str] = {}

    for i, w in enumerate(words):
        lemma_low = w["lemma"].lower()
        # Direct keyword hit gets a strong boost
        scores = sims[i].copy()
        for t_idx, kw_set in enumerate(keyword_sets):
            if lemma_low in kw_set:
                scores[t_idx] += 2.0
        best_idx = int(np.argmax(scores))
        if scores[best_idx] == 0.0:
            # Deterministic fallback by POS
            pos = w["pos"]
            if pos == "v":
                assignments[w["id"]] = "actions"
            elif pos in ("j", "r"):
                assignments[w["id"]] = "describing"
            else:
                assignments[w["id"]] = "people"
        else:
            assignments[w["id"]] = themes[best_idx]["id"]

    return assignments


def _split_into_sized_chunks(indices: list[int], min_size: int = 15, max_size: int = 25) -> list[list[int]]:
    """Split a list of word indices into chunks of 15-25 where possible."""
    n = len(indices)
    if n <= max_size:
        return [indices]
    n_groups = max(2, round(n / 20))
    # Ensure no group exceeds max_size
    while n / n_groups > max_size:
        n_groups += 1
    groups: list[list[int]] = [[] for _ in range(n_groups)]
    for i, idx in enumerate(indices):
        groups[i % n_groups].append(idx)
    return groups


def cluster_lexicon(
    lexicon_path: Path = LEXICON_PATH,
    out_path: Path = OUT_CLUSTERS,
    report_path: Path = OUT_REPORT,
) -> dict:
    """Cluster all 5,062 words into themed units (plus the fw Core Sentence Patterns track)."""
    words = [
        json.loads(line)
        for line in lexicon_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    themes = load_themes()
    theme_by_id = {t["id"]: t for t in themes}
    confusables = load_confusables()

    fw_words = [w for w in words if w["pos"] == "fw"]
    content_words = [w for w in words if w["pos"] != "fw"]

    theme_map = assign_themes(content_words, themes)

    # Group by (level, theme)
    buckets: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for w in content_words:
        buckets[(w["level"], theme_map[w["id"]])].append(w)

    # Merge tiny buckets (< 15 words) within the same level into 'general' / 'actions' / 'people'
    merged_buckets: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for (level, theme_id), bucket_words in buckets.items():
        if len(bucket_words) < 15:
            merged_buckets[(level, "actions" if level == "L1" else "people")].extend(bucket_words)
        else:
            merged_buckets[(level, theme_id)].extend(bucket_words)

    units: list[dict] = []
    unit_counter: dict[str, int] = {"L1": 0, "L2": 0, "L3": 0}

    for level in ["L1", "L2", "L3"]:
        level_themes = sorted(
            [(t_id, b_words) for (lv, t_id), b_words in merged_buckets.items() if lv == level],
            key=lambda x: min(w["rank"] for w in x[1]),
        )
        for theme_id, b_words in level_themes:
            b_words_sorted = sorted(b_words, key=lambda w: w["rank"])
            if len(b_words_sorted) > 25:
                # Agglomerative ordering using TF-IDF
                docs = [f"{w['lemma']} {w.get('example') or ''}" for w in b_words_sorted]
                vecs = TfidfVectorizer().fit_transform(docs).toarray()
                n_clusters = max(2, round(len(b_words_sorted) / 20))
                labels = AgglomerativeClustering(n_clusters=n_clusters).fit_predict(vecs)
                sub_groups: dict[int, list[int]] = defaultdict(list)
                for idx, lbl in enumerate(labels):
                    sub_groups[int(lbl)].append(idx)
                final_idx_groups: list[list[int]] = []
                small_pool: list[int] = []
                for g in sub_groups.values():
                    if len(g) < 15:
                        small_pool.extend(g)
                    elif len(g) > 25:
                        final_idx_groups.extend(_split_into_sized_chunks(g))
                    else:
                        final_idx_groups.append(g)
                if small_pool:
                    if len(small_pool) < 15 and final_idx_groups:
                        # Distribute into existing groups up to 25, or append
                        for idx in small_pool:
                            target = min(final_idx_groups, key=len)
                            target.append(idx)
                    else:
                        final_idx_groups.extend(_split_into_sized_chunks(small_pool))
            else:
                final_idx_groups = [list(range(len(b_words_sorted)))]

            for part_idx, idx_group in enumerate(final_idx_groups, start=1):
                unit_counter[level] += 1
                num = unit_counter[level]
                t_meta = theme_by_id.get(theme_id, {"title_en": theme_id.title(), "title_vi": theme_id.title()})
                suffix = f"-{part_idx}" if len(final_idx_groups) > 1 else ""
                unit_id = f"{level}-U{num:03d}-{_slugify(theme_id)}{suffix}"
                unit_word_ids = [b_words_sorted[i]["id"] for i in idx_group]
                units.append(
                    {
                        "id": unit_id,
                        "level": level,
                        "theme": theme_id,
                        "title_en": t_meta["title_en"] if len(final_idx_groups) == 1 else f"{t_meta['title_en']} ({part_idx})",
                        "title_vi": t_meta["title_vi"] if len(final_idx_groups) == 1 else f"{t_meta['title_vi']} ({part_idx})",
                        "word_ids": unit_word_ids,
                    }
                )

    # Separate confusable pairs if they landed in the same unit
    word_to_unit: dict[str, int] = {}
    for u_idx, u in enumerate(units):
        for wid in u["word_ids"]:
            word_to_unit[wid] = u_idx

    for wid, partners in confusables.items():
        if wid not in word_to_unit:
            continue
        for partner in partners:
            if partner in word_to_unit and word_to_unit[wid] == word_to_unit[partner]:
                u_idx = word_to_unit[partner]
                # Move partner to next unit in same level if available
                lvl = units[u_idx]["level"]
                candidates = [i for i, u in enumerate(units) if u["level"] == lvl and i != u_idx]
                if candidates:
                    dest_idx = min(candidates, key=lambda i: len(units[i]["word_ids"]))
                    units[u_idx]["word_ids"].remove(partner)
                    units[dest_idx]["word_ids"].append(partner)
                    word_to_unit[partner] = dest_idx

    # Add function words as Core Sentence Patterns track units (in groups of ~20)
    fw_sorted = sorted(fw_words, key=lambda w: w["rank"])
    for idx in range(0, len(fw_sorted), 20):
        chunk = fw_sorted[idx : idx + 20]
        part = idx // 20 + 1
        unit_counter["L1"] += 1
        units.append(
            {
                "id": f"L1-U{unit_counter['L1']:03d}-core-patterns-{part}",
                "level": "L1",
                "theme": "core-patterns",
                "title_en": f"Core Sentence Patterns ({part})",
                "title_vi": f"Mẫu câu nền tảng ({part})",
                "word_ids": [w["id"] for w in chunk],
            }
        )

    result = {
        "total_words": len(words),
        "total_units": len(units),
        "units": units,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    # Write evaluation report
    sizes = [len(u["word_ids"]) for u in units]
    by_level = Counter(u["level"] for u in units)
    report_lines = [
        "# Cluster Quality Report",
        "",
        f"- Total words clustered: **{sum(sizes)}** (expected 5,062)",
        f"- Total units: **{len(units)}**",
        f"- Units by level: {dict(sorted(by_level.items()))}",
        f"- Unit size min/median/max: {min(sizes)} / {int(np.median(sizes))} / {max(sizes)}",
    ]
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text("\n".join(report_lines) + "\n", encoding="utf-8")
    return result


def main() -> None:
    res = cluster_lexicon()
    print(f"Clustered {res['total_words']} words into {res['total_units']} units -> {OUT_CLUSTERS}")


if __name__ == "__main__":
    main()
