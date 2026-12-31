/**
 * Drives the built app in Chromium and captures the same planted design at a
 * matrix of slider positions. The point is to confirm with your eyes that the
 * three sliders actually change the drawing — a passing model test says the
 * numbers are right, not that anything reached the canvas.
 *
 *   node scripts/screenshots.mjs [baseUrl] [outDir]
 */
import { GARDEN, finishPictures, openApp, plantOnly, served, setTime } from './lib/harness.mjs';

const { url, outDir } = await served();

/**
 * A second planting, made of the species that exercise behaviours the first ten
 * never did — flowering on bare wood, fruit held after leaf fall, coloured
 * winter stems, a bulb that vanishes in high summer, an annual.
 */
const SHOWCASE = [
  ['magnolia-soulangeana', 3.2, 3.0],
  ['malus-evereste', 10.8, 2.8],
  ['eucalyptus-gunnii', 7.0, 7.8],
  ['cornus-midwinter-fire', 2.4, 6.6],
  ['viburnum-tinus', 12.6, 6.6],
  ['allium-purple-sensation', 5.2, 5.0],
  ['allium-purple-sensation', 5.9, 5.4],
  ['cosmos-bipinnatus', 7.4, 4.8],
  ['stipa-gigantea', 9.2, 5.2],
  ['helleborus-hybridus', 3.8, 5.2],
  ['rudbeckia-goldsturm', 10.6, 5.0],
];

const SHOWCASE_SHOTS = [
  { name: '11-showcase-april-magnolia', doy: 96, hour: 13, year: 8 },
  { name: '12-showcase-may-allium', doy: 143, hour: 13, year: 8 },
  { name: '13-showcase-august', doy: 228, hour: 14, year: 8 },
  { name: '14-showcase-november-fruit', doy: 320, hour: 12, year: 8 },
  { name: '15-showcase-january-stems', doy: 20, hour: 12, year: 8 },
];

const SHOTS = [
  { name: '01-june-midday-now', doy: 155, hour: 13, year: 0 },
  { name: '02-june-midday-20y', doy: 155, hour: 13, year: 20 },
  { name: '03-june-early-morning-20y', doy: 155, hour: 6.5, year: 20 },
  { name: '04-june-evening-20y', doy: 155, hour: 19.5, year: 20 },
  { name: '05-april-midday-10y', doy: 105, hour: 13, year: 10 },
  { name: '06-october-midday-20y', doy: 288, hour: 13, year: 20 },
  { name: '07-january-midday-20y', doy: 15, hour: 12, year: 20 },
  { name: '08-january-dusk-20y', doy: 15, hour: 16.6, year: 20 },
  { name: '09-june-shade-map-20y', doy: 155, hour: 13, year: 20, overlay: true },
  { name: '10-january-shade-map-20y', doy: 15, hour: 12, year: 20, overlay: true },
];

const { browser, page, errors } = await openApp(url, { viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 2 });

await plantOnly(page, GARDEN);

for (const shot of SHOTS) {
  await page.evaluate((s) => {
    const store = window.gardenStore.getState();
    store.setTime({ doy: s.doy, hour: s.hour, year: s.year });
    if (window.gardenStore.getState().showOverlay !== Boolean(s.overlay)) {
      store.toggle('showOverlay');
    }
  }, shot);
  // Let the debounced shade computation land before capturing.
  await page.waitForTimeout(shot.overlay ? 900 : 250);
  await page.screenshot({ path: `${outDir}/${shot.name}.png` });
  process.stdout.write(`captured ${shot.name}\n`);
}

// Second pass: swap the planting and walk the same year.
await plantOnly(page, SHOWCASE);
await page.evaluate(() => {
  const s = window.gardenStore.getState();
  if (s.showOverlay) s.toggle('showOverlay');
});

for (const shot of SHOWCASE_SHOTS) {
  await setTime(page, { doy: shot.doy, hour: shot.hour, year: shot.year });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${outDir}/${shot.name}.png` });
  process.stdout.write(`captured ${shot.name}\n`);
}

await browser.close();

finishPictures(errors);
