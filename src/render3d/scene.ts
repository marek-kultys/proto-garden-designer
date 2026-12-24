import { flatFacing } from '../model/flat';
import { isInView, sight, type Observer } from '../model/panorama';
import { plantState } from '../model/plantState';
import { baseHeightOf, footprints, standingHeightAt } from '../model/structures';
import { groundAt, terrainOf } from '../model/terrain';
import { pointInPolygon } from '../model/geometry';
import type { PlantInstance, Plot, Site, Structure, TimeState } from '../model/types';
import { build, type BuiltMeshes } from './built';
import { growBackdrop } from './backdrop';
import { crumble, growLawn, type GroundPlan, type SoilPatch } from './ground';
import { Mesh3 } from './mesh';
import { emptyMeshes, growPlant, type GardenMeshes } from './plant';

/**
 * The whole garden, as triangles, for one moment and one place to stand.
 *
 * Every height comes from the functions the sketch uses, so a plant in a raised
 * bed on a slope stands exactly where the 360° view stands it. No drawing
 * happens here and no browser is needed, which is what lets it be tested.
 */
export interface GardenView {
  plot: Plot;
  plants: PlantInstance[];
  structures: Structure[];
  site: Site;
  time: TimeState;
  observer: Observer;
}

export interface Garden {
  plants: GardenMeshes;
  /** Trees beyond the garden, which stand in for whatever is really there. */
  backdrop: GardenMeshes;
  built: BuiltMeshes;
  lawn: Mesh3;
  ground: GroundPlan;
}

/** Leaves stop being told apart at about this many metres. */
const CLOSE = 7;

export function planGround(view: GardenView): GroundPlan {
  const terrain = terrainOf(view.plot, view.site);
  const patches: SoilPatch[] = [];
  for (const plant of view.plants) {
    const { size } = plantState(plant, view.time, view.site);
    if (view.structures.some((s) => s.kind === 'bed' && pointInPolygon(plant, s.points))) continue;
    // A tree keeps a small ring; a perennial fills its own patch and a bit more.
    patches.push({ x: plant.x, y: plant.y, r: Math.min(0.75, size.spread * 0.5) + 0.16 });
  }
  return { plot: view.plot, terrain, patches, covered: view.structures.flatMap(footprints) };
}

export function buildGarden(
  view: GardenView,
  blades: number,
  leafiness = 1,
  /** False when photographs of the real surroundings leave no gap to fill. */
  scenery = true,
): Garden {
  const { structures, observer, site, time } = view;
  const ground = planGround(view);
  const heightAt = (p: { x: number; y: number }) => groundAt(ground.terrain, p);
  const plants = emptyMeshes();
  const built: BuiltMeshes = { masonry: new Mesh3(), timber: new Mesh3(), soil: new Mesh3() };

  for (const plant of view.plants) {
    const { species, size, phase } = plantState(plant, time, site);
    const seen = sight(observer, plant, site);
    const near = Math.min(1, CLOSE / Math.max(0.1, seen.distance - size.spread / 2));
    // Behind the camera a plant still throws a shadow into the picture, but
    // nobody will ever count its leaves.
    const inFrame = isInView(seen, size.spread, 110);
    growPlant(
      {
        at: [plant.x, standingHeightAt(plant, structures, heightAt), plant.y],
        species,
        size,
        phase,
        seed: plant.seed,
        facing: flatFacing(plant),
        // Never so coarse that a garden plant reads as cardboard; only the
        // backdrop, far beyond it, goes lower.
        detail: Math.max(0.3, (inFrame ? near : 0.3) * leafiness),
      },
      plants,
    );
  }
  for (const s of structures) {
    build(s, baseHeightOf(s, heightAt), built);
    if (s.kind !== 'bed') continue;
    const xs = s.points.map((p) => p.x);
    const ys = s.points.map((p) => p.y);
    const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    const r = Math.hypot(Math.max(...xs) - middle.x, Math.max(...ys) - middle.y);
    const top = baseHeightOf(s, heightAt) + s.height;
    crumble({ ...middle, r }, (x, y) => (pointInPolygon({ x, y }, s.points) ? top : null), built.soil);
  }
  for (const patch of ground.patches) {
    crumble(patch, (x, y) => (ground.covered.some((c) => pointInPolygon({ x, y }, c)) ? null : heightAt({ x, y })), built.soil);
  }

  const lawn = new Mesh3();
  const turn = ((observer.heading + site.northAngle - 90) * Math.PI) / 180;
  growLawn(ground, observer, { x: Math.cos(turn), y: Math.sin(turn) }, blades, lawn);
  const backdrop = scenery ? growBackdrop(view, ground, leafiness) : emptyMeshes();
  return { plants, backdrop, built, lawn, ground };
}
