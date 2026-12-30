import { plantState, type PlantState } from '../model/plantState';
import { bearingToCanvas } from '../model/sun';
import { pointInPolygon } from '../model/geometry';
import {
  angleDelta,
  compassMarks,
  effectiveFov,
  eyeElevation,
  isInView,
  pixelsPerDegree,
  sight,
  type Observer,
  type Sighting,
} from '../model/panorama';
import { baseHeightOf, segmentsOf, standingHeightAt } from '../model/structures';
import { groundAt, terrainOf } from '../model/terrain';
import type { PlantInstance, Plot, Site, TimeState, Structure, Vec2 } from '../model/types';
import { inkColour, shade, type Lighting } from './palette';
import { getForm } from './form';
import { drawPlantElevation } from './plant';
import { roughLine } from './sketch';
import { chrome } from './chrome';
import { EARTH, EARTH_NEAR, SKY_SUN, WHITE, lettering } from './paints';
import {
  drawBedPanorama,
  drawStructurePanorama,
  drawStructureTopPanorama,
  panoramaBeds,
  panoramaFaces,
  panoramaTops,
  type PanoramaFaceOptions,
} from './structure';

/**
 * The 360° view.
 *
 * Everything here follows from one number: how many pixels one degree of arc is
 * worth. Horizontal position, apparent size and the height of the horizon all
 * come off it, which is what keeps the picture coherent as the viewer turns —
 * and what makes the projection a panorama rather than a scaled elevation.
 */

export interface PanoramaScene {
  plot: Plot;
  plants: PlantInstance[];
  structures: Structure[];
  site: Site;
  time: TimeState;
  light: Lighting;
  observer: Observer;
  selectedId: string | null;
  selectedStructureId: string | null;
}

const DEG = Math.PI / 180;

/** Where the horizon is and how big a degree is, settled once per picture. */
interface Layout {
  width: number;
  pxPerDeg: number;
  /** What is really on screen, which can be wider than was asked for. */
  fov: number;
  horizonY: number;
  /** Height of the viewer's eye above the datum. */
  eye: number;
  /** Height of the ground under any point, for plants and built work alike. */
  ground: (p: Vec2) => number;
}

function layOut(width: number, height: number, scene: PanoramaScene): Layout {
  const { observer } = scene;
  const pxPerDeg = pixelsPerDegree(width, height, observer.fov);
  const terrain = terrainOf(scene.plot, scene.site);
  const ground = (p: Vec2) => groundAt(terrain, p);
  return {
    width,
    pxPerDeg,
    // Wider than asked for whenever the panel is too short to hold the
    // requested field at this scale.
    fov: effectiveFov(width, height, observer.fov),
    // Tilting the head moves the horizon rather than the plants: the whole scene
    // is projected from the same eye point either way, so one offset does it.
    horizonY: height * 0.6 + observer.pitch * pxPerDeg,
    // Standing on a slope, the eye is carried up or down with the ground under
    // it. Everything else is then measured against that: a plant uphill is
    // nearer eye level than its height alone suggests, and one downhill further
    // below.
    eye: eyeElevation(observer) + ground(observer),
    ground,
  };
}

export function drawPanorama(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: PanoramaScene,
): void {
  const { light, observer } = scene;
  const layout = layOut(width, height, scene);
  const { fov, horizonY, pxPerDeg } = layout;

  drawSky(ctx, width, horizonY, light);
  drawGround(ctx, width, height, horizonY, light);
  drawSun(ctx, scene, fov, width, pxPerDeg, horizonY);
  drawPlotEdge(ctx, scene, fov, pxPerDeg, width, horizonY);

  const items = [...plantsInView(ctx, scene, layout), ...builtInView(ctx, scene, layout)];
  // Far to near, so a nearby shrub genuinely hides the tree behind it. One order
  // across planting and built work: a wall can be in front of one shrub and
  // behind another, and drawing all the walls first would make every wall either
  // always in front or always behind.
  items.sort((a, b) => b.distance - a.distance);
  for (const item of items) item.draw();

  drawCompass(ctx, width, horizonY, observer, fov, pxPerDeg, light);
  if (items.length === 0) drawNothingHere(ctx, scene, layout);
}

/** One thing in the view, and how far off it is. */
interface Item {
  distance: number;
  draw: () => void;
}

function builtInView(ctx: CanvasRenderingContext2D, scene: PanoramaScene, layout: Layout): Item[] {
  const { light, observer, site, structures } = scene;
  const project = (p: Vec2) => sight(observer, p, site);
  const optionsFor = (structure: Structure): PanoramaFaceOptions => ({
    ...layout,
    groundHeight: baseHeightOf(structure, layout.ground),
    light,
    selected: scene.selectedStructureId === structure.id,
    project,
  });

  const faces = panoramaFaces(structures, observer, segmentsOf);
  // The coping of a wall lower than your eye. Beds carry their own soil.
  const tops = panoramaTops(structures, observer, layout.eye);
  // Raised beds, each one whole.
  const beds = panoramaBeds(structures, observer);
  return [
    ...faces.map((face) => ({
      distance: face.distance,
      draw: () => drawStructurePanorama(ctx, face, optionsFor(face.structure)),
    })),
    ...tops.map((top) => ({
      distance: top.distance,
      draw: () => drawStructureTopPanorama(ctx, top, optionsFor(top.structure)),
    })),
    ...beds.map((bed) => ({
      distance: bed.distance,
      draw: () => drawBedPanorama(ctx, bed, optionsFor(bed.structure)),
    })),
  ];
}

function plantsInView(ctx: CanvasRenderingContext2D, scene: PanoramaScene, layout: Layout): Item[] {
  const { observer, site, time } = scene;
  return scene.plants
    .map((plant) => ({
      plant,
      ...plantState(plant, time, site),
      sighting: sight(observer, plant, site),
    }))
    .filter((item) => isInView(item.sighting, item.size.spread, layout.fov))
    .map((item) => ({
      distance: item.sighting.distance,
      draw: () => drawPlantInView(ctx, scene, layout, item),
    }));
}

function drawPlantInView(
  ctx: CanvasRenderingContext2D,
  scene: PanoramaScene,
  { width, pxPerDeg, horizonY, eye, ground }: Layout,
  item: PlantState & { plant: PlantInstance; sighting: Sighting },
): void {
  const { plant, species, phase, size } = item;
  const { distance, offset } = item.sighting;
  if (phase.dormant) return;

  /*
   * What the plant is standing on: the soil surface of its bed if it is in one,
   * and otherwise the ground under its feet.
   *
   * Asked as one question rather than added up from two, because a bed's soil is
   * level at its own height above the ground beneath its middle. Taking the
   * bed's height plus the ground under the *plant* instead is what made a plant
   * float above its own bed by the height of the hillside under them.
   */
  const relativeEye = eye - standingHeightAt(plant, scene.structures, ground);
  // Ground and top of the plant as true angles from the eye. Working in angles
  // rather than a flat scale is what puts the base of a near plant below the
  // base of a far one, so the ground reads as receding.
  const baseAngle = (Math.atan2(relativeEye, distance) * 180) / Math.PI;
  const topAngle = (Math.atan2(size.height - relativeEye, distance) * 180) / Math.PI;
  const heightPx = (baseAngle + topAngle) * pxPerDeg;
  if (heightPx < 1.5) return;

  ctx.save();
  // Air between you and a distant plant lightens it and takes out contrast.
  ctx.globalAlpha = 1 - Math.min(0.5, distance / 90) * 0.55;
  drawPlantElevation(
    { ctx, light: scene.light, pxPerM: heightPx / Math.max(0.05, size.height) },
    species,
    getForm(species, plant.seed),
    phase,
    size,
    width / 2 + offset * pxPerDeg,
    horizonY + baseAngle * pxPerDeg,
    phase.flowerAge,
    scene.selectedId === plant.id,
  );
  ctx.restore();
}

function drawNothingHere(
  ctx: CanvasRenderingContext2D,
  scene: PanoramaScene,
  { width, horizonY }: Layout,
): void {
  ctx.fillStyle = inkColour(scene.light, 0.6);
  ctx.font = lettering(12);
  ctx.textAlign = 'center';
  ctx.fillText(
    scene.plants.length
      ? 'Nothing in this direction — drag to turn, or move the viewpoint on the plan'
      : 'Add some plants to look at',
    width / 2,
    horizonY - 24,
  );
}

function drawSky(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  light: Lighting,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  sky.addColorStop(0, light.skyTop);
  sky.addColorStop(1, light.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizonY);
}

function drawGround(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  light: Lighting,
): void {
  // Darker underfoot than at the horizon, which is most of what sells a ground
  // plane without drawing a single perspective line on it.
  const ground = ctx.createLinearGradient(0, horizonY, 0, height);
  ground.addColorStop(0, shade(EARTH, light, { value: 1.02, tintStrength: 0.6 }));
  ground.addColorStop(1, shade(EARTH_NEAR, light, { value: 0.92, tintStrength: 0.6 }));
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  ctx.strokeStyle = inkColour(light, 0.35);
  ctx.lineWidth = 1;
  roughLine(ctx, 0, horizonY, width, horizonY, 8181, { roughness: 1.2, passes: 1 });
}

/**
 * The plot boundary, projected. Without it you cannot tell where your own
 * garden stops, which is the first thing you want to know from a viewpoint.
 */
function drawPlotEdge(
  ctx: CanvasRenderingContext2D,
  scene: PanoramaScene,
  fov: number,
  pxPerDeg: number,
  width: number,
  horizonY: number,
): void {
  const { observer, plot, site, light } = scene;
  if (plot.length < 3) return;

  const inside = pointInPolygon({ x: observer.x, y: observer.y }, plot);
  ctx.save();
  ctx.strokeStyle = inkColour(light, inside ? 0.45 : 0.25);
  ctx.lineWidth = 1.5;
  ctx.setLineDash(inside ? [] : [5, 5]);

  for (let i = 0; i < plot.length; i++) {
    const a = plot[i];
    const b = plot[(i + 1) % plot.length];

    // Subdivided, because a straight line in plan is a curve in a cylindrical
    // projection — drawing it as one segment would cut the corner badly.
    const steps = 24;
    ctx.beginPath();
    let started = false;
    let previousOffset = 0;

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const point = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const view = sight(observer, point, site);
      if (Math.abs(view.offset) > fov / 2 + 6) {
        started = false;
        continue;
      }
      const x = width / 2 + view.offset * pxPerDeg;
      const y =
        horizonY + ((Math.atan2(eyeElevation(observer), view.distance) * 180) / Math.PI) * pxPerDeg;

      // A segment passing behind the viewer wraps the seam; break the path.
      if (started && Math.abs(view.offset - previousOffset) > 60) started = false;
      previousOffset = view.offset;

      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawSun(
  ctx: CanvasRenderingContext2D,
  scene: PanoramaScene,
  fov: number,
  width: number,
  pxPerDeg: number,
  horizonY: number,
): void {
  const { light, observer } = scene;
  if (light.altitude <= -2) return;

  const offset = angleDelta(observer.heading, light.azimuth);
  if (Math.abs(offset) > fov / 2 + 4) return;

  const x = width / 2 + offset * pxPerDeg;
  const y = horizonY - light.altitude * pxPerDeg;
  const r = Math.max(6, pxPerDeg * 0.9);

  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 6);
  glow.addColorStop(0, SKY_SUN.glow(0.5 * light.daylight + 0.08));
  glow.addColorStop(1, SKY_SUN.glow(0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = light.altitude > 0 ? SKY_SUN.up : SKY_SUN.down;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Bearings along the horizon, so you always know which way you are facing. */
function drawCompass(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  observer: Observer,
  fov: number,
  pxPerDeg: number,
  light: Lighting,
): void {
  ctx.save();
  ctx.font = lettering(10);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  for (const mark of compassMarks()) {
    const offset = angleDelta(observer.heading, mark.bearing);
    if (Math.abs(offset) > fov / 2) continue;
    const x = width / 2 + offset * pxPerDeg;
    const major = mark.label.length === 1;

    ctx.strokeStyle = inkColour(light, major ? 0.4 : 0.22);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, horizonY - (major ? 9 : 5));
    ctx.lineTo(x, horizonY);
    ctx.stroke();

    ctx.fillStyle = inkColour(light, major ? 0.75 : 0.45);
    ctx.fillText(mark.label, x, horizonY + 3);
  }
  ctx.restore();
}

/** Where the viewer stands and what they can see, drawn on the plan. */
export function drawObserverOnPlan(
  ctx: CanvasRenderingContext2D,
  screen: { x: number; y: number },
  observer: Observer,
  site: Site,
  scale: number,
  renderedFov: number,
): void {
  const facing = bearingToCanvas(observer.heading, site.northAngle);
  const half = (renderedFov / 2) * DEG;
  const reach = Math.max(70, scale * 9);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(screen.x, screen.y);
  ctx.arc(screen.x, screen.y, reach, facing - half, facing + half);
  ctx.closePath();
  const cone = ctx.createRadialGradient(screen.x, screen.y, 0, screen.x, screen.y, reach);
  cone.addColorStop(0, chrome('accent', 0.3));
  cone.addColorStop(1, chrome('accent', 0));
  ctx.fillStyle = cone;
  ctx.fill();

  ctx.strokeStyle = chrome('accent', 0.55);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(screen.x, screen.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = chrome('accent');
  ctx.fill();
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 2;
  ctx.stroke();

  // A nose on the marker, so the facing is readable at a glance.
  ctx.beginPath();
  ctx.moveTo(screen.x + Math.cos(facing) * 15, screen.y + Math.sin(facing) * 15);
  ctx.lineTo(screen.x + Math.cos(facing + 2.4) * 7, screen.y + Math.sin(facing + 2.4) * 7);
  ctx.lineTo(screen.x + Math.cos(facing - 2.4) * 7, screen.y + Math.sin(facing - 2.4) * 7);
  ctx.closePath();
  ctx.fillStyle = chrome('accent');
  ctx.fill();
  ctx.restore();
}
