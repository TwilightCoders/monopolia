import * as d3 from "d3";
import type { Entity, Observation, Merger } from "@/types/data";
import { indexByEntity, interpolateValue } from "@/lib/interpolation";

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
 * Build path data for all entities up to a given year.
 * Returns one EntityLine per visible entity.
 */
export function buildLines(
  entities: Entity[],
  observations: Observation[],
  currentYear: number,
): EntityLine[] {
  const entityIndex = indexByEntity(observations);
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

    // Interpolate current fractional year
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
 * Render entity lines into an SVG group using D3 enter/update/exit.
 */
export function renderLines(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  lines: EntityLine[],
  xScale: d3.ScaleLinear<number, number>,
  yScale: d3.ScaleLinear<number, number>,
  currentYear: number,
  mergers: Merger[],
  highlightedEntity: string | null,
): void {
  const lineGen = d3
    .line<LinePoint>()
    .x((d) => xScale(d.year))
    .y((d) => yScale(d.value))
    .curve(d3.curveMonotoneX);

  // Check which entities are being merged at the current year
  const mergingTargets = new Set(
    mergers
      .filter((m) => {
        const diff = currentYear - m.year;
        return diff >= 0 && diff < 1;
      })
      .map((m) => m.target_id),
  );

  const paths = g
    .selectAll<SVGPathElement, EntityLine>("path.entity-line")
    .data(lines, (d) => d.entityId);

  // Exit
  paths.exit().remove();

  // Enter + Update
  const entered = paths
    .enter()
    .append("path")
    .attr("class", "entity-line chart-line");

  entered
    .merge(paths)
    .attr("d", (d) => lineGen(d.points))
    .attr("stroke", (d) => d.color)
    .attr("fill", "none")
    .attr("stroke-width", (d) =>
      d.entityId === highlightedEntity ? 3.5 : 2,
    )
    .attr("opacity", (d) => {
      if (mergingTargets.has(d.entityId)) {
        const merger = mergers.find((m) => m.target_id === d.entityId)!;
        const progress = currentYear - merger.year;
        return Math.max(0.1, 1 - progress);
      }
      if (currentYear > d.activeRange[1]) {
        const fade = currentYear - d.activeRange[1];
        return Math.max(0, 1 - fade);
      }
      return 1;
    });

  // End-of-line labels
  const labels = g
    .selectAll<SVGTextElement, EntityLine>("text.line-label")
    .data(lines.filter((l) => l.points.length > 0), (d) => d.entityId);

  labels.exit().remove();

  const enteredLabels = labels
    .enter()
    .append("text")
    .attr("class", "line-label");

  enteredLabels
    .merge(labels)
    .attr("x", (d) => {
      const last = d.points[d.points.length - 1];
      return xScale(last.year) + 6;
    })
    .attr("y", (d) => {
      const last = d.points[d.points.length - 1];
      return yScale(last.value) + 4;
    })
    .attr("fill", (d) => d.color)
    .attr("font-size", "11px")
    .attr("font-family", "Inter, system-ui, sans-serif")
    .attr("opacity", (d) => {
      if (currentYear > d.activeRange[1]) return 0;
      return d.entityId === highlightedEntity ? 1 : 0.8;
    })
    .text((d) => d.name);
}
