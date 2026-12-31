/**
 * Captures the handful of images the README shows. Separate from
 * `screenshots.mjs`, which sweeps the whole slider matrix into a gitignored
 * folder for looking at: these few are committed, so they are pinned to a fixed
 * design and captured at 1× to keep the files small enough to live in the repo.
 *
 *   npx vite preview --port 4173
 *   node scripts/readme-images.mjs [baseUrl] [outDir]
 */
import { GARDEN, finishPictures, openApp, plantOnly, served } from './lib/harness.mjs';

const { url, outDir } = await served('docs/img');

const SHOTS = [
  { name: 'plan-june-year0', doy: 155, hour: 13, year: 0 },
  { name: 'plan-june-year20', doy: 155, hour: 13, year: 20 },
  { name: 'plan-october-year20', doy: 288, hour: 16, year: 20 },
  { name: 'shade-map-june-year20', doy: 155, hour: 13, year: 20, overlay: true },
  // Stand in the far corner looking back across the garden. Anywhere near the
  // middle at twenty years puts the eye inside the maple's canopy.
  { name: 'panorama-june-year20', doy: 155, hour: 17.5, year: 20, panorama: true, eye: { x: 12.6, y: 9.4 }, heading: 310 },
];

const { browser, page, errors } = await openApp(url, { viewport: { width: 1440, height: 960 } });

await plantOnly(page, GARDEN);

for (const shot of SHOTS) {
  await page.evaluate((s) => {
    const st = window.gardenStore.getState();
    st.setTime({ doy: s.doy, hour: s.hour, year: s.year });
    st.setStageView(s.panorama ? 'panorama' : 'elevation');
    if (s.panorama) {
      st.moveObserver(s.eye);
      st.setHeading(s.heading);
    }
    if (window.gardenStore.getState().showOverlay !== Boolean(s.overlay)) {
      st.toggle('showOverlay');
    }
  }, shot);
  // The shade grid is debounced; give it time to land before capturing.
  await page.waitForTimeout(shot.overlay ? 1200 : 400);
  await page.screenshot({ path: `${outDir}/${shot.name}.png` });
  process.stdout.write(`captured ${shot.name}\n`);
}

await browser.close();

finishPictures(errors);
