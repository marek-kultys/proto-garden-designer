import { clamp } from './numbers';

/** How far from the equator and from Greenwich a garden can be, in degrees. */
export const LATITUDE_LIMIT = 90;
export const LONGITUDE_LIMIT = 180;

export function clampLatitude(degrees: number): number {
  return clamp(degrees, -LATITUDE_LIMIT, LATITUDE_LIMIT);
}

export function clampLongitude(degrees: number): number {
  return clamp(degrees, -LONGITUDE_LIMIT, LONGITUDE_LIMIT);
}
