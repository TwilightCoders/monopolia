import { useRef, useEffect, useState, useCallback } from "react";
import * as d3 from "d3";
import type { IndustryData } from "@/types/data";
import { createXScale, createYScale, MARGINS } from "./d3/scales";
import { renderXAxis, renderYAxis } from "./d3/axes";
import { buildLines, renderLines } from "./d3/renderLines";
import {
  getMergerAnnotations,
  renderMergerAnnotations,
} from "./d3/mergeAnimation";
import { setupHoverInteraction, type TooltipState } from "./d3/tooltip";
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
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });
  const [highlightedEntity, setHighlightedEntity] = useState<string | null>(
    null,
  );
  const [tooltip, setTooltip] = useState<TooltipState>({
    entityId: null,
    x: 0,
    y: 0,
    visible: false,
  });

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

  // Set up hover interaction once
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const svgSel = d3.select(svg);
    const linesGroup = svgSel.select<SVGGElement>("g.lines");

    setupHoverInteraction(svgSel, linesGroup, setHighlightedEntity, setTooltip);

    return () => {
      svgSel.on("mousemove", null).on("mouseleave", null);
    };
  }, [dimensions]);

  // Render chart on every frame
  const render = useCallback(() => {
    const svg = svgRef.current;
    if (!svg || !data) return;

    const { width, height } = dimensions;
    const svgSel = d3.select(svg);

    const xScale = createXScale(timeRange, width);
    const yScale = createYScale(height);

    // Axes
    renderXAxis(
      svgSel.select<SVGGElement>("g.x-axis"),
      xScale,
      height,
      MARGINS,
    );
    renderYAxis(svgSel.select<SVGGElement>("g.y-axis"), yScale, MARGINS);

    // Lines
    const lines = buildLines(data.entities, data.observations, currentYear);
    renderLines(
      svgSel.select<SVGGElement>("g.lines"),
      lines,
      xScale,
      yScale,
      currentYear,
      data.mergers,
      highlightedEntity,
    );

    // Merger annotations
    const entityIndex = indexByEntity(data.observations);
    const entityValues = new Map<string, number>();
    for (const entity of data.entities) {
      const yearMap = entityIndex.get(entity.id);
      if (yearMap) {
        const val = interpolateValue(yearMap, currentYear);
        if (val != null) entityValues.set(entity.id, val);
      }
    }

    const annotations = getMergerAnnotations(
      data.mergers,
      currentYear,
      xScale,
      yScale,
      entityValues,
    );
    renderMergerAnnotations(
      svgSel.select<SVGGElement>("g.annotations"),
      annotations,
    );

    // Year indicator line
    const yearLine = svgSel.select<SVGLineElement>("line.year-indicator");
    const yearX = xScale(currentYear);
    yearLine
      .attr("x1", yearX)
      .attr("x2", yearX)
      .attr("y1", MARGINS.top)
      .attr("y2", height - MARGINS.bottom)
      .attr("stroke", "var(--text-muted)")
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,4")
      .attr("opacity", 0.5);
  }, [data, currentYear, dimensions, highlightedEntity, timeRange]);

  useEffect(() => {
    render();
  }, [render]);

  // Find hovered entity for tooltip display
  const hoveredEntity = tooltip.visible
    ? data.entities.find((e) => e.id === tooltip.entityId)
    : null;
  const hoveredValue = hoveredEntity
    ? interpolateValue(
        indexByEntity(data.observations).get(hoveredEntity.id) ?? new Map(),
        currentYear,
      )
    : null;

  return (
    <div ref={containerRef} className="chart-container">
      <svg ref={svgRef} width={dimensions.width} height={dimensions.height}>
        <g className="x-axis" />
        <g className="y-axis" />
        <line className="year-indicator" />
        <g className="lines" />
        <g className="annotations" />
      </svg>
      {hoveredEntity && (
        <div
          className={`chart-tooltip ${tooltip.visible ? "visible" : ""}`}
          style={{
            left: tooltip.x + 12,
            top: tooltip.y - 10,
          }}
        >
          <strong style={{ color: hoveredEntity.color }}>
            {hoveredEntity.name}
          </strong>
          <br />
          {hoveredValue != null && (
            <span>
              {hoveredValue.toFixed(1)}% share ({Math.floor(currentYear)})
            </span>
          )}
        </div>
      )}
    </div>
  );
}
