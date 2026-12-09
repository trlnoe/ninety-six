"""Vocabulary constraint checker for example sentences (Hard Rule 6)."""

from __future__ import annotations

import re

_TOKEN_RE = re.compile(r"(?:[A-Za-z]\.){2,}|'?[A-Za-z]+(?:[-'][A-Za-z]+)*|\d+")

# Common contractions -> expanded tokens so contracted forms validate against base words
CONTRACTIONS: dict[str, list[str]] = {
    "i'm": ["i", "be"],
    "you're": ["you", "be"],
    "he's": ["he", "be"],
    "she's": ["she", "be"],
    "it's": ["it", "be"],
    "we're": ["we", "be"],
    "they're": ["they", "be"],
    "i've": ["i", "have"],
    "you've": ["you", "have"],
    "we've": ["we", "have"],
    "they've": ["they", "have"],
    "i'll": ["i", "will"],
    "you'll": ["you", "will"],
    "he'll": ["he", "will"],
    "she'll": ["she", "will"],
    "we'll": ["we", "will"],
    "they'll": ["they", "will"],
    "i'd": ["i", "would"],
    "you'd": ["you", "would"],
    "he'd": ["he", "would"],
    "she'd": ["she", "would"],
    "we'd": ["we", "would"],
    "they'd": ["they", "would"],
    "don't": ["do", "not"],
    "doesn't": ["do", "not"],
    "didn't": ["do", "not"],
    "isn't": ["be", "not"],
    "aren't": ["be", "not"],
    "wasn't": ["be", "not"],
    "weren't": ["be", "not"],
    "can't": ["can", "not"],
    "couldn't": ["could", "not"],
    "won't": ["will", "not"],
    "wouldn't": ["would", "not"],
    "shouldn't": ["should", "not"],
    "haven't": ["have", "not"],
    "hasn't": ["have", "not"],
    "hadn't": ["have", "not"],
    "let's": ["let", "us"],
    "that's": ["that", "be"],
    "what's": ["what", "be"],
    "there's": ["there", "be"],
    "here's": ["here", "be"],
}

ALLOWED_NAMES: set[str] = {
    "tom",
    "mary",
    "john",
    "anna",
    "nam",
    "lan",
    "minh",
    "linh",
    "vietnam",
    "hanoi",
    "saigon",
    "english",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
}


def build_rank_index(
    rows: list[dict],
) -> dict[str, int]:
    """Map every lowercase lemma and inflection to its lowest (most frequent) rank."""
    rank_index: dict[str, int] = {}
    for row in rows:
        rank = int(row["rank"])
        forms = [str(row["lemma"]).lower()] + [
            str(inf).lower() for inf in row.get("inflections", [])
        ]
        for form in forms:
            for part in re.split(r"[\s/]+", form.strip()):
                if not part:
                    continue
                if part not in rank_index or rank < rank_index[part]:
                    rank_index[part] = rank
    return rank_index


def check_example_constraint(
    example: str | None,
    target_rank: int,
    target_forms: set[str],
    rank_index: dict[str, int],
) -> tuple[bool, list[str]]:
    """Verify Hard Rule 6: every token in `example` has rank <= target_rank,
    or is the target word, a number, or a known proper name.

    Returns (is_valid, list_of_violating_tokens).
    """
    if not example or not example.strip():
        return False, ["<empty>"]

    tokens = _TOKEN_RE.findall(example)
    if not tokens:
        return False, ["<no_tokens>"]

    violations: list[str] = []
    target_lower = {f.lower() for f in target_forms}

    for tok in tokens:
        if tok.isdigit():
            continue
        low = tok.lower()
        if low in target_lower or low in ALLOWED_NAMES:
            continue

        expanded = CONTRACTIONS.get(low, [low])
        for sub in expanded:
            if sub in target_lower or sub in ALLOWED_NAMES:
                continue
            tok_rank = rank_index.get(sub)
            if tok_rank is None or tok_rank > target_rank:
                violations.append(tok)
                break

    return len(violations) == 0, violations
