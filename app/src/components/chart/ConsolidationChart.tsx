import { useRef, useEffect, useState, useMemo } from "react";
import * as d3 from "d3";
import type { IndustryData } from "@/types/data";
import { createXScale, createYScale, MARGINS } from "./d3/scales";
import { renderXAxis, renderYAxis } from "./d3/axes";
import { buildLines, updateLines, type EntityLine } from "./d3/renderLines";
import {
  getMergerAnnotations,
  renderMergerAnnotations,
} from "./d3/mergeAnimation";
import { indexByEntity, interpolateValue } from "@/lib/interpolation";
import "@/styles/chart.css";

interface Props {
  data: IndustryData;
  currentYear: number;
  timeRange: [number, number];
}

export default function ConsolidationChart({
  data,
  currentYear,
  timeRange,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const highlightRef = useRef<string | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });

  // Memoize the entity index — only recompute when data changes
  const entityIndex = useMemo(
    () => indexByEntity(data.observations),
    [data.observations],
  );

  // Memoize scales — only recompute on resize or range change
  const xScale = useMemo(
    () => createXScale(timeRange, dimensions.width),
    [timeRange, dimensions.width],
  );
  const yScale = useMemo(
    () => createYScale(dimensions.height),
    [dimensions.height],
  );

  // Pre-build the D3 line generator once per scale change
  const lineGen = useMemo(
    () =>
      d3
        .line<{ year: number; value: number }>()
        .x((d) => xScale(d.year))
        .y((d) => yScale(d.value))
        .curve(d3.curveMonotoneX),
    [xScale, yScale],
  );

  // Observe container resize
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      if (width > 0 && height > 0) {
        setDimensions({ width, height });
      }
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // Render axes only when scales change (resize / range change)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const svgSel = d3.select(svg);

    renderXAxis(
      svgSel.select<SVGGElement>("g.x-axis"),
      xScale,
      dimensions.height,
      MARGINS,
    );
    renderYAxis(svgSel.select<SVGGElement>("g.y-axis"), yScale, MARGINS);
  }, [xScale, yScale, dimensions.height]);

  // Structural D3 setup: create/remove path elements when data changes
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const g = d3.select(svg).select<SVGGElement>("g.lines");

    // Build lines at max year to get the full entity set
    const allLines = buildLines(data.entities, entityIndex, timeRange[1]);
    const paths = g
      .selectAll<SVGPathElement, EntityLine>("path.entity-line")
      .data(allLines, (d) => d.entityId);

    paths.exit().remove();

    paths
      .enter()
      .append("path")
      .attr("class", "entity-line chart-line")
      .attr("fill", "none")
      .attr("stroke", (d) => d.color)
      .attr("stroke-width", 2);

    // Labels
    const labels = g
      .selectAll<SVGTextElement, EntityLine>("text.line-label")
      .data(allLines, (d) => d.entityId);

    labels.exit().remove();

    labels
      .enter()
      .append("text")
      .attr("class", "line-label")
      .attr("font-size", "11px")
      .attr("font-family", "Inter, system-ui, sans-serif")
      .attr("fill", (d) => d.color);
  }, [data, entityIndex, timeRange]);

  // Fast per-frame update: just update path d, positions, and opacity
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const svgSel = d3.select(svg);

    const lines = buildLines(data.entities, entityIndex, currentYear);
    const linesG = svgSel.select<SVGGElement>("g.lines");

    updateLines(linesG, lines, lineGen, xScale, yScale, currentYear, data.mergers, highlightRef.current);

    // Year indicator
    const yearX = xScale(currentYear);
    svgSel
      .select<SVGLineElement>("line.year-indicator")
      .attr("x1", yearX)
      .attr("x2", yearX)
      .attr("y1", MARGINS.top)
      .attr("y2", dimensions.height - MARGINS.bottom)
      .attr("stroke", "var(--text-muted)")
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,4")
      .attr("opacity", 0.5);

    // Merger annotations
    const entityValues = new Map<string, number>();
    for (const entity of data.entities) {
      const yearMap = entityIndex.get(entity.id);
      if (yearMap) {
        const val = interpolateValue(yearMap, currentYear);
        if (val != null) entityValues.set(entity.id, val);
      }
    }

    renderMergerAnnotations(
      svgSel.select<SVGGElement>("g.annotations"),
      getMergerAnnotations(data.mergers, currentYear, xScale, yScale, entityValues),
    );
  }, [currentYear, data, entityIndex, lineGen, xScale, yScale, dimensions.height]);

  // Hover interaction — uses refs to avoid re-renders
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const svgSel = d3.select(svg);
    const linesG = svgSel.select<SVGGElement>("g.lines");
    const tip = tooltipRef.current;

    let rafId = 0;

    svgSel.on("mousemove", (event: MouseEvent) => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const [mx, my] = d3.pointer(event);
        let closestId: string | null = null;
        let closestDist = 30; // max detection radius

        linesG
          .selectAll<SVGPathElement, EntityLine>("path.entity-line")
          .each(function (d) {
            // Check just 8 samples instead of 20
            const len = this.getTotalLength();
            for (let i = 0; i <= 8; i++) {
              const pt = this.getPointAtLength((i / 8) * len);
              const dist = Math.hypot(pt.x - mx, pt.y - my);
              if (dist < closestDist) {
                closestDist = dist;
                closestId = d.entityId;
              }
            }
          });

        // Update highlight via direct DOM, no React state
        const prev = highlightRef.current;
        if (prev !== closestId) {
          highlightRef.current = closestId;
          linesG
            .selectAll<SVGPathElement, EntityLine>("path.entity-line")
            .attr("stroke-width", (d) =>
              d.entityId === closestId ? 3.5 : 2,
            );
        }

        // Update tooltip via direct DOM
        if (tip) {
          if (closestId) {
            const entity = data.entities.find((e) => e.id === closestId);
            const yearMap = entityIndex.get(closestId);
            const val = yearMap ? interpolateValue(yearMap, currentYear) : null;
            tip.style.opacity = "1";
            tip.style.left = `${event.offsetX + 12}px`;
            tip.style.top = `${event.offsetY - 10}px`;
            tip.innerHTML = entity
              ? `<strong style="color:${entity.color}">${entity.name}</strong><br>${val != null ? `${val.toFixed(1)}% share (${Math.floor(currentYear)})` : ""}`
              : "";
          } else {
            tip.style.opacity = "0";
          }
        }
      });
    });

    svgSel.on("mouseleave", () => {
      cancelAnimationFrame(rafId);
      highlightRef.current = null;
      linesG
        .selectAll<SVGPathElement, EntityLine>("path.entity-line")
        .attr("stroke-width", 2);
      if (tip) tip.style.opacity = "0";
    });

    return () => {
      cancelAnimationFrame(rafId);
      svgSel.on("mousemove", null).on("mouseleave", null);
    };
  }, [data, entityIndex, currentYear, dimensions]);

  return (
    <div ref={containerRef} className="chart-container">
      <svg ref={svgRef} width={dimensions.width} height={dimensions.height}>
        <g className="x-axis" />
        <g className="y-axis" />
        <line className="year-indicator" />
        <g className="lines" />
        <g className="annotations" />
      </svg>
      <div ref={tooltipRef} className="chart-tooltip" />
    </div>
  );
}
