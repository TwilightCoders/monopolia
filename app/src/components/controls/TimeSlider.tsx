interface Props {
  min: number;
  max: number;
  value: number;
  onChange: (year: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
}

export default function TimeSlider({
  min,
  max,
  value,
  onChange,
  playing,
  onTogglePlay,
}: Props) {
  return (
    <div className="time-slider">
      <button
        className="time-slider__play"
        onClick={onTogglePlay}
        aria-label={playing ? "Pause" : "Play"}
      >
        {playing ? "||" : "\u25B6"}
      </button>
      <span className="time-slider__year">{Math.floor(value)}</span>
      <input
        type="range"
        className="time-slider__range"
        min={min}
        max={max}
        step={0.1}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      <span className="time-slider__bounds">
        {min} — {max}
      </span>
    </div>
  );
}
