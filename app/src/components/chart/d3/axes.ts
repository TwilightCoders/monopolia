import * as d3 from "d3";
import type { ChartMargins } from "./scales";

export function renderXAxis(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  scale: d3.ScaleLinear<number, number>,
  height: number,
  margins: ChartMargins,
): void {
  const axis = d3
    .axisBottom(scale)
    .tickFormat((d) => String(d))
    .ticks(10);

  g.attr("class", "chart-axis x-axis")
    .attr("transform", `translate(0,${height - margins.bottom})`)
    .call(axis)
    .call((g) => g.select(".domain").remove());
}

export function renderYAxis(
  g: d3.Selection<SVGGElement, unknown, null, undefined>,
  scale: d3.ScaleLinear<number, number>,
  margins: ChartMargins,
): void {
  const axis = d3
    .axisLeft(scale)
    .tickFormat((d) => `${d}%`)
    .ticks(6);

  g.attr("class", "chart-axis y-axis")
    .attr("transform", `translate(${margins.left},0)`)
    .call(axis)
    .call((g) => g.select(".domain").remove())
    .call((g) =>
      g
        .selectAll(".tick line")
        .clone()
        .attr("x2", (_, i, nodes) => {
          const parent = (nodes[i] as SVGLineElement).closest("svg");
          return parent ? parent.clientWidth - margins.left - margins.right : 600;
        })
        .attr("stroke-opacity", 0.06),
    );
}
