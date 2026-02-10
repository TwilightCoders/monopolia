import type { Observation, Entity } from "@/types/data";

/** Group observations by entity, indexed by year for fast lookup. */
export function indexByEntity(
  observations: Observation[],
): Map<string, Map<number, number>> {
  const index = new Map<string, Map<number, number>>();
  for (const obs of observations) {
    if (!index.has(obs.entity_id)) {
      index.set(obs.entity_id, new Map());
    }
    index.get(obs.entity_id)!.set(obs.year, obs.value);
  }
  return index;
}

/** Interpolate a value for an entity at a fractional year. */
export function interpolateValue(
  yearMap: Map<number, number>,
  year: number,
): number | null {
  const floorYear = Math.floor(year);
  const ceilYear = Math.ceil(year);

  const floorVal = yearMap.get(floorYear);
  const ceilVal = yearMap.get(ceilYear);

  if (floorVal == null && ceilVal == null) return null;
  if (floorVal == null) return ceilVal!;
  if (ceilVal == null) return floorVal;
  if (floorYear === ceilYear) return floorVal;

  const t = year - floorYear;
  return floorVal + (ceilVal - floorVal) * t;
}

export interface EntitySnapshot {
  entityId: string;
  name: string;
  value: number;
  color: string;
  isActive: boolean;
  isFadingIn: boolean;
  isFadingOut: boolean;
}

/**
 * Compute a snapshot of all entities at a given (fractional) year.
 * Handles fade-in/fade-out at entity active range boundaries.
 */
export function getSnapshot(
  entities: Entity[],
  entityIndex: Map<string, Map<number, number>>,
  year: number,
): EntitySnapshot[] {
  const snapshots: EntitySnapshot[] = [];

  for (const entity of entities) {
    const [start, end] = entity.active_range;
    const yearMap = entityIndex.get(entity.id);
    if (!yearMap) continue;

    const value = interpolateValue(yearMap, year);
    if (value == null || value <= 0) continue;

    const isActive = year >= start && year <= end;
    const isFadingIn = year >= start - 0.5 && year < start;
    const isFadingOut = year > end && year <= end + 1;

    if (!isActive && !isFadingIn && !isFadingOut) continue;

    snapshots.push({
      entityId: entity.id,
      name: entity.name,
      value,
      color: entity.color ?? "#888",
      isActive,
      isFadingIn,
      isFadingOut,
    });
  }

  return snapshots.sort((a, b) => b.value - a.value);
}
