"""ARPAbet (CMUdict) to General American IPA conversion utilities."""

from __future__ import annotations

import re

# Standard General American ARPAbet -> IPA mapping
ARPABET_TO_IPA: dict[str, str] = {
    "AA": "ɑ",
    "AE": "æ",
    "AH": "ʌ",
    "AH0": "ə",
    "AO": "ɔ",
    "AW": "aʊ",
    "AY": "aɪ",
    "B": "b",
    "CH": "tʃ",
    "D": "d",
    "DH": "ð",
    "EH": "ɛ",
    "ER": "ɝ",
    "ER0": "ɚ",
    "EY": "eɪ",
    "F": "f",
    "G": "ɡ",
    "HH": "h",
    "IH": "ɪ",
    "IY": "i",
    "JH": "dʒ",
    "K": "k",
    "L": "l",
    "M": "m",
    "N": "n",
    "NG": "ŋ",
    "OW": "oʊ",
    "OY": "ɔɪ",
    "P": "p",
    "R": "ɹ",
    "S": "s",
    "SH": "ʃ",
    "T": "t",
    "TH": "θ",
    "UH": "ʊ",
    "UW": "u",
    "V": "v",
    "W": "w",
    "Y": "j",
    "Z": "z",
    "ZH": "ʒ",
}

_STRESS_RE = re.compile(r"^([A-Z]+)([012])$")


def arpabet_to_ipa(phonemes: list[str]) -> tuple[str, list[int], int]:
    """Convert an ARPAbet phoneme list into (ipa_string, stress_list, syllable_count).

    Primary stress (1) inserts 'ˈ' and secondary stress (2) inserts 'ˌ'
    before the stressed vowel (simplified syllable-nucleus placement).
    """
    ipa_parts: list[str] = []
    stress: list[int] = []

    for token in phonemes:
        m = _STRESS_RE.match(token)
        if m:
            base, level_str = m.group(1), m.group(2)
            level = int(level_str)
            stress.append(level)
            ipa_symbol = ARPABET_TO_IPA.get(token) or ARPABET_TO_IPA.get(base, base.lower())
            if level == 1:
                ipa_parts.append("ˈ" + ipa_symbol)
            elif level == 2:
                ipa_parts.append("ˌ" + ipa_symbol)
            else:
                ipa_parts.append(ipa_symbol)
        else:
            ipa_parts.append(ARPABET_TO_IPA.get(token, token.lower()))

    return f"/{''.join(ipa_parts)}/", stress, len(stress)


def lookup_cmu(
    lemma: str,
    inflections: list[str],
    cmu_dict: dict[str, list[list[str]]],
) -> list[str] | None:
    """Look up ARPAbet phonemes in CMUdict, trying lemma, lowercase, and inflections."""
    candidates = [lemma.lower()]
    # Handle multi-word expressions by checking each word if needed, or exact hyphen/space strip
    cleaned = re.sub(r"[^a-z']", "", lemma.lower())
    if cleaned and cleaned not in candidates:
        candidates.append(cleaned)
    for inf in inflections:
        inf_low = inf.lower().strip()
        if inf_low and inf_low not in candidates:
            candidates.append(inf_low)

    for cand in candidates:
        if cand in cmu_dict and cmu_dict[cand]:
            return cmu_dict[cand][0]

    # Multi-word fallback: concatenate pronunciations of space-separated parts
    parts = [p for p in re.split(r"[\s-]+", lemma.lower()) if p]
    if len(parts) > 1:
        combined: list[str] = []
        for p in parts:
            p_clean = re.sub(r"[^a-z']", "", p)
            if p_clean in cmu_dict and cmu_dict[p_clean]:
                combined.extend(cmu_dict[p_clean][0])
            else:
                return None
        return combined

    return None
