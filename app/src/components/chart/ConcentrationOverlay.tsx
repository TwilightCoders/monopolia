import { useMemo } from "react";
import type { Observation } from "@/types/data";

interface Props {
  observations: Observation[];
  currentYear: number;
}

interface CRData {
  year: number;
  cr4: number;
  cr8: number;
}

/**
 * Compute CR4 and CR8 from company-level share data.
 * CR4 = sum of top 4 shares; CR8 = sum of top 8 shares.
 */
function computeConcentration(observations: Observation[]): CRData[] {
  const byYear = new Map<number, number[]>();

  for (const obs of observations) {
    if (obs.entity_id === "others") continue;
    if (!byYear.has(obs.year)) byYear.set(obs.year, []);
    byYear.get(obs.year)!.push(obs.value);
  }

  const result: CRData[] = [];
  for (const [year, values] of byYear) {
    const sorted = values.sort((a, b) => b - a);
    const cr4 = sorted.slice(0, 4).reduce((sum, v) => sum + v, 0);
    const cr8 = sorted.slice(0, 8).reduce((sum, v) => sum + v, 0);
    result.push({ year, cr4, cr8 });
  }

  return result.sort((a, b) => a.year - b.year);
}

export default function ConcentrationOverlay({
  observations,
  currentYear,
}: Props) {
  const crData = useMemo(
    () => computeConcentration(observations),
    [observations],
  );

  const currentCR = useMemo(() => {
    const floor = Math.floor(currentYear);
    return crData.find((d) => d.year === floor);
  }, [crData, currentYear]);

  if (!currentCR) return null;

  return (
    <div className="concentration-overlay">
      <div className="concentration-overlay__metric">
        <span className="concentration-overlay__label">CR4</span>
        <span className="concentration-overlay__value">
          {currentCR.cr4.toFixed(1)}%
        </span>
      </div>
      <div className="concentration-overlay__metric">
        <span className="concentration-overlay__label">CR8</span>
        <span className="concentration-overlay__value">
          {currentCR.cr8.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}
