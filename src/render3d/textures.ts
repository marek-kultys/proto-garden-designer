import { CanvasTexture, LinearFilter, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { mulberry32 } from '../render/sketch';
import type { BloomKind, LeafKind } from './foliage';

/**
 * The pictures on the cards, painted here rather than shipped as photographs.
 *
 * Two reasons. The app has to work with no network and arrive as one file, and
 * a library of leaf photographs is large. And a photograph belongs to whoever
 * took it, which matters for a picture that ends up in front of a customer.
 *
 * All of them are pale: the plant's own colour is multiplied in afterwards, so
 * one oval leaf serves every tree that has one, in every week of the year.
 */
const SIZE = 256;

function paint(size: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('this browser would not give a canvas to paint leaves on');
  draw(ctx);
  return canvas;
}

function cutout(size: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture {
  const texture = new CanvasTexture(paint(size, draw));
  texture.colorSpace = SRGBColorSpace;
  // No smaller copies for the distance: they blur thin leaves away to nothing,
  // so far trees go bald. The many exposures in `generate.ts` do that smoothing.
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

const grey = (v: number, a = 1) => {
  const c = Math.round(Math.max(0, Math.min(255, v)));
  return `rgba(${c}, ${c}, ${c}, ${a})`;
};

type Outline = (ctx: CanvasRenderingContext2D, long: number, wide: number) => void;

const oval: Outline = (ctx, long, wide) => {
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(wide * 0.75, -long * 0.18, wide * 0.6, -long * 0.72, 0, -long);
  ctx.bezierCurveTo(-wide * 0.6, -long * 0.72, -wide * 0.75, -long * 0.18, 0, 0);
};

const hand: Outline = (ctx, long, wide) => {
  // Five fingers from one palm, drawn tip to notch and round again.
  const tips = [-1.9, -1, 0, 1, 1.9];
  ctx.moveTo(0, 0);
  tips.forEach((a, i) => {
    const reach = i === 2 ? long : i === 1 || i === 3 ? long * 0.86 : long * 0.55;
    const x = Math.sin(a * 0.72) * reach * (wide / long) * 1.25;
    const y = -Math.cos(a * 0.72) * reach;
    const notch = a - 0.5;
    ctx.lineTo(Math.sin(notch * 0.72) * long * 0.36, -Math.cos(notch * 0.72) * long * 0.4);
    ctx.lineTo(x, y);
  });
  ctx.lineTo(Math.sin(1.7) * long * 0.32, -Math.cos(1.7) * long * 0.3);
  ctx.lineTo(0, 0);
};

function leaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  turn: number,
  long: number,
  wide: number,
  tone: number,
  outline: Outline,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.beginPath();
  outline(ctx, long, wide);
  const fold = ctx.createLinearGradient(-wide / 2, 0, wide / 2, 0);
  fold.addColorStop(0, grey(tone * 0.82));
  fold.addColorStop(0.49, grey(tone * 0.98));
  fold.addColorStop(0.51, grey(tone * 1.1));
  fold.addColorStop(1, grey(tone));
  ctx.fillStyle = fold;
  ctx.fill();
  ctx.strokeStyle = grey(tone * 1.18, 0.75);
  ctx.lineWidth = Math.max(0.6, long * 0.022);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -long * 0.92);
  ctx.stroke();
  ctx.restore();
}

/** A twig with leaves up both sides of it. */
function sprig(pairs: number, long: number, wide: number, outline: Outline, seed: number): Texture {
  return cutout(SIZE, (ctx) => {
    const rng = mulberry32(seed);
    ctx.strokeStyle = grey(105);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(SIZE / 2, SIZE);
    ctx.quadraticCurveTo(SIZE * 0.54, SIZE * 0.5, SIZE / 2, SIZE * 0.2);
    ctx.stroke();
    for (let i = 0; i < pairs; i += 1) {
      const t = i / Math.max(1, pairs - 1);
      const y = SIZE * (0.92 - t * 0.66);
      const s = 1 - t * 0.28;
      for (const side of [-1, 1]) {
        const turn = side * (1.05 - t * 0.45) + (rng() - 0.5) * 0.45;
        leaf(ctx, SIZE / 2, y, turn, long * s, wide * s, 190 + rng() * 45, outline);
      }
    }
    leaf(ctx, SIZE / 2, SIZE * 0.3, (rng() - 0.5) * 0.3, long * 0.8, wide * 0.8, 225, outline);
  });
}

export function leafTextures(): Record<LeafKind, Texture | null> {
  return {
    ovate: sprig(5, 78, 40, oval, 11),
    palmate: sprig(3, 100, 86, hand, 12),
    small: sprig(8, 52, 28, oval, 13),
    needle: sprig(17, 74, 9, oval, 14),
    broad: cutout(SIZE, (ctx) => {
      ctx.beginPath();
      ctx.translate(SIZE / 2, SIZE);
      leaf(ctx, 0, 0, 0, SIZE * 0.99, SIZE * 1.18, 205, oval);
      // Side veins, which are what makes a hosta a hosta at arm's length.
      ctx.strokeStyle = grey(165, 0.55);
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        for (let i = 1; i < 6; i += 1) {
          ctx.beginPath();
          ctx.moveTo(0, -SIZE * 0.13 * i);
          ctx.quadraticCurveTo(side * SIZE * 0.2, -SIZE * (0.13 * i + 0.1), side * SIZE * 0.3, -SIZE * (0.13 * i + 0.24));
          ctx.stroke();
        }
      }
    }),
    // A blade is its own shape already, with no picture on it.
    blade: null,
    frond: cutout(SIZE, (ctx) => {
      ctx.strokeStyle = grey(140);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(SIZE / 2, SIZE);
      ctx.lineTo(SIZE / 2, 0);
      ctx.stroke();
      for (let i = 0; i < 30; i += 1) {
        const t = i / 30;
        const long = SIZE * 0.48 * Math.sin(Math.PI * (0.16 + 0.8 * t)) ** 0.8;
        for (const side of [-1, 1]) {
          leaf(ctx, SIZE / 2, SIZE * (1 - t * 0.98), side * (1.35 - t * 0.3), long, 13, 195 + (i % 3) * 14, oval);
        }
      }
    }),
  };
}

export function bloomTextures(): Record<BloomKind, Texture> {
  const petals = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, wide: number, tone: number) => {
    for (let i = 0; i < n; i += 1) leaf(ctx, x, y, (i / n) * Math.PI * 2, r, wide, tone + (i % 2) * 14, oval);
  };
  return {
    blossom: cutout(SIZE, (ctx) => {
      const rng = mulberry32(21);
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const d = i === 6 ? 0 : SIZE * 0.27;
        const x = SIZE / 2 + Math.cos(a) * d;
        const y = SIZE / 2 + Math.sin(a) * d;
        petals(ctx, x, y, SIZE * 0.2, 5, SIZE * 0.3, 222 + rng() * 22);
        ctx.fillStyle = grey(165);
        ctx.beginPath();
        ctx.arc(x, y, SIZE * 0.025, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    // One open flower with daylight between its petals: a geranium, an anemone.
    single: cutout(128, (ctx) => {
      for (let i = 0; i < 5; i += 1) leaf(ctx, 64, 64, (i / 5) * Math.PI * 2, 60, 47, 205 + (i % 2) * 18, oval);
      const throat = ctx.createRadialGradient(64, 64, 2, 64, 64, 26);
      throat.addColorStop(0, grey(255));
      throat.addColorStop(1, grey(255, 0));
      ctx.fillStyle = throat;
      ctx.fillRect(38, 38, 52, 52);
    }),
    daisy: cutout(SIZE, (ctx) => {
      petals(ctx, SIZE / 2, SIZE / 2, SIZE * 0.48, 15, SIZE * 0.17, 225);
      ctx.fillStyle = grey(70);
      ctx.beginPath();
      ctx.arc(SIZE / 2, SIZE / 2, SIZE * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }),
    floret: cutout(SIZE, (ctx) => {
      const rng = mulberry32(23);
      for (let i = 0; i < 26; i += 1) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * SIZE * 0.36;
        petals(ctx, SIZE / 2 + Math.cos(a) * d, SIZE / 2 + Math.sin(a) * d, SIZE * 0.1, 5, SIZE * 0.1, 195 + rng() * 55);
      }
    }),
    plume: cutout(SIZE, (ctx) => {
      const rng = mulberry32(24);
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 230; i += 1) {
        const t = rng();
        const y = SIZE * (1 - t);
        const wide = SIZE * 0.46 * Math.sin(Math.PI * (0.1 + 0.85 * t));
        ctx.strokeStyle = grey(180 + rng() * 70);
        ctx.beginPath();
        ctx.moveTo(SIZE / 2, y);
        ctx.quadraticCurveTo(SIZE / 2 + (rng() - 0.5) * wide, y - 14, SIZE / 2 + (rng() - 0.5) * 2 * wide, y - 34);
        ctx.stroke();
      }
    }),
    berry: cutout(64, (ctx) => {
      const shine = ctx.createRadialGradient(24, 22, 2, 32, 32, 30);
      shine.addColorStop(0, grey(255));
      shine.addColorStop(0.35, grey(205));
      shine.addColorStop(1, grey(110));
      ctx.fillStyle = shine;
      ctx.beginPath();
      ctx.arc(32, 32, 29, 0, Math.PI * 2);
      ctx.fill();
    }),
  };
}

/** Grain for a solid surface, repeated across it. */
export function grain(kind: 'bark' | 'masonry' | 'boards'): Texture {
  const texture = new CanvasTexture(
    paint(SIZE, (ctx) => {
      const rng = mulberry32(kind === 'bark' ? 31 : kind === 'masonry' ? 32 : 33);
      ctx.fillStyle = grey(222);
      ctx.fillRect(0, 0, SIZE, SIZE);
      if (kind === 'boards') {
        for (let i = 0; i < 4; i += 1) {
          ctx.fillStyle = grey(198 + rng() * 42);
          ctx.fillRect(i * 64, 0, 62, SIZE);
          ctx.fillStyle = grey(60);
          ctx.fillRect(i * 64 + 62, 0, 2, SIZE);
        }
      }
      for (let i = 0; i < 2600; i += 1) {
        ctx.fillStyle = grey(120 + rng() * 135, 0.16);
        const tall = kind === 'masonry' ? 2 + rng() * 4 : 10 + rng() * 40;
        ctx.fillRect(rng() * SIZE, rng() * SIZE, kind === 'masonry' ? 2 + rng() * 4 : 1.4, tall);
      }
    }),
  );
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}
