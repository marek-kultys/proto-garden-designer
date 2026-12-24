import { clampSetting, SIDES, type PhotoSetting, type Side, type SitePhoto } from '../../model/sitePhotos';
import type { SliceOf } from '../slice';
import { pushHistory } from './history';

const LABEL: Record<PhotoSetting, string> = {
  fov: 'Change photo lens',
  turn: 'Turn photo',
  pitch: 'Move photo horizon',
  roll: 'Straighten photo',
};

export interface PhotosSlice {
  /** What is really round the garden: at most one for each side, in side order. */
  photos: SitePhoto[];
  /** Add a photograph, replacing the one that side had. */
  setPhoto: (photo: SitePhoto) => void;
  adjustPhoto: (side: Side, setting: PhotoSetting, value: number) => void;
  removePhoto: (side: Side) => void;
}

const inOrder = (photos: SitePhoto[]) =>
  [...photos].sort((a, b) => SIDES.indexOf(a.side) - SIDES.indexOf(b.side));

export const photosSlice: SliceOf<PhotosSlice> = (set) => ({
  photos: [],

  setPhoto: (photo) =>
    set((s) => ({
      ...pushHistory(s, 'Add site photo'),
      photos: inOrder([...s.photos.filter((p) => p.side !== photo.side), photo]),
    })),

  adjustPhoto: (side, setting, value) =>
    set((s) => {
      const photo = s.photos.find((p) => p.side === side);
      if (photo === undefined || !Number.isFinite(value)) return {};
      const next = clampSetting(setting, value);
      if (photo[setting] === next) return {};
      return {
        // A slider fires on every movement; one drag is one step back.
        ...pushHistory(s, LABEL[setting], `photo:${side}:${setting}`),
        photos: s.photos.map((p) => (p.side === side ? { ...p, [setting]: next } : p)),
      };
    }),

  removePhoto: (side) =>
    set((s) => {
      if (!s.photos.some((p) => p.side === side)) return {};
      return { ...pushHistory(s, 'Remove site photo'), photos: s.photos.filter((p) => p.side !== side) };
    }),
});
