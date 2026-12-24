import { polygonBounds } from '../model/geometry';
import { angleDelta, bearingOf } from '../model/panorama';
import { phaseAt } from '../model/phenology';
import { getSpecies } from '../model/plants';
import type { Species } from '../model/types';
import { mulberry32 } from '../render/sketch';
import { groundHeight, type GroundPlan } from './ground';
import { emptyMeshes, growPlant, type GardenMeshes } from './plant';
import type { GardenView } from './scene';

/**
 * Something for the garden to be in front of.
 *
 * With nothing past the plot, every picture was set on an empty plain, and the
 * eye went to the horizon instead of the planting. This is a line of ordinary
 * trees with scrub at their feet, far enough off to be softened by haze.
 *
 * It is made up, and has to look it: no fence, no roof, no neighbour's shed,
 * nothing a customer could take for a record of what is over their boundary.
 * It throws no shadow into the garden for the same reason — the light in the
 * picture has to be the light the design was worked out with. It does keep the
 * seasons, because a summer wood behind a January garden gives the game away.
 */
const TREES = ['quercus-robur', 'tilia-cordata', 'acer-campestre', 'fagus-sylvatica'];

/** Metres from the edge of the garden to the nearest of it, and how deep it is. */
export const CLEARING = 24;
const DEPTH = 22;
/** Half the arc worth growing, in degrees: the widest lens and a crown's width. */
const IN_VIEW = 62;

/** Hawthorn as it grows when nobody cuts it, rather than as the hedge we stock. */
function scrub(): Species {
  return { ...getSpecies('crataegus-monogyna'), id: 'backdrop-scrub', habit: 'mound', clipped: false };
}

export function growBackdrop(view: GardenView, ground: GroundPlan, leafiness: number): GardenMeshes {
  const out = emptyMeshes();
  const { observer, site, time } = view;
  const b = polygonBounds(view.plot);
  const middle = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  const edge = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2 + CLEARING;

  // Set out round the plot and not round the viewer, so that turning your head
  // turns past the same trees.
  const row = (count: number, seed: number, plant: (rng: () => number, i: number) => {
    species: Species; height: number; spread: number; back: number; detail: number;
  }) => {
    for (let i = 0; i < count; i += 1) {
      const rng = mulberry32(seed + i * 7919);
      const turn = ((i + (rng() - 0.5) * 0.8) / count) * Math.PI * 2;
      const { species, height, spread, back, detail } = plant(rng, i);
      const x = middle.x + Math.cos(turn) * (edge + back);
      const y = middle.y + Math.sin(turn) * (edge + back);
      const dx = x - observer.x;
      const dy = y - observer.y;
      // An eye that has wandered out of the garden must not end up in a tree.
      if (Math.hypot(dx, dy) < CLEARING * 0.6) continue;
      if (Math.abs(angleDelta(observer.heading, bearingOf(dx, dy, site.northAngle))) > IN_VIEW) continue;
      const phase = phaseAt(species, time.doy, site);
      // Leaves this far off are drawn few and large, which passes for foliage
      // but not for buds: the first dozen would hang in the air like washing.
      const leafCover = phase.leafCover < 0.3 ? 0 : phase.leafCover;
      growPlant(
        {
          at: [x, groundHeight(ground, x, y) - 0.1, y],
          species,
          size: { height, spread },
          // Leaves and no flowers: nothing back there should catch the eye.
          phase: { ...phase, leafCover, flower: 0, fruit: 0, seedhead: 0 },
          seed: seed + i * 104_729,
          facing: 0,
          detail: detail * leafiness,
        },
        out,
      );
    }
  };

  const bush = scrub();
  row(84, 5101, (rng) => ({
    species: bush, height: 2.4 + rng() * 2.4, spread: 5 + rng() * 3, back: rng() * 5, detail: 0.1,
  }));
  row(72, 9203, (rng, i) => ({
    species: getSpecies(TREES[Math.floor(rng() * TREES.length)]),
    height: 8 + rng() * 6,
    spread: 6 + rng() * 5,
    // Nearer and farther by turns, so that the line has a depth to it.
    back: 5 + (i % 3) * DEPTH * 0.32 + rng() * DEPTH * 0.3,
    detail: 0.11,
  }));
  return out;
}
