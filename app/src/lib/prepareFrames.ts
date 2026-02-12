/**
 * Chart data preparation and per-frame computation.
 *
 * Static data (entity index, line generator, merger lookups) is computed
 * once at load/resize via prepareChartData(). The visual frame for any
 * arbitrary year is computed on-demand via computeFrame() — no quantization,
 * no pre-computed frame table, just continuous rendering.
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

export interface ConnectorFrame {
  x: number;
  y1: number;
  y2: number;
  opacity: number;
  color: string;
}

export interface Frame {
  entities: Map<string, EntityFrame>;
  annotations: AnnotationFrame[];
  connectors: ConnectorFrame[];
  yearX: number;
}

// ── Static chart data (computed once at load / resize) ──────────────────

export interface ChartData {
  entities: Entity[];
  mergers: Merger[];
  entityIndex: Map<string, Map<number, number>>;
  lineGen: d3.Line<{ year: number; value: number }>;
  mergersByTarget: Map<string, Merger>;
  mergersByAcquirer: Map<string, Merger[]>;
  colorById: Map<string, string>;
  xScale: d3.ScaleLinear<number, number>;
  yScale: d3.ScaleLinear<number, number>;
}

const MERGE_DURATION = 1.5;

export function prepareChartData(
  entities: Entity[],
  observations: Observation[],
  mergers: Merger[],
  xScale: d3.ScaleLinear<number, number>,
  yScale: d3.ScaleLinear<number, number>,
): ChartData {
  const entityIndex = new Map<string, Map<number, number>>();
  for (const obs of observations) {
    if (!entityIndex.has(obs.entity_id)) {
      entityIndex.set(obs.entity_id, new Map());
    }
    entityIndex.get(obs.entity_id)!.set(obs.year, obs.value);
  }

  const lineGen = d3
    .line<{ year: number; value: number }>()
    .x((d) => xScale(d.year))
    .y((d) => yScale(d.value))
    .curve(d3.curveMonotoneX);

  const mergersByTarget = new Map<string, Merger>();
  const mergersByAcquirer = new Map<string, Merger[]>();
  for (const m of mergers) {
    mergersByTarget.set(m.target_id, m);
    if (!mergersByAcquirer.has(m.acquirer_id)) {
      mergersByAcquirer.set(m.acquirer_id, []);
    }
    mergersByAcquirer.get(m.acquirer_id)!.push(m);
  }

  const colorById = new Map<string, string>();
  for (const e of entities) colorById.set(e.id, e.color ?? "#888");

  return {
    entities,
    mergers,
    entityIndex,
    lineGen,
    mergersByTarget,
    mergersByAcquirer,
    colorById,
    xScale,
    yScale,
  };
}

// ── Path helper: smooth curves with sharp vertical jumps at mergers ─────

function buildPathWithJumps(
  points: { year: number; value: number }[],
  mergerYears: Set<number>,
  lineGen: d3.Line<{ year: number; value: number }>,
  xScale: d3.ScaleLinear<number, number>,
  yScale: d3.ScaleLinear<number, number>,
  yearMap: Map<number, number>,
): string {
  const segments: { year: number; value: number }[][] = [];
  let seg: { year: number; value: number }[] = [];

  for (const pt of points) {
    if (mergerYears.has(pt.year)) {
      // Close segment at the merger x-position using the pre-merger value
      const preVal = yearMap.get(pt.year - 1) ?? yearMap.get(pt.year - 2);
      if (preVal != null && seg.length > 0) {
        seg.push({ year: pt.year, value: preVal });
      }
      if (seg.length > 0) segments.push(seg);
      // New segment starts at the post-merger observation
      seg = [pt];
    } else {
      seg.push(pt);
    }
  }
  if (seg.length > 0) segments.push(seg);

  let d = "";
  for (const s of segments) {
    if (s.length === 0) continue;

    if (s.length === 1) {
      const p = s[0];
      d += d
        ? `L${xScale(p.year)},${yScale(p.value)}`
        : `M${xScale(p.year)},${yScale(p.value)}`;
      continue;
    }

    const segD = lineGen(s) ?? "";
    if (!d) {
      d = segD;
    } else {
      // Vertical line to the start of this segment
      const first = s[0];
      d += `L${xScale(first.year)},${yScale(first.value)}`;
      // Append the curve, stripping the leading M command
      const rest = segD.replace(/^M[\d.,\-+eE\s]+/, "");
      if (rest) d += rest;
    }
  }

  return d;
}

// ── Per-frame computation (called at any arbitrary year) ────────────────

export function computeFrame(year: number, cd: ChartData): Frame {
  const {
    entities, mergers, entityIndex, lineGen,
    mergersByTarget, mergersByAcquirer, colorById,
    xScale, yScale,
  } = cd;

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

    // Merge state
    const merger = mergersByTarget.get(entity.id);
    const mergeElapsed = merger ? year - merger.year : -1;
    const inMergeTransition = merger != null
      && mergeElapsed > 0
      && mergeElapsed < MERGE_DURATION;

    // Fractional endpoint (normal growth within active range)
    if (!inMergeTransition && year > lastYear && year <= end + 1) {
      const floor = Math.floor(year);
      const ceil = Math.ceil(year);
      const fv = yearMap.get(floor);
      const cv = yearMap.get(ceil);
      if (fv != null && cv != null) {
        points.push({ year, value: fv + (cv - fv) * (year - floor) });
      } else if (fv != null) {
        points.push({ year, value: fv });
      }
    }

    // Merge convergence: extend target line toward acquirer
    if (inMergeTransition && merger) {
      const progress = mergeElapsed / MERGE_DURATION;
      const eased = 1 - (1 - progress) * (1 - progress);

      let targetVal = yearMap.get(merger.year);
      if (targetVal == null) {
        for (let y = merger.year - 1; y >= merger.year - 3; y--) {
          targetVal = yearMap.get(y);
          if (targetVal != null) break;
        }
      }
      const acquirerMap = entityIndex.get(merger.acquirer_id);
      let acquirerVal: number | undefined;
      if (acquirerMap) {
        const f = Math.floor(year);
        const c = Math.ceil(year);
        const fv = acquirerMap.get(f);
        const cv = acquirerMap.get(c);
        if (fv != null && cv != null) {
          acquirerVal = fv + (cv - fv) * (year - f);
        } else if (fv != null) {
          acquirerVal = fv;
        }
      }

      if (targetVal != null && acquirerVal != null) {
        points.push({ year, value: targetVal + (acquirerVal - targetVal) * eased });
      }
    }

    if (points.length === 0) continue;

    // Acquirer lines get sharp vertical jumps at merger years;
    // all other entities get a single smooth curve.
    let pathD: string;
    const acqMergerList = mergersByAcquirer.get(entity.id);
    if (acqMergerList && acqMergerList.length > 0) {
      const visibleMergerYears = new Set<number>();
      const lastYear = Math.min(Math.floor(year), entity.active_range[1]);
      for (const am of acqMergerList) {
        if (am.year >= start && am.year <= lastYear) {
          visibleMergerYears.add(am.year);
        }
      }
      pathD = visibleMergerYears.size > 0
        ? buildPathWithJumps(points, visibleMergerYears, lineGen, xScale, yScale, yearMap!)
        : lineGen(points) ?? "";
    } else {
      pathD = lineGen(points) ?? "";
    }

    // Opacity — dead/merged entities stay visible at reduced opacity
    let opacity = 1;
    if (inMergeTransition) {
      opacity = 1 - mergeElapsed / MERGE_DURATION * 0.5;
    } else if (merger && mergeElapsed >= MERGE_DURATION) {
      opacity = 0.5;
    } else if (year > end) {
      opacity = Math.max(0.15, 1 - (year - end));
    }

    // Acquirer stroke-width pulse
    let strokeWidth = 2;
    const acqMergers = mergersByAcquirer.get(entity.id);
    if (acqMergers) {
      for (const am of acqMergers) {
        const ae = year - am.year;
        if (ae >= 0 && ae < MERGE_DURATION) {
          strokeWidth = Math.max(
            strokeWidth,
            2 + 1.5 * Math.max(0, 1 - ae / (MERGE_DURATION * 0.5)),
          );
          break;
        }
      }
    }

    // Label
    const last = points[points.length - 1];
    const labelX = xScale(last.year) + 6;
    const labelY = yScale(last.value) + 4;
    let labelOpacity = 0.8;
    if (inMergeTransition) {
      labelOpacity = opacity;
    } else if (merger && mergeElapsed >= MERGE_DURATION) {
      labelOpacity = 0.35;
    } else if (year > end) {
      labelOpacity = Math.max(0.15, 1 - (year - end));
    }

    entityFrames.set(entity.id, {
      pathD,
      opacity,
      strokeWidth,
      labelX,
      labelY,
      labelText: entity.name,
      labelOpacity,
    });
  }

  // Merger annotations
  const annotations: AnnotationFrame[] = [];
  for (const m of mergers) {
    const elapsed = year - m.year;
    if (elapsed < 0 || elapsed > 2) continue;

    const acquirerMap = entityIndex.get(m.acquirer_id);
    if (!acquirerMap) continue;
    const val = acquirerMap.get(Math.floor(year));
    if (val == null) continue;

    annotations.push({
      x: xScale(m.year),
      y: yScale(val) - 12,
      markerY2: yScale(val) - 12 + 40,
      text: `${m.target_name} \u2192 ${m.acquirer_name}`,
      opacity: Math.max(0, 1 - elapsed / 2),
    });
  }

  // Merger connectors
  const connectors: ConnectorFrame[] = [];
  for (const m of mergers) {
    if (year < m.year) continue;

    const targetMap = entityIndex.get(m.target_id);
    const acquirerMap = entityIndex.get(m.acquirer_id);
    if (!targetMap || !acquirerMap) continue;

    let targetVal: number | undefined;
    for (let yr = m.year; yr >= m.year - 3; yr--) {
      targetVal = targetMap.get(yr);
      if (targetVal != null) break;
    }
    let acquirerVal: number | undefined;
    for (let yr = m.year; yr >= m.year - 3; yr--) {
      acquirerVal = acquirerMap.get(yr);
      if (acquirerVal != null) break;
    }
    if (targetVal == null || acquirerVal == null) continue;

    const elapsed = year - m.year;
    connectors.push({
      x: xScale(m.year),
      y1: yScale(targetVal),
      y2: yScale(acquirerVal),
      opacity: Math.min(0.6, elapsed / (MERGE_DURATION * 0.5) * 0.6),
      color: colorById.get(m.target_id) ?? "#888",
    });
  }

  return {
    entities: entityFrames,
    annotations,
    connectors,
    yearX: xScale(year),
  };
}
