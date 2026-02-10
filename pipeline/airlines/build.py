"""Build airlines dataset: fetch → transform → validate → write JSON.

Usage:
    cd pipeline
    python -m airlines.build [--fetch]

Without --fetch, uses curated historical data (fast, reliable).
With --fetch, attempts BTS T-100 download first, falls back to historical.
"""

import sys
from pathlib import Path

from airlines.entities import ENTITIES
from airlines.mergers import EVENTS, MERGERS
from airlines.fetch_t100 import fetch_all, parse_t100_csv
from airlines.transform import transform_from_csv, transform_from_historical
from common.models import IndustryIndex, IndustrySummary
from common.output import write_industry, write_index


OUTPUT_DIR = Path(__file__).resolve().parent.parent.parent / "app" / "public" / "data"


def validate(observations: list) -> None:
    """Spot-check: shares should sum to ~100% per year."""
    from collections import defaultdict
    by_year: dict[int, float] = defaultdict(float)
    for obs in observations:
        by_year[obs.year] += obs.value

    print("\nValidation — share sums per year:")
    for year in sorted(by_year):
        total = by_year[year]
        flag = " ⚠" if abs(total - 100) > 5 else ""
        print(f"  {year}: {total:.1f}%{flag}")


def build(use_fetch: bool = False) -> None:
    """Run the full pipeline."""
    print("=" * 60)
    print("Building airlines dataset")
    print("=" * 60)

    observations = []

    if use_fetch:
        print("\nStep 1: Fetching BTS T-100 data...")
        csv_paths = fetch_all(start=1990, end=2024)
        if csv_paths:
            print(f"\nStep 2: Transforming {len(csv_paths)} CSV files...")
            rows = []
            for p in csv_paths:
                rows.extend(parse_t100_csv(p))
            if rows:
                # Would need to aggregate and convert, but for now
                # the CSV transform handles this
                observations = transform_from_csv(csv_paths)

    if not observations:
        print("\nUsing curated historical market share data...")
        observations = transform_from_historical()

    print(f"\n{len(observations)} observations generated")
    print(f"{len(ENTITIES)} entities")
    print(f"{len(EVENTS)} events ({len(MERGERS)} mergers)")

    validate(observations)

    # Determine time range from observations
    years = [o.year for o in observations]
    time_range = (min(years), max(years))

    # Write JSON files
    print(f"\nWriting to {OUTPUT_DIR / 'airlines'}...")
    write_industry(
        OUTPUT_DIR,
        "airlines",
        ENTITIES,
        observations,
        EVENTS,
        MERGERS,
    )

    # Write industries index
    active_entities = [e for e in ENTITIES if e.id != "others"]
    index = IndustryIndex(industries=[
        IndustrySummary(
            id="airlines",
            name="Airlines",
            description="U.S. domestic airline passenger market share, 1990-present. "
                        "Source: BTS T-100 Domestic Market.",
            time_range=time_range,
            entity_count=len(active_entities),
        )
    ])
    write_index(OUTPUT_DIR, index)

    print("\nDone.")


if __name__ == "__main__":
    use_fetch = "--fetch" in sys.argv
    build(use_fetch=use_fetch)
