PYTHON ?= /workspace/binhtlh/miniconda3/envs/ninety-six/bin/python
PYTEST ?= $(PYTHON) -m pytest
RUFF ?= /workspace/binhtlh/miniconda3/envs/ninety-six/bin/ruff

.PHONY: clean enrich cluster lessons check-lessons units drills export test lint all

clean:
	$(PYTHON) -m pipeline.01_clean

enrich:
	$(PYTHON) -m pipeline.02_enrich

cluster:
	$(PYTHON) -m pipeline.04_cluster

# Draft missing lessons with the configured LLM (only passing lessons are written).
# e.g. make lessons ARGS="--level L1 --limit 5"
lessons:
	$(PYTHON) -m pipeline.06_author_lessons $(ARGS)

check-lessons:
	$(PYTHON) -m pipeline.check_lessons

units:
	$(PYTHON) -m pipeline.05_build_units

drills:
	$(PYTHON) -m pipeline.07_generate_drills

export:
	$(PYTHON) -m pipeline.09_export

test:
	$(PYTEST) -v

lint:
	$(RUFF) check pipeline tests

all: clean enrich cluster check-lessons units drills export test
