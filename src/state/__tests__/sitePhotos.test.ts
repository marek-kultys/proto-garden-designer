import { beforeEach, describe, expect, it } from 'vitest';
import type { SitePhoto } from '../../model/sitePhotos';
import { rectanglePlot } from '../../model/geometry';
import { makeProjectFile, parseProjectFile, type Design } from '../projectFile';
import { keepPhoto, photoFromText, photoToText, readPhoto } from '../photoStore';
import { readProjectFromFile, serialiseProject } from '../projectTransfer';
import { DEFAULT_SITE } from '../slices/site';
import { currentDesign, isDirty, useStore } from '../store';

const PHOTO: SitePhoto = { side: 'right', id: 'abc', fov: 106, turn: 4, pitch: -2, roll: 0.5 };
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 250]);
const design = (over: Partial<Design> = {}): Design => ({
  plot: rectanglePlot(14, 10), plants: [], structures: [], site: DEFAULT_SITE, ...over,
});
const read = (d: unknown) => parseProjectFile({ ...makeProjectFile('x', design(), new Date()), design: d });
const state = () => useStore.getState();

beforeEach(() => state().newProject());

describe('a design with site photographs', () => {
  it('comes back as it was saved', () => {
    const result = read(JSON.parse(JSON.stringify(design({ photos: [PHOTO] }))));
    expect(result.ok && result.design.photos).toEqual([PHOTO]);
  });

  it('is written exactly as before when there are none', () => {
    expect(Object.keys(currentDesign(state()))).toEqual(['plot', 'plants', 'site', 'structures']);
    // And a file from before there were any opens without complaint.
    const result = read(design());
    expect(result).toMatchObject({ ok: true, droppedPhotos: 0 });
    expect(result.ok && 'photos' in result.design).toBe(false);
  });

  it('loses a damaged photograph and not the garden', () => {
    const result = read(design({
      photos: [PHOTO, { ...PHOTO, side: 'up' }, { ...PHOTO, side: 'top', fov: null }, 7, PHOTO] as never,
    }));
    expect(result.ok && result.design.photos).toEqual([PHOTO]);
    expect(result.ok && result.droppedPhotos).toBe(4);
  });

  it('brings a setting that is out of range back into it', () => {
    const result = read(design({ photos: [{ ...PHOTO, turn: 900, fov: 1 }] }));
    expect(result.ok && result.design.photos?.[0]).toMatchObject({ turn: 60, fov: 20 });
  });
});

describe('the photographs themselves', () => {
  it('survive being turned into text and back', async () => {
    const back = photoFromText(await photoToText(new Blob([JPEG])));
    expect(back && new Uint8Array(await back.arrayBuffer())).toEqual(JPEG);
  });

  it('are refused when the text is anything else', () => {
    for (const text of ['', 'https://example.com/a.jpg', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,%%%', 'data:image/jpeg;base64,AAAAAAAA']) {
      expect(photoFromText(text)).toBeNull();
    }
  });

  it('say so when the browser will not keep them, and work until the tab closes', async () => {
    // Node has no such store, which is what a browser that forbids it looks like.
    const { id, kept } = await keepPhoto(new Blob([JPEG]));
    expect(kept).toBe(false);
    expect((await readPhoto(id))?.size).toBe(JPEG.length);
    expect(await readPhoto('never-added')).toBeNull();
  });

  it('arrive inside an imported file under a new name', async () => {
    const image = await photoToText(new Blob([JPEG]));
    const text = serialiseProject('Back garden', design({ photos: [{ ...PHOTO, image }] }), new Date());
    const result = await readProjectFromFile(new File([text], 'garden.json'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [photo] = result.design.photos ?? [];
    expect(photo.id).not.toBe(PHOTO.id);
    expect(photo).toEqual({ ...PHOTO, id: photo.id });
    expect((await readPhoto(photo.id))?.size).toBe(JPEG.length);
  });

  it('are counted as lost when a file only names them', async () => {
    const text = serialiseProject('x', design({ photos: [PHOTO] }), new Date());
    expect(await readProjectFromFile(new File([text], 'x.json'))).toMatchObject({ ok: true, droppedPhotos: 1 });
  });
});

describe('adding and adjusting', () => {
  it('holds one for each side, in order, and counts as a change', () => {
    expect(isDirty(state())).toBe(false);
    state().setPhoto(PHOTO);
    state().setPhoto({ ...PHOTO, side: 'top', id: 'n' });
    state().setPhoto({ ...PHOTO, id: 'second' });
    expect(state().photos.map((p) => [p.side, p.id])).toEqual([['top', 'n'], ['right', 'second']]);
    expect(isDirty(state())).toBe(true);
  });

  it('undoes a whole drag of a slider at once, and a removal', () => {
    state().setPhoto({ ...PHOTO, turn: 0 });
    for (const turn of [1, 2, 3, 4]) state().adjustPhoto('right', 'turn', turn);
    expect(state().photos[0].turn).toBe(4);
    state().undo();
    expect(state().photos[0].turn).toBe(0);
    state().removePhoto('right');
    expect(state().photos).toEqual([]);
    state().undo();
    expect(state().photos).toHaveLength(1);
  });

  it('does not carry them into a new project', () => {
    state().setPhoto(PHOTO);
    state().newProject();
    expect(state().photos).toEqual([]);
  });
});
