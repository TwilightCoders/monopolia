/**
 * Pre-compute every visual frame at load time.
 *
 * On data load (or resize), we compute the SVG path `d` string, opacity,
 * and label position for every entity at every 0.25-year step across the
 * full time range. The slider then becomes a pure DOM attribute lookup —
 * zero interpolation, zero allocation per frame.
 */

import * as d3 from "d3";
import type { Entity, Observation, Merger } from "@/types/data";

// ── Public types ────────────────────────────────────────────────────────

export interface EntityFrame {
  pathD: string;
  opacity: number;
  strokeWidth: number;
  labelX: number;
  labelY: number;
  labelText: string;
  labelOpacity: number;
}

export interface AnnotationFrame {
  x: number;
  y: number;
  markerY2: number;
  text: string;
  opacity: number;
}

export interface Frame {
  entities: Map<string, EntityFrame>;
  annotations: AnnotationFrame[];
  yearX: number;
}

// ── Configuration ───────────────────────────────────────────────────────

const STEP = 0.25; // year resolution

export function quantize(year: number): number {
  return Math.round(year / STEP) * STEP;
}

// ── Preparation ─────────────────────────────────────────────────────────

export function prepareFrames(
  entities: Entity[],
  observations: Observation[],
  mergers: Merger[],
  timeRange: [number, number],
  xScale: d3.ScaleLinear<number, number>,
  yScale: d3.ScaleLinear<number, number>,
): Map<number, Frame> {
  // Build entity index once
  const entityIndex = new Map<string, Map<number, number>>();
  for (const obs of observations) {
    if (!entityIndex.has(obs.entity_id)) {
      entityIndex.set(obs.entity_id, new Map());
    }
    entityIndex.get(obs.entity_id)!.set(obs.year, obs.value);
  }

  // Build line generator once
  const lineGen = d3
    .line<{ year: number; value: number }>()
    .x((d) => xScale(d.year))
    .y((d) => yScale(d.value))
    .curve(d3.curveMonotoneX);

  // Pre-index mergers by target for O(1) lookup
  const mergersByTarget = new Map<string, Merger>();
  for (const m of mergers) {
    mergersByTarget.set(m.target_id, m);
  }

  const frames = new Map<number, Frame>();
  const [minYear, maxYear] = timeRange;

  for (let y = minYear; y <= maxYear + STEP; y += STEP) {
    const year = Math.round(y * 100) / 100; // avoid float drift
    const entityFrames = new Map<string, EntityFrame>();

    for (const entity of entities) {
      const yearMap = entityIndex.get(entity.id);
      if (!yearMap) continue;

      const [start, end] = entity.active_range;
      if (year < start) continue;

      // Build points array
      const points: { year: number; value: number }[] = [];
      const lastYear = Math.min(Math.floor(year), end);

      for (let py = start; py <= lastYear; py++) {
        const val = yearMap.get(py);
        if (val != null) points.push({ year: py, value: val });
      }

      // Fractional endpoint
      if (year > lastYear && year <= end + 1) {
        const floor = Math.floor(year);
        const ceil = Math.ceil(year);
        const fv = yearMap.get(floor);
        const cv = yearMap.get(ceil);
        if (fv != null && cv != null) {
          const t = year - floor;
          points.push({ year, value: fv + (cv - fv) * t });
        } else if (fv != null) {
          points.push({ year, value: fv });
        }
      }

      if (points.length === 0) continue;

      // Path string
      const pathD = lineGen(points) ?? "";

      // Opacity
      let opacity = 1;
      const merger = mergersByTarget.get(entity.id);
      if (merger) {
        const diff = year - merger.year;
        if (diff >= 0 && diff < 1) {
          opacity = Math.max(0.1, 1 - diff);
        } else if (diff >= 1) {
          opacity = 0;
        }
      }
      if (year > end) {
        opacity = Math.max(0, 1 - (year - end));
      }

      // Label position (end of line)
      const last = points[points.length - 1];
      const labelX = xScale(last.year) + 6;
      const labelY = yScale(last.value) + 4;
      const labelOpacity = year > end ? 0 : 0.8;

      entityFrames.set(entity.id, {
        pathD,
        opacity,
        strokeWidth: 2,
        labelX,
        labelY,
        labelText: entity.name,
        labelOpacity,
      });
    }

    // Merger annotations
    const annotations: AnnotationFrame[] = [];
    for (const merger of mergers) {
      const elapsed = year - merger.year;
      if (elapsed < 0 || elapsed > 2) continue;

      // Find acquirer value at this year
      const acquirerMap = entityIndex.get(merger.acquirer_id);
      if (!acquirerMap) continue;
      const floor = Math.floor(year);
      const val = acquirerMap.get(floor);
      if (val == null) continue;

      const aOpacity = Math.max(0, 1 - elapsed / 2);
      const ax = xScale(merger.year);
      const ay = yScale(val) - 12;

      annotations.push({
        x: ax,
        y: ay,
        markerY2: ay + 40,
        text: `${merger.target_name} \u2192 ${merger.acquirer_name}`,
        opacity: aOpacity,
      });
    }

    frames.set(year, {
      entities: entityFrames,
      annotations,
      yearX: xScale(year),
    });
  }

  return frames;
}
