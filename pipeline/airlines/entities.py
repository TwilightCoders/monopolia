"""Canonical airline entities with BTS carrier code aliases and active ranges.

Active ranges represent when the carrier operated independently.
After a merger, the target's range ends at the merger year.
"""

from common.models import Entity

# Palette: saturated colors that read well on dark backgrounds
ENTITIES: list[Entity] = [
    Entity(
        id="delta",
        name="Delta Air Lines",
        aliases=["DL", "Delta Air Lines Inc."],
        active_range=(1990, 2025),
        color="#e04040",
    ),
    Entity(
        id="united",
        name="United Airlines",
        aliases=["UA", "United Air Lines Inc."],
        active_range=(1990, 2025),
        color="#3090f0",
    ),
    Entity(
        id="american",
        name="American Airlines",
        aliases=["AA", "American Airlines Inc."],
        active_range=(1990, 2025),
        color="#f0a030",
    ),
    Entity(
        id="southwest",
        name="Southwest Airlines",
        aliases=["WN", "Southwest Airlines Co."],
        active_range=(1990, 2025),
        color="#30c060",
    ),
    Entity(
        id="usairways",
        name="US Airways",
        aliases=["US", "US Airways Inc.", "USAir Inc."],
        active_range=(1990, 2013),
        color="#c070e0",
    ),
    Entity(
        id="northwest",
        name="Northwest Airlines",
        aliases=["NW", "Northwest Airlines Inc."],
        active_range=(1990, 2008),
        color="#e07070",
    ),
    Entity(
        id="continental",
        name="Continental Airlines",
        aliases=["CO", "Continental Air Lines Inc."],
        active_range=(1990, 2010),
        color="#70b0e0",
    ),
    Entity(
        id="twa",
        name="Trans World Airlines",
        aliases=["TW", "Trans World Airways LLC", "Trans World Airways Inc."],
        active_range=(1990, 2001),
        color="#e0c050",
    ),
    Entity(
        id="america_west",
        name="America West Airlines",
        aliases=["HP", "America West Airlines Inc."],
        active_range=(1990, 2005),
        color="#80d0d0",
    ),
    Entity(
        id="jetblue",
        name="JetBlue Airways",
        aliases=["B6", "JetBlue Airways"],
        active_range=(2000, 2025),
        color="#5050e0",
    ),
    Entity(
        id="airtran",
        name="AirTran Airways",
        aliases=["FL", "AirTran Airways Corporation"],
        active_range=(1994, 2014),
        color="#e09050",
    ),
    Entity(
        id="spirit",
        name="Spirit Airlines",
        aliases=["NK", "Spirit Air Lines"],
        active_range=(1992, 2024),
        color="#e0e040",
    ),
    Entity(
        id="frontier",
        name="Frontier Airlines",
        aliases=["F9", "Frontier Airlines Inc."],
        active_range=(1994, 2025),
        color="#40b080",
    ),
    Entity(
        id="alaska",
        name="Alaska Airlines",
        aliases=["AS", "Alaska Airlines Inc."],
        active_range=(1990, 2025),
        color="#20a0a0",
    ),
    Entity(
        id="virgin_america",
        name="Virgin America",
        aliases=["VX", "Virgin America Inc."],
        active_range=(2007, 2018),
        color="#d040a0",
    ),
    Entity(
        id="others",
        name="Others",
        aliases=[],
        active_range=(1990, 2025),
        color="#606080",
    ),
]


def get_entity_by_alias(alias: str) -> Entity | None:
    """Look up an entity by any of its aliases (case-insensitive)."""
    alias_lower = alias.lower().strip()
    for entity in ENTITIES:
        for a in entity.aliases:
            if a.lower() == alias_lower:
                return entity
    return None


def get_entity_by_code(code: str) -> Entity | None:
    """Look up an entity by its 2-letter IATA carrier code."""
    code = code.strip().upper()
    for entity in ENTITIES:
        if entity.aliases and entity.aliases[0] == code:
            return entity
    return None
