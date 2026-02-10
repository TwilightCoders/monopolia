/**
 * Merge animation: when a merger event occurs, the target line's endpoint
 * interpolates onto the acquirer line, fades, and disappears.
 */

import * as d3 from "d3";
import type { Merger } from "@/types/data";

export interface MergerAnnotation {
  x: number;
  y: number;
  text: string;
  opacity: number;
}

/**
 * Compute annotations for active merger events near the current year.
 * Annotations appear for ~2 years after the merger event.
 */
export function getMergerAnnotations(
  mergers: Merger[],
  currentYear: number,
  xScale: d3.ScaleLinear<number, number>,
  yScale: d3.ScaleLinear<number, number>,
  entityValues: Map<string, number>,
): MergerAnnotation[] {
  const annotations: MergerAnnotation[] = [];

  for (const merger of mergers) {
    const elapsed = currentYear - merger.year;
    if (elapsed < 0 || elapsed > 2) continue;

    const acquirerValue = entityValues.get(merger.acquirer_id);
    if (acquirerValue == null) continue;

    // Fade annotation: full opacity at merger year, fade out over 2 years
    const opacity = Math.max(0, 1 - elapsed / 2);

    annotations.push({
      x: xScale(merger.year),
      y: yScale(acquirerValue) - 12,
      text: `${merger.target_name} → ${merger.acquirer_name}`,
      opacity,
    });
  }

  return annotations;
}

/**
 * Render merger annotations as text labels on the chart.
 */
export function renderMergerAnnotations(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  annotations: MergerAnnotation[],
): void {
  const labels = g
    .selectAll<SVGTextElement, MergerAnnotation>("text.merger-label")
    .data(annotations, (d) => d.text);

  labels.exit().remove();

  const entered = labels
    .enter()
    .append("text")
    .attr("class", "merger-label");

  entered
    .merge(labels)
    .attr("x", (d) => d.x)
    .attr("y", (d) => d.y)
    .attr("text-anchor", "middle")
    .attr("font-size", "10px")
    .attr("font-family", "Inter, system-ui, sans-serif")
    .attr("fill", "var(--accent-amber)")
    .attr("opacity", (d) => d.opacity)
    .text((d) => d.text);

  // Merger event markers (vertical dashed lines)
  const markers = g
    .selectAll<SVGLineElement, MergerAnnotation>("line.merger-marker")
    .data(annotations, (d) => d.text);

  markers.exit().remove();

  const enteredMarkers = markers
    .enter()
    .append("line")
    .attr("class", "merger-marker");

  enteredMarkers
    .merge(markers)
    .attr("x1", (d) => d.x)
    .attr("x2", (d) => d.x)
    .attr("y1", (d) => d.y + 6)
    .attr("y2", (d) => d.y + 40)
    .attr("stroke", "var(--accent-amber)")
    .attr("stroke-width", 1)
    .attr("stroke-dasharray", "3,3")
    .attr("opacity", (d) => d.opacity * 0.5);
}
