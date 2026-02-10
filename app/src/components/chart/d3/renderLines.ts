import * as d3 from "d3";
import type { Merger } from "@/types/data";
import type { Entity } from "@/types/data";
import { interpolateValue } from "@/lib/interpolation";

export interface LinePoint {
  year: number;
  value: number;
}

export interface EntityLine {
  entityId: string;
  name: string;
  color: string;
  points: LinePoint[];
  activeRange: [number, number];
}

/**
 * Build line data for visible entities at the given year.
 * Takes a pre-computed entity index (Map<entityId, Map<year, value>>)
 * to avoid recomputing it every frame.
 */
export function buildLines(
  entities: Entity[],
  entityIndex: Map<string, Map<number, number>>,
  currentYear: number,
): EntityLine[] {
  const lines: EntityLine[] = [];

  for (const entity of entities) {
    const yearMap = entityIndex.get(entity.id);
    if (!yearMap) continue;

    const [start, end] = entity.active_range;
    if (currentYear < start) continue;

    const points: LinePoint[] = [];
    const lastYear = Math.min(Math.floor(currentYear), end);

    for (let y = start; y <= lastYear; y++) {
      const val = yearMap.get(y);
      if (val != null) {
        points.push({ year: y, value: val });
      }
    }

    // Interpolate fractional year endpoint
    if (currentYear > lastYear && currentYear <= end + 1) {
      const val = interpolateValue(yearMap, currentYear);
      if (val != null) {
        points.push({ year: currentYear, value: val });
      }
    }

    if (points.length >= 1) {
      lines.push({
        entityId: entity.id,
        name: entity.name,
        color: entity.color ?? "#888",
        points,
        activeRange: entity.active_range,
      });
    }
  }

  return lines;
}

/**
 * Fast per-frame update: set path `d`, label positions, and opacity.
 * Assumes path/text elements already exist from a structural setup pass.
 * No enter/exit — just attribute updates.
 */
export function updateLines(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  lines: EntityLine[],
  lineGen: d3.Line<{ year: number; value: number }>,
  xScale: d3.ScaleLinear<number, number>,
  yScale: d3.ScaleLinear<number, number>,
  currentYear: number,
  mergers: Merger[],
  highlightedEntity: string | null,
): void {
  // Index lines by entity for O(1) lookup
  const lineMap = new Map<string, EntityLine>();
  for (const line of lines) {
    lineMap.set(line.entityId, line);
  }

  // Merging targets for fade effect
  const mergingTargets = new Map<string, number>();
  for (const m of mergers) {
    const diff = currentYear - m.year;
    if (diff >= 0 && diff < 1) {
      mergingTargets.set(m.target_id, diff);
    }
  }

  // Update paths — direct attr set, no data join
  g.selectAll<SVGPathElement, EntityLine>("path.entity-line").each(function (d) {
    const el = d3.select(this);
    const line = lineMap.get(d.entityId);

    if (!line || line.points.length === 0) {
      el.attr("opacity", 0);
      return;
    }

    el.attr("d", lineGen(line.points));

    // Opacity: merger fade, end-of-life fade, or full
    const mergeProgress = mergingTargets.get(d.entityId);
    if (mergeProgress != null) {
      el.attr("opacity", Math.max(0.1, 1 - mergeProgress));
    } else if (currentYear > d.activeRange[1]) {
      el.attr("opacity", Math.max(0, 1 - (currentYear - d.activeRange[1])));
    } else {
      el.attr("opacity", 1);
    }

    el.attr("stroke-width", d.entityId === highlightedEntity ? 3.5 : 2);
  });

  // Update labels
  g.selectAll<SVGTextElement, EntityLine>("text.line-label").each(function (d) {
    const el = d3.select(this);
    const line = lineMap.get(d.entityId);

    if (!line || line.points.length === 0 || currentYear > d.activeRange[1]) {
      el.attr("opacity", 0);
      return;
    }

    const last = line.points[line.points.length - 1];
    el.attr("x", xScale(last.year) + 6)
      .attr("y", yScale(last.value) + 4)
      .attr("opacity", d.entityId === highlightedEntity ? 1 : 0.8)
      .text(line.name);
  });
}
