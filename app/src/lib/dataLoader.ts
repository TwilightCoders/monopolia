import type {
  IndustryIndex,
  Entity,
  Observation,
  Event,
  Merger,
  IndustryData,
} from "@/types/data";

const BASE = `${import.meta.env.BASE_URL}data`;

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/${path}`);
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return res.json();
}

export async function loadIndustryIndex(): Promise<IndustryIndex> {
  return fetchJson<IndustryIndex>("industries.json");
}

export async function loadIndustryData(
  industryId: string,
): Promise<IndustryData> {
  const [entities, observations, events, mergers] = await Promise.all([
    fetchJson<Entity[]>(`${industryId}/entities.json`),
    fetchJson<Observation[]>(`${industryId}/observations.json`),
    fetchJson<Event[]>(`${industryId}/events.json`),
    fetchJson<Merger[]>(`${industryId}/mergers.json`),
  ]);
  return { entities, observations, events, mergers };
}
