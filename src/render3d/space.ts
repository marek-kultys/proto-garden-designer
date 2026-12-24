import { bearingToCanvas } from '../model/sun';
import { facingVector, type Observer } from '../model/panorama';
import type { Site } from '../model/types';

/**
 * Where things are in the 3D scene, and which way they face.
 *
 * The plan is x to the right and y down the page, in metres. The scene keeps
 * both and stands them up: plan x is still x, plan y becomes z, and height is y.
 * Nothing is mirrored or rescaled, so a position read off the plan is the same
 * position here, and north still sits wherever the dial puts it.
 */
export type V3 = readonly [number, number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const lerp = (a: V3, b: V3, t: number): V3 => add(a, scale(sub(b, a), t));
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: V3): number => Math.hypot(a[0], a[1], a[2]);

/** Unit length, or straight up for a vector too short to have a direction. */
export function unit(a: V3): V3 {
  const l = length(a);
  return l < 1e-9 ? [0, 1, 0] : scale(a, 1 / l);
}

/** A direction evenly spread over the whole sphere. */
export function randomDirection(rng: () => number): V3 {
  const y = rng() * 2 - 1;
  const turn = rng() * Math.PI * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  return [Math.cos(turn) * r, y, Math.sin(turn) * r];
}

const RAD = Math.PI / 180;

/** The direction the sunlight comes from, as a unit vector. */
export function sunDirection(altitude: number, azimuth: number, site: Site): V3 {
  const a = bearingToCanvas(azimuth, site.northAngle);
  const flat = Math.cos(altitude * RAD);
  return [Math.cos(a) * flat, Math.sin(altitude * RAD), Math.sin(a) * flat];
}

/** The direction the viewer looks, tilt included, as a unit vector. */
export function viewDirection(observer: Observer, site: Site): V3 {
  const facing = facingVector(observer, site);
  const flat = Math.cos(observer.pitch * RAD);
  return [facing.x * flat, Math.sin(observer.pitch * RAD), facing.y * flat];
}

/**
 * The widest a flat picture may be, in degrees.
 *
 * The 360° view is a cylinder and can open to 180°. A camera projects onto a
 * plane, where everything stretches towards the edges and 180° would need an
 * infinitely wide picture. Ninety is already a very wide lens; past it a round
 * shrub at the side of the frame turns into an egg.
 */
export const WIDEST_LENS = 90;

/** Vertical field, in degrees, for a picture this shape showing this width. */
export function verticalField(horizontalDegrees: number, aspect: number): number {
  const across = Math.min(WIDEST_LENS, Math.max(20, horizontalDegrees)) * RAD;
  return (2 * Math.atan(Math.tan(across / 2) / aspect)) / RAD;
}
