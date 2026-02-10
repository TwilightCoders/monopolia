import { useState, useCallback, useRef, useEffect } from "react";

interface UseTimeControlOptions {
  min: number;
  max: number;
  speed?: number; // seconds per year during playback
}

interface UseTimeControlResult {
  year: number;
  setYear: (y: number) => void;
  playing: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
}

export function useTimeControl({
  min,
  max,
  speed = 1.5,
}: UseTimeControlOptions): UseTimeControlResult {
  const [year, setYearState] = useState(min);
  const [playing, setPlaying] = useState(false);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  const setYear = useCallback(
    (y: number) => {
      setYearState(Math.max(min, Math.min(max, y)));
    },
    [min, max],
  );

  const play = useCallback(() => setPlaying(true), []);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => setPlaying((p) => !p), []);

  useEffect(() => {
    if (!playing) {
      cancelAnimationFrame(rafRef.current);
      return;
    }

    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;

      setYearState((prev) => {
        const next = prev + dt / speed;
        if (next >= max) {
          setPlaying(false);
          return max;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, max, speed]);

  return { year, setYear, playing, play, pause, toggle };
}
