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

/** Event marker DOM refs for imperative position updates. */
interface EventMarkerRefs {
  group: SVGGElement;
  line: SVGLineElement;
  label: SVGTextElement;
  eventYear: number;
  labelOffset: number;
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
  const eventMarkerEls = useRef<EventMarkerRefs[]>([]);
  const currentYearRef = useRef(timeRange[0]);
  const highlightRef = useRef<string | null>(null);
  const chartDataRef = useRef<ChartData | null>(null);
  const lastFrameRef = useRef<Frame | null>(null);

  // Zoom state — refs, not React state, for zero-latency imperative updates
  const viewRangeRef = useRef<[number, number]>(timeRange);
  const xScaleRef = useRef<d3.ScaleLinear<number, number>>(
    createXScale(timeRange, 800),
  );
  const yScaleRef = useRef<d3.ScaleLinear<number, number>>(
    createYScale(500, 30),
  );

  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });

  // Compute dynamic Y-axis max from data (exclude "Others" bucket)
  const maxY = useMemo(() => {
    const othersIds = new Set(
      data.entities.filter((e) => e.id === "others").map((e) => e.id),
    );
    let max = 0;
    for (const o of data.observations) {
      if (!othersIds.has(o.entity_id) && o.value > max) max = o.value;
    }
    return Math.max(10, Math.ceil(max / 5) * 5);
  }, [data]);

  const yScale = useMemo(
    () => createYScale(dimensions.height, maxY),
    [dimensions.height, maxY],
  );

  // ── applyFrame: the ONLY function that touches the DOM per tick ──
  const applyFrame = useCallback(
    (year: number) => {
      const cd = chartDataRef.current;
      if (!cd) return;
      const f = computeFrame(year, cd);
      lastFrameRef.current = f;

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

      const yl = yearLineEl.current;
      if (yl) {
        yl.setAttribute("x1", String(f.yearX));
        yl.setAttribute("x2", String(f.yearX));
      }

      const ag = annoGroupEl.current;
      if (ag) {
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

      for (const m of eventMarkerEls.current) {
        m.group.setAttribute("opacity", year >= m.eventYear ? "1" : "0");
      }
    },
    [],
  );

  // Imperative zoom update — mutates scale-dependent fields on existing
  // chartData, updates both axes and event markers, re-applies current frame.
  // Does NOT rebuild entity indexes or merger lookups (they're static).
  const applyZoom = useCallback(
    (xs: d3.ScaleLinear<number, number>) => {
      xScaleRef.current = xs;

      const cd = chartDataRef.current;
      if (!cd) return;

      // Auto-fit Y axis to visible data in the current X range
      const [vLo, vHi] = viewRangeRef.current;
      const floorLo = Math.floor(vLo);
      const ceilHi = Math.ceil(vHi);
      let visMax = 0;
      for (const [entityId, yearMap] of cd.entityIndex) {
        if (entityId === "others") continue;
        for (let y = floorLo; y <= ceilHi; y++) {
          const val = yearMap.get(y);
          if (val != null && val > visMax) visMax = val;
        }
      }
      const newMaxY = Math.max(10, Math.ceil(visMax / 5) * 5);
      const ys = createYScale(dimensions.height, newMaxY);
      yScaleRef.current = ys;

      // Mutate scale-dependent fields on existing chartData
      cd.xScale = xs;
      cd.yScale = ys;
      cd.lineGen = d3
        .line<{ year: number; value: number }>()
        .x((d) => xs(d.year))
        .y((d) => ys(d.value))
        .curve(d3.curveMonotoneX);

      // Update both axes
      const svg = svgRef.current;
      if (svg) {
        const sel = d3.select(svg);
        renderXAxis(sel.select<SVGGElement>("g.x-axis"), xs, dimensions.height, MARGINS);
        renderYAxis(sel.select<SVGGElement>("g.y-axis"), ys, MARGINS);
      }

      // Reposition event markers
      for (const m of eventMarkerEls.current) {
        const x = String(xs(m.eventYear));
        m.line.setAttribute("x1", x);
        m.line.setAttribute("x2", x);
        m.label.setAttribute("x", x);
      }

      applyFrame(currentYearRef.current);
    },
    [dimensions.height, applyFrame],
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

  // Reset zoom on industry change
  useEffect(() => {
    viewRangeRef.current = timeRange;
  }, [timeRange]);

  // Structural setup: create SVG elements + cache raw DOM refs.
  // Only re-runs when data or dimensions change, NOT on zoom.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const xs = createXScale(viewRangeRef.current, dimensions.width);

    const linesG = svg.querySelector("g.lines")!;
    const ag = svg.querySelector("g.annotations") as SVGGElement;

    linesG.textContent = "";
    ag.textContent = "";
    entityEls.current.clear();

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

    yearLineEl.current = svg.querySelector("line.year-indicator") as SVGLineElement;
    annoGroupEl.current = ag;
    connGroupEl.current = svg.querySelector("g.connectors") as SVGGElement;

    // Event markers with staggered labels
    const eventsG = svg.querySelector("g.event-markers") as SVGGElement;
    eventsG.textContent = "";

    const displayEvents = data.events
      .filter((e) => e.type !== "merger")
      .sort((a, b) => a.year - b.year);
    const LABEL_LINE_HEIGHT = 12;
    const MIN_PX_GAP = 80;
    const labelOffsets = new Map<number, number>();
    for (let i = 0; i < displayEvents.length; i++) {
      const evX = xs(displayEvents[i].year);
      let offset = 0;
      for (let j = i - 1; j >= 0; j--) {
        if (evX - xs(displayEvents[j].year) > MIN_PX_GAP) break;
        const prevOff = labelOffsets.get(j) ?? 0;
        if (offset <= prevOff) offset = prevOff + LABEL_LINE_HEIGHT;
      }
      labelOffsets.set(i, offset);
    }

    const markers: EventMarkerRefs[] = [];
    for (let i = 0; i < displayEvents.length; i++) {
      const event = displayEvents[i];
      const offset = labelOffsets.get(i) ?? 0;
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("opacity", "0");

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(xs(event.year)));
      line.setAttribute("x2", String(xs(event.year)));
      line.setAttribute("y1", String(MARGINS.top));
      line.setAttribute("y2", String(dimensions.height - MARGINS.bottom));
      line.setAttribute("stroke", event.type === "shock" ? "var(--accent-amber)" : "#4af");
      line.setAttribute("stroke-width", "1");
      line.setAttribute("stroke-dasharray", "6,4");
      line.setAttribute("opacity", "0.4");
      g.appendChild(line);

      const lbl = document.createElementNS("http://www.w3.org/2000/svg", "text");
      lbl.setAttribute("x", String(xs(event.year)));
      lbl.setAttribute("y", String(MARGINS.top - 6 - offset));
      lbl.setAttribute("text-anchor", "middle");
      lbl.setAttribute("font-size", "9px");
      lbl.setAttribute("font-family", "Inter, system-ui, sans-serif");
      lbl.setAttribute("fill", event.type === "shock" ? "var(--accent-amber)" : "#4af");
      lbl.textContent = event.title;
      g.appendChild(lbl);

      eventsG.appendChild(g);
      markers.push({ group: g, line, label: lbl, eventYear: event.year, labelOffset: offset });
    }
    eventMarkerEls.current = markers;

    const yl = yearLineEl.current;
    if (yl) {
      yl.setAttribute("y1", String(MARGINS.top));
      yl.setAttribute("y2", String(dimensions.height - MARGINS.bottom));
      yl.setAttribute("stroke", "var(--text-muted)");
      yl.setAttribute("stroke-width", "1");
      yl.setAttribute("stroke-dasharray", "4,4");
      yl.setAttribute("opacity", "0.5");
    }

    // Build full chart data (indexes, lookups) once
    chartDataRef.current = prepareChartData(
      data.entities, data.observations, data.mergers, xs, yScale,
    );

    // Render Y axis here (doesn't change on zoom, only on data/resize)
    if (svg) {
      renderYAxis(d3.select(svg).select<SVGGElement>("g.y-axis"), yScale, MARGINS);
    }

    applyZoom(xs);
  }, [data, dimensions.width, dimensions.height, yScale, applyZoom]);

  // Hover — year-based hit detection, rAF-throttled, direct DOM.
  // Reads xScaleRef so it stays correct after zoom.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const tip = tooltipRef.current;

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
        const xs = xScaleRef.current;
        const rect = svg.getBoundingClientRect();
        const mx = event.clientX - rect.left;
        const my = event.clientY - rect.top;

        if (mx < MARGINS.left || mx > rect.width - MARGINS.right) {
          hoverDot.setAttribute("opacity", "0");
          if (tip) tip.style.opacity = "0";
          return;
        }

        const hoverYear = Math.min(xs.invert(mx), currentYearRef.current);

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

          const entityY = yScaleRef.current(val);
          const dist = Math.abs(entityY - my);
          if (dist < closestDist) {
            closestDist = dist;
            closestId = entity.id;
            closestY = entityY;
            closestVal = val;
          }
        }

        if (highlightRef.current !== closestId) {
          highlightRef.current = closestId;
          for (const [id, els] of entityEls.current) {
            const ef = f?.entities.get(id);
            const base = ef ? ef.strokeWidth : 2;
            els.path.setAttribute("stroke-width", id === closestId ? "3.5" : String(base));
          }
        }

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
  }, [data]);

  // Scroll-wheel zoom — fully imperative, no React state updates
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    let zoomRafId = 0;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(zoomRafId);
      zoomRafId = requestAnimationFrame(() => {
        const rect = svg.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const chartLeft = MARGINS.left;
        const chartWidth = rect.width - MARGINS.right - chartLeft;
        if (chartWidth <= 0) return;

        const [lo, hi] = viewRangeRef.current;
        const range = hi - lo;
        const fullRange = timeRange[1] - timeRange[0];

        const ratio = Math.max(0, Math.min(1, (mx - chartLeft) / chartWidth));
        const mouseYear = lo + range * ratio;

        const factor = e.deltaY > 0 ? 1.15 : 1 / 1.15;
        const newRange = range * factor;
        if (newRange < 3 || newRange > fullRange) return;

        let newLo = mouseYear - newRange * ratio;
        let newHi = mouseYear + newRange * (1 - ratio);

        if (newLo < timeRange[0]) {
          newHi += timeRange[0] - newLo;
          newLo = timeRange[0];
        }
        if (newHi > timeRange[1]) {
          newLo -= newHi - timeRange[1];
          newHi = timeRange[1];
        }
        newLo = Math.max(newLo, timeRange[0]);
        newHi = Math.min(newHi, timeRange[1]);

        viewRangeRef.current = [newLo, newHi];
        applyZoom(createXScale([newLo, newHi], dimensions.width));
      });
    };

    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(zoomRafId);
      svg.removeEventListener("wheel", onWheel);
    };
  }, [timeRange, dimensions.width, applyZoom]);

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
