import { flatShadow } from './flat';
import { polygonBounds, pointInPolygon } from './geometry';
import { getSpecies, isTrainedFlat } from './plants';
import { phaseAt } from './phenology';
import { plantAge, sizeAt } from './growth';
import { dayLength, solarPosition } from './sun';
import { casterOf, groundOffsetAt, sweptPolygons } from './structures';
import { shadowCastOnSlope, terrainOf } from './terrain';
import type {
  Phase,
  PlantInstance,
  Plot,
  Site,
  Species,
  Structure,
  TimeState,
  Vec2,
} from './types';

/**
 * How much light a canopy stops.
 *
 * A bare deciduous tree is not transparent — a winter birch still takes maybe a
 * quarter of the light out — while a clipped yew is very nearly opaque. Running
 * this off `leafCover` is what makes the shade map change with the season slider
 * as well as with the sun.
 */
export function canopyDensity(species: Species, phase: Phase): number {
  if (phase.dormant) return 0;
  switch (species.foliage) {
    case 'evergreen':
      if (species.type === 'conifer') return 0.92;
      // A climber is a sheet of leaves on a support, denser than a shrub's
      // canopy and with nothing to see through behind it.
      return species.type === 'climber' ? 0.85 : 0.75;
    case 'herbaceous':
      return 0.35 * phase.leafCover;
    default: {
      const bare = species.type === 'tree' ? 0.22 : 0.15;
      return bare + (0.72 - bare) * phase.leafCover;
    }
  }
}

export interface ShadeGrid {
  cols: number;
  rows: number;
  cellSize: number;
  originX: number;
  originY: number;
  /** Direct sun hours per cell; -1 outside the plot. */
  hours: Float32Array;
  /** Daylight hours available on this day — the ceiling for any cell. */
  maxHours: number;
  /** Fractions of the plot in each band, 0–1. */
  bands: { fullSun: number; partial: number; shade: number };
  /** The hour thresholds those bands were counted against. */
  thresholds: { fullSun: number; partial: number };
}

const FULL_SUN_HOURS = 6;
const PARTIAL_HOURS = 3;

/**
 * "Full sun means six hours or more" is a growing-season rule of thumb, and it
 * quietly stops meaning anything in winter: six hours out of an eight-hour
 * December day is 72% of all available light, so almost nothing clears it and
 * the map reads as uniformly shaded. Capping the thresholds at a share of the
 * daylight keeps the familiar figures exactly through spring and summer while
 * still saying something useful about a January afternoon.
 */
export function bandThresholds(maxHours: number): { fullSun: number; partial: number } {
  return {
    fullSun: Math.min(FULL_SUN_HOURS, 0.55 * maxHours),
    partial: Math.min(PARTIAL_HOURS, 0.25 * maxHours),
  };
}

export interface ShadeOptions {
  /** Metres per grid cell. */
  cellSize?: number;
  /** Minutes between sun samples through the day. */
  stepMinutes?: number;
  maxCells?: number;
}

/** The squares the plot is measured in, and what has been worked out for each. */
interface Cells {
  cols: number;
  rows: number;
  cellSize: number;
  originX: number;
  originY: number;
  /** Whether each square's middle is on the plot. */
  inside: Uint8Array;
  /** The share of the sun reaching each square at the moment being measured. */
  transmit: Float32Array;
}

function cellsOver(plot: Plot, wanted: number, maxCells: number): Cells {
  const bounds = polygonBounds(plot);
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.max(1, bounds.maxY - bounds.minY);
  const cellSize = Math.max(wanted, width / maxCells, height / maxCells);
  const cols = Math.max(1, Math.ceil(width / cellSize));
  const rows = Math.max(1, Math.ceil(height / cellSize));

  const inside = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = {
        x: bounds.minX + (c + 0.5) * cellSize,
        y: bounds.minY + (r + 0.5) * cellSize,
      };
      inside[r * cols + c] = pointInPolygon(p, plot) ? 1 : 0;
    }
  }
  return {
    cols,
    rows,
    cellSize,
    originX: bounds.minX,
    originY: bounds.minY,
    inside,
    transmit: new Float32Array(cols * rows),
  };
}

/** The squares a box in plot metres can touch, so nothing walks the whole plot. */
function cellRange(cells: Cells, minX: number, minY: number, maxX: number, maxY: number) {
  const { cols, rows, cellSize, originX, originY } = cells;
  return {
    c0: Math.max(0, Math.floor((minX - originX) / cellSize)),
    c1: Math.min(cols - 1, Math.ceil((maxX - originX) / cellSize)),
    r0: Math.max(0, Math.floor((minY - originY) / cellSize)),
    r1: Math.min(rows - 1, Math.ceil((maxY - originY) / cellSize)),
  };
}

/**
 * Take `keep` of the light off every cell the polygon covers.
 *
 * Walls, raised beds and anything grown flat all shade a piece of ground rather
 * than an ellipse of it, so they all end up here.
 */
function shadePolygon(cells: Cells, poly: Vec2[], keep: number): void {
  if (poly.length < 3) return;
  const { cols, cellSize, originX, originY, inside, transmit } = cells;
  const box = polygonBounds(poly);
  const { c0, c1, r0, r1 } = cellRange(cells, box.minX, box.minY, box.maxX, box.maxY);

  for (let r = r0; r <= r1; r++) {
    const y = originY + (r + 0.5) * cellSize;
    for (let c = c0; c <= c1; c++) {
      const idx = r * cols + c;
      if (!inside[idx] || transmit[idx] === 0) continue;
      const x = originX + (c + 0.5) * cellSize;
      if (pointInPolygon({ x, y }, poly)) transmit[idx] *= keep;
    }
  }
}

/** The longest shadow measured, in metres. Longer than any plot. */
const LONGEST_SHADOW = 60;

/** A canopy's shadow: its own circle, stretched along the ground from the sun. */
function shadeCanopy(cells: Cells, caster: Caster, cast: ShadowCast): void {
  const { cols, cellSize, originX, originY, inside, transmit } = cells;
  const { ux, uy, reach } = cast;
  const len = Math.min(LONGEST_SHADOW, caster.size.height * reach);
  const a = caster.size.spread / 2 + len / 2;
  const b = caster.size.spread / 2;
  if (a <= 0 || b <= 0) return;
  // The shadow of something standing `base` metres up starts that much further
  // along the ground before it begins.
  const lift = Math.min(LONGEST_SHADOW, caster.base * reach);
  const cx = caster.plant.x + ux * (lift + len / 2);
  const cy = caster.plant.y + uy * (lift + len / 2);
  const rad = a + b;
  const { c0, c1, r0, r1 } = cellRange(cells, cx - rad, cy - rad, cx + rad, cy + rad);
  const keep = 1 - caster.density;

  for (let r = r0; r <= r1; r++) {
    const py = originY + (r + 0.5) * cellSize - cy;
    const rowBase = r * cols;
    for (let c = c0; c <= c1; c++) {
      if (!inside[rowBase + c]) continue;
      const px = originX + (c + 0.5) * cellSize - cx;
      const along = (px * ux + py * uy) / a;
      const across = (px * -uy + py * ux) / b;
      if (along * along + across * across <= 1) transmit[rowBase + c] *= keep;
    }
  }
}

type ShadowCast = ReturnType<typeof shadowCastOnSlope>;
type Caster = ReturnType<typeof castersOf>[number];
type BuiltCaster = NonNullable<ReturnType<typeof casterOf>>;

/** Each plant's size and density, settled once for this year and day. */
function castersOf(plants: PlantInstance[], structures: Structure[], site: Site, time: TimeState) {
  return plants
    .map((plant) => {
      const species = getSpecies(plant.speciesId);
      const phase = phaseAt(species, time.doy, site);
      const size = sizeAt(species, plantAge(plant.plantedAge, time.year));
      // A plant in a raised bed starts from the top of it, so its shadow both
      // lengthens and starts further out. Ignoring this would make a bed purely
      // cosmetic in the one view where it does measurable work.
      const base = groundOffsetAt(plant, structures);
      // Anything grown flat is shaded as the band it occupies rather than as a
      // disc of its spread; see `flat.ts` for why that is not a detail.
      const flat = isTrainedFlat(species);
      return { plant, size, base, flat, density: canopyDensity(species, phase) };
    })
    .filter((c) => c.density > 0.01);
}

/** Everything's shadow at one moment, left in `cells.transmit`. */
function castShadows(
  cells: Cells,
  casters: Caster[],
  built: BuiltCaster[],
  cast: ShadowCast,
): void {
  for (const caster of casters) {
    if (caster.flat) {
      const ground = flatShadow(caster.plant, caster.size, caster.base, cast, LONGEST_SHADOW);
      shadePolygon(cells, ground, 1 - caster.density);
    } else {
      shadeCanopy(cells, caster, cast);
    }
  }
  for (const structure of built) {
    const drop = Math.min(LONGEST_SHADOW, structure.height * cast.reach);
    // A bed can be concave, so its swept ground is several polygons rather than
    // one hull. They overlap, which is harmless only because a built thing is
    // opaque: nothing survives being shaded twice.
    for (const foot of structure.footprints) {
      for (const part of sweptPolygons(foot, cast.ux * drop, cast.uy * drop)) {
        shadePolygon(cells, part, structure.transmission);
      }
    }
  }
}

/** Everything off the plot reads -1, so nothing reports the sun on it. */
function markOutside(hours: Float32Array, inside: Uint8Array): void {
  for (let i = 0; i < hours.length; i++) if (!inside[i]) hours[i] = -1;
}

/** The share of the plot in each band, leaving out what `markOutside` marked. */
function countBands(
  hours: Float32Array,
  thresholds: ShadeGrid['thresholds'],
): ShadeGrid['bands'] {
  let full = 0;
  let partial = 0;
  let shaded = 0;
  for (let i = 0; i < hours.length; i++) {
    if (hours[i] < 0) continue;
    if (hours[i] >= thresholds.fullSun) full++;
    else if (hours[i] >= thresholds.partial) partial++;
    else shaded++;
  }
  const total = full + partial + shaded;
  if (total === 0) return { fullSun: 0, partial: 0, shade: 0 };
  return { fullSun: full / total, partial: partial / total, shade: shaded / total };
}

/**
 * Accumulated hours of direct sun per square metre of plot, for one day.
 *
 * Walks the sun across the sky in fifteen-minute steps and, at each step,
 * projects every plant's canopy onto the ground as an ellipse stretched along
 * the shadow direction. Cells inside an ellipse keep only the light that gets
 * through the canopy above them, so overlapping shadows compound the way real
 * ones do.
 *
 * Walls and raised beds cast too, and they are the reason this map is worth
 * looking at on a small plot: a two-metre south boundary wall decides the whole
 * character of the bed in front of it, and it does so on the shortest day far
 * more than on the longest. They are swept polygons rather than ellipses, and
 * opaque rather than dappled.
 */
export function computeShadeGrid(
  plot: Plot,
  plants: PlantInstance[],
  site: Site,
  time: TimeState,
  calendarYear: number,
  structures: Structure[] = [],
  opts: ShadeOptions = {},
): ShadeGrid {
  const cells = cellsOver(plot, opts.cellSize ?? 0.25, opts.maxCells ?? 150);
  const { cols, rows, cellSize, originX, originY, inside, transmit } = cells;
  const hours = new Float32Array(cols * rows);
  const day = dayLength(site, time.doy, calendarYear);
  const maxHours = Math.max(0, day.daylight);
  const thresholds = bandThresholds(maxHours);
  const grid = { cols, rows, cellSize, originX, originY, hours, maxHours, thresholds };
  if (day.sunrise === null || day.sunset === null || day.daylight <= 0) {
    return { ...grid, bands: { fullSun: 0, partial: 0, shade: 1 } };
  }

  const terrain = terrainOf(plot, site);
  const casters = castersOf(plants, structures, site, time);
  const built = structures.map(casterOf).filter((c): c is BuiltCaster => c !== null);

  // Midpoint rule over the daylight window: every sample sits strictly inside
  // it, and the sub-intervals sum to the day length exactly. Stepping from
  // sunrise in fixed increments instead would drop a partial interval at dusk
  // and skip the samples nearest each end for having the sun too low, so a spot
  // in the open would report noticeably less sun than there was daylight.
  const steps = Math.max(1, Math.ceil(day.daylight / ((opts.stepMinutes ?? 15) / 60)));
  const step = day.daylight / steps;

  for (let i = 0; i < steps; i++) {
    const sun = solarPosition(site, time.doy, day.sunrise + (i + 0.5) * step, calendarYear);
    transmit.fill(1);
    // At a fraction of a degree the shadow is longer than any plot and has no
    // useful direction, so that sample counts as open ground.
    if (sun.altitude > 0.05) {
      /*
       * `reach` in here is how far a shadow travels per metre of height, over
       * this ground. On the level it is 1/tan(altitude). Thrown downhill it
       * chases ground that is falling away beneath it and reaches much further;
       * thrown uphill the ground rises to meet it and it is cut short. Since
       * the fall is one plane and the shadow direction is one bearing, this is
       * a single number for the whole plot at each step of the day.
       */
      const cast = shadowCastOnSlope(terrain, sun.altitude, sun.azimuth, site.northAngle);
      castShadows(cells, casters, built, cast);
    }
    for (let c = 0; c < hours.length; c++) {
      if (inside[c]) hours[c] += step * transmit[c];
    }
  }

  markOutside(hours, inside);
  return { ...grid, bands: countBands(hours, thresholds) };
}

export function shadeBandLabel(hours: number, thresholds: { fullSun: number; partial: number }): string {
  if (hours < 0) return '';
  if (hours >= thresholds.fullSun) return 'full sun';
  if (hours >= thresholds.partial) return 'partial shade';
  return 'shade';
}

export { FULL_SUN_HOURS, PARTIAL_HOURS };
