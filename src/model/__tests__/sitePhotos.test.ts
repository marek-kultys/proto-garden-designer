import { describe, expect, it } from 'vitest';
import { focalLength35 } from '../exif';
import { rectanglePlot } from '../geometry';
import {
  MAIN_LENS,
  WIDE_LENS,
  compassSide,
  distanceToEdge,
  fieldOfView,
  photoEdge,
  standpoint,
} from '../sitePhotos';

describe('which side is which', () => {
  it('names the sides of the plan by the compass', () => {
    expect(compassSide('top', 0)).toBe('North');
    expect(compassSide('right', 0)).toBe('East');
    // North pointing right on the drawing puts west at the top of it.
    expect(compassSide('top', 90)).toBe('West');
    expect(compassSide('right', 90)).toBe('North');
  });
});

describe('what a lens takes in', () => {
  // The 13 mm ultra-wide lens on a phone is sold as 120°, corner to corner, and
  // a full-frame 50 mm lens is 47° corner to corner and 40° across a 3:2 frame.
  it('agrees with the angles lenses are sold by', () => {
    expect(Math.abs(fieldOfView(WIDE_LENS, 1, 0) - 120)).toBeLessThan(3);
    expect(fieldOfView(50, 1, 0)).toBeCloseTo(47, 0);
    expect(fieldOfView(50, 3, 2)).toBeCloseTo(40, 0);
  });

  it('lets four wide photographs overlap and four ordinary ones not', () => {
    expect(fieldOfView(WIDE_LENS, 4, 3)).toBeGreaterThan(100);
    expect(fieldOfView(MAIN_LENS, 4, 3)).toBeLessThan(90);
  });
});

describe('where the photographs stand', () => {
  const plot = rectanglePlot(14, 10);

  it('measures to the edge of the plot', () => {
    const from = { x: 7, y: 5 };
    expect(distanceToEdge(plot, from, 0)).toBeCloseTo(5, 6);
    expect(distanceToEdge(plot, from, 90)).toBeCloseTo(7, 6);
    expect(distanceToEdge(plot, from, 45)).toBeCloseTo(5 * Math.SQRT2, 6);
  });

  it('keeps the viewer inside, even one standing off the plot', () => {
    const eye = { x: 7, y: 13 };
    for (let a = 0; a < 360; a += 15) {
      expect(distanceToEdge(photoEdge(plot, eye), eye, a)).toBeGreaterThan(0.4);
    }
  });

  it('takes the photographs from inside a plot of any shape', () => {
    const spot = standpoint([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }]);
    expect(spot.x + spot.y).toBeLessThan(9.9);
    expect(standpoint(plot)).toEqual({ x: 7, y: 5 });
  });
});

describe('the lens written in a photograph', () => {
  /** The smallest JPEG header that says how long the lens was. */
  const jpeg = (focal: number, little: boolean) => {
    const bytes = new Uint8Array(66);
    const v = new DataView(bytes.buffer);
    v.setUint16(0, 0xffd8);
    v.setUint16(2, 0xffe1);
    v.setUint16(4, 60);
    v.setUint32(6, 0x45786966);
    const t = 12;
    v.setUint16(t, little ? 0x4949 : 0x4d4d);
    v.setUint16(t + 2, 42, little);
    v.setUint32(t + 4, 8, little);
    v.setUint16(t + 8, 1, little);
    v.setUint16(t + 10, 0x8769, little);
    v.setUint16(t + 12, 4, little);
    v.setUint32(t + 14, 1, little);
    v.setUint32(t + 18, 26, little);
    v.setUint16(t + 26, 1, little);
    v.setUint16(t + 28, 0xa405, little);
    v.setUint16(t + 30, 3, little);
    v.setUint32(t + 32, 1, little);
    v.setUint16(t + 36, focal, little);
    return bytes.buffer;
  };

  it('is read whichever way round the phone wrote it', () => {
    expect(focalLength35(jpeg(13, false))).toBe(13);
    expect(focalLength35(jpeg(26, true))).toBe(26);
  });

  it('is null for a file that does not say, is cut short, or is not a photograph', () => {
    expect(focalLength35(jpeg(0, true))).toBeNull();
    expect(focalLength35(jpeg(13, true).slice(0, 40))).toBeNull();
    expect(focalLength35(new ArrayBuffer(0))).toBeNull();
    expect(focalLength35(new TextEncoder().encode('{"not":"a photo"}').buffer)).toBeNull();
  });
});
