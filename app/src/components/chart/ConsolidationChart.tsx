import {
  useRef,
  useEffect,
  useState,
  useMemo,
  useCallback,
  useImperativeHandle,
  forwardRef,
} from "react";
import * as d3 from "d3";
import type { IndustryData } from "@/types/data";
import { createXScale, createYScale, MARGINS } from "./d3/scales";
import { renderXAxis, renderYAxis } from "./d3/axes";
import { prepareChartData, computeFrame, type Frame, type ChartData } from "@/lib/prepareFrames";
import "@/styles/chart.css";

interface Props {
  data: IndustryData;
  timeRange: [number, number];
}

export interface ChartHandle {
  /** Set the visible year. Called directly — bypasses React render. */
  setYear(year: number): void;
}

/** Cached DOM refs for a single entity — no querySelector per frame. */
interface EntityElements {
  path: SVGPathElement;
  label: SVGTextElement;
}

const ConsolidationChart = forwardRef<ChartHandle, Props>(function ConsolidationChart(
  { data, timeRange },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  // Cached DOM element refs — populated once, used every frame
  const entityEls = useRef<Map<string, EntityElements>>(new Map());
  const yearLineEl = useRef<SVGLineElement | null>(null);
  const annoGroupEl = useRef<SVGGElement | null>(null);
  const connGroupEl = useRef<SVGGElement | null>(null);
  const eventMarkerEls = useRef<{ group: SVGGElement; eventYear: number }[]>([]);
  const currentYearRef = useRef(timeRange[0]);
  const highlightRef = useRef<string | null>(null);
  const chartDataRef = useRef<ChartData | null>(null);
  const lastFrameRef = useRef<Frame | null>(null);

  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });

  const xScale = useMemo(
    () => createXScale(timeRange, dimensions.width),
    [timeRange, dimensions.width],
  );
  const yScale = useMemo(
    () => createYScale(dimensions.height),
    [dimensions.height],
  );

  // Compute static chart data once (entity index, line generator, merger lookups)
  const chartData = useMemo(
    () =>
      prepareChartData(
        data.entities,
        data.observations,
        data.mergers,
        xScale,
        yScale,
      ),
    [data, xScale, yScale],
  );

  // Keep ref in sync for use in imperative callbacks
  chartDataRef.current = chartData;

  // ── applyFrame: the ONLY function that touches the DOM per tick ──
  const applyFrame = useCallback(
    (year: number) => {
      const cd = chartDataRef.current;
      if (!cd) return;
      const f = computeFrame(year, cd);
      lastFrameRef.current = f;

      // Entity paths + labels — pure element.setAttribute, no queries
      for (const [id, els] of entityEls.current) {
        const ef = f.entities.get(id);
        if (!ef || !ef.pathD) {
          els.path.setAttribute("opacity", "0");
          els.label.setAttribute("opacity", "0");
          continue;
        }
        const hl = id === highlightRef.current;
        els.path.setAttribute("d", ef.pathD);
        els.path.setAttribute("opacity", String(ef.opacity));
        els.path.setAttribute("stroke-width", hl ? "3.5" : String(ef.strokeWidth));
        els.label.setAttribute("x", String(ef.labelX));
        els.label.setAttribute("y", String(ef.labelY));
        els.label.setAttribute("opacity", String(ef.labelOpacity));
        els.label.textContent = ef.labelText;
      }

      // Year indicator line
      const yl = yearLineEl.current;
      if (yl) {
        yl.setAttribute("x1", String(f.yearX));
        yl.setAttribute("x2", String(f.yearX));
      }

      // Merger annotations — small fixed set, simple DOM ops
      const ag = annoGroupEl.current;
      if (ag) {
        // Clear and re-create (fast for <10 elements)
        ag.textContent = "";
        for (const a of f.annotations) {
          const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
          txt.setAttribute("x", String(a.x));
          txt.setAttribute("y", String(a.y));
          txt.setAttribute("text-anchor", "middle");
          txt.setAttribute("font-size", "10px");
          txt.setAttribute("font-family", "Inter, system-ui, sans-serif");
          txt.setAttribute("fill", "var(--accent-amber)");
          txt.setAttribute("opacity", String(a.opacity));
          txt.textContent = a.text;
          ag.appendChild(txt);

          const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
          line.setAttribute("x1", String(a.x));
          line.setAttribute("x2", String(a.x));
          line.setAttribute("y1", String(a.y + 6));
          line.setAttribute("y2", String(a.markerY2));
          line.setAttribute("stroke", "var(--accent-amber)");
          line.setAttribute("stroke-width", "1");
          line.setAttribute("stroke-dasharray", "3,3");
          line.setAttribute("opacity", String(a.opacity * 0.5));
          ag.appendChild(line);
        }
      }

      // Merger connector lines (dotted vertical target → acquirer)
      const cg = connGroupEl.current;
      if (cg) {
        cg.textContent = "";
        for (const c of f.connectors) {
          const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
          line.setAttribute("x1", String(c.x));
          line.setAttribute("x2", String(c.x));
          line.setAttribute("y1", String(c.y1));
          line.setAttribute("y2", String(c.y2));
          line.setAttribute("stroke", c.color);
          line.setAttribute("stroke-width", "1.5");
          line.setAttribute("stroke-dasharray", "4,3");
          line.setAttribute("opacity", String(c.opacity));
          cg.appendChild(line);
        }
      }

      // Event markers — toggle visibility as timeline passes each event
      for (const m of eventMarkerEls.current) {
        m.group.setAttribute("opacity", year >= m.eventYear ? "1" : "0");
      }
    },
    [], // no deps — reads everything from refs
  );

  // Expose imperative handle so parent can drive year without React renders
  useImperativeHandle(
    ref,
    () => ({
      setYear(year: number) {
        currentYearRef.current = year;
        applyFrame(year);
      },
    }),
    [applyFrame],
  );

  // Resize observer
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

  // Axes (only on scale change)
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

  // Structural setup: create SVG elements + cache raw DOM refs
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const linesG = svg.querySelector("g.lines")!;
    const ag = svg.querySelector("g.annotations") as SVGGElement;

    // Clear
    linesG.textContent = "";
    ag.textContent = "";
    entityEls.current.clear();

    // Create entity elements and cache refs
    for (const entity of data.entities) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", "entity-line chart-line");
      path.setAttribute("data-entity", entity.id);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", entity.color ?? "#888");
      path.setAttribute("stroke-width", "2");
      linesG.appendChild(path);

      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("class", "line-label");
      label.setAttribute("data-entity", entity.id);
      label.setAttribute("font-size", "11px");
      label.setAttribute("font-family", "Inter, system-ui, sans-serif");
      label.setAttribute("fill", entity.color ?? "#888");
      linesG.appendChild(label);

      entityEls.current.set(entity.id, { path, label });
    }

    // Cache fixed elements
    yearLineEl.current = svg.querySelector("line.year-indicator") as SVGLineElement;
    annoGroupEl.current = ag;
    connGroupEl.current = svg.querySelector("g.connectors") as SVGGElement;

    // Create event marker lines (vertical lines with labels for industry-wide events)
    const eventsG = svg.querySelector("g.event-markers") as SVGGElement;
    eventsG.textContent = "";
    const markers: typeof eventMarkerEls.current = [];
    for (const event of data.events) {
      if (event.type === "merger") continue;
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("opacity", "0");

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(xScale(event.year)));
      line.setAttribute("x2", String(xScale(event.year)));
      line.setAttribute("y1", String(MARGINS.top));
      line.setAttribute("y2", String(dimensions.height - MARGINS.bottom));
      line.setAttribute("stroke", event.type === "shock" ? "var(--accent-amber)" : "#4af");
      line.setAttribute("stroke-width", "1");
      line.setAttribute("stroke-dasharray", "6,4");
      line.setAttribute("opacity", "0.4");
      g.appendChild(line);

      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("x", String(xScale(event.year)));
      label.setAttribute("y", String(MARGINS.top - 6));
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("font-size", "9px");
      label.setAttribute("font-family", "Inter, system-ui, sans-serif");
      label.setAttribute("fill", event.type === "shock" ? "var(--accent-amber)" : "#4af");
      label.textContent = event.title;
      g.appendChild(label);

      eventsG.appendChild(g);
      markers.push({ group: g, eventYear: event.year });
    }
    eventMarkerEls.current = markers;

    // Set initial year indicator attrs that don't change
    const yl = yearLineEl.current;
    if (yl) {
      yl.setAttribute("y1", String(MARGINS.top));
      yl.setAttribute("y2", String(dimensions.height - MARGINS.bottom));
      yl.setAttribute("stroke", "var(--text-muted)");
      yl.setAttribute("stroke-width", "1");
      yl.setAttribute("stroke-dasharray", "4,4");
      yl.setAttribute("opacity", "0.5");
    }

    // Apply current frame
    applyFrame(currentYearRef.current);
  }, [data, dimensions.width, dimensions.height, xScale, yScale, applyFrame]);

  // Re-apply frame when chart data is recomputed (resize)
  useEffect(() => {
    applyFrame(currentYearRef.current);
  }, [chartData, applyFrame]);

  // Hover — year-based hit detection, rAF-throttled, direct DOM
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const tip = tooltipRef.current;

    // Create hover dot (appended last = renders on top of everything)
    const hoverDot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    hoverDot.setAttribute("r", "4.5");
    hoverDot.setAttribute("fill", "#fff");
    hoverDot.setAttribute("stroke-width", "2");
    hoverDot.setAttribute("pointer-events", "none");
    hoverDot.setAttribute("opacity", "0");
    svg.appendChild(hoverDot);

    let rafId = 0;

    const onMove = (event: MouseEvent) => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rect = svg.getBoundingClientRect();
        const mx = event.clientX - rect.left;
        const my = event.clientY - rect.top;

        // Outside chart area — hide everything
        if (mx < MARGINS.left || mx > rect.width - MARGINS.right) {
          hoverDot.setAttribute("opacity", "0");
          if (tip) tip.style.opacity = "0";
          return;
        }

        // Convert mouse x to year, clamp to visible range
        const hoverYear = Math.min(xScale.invert(mx), currentYearRef.current);

        // Find closest entity by y distance at hovered year
        let closestId: string | null = null;
        let closestDist = 25;
        let closestY = 0;
        let closestVal = 0;

        const f = lastFrameRef.current;
        const cd = chartDataRef.current;

        for (const entity of data.entities) {
          const ef = f?.entities.get(entity.id);
          if (!ef || ef.opacity === 0) continue;

          const [start, end] = entity.active_range;
          if (hoverYear < start || hoverYear > end + 1) continue;

          // Interpolate value at hovered year using chartData's entity index
          const yearMap = cd?.entityIndex.get(entity.id);
          if (!yearMap) continue;
          const floor = Math.floor(hoverYear);
          const ceil = Math.ceil(hoverYear);
          const fv = yearMap.get(floor);
          const cv = yearMap.get(ceil);
          let val: number | null = null;
          if (fv != null && cv != null) {
            val = fv + (cv - fv) * (hoverYear - floor);
          } else if (fv != null) {
            val = fv;
          } else if (cv != null) {
            val = cv;
          }
          if (val == null) continue;

          const entityY = yScale(val);
          const dist = Math.abs(entityY - my);
          if (dist < closestDist) {
            closestDist = dist;
            closestId = entity.id;
            closestY = entityY;
            closestVal = val;
          }
        }

        // Update line highlight
        if (highlightRef.current !== closestId) {
          highlightRef.current = closestId;
          for (const [id, els] of entityEls.current) {
            const ef = f?.entities.get(id);
            const base = ef ? ef.strokeWidth : 2;
            els.path.setAttribute("stroke-width", id === closestId ? "3.5" : String(base));
          }
        }

        // Update hover dot + tooltip
        if (closestId) {
          const entity = data.entities.find((e) => e.id === closestId);
          hoverDot.setAttribute("cx", String(mx));
          hoverDot.setAttribute("cy", String(closestY));
          hoverDot.setAttribute("stroke", entity?.color ?? "#888");
          hoverDot.setAttribute("opacity", "1");

          if (tip && entity) {
            tip.style.opacity = "1";
            tip.style.left = `${event.offsetX + 14}px`;
            tip.style.top = `${event.offsetY - 14}px`;
            tip.innerHTML = `<strong style="color:${entity.color}">${entity.name}</strong><br>${closestVal.toFixed(1)}% share (${Math.floor(hoverYear)})`;
          }
        } else {
          hoverDot.setAttribute("opacity", "0");
          if (tip) tip.style.opacity = "0";
        }
      });
    };

    const onLeave = () => {
      cancelAnimationFrame(rafId);
      highlightRef.current = null;
      for (const [, els] of entityEls.current) {
        els.path.setAttribute("stroke-width", "2");
      }
      hoverDot.setAttribute("opacity", "0");
      if (tip) tip.style.opacity = "0";
    };

    svg.addEventListener("mousemove", onMove);
    svg.addEventListener("mouseleave", onLeave);
    return () => {
      cancelAnimationFrame(rafId);
      svg.removeEventListener("mousemove", onMove);
      svg.removeEventListener("mouseleave", onLeave);
      hoverDot.remove();
    };
  }, [data, xScale, yScale]);

  return (
    <div ref={containerRef} className="chart-container">
      <svg ref={svgRef} width={dimensions.width} height={dimensions.height}>
        <g className="x-axis" />
        <g className="y-axis" />
        <line className="year-indicator" />
        <g className="lines" />
        <g className="connectors" />
        <g className="event-markers" />
        <g className="annotations" />
      </svg>
      <div ref={tooltipRef} className="chart-tooltip" />
    </div>
  );
});

export default ConsolidationChart;
