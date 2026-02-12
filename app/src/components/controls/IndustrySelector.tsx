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
    <select
      className="industry-select"
      value={selected}
      onChange={(e) => onSelect(e.target.value)}
      aria-label="Select industry"
    >
      {industries.map((ind) => (
        <option key={ind.id} value={ind.id}>
          {ind.name}
        </option>
      ))}
    </select>
  );
}
