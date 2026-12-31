import { useEffect, useState } from 'react';
import { computeShadeGrid, type ShadeGrid } from '../../model/shade';
import type { AppState } from '../../state/store';

/** Everything the sun map depends on, as one string, or null when it is off. */
function inputsOf(state: AppState): string | null {
  if (!state.showOverlay) return null;
  const nearest = (metres: number) => Math.round(metres * 20);
  return JSON.stringify([
    state.time.doy,
    Math.round(state.time.year),
    state.site,
    state.plot,
    state.plants.map((p) => [p.speciesId, nearest(p.x), nearest(p.y)]),
    // Height and position both change the shadow, so both belong in the key —
    // without them, raising a wall would leave the sun map showing the answer
    // for the old one.
    state.structures.map((x) => [
      x.kind,
      x.height,
      x.thickness,
      x.points.map((p) => [nearest(p.x), nearest(p.y)]),
    ]),
  ]);
}

/**
 * The sun map, worked out off the interaction path and only once its inputs have
 * settled: it is the one genuinely expensive thing on the plan.
 */
export function useShadeGrid(state: AppState, calendarYear: number): ShadeGrid | null {
  const [grid, setGrid] = useState<ShadeGrid | null>(null);
  const inputs = inputsOf(state);

  useEffect(() => {
    if (inputs === null) {
      setGrid(null);
      return;
    }
    const { plot, plants, site, time, structures } = state;
    const handle = window.setTimeout(() => {
      setGrid(computeShadeGrid(plot, plants, site, time, calendarYear, structures));
    }, 120);
    return () => window.clearTimeout(handle);
    // On `inputs` alone, not on the state it was made from: that changes with
    // every pointer move, and each change would start the wait again.
  }, [inputs]);

  return grid;
}
