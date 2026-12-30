/**
 * Does the layout scroll sideways on a narrow screen?
 *
 *   node scripts/check-narrow.mjs [file] [outDir]
 *
 * Same reason as check-singlefile: the output path was one container's scratch
 * directory, so this could not run anywhere else.
 *
 * It used to print "SIDEWAYS SCROLL" and exit zero, which reads fine to a
 * person watching and is invisible to anything else. Now it fails.
 */
import { chromium } from 'playwright';
import { builtFile, openApp, pictureFolder, plantOnly, scorecard, setTime, sideways } from './lib/harness.mjs';

const outDir = await pictureFolder();
const { check, finish } = scorecard();
const browser = await chromium.launch();
for (const [width, height, label] of [[820, 1180, 'tablet-portrait'], [1440, 900, 'desktop']]) {
  const { page, errors } = await openApp(builtFile('dist/index.html'), {
    browser,
    viewport: { width, height },
    deviceScaleFactor: 2,
  });
  await plantOnly(page, [['betula-jacquemontii', 4, 3], ['acer-osakazuki', 9, 6.5], ['taxus-baccata', 12, 5], ['lavandula-hidcote', 6, 5]]);
  await setTime(page, { doy: 288, hour: 14, year: 15 });
  await page.waitForTimeout(400);
  const { overflows, scrollW, clientW } = await sideways(page);
  await page.screenshot({ path: `${outDir}/narrow-${label}.png`, fullPage: label === 'tablet-portrait' });
  check(!overflows, `${label} does not scroll sideways`, `${scrollW} in ${clientW}`);
  check(errors.length === 0, `${label} has no console or page errors`, errors.join(' | '));
  await page.close();
}
await browser.close();
finish('no sideways scroll at any width');
