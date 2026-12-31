import { getSpecies } from '../model/plants';
import { plantState } from '../model/plantState';
import { matureSize } from '../model/growth';
import { canopyDensity } from '../model/shade';
import { baseHeightOf, standingHeightAt } from '../model/structures';
import { groundAt, shadowCastOnSlope, terrainOf } from '../model/terrain';
import type { PlantInstance, Site, Structure, TimeState, Vec2 } from '../model/types';
import { inkColour, shade, type Lighting } from './palette';
import { getForm } from './form';
import { drawPlantElevation } from './plant';
import { drawStructureElevation, sliceStructure, type StructureSlice } from './structure';
import { DRAWN_SHADOW_CAP, MIN_ELEVATION_HEIGHT, sliceHalfWidth } from './constants';
import { chrome } from './chrome';
import { EARTH, WHITE, lettering, shadowPaint } from './paints';

/**
 * The side-on strip beneath the plan.
 *
 * Plan view is where a design gets arranged; it is a poor place to see what a
 * design will actually look like standing in the garden. A bare birch and a
 * leafy one are nearly the same circle from above, and twenty years of growth
 * mostly happens in a dimension the plan cannot show at all. This strip takes a
 * slice through the plot and draws it in elevation, so height, silhouette,
 * leaf-drop and autumn colour are all legible.
 *
 * One rule matters more than the rest: the vertical scale is fixed to the
 * *mature* size of the planting, never to the current size. If it refitted as
 * plants grew, everything would stay the same size on screen and the age slider
 * would appear to do nothing at all.
 */

export interface ElevationScene {
  /** Needed for the lie of the land, which is stated across the whole plot. */
  plot: Vec2[];
  plants: PlantInstance[];
  structures: Structure[];
  site: Site;
  time: TimeState;
  light: Lighting;
  sightLine: { a: Vec2; b: Vec2 };
  /** Depth of the slice across the sight line, in metres. */
  sliceDepth: number;
  selectedId: string | null;
  selectedStructureId: string | null;
}

interface Projected {
  plant: PlantInstance;
  /** Metres along the sight line from A. */
  along: number;
  /** Signed metres to the side of the line; positive is behind. */
  offset: number;
}

function project(plants: PlantInstance[], a: Vec2, b: Vec2): Projected[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  return plants.map((plant) => {
    const px = plant.x - a.x;
    const py = plant.y - a.y;
    return {
      plant,
      along: px * ux + py * uy,
      offset: px * -uy + py * ux,
    };
  });
}

/**
 * Where everything in the strip goes, settled once before anything is drawn.
 *
 * `groundY` is the screen height of the datum — the middle of the plot, where
 * the ground is zero. On level ground that is the bottom line exactly; a fall
 * lifts it by however far the ground drops below the middle of the plot.
 */
interface Layout {
  width: number;
  height: number;
  /** Metres either side of the sight line that are shown. */
  band: number;
  lineLength: number;
  pxPerM: number;
  originX: number;
  groundY: number;
  /** Top of the range the strip holds, in metres above the datum. */
  highest: number;
  /** Room between the datum's margin and the top of the strip. */
  usableH: number;
  /** Height of the ground under any point. Zero everywhere on a level garden. */
  ground: (p: Vec2) => number;
  /** Screen height of the ground a distance along the sight line. */
  groundYAt: (metres: number) => number;
}

/**
 * The vertical range the strip has to hold, in metres either side of the datum.
 *
 * Both ends are needed. Sizing to the tallest thing alone was a real fault: the
 * datum was pinned 26 px off the bottom whatever the garden was doing, so on any
 * slope the downhill ground — and everything standing on it — was drawn below
 * the canvas and simply not there.
 *
 * Measured from *mature* sizes, so the view does not rescale as the age slider
 * moves.
 */
function verticalRange(scene: ElevationScene, ground: (p: Vec2) => number) {
  let highest = MIN_ELEVATION_HEIGHT;
  let lowest = 0;
  for (const p of scene.plants) {
    const species = getSpecies(p.speciesId);
    // A plant reaches its own height above whatever it stands on — a bed's soil,
    // or ground that may itself be well above the datum.
    const base = standingHeightAt(p, scene.structures, ground);
    highest = Math.max(highest, (matureSize(species).height + base) * 1.06);
  }
  // Built things are at their full height from the day they go in, so they
  // count against the same range — otherwise a 3 m wall is drawn off the top of
  // the strip on a garden of low planting.
  for (const structure of scene.structures) {
    highest = Math.max(highest, (baseHeightOf(structure, ground) + structure.height) * 1.12);
  }
  // Ground at either end of the fall, which is what used to be missed.
  for (const p of scene.plot) {
    const z = ground(p);
    highest = Math.max(highest, z * 1.2 + 1);
    lowest = Math.min(lowest, z * 1.2 - 0.2);
  }
  return { highest, lowest };
}

function layOut(width: number, height: number, scene: ElevationScene): Layout {
  const { a, b } = scene.sightLine;
  const terrain = terrainOf(scene.plot, scene.site);
  const ground = (p: Vec2) => groundAt(terrain, p);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const lineLength = Math.max(1, Math.hypot(dx, dy));
  const { highest, lowest } = verticalRange(scene, ground);

  const marginX = 46;
  /** Where the lowest ground sits — the bottom of the drawing, less a margin. */
  const bottomY = height - 26;
  const usableH = bottomY - 12;
  const pxPerM = Math.min((width - marginX * 2) / lineLength, usableH / (highest - lowest));
  const groundY = bottomY + lowest * pxPerM;
  const groundYAt = (metres: number) =>
    groundY - ground({ x: a.x + (dx / len) * metres, y: a.y + (dy / len) * metres }) * pxPerM;

  return {
    width,
    height,
    // Half either side of the line, which is what the projection compares against.
    band: sliceHalfWidth(scene.sliceDepth),
    lineLength,
    pxPerM,
    originX: (width - lineLength * pxPerM) / 2,
    groundY,
    highest,
    usableH,
    ground,
    groundYAt,
  };
}

export function drawElevation(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: ElevationScene,
): void {
  const { light, sightLine } = scene;
  const layout = layOut(width, height, scene);
  const { band, lineLength, originX, groundY, groundYAt, pxPerM } = layout;

  // Sky, which is where the time-of-day slider pays off most obviously.
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, light.skyTop);
  sky.addColorStop(1, light.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  drawGroundSection(ctx, layout, light);
  drawHeightRuler(ctx, originX, width, groundY, pxPerM, layout.highest, light);

  const inBand = project(scene.plants, sightLine.a, sightLine.b).filter(
    (p) => Math.abs(p.offset) <= band && p.along >= -1 && p.along <= lineLength + 1,
  );
  const slices = scene.structures.flatMap((structure) =>
    sliceStructure(structure, sightLine.a, sightLine.b, band),
  );

  // Back to front, so nearer things overlap those behind them — planting and
  // built work in one order, since a wall can be in front of one shrub and
  // behind another.
  const reach = drawnShadowReach(scene);
  const items = [
    ...inBand.map((p) => ({
      offset: p.offset,
      draw: () => drawPlantInStrip(ctx, scene, layout, p, reach),
    })),
    ...slices.map((slice) => ({
      offset: slice.offset,
      draw: () => drawSliceInStrip(ctx, scene, layout, slice),
    })),
  ].sort((a, b) => b.offset - a.offset);
  for (const item of items) {
    ctx.save();
    // Distance haze: things further back sit a little further into the light.
    ctx.globalAlpha = 1 - Math.min(1, Math.abs(item.offset) / band) * 0.25;
    item.draw();
    ctx.restore();
  }

  drawEndMarkers(
    ctx,
    originX,
    lineLength * pxPerM,
    // Down to the ground actually under each end, which on a slope is not the
    // datum — a dashed line stopping in mid-air reads as a fault of its own.
    groundYAt(0),
    groundYAt(lineLength),
    height,
  );

  if (items.length === 0) drawNothingHere(ctx, scene, layout);
}

/**
 * Ground, which is only a straight line when the garden is level.
 *
 * The profile is sampled along the sight line so a slope reads as the slope it
 * is: cut across the fall it is a ramp, cut along the contour it is flat, and
 * both are true of the same garden at once.
 */
function drawGroundSection(ctx: CanvasRenderingContext2D, layout: Layout, light: Lighting): void {
  const { width, height, lineLength, originX, pxPerM, groundYAt } = layout;
  const steps = 48;
  const profile = Array.from({ length: steps + 1 }, (_, i) => {
    const metres = (lineLength * i) / steps;
    return { x: originX + metres * pxPerM, y: groundYAt(metres) };
  });
  // Carried out past both ends, so the ground does not stop where the slice does.
  const traceSurface = () => {
    ctx.beginPath();
    ctx.moveTo(0, profile[0].y);
    for (const p of profile) ctx.lineTo(p.x, p.y);
    ctx.lineTo(width, profile[profile.length - 1].y);
  };

  ctx.fillStyle = shade(EARTH, light, { value: 0.95 });
  traceSurface();
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = inkColour(light, 0.7);
  ctx.lineWidth = 1.5;
  traceSurface();
  ctx.stroke();
}

/**
 * How long a shadow is drawn per metre of height: the same reach the sun map
 * and the plan use, capped for drawing.
 *
 * The shadow here is a stylised pool at the plant's foot rather than a true
 * projection, but its *length* should still answer to the ground: a garden that
 * shows long shadows on the plan and short ones in the elevation is telling two
 * stories about one afternoon.
 */
function drawnShadowReach({ plot, site, light }: ElevationScene): number {
  const cast = shadowCastOnSlope(
    terrainOf(plot, site),
    light.altitude,
    light.azimuth,
    site.northAngle,
  );
  return Math.min(DRAWN_SHADOW_CAP, cast.reach);
}

function drawSliceInStrip(
  ctx: CanvasRenderingContext2D,
  scene: ElevationScene,
  layout: Layout,
  slice: StructureSlice,
): void {
  const { originX, groundY, pxPerM, ground } = layout;
  drawStructureElevation(
    ctx,
    slice,
    originX,
    // A wall stands on the ground under the middle of its own run — not the
    // middle of the piece of it this slice happens to cut, which moves as the
    // A/B line is dragged.
    groundY - baseHeightOf(slice.structure, ground) * pxPerM,
    pxPerM,
    scene.light,
    scene.selectedStructureId === slice.structure.id,
  );
}

function drawPlantInStrip(
  ctx: CanvasRenderingContext2D,
  scene: ElevationScene,
  layout: Layout,
  { plant, along }: Projected,
  shadowReach: number,
): void {
  const { light, time, site, structures } = scene;
  const { originX, groundY, pxPerM, ground } = layout;
  const { species, phase, size } = plantState(plant, time, site);
  const x = originX + along * pxPerM;
  // What the plant stands on: its bed's level soil surface if it is in one,
  // otherwise the ground under its feet. The same one question the 360° view
  // asks, so the two views cannot disagree about where a plant's feet are.
  const baseY = groundY - standingHeightAt(plant, structures, ground) * pxPerM;

  if (light.altitude > 0.5 && !phase.dormant) {
    const density = canopyDensity(species, phase);
    const shadowLen = Math.min(18, size.height * shadowReach) * pxPerM;
    if (shadowLen > 2 && density > 0.02) {
      drawShadowPool(ctx, light, x, baseY, size.spread * pxPerM, shadowLen, density);
    }
  }

  drawPlantElevation(
    { ctx, light, pxPerM },
    species,
    getForm(species, plant.seed),
    phase,
    size,
    x,
    baseY,
    phase.flowerAge,
    scene.selectedId === plant.id,
  );
}

function drawShadowPool(
  ctx: CanvasRenderingContext2D,
  light: Lighting,
  x: number,
  baseY: number,
  spreadPx: number,
  shadowLen: number,
  density: number,
): void {
  ctx.save();
  ctx.filter = `blur(${Math.min(8, light.shadowBlur * 0.5).toFixed(1)}px)`;
  ctx.fillStyle = shadowPaint(light.shadowAlpha * density * 0.8);
  ctx.beginPath();
  ctx.ellipse(
    x + shadowLen * 0.18,
    baseY + 2,
    Math.max(4, spreadPx / 2 + shadowLen * 0.2),
    Math.max(2, spreadPx * 0.09 + 2),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();
}

/** An empty strip looks broken, so it says why it is empty. */
function drawNothingHere(
  ctx: CanvasRenderingContext2D,
  scene: ElevationScene,
  { band, width, groundY, usableH }: Layout,
): void {
  ctx.fillStyle = inkColour(scene.light, 0.55);
  ctx.font = lettering(12);
  ctx.textAlign = 'center';
  ctx.fillText(
    scene.plants.length
      ? `No plants within ${band.toFixed(1)} m of the sight line — widen the slice, or drag the A/B handles`
      : 'Drag plants onto the plan to see them here',
    width / 2,
    groundY - usableH / 2,
  );
}

function drawHeightRuler(
  ctx: CanvasRenderingContext2D,
  originX: number,
  width: number,
  groundY: number,
  pxPerM: number,
  reference: number,
  light: Lighting,
): void {
  const step = reference > 10 ? 2 : 1;
  ctx.save();
  ctx.font = lettering(10);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let m = step; m <= reference; m += step) {
    const y = groundY - m * pxPerM;
    if (y < 12) break;
    ctx.strokeStyle = inkColour(light, 0.12);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(originX - 12, y);
    ctx.lineTo(width - 12, y);
    ctx.stroke();
    ctx.fillStyle = inkColour(light, 0.55);
    ctx.fillText(`${m} m`, originX - 18, y);
  }
  ctx.restore();
}

function drawEndMarkers(
  ctx: CanvasRenderingContext2D,
  originX: number,
  lineWidth: number,
  groundYAtA: number,
  groundYAtB: number,
  height: number,
): void {
  ctx.save();
  ctx.font = lettering(10, 'bold');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [x, label, groundY] of [
    [originX, 'A', groundYAtA],
    [originX + lineWidth, 'B', groundYAtB],
  ] as const) {
    ctx.strokeStyle = chrome('accentWarm', 0.5);
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x, groundY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = chrome('accentWarm');
    ctx.beginPath();
    ctx.arc(x, height - 14, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.fillText(label, x, height - 14);
  }
  ctx.restore();
}
