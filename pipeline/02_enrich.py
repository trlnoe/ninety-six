"""Step 02: Enrich words with CMUdict IPA/stress/syllables and gloss/example/chunks."""

from __future__ import annotations

import csv
import hashlib
import json
import sqlite3
from pathlib import Path

import cmudict
import pandas as pd

from pipeline.lib.constraints import build_rank_index, check_example_constraint
from pipeline.lib.ipa import arpabet_to_ipa, lookup_cmu
from pipeline.lib.llm import call_llm, parse_json_response

ROOT = Path(__file__).resolve().parent.parent
IN_PARQUET = ROOT / "data" / "interim" / "words.parquet"
OUT_LEXICON = ROOT / "data" / "processed" / "lexicon.jsonl"
MISSING_PRON_CSV = ROOT / "evaluation" / "missing_pron.csv"
VIOLATIONS_CSV = ROOT / "evaluation" / "example_violations.csv"
GLOSS_CACHE_PATH = ROOT / ".cache" / "gloss_vi.json"

POS_VI_HINT: dict[str, str] = {
    "n": "(danh từ)",
    "v": "(động từ)",
    "j": "(tính từ)",
    "r": "(trạng từ)",
    "fw": "(từ chức năng)",
    "u": "(thán từ)",
    "m": "(số từ)",
    "K": "(danh từ riêng/chung)",
    "abbr": "(viết tắt)",
}

SPECIAL_EXAMPLES: dict[str, str] = {
    "be": "Tom is here with us right now.",
    "have": "I have 1 good book at home.",
    "do": "You do it well every day.",
    "can": "Tom can go with me now.",
    "will": "I will go home with you.",
    "would": "I would like to talk with you.",
    "could": "You could try to do it now.",
    "should": "We should go home before it gets late.",
    "may": "You may come in and go with us now.",
    "might": "It might work if we try again.",
    "must": "We must leave right now to be on time.",
    "shall": "We shall see what happens next.",
}


EN_VI_DB = ROOT / ".cache" / "dictionary_en_vi.db"

POS_TO_DB_POS: dict[str, set[str]] = {
    "n": {"N", "noun", "n"},
    "v": {"V", "verb", "v"},
    "j": {"A", "adj", "adjective"},
    "r": {"adv", "adverb", "D", "E"},
    "fw": {"E", "D", "conj", "prep", "pron", "det", "pronoun"},
}


def _load_vi_glosses_from_db(rows: list[dict]) -> tuple[dict[str, str], dict[str, list[str]]]:
    """Look up POS-aware Vietnamese glosses and real examples from local SQLite dictionary."""
    if not EN_VI_DB.exists():
        return {}, {}

    conn = sqlite3.connect(EN_VI_DB)
    cur = conn.cursor()
    gloss_out: dict[str, str] = {}
    examples_out: dict[str, list[str]] = {}

    for r in rows:
        lemma = r["lemma"].strip()
        pos = r["pos"]
        preferred_pos = POS_TO_DB_POS.get(pos, set())

        defs = cur.execute(
            """
            SELECT d.pos, d.definition, wd.example
            FROM words w
            JOIN word_definitions wd ON w.id = wd.word_id
            JOIN definitions d ON d.id = wd.definition_id
            WHERE w.word = ?
            LIMIT 15
            """,
            (lemma.lower(),),
        ).fetchall()

        if not defs and lemma.lower() != r["inflections"][0].lower():
            defs = cur.execute(
                """
                SELECT d.pos, d.definition, wd.example
                FROM words w
                JOIN word_definitions wd ON w.id = wd.word_id
                JOIN definitions d ON d.id = wd.definition_id
                WHERE w.word = ?
                LIMIT 15
                """,
                (r["inflections"][0].lower(),),
            ).fetchall()

        if defs:
            matched = [(d_pos, d_text, ex) for d_pos, d_text, ex in defs if (d_pos or "") in preferred_pos]
            chosen_rows = matched if matched else defs
            cleaned = [c[1].strip().rstrip(".") for c in chosen_rows[:2] if c[1] and c[1].strip()]
            gloss = "; ".join(cleaned)
            if len(gloss) > 120:
                gloss = cleaned[0][:120]
            if gloss:
                gloss_out[r["id"]] = gloss

            # Collect clean authentic English examples (no brackets, 4-20 words)
            ex_list: list[str] = []
            for _, _, ex in chosen_rows:
                if not ex:
                    continue
                ex_s = ex.strip()
                if "[" in ex_s or "]" in ex_s or len(ex_s.split()) < 4 or len(ex_s.split()) > 22:
                    continue
                if ex_s not in ex_list:
                    ex_list.append(ex_s)
            if ex_list:
                examples_out[r["id"]] = ex_list

    conn.close()
    return gloss_out, examples_out


def _fallback_example(
    word_id: str,
    lemma: str,
    pos: str,
    rank: int,
    rank_index: dict[str, int],
) -> str:
    """Generate a guaranteed rank-constrained, natural, longer example sentence."""
    def ok(w: str) -> bool:
        r = rank_index.get(w.lower())
        return r is not None and r <= rank

    def frame_ok(words_needed: list[str]) -> bool:
        return all(ok(w) for w in words_needed)

    low = lemma.lower()
    if pos == "v" and low in SPECIAL_EXAMPLES and rank >= 120:
        return SPECIAL_EXAMPLES[low]

    candidates: list[tuple[list[str], str]] = []
    if pos == "v":
        candidates = [
            (["when", "i", "have", "time", "really", "like", "to", "with", "my", "friend"],
             f"When I have time, I really like to {lemma} with my friends."),
            (["can", "you", "help", "me", "this", "before", "we", "go", "home", "today"],
             f"Can you help me {lemma} this before we go home today?"),
            (["we", "need", "to", "together", "so", "everyone", "can", "see", "what", "happen"],
             f"We need to {lemma} together so everyone can see what happens."),
            (["every", "morning", "i", "try", "to", "for", "a", "few", "minute", "before", "work"],
             f"Every morning, I try to {lemma} for a few minutes before work."),
            (["we", "need", "to", "now"], f"We need to {lemma} now."),
            (["i", "want", "to", "today"], f"I want to {lemma} today."),
            (["i", "can"] if low != "can" else ["you", "do"], f"I can {lemma}." if low != "can" else f"You {lemma}."),
            (["you"], f"You {lemma}."),
        ]
    elif pos == "n":
        candidates = [
            (["last", "night", "my", "friend", "tell", "me", "a", "lot", "about", "this"],
             f"Last night, my friend told me a lot about this {lemma}."),
            (["do", "you", "know", "where", "i", "can", "find", "a", "good", "around", "here"],
             f"Do you know where I can find a good {lemma} around here?"),
            (["we", "talk", "about", "that", "for", "a", "long", "time", "at", "home"],
             f"We talked about that {lemma} for a long time at home."),
            (["i", "need", "to", "get", "a", "new", "because", "the", "old", "one", "be", "bad"],
             f"I need to get a new {lemma} because the old one is bad."),
            (["this", "be", "good"], f"This {lemma} is good."),
            (["i", "like", "the"], f"I like the {lemma}."),
            (["i", "have", "a"], f"I have a {lemma}."),
            (["i", "see", "the"], f"I see the {lemma}."),
            (["have"], f"Tom has 1 {lemma}."),
        ]
    elif pos == "j":
        candidates = [
            (["everyone", "here", "think", "that", "this", "place", "look", "really", "today"],
             f"Everyone here thinks that this place looks really {lemma} today."),
            (["it", "feel", "so", "when", "we", "spend", "time", "together", "at", "home"],
             f"It feels so {lemma} when we spend time together at home."),
            (["my", "friend", "say", "the", "whole", "thing", "be", "very"],
             f"My friend said the whole thing was very {lemma}."),
            (["this", "be", "very"], f"This is very {lemma}."),
            (["it", "be"], f"It is {lemma}."),
            (["be"], f"Tom is {lemma}."),
        ]
    elif pos == "r":
        candidates = [
            (["if", "we", "work", "can", "finish", "everything", "before", "night", "come"],
             f"If we work {lemma}, we can finish everything before night comes."),
            (["she", "speak", "very", "so", "everyone", "in", "the", "room", "can", "hear", "her"],
             f"She spoke very {lemma} so everyone in the room could hear her."),
            (["we", "do", "it"], f"We do it {lemma}."),
            (["i", "do", "it"], f"I do it {lemma}."),
        ]
    elif pos == "u":
        return f"{lemma.capitalize()}, Tom!"
    elif pos == "m":
        return f"I saw {lemma} people at the meeting today." if frame_ok(["i", "see", "people", "at", "the", "meeting", "today"]) else (f"Tom has {lemma}." if ok("have") else f"{lemma.capitalize()}!")

    valid_sentences = [sent for req, sent in candidates if frame_ok(req)]
    if valid_sentences:
        # Pick deterministically with variety across top rich frames
        rich = valid_sentences[:3]
        idx = int(hashlib.md5(word_id.encode("utf-8")).hexdigest(), 16) % len(rich)
        return rich[idx]

    if ok("it") and ok("be"):
        return f"It is {lemma}."
    return f"{lemma.capitalize()}."


def _fallback_chunks(lemma: str, pos: str) -> list[str]:
    """Generate simple baseline collocations/chunks."""
    if pos == "v":
        return [f"try to {lemma}", f"{lemma} together"]
    if pos == "n":
        return [f"a good {lemma}", f"about this {lemma}"]
    if pos == "j":
        return [f"really {lemma}", f"feel {lemma}"]
    if pos == "r":
        return [f"work {lemma}", f"speak {lemma}"]
    return [lemma]


def _llm_enrich_word(
    lemma: str,
    pos: str,
    rank: int,
    target_forms: set[str],
    rank_index: dict[str, int],
) -> tuple[str | None, str | None, list[str]]:
    """Try enriching via configured LLM with up to 3 constraint-checked retries."""
    system = (
        "You are an English-Vietnamese vocabulary author. "
        "Return strict JSON with keys: gloss_vi (short Vietnamese meaning), "
        "example (1 natural spoken American English sentence, 8-14 words, using ONLY simple high-frequency words), "
        "chunks (list of 2 short common collocations/chunks)."
    )
    extra_feedback = ""
    for _ in range(3):
        prompt = (
            f"Word: '{lemma}' (POS: {pos}, frequency rank: {rank}/5062).\n"
            f"Constraint: Every word in 'example' MUST be in the top {rank} most frequent words "
            f"(or be '{lemma}', a name like Tom/Mary, or a number)."
            f"{extra_feedback}"
        )
        raw = call_llm(prompt, system=system)
        if raw is None:
            return None, None, []
        parsed = parse_json_response(raw)
        if not parsed:
            continue
        gloss_vi = str(parsed.get("gloss_vi", "")).strip() or None
        example = str(parsed.get("example", "")).strip() or None
        chunks = [str(c).strip() for c in parsed.get("chunks", []) if str(c).strip()][:3]
        valid, violations = check_example_constraint(example, rank, target_forms, rank_index)
        if valid:
            return gloss_vi, example, chunks
        extra_feedback = f"\nPrevious attempt violated rank <= {rank} on: {violations}. Replace those with simpler words."

    return None, None, []


def enrich_lexicon(
    in_parquet: Path = IN_PARQUET,
    out_jsonl: Path = OUT_LEXICON,
    missing_csv: Path = MISSING_PRON_CSV,
    violations_csv: Path = VIOLATIONS_CSV,
    use_llm: bool = True,
) -> list[dict]:
    """Enrich all 5,062 words with IPA, phonemes, stress, syllables, gloss, example, chunks."""
    df = pd.read_parquet(in_parquet)
    rows = df.to_dict(orient="records")
    rank_index = build_rank_index(rows)
    cmu = cmudict.dict()
    vi_glosses, db_examples = _load_vi_glosses_from_db(rows)

    out_jsonl.parent.mkdir(parents=True, exist_ok=True)
    missing_csv.parent.mkdir(parents=True, exist_ok=True)

    enriched: list[dict] = []
    missing_pron: list[dict] = []
    violations_log: list[dict] = []

    for row in rows:
        word_id: str = row["id"]
        lemma: str = row["lemma"]
        pos: str = row["pos"]
        rank: int = int(row["rank"])
        freq: int = int(row["freq"])
        inflections: list[str] = list(row["inflections"])
        level: str = row["level"]
        flags: list[str] = list(row["flags"])

        phonemes = lookup_cmu(lemma, inflections, cmu)
        if phonemes:
            ipa, stress, syllables = arpabet_to_ipa(phonemes)
        else:
            phonemes = []
            ipa, stress, syllables = "", [], 0
            missing_pron.append({"id": word_id, "lemma": lemma, "pos": pos, "rank": rank, "level": level})

        target_forms = {lemma.lower(), *(inf.lower() for inf in inflections)}

        gloss_vi: str | None = None
        example: str | None = None
        chunks: list[str] = []

        if use_llm:
            gloss_vi, example, chunks = _llm_enrich_word(lemma, pos, rank, target_forms, rank_index)

        if not gloss_vi:
            gloss_vi = vi_glosses.get(word_id) or f"{lemma} {POS_VI_HINT.get(pos, '')}".strip()

        # Prefer authentic dictionary example if it passes Hard Rule 6
        natural_example: str | None = None
        cand_list = db_examples.get(word_id, [])
        if cand_list:
            natural_example = cand_list[0]
            if not example:
                for cand in cand_list:
                    valid, _ = check_example_constraint(cand, rank, target_forms, rank_index)
                    if valid:
                        example = cand
                        break

        if not example:
            candidate = _fallback_example(word_id, lemma, pos, rank, rank_index)
            valid, bad = check_example_constraint(candidate, rank, target_forms, rank_index)
            if valid:
                example = candidate
            else:
                example = None
                violations_log.append({"id": word_id, "rank": rank, "candidate": candidate, "violations": ",".join(bad)})

        if not chunks:
            chunks = _fallback_chunks(lemma, pos)

        enriched.append(
            {
                "id": word_id,
                "lemma": lemma,
                "pos": pos,
                "rank": rank,
                "freq": freq,
                "inflections": inflections,
                "level": level,
                "ipa": ipa,
                "phonemes": phonemes,
                "stress": stress,
                "syllables": syllables,
                "gloss_vi": gloss_vi,
                "example": example,
                "natural_example": natural_example or example,
                "chunks": chunks,
                "flags": flags,
                "reviewed": False,
            }
        )

    with out_jsonl.open("w", encoding="utf-8") as f:
        for item in enriched:
            f.write(json.dumps(item, ensure_ascii=False) + "\n")

    with missing_csv.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["id", "lemma", "pos", "rank", "level"])
        writer.writeheader()
        writer.writerows(missing_pron)

    with violations_csv.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["id", "rank", "candidate", "violations"])
        writer.writeheader()
        writer.writerows(violations_log)

    return enriched


def main() -> None:
    items = enrich_lexicon()
    l1 = [x for x in items if x["level"] == "L1"]
    l1_ipa = sum(1 for x in l1 if x["ipa"])
    l1_ex = sum(1 for x in l1 if x["example"])
    print(f"Enriched {len(items)} words -> {OUT_LEXICON}")
    print(f"L1 coverage: IPA={l1_ipa}/{len(l1)}, valid_example={l1_ex}/{len(l1)}")
    print(f"Missing CMUdict pronunciations logged to {MISSING_PRON_CSV}")


if __name__ == "__main__":
    main()
