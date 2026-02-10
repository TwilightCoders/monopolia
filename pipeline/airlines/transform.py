"""Transform raw BTS T-100 data or historical reference into observations.

Aggregates passengers by carrier+year, computes market share %, maps carrier
codes to canonical entity IDs, and handles the "Others" bucket.
"""

from pathlib import Path

import polars as pl

from airlines.entities import get_entity_by_code, ENTITIES
from airlines.historical_data import MARKET_SHARE
from common.models import Observation


def transform_from_csv(csv_paths: list[Path]) -> list[Observation]:
    """Transform raw T-100 CSVs into Observations."""
    if not csv_paths:
        return []

    frames = []
    for p in csv_paths:
        df = pl.read_csv(p, infer_schema_length=10000)
        # Normalize column names to lowercase
        df = df.rename({c: c.lower() for c in df.columns})
        frames.append(df)

    raw = pl.concat(frames)

    # Aggregate: sum passengers by carrier_code + year
    agg = (
        raw.group_by(["unique_carrier", "year"])
        .agg(pl.col("passengers").sum().alias("total_pax"))
        .sort(["year", "total_pax"], descending=[False, True])
    )

    # Compute share per year
    year_totals = agg.group_by("year").agg(
        pl.col("total_pax").sum().alias("year_total")
    )
    agg = agg.join(year_totals, on="year")
    agg = agg.with_columns(
        (pl.col("total_pax") / pl.col("year_total") * 100).alias("share_pct")
    )

    observations = []
    for row in agg.iter_rows(named=True):
        code = row["unique_carrier"]
        entity = get_entity_by_code(code)
        if entity and entity.id != "others":
            observations.append(Observation(
                entity_id=entity.id,
                year=row["year"],
                value=round(row["share_pct"], 2),
                metric="passenger_share",
            ))

    return observations


def transform_from_historical() -> list[Observation]:
    """Transform curated historical data into Observations."""
    observations = []
    entity_lookup = {
        alias: e.id
        for e in ENTITIES
        for alias in e.aliases[:1]  # First alias is the 2-letter code
        if e.id != "others"
    }

    for year, shares in sorted(MARKET_SHARE.items()):
        named_total = 0.0
        for code, share in shares.items():
            entity_id = entity_lookup.get(code)
            if entity_id:
                observations.append(Observation(
                    entity_id=entity_id,
                    year=year,
                    value=round(share, 2),
                    metric="passenger_share",
                ))
                named_total += share

        # Others bucket
        others_share = max(0, round(100 - named_total, 2))
        if others_share > 0:
            observations.append(Observation(
                entity_id="others",
                year=year,
                value=others_share,
                metric="passenger_share",
            ))

    return observations
