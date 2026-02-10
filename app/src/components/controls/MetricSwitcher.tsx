export type MetricView = "company" | "concentration";

interface Props {
  value: MetricView;
  onChange: (view: MetricView) => void;
}

export default function MetricSwitcher({ value, onChange }: Props) {
  return (
    <div className="metric-switcher">
      <button
        className={`metric-switcher__btn ${value === "company" ? "active" : ""}`}
        onClick={() => onChange("company")}
      >
        Market Share
      </button>
      <button
        className={`metric-switcher__btn ${value === "concentration" ? "active" : ""}`}
        onClick={() => onChange("concentration")}
      >
        CR4 / CR8
      </button>
    </div>
  );
}
