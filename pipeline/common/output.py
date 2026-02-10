"""Write validated models to JSON files."""

import json
from pathlib import Path

from .models import Entity, Observation, Event, Merger, IndustryIndex


def write_json(path: Path, data: list | dict) -> None:
    """Write data to a JSON file with consistent formatting."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w") as f:
        json.dump(data, f, indent=2)
        f.write("\n")


def write_industry(
    output_dir: Path,
    industry_id: str,
    entities: list[Entity],
    observations: list[Observation],
    events: list[Event],
    mergers: list[Merger],
) -> None:
    """Write all data files for a single industry."""
    d = output_dir / industry_id
    d.mkdir(parents=True, exist_ok=True)

    write_json(d / "entities.json", [e.model_dump() for e in entities])
    write_json(d / "observations.json", [o.model_dump() for o in observations])
    write_json(d / "events.json", [e.model_dump() for e in events])
    write_json(d / "mergers.json", [m.model_dump() for m in mergers])


def write_index(output_dir: Path, index: IndustryIndex) -> None:
    """Write the top-level industries.json."""
    write_json(output_dir / "industries.json", index.model_dump())
