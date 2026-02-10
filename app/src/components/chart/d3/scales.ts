import * as d3 from "d3";

export interface ChartMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const MARGINS: ChartMargins = {
  top: 24,
  right: 120,
  bottom: 40,
  left: 50,
};

export function createXScale(
  yearRange: [number, number],
  width: number,
): d3.ScaleLinear<number, number> {
  return d3
    .scaleLinear()
    .domain(yearRange)
    .range([MARGINS.left, width - MARGINS.right]);
}

export function createYScale(
  height: number,
): d3.ScaleLinear<number, number> {
  return d3
    .scaleLinear()
    .domain([0, 30]) // 0-30% share for readability; clamp if needed
    .range([height - MARGINS.bottom, MARGINS.top]);
}
