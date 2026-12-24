import { describe, expect, it } from 'vitest';
import { carrySkyUp, evenOut, goesAllRound, joinPhotos, land, type Pixels, type PlacedPhoto } from '../joinPhotos';

const RAD = Math.PI / 180;

/**
 * A photograph of a world whose colour says which way you are looking: red goes
 * round with the compass and green up with the sky. Joined correctly, whatever
 * the camera did, that is exactly what comes back.
 */
const colourAt = (azimuth: number, elevation: number): [number, number] => [
  128 + 90 * Math.sin(azimuth * RAD),
  128 + 1.5 * elevation,
];

function photograph(centre: number, { fov = 106, pitch = 0, roll = 0, gain = 1 } = {}): PlacedPhoto {
  const width = 320;
  const height = 240;
  const data = new Uint8ClampedArray(width * height * 4);
  const wide = Math.tan((fov / 2) * RAD);
  for (let j = 0; j < height; j += 1) {
    for (let i = 0; i < width; i += 1) {
      const nx = ((2 * (i + 0.5)) / width - 1) * wide;
      const ny = ((1 - (2 * (j + 0.5)) / height) * wide * height) / width;
      const px = nx * Math.cos(roll * RAD) + ny * Math.sin(roll * RAD);
      const py = -nx * Math.sin(roll * RAD) + ny * Math.cos(roll * RAD);
      const y = py * Math.cos(pitch * RAD) + Math.sin(pitch * RAD);
      const z = Math.cos(pitch * RAD) - py * Math.sin(pitch * RAD);
      const [r, g] = colourAt(centre + Math.atan2(px, z) / RAD, Math.atan2(y, Math.hypot(px, z)) / RAD);
      const o = (j * width + i) * 4;
      data.set([r * gain, g * gain, 90 * gain, 255], o);
    }
  }
  return { pixels: { data, width, height }, centre, fov, pitch, roll };
}

const all = (photos: PlacedPhoto[]) =>
  joinPhotos(photos, { width: 360, height: 40, left: 0, right: 360, top: 20, bottom: -20 });
const at = ({ data, width }: Pixels, i: number, j: number) => Array.from(data.subarray((j * width + i) * 4, (j * width + i) * 4 + 4));

describe('joining photographs', () => {
  it('puts every direction where it belongs, across the joins as well', () => {
    const joined = all([photograph(0), photograph(98, { pitch: 5 }), photograph(180, { roll: -4 }), photograph(265)]);
    for (let i = 0; i < 360; i += 7) {
      for (let j = 2; j < 40; j += 9) {
        const [r, g] = colourAt(i + 0.5, 20 - (j + 0.5));
        const got = at(joined, i, j);
        expect(Math.abs(got[0] - r)).toBeLessThan(4);
        expect(Math.abs(got[1] - g)).toBeLessThan(4);
        expect(got[3]).toBe(255);
      }
    }
  });

  it('leaves a side with no photograph empty', () => {
    const joined = all([photograph(0)]);
    expect(at(joined, 5, 20)[3]).toBe(255);
    expect(at(joined, 180, 20)[3]).toBe(0);
  });

  it('puts what is behind the camera nowhere', () => {
    expect(land(photograph(0), 180, 0)).toBeNull();
    expect(land(photograph(0), 0, 0)).toMatchObject({ u: 0.5, v: 0.5 });
  });

  it('brightens a photograph the phone made dark', () => {
    const gains = evenOut([photograph(0), photograph(90), photograph(180, { gain: 0.7 }), photograph(270)]);
    expect(gains[2] / gains[0]).toBeGreaterThan(1.25);
    expect(gains[1] / gains[3]).toBeCloseTo(1, 1);
  });

  it('knows whether there is a gap left to fill', () => {
    const round = (fov: number) => [0, 90, 180, 270].map((c) => photograph(c, { fov }));
    expect(goesAllRound(round(106))).toBe(true);
    expect(goesAllRound(round(67))).toBe(false);
    expect(goesAllRound([])).toBe(false);
  });
});

describe('the sky above the photographs', () => {
  const frame = { width: 360, height: 100, left: 0, right: 360, top: 60, bottom: -40 };

  it('is the photographs’ own when they go all the way round', () => {
    const joined = joinPhotos([0, 90, 180, 270].map((c) => photograph(c)), frame);
    expect(at(joined, 45, 1)[3]).toBe(0);
    carrySkyUp(joined, frame.top, frame.bottom);
    for (let i = 0; i < 360; i += 15) expect(at(joined, i, 1)[3]).toBeGreaterThan(250);
  });

  it('gives way gradually to the drawn sky beside a missing one', () => {
    const joined = joinPhotos([photograph(180)], frame);
    carrySkyUp(joined, frame.top, frame.bottom);
    const opacity = (i: number) => at(joined, i, 1)[3];
    expect(opacity(180)).toBeGreaterThan(200);
    expect(opacity(0)).toBe(0);
    for (let i = 125; i < 180; i += 1) expect(Math.abs(opacity(i + 1) - opacity(i))).toBeLessThan(30);
  });
});
