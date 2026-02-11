import { useRef, useEffect, useCallback } from "react";

interface Props {
  min: number;
  max: number;
  initialYear: number;
  playing: boolean;
  onTogglePlay: () => void;
  /** Called on every slider input — imperatively, outside React. */
  onYearChange: (year: number) => void;
}

export default function TimeSlider({
  min,
  max,
  initialYear,
  playing,
  onTogglePlay,
  onYearChange,
}: Props) {
  const rangeRef = useRef<HTMLInputElement>(null);
  const yearRef = useRef<HTMLSpanElement>(null);
  const yearValueRef = useRef(initialYear);

  /** Update the slider + year display + call parent — no React state. */
  const setYear = useCallback(
    (y: number) => {
      yearValueRef.current = y;
      if (rangeRef.current) rangeRef.current.value = String(y);
      if (yearRef.current) yearRef.current.textContent = String(Math.floor(y));
      onYearChange(y);
    },
    [onYearChange],
  );

  // Native input listener — bypasses React's synthetic event system
  useEffect(() => {
    const el = rangeRef.current;
    if (!el) return;
    const handler = () => setYear(parseFloat(el.value));
    el.addEventListener("input", handler);
    return () => el.removeEventListener("input", handler);
  }, [setYear]);

  // Play/pause animation loop
  useEffect(() => {
    if (!playing) return;
    let lastTime = performance.now();
    let rafId = 0;
    const speed = 1.5; // seconds per year

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const next = yearValueRef.current + dt / speed;
      if (next >= max) {
        setYear(max);
        // Can't call onTogglePlay here synchronously during rAF, defer it
        setTimeout(onTogglePlay, 0);
        return;
      }
      setYear(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, max, setYear, onTogglePlay]);

  return (
    <div className="time-slider">
      <button
        className="time-slider__play"
        onClick={onTogglePlay}
        aria-label={playing ? "Pause" : "Play"}
      >
        {playing ? "||" : "\u25B6"}
      </button>
      <span ref={yearRef} className="time-slider__year">
        {Math.floor(initialYear)}
      </span>
      <input
        ref={rangeRef}
        type="range"
        className="time-slider__range"
        min={min}
        max={max}
        step="any"
        defaultValue={initialYear}
      />
      <span className="time-slider__bounds">
        {min} — {max}
      </span>
    </div>
  );
}
