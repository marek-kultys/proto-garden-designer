import { ShapeUtils, Vector2 } from 'three';
import { segmentsOf } from '../model/structures';
import type { Structure, Vec2 } from '../model/types';
import { Mesh3, type Tint } from './mesh';
import type { V3 } from './space';

/**
 * Walls and raised beds, standing where the plan puts them.
 *
 * The app knows a wall's height and thickness but not what it is made of. A
 * thick one is drawn as pale masonry and a thin one as timber boards, which is
 * the same distinction `PRODUCT.md` draws between a garden wall and a fence.
 */
export const FENCE_THICKNESS = 0.12;
/** Built down past the ground, so that a slope never shows daylight under it. */
const FOOTING = 1.5;
const RIM = 0.05;

export interface BuiltMeshes {
  masonry: Mesh3;
  timber: Mesh3;
  soil: Mesh3;
}

function box(
  mesh: Mesh3,
  a: Vec2,
  b: Vec2,
  thickness: number,
  bottom: number,
  top: number,
  tint: Tint,
): void {
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  if (long < 1e-6) return;
  const ux = (b.x - a.x) / long;
  const uy = (b.y - a.y) / long;
  // Run on by half a thickness at each end, so that corners close.
  const half = thickness / 2;
  const p = { x: a.x - ux * half, y: a.y - uy * half };
  const q = { x: b.x + ux * half, y: b.y + uy * half };
  const nx = -uy * half;
  const ny = ux * half;
  const at = (v: Vec2, side: number, h: number): V3 => [v.x + nx * side, h, v.y + ny * side];
  const u = (long + thickness) / 0.6;
  const v = (top - bottom) / 0.6;
  mesh.face(at(p, 1, bottom), at(q, 1, bottom), at(q, 1, top), at(p, 1, top), tint, u, v);
  mesh.face(at(q, -1, bottom), at(p, -1, bottom), at(p, -1, top), at(q, -1, top), tint, u, v);
  mesh.face(at(q, 1, bottom), at(q, -1, bottom), at(q, -1, top), at(q, 1, top), tint, 0.3, v);
  mesh.face(at(p, -1, bottom), at(p, 1, bottom), at(p, 1, top), at(p, -1, top), tint, 0.3, v);
  mesh.face(at(p, 1, top), at(q, 1, top), at(q, -1, top), at(p, -1, top), tint, u, 0.3);
}

/** `base` is the height of the ground under the middle of the structure. */
export function build(structure: Structure, base: number, out: BuiltMeshes): void {
  const top = base + structure.height;
  if (structure.kind === 'wall') {
    const fence = structure.thickness < FENCE_THICKNESS;
    for (const s of segmentsOf(structure)) {
      box(
        fence ? out.timber : out.masonry,
        s.a,
        s.b,
        structure.thickness,
        base - FOOTING,
        top,
        fence ? [0.27, 0.19, 0.115] : [0.62, 0.54, 0.43],
      );
    }
    return;
  }
  for (const s of segmentsOf(structure)) {
    box(out.timber, s.a, s.b, RIM, base - FOOTING, top + 0.012, [0.23, 0.165, 0.105]);
  }
  const outline = structure.points.map((p) => new Vector2(p.x, p.y));
  const first = structure.points.map((p) =>
    out.soil.vertex([p.x, top, p.y], [0, 1, 0], [0.058, 0.034, 0.016], p.x, p.y),
  );
  for (const [a, b, c] of ShapeUtils.triangulateShape(outline, [])) {
    out.soil.indices.push(first[a], first[b], first[c]);
  }
}
