"""Quality gate for authored lessons (content/lessons/<unit-id>.yaml).

An authored lesson is the human- or machine-written teaching script for one unit:
corrected glosses, a natural example per word, realistic dialogues, speaking
missions and real-world resources with tasks. `check_lesson` returns a list of
human-readable problems; an empty list means the lesson passes the gate.

Rules enforced (see docs/decisions.md, 2026-12-07 "Authored lessons"):
- Every unit word has gloss_vi, a natural example containing the word, and example_vi.
- Every unit word appears in at least one dialogue line (offensive words may be
  exempted with `dialogue_exempt: true`, but then need a `note_vi`).
- Dialogues are 6–16 lines, every line has a Vietnamese translation.
- Vocabulary budget: every token in examples and dialogues is a unit word, a name,
  a number, a listed `extra_vocab` item, or ranked within the level's budget.
- >= 3 speaking missions, >= 3 resources each with an http(s) URL and a task.
- Machine content is never marked reviewed (Hard Rule 5 is enforced by tests).
"""

from __future__ import annotations

import re
from typing import Any

from pipeline.lib.constraints import _TOKEN_RE, ALLOWED_NAMES, CONTRACTIONS

# Highest frequency rank a learner is assumed to handle at each level.
LEVEL_BUDGET: dict[str, int] = {"L1": 2000, "L2": 3500, "L3": 5062}

# Markers left behind by the old template generator; their presence means the
# lesson was not really written.
TEMPLATE_MARKERS = ("Từ trọng tâm:", "{", "}", "TODO", "lorem")

RESOURCE_KINDS = {"video", "article", "podcast", "search", "pronunciation"}

# Proper nouns any lesson may use without declaring them.
COMMON_PROPER = {
    "january", "february", "march", "april", "june", "july", "august",
    "september", "october", "november", "december", "christmas",
    "america", "american", "chicago", "new", "york", "vietnamese",
}

# Contraction suffixes -> the word they stand for.
SUFFIX_WORDS = {"ll": "will", "d": "would", "re": "be", "ve": "have", "m": "be", "s": "be"}

EXTRA_ALLOWED = {
    # Very common function forms / possessives the frequency list stores oddly.
    "'s", "s", "ok", "okay", "mr", "mrs", "ms", "dr", "tv", "am", "pm",
    "us", "u", "t", "d", "ll", "re", "ve", "m",
}


def word_forms(word: dict) -> set[str]:
    """Lowercase surface forms of a lexicon entry (lemma + inflections)."""
    forms = {str(word["lemma"]).lower()}
    forms.update(str(i).lower() for i in word.get("inflections", []))
    return forms


def _tokens(text: str) -> list[str]:
    return [t.lower() for t in _TOKEN_RE.findall(text or "")]


def _expanded(tokens: list[str]) -> list[str]:
    out: list[str] = []
    for tok in tokens:
        # Normalise curly apostrophes and possessive 's ("Jake's" -> "jake").
        tok = tok.replace("’", "'")
        if tok in CONTRACTIONS:
            out.extend(CONTRACTIONS[tok])
            continue
        if tok.endswith("'s"):
            out.append(tok[:-2])
            continue
        if tok.endswith("n't"):
            out.extend([tok[:-3], "not"])
            continue
        if "'" in tok:
            head, _, tail = tok.partition("'")
            out.extend([head, SUFFIX_WORDS.get(tail, tail)])
            continue
        out.append(tok)
    return out


# Story characters whose name is also an English word. A capitalised "Boy" in a line is
# the main character, so it never counts as using boy|n. Role names such as "Mom" or
# "Waiter" are not listed: in dialogue they are the word itself.
CHARACTER_NAMES = {"Boy"}


def strip_names(text: str, names: set[str]) -> str:
    """Remove capitalised character names ("Boy", "Boy's") so a name never counts as the word."""
    for name in names:
        text = re.sub(rf"\b{re.escape(name)}(?:['’]s)?\b", " ", text)
    return text


def text_mentions(text: str, forms: set[str], names: set[str] | None = None) -> bool:
    """True if any form occurs in text as a whole token (or as a multi-word phrase).

    Capitalised occurrences of `names` (CHARACTER_NAMES) are ignored, so a character
    called "Boy" does not count as teaching the word boy|n.
    """
    low = strip_names(text or "", names or set()).lower().replace("’", "'")
    raw = _tokens(low)
    toks = set(raw) | set(_expanded(raw))
    # Parts of hyphenated words ("non-stop" mentions "non") and the clitic "'s" ("Jake's").
    toks |= {part for t in raw if "-" in t for part in t.split("-") if part}
    if any(t.endswith("'s") for t in raw):
        toks.add("'s")
    for f in forms:
        if " " in f or "-" in f:
            if re.search(rf"(?<![a-z]){re.escape(f)}(?![a-z])", low):
                return True
        elif f in toks:
            return True
    return False


def budget_violations(
    text: str,
    budget: int,
    rank_index: dict[str, int],
    allowed: set[str],
) -> list[str]:
    """Tokens in text that are outside the vocabulary budget."""
    bad: list[str] = []
    for tok in _expanded(_tokens(text)):
        if (
            not tok
            or tok.isdigit()
            or len(tok) == 1
            or tok in allowed
            or tok in ALLOWED_NAMES
            or tok in EXTRA_ALLOWED
            or tok in COMMON_PROPER
        ):
            continue
        parts = [tok] if tok in rank_index or "-" not in tok else tok.split("-")
        for part in parts:
            if part in allowed or part in EXTRA_ALLOWED:
                continue
            rank = rank_index.get(part)
            if rank is None or rank > budget:
                bad.append(tok)
                break
    return bad


def check_lesson(
    lesson: dict[str, Any],
    unit: dict[str, Any],
    lexicon: dict[str, dict],
    rank_index: dict[str, int],
) -> list[str]:
    """Return a list of problems; empty means the lesson passes."""
    problems: list[str] = []
    uid = unit["id"]

    if lesson.get("unit") != uid:
        problems.append(f"lesson.unit={lesson.get('unit')!r} does not match {uid}")
    if lesson.get("reviewed") is not False:
        problems.append("reviewed must be false for machine/draft content (Hard Rule 5)")
    for key in ("title_vi", "title_en", "intro_vi"):
        if not str(lesson.get(key) or "").strip():
            problems.append(f"missing {key}")

    unit_ids: list[str] = list(dict.fromkeys(unit["words"]))
    words_block: dict[str, dict] = lesson.get("words") or {}

    extra_vocab = lesson.get("extra_vocab") or {}
    # Characters and other proper nouns (places, brands) the lesson declares.
    allowed: set[str] = set()
    for name in [*(lesson.get("cast") or []), *(lesson.get("names") or [])]:
        allowed |= set(_tokens(str(name)))
    for wid in unit_ids:
        if wid in lexicon:
            allowed |= word_forms(lexicon[wid])
    for term in extra_vocab:
        allowed |= {t for t in _expanded(_tokens(str(term)))}

    budget = LEVEL_BUDGET.get(unit.get("level", "L3"), 5062)

    # --- per-word teaching data ---------------------------------------------
    extra_ids = set(words_block) - set(unit_ids)
    if extra_ids:
        problems.append(f"words block has ids not in unit: {sorted(extra_ids)}")

    for wid in unit_ids:
        entry = words_block.get(wid)
        if not entry:
            problems.append(f"{wid}: no entry in words block")
            continue
        lex = lexicon.get(wid)
        if lex is None:
            problems.append(f"{wid}: unknown lexicon id")
            continue
        for key in ("gloss_vi", "example", "example_vi"):
            val = str(entry.get(key) or "").strip()
            if not val:
                problems.append(f"{wid}: missing {key}")
            elif any(m in val for m in TEMPLATE_MARKERS):
                problems.append(f"{wid}: {key} contains template marker")
        example = str(entry.get("example") or "")
        if example and not text_mentions(example, word_forms(lex), CHARACTER_NAMES):
            problems.append(f"{wid}: example does not contain the word: {example!r}")
        if example and not (4 <= len(_tokens(example)) <= 20):
            problems.append(f"{wid}: example should be 4–20 words: {example!r}")
        bad = budget_violations(example, budget, rank_index, allowed)
        if bad:
            problems.append(f"{wid}: example uses out-of-budget words {sorted(set(bad))}")
        # Accepted Answers: other right wordings of the Model Sentence (Sentence Battle).
        accepted = entry.get("accepted") or []
        if not isinstance(accepted, list) or not all(isinstance(a, str) for a in accepted):
            problems.append(f"{wid}: accepted must be a list of sentences")
            accepted = []
        for answer in accepted:
            if not text_mentions(answer, word_forms(lex), CHARACTER_NAMES):
                problems.append(f"{wid}: accepted answer does not contain the word: {answer!r}")
            if not (4 <= len(_tokens(answer)) <= 20):
                problems.append(f"{wid}: accepted answer should be 4–20 words: {answer!r}")
            if answer.strip() == example.strip():
                problems.append(f"{wid}: accepted answer repeats the Model Sentence: {answer!r}")
            bad = budget_violations(answer, budget, rank_index, allowed)
            if bad:
                problems.append(
                    f"{wid}: accepted answer uses out-of-budget words {sorted(set(bad))}"
                )
        chunks = entry.get("chunks") or []
        if not chunks:
            problems.append(f"{wid}: needs >= 1 chunk/collocation")
        if entry.get("dialogue_exempt"):
            if "offensive" not in (lex.get("flags") or []):
                problems.append(f"{wid}: dialogue_exempt only allowed for offensive words")
            if not str(entry.get("note_vi") or "").strip():
                problems.append(f"{wid}: dialogue_exempt words need a note_vi usage warning")

    # --- dialogues --------------------------------------------------------------
    dialogues = lesson.get("dialogues") or []
    if not (1 <= len(dialogues) <= 4):
        problems.append(f"need 1–4 dialogues, got {len(dialogues)}")
    all_lines: list[str] = []
    for d_idx, d in enumerate(dialogues, 1):
        for key in ("title_vi", "situation_vi"):
            if not str(d.get(key) or "").strip():
                problems.append(f"dialogue {d_idx}: missing {key}")
        lines = d.get("lines") or []
        if not (6 <= len(lines) <= 16):
            problems.append(f"dialogue {d_idx}: needs 6–16 lines, got {len(lines)}")
        speakers = {ln.get("speaker") for ln in lines}
        if len(speakers) < 2:
            problems.append(f"dialogue {d_idx}: needs at least 2 speakers")
        for l_idx, ln in enumerate(lines, 1):
            en = str(ln.get("en") or "").strip()
            vi = str(ln.get("vi") or "").strip()
            if not en or not vi:
                problems.append(f"dialogue {d_idx} line {l_idx}: needs en and vi")
                continue
            if any(m in en for m in TEMPLATE_MARKERS) or any(m in vi for m in TEMPLATE_MARKERS):
                problems.append(f"dialogue {d_idx} line {l_idx}: template marker")
            if len(_tokens(en)) > 28:
                problems.append(f"dialogue {d_idx} line {l_idx}: too long to say in one breath")
            bad = budget_violations(en, budget, rank_index, allowed)
            if bad:
                problems.append(
                    f"dialogue {d_idx} line {l_idx}: out-of-budget words {sorted(set(bad))} "
                    "(simplify, or list them in extra_vocab with a Vietnamese gloss)"
                )
            all_lines.append(en)
    if len(all_lines) != len(set(all_lines)):
        problems.append("duplicate dialogue lines")

    dialogue_text = "\n".join(all_lines)
    for wid in unit_ids:
        lex = lexicon.get(wid)
        entry = words_block.get(wid) or {}
        if lex is None or entry.get("dialogue_exempt"):
            continue
        if not text_mentions(dialogue_text, word_forms(lex), CHARACTER_NAMES):
            problems.append(f"{wid}: not used in any dialogue line")

    # --- missions & resources -------------------------------------------------
    missions = lesson.get("missions") or []
    if len(missions) < 3:
        problems.append(f"need >= 3 speaking missions, got {len(missions)}")
    for m_idx, m in enumerate(missions, 1):
        if not str(m.get("prompt_vi") or "").strip() or not str(m.get("prompt_en") or "").strip():
            problems.append(f"mission {m_idx}: needs prompt_vi and prompt_en")
        targets = m.get("targets") or []
        if len(targets) < 2 or any(t not in unit_ids for t in targets):
            problems.append(f"mission {m_idx}: needs >= 2 targets, all from this unit")
        if not str(m.get("sample") or "").strip():
            problems.append(f"mission {m_idx}: needs a sample answer")

    resources = lesson.get("resources") or []
    if len(resources) < 3:
        problems.append(f"need >= 3 resources, got {len(resources)}")
    for r_idx, r in enumerate(resources, 1):
        url = str(r.get("url") or "")
        if not url.startswith(("https://", "http://")):
            problems.append(f"resource {r_idx}: bad url {url!r}")
        if r.get("kind") not in RESOURCE_KINDS:
            problems.append(f"resource {r_idx}: kind must be one of {sorted(RESOURCE_KINDS)}")
        if not str(r.get("task_vi") or "").strip():
            problems.append(f"resource {r_idx}: needs task_vi (what the learner does with it)")

    for term, gloss in extra_vocab.items():
        if not str(gloss or "").strip():
            problems.append(f"extra_vocab {term!r}: needs a Vietnamese gloss")

    return problems
