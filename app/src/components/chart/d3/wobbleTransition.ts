/**
 * Wobble transition: adds organic, elastic motion when lines update.
 *
 * Uses GSAP for elastic easing. On each GSAP tick, D3 re-renders the
 * lines at an interpolated state between old and new positions.
 */

import gsap from "gsap";

export interface WobbleState {
  progress: number;
  kill: () => void;
}

/**
 * Animate a progress value from 0 to 1 with elastic easing.
 * Calls `onUpdate` on every frame so D3 can re-render.
 */
export function wobbleTo(
  onUpdate: (progress: number) => void,
  onComplete?: () => void,
): WobbleState {
  const state: WobbleState = { progress: 0, kill: () => {} };

  const tween = gsap.to(state, {
    progress: 1,
    duration: 0.8,
    ease: "elastic.out(1, 0.5)",
    onUpdate: () => onUpdate(state.progress),
    onComplete,
  });

  state.kill = () => tween.kill();
  return state;
}

/**
 * Seed-based deterministic noise for per-line wobble.
 * Returns a small offset (-amplitude to +amplitude) that varies by entity
 * and progress, giving each line a slightly different wobble character.
 */
export function entityNoise(
  entityId: string,
  progress: number,
  amplitude: number = 0.3,
): number {
  // Simple hash of entity ID for deterministic seed
  let hash = 0;
  for (let i = 0; i < entityId.length; i++) {
    hash = (hash * 31 + entityId.charCodeAt(i)) | 0;
  }
  const seed = (hash & 0xffff) / 0xffff;

  // Damped sine wave: strong at start, fades to zero
  const damping = 1 - progress;
  const frequency = 3 + seed * 4;
  return Math.sin(progress * Math.PI * frequency + seed * 6.28) * amplitude * damping;
}
