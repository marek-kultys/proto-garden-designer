import { useEffect, useMemo, useRef } from 'react';
import { polygonBounds } from '../model/geometry';
import {
  MAIN_LENS,
  PHOTO_RANGE,
  SIDE_ANGLE,
  WIDE_LENS,
  cornerAngles,
  fieldOfView,
  standpoint,
  type SitePhoto,
} from '../model/sitePhotos';
import { angleDelta } from '../model/panorama';
import { joinPhotos, placePhoto } from '../render/joinPhotos';
import { CHROME } from '../render/chrome';
import { useStore } from '../state/store';
import type { LoadedPhoto } from './usePhotoPixels';

const WIDTH = 384;
const HEIGHT = 236;
/** Degrees shown either side of the middle, above eye level and below it. */
const ACROSS = 60;
const ABOVE = 42;
const BELOW = (2 * ACROSS * HEIGHT) / WIDTH - ABOVE;

const SLIDERS = [
  { setting: 'turn', label: 'Turn', hint: 'Bring the corners of the plot under the marks' },
  { setting: 'pitch', label: 'Horizon', hint: 'Put what was level with your eyes on the line' },
  { setting: 'roll', label: 'Straighten', hint: 'For a phone that was held at a slant' },
] as const;

/**
 * One side of the site as the finished picture will use it, joined to its
 * neighbours, with sliders to move the photograph until it sits right.
 */
export function PhotoAligner({
  photo,
  loaded,
}: {
  photo: SitePhoto;
  loaded: ReadonlyMap<string, LoadedPhoto>;
}) {
  const photos = useStore((s) => s.photos);
  const plot = useStore((s) => s.plot);
  const adjustPhoto = useStore((s) => s.adjustPhoto);
  const canvas = useRef<HTMLCanvasElement>(null);
  const middle = SIDE_ANGLE[photo.side];

  const placed = useMemo(
    () =>
      photos.flatMap((p) => {
        const pixels = loaded.get(p.id)?.pixels;
        return pixels ? [placePhoto(p, pixels)] : [];
      }),
    [photos, loaded],
  );

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const joined = joinPhotos(placed, {
      width: WIDTH,
      height: HEIGHT,
      left: middle - ACROSS,
      right: middle + ACROSS,
      top: ABOVE,
      bottom: -BELOW,
    });
    const image = ctx.createImageData(WIDTH, HEIGHT);
    image.data.set(joined.data);
    ctx.putImageData(image, 0, 0);

    const level = (ABOVE / (ABOVE + BELOW)) * HEIGHT;
    ctx.strokeStyle = CHROME.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, level);
    ctx.lineTo(WIDTH, level);
    for (const corner of cornerAngles(polygonBounds(plot), standpoint(plot))) {
      const off = angleDelta(middle, corner);
      if (Math.abs(off) > ACROSS) continue;
      const x = ((off + ACROSS) / (2 * ACROSS)) * WIDTH;
      ctx.moveTo(x, level - 26);
      ctx.lineTo(x, level + 26);
    }
    ctx.stroke();
  }, [placed, middle, plot]);

  // Which of its two lenses a phone used, by how much each would have taken in.
  const pixels = loaded.get(photo.id)?.pixels;
  const lenses = pixels
    ? [
        { label: '0.5× wide', fov: Math.round(fieldOfView(WIDE_LENS, pixels.width, pixels.height)) },
        { label: '1× normal', fov: Math.round(fieldOfView(MAIN_LENS, pixels.width, pixels.height)) },
      ]
    : [];
  const known = lenses.some((l) => l.fov === photo.fov);

  return (
    <div className="photo-aligner">
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} role="img" aria-label="This side as the picture will show it" />
      <p className="hint">The line is your eye level. The short marks are the corners of the plot.</p>
      {SLIDERS.map(({ setting, label, hint }) => (
        <label key={setting} className="photo-slider" title={hint}>
          <span>{label}</span>
          <input
            type="range"
            {...PHOTO_RANGE[setting]}
            value={photo[setting]}
            onChange={(e) => adjustPhoto(photo.side, setting, Number(e.target.value))}
          />
          <output>{photo[setting].toFixed(1)}°</output>
        </label>
      ))}
      <label className="photo-slider">
        <span>Lens</span>
        <select value={photo.fov} onChange={(e) => adjustPhoto(photo.side, 'fov', Number(e.target.value))}>
          {lenses.map((l) => (
            <option key={l.label} value={l.fov}>
              {l.label}
            </option>
          ))}
          {!known && <option value={photo.fov}>As taken, {photo.fov}° across</option>}
        </select>
      </label>
    </div>
  );
}
