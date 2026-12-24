import { convexHull, type Bounds } from './geometry';
import { bearingOf } from './panorama';
import type { Plot, Vec2 } from './types';

/**
 * Photographs of what is really round the garden, one for each side of it.
 *
 * They are tied to the sides of the *plan*, not to points of the compass. North
 * is a number somebody types, often corrected after the photographs are in, and
 * tied to that the fence behind the shed would swing round behind the pond.
 *
 * The picture itself is not in here. A photograph is a thousand times the size
 * of the rest of a design, so designs — and every undo step of them — carry its
 * id, and `state/photoStore.ts` has the pixels.
 */
export const SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type Side = (typeof SIDES)[number];

export interface SitePhoto {
  side: Side;
  /** Names the picture in the photo store. */
  id: string;
  /** How much the lens took in from left to right, in degrees. */
  fov: number;
  /** Degrees clockwise from facing its side squarely. */
  turn: number;
  /** Degrees above level the middle of the photograph is. */
  pitch: number;
  /** Degrees clockwise the photograph has to be straightened by. */
  roll: number;
}

export type PhotoSetting = 'fov' | 'turn' | 'pitch' | 'roll';

export const PHOTO_RANGE: Record<PhotoSetting, { min: number; max: number; step: number }> = {
  fov: { min: 20, max: 125, step: 1 },
  turn: { min: -60, max: 60, step: 0.5 },
  pitch: { min: -30, max: 30, step: 0.5 },
  roll: { min: -10, max: 10, step: 0.25 },
};

export function clampSetting(setting: PhotoSetting, value: number): number {
  const { min, max } = PHOTO_RANGE[setting];
  return Math.max(min, Math.min(max, value));
}

/** Degrees clockwise from straight up the plan that each side is faced at. */
export const SIDE_ANGLE: Record<Side, number> = { top: 0, right: 90, bottom: 180, left: 270 };

const OUTWARD: Record<Side, Vec2> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
const COMPASS = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'];

/** What a person standing in the garden with a compass would call that side. */
export function compassSide(side: Side, northAngle: number): string {
  const out = OUTWARD[side];
  return COMPASS[Math.round(bearingOf(out.x, out.y, northAngle) / 45) % 8];
}

// ------------------------------------------------------------------- the lens

/** The diagonal of a 35 mm frame, which "equivalent" focal lengths refer to. */
const FRAME_DIAGONAL = 43.27;
/** Phones' ultra-wide and ordinary lenses, as 35 mm equivalents. */
export const WIDE_LENS = 13;
export const MAIN_LENS = 26;

/** Degrees across a photograph of this shape through this lens. */
export function fieldOfView(focal35: number, width: number, height: number): number {
  const across = (FRAME_DIAGONAL * width) / Math.hypot(width, height);
  return (2 * Math.atan(across / 2 / focal35) * 180) / Math.PI;
}

// ------------------------------------------------------------ where they meet

/** How high a photograph is taken from, when it is held up to the eye. */
export const CAMERA_HEIGHT = 1.6;

/** The middle of the plot, always inside it, where the photographs were taken. */
export function standpoint(plot: Plot): Vec2 {
  const hull = convexHull(plot);
  const n = Math.max(1, hull.length);
  return {
    x: hull.reduce((sum, p) => sum + p.x, 0) / n,
    y: hull.reduce((sum, p) => sum + p.y, 0) / n,
  };
}

/**
 * The line the photographs stand on: the plot's outline, without its notches,
 * let out where need be to keep the viewer inside it.
 */
export function photoEdge(plot: Plot, eye: Vec2): Vec2[] {
  const room = 0.6;
  const around = Array.from({ length: 8 }, (_, i) => ({
    x: eye.x + Math.cos((i * Math.PI) / 4) * room,
    y: eye.y + Math.sin((i * Math.PI) / 4) * room,
  }));
  return convexHull([...plot, ...around]);
}

/** Metres from a point inside an outline to it, `angle` degrees clockwise of up the plan. */
export function distanceToEdge(edge: Vec2[], from: Vec2, angle: number): number {
  const a = (angle * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  let far = 0;
  edge.forEach((p, i) => {
    const q = edge[(i + 1) % edge.length];
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const cross = dx * ey - dy * ex;
    if (Math.abs(cross) < 1e-9) return;
    const along = ((p.x - from.x) * ey - (p.y - from.y) * ex) / cross;
    const share = ((p.x - from.x) * dy - (p.y - from.y) * dx) / cross;
    if (share >= -1e-6 && share <= 1 + 1e-6) far = Math.max(far, along);
  });
  return far;
}

/** Which way the corners of the plot are from its middle, for lining a photograph up. */
export function cornerAngles(b: Bounds, from: Vec2): number[] {
  const corners: Vec2[] = [
    { x: b.minX, y: b.minY },
    { x: b.maxX, y: b.minY },
    { x: b.maxX, y: b.maxY },
    { x: b.minX, y: b.maxY },
  ];
  return corners.map((c) => bearingOf(c.x - from.x, c.y - from.y, 0));
}
