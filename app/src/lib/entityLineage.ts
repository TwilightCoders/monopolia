import type { Merger } from "@/types/data";

/**
 * Build a lineage lookup: at year T, what canonical entity does an entity
 * map to? After a merger, the target entity maps to the acquirer.
 */
export function buildLineageMap(
  mergers: Merger[],
): Map<string, { acquirerId: string; year: number }> {
  const map = new Map<string, { acquirerId: string; year: number }>();
  for (const m of mergers) {
    map.set(m.target_id, { acquirerId: m.acquirer_id, year: m.year });
  }
  return map;
}

/**
 * Given an entity ID and a year, resolve to the canonical (surviving) entity.
 * Follows the chain: if A was acquired by B which was acquired by C,
 * returns C if year is after both mergers.
 */
export function resolveEntity(
  entityId: string,
  year: number,
  lineage: Map<string, { acquirerId: string; year: number }>,
): string {
  let current = entityId;
  let depth = 0;
  while (depth < 10) {
    const entry = lineage.get(current);
    if (!entry || year < entry.year) break;
    current = entry.acquirerId;
    depth++;
  }
  return current;
}
