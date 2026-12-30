import { describe, expect, it } from 'vitest';
import { cornerAt, isOnObserver, plantAt, sightHandleAt, structureAt } from '../hits';
import { ovalOutline, ovalHandles } from '../oval';
import type { PlantInstance, Structure } from '../types';

/** Fifty pixels to the metre, so a ten-pixel reach is twenty centimetres. */
const SCALE = 50;

const plant = (id: string, speciesId: string, x: number, y: number): PlantInstance => ({
  id, speciesId, x, y, seed: 1, plantedAge: 0,
});
const wall: Structure = {
  id: 'wall', kind: 'wall', points: [{ x: 0, y: 5 }, { x: 10, y: 5 }], height: 1.8, thickness: 0.2, seed: 1,
};
const bed: Structure = {
  id: 'bed', kind: 'bed', points: [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 6 }, { x: 2, y: 6 }], height: 0.4, thickness: 0.1, seed: 2,
};

describe('which plant is under the cursor', () => {
  const birch = plant('birch', 'betula-jacquemontii', 5, 5);
  const small = plant('small', 'lavandula-hidcote', 6, 5);

  it('is found by its canopy, which grows', () => {
    const edge = { x: 5, y: 6.5 };
    expect(plantAt([birch], 0, edge, SCALE)).toBeUndefined();
    expect(plantAt([birch], 20, edge, SCALE)?.id).toBe('birch');
  });

  it('is the nearer one where two overlap, whatever order they were planted in', () => {
    for (const order of [[birch, small], [small, birch]]) {
      expect(plantAt(order, 20, { x: 5.95, y: 5 }, SCALE)?.id).toBe('small');
    }
  });

  it('stays big enough to touch however far the plan is zoomed out', () => {
    const near = { x: 6.9, y: 5 };
    expect(plantAt([small], 0, near, SCALE)).toBeUndefined();
    expect(plantAt([small], 0, near, 10)?.id).toBe('small');
  });
});

describe('the handles', () => {
  it('takes hold of the viewer and of either end of the sight line', () => {
    const observer = { x: 3, y: 3, heading: 0, fov: 90, pitch: 0, eyeHeight: 1.6, groundHeight: 0 };
    expect(isOnObserver(observer, { x: 3.2, y: 3 }, SCALE)).toBe(true);
    expect(isOnObserver(observer, { x: 3.5, y: 3 }, SCALE)).toBe(false);
    const line = { a: { x: 0, y: 0 }, b: { x: 9, y: 0 } };
    expect(sightHandleAt(line, { x: 0.1, y: 0 }, SCALE)).toBe('a');
    expect(sightHandleAt(line, { x: 9, y: 0.1 }, SCALE)).toBe('b');
    expect(sightHandleAt(line, { x: 4, y: 0 }, SCALE)).toBeNull();
  });

  it('takes hold of a corner, the nearest if two are in reach', () => {
    expect(cornerAt(bed, { x: 6.1, y: 2 }, SCALE)).toBe(1);
    expect(cornerAt(bed, { x: 4, y: 4 }, SCALE)).toBeNull();
    // At one pixel to the metre every corner is in reach at once.
    expect(cornerAt(bed, { x: 5.5, y: 5.5 }, 1)).toBe(2);
  });

  it('offers four handles on an oval, not the many corners that describe it', () => {
    const points = ovalOutline({ x: 0, y: 0 }, { x: 6, y: 4 });
    const oval: Structure = { ...bed, shape: 'oval', points };
    const handles = ovalHandles(points);
    expect(handles).toHaveLength(4);
    handles.forEach((h, i) => expect(cornerAt(oval, h, SCALE)).toBe(i));
    const between = points[Math.round(points.length / 8)];
    expect(cornerAt(oval, between, SCALE)).toBeNull();
  });
});

describe('which wall or bed is under the cursor', () => {
  it('finds a bed anywhere inside it and a wall from a little way off', () => {
    expect(structureAt([bed], { x: 3, y: 3 }, SCALE)?.id).toBe('bed');
    expect(structureAt([wall], { x: 8, y: 5.2 }, SCALE)?.id).toBe('wall');
    expect(structureAt([wall], { x: 8, y: 5.5 }, SCALE)).toBeUndefined();
  });

  it('takes the one drawn last where they cross, because it is on top', () => {
    const crossing = { x: 4, y: 5 };
    expect(structureAt([wall, bed], crossing, SCALE)?.id).toBe('bed');
    expect(structureAt([bed, wall], crossing, SCALE)?.id).toBe('wall');
  });
});
