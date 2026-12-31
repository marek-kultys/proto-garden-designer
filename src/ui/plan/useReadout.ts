import { useState } from 'react';
import type { ShadeGrid } from '../../model/shade';
import type { Vec2 } from '../../model/types';
import type { AppState } from '../../state/store';
import { readoutAt } from './readout';

/**
 * How much room at the foot of the plan the readout needs to itself.
 *
 * The pill is pinned to the bottom of the plan, which is where it is least in
 * the way — until the thing you are pointing at is down there too, and then it
 * lands squarely on top of it. What has to clear it is not the pointer but the
 * plant drawn around the pointer, so the band is wider than the pill: a hundred
 * and ten pixels covers it and a good-sized canopy. Capped as a share of the
 * height so that a short plan does not keep the readout permanently aloft.
 */
const FOOT_OF_THE_PLAN = 110;

function nearTheFoot(height: number, y: number): boolean {
  return y > height - Math.min(FOOT_OF_THE_PLAN, height * 0.3);
}

/**
 * What is under the cursor, and whether the readout has to get out of its way.
 * One piece of state rather than two, because the text and its place are decided
 * by the same pointer move and must never disagree.
 */
export function useReadout(state: AppState, shadeGrid: ShadeGrid | null, scale: number) {
  const [hover, setHover] = useState<{ text: string; aloft: boolean } | null>(null);

  /** Report what is at a point, somewhere it is not covering it. */
  const lookAt = (canvas: HTMLCanvasElement, clientY: number, p: Vec2) => {
    const text = readoutAt(state, shadeGrid, p, scale);
    const rect = canvas.getBoundingClientRect();
    setHover(text === null ? null : { text, aloft: nearTheFoot(rect.height, clientY - rect.top) });
  };

  return { hover, lookAt, lookAway: () => setHover(null) };
}
