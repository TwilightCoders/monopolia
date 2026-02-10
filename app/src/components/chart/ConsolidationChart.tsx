import { useRef, useEffect, useState, useMemo } from "react";
import * as d3 from "d3";
import type { IndustryData } from "@/types/data";
import { createXScale, createYScale, MARGINS } from "./d3/scales";
import { renderXAxis, renderYAxis } from "./d3/axes";
import { prepareFrames, quantize } from "@/lib/prepareFrames";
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
  const tooltipRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<string | null>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });

  // Memoize scales
  const xScale = useMemo(
    () => createXScale(timeRange, dimensions.width),
    [timeRange, dimensions.width],
  );
  const yScale = useMemo(
    () => createYScale(dimensions.height),
    [dimensions.height],
  );

  // Pre-compute ALL frames at load time (or on resize).
  // This is the only expensive computation — runs once.
  const frames = useMemo(
    () =>
      prepareFrames(
        data.entities,
        data.observations,
        data.mergers,
        timeRange,
        xScale,
        yScale,
      ),
    [data, timeRange, xScale, yScale],
  );

  // Observe container resize
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      if (width > 0 && height > 0) setDimensions({ width, height });
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // Render axes (only on scale change)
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

  // Structural setup: create DOM elements once per dataset
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const linesG = d3.select(svg).select<SVGGElement>("g.lines");
    const annoG = d3.select(svg).select<SVGGElement>("g.annotations");

    // Clear old elements
    linesG.selectAll("*").remove();
    annoG.selectAll("*").remove();

    // Create a path + label for every entity that exists in the dataset
    for (const entity of data.entities) {
      linesG
        .append("path")
        .attr("class", "entity-line chart-line")
        .attr("data-entity", entity.id)
        .attr("fill", "none")
        .attr("stroke", entity.color ?? "#888")
        .attr("stroke-width", 2);

      linesG
        .append("text")
        .attr("class", "line-label")
        .attr("data-entity", entity.id)
        .attr("font-size", "11px")
        .attr("font-family", "Inter, system-ui, sans-serif")
        .attr("fill", entity.color ?? "#888");
    }
  }, [data]);

  // Per-frame: pure lookup + DOM attribute writes. No computation.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const frame = frames.get(quantize(currentYear));
    if (!frame) return;

    const svgSel = d3.select(svg);
    const linesG = svgSel.select<SVGGElement>("g.lines");

    // Update each entity path + label from pre-computed frame
    for (const entity of data.entities) {
      const ef = frame.entities.get(entity.id);
      const path = linesG.select<SVGPathElement>(
        `path[data-entity="${entity.id}"]`,
      );
      const label = linesG.select<SVGTextElement>(
        `text[data-entity="${entity.id}"]`,
      );

      if (!ef || !ef.pathD) {
        path.attr("opacity", 0);
        label.attr("opacity", 0);
        continue;
      }

      const highlighted = entity.id === highlightRef.current;
      path
        .attr("d", ef.pathD)
        .attr("opacity", ef.opacity)
        .attr("stroke-width", highlighted ? 3.5 : 2);

      label
        .attr("x", ef.labelX)
        .attr("y", ef.labelY)
        .attr("opacity", ef.labelOpacity)
        .text(ef.labelText);
    }

    // Year indicator
    svgSel
      .select<SVGLineElement>("line.year-indicator")
      .attr("x1", frame.yearX)
      .attr("x2", frame.yearX)
      .attr("y1", MARGINS.top)
      .attr("y2", dimensions.height - MARGINS.bottom)
      .attr("stroke", "var(--text-muted)")
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "4,4")
      .attr("opacity", 0.5);

    // Merger annotations
    const annoG = svgSel.select<SVGGElement>("g.annotations");
    const labels = annoG
      .selectAll<SVGTextElement, (typeof frame.annotations)[0]>(
        "text.merger-label",
      )
      .data(frame.annotations, (d) => d.text);
    labels.exit().remove();
    labels
      .enter()
      .append("text")
      .attr("class", "merger-label")
      .attr("text-anchor", "middle")
      .attr("font-size", "10px")
      .attr("font-family", "Inter, system-ui, sans-serif")
      .attr("fill", "var(--accent-amber)")
      .merge(labels)
      .attr("x", (d) => d.x)
      .attr("y", (d) => d.y)
      .attr("opacity", (d) => d.opacity)
      .text((d) => d.text);

    const markers = annoG
      .selectAll<SVGLineElement, (typeof frame.annotations)[0]>(
        "line.merger-marker",
      )
      .data(frame.annotations, (d) => d.text);
    markers.exit().remove();
    markers
      .enter()
      .append("line")
      .attr("class", "merger-marker")
      .attr("stroke", "var(--accent-amber)")
      .attr("stroke-width", 1)
      .attr("stroke-dasharray", "3,3")
      .merge(markers)
      .attr("x1", (d) => d.x)
      .attr("x2", (d) => d.x)
      .attr("y1", (d) => d.y + 6)
      .attr("y2", (d) => d.markerY2)
      .attr("opacity", (d) => d.opacity * 0.5);
  }, [currentYear, frames, data, dimensions.height]);

  // Hover — direct DOM, no React state, rAF-throttled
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
        let closestDist = 30;

        linesG.selectAll<SVGPathElement, unknown>("path.entity-line").each(
          function () {
            const id = this.getAttribute("data-entity");
            if (!id || this.getAttribute("opacity") === "0") return;
            const len = this.getTotalLength();
            if (len === 0) return;
            for (let i = 0; i <= 6; i++) {
              const pt = this.getPointAtLength((i / 6) * len);
              const dist = Math.hypot(pt.x - mx, pt.y - my);
              if (dist < closestDist) {
                closestDist = dist;
                closestId = id;
              }
            }
          },
        );

        const prev = highlightRef.current;
        if (prev !== closestId) {
          highlightRef.current = closestId;
          linesG
            .selectAll<SVGPathElement, unknown>("path.entity-line")
            .attr("stroke-width", function () {
              return this.getAttribute("data-entity") === closestId ? 3.5 : 2;
            });
        }

        if (tip) {
          if (closestId) {
            const entity = data.entities.find((e) => e.id === closestId);
            const frame = frames.get(quantize(currentYear));
            const ef = frame?.entities.get(closestId);
            tip.style.opacity = "1";
            tip.style.left = `${event.offsetX + 12}px`;
            tip.style.top = `${event.offsetY - 10}px`;
            if (entity && ef) {
              // Read the value from the pre-computed label position
              // (reverse yScale to get value)
              const val = yScale.invert(ef.labelY - 4);
              tip.innerHTML = `<strong style="color:${entity.color}">${entity.name}</strong><br>${val.toFixed(1)}% share (${Math.floor(currentYear)})`;
            }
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
        .selectAll<SVGPathElement, unknown>("path.entity-line")
        .attr("stroke-width", 2);
      if (tip) tip.style.opacity = "0";
    });

    return () => {
      cancelAnimationFrame(rafId);
      svgSel.on("mousemove", null).on("mouseleave", null);
    };
  }, [data, frames, currentYear, yScale, dimensions]);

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
