import { beforeAll, describe, expect, it } from 'vitest';
import { computeShadeGrid } from '../../model/shade';
import { polygonBounds, rectanglePlot } from '../../model/geometry';
import { SPECIES } from '../../model/plants';
import { plantState } from '../../model/plantState';
import { solarPosition } from '../../model/sun';
import type { PlantInstance, Site, Structure, TimeState } from '../../model/types';
import { drawElevation } from '../drawElevation';
import { drawPanorama } from '../drawPanorama';
import { drawPlan } from '../drawPlan';
import { getForm } from '../form';
import { lightingFor } from '../palette';
import { drawPlantElevation, drawPlantPlan } from '../plant';
import { fitViewport } from '../viewport';
import { broken, copiedPixels, installCanvas, marks, record, type Instruction } from './recorder';

/**
 * The drawing code, run for real on a canvas that only takes notes.
 *
 * Ten plants once vanished from the side views every winter, for weeks. The
 * check written for that compares pictures, which needs a browser and one
 * particular machine, so it is run by hand and never before a deploy. These ask
 * the same question of the instructions instead, and ask it of every plant in
 * every month rather than of twenty-one plants on four dates.
 */

const LONDON: Site = {
  latitude: 51.5, longitude: -0.13, altitude: 20, northAngle: 0, dst: true, label: 'London',
};
const HILLSIDE: Site = { ...LONDON, northAngle: 40, slopeFall: 2, slopeDirection: 200 };
const PLOT = rectanglePlot(14, 10);
const MONTHS = Array.from({ length: 12 }, (_, m) => 15 + Math.round(m * 30.4));

const lightAt = (site: Site, time: TimeState) => {
  const sun = solarPosition(site, time.doy, time.hour, 2026);
  return lightingFor(sun.altitude, sun.azimuth);
};

const STRUCTURES: Structure[] = [
  { id: 'w', kind: 'wall', points: [{ x: 1, y: 1 }, { x: 13, y: 1 }], height: 1.2, thickness: 0.25, seed: 1 },
  {
    id: 'b',
    kind: 'bed',
    // Concave, which is what people draw and what has gone wrong before.
    points: [{ x: 2, y: 5 }, { x: 7, y: 5 }, { x: 7, y: 8 }, { x: 5, y: 6 }, { x: 2, y: 8 }],
    height: 0.5,
    thickness: 0.1,
    seed: 2,
  },
];
const PLANTS: PlantInstance[] = SPECIES.map((s, i) => ({
  id: `p${i}`, speciesId: s.id, x: 0.5 + ((i * 1.7) % 13), y: 0.5 + ((i * 2.3) % 9), seed: 1000 + i * 7919, plantedAge: 0,
}));

type View = (ctx: CanvasRenderingContext2D, site: Site, time: TimeState, plants: PlantInstance[]) => void;
const common = (site: Site, time: TimeState, plants: PlantInstance[]) => ({
  plot: PLOT, plants, structures: STRUCTURES, site, time, light: lightAt(site, time), selectedId: 'p3', selectedStructureId: 'b',
});
const sightLine = { a: { x: 0, y: 5 }, b: { x: 14, y: 5 } };
const observer = { x: 7, y: 9, heading: 0, fov: 100, pitch: 5, eyeHeight: 1.6, groundHeight: 0 };
const VIEWS: Record<string, View> = {
  plan: (ctx, site, time, plants) =>
    drawPlan(
      ctx, 900, 600, fitViewport(polygonBounds(PLOT), 900, 600),
      { ...common(site, time, plants), calendarYear: 2026, sightLine, sliceDepth: 20, observer },
      {
        showShadows: true, showGrid: true, showSightLine: true, showObserver: true, renderedFov: 100,
        shadeGrid: computeShadeGrid(PLOT, plants, site, time, 2026, STRUCTURES, { cellSize: 2, stepMinutes: 240 }),
        draftPolygon: [{ x: 1, y: 1 }, { x: 2, y: 3 }], draftCursor: { x: 4, y: 4 },
      },
    ),
  elevation: (ctx, site, time, plants) =>
    drawElevation(ctx, 900, 300, { ...common(site, time, plants), sightLine, sliceDepth: 20 }),
  '360° view': (ctx, site, time, plants) =>
    drawPanorama(ctx, 900, 300, { ...common(site, time, plants), observer }),
};
const MOMENTS: [string, TimeState][] = [
  ['a June afternoon', { doy: 172, hour: 15, year: 8 }],
  ['a January noon', { doy: 15, hour: 12, year: 20 }],
  ['the middle of the night', { doy: 300, hour: 1, year: 0 }],
];

beforeAll(installCanvas);

/**
 * Plants the drawing leaves out in some month while they are standing there:
 * dry winter stems seen from above, and one bare shrub. Found by these tests,
 * not yet put right.
 *
 * Listed so that a new one fails and so that this can only get shorter: a plant
 * that is fixed has to be taken off.
 */
const KNOWN_BLANK = {
  side: ['matteuccia-struthiopteris', 'tamarix-tetrandra'],
  above: [
    'acanthus-mollis', 'achillea-moonshine', 'achillea-terracotta', 'actaea-brunette',
    'astilbe-fanal', 'colchicum-autumnale', 'crocosmia-lucifer', 'darmera-peltata',
    'eremurus-cleopatra', 'hylotelephium-herbstfreude', 'iris-pseudacorus', 'liatris-spicata',
    'matteuccia-struthiopteris', 'persicaria-firetail', 'phlomis-amazone', 'tamarix-tetrandra',
    'verbascum-gainsborough', 'veronicastrum-virginicum',
  ],
};

describe('every plant, in every month', () => {
  const light = lightAt(LONDON, { doy: 172, hour: 13, year: 0 });
  type Draw = typeof drawPlantElevation | typeof drawPlantPlan;

  /** The plants a view leaves blank in some month when there is one to see. */
  const blank = (draw: Draw) => {
    const missing = new Set<string>();
    for (const plant of PLANTS) {
      for (const doy of MONTHS) {
        const { species, phase, size } = plantState(plant, { doy, hour: 12, year: 10 }, LONDON);
        // Wood is there all year. Anything that dies back is let off the few
        // days when it is only just through the soil.
        const showing = Math.max(phase.leafCover, phase.flower, phase.seedhead);
        if (species.foliage === 'herbaceous' && showing < 0.1) continue;
        const { ctx, log } = record();
        const form = getForm(species, plant.seed);
        draw({ ctx, light, pxPerM: 60 }, species, form, phase, size, 0, 0, phase.flowerAge, false);
        if (marks(log) === 0) missing.add(plant.speciesId);
        if (broken(log).length > 0) throw new Error(`${plant.speciesId}, day ${doy}: a bad number was drawn`);
      }
    }
    return [...missing].sort();
  };

  it('is drawn from the side', () => {
    expect(blank(drawPlantElevation)).toEqual(KNOWN_BLANK.side);
  });

  it('is drawn from above', () => {
    expect(blank(drawPlantPlan)).toEqual(KNOWN_BLANK.above);
  });
});

describe('a climber in winter', () => {
  it('is bare wood kept to the band its leaves fill', () => {
    const wisteria = PLANTS.find((p) => p.speciesId === 'wisteria-sinensis');
    if (wisteria === undefined) throw new Error('no wisteria to look at');
    const plan = (doy: number) => {
      const { species, phase, size } = plantState(wisteria, { doy, hour: 12, year: 10 }, LONDON);
      const { ctx, log } = record();
      const light = lightAt(LONDON, { doy: 172, hour: 13, year: 0 });
      const form = getForm(species, wisteria.seed);
      drawPlantPlan({ ctx, light, pxPerM: 60 }, species, form, phase, size, 0, 0, 0, false, 0);
      return log.filter((i) => i.name === 'fill').length;
    };
    expect(plan(15)).toBe(0);
    expect(plan(172)).toBeGreaterThan(5);
  });
});

describe.each(Object.entries(VIEWS))('the %s', (_name, view) => {
  const draw = (site: Site, time: TimeState, plants = PLANTS): Instruction[] => {
    const { ctx, log } = record();
    view(ctx, site, time, plants);
    return log;
  };

  it.each(MOMENTS)('sends nothing to nowhere, on %s', (_moment, time) => {
    for (const site of [LONDON, HILLSIDE]) {
      const log = draw(site, time);
      expect(marks(log)).toBeGreaterThan(10);
      // One bad number and a canvas silently skips the whole shape.
      expect(broken(log)).toEqual([]);
      const count = (name: string) => log.filter((i) => i.name === name).length;
      expect(count('save')).toBe(count('restore'));
    }
  });

  it('draws an empty garden too', () => {
    expect(marks(draw(LONDON, MOMENTS[0][1], []))).toBeGreaterThan(0);
  });

  it('draws the same garden the same way twice', () => {
    // As text, because a gradient carries a function and no two are equal.
    const written = () => JSON.stringify(draw(HILLSIDE, MOMENTS[0][1]));
    expect(written()).toBe(written());
  });

  it('answers to the hour and the season', () => {
    const [june, january] = [MOMENTS[0], MOMENTS[1]].map(([, t]) => JSON.stringify(draw(LONDON, t)));
    expect(june).not.toBe(january);
  });
});

describe('the sun map', () => {
  it('inks the ground a wall shades and leaves open ground clear', () => {
    const { ctx, log } = record();
    VIEWS.plan(ctx, LONDON, MOMENTS[0][1], []);
    const pixels = copiedPixels(log);
    const opacity = pixels === null ? [] : [...pixels].filter((_, i) => i % 4 === 3);
    expect(Math.min(...opacity)).toBeLessThan(10);
    expect(Math.max(...opacity)).toBeGreaterThan(40);
  });
});

describe('the canvas that takes notes', () => {
  // A check that cannot fail is worse than none, so each way a bad number can
  // travel is sent once on purpose.
  it('notices a bad number however it is sent', () => {
    const sent = (draw: (ctx: CanvasRenderingContext2D) => void) => {
      const { ctx, log } = record();
      draw(ctx);
      return broken(log).length;
    };
    const path = new Path2D();
    path.lineTo(1, NaN);
    const scratch = document.createElement('canvas');
    scratch.getContext('2d')?.fillRect(0, 0, Infinity, 1);
    const stop = (at: number, colour: string) => (ctx: CanvasRenderingContext2D) => {
      const g = ctx.createLinearGradient(0, 0, 0, 9);
      g.addColorStop(at, colour);
      ctx.fillStyle = g;
    };
    expect(sent((ctx) => ctx.moveTo(NaN, 0))).toBe(1);
    expect(sent((ctx) => ctx.fill(path))).toBe(1);
    expect(sent((ctx) => { ctx.fillStyle = 'rgba(12, NaN, 40, 0.5)'; })).toBe(1);
    expect(sent((ctx) => { ctx.filter = 'blur(NaNpx)'; })).toBe(1);
    expect(sent(stop(NaN, '#fff'))).toBe(1);
    expect(sent(stop(0, 'rgba(0, 0, 0, NaN)'))).toBe(1);
    expect(sent((ctx) => ctx.drawImage(scratch, 0, 0))).toBe(1);
    expect(sent(stop(0, '#fff'))).toBe(0);
  });
});
