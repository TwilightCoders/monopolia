import { useState, useRef, useCallback, useMemo } from "react";
import { useIndustryData } from "@/hooks/useIndustryData";
import Shell from "@/components/layout/Shell";
import Header from "@/components/layout/Header";
import ConsolidationChart, {
  type ChartHandle,
} from "@/components/chart/ConsolidationChart";
import ConcentrationOverlay from "@/components/chart/ConcentrationOverlay";
import TimeSlider from "@/components/controls/TimeSlider";
import IndustrySelector from "@/components/controls/IndustrySelector";
import MetricSwitcher, {
  type MetricView,
} from "@/components/controls/MetricSwitcher";

export default function App() {
  const [industryId, setIndustryId] = useState("airlines");
  const [metricView, setMetricView] = useState<MetricView>("company");
  const [playing, setPlaying] = useState(false);

  const chartRef = useRef<ChartHandle>(null);

  const { index, data, loading, error } = useIndustryData(industryId);

  const timeRange: [number, number] = useMemo(
    () =>
      data
        ? [
            Math.min(...data.observations.map((o) => o.year)),
            Math.max(...data.observations.map((o) => o.year)),
          ]
        : [1990, 2024],
    [data],
  );

  const handleYearChange = useCallback((year: number) => {
    chartRef.current?.setYear(year);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setPlaying((p) => !p);
  }, []);

  if (error) {
    return (
      <div className="app-loading">
        <h1>Monopolia</h1>
        <p className="app-error-msg">Failed to load data: {error}</p>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="app-loading">
        <h1>Monopolia</h1>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <Shell
      header={
        <Header>
          {index && (
            <IndustrySelector
              industries={index.industries}
              selected={industryId}
              onSelect={setIndustryId}
            />
          )}
          <MetricSwitcher value={metricView} onChange={setMetricView} />
        </Header>
      }
      footer={
        <footer className="app-footer">
          <TimeSlider
            min={timeRange[0]}
            max={timeRange[1]}
            initialYear={timeRange[0]}
            playing={playing}
            onTogglePlay={handleTogglePlay}
            onYearChange={handleYearChange}
          />
          <div className="app-footer__bottom">
            {metricView === "concentration" && (
              <ConcentrationOverlay
                observations={data.observations}
                currentYear={timeRange[0]}
              />
            )}
            <div className="app-footer__source">
              Source: BTS T-100 Domestic Market (curated historical data)
            </div>
          </div>
        </footer>
      }
    >
      <ConsolidationChart
        ref={chartRef}
        data={data}
        timeRange={timeRange}
      />
    </Shell>
  );
}
