import { rgbToCss, type RGB } from './palette';

/**
 * The drawing's own materials: soil, masonry, shadow, sunlight, lettering.
 *
 * `chrome.ts` holds the interface's colours and each plant carries its own;
 * these are what is left, and they were written out wherever they were needed.
 * The shadow was typed five times in three files, so a shadow on the plan and
 * the same shadow in the elevation matched only for as long as nobody touched
 * either.
 */

/** The plot itself, seen from above. */
export const LAWN = '#d9dcc2';
/** Ground seen from the side: at the horizon or in section, and underfoot. */
export const EARTH = '#cfc7ac';
export const EARTH_NEAR = '#8f8a6f';

/** Mineral, not vegetable: deliberately outside the plant palette's greens. */
export const WALL_FACE = '#cbc3b4';
export const WALL_TOP = '#ded7c9';
export const BED_SOIL = '#6b5b48';

/** For a plant that fruits and whose entry does not say in what colour. */
export const FRUIT = '#b8322a';

/** Lettering and handles that sit on top of a solid colour. */
export const WHITE = '#fff';

const SHADOW: RGB = { r: 46, g: 54, b: 78 };

/** Every shadow in every view, blue because it is lit by the sky alone. */
export function shadowPaint(alpha: number): string {
  return rgbToCss(SHADOW, alpha);
}

/**
 * The sun as a mark on the plan, and as the sun itself in the 360° view.
 *
 * Two sets because they sit on different things: one on paper, where it has to
 * read as a symbol, and one in a sky it should belong to.
 */
export const PLAN_SUN = {
  glow: (alpha: number) => `rgba(255, 224, 150, ${alpha})`,
  up: 'rgba(246, 200, 92, 1)',
  down: 'rgba(150, 150, 178, 0.9)',
};
export const SKY_SUN = {
  glow: (alpha: number) => `rgba(255, 226, 156, ${alpha})`,
  up: 'rgba(252, 226, 140, 0.95)',
  down: 'rgba(214, 178, 150, 0.7)',
};

/** Lettering on a canvas, which cannot inherit the page's font. */
export function lettering(px: number, weight: 'normal' | 'bold' = 'normal'): string {
  return `${weight === 'bold' ? 'bold ' : ''}${px}px ui-sans-serif, system-ui, sans-serif`;
}
