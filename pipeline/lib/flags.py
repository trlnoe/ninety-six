"""The project's own word flags (sensitive, slang, offensive)."""

from __future__ import annotations

from pathlib import Path

FLAGS_PATH = Path(__file__).resolve().parent / "flags.txt"


def load_flags(path: Path = FLAGS_PATH) -> dict[str, list[str]]:
    """Load curated word flags from pipeline/lib/flags.txt."""
    flags_map: dict[str, list[str]] = {}
    if not path.exists():
        return flags_map
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) >= 2:
            word, flag = parts[0].strip().lower(), parts[1].strip()
            flags_map.setdefault(word, [])
            if flag not in flags_map[word]:
                flags_map[word].append(flag)
    return flags_map
