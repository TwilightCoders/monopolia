import type { IndustrySummary } from "@/types/data";

interface Props {
  industries: IndustrySummary[];
  selected: string;
  onSelect: (id: string) => void;
}

export default function IndustrySelector({
  industries,
  selected,
  onSelect,
}: Props) {
  return (
    <div className="industry-selector">
      <h3 className="industry-selector__title">Industries</h3>
      <ul className="industry-selector__list">
        {industries.map((ind) => (
          <li key={ind.id}>
            <button
              className={`industry-selector__item ${
                ind.id === selected ? "active" : ""
              }`}
              onClick={() => onSelect(ind.id)}
            >
              <span className="industry-selector__name">{ind.name}</span>
              <span className="industry-selector__range">
                {ind.time_range[0]}–{ind.time_range[1]}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
