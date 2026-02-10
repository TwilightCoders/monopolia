"""HTTP utilities for downloading and caching data files."""

import hashlib
from pathlib import Path

import httpx


RAW_DIR = Path(__file__).resolve().parent.parent / "output" / "raw"


def cache_path(url: str, suffix: str = "") -> Path:
    """Deterministic local path for a URL."""
    h = hashlib.sha256(url.encode()).hexdigest()[:16]
    name = f"{h}{suffix}"
    return RAW_DIR / name


def download(url: str, dest: Path, *, force: bool = False) -> Path:
    """Download a URL to dest, skipping if already cached."""
    if dest.exists() and not force:
        print(f"  cached: {dest.name}")
        return dest

    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"  downloading: {url}")

    with httpx.stream("GET", url, follow_redirects=True, timeout=120) as r:
        r.raise_for_status()
        with open(dest, "wb") as f:
            for chunk in r.iter_bytes(chunk_size=65536):
                f.write(chunk)

    print(f"  saved: {dest.name} ({dest.stat().st_size:,} bytes)")
    return dest
