import { useEffect, useRef, useState } from 'react';
import { SIDES, compassSide, type Side } from '../model/sitePhotos';
import type { Pixels } from '../render/joinPhotos';
import { preparePhoto } from '../render/photoPixels';
import { keepPhoto } from '../state/photoStore';
import { useStore } from '../state/store';
import { PhotoAligner } from './PhotoAligner';
import { usePhotoPixels } from './usePhotoPixels';

const SMALL = 640;
const PLACE: Record<Side, string> = {
  top: 'top of plan',
  right: 'right of plan',
  bottom: 'bottom of plan',
  left: 'left of plan',
};

function Thumbnail({ pixels }: { pixels: Pixels }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(pixels.width, pixels.height);
    image.data.set(pixels.data);
    ctx.putImageData(image, 0, 0);
  }, [pixels]);
  return <canvas ref={ref} width={pixels.width} height={pixels.height} />;
}

/**
 * Photographs of what is really round the garden, for the realistic picture.
 *
 * One for each side of the plan. They are pictures of somebody's home and
 * neighbours, so the panel says where they go: nowhere, except inside a file
 * the designer exports.
 */
export function SitePhotosSection() {
  const photos = useStore((s) => s.photos);
  const northAngle = useStore((s) => s.site.northAngle);
  const setPhoto = useStore((s) => s.setPhoto);
  const removePhoto = useStore((s) => s.removePhoto);
  const loaded = usePhotoPixels(photos, SMALL);
  const [chosen, setChosen] = useState<Side | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<Side | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  /** Which side the file being picked is for. */
  const wanted = useRef<Side>('top');

  const selected = photos.find((p) => p.side === chosen);
  const pick = (side: Side) => {
    wanted.current = side;
    picker.current?.click();
  };

  const add = async (file: File) => {
    const side = wanted.current;
    setBusy(side);
    setMessage(null);
    const prepared = await preparePhoto(file);
    if (prepared.ok) {
      const { id } = await keepPhoto(prepared.image);
      setPhoto({ side, id, fov: prepared.fov, turn: 0, pitch: 0, roll: 0 });
      setChosen(side);
    } else {
      setMessage(prepared.detail);
    }
    setBusy(null);
  };

  const states = photos.flatMap((p) => loaded.get(p.id) ?? []);
  const missing = states.some((s) => s.pixels === null);
  const passing = states.some((s) => s.pixels !== null && !s.kept);

  return (
    <section className="site-photos">
      <h3>Site photos</h3>
      <p className="hint">
        For the background of <b>Generate picture</b>. Stand in the middle of the plot and photograph each side, facing
        outwards, phone sideways and level, on the 0.5× lens.
      </p>

      <div className="photo-slots">
        {SIDES.map((side) => {
          const photo = photos.find((p) => p.side === side);
          const pixels = photo && loaded.get(photo.id)?.pixels;
          const name = compassSide(side, northAngle);
          return (
            <button
              key={side}
              className={`photo-slot ${photo && chosen === side ? 'on' : ''}`}
              aria-label={photo ? `${name} photo, ${PLACE[side]}: adjust` : `Add ${name} photo, ${PLACE[side]}`}
              aria-pressed={photo ? chosen === side : undefined}
              disabled={busy !== null}
              onClick={() => (photo ? setChosen(chosen === side ? null : side) : pick(side))}
            >
              <span className="photo-thumb">
                {pixels ? (
                  <Thumbnail pixels={pixels} />
                ) : busy === side ? (
                  'Adding…'
                ) : photo ? (
                  loaded.has(photo.id) ? 'Missing' : 'Opening…'
                ) : (
                  '+ Add photo'
                )}
              </span>
              <b>{name}</b>
              <small>{PLACE[side]}</small>
            </button>
          );
        })}
      </div>

      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        aria-label="Choose a site photo"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared, or choosing the same file twice running does nothing.
          e.target.value = '';
          if (file) void add(file);
        }}
      />

      {message !== null && (
        <p className="photo-note" role="alert">
          {message}
        </p>
      )}

      {selected && (
        <>
          <PhotoAligner photo={selected} loaded={loaded} />
          <div className="photo-actions">
            <button onClick={() => pick(selected.side)}>Replace</button>
            <button onClick={() => removePhoto(selected.side)}>Remove</button>
          </div>
        </>
      )}

      {missing && (
        <p className="photo-note" role="status">
          A photo is no longer in this browser. Add it again, or import the project from an exported file.
        </p>
      )}
      {passing && (
        <p className="photo-note" role="status">
          This browser will not keep photos after you close the page. Export the project to keep them.
        </p>
      )}
      {photos.length > 0 && (
        <p className="hint">
          Photos stay on this device. An exported project file contains them, so whoever you send it to can see them.
        </p>
      )}
    </section>
  );
}
