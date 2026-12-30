/**
 * The embeddable fragment, opened from a file as a viewer would get it.
 *
 *   node scripts/check-artifact.mjs [file] [screenshot]
 *
 * The default used to be nothing at all, so running it without an argument
 * navigated to `file://undefined/` and failed in a way that looked like the
 * artifact was broken. And horizontal overflow printed "YES — problem" and
 * exited zero, which no gate can act on.
 */
import { GARDEN, builtFile, openApp, plantOnly, scorecard, setTime, sideways } from './lib/harness.mjs';

const { check, finish } = scorecard();
const { browser, page, errors } = await openApp(builtFile('dist/artifact.html'), {
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
});
await plantOnly(page, GARDEN);
await setTime(page, { doy: 200, hour: 17, year: 8 });
await page.waitForTimeout(400);
if (process.argv[3] !== undefined) await page.screenshot({ path: process.argv[3] });
const box = await page.locator('.app').boundingBox();
const { overflows, scrollW, clientW } = await sideways(page);
await browser.close();

check(box !== null && box.width > 0 && box.height > 0, 'the app fills the page', box ? `${Math.round(box.width)}×${Math.round(box.height)}` : 'nothing there');
check(!overflows, 'nothing scrolls sideways', `${scrollW} in ${clientW}`);
check(errors.length === 0, 'no console or page errors', errors.join(' | '));
finish('the artifact works as a viewer would get it');
