import { shade, foliageColour, clamp01, type Lighting } from './palette';
import type { Phase, PlantSize, Species } from '../model/types';
import type { PlantForm } from './form';
import type { DrawContext } from './plant/shared';
import { drawElevFlowers, drawElevFruit } from './plant/parts';

/**
 * The realistic render of the 360° view — option A, a richer *drawing* rather
 * than a photograph.
 *
 * It is a parallel style, never a replacement. The live view stays the fast,
 * sketchy one that is good to design against; this one is reached by the
 * Generate button, rendered once at asset resolution for a customer who should
 * not have to translate a sketch in their head.
 *
 * It is deliberately built on exactly the same ground truth the sketch uses —
 * the same plant skeletons from `form.ts`, the same seasonal `phase`, the same
 * sizes and the same light for the hour. Nothing here invents a plant or guesses
 * a colour. What changes is only the *convention*: soft shaded masses with a
 * sunlit side instead of pen outlines, shadows on the ground, haze with
 * distance, a fuller sky. The realism it buys is the realism of a good
 * illustration, which is the ceiling of drawing it ourselves.
 *
 * Determinism matters here more than anywhere, because this makes customer
 * assets: the same finished design must give the same image every time, so
 * there is no `Math.random` below — every wobble comes from the plant's own
 * seed, already fixed in its form.
 */

/**
 * The habits drawn in the realistic style: the masses that make up the backbone
 * of most scenes — trees, broadleaf shrubs and clipped columns. Everything else
 * (grasses, ferns, spires, the trained forms, climbers on a wall) falls back to
 * the sketch draw under the same sky and light, so the picture stays coherent
 * while this first pass is judged. Extending the set is the obvious next step.
 */
export const REALISTIC_HABITS = new Set<Species['habit']>([
  'round',
  'multistem',
  'mound',
  'clump',
  'columnar',
]);

/** How strongly the sun is modelling form right now: none at night, full when high. */
function sunStrength(light: Lighting): number {
  return clamp01(light.altitude / 18) * light.daylight;
}

function radialFill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  stops: Array<[number, string]>,
): void {
  const g = ctx.createRadialGradient(cx, cy, Math.max(0.1, r * 0.05), cx, cy, r);
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * A soft shadow pooled under a plant, leaning away from the sun.
 *
 * This single addition does more for believability than anything else: a plant
 * without it floats, however well it is drawn. It is an approximation — a
 * feathered ellipse, not a projected silhouette — but a convincing one at the
 * scale a whole garden is seen from.
 */
export function contactShadow(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  footPx: number,
  light: Lighting,
  sunSign: number,
): void {
  if (light.altitude <= 0.5) return;
  // Low sun throws a long shadow; midday pools it tight under the plant.
  const lowness = clamp01(1 - light.altitude / 55);
  const rx = footPx * (0.55 + lowness * 0.7);
  const ry = Math.max(2, footPx * 0.16);
  // The shadow falls away from the sun: sun to the right (sunSign > 0) lays it
  // to the left.
  const cx = baseX - sunSign * footPx * lowness * 0.5;

  ctx.save();
  ctx.globalAlpha = light.shadowAlpha * (0.5 + 0.3 * lowness);
  ctx.translate(cx, baseY);
  ctx.scale(rx, ry);
  radialFill(ctx, 0, 0, 1, [
    [0, 'rgba(30, 32, 26, 0.55)'],
    [0.6, 'rgba(30, 32, 26, 0.32)'],
    [1, 'rgba(30, 32, 26, 0)'],
  ]);
  ctx.restore();
}

/**
 * A plant drawn as a lit, volumetric mass rather than an outlined sketch.
 *
 * The silhouette, the leaf masses, the trunk and the blossom are all the plant's
 * own — read straight from its form — so this is the same individual the sketch
 * draws, lit from the same sun. Only the marks are different: soft radial fills
 * that overlap into a canopy with a sunny side and a shaded one, over a trunk
 * shaded across its girth.
 */
export function realisticPlant(
  dc: DrawContext,
  species: Species,
  form: PlantForm,
  phase: Phase,
  size: PlantSize,
  baseX: number,
  baseY: number,
  seasonT: number,
  sunSign: number,
): void {
  const { ctx, light, pxPerM } = dc;
  const w = size.spread * pxPerM;
  const h = size.height * pxPerM;
  const sun = sunStrength(light);

  const bark = shade(species.colors.bark, light, { value: 0.92 });
  const barkLit = shade(species.colors.bark, light, { value: 1.15 });
  const barkDark = shade(species.colors.bark, light, { value: 0.58 });
  const tw = Math.max(1.4, w * 0.05);

  const hasTrunk = form.trunkFraction > 0.1 && form.trunks.length > 0;
  const bare = phase.dormant && phase.leafCover < 0.05 && phase.seedhead < 0.03;

  // ---- trunk ---------------------------------------------------------------
  if (hasTrunk) {
    const trunkTopY = baseY - h * form.trunkFraction;
    for (const trunk of form.trunks) {
      const footX = baseX + trunk.ax * w * 0.35;
      const topX = baseX + trunk.lean * w * 0.5;
      ctx.beginPath();
      ctx.moveTo(footX - tw * 0.6, baseY);
      ctx.lineTo(topX - tw * 0.4, trunkTopY);
      ctx.lineTo(topX + tw * 0.4, trunkTopY);
      ctx.lineTo(footX + tw * 0.6, baseY);
      ctx.closePath();
      const g = ctx.createLinearGradient(footX - tw, 0, footX + tw, 0);
      // The sunlit side of the bole is paler; sun to the right lights the right.
      g.addColorStop(0, sunSign >= 0 ? barkDark : barkLit);
      g.addColorStop(0.5, bark);
      g.addColorStop(1, sunSign >= 0 ? barkLit : barkDark);
      ctx.fillStyle = g;
      ctx.fill();
    }
  }

  // ---- bare winter tracery -------------------------------------------------
  // Branches are drawn only when there are no leaves to hide them. In full leaf
  // the canopy masses imply the branches, and drawing them anyway left twigs
  // poking out of the top of the crown like dead sticks.
  if (bare) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = bark;
    for (const b of form.branches) {
      ctx.lineWidth = Math.max(0.5, tw * (b.depth === 0 ? 0.5 : b.depth === 1 ? 0.3 : 0.18));
      ctx.beginPath();
      ctx.moveTo(baseX + b.x0 * w, baseY - b.y0 * h);
      ctx.lineTo(baseX + b.x1 * w, baseY - b.y1 * h);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // ---- canopy: soft masses with a sunlit side ------------------------------
  const base = foliageColour(species.colors, phase);
  const scale = 0.5 + 0.5 * phase.leafCover;

  // Back to front, so nearer masses sit over farther ones with soft edges.
  const clumps = [...form.elevClumps].sort((a, b) => a.depth - b.depth);
  for (const clump of clumps) {
    const cx = baseX + clump.ax * w;
    const cy = baseY - clump.ay * h;
    const r = clump.r * w * 1.6 * scale;
    if (r < 0.5) continue;
    // Masses on the sun side, and higher up, catch more light.
    const facing = sunSign * Math.sign(clump.ax);
    const lift = 1 + clump.tone * 0.08 + sun * (0.14 * facing + 0.06 * clump.ay);
    radialFill(ctx, cx, cy, r, [
      [0, shade(base, light, { value: lift * 1.04, alpha: 0.9 })],
      [0.72, shade(base, light, { value: lift * 0.95, alpha: 0.85 })],
      [1, shade(base, light, { value: lift, alpha: 0 })],
    ]);
  }

  // A soft highlight on the sunward shoulder of each sunlit mass, offset toward
  // the sun and up — what turns a flat green blob into a lit sphere.
  if (sun > 0.05) {
    for (const clump of clumps) {
      if (sunSign * clump.ax <= 0.02) continue;
      const cx = baseX + clump.ax * w - sunSign * clump.r * w * 0.35;
      const cy = baseY - clump.ay * h - clump.r * h * 0.2;
      const r = clump.r * w * 1.1 * scale;
      if (r < 0.5) continue;
      radialFill(ctx, cx, cy, r, [
        [0, shade(base, light, { value: 1.35, alpha: 0.5 * sun })],
        [1, shade(base, light, { value: 1.35, alpha: 0 })],
      ]);
    }
  }

  // Blossom and fruit, the same pieces the sketch carries.
  if (phase.flower > 0.05) {
    drawElevFlowers(dc, species, form, phase, w, h, baseX, baseY, seasonT, 0.55, 1);
  }
  if (phase.fruit > 0.05) {
    drawElevFruit(dc, species, form, phase, w, h, baseX, baseY, 0.6);
  }
}

/** rgb('r, g, b') with an alpha put on it, for fading a computed sky colour out. */
function withAlpha(css: string, alpha: number): string {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (m === null) return css;
  const [r, g, b] = m[1].split(',').map((v) => v.trim());
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface SkyCloud {
  x: number;
  y: number;
  r: number;
}

/**
 * A fuller sky than the flat two-stop gradient the sketch uses: the same hour's
 * colours, deepened a little overhead, with a few soft clouds. The sun disc and
 * its glow are left to the shared `drawSun`, so they are in step with the plan.
 *
 * Clouds are passed in already placed by bearing, so they hold still against the
 * horizon as the viewer turns — a cloud that slid with the head would read as a
 * smudge on the glass.
 */
export function realisticSky(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  light: Lighting,
  clouds: SkyCloud[],
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  grad.addColorStop(0, light.skyTop);
  grad.addColorStop(0.7, light.skyBottom);
  grad.addColorStop(1, light.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, horizonY);

  if (light.daylight > 0.3) {
    ctx.save();
    const cloud = withAlpha(light.skyTop, 0);
    const body = `rgba(255, 255, 255, ${0.16 * light.daylight})`;
    for (const c of clouds) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(2.6, 1);
      radialFill(ctx, 0, 0, c.r, [
        [0, body],
        [0.6, `rgba(255, 255, 255, ${0.08 * light.daylight})`],
        [1, cloud],
      ]);
      ctx.restore();
    }
    ctx.restore();
  }
}

/**
 * Ground as a lit lawn rather than the sketch's neutral paper: graded dark
 * underfoot to pale at the horizon, with a band of haze where it meets the sky
 * so the far edge dissolves instead of ending on a hard line.
 *
 * It assumes grass, because the app does not model what the ground is made of —
 * a courtyard of stone would be wrong, which is a known limit of this first
 * pass, not an accident.
 */
export function realisticGround(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  light: Lighting,
): void {
  const grad = ctx.createLinearGradient(0, horizonY, 0, height);
  grad.addColorStop(0, shade('#7c8a52', light, { value: 1.06, tintStrength: 0.6 }));
  grad.addColorStop(1, shade('#4c5930', light, { value: 0.9, tintStrength: 0.6 }));
  ctx.fillStyle = grad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // Haze where the ground meets the sky.
  const band = (height - horizonY) * 0.22;
  const haze = ctx.createLinearGradient(0, horizonY, 0, horizonY + band);
  haze.addColorStop(0, withAlpha(light.skyBottom, 0.85));
  haze.addColorStop(1, withAlpha(light.skyBottom, 0));
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizonY, width, band);
}

/** A gentle darkening at the corners, which reads as a photograph's falloff. */
export function vignette(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const r = Math.hypot(width, height) / 2;
  const g = ctx.createRadialGradient(
    width / 2,
    height / 2,
    r * 0.6,
    width / 2,
    height / 2,
    r,
  );
  g.addColorStop(0, 'rgba(20, 22, 18, 0)');
  g.addColorStop(1, 'rgba(20, 22, 18, 0.1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}
