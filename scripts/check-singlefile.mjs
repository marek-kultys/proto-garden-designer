/**
 * The self-contained build, opened as a file, must run and must reach nothing.
 *
 *   node scripts/check-singlefile.mjs [file] [outDir]
 *
 * Paths resolve against this script rather than the working directory, because
 * they used to be one container's absolute paths — which meant the check could
 * not run on the machine the app is actually built on.
 */
import { builtFile, openApp, pictureFolder, scorecard } from './lib/harness.mjs';

const outDir = await pictureFolder();
const { check, finish } = scorecard();
const requests = [];
const { browser, page, errors } = await openApp(builtFile('dist/index.html'), {
  viewport: { width: 1440, height: 940 },
  before: (fresh) =>
    fresh.on('request', (r) => {
      if (!/^(file|data):/.test(r.url())) requests.push(r.url());
    }),
});
await page.evaluate(() => {
  const s = window.gardenStore.getState();
  s.addPlant('betula-jacquemontii', { x: 4, y: 4 });
  s.addPlant('taxus-baccata', { x: 10, y: 6 });
  s.setTime({ doy: 288, hour: 15, year: 12 });
  s.toggle('showOverlay');
});
await page.waitForTimeout(1200);
await page.screenshot({ path: `${outDir}/singlefile.png` });
const planted = await page.evaluate(() => window.gardenStore.getState().plants.length);

/**
 * The interface's colours live in `render/chrome.ts` and are handed to the
 * stylesheet at startup, because a canvas cannot read a custom property. If
 * that handover ever stopped happening, every panel would lose its colour while
 * the drawing kept its own — and the canvas comparisons in check-drawing would
 * not notice, because the canvas would be untouched. This is what notices.
 */
const painted = await page.evaluate(() => {
  const root = getComputedStyle(document.documentElement);
  const value = (name) => root.getPropertyValue(name).trim().toLowerCase();
  return {
    paper: value('--paper'),
    accent: value('--accent'),
    body: getComputedStyle(document.body).backgroundColor,
  };
});
const coloured =
  painted.paper === '#f7f4ec' &&
  painted.accent === '#3f80b0' &&
  painted.body === 'rgb(247, 244, 236)';

await browser.close();
check(planted === 2, 'plants can be placed', `${planted}`);
check(requests.length === 0, 'nothing is asked of the network', requests.join(' | '));
check(coloured, 'the interface has its colours', coloured ? '' : JSON.stringify(painted));
check(errors.length === 0, 'no console or page errors', errors.join(' | '));
finish('the single file runs, and reaches nothing');
