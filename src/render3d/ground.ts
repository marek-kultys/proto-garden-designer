import { mulberry32 } from '../render/sketch';
import { pointInPolygon, polygonBounds } from '../model/geometry';
import { groundAt, type Terrain } from '../model/terrain';
import type { Plot, Vec2 } from '../model/types';
import { Mesh3, type Tint } from './mesh';
import type { V3 } from './space';

/**
 * The ground: lawn, with turned soil where things are planted.
 *
 * The app does not record what the ground is made of, so this is an assumption
 * and `PRODUCT.md` says so. Soil under the planting is one too, but a mild one:
 * nobody plants a geranium in turf, and drawing it that way is what made an
 * otherwise convincing picture look wrong.
 */

/** How far past the plot the painted ground runs before plain grass takes over. */
const MARGIN = 14;
/** Past this the ground stops following the slope, or a hillside climbs for ever. */
const SLOPE_REACH = 10;
const FAR = 160;

/** Ground a plant has been dug into: a rough disc. */
export interface SoilPatch {
  x: number;
  y: number;
  r: number;
}

export interface GroundPlan {
  plot: Plot;
  terrain: Terrain;
  patches: SoilPatch[];
  /** Ground covered by something built, where no grass grows. */
  covered: Vec2[][];
}

export function groundHeight(plan: GroundPlan, x: number, y: number): number {
  const b = polygonBounds(plan.plot);
  return groundAt(plan.terrain, {
    x: Math.max(b.minX - SLOPE_REACH, Math.min(b.maxX + SLOPE_REACH, x)),
    y: Math.max(b.minY - SLOPE_REACH, Math.min(b.maxY + SLOPE_REACH, y)),
  });
}

/** The edge of a soil patch wanders, so that neighbours join into a border. */
function edgeOf(patch: SoilPatch, x: number, y: number): number {
  const turn = Math.atan2(y - patch.y, x - patch.x);
  return patch.r * (1 + 0.09 * Math.sin(turn * 5 + patch.x * 3) + 0.06 * Math.sin(turn * 9 + patch.y * 5));
}

function inSoil(plan: GroundPlan, x: number, y: number): boolean {
  return plan.patches.some((p) => Math.hypot(x - p.x, y - p.y) < edgeOf(p, x, y));
}

export interface PaintedGround {
  mesh: Mesh3;
  image: HTMLCanvasElement;
}

export function paintGround(plan: GroundPlan, pixels: number): PaintedGround {
  const b = polygonBounds(plan.plot);
  const side = Math.max(b.maxX - b.minX, b.maxY - b.minY) + MARGIN * 2;
  const left = (b.minX + b.maxX) / 2 - side / 2;
  const top = (b.minY + b.maxY) / 2 - side / 2;
  const perMetre = pixels / side;

  const image = document.createElement('canvas');
  image.width = pixels;
  image.height = pixels;
  const ctx = image.getContext('2d');
  if (ctx === null) throw new Error('this browser would not give a canvas to paint the ground on');
  const rng = mulberry32(4711);

  ctx.fillStyle = '#626b42';
  ctx.fillRect(0, 0, pixels, pixels);
  const at = (p: Vec2): [number, number] => [(p.x - left) * perMetre, (p.y - top) * perMetre];
  // Inside the plot, a kept lawn; outside, whatever the neighbours have.
  ctx.beginPath();
  plan.plot.forEach((p, i) => (i === 0 ? ctx.moveTo(...at(p)) : ctx.lineTo(...at(p))));
  ctx.closePath();
  ctx.fillStyle = '#5a6b38';
  ctx.fill();
  // Broad patches of lighter and darker grass, then the fine speckle over them.
  for (let i = 0; i < 700; i += 1) {
    const r = (0.3 + rng() * 1.3) * perMetre;
    const x = rng() * pixels;
    const y = rng() * pixels;
    const blot = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = rng() > 0.5 ? '118, 138, 62' : '52, 70, 30';
    blot.addColorStop(0, `rgba(${c}, 0.17)`);
    blot.addColorStop(1, `rgba(${c}, 0)`);
    ctx.fillStyle = blot;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.fillStyle = '#45341f';
  for (const patch of plan.patches) {
    ctx.beginPath();
    for (let i = 0; i <= 48; i += 1) {
      const turn = (i / 48) * Math.PI * 2;
      const x = patch.x + Math.cos(turn);
      const y = patch.y + Math.sin(turn);
      const r = edgeOf(patch, x, y);
      const p = at({ x: patch.x + Math.cos(turn) * r, y: patch.y + Math.sin(turn) * r });
      if (i === 0) ctx.moveTo(...p);
      else ctx.lineTo(...p);
    }
    ctx.fill();
  }
  for (let i = 0; i < pixels * 90; i += 1) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 246, 200, 0.07)' : 'rgba(12, 14, 4, 0.12)';
    ctx.fillRect(rng() * pixels, rng() * pixels, 1 + rng() * 2.4, 1 + rng() * 2.4);
  }

  const mesh = new Mesh3();
  const white: Tint = [1, 1, 1];
  const steps = 48;
  const n: V3 = [plan.terrain.gradient * plan.terrain.ux, 1, plan.terrain.gradient * plan.terrain.uy];
  for (let j = 0; j <= steps; j += 1) {
    for (let i = 0; i <= steps; i += 1) {
      // The outermost ring is flung out to the horizon, carrying the colour of
      // the edge with it.
      const fling = (k: number) => (k === 0 ? -FAR : k === steps ? FAR : 0);
      const x = left + (i / steps) * side;
      const y = top + (j / steps) * side;
      const h = groundHeight(plan, x + fling(i), y + fling(j));
      mesh.vertex([x + fling(i), h, y + fling(j)], n, white, i / steps, 1 - j / steps);
    }
  }
  const row = steps + 1;
  for (let j = 0; j < steps; j += 1) {
    for (let i = 0; i < steps; i += 1) {
      const a = j * row + i;
      mesh.indices.push(a, a + row, a + row + 1, a, a + row + 1, a + 1);
    }
  }
  return { mesh, image };
}

/**
 * Real blades of grass, near enough to the camera to be told apart.
 *
 * As many again fall in each doubling of the distance, and they widen as they
 * recede, so the lawn thins into the painted ground without a visible edge.
 */
export function growLawn(
  plan: GroundPlan,
  eye: Vec2,
  facing: Vec2,
  count: number,
  into: Mesh3,
): void {
  const rng = mulberry32(90210);
  const heading = Math.atan2(facing.y, facing.x);
  for (let i = 0; i < count; i += 1) {
    const r = 1.2 * 28 ** rng();
    const turn = heading + (rng() - 0.5) * 2.1;
    const x = eye.x + Math.cos(turn) * r;
    const y = eye.y + Math.sin(turn) * r;
    if (inSoil(plan, x, y)) continue;
    if (plan.covered.some((poly) => pointInPolygon({ x, y }, poly))) continue;
    const kept = pointInPolygon({ x, y }, plan.plot);
    const tall = (kept ? 0.032 : 0.075) * (0.6 + rng() * 0.8) * (1 + r * 0.012);
    const wide = 0.0034 * Math.max(1, r / 2.2);
    const base = groundHeight(plan, x, y);
    const spin = rng() * Math.PI * 2;
    const lean = tall * (0.2 + rng() * 0.6);
    const tone = 0.7 + rng() * 0.6;
    const c: Tint = kept ? [0.115 * tone, 0.165 * tone, 0.05 * tone] : [0.135 * tone, 0.16 * tone, 0.062 * tone];
    const side: V3 = [Math.cos(spin) * wide, 0, Math.sin(spin) * wide];
    const up: V3 = [0, 1, 0];
    const a = into.vertex([x - side[0], base, y - side[2]], up, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], 0, 0);
    into.vertex([x + side[0], base, y + side[2]], up, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], 1, 0);
    into.vertex([x + Math.sin(spin) * lean, base + tall, y - Math.cos(spin) * lean], up, c, 0.5, 1);
    into.indices.push(a, a + 1, a + 2);
  }
}

/** Clods, so that bare soil catches the light instead of lying flat as paint. */
export function crumble(
  area: { x: number; y: number; r: number },
  heightAt: (x: number, y: number) => number | null,
  into: Mesh3,
): void {
  const rng = mulberry32(Math.round(area.x * 1000 + area.y * 77) ^ 0x51ed);
  const n = Math.min(900, Math.round(area.r * area.r * Math.PI * 170));
  for (let i = 0; i < n; i += 1) {
    const turn = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * area.r;
    const x = area.x + Math.cos(turn) * r;
    const y = area.y + Math.sin(turn) * r;
    const h = heightAt(x, y);
    if (h === null) continue;
    const s = 0.008 + rng() ** 2 * 0.026;
    const tone = 0.6 + rng() * 0.7;
    const c: Tint = [0.062 * tone, 0.036 * tone, 0.017 * tone];
    const peak: V3 = [x, h + s * 0.8, y];
    const ring = [0, 1, 2].map((k): V3 => [
      x + Math.cos(turn + k * 2.094) * s,
      h - 0.002,
      y + Math.sin(turn + k * 2.094) * s,
    ]);
    for (let k = 0; k < 3; k += 1) into.face(ring[k], peak, peak, ring[(k + 1) % 3], c);
  }
}
