import { useIndustryData } from "@/hooks/useIndustryData";
import { useTimeControl } from "@/hooks/useTimeControl";
import ConsolidationChart from "@/components/chart/ConsolidationChart";
import TimeSlider from "@/components/controls/TimeSlider";

export default function App() {
  const { data, loading, error } = useIndustryData("airlines");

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

  if (error) {
    return (
      <div className="app-error">
        <h1>Monopolia</h1>
        <p>Failed to load data: {error}</p>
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
    <div className="app">
      <header className="app-header">
        <h1>Monopolia</h1>
        <span className="app-header__subtitle">
          U.S. Airlines — Domestic Passenger Market Share
        </span>
      </header>
      <main className="app-main">
        <ConsolidationChart
          data={data}
          currentYear={year}
          timeRange={timeRange}
        />
      </main>
      <footer className="app-footer">
        <TimeSlider
          min={timeRange[0]}
          max={timeRange[1]}
          value={year}
          onChange={setYear}
          playing={playing}
          onTogglePlay={toggle}
        />
        <div className="app-footer__source">
          Source: BTS T-100 Domestic Market (curated historical data)
        </div>
      </footer>
    </div>
  );
}
