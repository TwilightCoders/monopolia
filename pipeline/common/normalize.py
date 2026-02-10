"""Shared normalization utilities for pipeline transforms."""


def normalize_carrier_name(name: str) -> str:
    """Clean up BTS carrier names for display."""
    name = name.strip()
    # Remove common suffixes
    for suffix in [" Inc.", " Inc", " Co.", " LLC", " Corp.", " Corp", " Ltd."]:
        if name.endswith(suffix):
            name = name[: -len(suffix)]
    return name.strip()
