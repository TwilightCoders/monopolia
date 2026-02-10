"""Pydantic models matching monopolia.schema.json — single source of truth."""

from pydantic import BaseModel


class Entity(BaseModel):
    id: str
    name: str
    aliases: list[str]
    active_range: tuple[int, int]
    color: str | None = None


class Observation(BaseModel):
    entity_id: str
    year: int
    value: float
    metric: str


class Event(BaseModel):
    id: str
    year: int
    type: str  # "merger" | "regulation" | "shock" | "other"
    title: str
    description: str


class Merger(BaseModel):
    event_id: str
    year: int
    acquirer_id: str
    target_id: str
    acquirer_name: str
    target_name: str
    price: str | None = None
    notes: str | None = None


class IndustrySummary(BaseModel):
    id: str
    name: str
    description: str
    time_range: tuple[int, int]
    entity_count: int


class IndustryIndex(BaseModel):
    industries: list[IndustrySummary]
