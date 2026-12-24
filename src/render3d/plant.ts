import { getForm, type PlantForm } from '../render/form';
import { unhandled } from '../render/exhaustive';
import { mulberry32 } from '../render/sketch';
import { clamp01, flowerColour, foliageColour, hexToRgb, type RGB } from '../render/palette';
import type { Phase, PlantSize, Species } from '../model/types';
import { Mesh3, type Tint } from './mesh';
import {
  BLOOM_KINDS,
  LEAF_KINDS,
  bloomOf,
  isShowy,
  sprigOf,
  sprigSize,
  type BloomKind,
  type LeafKind,
} from './foliage';
import { add, cross, lerp, randomDirection, scale, sub, unit, type V3 } from './space';

/**
 * Plants with a third dimension.
 *
 * The sketch draws sixteen shapes and this grows the same sixteen, from the
 * same height, spread, season and colours, so nothing about a design is decided
 * here. What is new is depth, and it is grown rather than modelled: a trunk
 * divides into limbs, limbs carry masses of sprigs, and every choice comes from
 * the plant's own seed so the same design always gives the same picture.
 *
 * Trees and multistems, shrubs, clipped shapes and leafy clumps are the ones
 * this trial set out to get right. The rest — grasses, ferns, spires, climbers,
 * trained trees — are simpler, and are here because a plant missing from a
 * customer's picture is worse than one drawn plainly.
 */
export interface GardenMeshes {
  wood: Mesh3;
  /** Solid and dark, inside dense shrubs, so daylight does not show through. */
  core: Mesh3;
  leaves: Record<LeafKind, Mesh3>;
  blooms: Record<BloomKind, Mesh3>;
}

export function emptyMeshes(): GardenMeshes {
  return {
    wood: new Mesh3(),
    core: new Mesh3(),
    leaves: Object.fromEntries(LEAF_KINDS.map((k) => [k, new Mesh3()])) as Record<LeafKind, Mesh3>,
    blooms: Object.fromEntries(BLOOM_KINDS.map((k) => [k, new Mesh3()])) as Record<BloomKind, Mesh3>,
  };
}

export function allMeshes(m: GardenMeshes): Mesh3[] {
  return [m.wood, m.core, ...Object.values(m.leaves), ...Object.values(m.blooms)];
}

export interface PlantSpot {
  /** Where the stem meets the soil. */
  at: V3;
  species: Species;
  size: PlantSize;
  phase: Phase;
  seed: number;
  /** Which way a flat plant runs, in radians on the plan. */
  facing: number;
  /** 1 close to the camera, falling towards 0 as leaves become too small to see. */
  detail: number;
}

/** Everything one growing function needs, worked out once. */
interface Growth extends PlantSpot {
  rng: () => number;
  /** Where the stems come up, when that is not `at`: a shrub built of parts. */
  root?: V3;
  form: PlantForm;
  out: GardenMeshes;
  H: number;
  W: number;
}

const linear = (c: number): number => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const tint = ({ r, g, b }: RGB, value = 1): Tint => [
  linear(r) * value,
  linear(g) * value,
  linear(b) * value,
];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Leaves never get coarser than this, however far off the plant is. */
const COARSEST = 0.05;

const STRAW: RGB = { r: 168, g: 142, b: 98 };

/** One leaf's colour: the plant's, for the week, with the variation leaves have. */
function leafTint(g: Growth, tone = 1): Tint {
  const { species, phase, rng } = g;
  // Autumn does not arrive everywhere at once: halfway through, some leaves have
  // turned and some have not, which is what makes it look like a tree turning
  // rather than a tree of a single in-between colour.
  const turning = 4 * phase.autumn * (1 - phase.autumn);
  const autumn = clamp01(phase.autumn + (rng() - 0.5) * 1.1 * turning);
  const colour = foliageColour(species.colors, { spring: phase.spring, autumn });
  const warmth = (rng() - 0.5) * 14;
  // Silver leaves need less of the lift below than green ones do: given the
  // same, lavender and santolina bleach to white in any sun at all.
  const pale = (linear(colour.r) + linear(colour.g) + linear(colour.b)) / 3;
  const lift = 1 - clamp((pale - 0.12) * 1.7, 0, 0.45);
  return tint(
    { r: clamp(colour.r + warmth, 0, 255), g: colour.g, b: clamp(colour.b - warmth, 0, 255) },
    // The leaf pictures are pale grey rather than white, so the plant's colour is
    // brought back up by what they take away.
    tone * lift * (1 + rng() * 0.6),
  );
}

const bloomTint = (g: Growth): Tint =>
  tint(flowerColour(g.species.colors, g.phase.flowerAge), 0.88 + g.rng() * 0.24);
const berryTint = (g: Growth): Tint =>
  tint(hexToRgb(g.species.colors.fruit ?? '#b8322a'), 0.8 + g.rng() * 0.4);
const barkTint = (g: Growth, value = 1): Tint => tint(hexToRgb(g.species.colors.bark), value);

/** A sprig growing from a point: its stalk there and its tip out along `way`. */
function sprout(mesh: Mesh3, rng: () => number, foot: V3, way: V3, light: V3, size: number, colour: Tint): void {
  const right = unit(cross(way, randomDirection(rng)));
  mesh.card(add(foot, scale(way, size / 2)), scale(right, size / 2), scale(way, size / 2), light, colour);
}

/** A card at a point, turned roughly to face `facing`, lit as part of a mass. */
function place(
  mesh: Mesh3,
  rng: () => number,
  at: V3,
  facing: V3,
  light: V3,
  size: number,
  colour: Tint,
  scatter: number,
): void {
  const n = unit(add(facing, scale(randomDirection(rng), scatter)));
  const right = unit(cross(n, randomDirection(rng)));
  const up = cross(right, n);
  mesh.card(at, scale(right, size / 2), scale(up, size / 2), light, colour);
}

// --------------------------------------------------------------- the masses

/** A tree or a multistem: limbs reaching out to clouds of sprigs. */
function growTree(g: Growth): void {
  const { rng, form, out, H, W, at, phase, species, detail } = g;
  const kind = sprigOf(species);
  const sprig = Math.min(sprigSize(kind), W * 0.12) / Math.sqrt(clamp(detail, COARSEST, 1));

  const clear = H * form.trunkFraction;
  const crownFoot = clear * 0.8;
  const middle = (crownFoot + H) / 2;
  const ry = Math.max(0.1, (H - crownFoot) / 2 - sprig * 0.4);
  const rx = Math.max(0.1, W / 2 - sprig * 0.4);
  const heart = add(at, [0, middle, 0]);

  // The masses the crown is made of, spread evenly round it by the golden angle
  // so that no seed can leave a tree with a bald side.
  const count = Math.round(clamp(14 + W * ry * 1.5, 16, 52));
  const start = rng() * Math.PI * 2;
  const clouds = Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const turn = start + i * 2.39996 + (rng() - 0.5) * 0.5;
    const flat = Math.sqrt(1 - y * y);
    const out3: V3 = [Math.cos(turn) * flat, y, Math.sin(turn) * flat];
    const r = 0.27 + rng() * 0.13;
    const reach = (1 - r) * (i % 4 === 0 ? 0.45 : 0.86 + rng() * 0.14);
    return {
      out: out3,
      centre: add(heart, [out3[0] * rx * reach, out3[1] * ry * reach, out3[2] * rx * reach]),
      r,
      tone: 0.85 + rng() * 0.3,
    };
  });

  // Wood. One leader per stem in the form, rising into the crown.
  const stems = Math.max(1, form.trunks.length);
  const girth = (0.0088 * H + 0.005 * W) * (stems > 1 ? 0.62 : 1);
  const bark = barkTint(g);
  const leaders = form.trunks.map((trunk, i) => {
    const turn = start + (i / stems) * Math.PI * 2;
    const spreadOut = stems > 1 ? W * 0.05 : 0;
    const lean = stems > 1 ? W * 0.17 : trunk.lean * W * 0.5;
    const foot = add(at, [Math.cos(turn) * spreadOut, -0.05, Math.sin(turn) * spreadOut]);
    const top = add(at, [Math.cos(turn) * lean, middle + ry * 0.55, Math.sin(turn) * lean]);
    const path = [0, 0.03, 0.2, 0.4, 0.6, 0.8, 1].map((t) =>
      add(lerp(foot, top, t), [
        Math.sin(t * 5 + turn) * girth * 0.9 * t,
        0,
        Math.cos(t * 4 + turn) * girth * 0.9 * t,
      ]),
    );
    // The flare at the foot is most of what says a tree grew there.
    out.wood.tube(path, [1.7, 1.12, 0.95, 0.78, 0.58, 0.36, 0.12].map((k) => k * girth), 10, bark);
    return path;
  });

  clouds.forEach((cloud, i) => {
    const leader = leaders[i % leaders.length];
    const reach = Math.hypot(cloud.centre[0] - at[0], cloud.centre[2] - at[2]);
    const wanted = clamp(cloud.centre[1] - at[1] - reach * 0.75, clear * 0.85, H * 0.8);
    const t = clamp(wanted / (middle + ry * 0.55), 0.1, 0.95) * 6;
    const low = Math.min(5, Math.floor(t));
    const from = lerp(leader[low], leader[low + 1], t - low);
    const thick = girth * clamp(0.55 * (1 - wanted / H), 0.12, 0.45);
    const bow = add(lerp(from, cloud.centre, 0.55), [0, reach * 0.12, 0]);
    out.wood.tube([from, bow, cloud.centre], [thick, thick * 0.6, thick * 0.28], 6, bark);

    // Twigs. In leaf a few are enough; bare, they are the whole picture.
    const bare = 1 - phase.leafCover;
    const twigs = Math.round((3 + bare * 12) * clamp(detail + 0.3, 0.4, 1));
    for (let k = 0; k < twigs; k += 1) {
      // Off the outer half of the limb, never all from its tip, which is a broom.
      const root = lerp(bow, cloud.centre, 0.15 + 0.85 * ((k + rng()) / Math.max(1, twigs)));
      const d = unit(add(cloud.out, add(scale(randomDirection(rng), 1.1), [0, 0.35, 0])));
      const long = cloud.r * Math.min(rx, ry) * (0.7 + rng() * 0.6);
      const end = add(root, scale(d, long));
      const thin = Math.max(0.004, thick * 0.2);
      out.wood.tube([root, end], [thin, thin * 0.4], 4, bark);
      for (let j = 0; j < Math.round(bare * 4); j += 1) {
        const s = lerp(root, end, 0.35 + rng() * 0.6);
        const e = add(s, scale(unit(add(d, scale(randomDirection(rng), 0.9))), long * 0.42));
        out.wood.tube([s, e], [thin * 0.5, thin * 0.2], 3, bark);
      }
    }
  });

  // Leaves, blossom and fruit, scattered through each cloud and thicker outside.
  const area = 4 * Math.PI * rx * ((rx + ry) / 2);
  const dense = kind === 'needle' ? 4.4 : 5.2;
  const wantedLeaves = clamp((area / (sprig * sprig)) * dense, 260, 26000);
  const scatterIn = (n: number, mesh: Mesh3, size: number, colour: (tone: number) => Tint, rim: number) => {
    for (let i = 0; i < n; i += 1) {
      const cloud = clouds[i % clouds.length];
      const d = randomDirection(rng);
      const depth = rim + (1 - rim) * Math.sqrt(rng());
      const p = add(cloud.centre, [
        d[0] * cloud.r * rx * depth,
        d[1] * cloud.r * ry * depth * 0.85,
        d[2] * cloud.r * rx * depth,
      ]);
      const light = unit(add(add(scale(d, 0.75), scale(unit(sub(p, heart)), 0.6)), [0, 0.15, 0]));
      place(mesh, rng, p, light, light, size * (0.7 + rng() * 0.55), colour(cloud.tone), 0.9);
    }
  };
  scatterIn(Math.round(wantedLeaves * phase.leafCover), out.leaves[kind], sprig, (t) => leafTint(g, t), 0.3);
  if (phase.flower > 0.05 && isShowy(species)) {
    scatterIn(Math.round(wantedLeaves * 0.3 * phase.flower), out.blooms.blossom, sprig * 0.62, () => bloomTint(g), 0.75);
  }
  if (phase.fruit > 0.05) {
    scatterIn(Math.round(wantedLeaves * 0.07 * phase.fruit), out.blooms.berry, Math.min(0.1, sprig * 0.3), () => berryTint(g), 0.85);
  }
}

/** A rounded solid the leaves grow over, from a dome to a clipped box. */
interface Solid {
  /** Height of its widest point above the ground. */
  waist: number;
  rx: number;
  rz: number;
  up: number;
  down: number;
  /** 2 is an egg; higher squares the shoulders, as shears do. */
  power: number;
  /** How much narrower the top is than the foot, 0–1. */
  taper: number;
  /** How far the surface swells and dips, as a share of its size. */
  lumps: number;
}

/** A leafy surface: dense, shaded from within, with flowers standing on it. */
function growSolid(
  g: Growth,
  solid: Solid,
  /** This solid's part of a plant made of several, so that together they carry
   *  one plant's worth of leaves and flowers. */
  share = 1,
  /** True where another part of the same plant is in the way. */
  buried: (p: V3) => boolean = () => false,
): void {
  const { rng, out, at, phase, species, detail, facing, H, W } = g;
  const kind = sprigOf(species);
  // Needles leave more daylight between them, so their sprigs overlap further.
  const base = sprigSize(kind) * (species.clipped === true ? 0.55 : kind === 'needle' ? 1.3 : 1);
  const sprig = Math.min(base, W * 0.15) / Math.sqrt(clamp(detail, COARSEST, 1));
  const swell = [rng() * 6, rng() * 6, rng() * 6];
  const cos = Math.cos(facing);
  const sin = Math.sin(facing);
  const { rx, rz, up, down, power, taper, lumps } = solid;

  const surface = (d: V3): { p: V3; n: V3 } => {
    const ry = d[1] >= 0 ? up : down;
    const k =
      (Math.abs(d[0]) ** power + Math.abs(d[1]) ** power + Math.abs(d[2]) ** power) ** (-1 / power);
    const wave =
      Math.sin(d[0] * 5 + swell[0]) * Math.sin(d[1] * 4 + swell[1]) * Math.sin(d[2] * 5 + swell[2]);
    const r = k * (1 - lumps * (0.5 + 0.5 * wave));
    const y = solid.waist + d[1] * r * ry;
    const narrow = 1 - taper * clamp01(y / Math.max(0.01, solid.waist + up));
    const x = d[0] * r * rx * narrow;
    const z = d[2] * r * rz * narrow;
    const nx = (Math.sign(d[0]) * Math.abs(d[0]) ** (power - 1)) / Math.max(0.05, rx);
    const nz = (Math.sign(d[2]) * Math.abs(d[2]) ** (power - 1)) / Math.max(0.05, rz);
    const ny = (Math.sign(d[1]) * Math.abs(d[1]) ** (power - 1)) / Math.max(0.05, ry);
    return {
      p: add(at, [x * cos - z * sin, y, x * sin + z * cos]),
      n: unit([nx * cos - nz * sin, ny, nx * sin + nz * cos]),
    };
  };

  const bark = barkTint(g);
  if (phase.leafCover < 0.5) {
    // Out of leaf: the framework that was inside it all along.
    for (let i = 0; i < Math.ceil(46 * share); i += 1) {
      const d = unit(add(randomDirection(rng), [0, 0.8, 0]));
      const { p } = surface(d);
      // Every stem comes up from the one crown, whichever part it goes to.
      const foot = add(g.root ?? at, [(p[0] - at[0]) * 0.12, 0, (p[2] - at[2]) * 0.12]);
      const mid = add(lerp(foot, p, 0.5), [0, H * 0.06, 0]);
      const r = clamp(0.004 + 0.006 * H, 0.004, 0.02);
      out.wood.tube([foot, mid, p], [r, r * 0.7, r * 0.25], 4, bark);
      if (species.clipped === true) continue;
      // Side shoots off the upper half. Without them a bare shrub is a handful
      // of canes, whatever it is.
      const run = unit(sub(p, mid));
      for (let k = 0; k < 4; k += 1) {
        const from = lerp(mid, p, 0.1 + rng() * 0.75);
        const way = unit(add(run, scale(randomDirection(rng), 0.65)));
        out.wood.tube([from, add(from, scale(way, Math.min(H, W) * (0.1 + rng() * 0.12)))], [r * 0.42, r * 0.15], 3, bark);
      }
    }
  }
  if (phase.leafCover > 0.45) {
    // A dark heart, well inside the leaves.
    const rows = 14;
    const turns = 24;
    const dark = scale(leafTint(g, 1), 0.26);
    const ring = Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: turns + 1 }, (_, j) => {
        const lift = (i / rows) * Math.PI - Math.PI / 2;
        const turn = (j / turns) * Math.PI * 2;
        const s = surface([Math.cos(lift) * Math.cos(turn), Math.sin(lift), Math.cos(lift) * Math.sin(turn)]);
        const centre = add(at, [0, solid.waist, 0]);
        return out.core.vertex(lerp(centre, s.p, species.clipped === true ? 0.84 : 0.72), s.n, dark, 0, 0);
      }),
    );
    for (let i = 0; i < rows; i += 1) {
      for (let j = 0; j < turns; j += 1) {
        out.core.indices.push(ring[i][j], ring[i + 1][j], ring[i + 1][j + 1]);
        out.core.indices.push(ring[i][j], ring[i + 1][j + 1], ring[i][j + 1]);
      }
    }
  }

  const area = Math.PI * (rx + rz) * (up + down) * 0.9 + Math.PI * rx * rz;
  const wanted = clamp((area / (sprig * sprig)) * (power > 2.5 ? 12 : kind === 'needle' ? 17 : species.clipped === true ? 10 : 14), 260 * share, 30000);
  // Aim at the solid's own proportions, or a tall column is bald at the waist.
  const aim = (): V3 => {
    const d = randomDirection(rng);
    return unit([d[0], d[1], d[2]]);
  };
  for (let i = 0; i < Math.round(wanted * phase.leafCover); i += 1) {
    const { p, n } = surface(aim());
    if (p[1] < at[1] + 0.01 || buried(p)) continue;
    if (species.clipped !== true && i % 4 !== 0) {
      // Shears leave leaves lying in a surface. Unclipped, every shoot points
      // out of the plant and somewhat up, and starts at its own depth, with the
      // deep ones in shade: that is the difference between a shrub and a rock
      // with leaves on it.
      const depth = rng() ** 1.5;
      const long = sprig * (0.7 + rng() * 0.6);
      const way = unit(add(add(n, [0, 0.4, 0]), scale(randomDirection(rng), 0.65)));
      const foot = lerp(p, add(at, [0, p[1] - at[1], 0]), Math.min(0.8, (long * 0.75) / Math.max(rx, 0.1) + depth * 0.2));
      const light = unit(add(n, scale(way, 0.5)));
      sprout(out.leaves[kind], rng, foot, way, light, long, leafTint(g, 1.08 - depth * 0.5));
      continue;
    }
    const centre = add(at, [0, p[1] - at[1], 0]);
    const inset = lerp(p, centre, rng() ** 2 * 0.13 + (sprig * 0.3) / Math.max(rx, 0.1));
    const light = unit(add(n, scale(randomDirection(rng), species.clipped === true ? 0.2 : 0.4)));
    place(out.leaves[kind], rng, inset, n, light, sprig * (0.75 + rng() * 0.5), leafTint(g), 0.85);
  }

  if (phase.flower > 0.05 && isShowy(species)) {
    const spiky = hasWands(species);
    const size = spiky ? 0.024 : clamp(W * 0.075, 0.05, 0.15);
    const n = Math.round(clamp((area / (size * size)) * (spiky ? 0.1 : 0.2), 20 * share, 1800) * phase.flower);
    for (let i = 0; i < n; i += 1) {
      const d = aim();
      const { p, n: face } = surface(unit([d[0], Math.abs(d[1]) * 0.9 + 0.1, d[2]]));
      if (buried(p)) continue;
      const c = bloomTint(g);
      if (spiky) {
        // Held clear of the leaves on wands of their own, leaning out all round.
        const stem = unit(add(add(face, scale(randomDirection(rng), 0.22)), [0, 0.75, 0]));
        const wand = H * (0.16 + rng() * 0.14);
        out.wood.tube([p, add(p, scale(stem, wand))], [0.0016, 0.0012], 3, scale(leafTint(g), 0.7));
        const spike = Math.min(wand * 0.55, 0.075);
        for (let k = 0; k < 5; k += 1) {
          const q = add(p, scale(stem, wand - spike + (spike * k) / 4));
          place(out.blooms.floret, rng, q, face, face, size * (1 - k * 0.09), c, 0.8);
        }
      } else {
        // A truss has depth: several flowers round a small dome, not one card.
        const truss = bloomOf(species) === 'blossom' ? 5 : 1;
        for (let k = 0; k < truss; k += 1) {
          const d2 = unit(add(face, scale(randomDirection(rng), truss > 1 ? 0.85 : 0)));
          // Clear of the shoots, which would otherwise bury every flower on top.
          const proud = species.clipped === true ? 0 : sprig * 0.3;
          const q = add(add(p, scale(face, proud)), scale(d2, size * (truss > 1 ? 0.42 : 0.1)));
          place(out.blooms[bloomOf(species)], rng, q, d2, d2, truss > 1 ? size * 0.72 : size, c, 0.3);
        }
      }
    }
  }
  if (phase.fruit > 0.05) {
    for (let i = 0; i < Math.round(clamp(area * 60, 20 * share, 700) * phase.fruit); i += 1) {
      const { p, n } = surface(aim());
      if (p[1] > at[1] && !buried(p)) place(out.blooms.berry, rng, p, n, n, 0.028 + W * 0.004, berryTint(g), 0.3);
    }
  }
}

/** Plants that carry their flowers on wands above a low cushion of leaf. */
function hasWands(species: Species): boolean {
  return species.genus === 'Lavandula' || species.genus === 'Nepeta' || species.genus === 'Salvia';
}

/** The year's new growth, breaking the outline that would otherwise be a ball. */
function growShoots(g: Growth, count: number, from: (d: V3) => V3): void {
  const { rng, out, species, phase, detail, H, W } = g;
  const kind = sprigOf(species);
  const size = Math.min(sprigSize(kind), W * 0.15) / Math.sqrt(clamp(detail, COARSEST, 1));
  for (let i = 0; i < Math.round(count * phase.leafCover); i += 1) {
    const d = randomDirection(rng);
    const outward = unit([d[0], Math.abs(d[1]) * 0.9 + 0.15, d[2]]);
    const p = sub(from(outward), scale(outward, Math.min(size * 0.45, W * 0.1)));
    const way = unit(add(add(outward, [0, 0.55, 0]), scale(randomDirection(rng), 0.35)));
    // Short, and a share of the plant: the size on the plan is a promise, and
    // shoots are the easiest way to break it.
    const long = Math.min(W, H) * (0.04 + rng() * 0.05);
    out.wood.tube([p, add(p, scale(way, long))], [0.0035, 0.0015], 3, scale(leafTint(g), 0.5));
    for (let k = 0; k < 3; k += 1) {
      const q = add(p, scale(way, long * (0.35 + k * 0.32)));
      place(out.leaves[kind], rng, q, way, outward, size * (0.95 - k * 0.17), leafTint(g), 1.1);
    }
  }
}

/**
 * A shrub left to itself.
 *
 * One dome is what shears make. A shrub that has never met any is several
 * domes, each a branch system of its own that has pushed out where there was
 * light, with hollows of shade between them — and it is the hollows, more than
 * the leaves, that make it look soft.
 */
function growShrub(g: Growth): void {
  const { rng, at, W, species } = g;
  // A wand-flowered plant measures to the tips of its flowers, not its leaves.
  const H = g.H * (hasWands(species) ? 0.8 : 0.93);
  const n = Math.round(clamp(6 + W * 2.4, 6, 12));
  const start = rng() * Math.PI * 2;
  const parts = Array.from({ length: n }, (_, i) => {
    const middle = i === 0;
    const r = (middle ? 0.34 : 0.2 + rng() * 0.1) * W;
    const turn = start + i * 2.39996 + (rng() - 0.5) * 0.7;
    const off = middle ? 0 : W * 0.48 - r;
    const reach = middle ? 0 : off * (i < 3 ? 0.55 : 0.8 + rng() * 0.2);
    // Lower towards the outside, never two the same, and always two shoulders
    // close under the top: one peak on its own is the neck of a bottle.
    const top = H * (middle ? 1 : i < 3 ? 0.88 + rng() * 0.07 : 0.66 + rng() * 0.24);
    return { at: add(at, [Math.cos(turn) * reach, 0, Math.sin(turn) * reach]), r, top };
  });
  const within = (part: (typeof parts)[number], p: V3, by: number): boolean => {
    const waist = part.top * 0.42;
    const up = p[1] - at[1] - waist;
    const tall = up > 0 ? part.top - waist : waist;
    return Math.hypot((p[0] - part.at[0]) / part.r, up / tall, (p[2] - part.at[2]) / part.r) < by;
  };
  const whole = parts.reduce((sum, p) => sum + p.r * p.r, 0);
  parts.forEach((part, i) => {
    growSolid(
      { ...g, at: part.at, root: at },
      {
        waist: part.top * 0.42,
        rx: part.r,
        rz: part.r,
        up: part.top * 0.58,
        down: part.top * 0.42,
        power: 2,
        taper: 0,
        lumps: 0.2,
      },
      (part.r * part.r) / whole,
      (p) => parts.some((other, j) => j !== i && within(other, p, 0.66)),
    );
  });
  growShoots(g, clamp(16 + W * 20, 12, 70), (d) => {
    const part = parts[Math.floor(rng() * parts.length)];
    const waist = part.top * 0.42;
    return add(part.at, [d[0] * part.r * 0.9, waist + d[1] * part.top * 0.52, d[2] * part.r * 0.9]);
  });
}

/** Flowers, or the dry heads they leave, each on its own stem above the leaves. */
function growStems(
  g: Growth,
  count: number,
  foot: number,
  head: (tip: V3, along: V3, colour: Tint) => void,
): void {
  const { rng, out, at, phase, H, W } = g;
  const showing = Math.max(phase.flower, phase.seedhead);
  const dry = phase.seedhead > phase.flower;
  const green = dry ? tint(STRAW, 0.7) : scale(leafTint(g), 0.8);
  for (let i = 0; i < Math.round(count * clamp01(showing * 1.3)); i += 1) {
    const turn = i * 2.39996 + rng();
    const r = Math.sqrt((i + 0.5) / count) * W * 0.46;
    const tip = add(at, [Math.cos(turn) * r, H * (0.8 + rng() * 0.2), Math.sin(turn) * r]);
    const base = add(at, [Math.cos(turn) * r * foot, 0, Math.sin(turn) * r * foot]);
    const mid = add(lerp(base, tip, 0.55), [0, H * 0.05, 0]);
    const thin = clamp(H * 0.0035, 0.0018, 0.008);
    out.wood.tube([base, mid, tip], [thin, thin * 0.9, thin * 0.6], 4, green);
    head(tip, unit(sub(tip, mid)), dry ? tint(STRAW, 0.6 + rng() * 0.4) : bloomTint(g));
  }
}

/** A low leafy clump: leaves arching out of one crown. */
function growClump(g: Growth, leafHeight: number): void {
  const { rng, out, at, phase, species, W, detail } = g;
  const strappy = species.type === 'bulb' || species.genus === 'Hemerocallis' || species.genus === 'Iris'
    || species.genus === 'Phormium' || species.genus === 'Yucca' || species.genus === 'Crocosmia'
    || species.genus === 'Kniphofia';
  const long = clamp(W * 0.18, 0.04, 0.24);
  const n = strappy
    ? Math.round(clamp(18 + W * 60, 14, 90))
    : Math.round(clamp(((Math.PI * W * W) / 4 / (long * long * 0.42)) * 3.2, 40, 420) * clamp(detail + 0.35, 0.5, 1));
  for (let i = 0; i < Math.round(n * phase.leafCover); i += 1) {
    const turn = i * 2.39996 + rng() * 0.6;
    const ring = Math.sqrt((i + 0.5) / n);
    const way: V3 = [Math.cos(turn), 0, Math.sin(turn)];
    const side: V3 = [-way[2], 0, way[0]];
    const light = unit([way[0] * ring * 0.8, 1, way[2] * ring * 0.8]);
    const top = leafHeight * (1 - ring * ring * 0.6) * (0.55 + rng() * 0.45);
    const reach = ring * W * 0.5;
    const c = leafTint(g);
    if (strappy) {
      const height = leafHeight * (0.7 + rng() * 0.3);
      const path = [0, 0.35, 0.7, 1].map((t): V3 =>
        add(at, [way[0] * reach * t ** 1.8, height * Math.sin(t * 1.75) * 0.98, way[2] * reach * t ** 1.8]));
      const w = clamp(W * 0.055, 0.008, 0.05);
      out.leaves.blade.ribbon(path, [w * 0.8, w, w * 0.8, 0.001], side, light, scale(c, 0.4), scale(c, 0.6));
      continue;
    }
    const shoulder = Math.max(0, reach - long * 0.75);
    const p0 = add(at, [way[0] * shoulder, top * 0.86, way[2] * shoulder]);
    // Held nearly level in the middle of the clump and tipping outwards at its
    // edge, each by its own amount; all drooping alike reads as a fir tree.
    const tip = long * (0.16 - ring * 0.3 + (rng() - 0.5) * 0.4);
    const p1 = add(at, [way[0] * (shoulder + long * 0.42), top * 0.86 + long * 0.12 + tip * 0.4, way[2] * (shoulder + long * 0.42)]);
    const p2 = add(at, [way[0] * (shoulder + long * 0.78), top * 0.86 + tip, way[2] * (shoulder + long * 0.78)]);
    const wide = long * 0.72;
    out.leaves.broad.ribbon([p0, p1, p2], [wide, wide, wide], side, light, c);
  }
  if (!strappy && phase.leafCover > 0.5) {
    // Leaf stalks, felt rather than seen, but without them the leaves hover.
    for (let i = 0; i < 16; i += 1) {
      const turn = i * 2.39996;
      const r = W * 0.3 * Math.sqrt(i / 16);
      const top = add(at, [Math.cos(turn) * r, leafHeight * 0.75, Math.sin(turn) * r]);
      out.wood.tube([at, top], [0.005, 0.003], 4, scale(leafTint(g), 0.5));
    }
  }
}

function clumpWithFlowers(g: Growth): void {
  const { H, W, species, out, rng } = g;
  growClump(g, H * 0.74);
  const kind = bloomOf(species);
  const size = clamp(W * 0.07, 0.022, 0.07);
  growStems(g, Math.round(clamp(16 + W * 90, 10, 130)), 0.5, (tip, along, c) => {
    place(out.blooms[kind], rng, tip, unit(add(along, [0, 0.4, 0])), [0, 1, 0], size, c, 0.35);
    place(out.blooms[kind], rng, add(tip, [0, -size * 0.2, 0]), along, [0, 1, 0], size * 0.85, c, 0.9);
  });
}

// ----------------------------------------------------- the simpler shapes

function growGrass(g: Growth): void {
  const { rng, out, at, phase, H, W, detail } = g;
  const dry = phase.leafCover < 0.4;
  const cover = Math.max(phase.leafCover, phase.seedhead);
  const n = Math.round(clamp(320 + W * 420, 200, 1000) * clamp(detail + 0.3, 0.5, 1) * cover);
  const w = clamp(W * 0.009, 0.003, 0.011) / Math.sqrt(clamp(detail, 0.35, 1));
  for (let i = 0; i < n; i += 1) {
    const turn = rng() * Math.PI * 2;
    const way: V3 = [Math.cos(turn), 0, Math.sin(turn)];
    const reach = W * 0.5 * rng() ** 0.7;
    const tall = H * (0.42 + rng() * 0.4);
    const root = W * 0.1 * rng();
    const path = [0, 0.3, 0.58, 0.82, 1].map((t): V3 =>
      add(at, [way[0] * (root + (reach - root) * t ** 2.1), tall * Math.sin(t * 1.95) * 1.02, way[2] * (root + (reach - root) * t ** 2.1)]));
    const c = dry ? tint(STRAW, 0.55 + rng() * 0.5) : leafTint(g);
    const light = unit(add(way, [0, 1.4, 0]));
    out.leaves.blade.ribbon(path, [w, w, w * 0.85, w * 0.6, 0.0005], [-way[2], 0, way[0]], light, scale(c, 0.26), scale(c, 0.52));
  }
  growStems(g, Math.round(clamp(10 + W * 20, 8, 40)), 0.15, (tip, along, c) => {
    const long = clamp(H * 0.16, 0.05, 0.3);
    const right = unit(cross(along, randomDirection(rng)));
    out.blooms.plume.card(sub(tip, scale(along, long * 0.4)), scale(right, long * 0.24), scale(along, long * 0.5), [0, 1, 0], c);
    const other = unit(cross(along, right));
    out.blooms.plume.card(sub(tip, scale(along, long * 0.4)), scale(other, long * 0.24), scale(along, long * 0.5), [0, 1, 0], c);
  });
}

function growAiry(g: Growth): void {
  const { rng, out, H, W, species, phase, at } = g;
  growClump({ ...g, W: W * 0.75 }, H * 0.42);
  // Thin leafy wands up through the plant, which is what makes it see-through.
  for (let i = 0; i < Math.round(15 * phase.leafCover); i += 1) {
    const turn = i * 2.39996 + rng();
    const r = W * 0.42 * Math.sqrt(rng());
    const top = add(at, [Math.cos(turn) * r, H * (0.55 + rng() * 0.25), Math.sin(turn) * r]);
    out.wood.tube([at, top], [0.0035, 0.002], 4, scale(leafTint(g), 0.6));
    for (let k = 0; k < 6; k += 1) {
      const p = lerp(at, top, 0.3 + k * 0.13);
      place(out.leaves.small, rng, p, [0, 1, 0], [0, 1, 0], clamp(W * 0.17, 0.04, 0.12), leafTint(g), 1);
    }
  }
  const kind = bloomOf(species) === 'daisy' ? 'daisy' : 'floret';
  const size = clamp(W * 0.12, 0.03, 0.1);
  growStems(g, Math.round(clamp(16 + W * 26, 12, 46)), 0.3, (tip, along, c) => {
    for (let k = 0; k < (kind === 'daisy' ? 1 : 3); k += 1) {
      const p = add(tip, scale(randomDirection(rng), k * size * 0.5));
      place(out.blooms[kind], rng, p, unit(add(along, [0, 0.5, 0])), [0, 1, 0], size, c, 0.35);
    }
  });
}

function growSpires(g: Growth): void {
  const { rng, out, H, W } = g;
  growClump(g, H * 0.38);
  const size = clamp(W * 0.13, 0.03, 0.085);
  growStems(g, Math.round(clamp(5 + W * 9, 5, 18)), 0.35, (tip, along, c) => {
    const long = H * 0.46;
    const n = Math.round(clamp((long / size) * 7, 16, 90));
    for (let i = 0; i < n; i += 1) {
      const t = i / n;
      const turn = i * 2.39996;
      const outward: V3 = [Math.cos(turn), 0.15, Math.sin(turn)];
      const p = add(sub(tip, scale(along, t * long)), scale(outward, size * (0.12 + t * 0.42)));
      place(out.blooms.floret, rng, p, unit(outward), unit(outward), size * (0.45 + t * 0.6), c, 0.4);
    }
  });
}

function growGlobes(g: Growth): void {
  const { rng, out, H, W, species } = g;
  growClump(g, H * 0.36);
  const r = clamp(W * 0.17, 0.025, 0.07);
  const tulip = species.genus === 'Tulipa';
  growStems(g, 7, 0.3, (tip, _along, c) => {
    for (let i = 0; i < (tulip ? 14 : 60); i += 1) {
      const d = randomDirection(rng);
      const p = add(tip, [d[0] * r * 0.8, d[1] * r * (tulip ? 1.2 : 0.8), d[2] * r * 0.8]);
      place(out.blooms[tulip ? 'single' : 'floret'], rng, p, d, d, r * (tulip ? 1.3 : 0.7), c, 0.2);
    }
  });
}

function growFern(g: Growth, trunk: number): void {
  const { rng, out, at, phase, H, W, form } = g;
  const crown = add(at, [0, trunk, 0]);
  if (trunk > 0) {
    const r = clamp(H * 0.05, 0.06, 0.16);
    out.wood.tube([at, lerp(at, crown, 0.5), crown], [r * 1.25, r, r * 0.95], 12, barkTint(g, 0.6));
  }
  const n = Math.max(16, Math.round(form.stems.length * 1.8));
  const lift = H - trunk;
  for (let i = 0; i < Math.round(n * phase.leafCover); i += 1) {
    const turn = i * 2.39996 + rng() * 0.3;
    const way: V3 = [Math.cos(turn), 0, Math.sin(turn)];
    const reach = W * 0.5 * (0.65 + 0.35 * rng());
    const tall = lift * (0.45 + 0.55 * rng());
    const path = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): V3 =>
      add(crown, [way[0] * reach * t ** 1.1, tall * Math.sin(t * 2.35), way[2] * reach * t ** 1.1]));
    const w = Math.hypot(reach, tall) * 0.26;
    out.leaves.frond.ribbon(path, path.map(() => w), [-way[2], 0, way[0]], unit(add(way, [0, 1.2, 0])), leafTint(g));
  }
}

/** Trained on a frame: a clear stem, and leaf held to a flat or level shape. */
function growTrained(g: Growth, stem: number, half: number, depth: number): void {
  const { out, at, H, W, facing, form } = g;
  const bark = barkTint(g);
  if (stem > 0.05) {
    const r = clamp(0.012 * H + 0.01, 0.02, 0.09);
    out.wood.tube([add(at, [0, -0.05, 0]), add(at, [0, stem * 0.5, 0]), add(at, [0, stem + (H - stem) * 0.6, 0])], [r * 1.3, r, r * 0.5], 9, bark);
  }
  // The framework tied to the wires, in the plant's own plane.
  const way: V3 = [Math.cos(facing), 0, Math.sin(facing)];
  for (const b of form.trained?.branches ?? []) {
    const foot = form.trunkFraction > 0.2 ? stem : 0;
    const span = H - foot;
    const a = add(at, add(scale(way, b.x0 * W), [0, foot + b.y0 * span, 0]));
    const z = add(at, add(scale(way, b.x1 * W), [0, foot + b.y1 * span, 0]));
    const r = clamp(0.007 * H, 0.006, 0.03) * (b.depth === 0 ? 1.3 : 0.7);
    out.wood.tube([a, z], [r, r * 0.6], 5, bark);
  }
  growSolid(g, {
    waist: stem + (H - stem) / 2,
    rx: W / 2,
    rz: half,
    up: (H - stem) / 2,
    down: (H - stem) / 2,
    power: 7,
    taper: 0,
    lumps: depth,
  });
}

/** Grow one plant into the garden. */
export function growPlant(spot: PlantSpot, out: GardenMeshes): void {
  const { species, size, phase } = spot;
  if (phase.dormant && phase.seedhead < 0.03) return;
  const H = Math.max(0.04, size.height);
  const W = Math.max(0.04, size.spread);
  const form = getForm(species, spot.seed);
  const g: Growth = { ...spot, H, W, form, out, rng: mulberry32(spot.seed ^ 0x3d3d) };
  const clipped = species.clipped === true;

  switch (species.habit) {
    case 'round':
    case 'multistem':
      growTree(g);
      break;
    case 'mound':
      if (clipped) growSolid(g, { waist: H * 0.34, rx: W / 2, rz: W / 2, up: H * 0.66, down: H * 0.34, power: 2.3, taper: 0, lumps: 0.02 });
      else growShrub(g);
      break;
    case 'columnar':
      growSolid(g, { waist: H * 0.5, rx: W / 2, rz: W / 2, up: H * 0.5, down: H * 0.5, power: clipped ? 6 : 2.6, taper: clipped ? 0.06 : species.type === 'conifer' ? 0.72 : 0.3, lumps: clipped ? 0.015 : 0.24 });
      if (!clipped) {
        const narrow = species.type === 'conifer' ? 0.72 : 0.3;
        growShoots(g, clamp(20 + W * H * 9, 16, 90), (d) => {
          const up = H * (0.5 + d[1] * 0.44);
          const r = (W / 2) * 0.86 * (1 - narrow * (up / H)) * Math.sqrt(Math.max(0, 1 - d[1] ** 4));
          const flat = Math.max(0.01, Math.hypot(d[0], d[2]));
          return add(g.at, [(d[0] / flat) * r, up, (d[2] / flat) * r]);
        });
      }
      break;
    case 'clump':
      clumpWithFlowers(g);
      break;
    case 'tussock':
      growGrass(g);
      break;
    case 'airy':
      growAiry(g);
      break;
    case 'spire':
      growSpires(g);
      break;
    case 'globe':
      growGlobes(g);
      break;
    case 'fern':
      growFern(g, 0);
      break;
    case 'treefern':
      growFern(g, H * form.trunkFraction);
      break;
    case 'climber':
      growTrained(g, 0, 0.16, 0.2);
      break;
    case 'pleached':
      growTrained(g, H * form.trunkFraction, 0.22, 0.03);
      break;
    case 'umbrella':
      growTrained(g, H * form.trunkFraction, W / 2, 0.04);
      break;
    case 'fan':
      growTrained(g, H * 0.12, 0.1, 0.3);
      break;
    case 'cordon':
      growTrained(g, H * 0.1, 0.12, 0.3);
      break;
    default:
      unhandled(species.habit, 'the 3D view');
  }
}
