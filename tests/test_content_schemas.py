"""Validate clustered units, YAML schemas, and 5,062-word preservation across clustering."""

from __future__ import annotations

import json
from pathlib import Path

import jsonschema
import yaml

ROOT = Path(__file__).resolve().parent.parent
CLUSTERS_PATH = ROOT / "data" / "processed" / "clusters.json"
UNITS_DIR = ROOT / "content" / "units"
SCHEMAS_DIR = ROOT / "content" / "schemas"


def test_clusters_preserve_all_5062_words() -> None:
    clusters = json.loads(CLUSTERS_PATH.read_text(encoding="utf-8"))
    all_ids = [wid for u in clusters["units"] for wid in u["word_ids"]]
    assert len(all_ids) == 5062
    assert len(set(all_ids)) == 5062


def test_unit_yaml_and_drills_validate_against_schemas() -> None:
    unit_schema = json.loads((SCHEMAS_DIR / "unit.schema.json").read_text(encoding="utf-8"))
    drills_schema = json.loads((SCHEMAS_DIR / "drills.schema.json").read_text(encoding="utf-8"))
    resources_schema = json.loads((SCHEMAS_DIR / "resources.schema.json").read_text(encoding="utf-8"))

    unit_dirs = sorted([d for d in UNITS_DIR.iterdir() if d.is_dir()])
    assert len(unit_dirs) >= 10

    for u_dir in unit_dirs[:25]:
        unit = yaml.safe_load((u_dir / "unit.yaml").read_text(encoding="utf-8"))
        drills = yaml.safe_load((u_dir / "drills.yaml").read_text(encoding="utf-8"))
        resources = yaml.safe_load((u_dir / "resources.yaml").read_text(encoding="utf-8"))

        jsonschema.validate(unit, unit_schema)
        jsonschema.validate(drills, drills_schema)
        jsonschema.validate(resources, resources_schema)
        assert unit["reviewed"] is False
        assert len(drills) >= 6
