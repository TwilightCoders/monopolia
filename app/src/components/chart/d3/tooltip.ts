/**
 * Hover tooltip: highlights a line and shows entity info.
 */

import * as d3 from "d3";
import type { EntityLine } from "./renderLines";

export interface TooltipState {
  entityId: string | null;
  x: number;
  y: number;
  visible: boolean;
}

/**
 * Set up mouse interaction on the SVG to detect which line is closest
 * to the cursor and dispatch highlight/tooltip events.
 */
export function setupHoverInteraction(
  svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
  linesGroup: d3.Selection<SVGGElement, unknown, null, undefined>,
  onHighlight: (entityId: string | null) => void,
  onTooltip: (state: TooltipState) => void,
): void {
  svg.on("mousemove", (event: MouseEvent) => {
    const [mx, my] = d3.pointer(event);
    let closestEntity: string | null = null;
    let closestDist = Infinity;

    linesGroup.selectAll<SVGPathElement, EntityLine>("path.entity-line").each(
      function (d) {
        const pathEl = this;
        const pathLength = pathEl.getTotalLength();

        // Sample points along the path to find closest
        let minDist = Infinity;
        for (let i = 0; i <= 20; i++) {
          const pt = pathEl.getPointAtLength((i / 20) * pathLength);
          const dist = Math.hypot(pt.x - mx, pt.y - my);
          if (dist < minDist) minDist = dist;
        }

        if (minDist < 30 && minDist < closestDist) {
          closestEntity = d.entityId;
          closestDist = minDist;
        }
      },
    );

    if (closestEntity) {
      onHighlight(closestEntity);
      onTooltip({
        entityId: closestEntity,
        x: event.offsetX,
        y: event.offsetY,
        visible: true,
      });
    } else {
      onHighlight(null);
      onTooltip({ entityId: null, x: 0, y: 0, visible: false });
    }
  });

  svg.on("mouseleave", () => {
    onHighlight(null);
    onTooltip({ entityId: null, x: 0, y: 0, visible: false });
  });
}
