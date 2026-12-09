"""Step 01: Clean raw Frequency_List.xlsx into data/interim/words.parquet."""

from __future__ import annotations

from pathlib import Path

import openpyxl
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW_XLSX = ROOT / "data" / "raw" / "Frequency_List.xlsx"
SHEET_NAME = "The List - Frequency List"
FLAGS_PATH = ROOT / "pipeline" / "lib" / "flags.txt"
OUT_PARQUET = ROOT / "data" / "interim" / "words.parquet"

EXPECTED_COUNT = 5062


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


def assign_level(rank: int) -> str:
    """Assign L1 (1-1000), L2 (1001-2500), or L3 (2501-5062)."""
    if rank <= 1000:
        return "L1"
    if rank <= 2500:
        return "L2"
    return "L3"


def clean_frequency_list(
    xlsx_path: Path = RAW_XLSX,
    out_path: Path = OUT_PARQUET,
) -> pd.DataFrame:
    """Read Frequency_List.xlsx, normalize columns, assign rank/level/flags, and save parquet."""
    if not xlsx_path.exists():
        raise FileNotFoundError(
            f"Missing raw input file: {xlsx_path}. See data/raw/README.md for instructions."
        )

    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    if SHEET_NAME not in wb.sheetnames:
        raise ValueError(f"Sheet '{SHEET_NAME}' not found in {xlsx_path}. Found: {wb.sheetnames}")

    ws = wb[SHEET_NAME]
    rows_iter = ws.iter_rows(values_only=True)

    # Row 1: title, Row 2: header
    next(rows_iter)
    header = [str(c).strip() if c is not None else "" for c in next(rows_iter)]
    col_idx = {name: i for i, name in enumerate(header)}
    required = ["LEMMA|POS", "LEMMA", "POS", "FREQUENCY", "INFLECTIONS"]
    for col in required:
        if col not in col_idx:
            raise ValueError(f"Missing expected column '{col}' in header: {header}")

    flags_map = load_flags()
    records: list[dict] = []

    for row in rows_iter:
        freq_val = row[col_idx["FREQUENCY"]]
        if freq_val is None or str(freq_val).strip() == "":
            continue

        word_id = str(row[col_idx["LEMMA|POS"]]).strip()
        lemma = str(row[col_idx["LEMMA"]]).strip()
        pos = str(row[col_idx["POS"]]).strip()
        freq = int(float(freq_val))

        raw_inf = row[col_idx["INFLECTIONS"]]
        if raw_inf is not None and str(raw_inf).strip():
            inflections = [p.strip() for p in str(raw_inf).split(",") if p.strip()]
        else:
            inflections = [lemma]

        rank = len(records) + 1
        word_flags = flags_map.get(lemma.lower(), [])

        records.append(
            {
                "id": word_id,
                "lemma": lemma,
                "pos": pos,
                "rank": rank,
                "freq": freq,
                "inflections": inflections,
                "level": assign_level(rank),
                "flags": word_flags,
            }
        )

    wb.close()

    df = pd.DataFrame(records)
    assert len(df) == EXPECTED_COUNT, f"Expected {EXPECTED_COUNT} rows, got {len(df)}"
    assert df["id"].is_unique, "Duplicate lemma|pos IDs found!"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(out_path, index=False)
    return df


def main() -> None:
    df = clean_frequency_list()
    print(f"Cleaned {len(df)} rows -> {OUT_PARQUET}")
    print(df["level"].value_counts().sort_index().to_dict())


if __name__ == "__main__":
    main()
