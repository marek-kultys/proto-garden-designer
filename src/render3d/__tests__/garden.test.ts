import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../model/plants';
import { rectanglePlot } from '../../model/geometry';
import { plantState } from '../../model/plantState';
import { angleDelta, bearingOf, eyeElevation, type Observer } from '../../model/panorama';
import type { PlantInstance, Site, Structure } from '../../model/types';
import { CLEARING } from '../backdrop';
import { boundsOf } from '../mesh';
import { allMeshes, emptyMeshes, growPlant } from '../plant';
import { buildGarden, type GardenView } from '../scene';
import { WIDEST_LENS, length, sunDirection, verticalField, viewDirection } from '../space';
import { groundHeight } from '../ground';

/**
 * The 3D garden against the garden it is a picture of.
 *
 * None of this looks at a pixel. What it holds is the promise the picture makes
 * to a customer: that a plant is as tall and as wide as the design says, that
 * nothing planted goes missing, that it stands where it was put, and that the
 * sun is where the sun would be.
 */
const SITE: Site = {
  latitude: 51.51,
  longitude: -0.13,
  altitude: 11,
  northAngle: 0,
  dst: true,
  label: 'London',
  slopeFall: 0,
  slopeDirection: 180,
};
const OBSERVER: Observer = { x: 7, y: 9, heading: 0, fov: 90, pitch: 0, eyeHeight: 1.6, groundHeight: 0 };
const plantOf = (speciesId: string, x = 7, y = 4): PlantInstance => ({
  id: speciesId, speciesId, x, y, seed: 4242, plantedAge: 0, facing: 0,
});
const view = (over: Partial<GardenView> = {}): GardenView => ({
  plot: rectanglePlot(14, 10),
  plants: [],
  structures: [],
  site: SITE,
  time: { doy: 180, hour: 13, year: 10 },
  observer: OBSERVER,
  ...over,
});

function grown(speciesId: string, doy: number, year = 10) {
  const plant = plantOf(speciesId);
  const state = plantState(plant, { doy, hour: 13, year }, SITE);
  const out = emptyMeshes();
  growPlant({ at: [0, 0, 0], ...state, seed: plant.seed, facing: 0, detail: 1 }, out);
  return { out, state, box: boundsOf(allMeshes(out)) };
}

describe('every plant in the library can be grown', () => {
  // The day each one is most itself, so that a snowdrop is not looked for in June.
  const bestDay = (id: string) => {
    let best = { doy: 180, score: -1 };
    for (let doy = 5; doy < 365; doy += 12) {
      const { phase } = plantState(plantOf(id), { doy, hour: 13, year: 10 }, SITE);
      const score = phase.dormant ? -1 : phase.leafCover + phase.flower;
      if (score > best.score) best = { doy, score };
    }
    return best.doy;
  };

  it.each(SPECIES.map((s) => [s.id]))('%s is there, and the size it should be', (id) => {
    const { box, state } = grown(id, bestDay(id));
    expect(box).not.toBeNull();
    if (box === null) return;
    const { height, spread } = state.size;
    const tall = box.max[1];
    const wide = Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2]);
    // Sprigs and petals overhang the measured size, as they do outdoors; on a
    // plant a hand high that overhang is a larger share of it.
    expect(tall).toBeGreaterThan(height * 0.6);
    expect(tall).toBeLessThan(height * 1.2 + 0.12);
    expect(wide).toBeGreaterThan(spread * 0.55);
    expect(wide).toBeLessThan(spread * 1.3 + 0.15);
  });

  // Bare branches are grown by different rules from leaves, and can outgrow the
  // plan without the test above noticing.
  it('keeps every plant to its size in midwinter too', () => {
    const over = SPECIES.flatMap(({ id }) => {
      const { box, state } = grown(id, 15);
      if (box === null) return [];
      const wide = Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2]);
      const fits = wide < state.size.spread * 1.3 + 0.15 && box.max[1] < state.size.height * 1.2 + 0.12;
      return fits ? [] : [`${id}: ${wide.toFixed(2)} wide for ${state.size.spread.toFixed(2)}`];
    });
    expect(over).toEqual([]);
  });

  it('contains no broken numbers', () => {
    for (const id of ['betula-jacquemontii', 'taxus-baccata', 'miscanthus-indianerin']) {
      for (const mesh of allMeshes(grown(id, 180).out)) {
        expect(mesh.positions.taken().every(Number.isFinite)).toBe(true);
        expect(mesh.normals.taken().every(Number.isFinite)).toBe(true);
      }
    }
  });
});

describe('the seasons', () => {
  const leaves = (id: string, doy: number) =>
    Object.values(grown(id, doy).out.leaves).reduce((n, m) => n + m.vertexCount, 0);

  it('strips a birch in January and leaves its branches', () => {
    expect(leaves('betula-jacquemontii', 180)).toBeGreaterThan(1000);
    expect(leaves('betula-jacquemontii', 15)).toBe(0);
    expect(grown('betula-jacquemontii', 15).out.wood.empty).toBe(false);
  });

  it('keeps an evergreen green', () => {
    expect(leaves('taxus-baccata', 15)).toBeGreaterThan(1000);
  });
});

describe('the same design gives the same picture', () => {
  it('grows an identical plant twice', () => {
    const a = grown('acer-osakazuki', 180).out.leaves.palmate.positions.taken();
    const b = grown('acer-osakazuki', 180).out.leaves.palmate.positions.taken();
    expect(a.length).toBeGreaterThan(0);
    expect(a).toEqual(b);
  });
});

describe('where things stand', () => {
  const bed: Structure = {
    id: 'b', kind: 'bed', height: 0.5, thickness: 0.22, seed: 1,
    points: [{ x: 5, y: 3 }, { x: 9, y: 3 }, { x: 9, y: 6 }, { x: 5, y: 6 }],
  };

  it('stands a plant on the soil of its raised bed, not on the lawn', () => {
    const lowest = (structures: Structure[]) =>
      boundsOf([buildGarden(view({ plants: [plantOf('hosta-halcyon')], structures }), 0).plants.leaves.broad])?.min[1] ?? 0;
    expect(lowest([bed]) - lowest([])).toBeCloseTo(0.5, 5);
  });

  it('builds a wall to its own height', () => {
    const wall: Structure = { id: 'w', kind: 'wall', height: 1.8, thickness: 0.22, seed: 1, points: [{ x: 1, y: 1 }, { x: 9, y: 1 }] };
    expect(boundsOf([buildGarden(view({ structures: [wall] }), 0).built.masonry])?.max[1]).toBeCloseTo(1.8, 5);
  });

  it('follows the slope across the plot', () => {
    const { ground } = buildGarden(view({ site: { ...SITE, slopeFall: 2, slopeDirection: 180 } }), 0);
    // Falling south, which is down the page.
    expect(groundHeight(ground, 7, 0) - groundHeight(ground, 7, 10)).toBeCloseTo(2, 5);
  });
});

describe('the trees beyond the garden', () => {
  const backdrop = (over: Partial<GardenView> = {}) => buildGarden(view(over), 0).backdrop;
  const leafCount = (doy: number) =>
    Object.values(backdrop({ time: { doy, hour: 13, year: 10 } }).leaves).reduce((n, m) => n + m.vertexCount, 0);

  it('stand well clear of the plot, whichever way you look', () => {
    for (const heading of [0, 90, 180, 270]) {
      let nearest = Infinity;
      for (const mesh of allMeshes(backdrop({ observer: { ...OBSERVER, heading } }))) {
        const p = mesh.positions.taken();
        for (let i = 0; i < p.length; i += 3) {
          const dx = Math.max(0 - p[i], 0, p[i] - 14);
          const dz = Math.max(0 - p[i + 2], 0, p[i + 2] - 10);
          nearest = Math.min(nearest, Math.hypot(dx, dz));
        }
      }
      expect(nearest).toBeGreaterThan(CLEARING / 2);
      expect(nearest).toBeLessThan(CLEARING * 2);
    }
  });

  it('keep the seasons', () => {
    expect(leafCount(190)).toBeGreaterThan(1000);
    expect(leafCount(15)).toBe(0);
    expect(backdrop({ time: { doy: 15, hour: 13, year: 10 } }).wood.empty).toBe(false);
  });

  it('are the same trees every time, and never flower', () => {
    const a = backdrop({ time: { doy: 135, hour: 13, year: 10 } });
    const b = backdrop({ time: { doy: 135, hour: 13, year: 10 } });
    expect(a.wood.positions.taken()).toEqual(b.wood.positions.taken());
    expect(Object.values(a.blooms).every((m) => m.empty)).toBe(true);
  });

  it('do not grow with the design, being no part of it', () => {
    const early = backdrop({ time: { doy: 190, hour: 13, year: 1 } }).wood.positions.taken();
    const late = backdrop({ time: { doy: 190, hour: 13, year: 20 } }).wood.positions.taken();
    expect(early).toEqual(late);
  });
});

describe('the sun and the camera', () => {
  it('puts the sun where the compass says', () => {
    const south = sunDirection(30, 180, SITE);
    expect(length(south)).toBeCloseTo(1, 6);
    expect(south[1]).toBeCloseTo(0.5, 6);
    // South is down the page, which is +z.
    expect(south[2]).toBeGreaterThan(0.8);
    expect(sunDirection(10, 90, SITE)[0]).toBeGreaterThan(0.9);
  });

  it.each([0, 90, 200, 315])('looks the way the 360° view looks, facing %i°', (heading) => {
    const site = { ...SITE, northAngle: 25 };
    const d = viewDirection({ ...OBSERVER, heading }, site);
    expect(Math.abs(angleDelta(bearingOf(d[0], d[2], 25), heading))).toBeLessThan(1e-6);
  });

  it('tilts up when the head does', () => {
    expect(viewDirection({ ...OBSERVER, pitch: 30 }, SITE)[1]).toBeCloseTo(0.5, 6);
    expect(eyeElevation(OBSERVER)).toBeCloseTo(1.6, 6);
  });

  it('never opens wider than a flat picture can hold', () => {
    expect(verticalField(180, 16 / 9)).toBe(verticalField(WIDEST_LENS, 16 / 9));
    expect(verticalField(60, 1)).toBeCloseTo(60, 6);
    expect(verticalField(60, 2)).toBeLessThan(verticalField(90, 2));
  });
});
