import { useEffect, useRef, useState } from 'react';
import { saveFile, suggestFilename } from '../state/projectTransfer';
import { useStore } from '../state/store';
import { placePhoto, type PlacedPhoto } from '../render/joinPhotos';
import { photoPixels } from '../render/photoPixels';
import type { SitePhoto } from '../model/sitePhotos';
import { readPhoto } from '../state/photoStore';
import { generatePicture } from '../render3d/generate';
import { WIDEST_LENS } from '../render3d/space';
import { useSun } from './useSun';

type Stage =
  | { at: 'idle' }
  | { at: 'working'; share: number }
  | { at: 'done'; image: Blob; url: string }
  | { at: 'failed'; message: string };

/** The design's photographs, at full size. One that cannot be found is left out. */
async function openPhotos(photos: SitePhoto[]): Promise<PlacedPhoto[]> {
  const opened: PlacedPhoto[] = [];
  for (const photo of photos) {
    const image = await readPhoto(photo.id);
    const pixels = image === null ? null : await photoPixels(image, 2048);
    if (pixels !== null) opened.push(placePhoto(photo, pixels));
  }
  return opened;
}

/**
 * The Generate button on the 360° view, and the picture it makes.
 *
 * The sketch is what a design is worked on in; this is what it is shown in. It
 * takes the view exactly as it stands — where the eye is, which way it faces,
 * the hour, the week and the year — and makes one picture of it in 3D. Nothing
 * about the design changes, and the sketch is untouched underneath.
 */
export function RealisticView() {
  const [stage, setStage] = useState<Stage>({ at: 'idle' });
  /** What came of the last save, when it is something worth saying. */
  const [saved, setSaved] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const plot = useStore((s) => s.plot);
  const plants = useStore((s) => s.plants);
  const structures = useStore((s) => s.structures);
  const site = useStore((s) => s.site);
  const photos = useStore((s) => s.photos);
  const time = useStore((s) => s.time);
  const observer = useStore((s) => s.observer);
  const projectName = useStore((s) => s.projectName);
  const { light } = useSun();

  const close = () => {
    running.current?.abort();
    running.current = null;
    setStage({ at: 'idle' });
  };

  const generate = async () => {
    const run = new AbortController();
    running.current = run;
    setSaved(null);
    setStage({ at: 'working', share: 0 });
    const result = await generatePicture({ plot, plants, structures, site, time, observer }, light, {
      photos: await openPhotos(photos),
      signal: run.signal,
      onProgress: (share) => {
        if (running.current === run) setStage({ at: 'working', share });
      },
    });
    // Closed, or started again, while this one was still being made.
    if (running.current !== run) return;
    if (result.ok) setStage({ at: 'done', image: result.image, url: URL.createObjectURL(result.image) });
    else if (result.reason === 'unsupported')
      setStage({ at: 'failed', message: 'This browser cannot draw in 3D, so there is no picture to show. The design is unaffected.' });
    else setStage({ at: 'failed', message: `The picture could not be finished (${result.detail}). The design is unaffected.` });
  };

  // Through the same door as exporting a design: a plain download link does
  // nothing at all inside a published artifact, and says nothing about it.
  const save = async (image: Blob) => {
    const result = await saveFile(suggestFilename(projectName, '.png'), image);
    setSaved(result.ok || result.reason === 'cancelled' ? null : result.detail);
  };

  useEffect(() => () => running.current?.abort(), []);

  const url = stage.at === 'done' ? stage.url : null;
  useEffect(() => {
    if (url === null) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  const open = stage.at !== 'idle';
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    // Ahead of the plan's own Escape, which would drop the selection as well.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  return (
    <>
      <button
        className="generate-3d"
        onClick={() => void generate()}
        disabled={stage.at === 'working'}
        title="Make a realistic 3D picture of this view, to show a customer"
      >
        Generate picture
      </button>

      {open && (
        <div className="picture" role="dialog" aria-modal="true" aria-label="Realistic picture of this view">
          <div className="picture-frame">
            {stage.at === 'working' && (
              <p role="status">Making the picture… {Math.round(stage.share * 100)}%</p>
            )}
            {stage.at === 'failed' && <p role="alert">{stage.message}</p>}
            {stage.at === 'done' && <img src={stage.url} alt="The garden from this viewpoint, in 3D" />}
          </div>
          <div className="picture-bar">
            <span>
              {saved ?? 'An impression, not a photograph.'}
              {saved === null &&
                observer.fov > WIDEST_LENS &&
                ` Shows ${WIDEST_LENS}° of your ${Math.round(observer.fov)}° view, the widest a flat picture can be without stretching.`}
            </span>
            {stage.at === 'done' && (
              <button className="picture-save" onClick={() => void save(stage.image)}>
                Save image
              </button>
            )}
            <button ref={closeButton} onClick={close}>
              {stage.at === 'working' ? 'Cancel' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
