import { focalLength35 } from '../model/exif';
import { clampSetting, fieldOfView, WIDE_LENS } from '../model/sitePhotos';
import type { Pixels } from './joinPhotos';

/** Longest side kept. More than the picture it sits behind can show. */
const LONGEST = 2048;
/** Bytes. Four of these, as text, have to fit an export any build can open. */
const HEAVIEST = 680_000;
/** Wider than this for its height is a phone's panorama, not a photograph. */
const PANORAMA_SHAPE = 2.3;

export type Prepared = { ok: true; image: Blob; fov: number } | { ok: false; detail: string };

function draw(source: ImageBitmap, longest: number): HTMLCanvasElement | null {
  const scale = Math.min(1, longest / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx === null) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Make a chosen file into the photograph that is kept.
 *
 * It is redrawn smaller, which also leaves behind everything else a phone puts
 * in the file: a design with photographs gets sent to people, and where the
 * customer lives should not go with it by accident.
 */
export async function preparePhoto(file: File): Promise<Prepared> {
  let source: ImageBitmap;
  let focal: number | null;
  try {
    focal = focalLength35(await file.arrayBuffer());
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const heic = /\.hei[cf]$/i.test(file.name) || /hei[cf]/i.test(file.type);
    return {
      ok: false,
      detail: heic
        ? 'This browser cannot open iPhone HEIC photos. Add it in Safari, or save it as a JPEG first.'
        : 'That file could not be opened as a photo.',
    };
  }
  try {
    const { width, height } = source;
    if (width / height > PANORAMA_SHAPE) {
      return { ok: false, detail: 'That looks like a panorama, which would bend. Use an ordinary photo of each side.' };
    }
    for (let longest = LONGEST; longest > 700; longest *= 0.8) {
      const canvas = draw(source, longest);
      if (canvas === null) break;
      for (const quality of [0.85, 0.75, 0.62]) {
        const image = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
        if (image !== null && image.size <= HEAVIEST) {
          return { ok: true, image, fov: clampSetting('fov', Math.round(fieldOfView(focal ?? WIDE_LENS, width, height))) };
        }
      }
    }
    return { ok: false, detail: 'That photo could not be made small enough to keep.' };
  } finally {
    source.close();
  }
}

/** A kept photograph as pixels, no larger than asked for; null if unreadable. */
export async function photoPixels(image: Blob, longest: number): Promise<Pixels | null> {
  try {
    const source = await createImageBitmap(image);
    const canvas = draw(source, longest);
    source.close();
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (canvas === null || ctx === null || ctx === undefined) return null;
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    return null;
  }
}
