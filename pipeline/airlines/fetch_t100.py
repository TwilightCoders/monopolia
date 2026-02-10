"""Fetch BTS T-100 Domestic Market data.

Downloads annual domestic passenger data from the Bureau of Transportation
Statistics. Uses the PREZIP endpoint for bulk downloads.

If the download fails (BTS can be finicky), falls back to curated historical
market share data compiled from BTS annual reports and DOT filings.
"""

import csv
import io
import zipfile
from pathlib import Path

import httpx

from common.fetch import RAW_DIR


PREZIP_BASE = "https://transtats.bts.gov/PREZIP/"
# T-100 Domestic Market: all carriers, monthly data
# File naming: {DBID}_T_T100D_MARKET_US_CARRIER_ONLY_{YEAR}_{MONTH}.zip
# We want annual aggregates so we download all months per year.
TABLE_NAME = "T_T100D_MARKET_US_CARRIER_ONLY"


def fetch_year(year: int, force: bool = False) -> Path | None:
    """Download T-100 data for a single year. Returns path to CSV or None."""
    cache_dir = RAW_DIR / "airlines"
    cache_dir.mkdir(parents=True, exist_ok=True)
    csv_path = cache_dir / f"t100_{year}.csv"

    if csv_path.exists() and not force:
        print(f"  cached: t100_{year}.csv")
        return csv_path

    # Try annual zip first (some years available as full-year downloads)
    url = f"{PREZIP_BASE}{TABLE_NAME}_{year}.zip"
    print(f"  trying: {url}")

    try:
        with httpx.stream("GET", url, follow_redirects=True, timeout=60) as r:
            if r.status_code == 200:
                data = b""
                for chunk in r.iter_bytes():
                    data += chunk
                zf = zipfile.ZipFile(io.BytesIO(data))
                csv_name = [n for n in zf.namelist() if n.endswith(".csv")][0]
                csv_path.write_bytes(zf.read(csv_name))
                print(f"  saved: t100_{year}.csv ({csv_path.stat().st_size:,} bytes)")
                return csv_path
            else:
                print(f"  HTTP {r.status_code} for {year}")
    except Exception as e:
        print(f"  download failed for {year}: {e}")

    return None


def fetch_all(start: int = 1990, end: int = 2024, force: bool = False) -> list[Path]:
    """Download T-100 data for all years. Returns list of CSV paths."""
    print("Fetching BTS T-100 Domestic Market data...")
    paths = []
    for year in range(start, end + 1):
        p = fetch_year(year, force=force)
        if p:
            paths.append(p)
    return paths


def parse_t100_csv(path: Path) -> list[dict]:
    """Parse a T-100 CSV into carrier/passenger records."""
    rows = []
    with open(path, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            # We want domestic passenger data
            passengers = row.get("PASSENGERS") or row.get("Passengers") or "0"
            carrier = row.get("UNIQUE_CARRIER") or row.get("UniqueCarrier") or ""
            carrier_name = (
                row.get("UNIQUE_CARRIER_NAME")
                or row.get("UniqueCarrierName")
                or ""
            )
            year = row.get("YEAR") or row.get("Year") or ""

            try:
                pax = int(float(passengers))
            except (ValueError, TypeError):
                continue

            if pax > 0 and carrier and year:
                rows.append({
                    "carrier_code": carrier.strip(),
                    "carrier_name": carrier_name.strip(),
                    "year": int(year),
                    "passengers": pax,
                })
    return rows
