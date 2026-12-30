import { pointToSegment } from './geometry';
import { plantAge, sizeAt } from './growth';
import { isOval, ovalHandles } from './oval';
import type { Observer } from './panorama';
import { getSpecies } from './plants';
import { coversPoint, segmentsOf } from './structures';
import type { PlantInstance, Structure, Vec2 } from './types';

/**
 * What is under a point on the plan.
 *
 * Asked in metres, with `scale` (pixels to the metre) only to say how much a
 * fingertip covers: a sapling or a thin wall is smaller than anyone can point
 * at, so each has a least size on screen however far the plan is zoomed out.
 */
const PLANT_REACH = 10;
const OBSERVER_REACH = 16;
const HANDLE_REACH = 12;
const CORNER_REACH = 11;
const STRUCTURE_REACH = 12;

const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** The plant whose canopy is under the point; the nearest, where they overlap. */
export function plantAt(
  plants: PlantInstance[],
  year: number,
  p: Vec2,
  scale: number,
): PlantInstance | undefined {
  let best: { plant: PlantInstance; d: number } | undefined;
  for (const plant of plants) {
    const size = sizeAt(getSpecies(plant.speciesId), plantAge(plant.plantedAge, year));
    const d = apart(plant, p);
    if (d > Math.max(size.spread / 2, PLANT_REACH / scale)) continue;
    if (best === undefined || d < best.d) best = { plant, d };
  }
  return best?.plant;
}

export function isOnObserver(observer: Observer, p: Vec2, scale: number): boolean {
  return apart(observer, p) < OBSERVER_REACH / scale;
}

/** Which end of the sight line is under the point, if either. */
export function sightHandleAt(
  line: { a: Vec2; b: Vec2 },
  p: Vec2,
  scale: number,
): 'a' | 'b' | null {
  if (apart(line.a, p) < HANDLE_REACH / scale) return 'a';
  if (apart(line.b, p) < HANDLE_REACH / scale) return 'b';
  return null;
}

/**
 * The corner handle of a structure under the point, by its number.
 *
 * An oval is grabbed by its four axis handles, never by the forty corners that
 * happen to describe it — see `oval.ts`.
 */
export function cornerAt(structure: Structure, p: Vec2, scale: number): number | null {
  const grabbable = isOval(structure) ? ovalHandles(structure.points) : structure.points;
  let best: { index: number; d: number } | null = null;
  for (const [index, corner] of grabbable.entries()) {
    const d = apart(corner, p);
    if (d <= CORNER_REACH / scale && (best === null || d < best.d)) best = { index, d };
  }
  return best === null ? null : best.index;
}

/**
 * The wall or bed under the point, the last drawn first because it is on top.
 *
 * A thin wall is hard to hit exactly, so the test is widened to a comfortable
 * grab distance rather than the true thickness — the same reason a plant is hit
 * by its canopy and not its stem.
 */
export function structureAt(
  structures: Structure[],
  p: Vec2,
  scale: number,
): Structure | undefined {
  return [...structures].reverse().find((structure) => {
    if (coversPoint(structure, p)) return true;
    const reach = Math.max(STRUCTURE_REACH / scale, structure.thickness / 2);
    return segmentsOf(structure).some((seg) => pointToSegment(p, seg.a, seg.b).dist <= reach);
  });
}
