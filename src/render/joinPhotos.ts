import { SIDE_ANGLE, type SitePhoto } from '../model/sitePhotos';
import { smoothstep } from './palette';

/**
 * Four photographs into one view all the way round.
 *
 * Nothing is recognised or matched: each photograph is laid where its lens and
 * its settings say it belongs, and neighbours are mixed across a narrow band.
 * Narrow, because the same tree seen in two photographs never lands in quite
 * the same place, and a wide mix shows it twice.
 *
 * It works on plain arrays, so the little view the sliders are set by and the
 * finished picture are one piece of arithmetic and cannot disagree.
 */
export interface Pixels {
  /** Red, green, blue, opacity, a byte each, from the top left. */
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface PlacedPhoto {
  pixels: Pixels;
  /** Degrees clockwise from up the plan that the camera faced. */
  centre: number;
  fov: number;
  pitch: number;
  roll: number;
}

export function placePhoto(photo: SitePhoto, pixels: Pixels): PlacedPhoto {
  const { fov, pitch, roll } = photo;
  return { pixels, centre: SIDE_ANGLE[photo.side] + photo.turn, fov, pitch, roll };
}

/** The piece of the surroundings wanted, in degrees, evenly spaced both ways. */
export interface Frame {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const RAD = Math.PI / 180;

interface Landing {
  /** Where on the photograph, 0–1 from its top left. */
  u: number;
  v: number;
  /** 1 well inside the photograph, fading to 0 at its edges. */
  sure: number;
  /** How much this photograph should win against a neighbour here. */
  claim: number;
}

/** Where a direction falls on a photograph, or null if it is not on it. */
export function land(photo: PlacedPhoto, azimuth: number, elevation: number): Landing | null {
  const d = (azimuth - photo.centre) * RAD;
  const e = elevation * RAD;
  const p = photo.pitch * RAD;
  const x = Math.sin(d) * Math.cos(e);
  const y = Math.sin(e);
  const z = Math.cos(d) * Math.cos(e);
  const ahead = y * Math.sin(p) + z * Math.cos(p);
  if (ahead < 0.05) return null;
  const px = x / ahead;
  const py = (y * Math.cos(p) - z * Math.sin(p)) / ahead;
  const r = photo.roll * RAD;
  const wide = Math.tan((photo.fov / 2) * RAD);
  const tall = (wide * photo.pixels.height) / photo.pixels.width;
  const nx = (px * Math.cos(r) - py * Math.sin(r)) / wide;
  const ny = (px * Math.sin(r) + py * Math.cos(r)) / tall;
  if (Math.abs(nx) >= 1 || Math.abs(ny) >= 1) return null;
  // The top fades slowly, because above it is only sky, and a hard line across
  // the sky is the first thing anybody would see.
  const sure =
    smoothstep(0, 0.1, 1 - Math.abs(nx)) * smoothstep(0, 0.4, 1 - ny) * smoothstep(0, 0.08, 1 + ny);
  return { u: (nx + 1) / 2, v: (1 - ny) / 2, sure, claim: sure * (1 - Math.abs(nx)) ** 4 };
}

function sample({ data, width, height }: Pixels, u: number, v: number, into: Float64Array): void {
  const x = Math.max(0, Math.min(width - 1.001, u * width - 0.5));
  const y = Math.max(0, Math.min(height - 1.001, v * height - 0.5));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const a = (y0 * width + x0) * 4;
  const b = Math.min(width - 1, x0 + 1) * 4 + y0 * width * 4;
  const down = y0 + 1 < height ? width * 4 : 0;
  for (let c = 0; c < 3; c += 1) {
    into[c] =
      (data[a + c] * (1 - fx) + data[b + c] * fx) * (1 - fy) +
      (data[a + down + c] * (1 - fx) + data[b + down + c] * fx) * fy;
  }
}

/**
 * How much to brighten or darken each photograph so that neighbours agree.
 *
 * A phone sets its exposure afresh for every picture, so the one towards the
 * sun comes out dark. Where two overlap they are pictures of the same thing,
 * and the difference between them there is the difference to take out.
 */
export function evenOut(photos: PlacedPhoto[]): number[] {
  const n = photos.length;
  const gap = photos.map(() => new Float64Array(n));
  const weight = photos.map(() => new Float64Array(n));
  const c = new Float64Array(3);
  const brightness = (photo: PlacedPhoto, at: Landing) => {
    sample(photo.pixels, at.u, at.v, c);
    return Math.log(8 + 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]);
  };
  let overlap = 0;
  for (let azimuth = 0; azimuth < 360; azimuth += 2) {
    for (let elevation = -10; elevation <= 30; elevation += 4) {
      const here = photos.map((photo) => land(photo, azimuth, elevation));
      for (let i = 0; i < n; i += 1) {
        const a = here[i];
        if (a === null) continue;
        for (let j = i + 1; j < n; j += 1) {
          const b = here[j];
          if (b === null) continue;
          const d = brightness(photos[i], a) - brightness(photos[j], b);
          gap[i][j] += d;
          gap[j][i] -= d;
          weight[i][j] += 1;
          weight[j][i] += 1;
          overlap += 1;
        }
      }
    }
  }
  const change = new Float64Array(n);
  if (overlap === 0) return photos.map(() => 1);
  for (let round = 0; round < 60; round += 1) {
    for (let i = 0; i < n; i += 1) {
      let sum = 0;
      let total = overlap * 0.03;
      for (let j = 0; j < n; j += 1) {
        sum += weight[i][j] * change[j] - gap[i][j];
        total += weight[i][j];
      }
      change[i] = sum / total;
    }
  }
  return Array.from(change, (g) => Math.max(0.6, Math.min(1.6, Math.exp(g))));
}

export interface Join {
  pixels: Pixels;
  /** Fill in some rows. In parts, so that a large join need not freeze the page. */
  fill: (fromRow: number, toRow: number) => void;
}

export function startJoin(photos: PlacedPhoto[], frame: Frame): Join {
  const { width, height, left, right, top, bottom } = frame;
  const data = new Uint8ClampedArray(width * height * 4);
  const gains = evenOut(photos);
  const c = new Float64Array(3);
  const fill = (fromRow: number, toRow: number) => {
    for (let j = fromRow; j < Math.min(height, toRow); j += 1) {
      const elevation = top + ((bottom - top) * (j + 0.5)) / height;
      for (let i = 0; i < width; i += 1) {
        const azimuth = left + ((right - left) * (i + 0.5)) / width;
        let r = 0;
        let g = 0;
        let b = 0;
        let claims = 0;
        let sure = 0;
        for (let k = 0; k < photos.length; k += 1) {
          const at = land(photos[k], azimuth, elevation);
          if (at === null || at.claim <= 0) continue;
          sample(photos[k].pixels, at.u, at.v, c);
          const w = at.claim * gains[k];
          r += c[0] * w;
          g += c[1] * w;
          b += c[2] * w;
          claims += at.claim;
          sure += at.sure;
        }
        if (claims <= 0) continue;
        const o = (j * width + i) * 4;
        data[o] = r / claims;
        data[o + 1] = g / claims;
        data[o + 2] = b / claims;
        data[o + 3] = Math.min(1, sure) * 255;
      }
    }
  };
  return { pixels: { data, width, height }, fill };
}

/** Degrees over which a photograph's sky gives way to the drawn one beside it. */
const SKY_FADE = 30;
/** Above this many degrees whatever a photograph leaves out is taken to be sky. */
const SKY_FROM = 20;

/**
 * Carry each photograph's sky on past the top of it, for a full circle.
 *
 * A photograph ends partway up, and lower at its corners. Joined there to a
 * drawn sky it leaves an outline of itself overhead, because no two skies match.
 * So where there is a photograph below, the sky above is the photograph's own
 * colour. Directions with no photograph keep the drawn sky.
 */
export function carrySkyUp({ data, width, height }: Pixels, top: number, bottom: number): void {
  const row = (elevation: number) => Math.round(((top - elevation) / (top - bottom)) * height);
  const last = row(SKY_FROM);
  const fadedBy = row(SKY_FROM + 18);
  const BINS = 24;
  const sums = Array.from({ length: BINS }, () => [0, 0, 0, 0]);
  for (let j = 0; j < last; j += 2) {
    for (let i = 0; i < width; i += 4) {
      const o = (j * width + i) * 4;
      if (data[o + 3] < 128) continue;
      // Strongly in favour of the brightest, so that trees and roofs reaching
      // this high do not colour it.
      const w = ((data[o] + data[o + 1] + data[o + 2]) / 765) ** 8 + 1e-9;
      const bin = sums[Math.floor((i / width) * BINS)];
      bin[0] += data[o] * w;
      bin[1] += data[o + 1] * w;
      bin[2] += data[o + 2] * w;
      bin[3] += w;
    }
  }
  // Each direction borrows from its neighbours, so the colour turns smoothly.
  const colours = sums.map((_, b) => {
    const c = [0, 0, 0, 0];
    for (let k = -4; k <= 4; k += 1) {
      const near = sums[(b + k + BINS) % BINS];
      for (let n = 0; n < 4; n += 1) c[n] += near[n] * (5 - Math.abs(k));
    }
    return c;
  });
  const covers = Array.from({ length: width }, (_, i) => data[(last * width + i) * 4 + 3]);
  // How far each direction is from the nearest with no photograph at all.
  const wide = Math.round((width * SKY_FADE) / 360);
  const inside = new Float32Array(width).fill(wide);
  for (const step of [1, -1]) {
    let since = wide;
    for (let k = 0; k < width * 2; k += 1) {
      const i = step > 0 ? k % width : width - 1 - (k % width);
      since = covers[i] < 128 ? 0 : Math.min(wide, since + 1);
      inside[i] = Math.min(inside[i], since);
    }
  }
  for (let i = 0; i < width; i += 1) {
    const covered = covers[i];
    if (covered === 0) continue;
    const at = (i / width) * BINS - 0.5;
    const a = colours[(Math.floor(at) + BINS) % BINS];
    const b = colours[(Math.floor(at) + 1) % BINS];
    if (a[3] <= 0 || b[3] <= 0) continue;
    const t = at - Math.floor(at);
    for (let j = 0; j < last; j += 1) {
      const o = (j * width + i) * 4;
      const had = data[o + 3];
      const height01 = Math.min(1, (last - j) / Math.max(1, last - fadedBy));
      const kept = 1 - smoothstep(0, 1, height01) * (1 - smoothstep(0, wide, inside[i]));
      const share = Math.min(1, had / covered);
      for (let n = 0; n < 3; n += 1) {
        const sky = (a[n] / a[3]) * (1 - t) + (b[n] / b[3]) * t;
        data[o + n] = data[o + n] * share + sky * (1 - share);
      }
      data[o + 3] = Math.max(had, covered) * kept;
    }
  }
}

export function joinPhotos(photos: PlacedPhoto[], frame: Frame): Pixels {
  const join = startJoin(photos, frame);
  join.fill(0, frame.height);
  return join.pixels;
}

/** Whether the photographs reach all the way round, with no gap to fill. */
export function goesAllRound(photos: PlacedPhoto[]): boolean {
  for (let azimuth = 0; azimuth < 360; azimuth += 1) {
    for (const elevation of [0, 12, 24]) {
      const sure = photos.reduce((sum, photo) => sum + (land(photo, azimuth, elevation)?.sure ?? 0), 0);
      if (sure < 0.98) return false;
    }
  }
  return photos.length > 0;
}
