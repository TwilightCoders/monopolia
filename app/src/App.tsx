import { useState } from "react";
import { useIndustryData } from "@/hooks/useIndustryData";
import { useTimeControl } from "@/hooks/useTimeControl";
import Shell from "@/components/layout/Shell";
import Header from "@/components/layout/Header";
import Sidebar from "@/components/layout/Sidebar";
import ConsolidationChart from "@/components/chart/ConsolidationChart";
import ConcentrationOverlay from "@/components/chart/ConcentrationOverlay";
import TimeSlider from "@/components/controls/TimeSlider";
import IndustrySelector from "@/components/controls/IndustrySelector";
import MetricSwitcher, {
  type MetricView,
} from "@/components/controls/MetricSwitcher";

export default function App() {
  const [industryId, setIndustryId] = useState("airlines");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [metricView, setMetricView] = useState<MetricView>("company");

  const { index, data, loading, error } = useIndustryData(industryId);

  const timeRange: [number, number] = data
    ? [
        Math.min(...data.observations.map((o) => o.year)),
        Math.max(...data.observations.map((o) => o.year)),
      ]
    : [1990, 2024];

  const { year, setYear, playing, toggle } = useTimeControl({
    min: timeRange[0],
    max: timeRange[1],
  });

  const industryName =
    index?.industries.find((i) => i.id === industryId)?.name ?? industryId;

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
        <Header onToggleSidebar={() => setSidebarOpen((o) => !o)}>
          <span className="header__industry-name">{industryName}</span>
          <MetricSwitcher value={metricView} onChange={setMetricView} />
        </Header>
      }
      sidebar={
        <Sidebar>
          {index && (
            <IndustrySelector
              industries={index.industries}
              selected={industryId}
              onSelect={(id) => {
                setIndustryId(id);
                setSidebarOpen(false);
              }}
            />
          )}
        </Sidebar>
      }
      sidebarOpen={sidebarOpen}
      footer={
        <footer className="app-footer">
          <TimeSlider
            min={timeRange[0]}
            max={timeRange[1]}
            value={year}
            onChange={setYear}
            playing={playing}
            onTogglePlay={toggle}
          />
          <div className="app-footer__bottom">
            {metricView === "concentration" && (
              <ConcentrationOverlay
                observations={data.observations}
                currentYear={year}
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
        data={data}
        currentYear={year}
        timeRange={timeRange}
      />
    </Shell>
  );
}
