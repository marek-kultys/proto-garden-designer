import { useEffect, useState } from 'react';
import type { SitePhoto } from '../model/sitePhotos';
import type { Pixels } from '../render/joinPhotos';
import { photoPixels } from '../render/photoPixels';
import { isKept, readPhoto } from '../state/photoStore';

export interface LoadedPhoto {
  /** Null when the design names a photograph this browser does not have. */
  pixels: Pixels | null;
  /** False when it will be gone once the tab is closed. */
  kept: boolean;
}

/** The design's photographs, small, for the panel. Absent while still loading. */
export function usePhotoPixels(photos: SitePhoto[], longest: number): ReadonlyMap<string, LoadedPhoto> {
  const [loaded, setLoaded] = useState<ReadonlyMap<string, LoadedPhoto>>(new Map());
  // Moving a slider makes a new list of the same photographs, which is no
  // reason to open them all again.
  const ids = photos.map((p) => p.id).join(' ');

  useEffect(() => {
    let current = true;
    void (async () => {
      const next = new Map<string, LoadedPhoto>();
      for (const id of ids.split(' ').filter(Boolean)) {
        const image = await readPhoto(id);
        const pixels = image === null ? null : await photoPixels(image, longest);
        next.set(id, { pixels, kept: await isKept(id) });
      }
      if (current) setLoaded(next);
    })();
    return () => {
      current = false;
    };
  }, [ids, longest]);

  return loaded;
}
