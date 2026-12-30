/**
 * What every browser check needs before it can check anything.
 *
 * Each script used to carry its own copy of this: launch, listen for errors,
 * wait for the store, count failures, choose an exit code. Copies drift, and
 * the ways these drifted all pointed the same way — a check that printed its
 * findings and exited zero, one that navigated to `file://undefined/` — so that
 * something was broken and the run was green.
 */
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

/** The repository, whatever folder the script was started from. */
export const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Where to put pictures: the second argument, or a folder of the repository's.
 *
 * A path somebody typed means what it means in their shell, so it is read from
 * where they are. The default is ours, and always lands in the same place.
 */
export async function pictureFolder(fallback = 'screenshots') {
  const outDir = process.argv[3] ?? resolve(repo, fallback);
  await mkdir(outDir, { recursive: true });
  return outDir;
}

/** The usual two arguments: what to open, and where to put pictures. */
export async function served(fallback) {
  return {
    url: process.argv[2] ?? 'http://localhost:4173',
    outDir: await pictureFolder(fallback),
  };
}

/**
 * A built file as an address a browser can open, from its path or a default.
 *
 * Not `file://` with the path stuck on the end: that reads the first folder of
 * a relative path as the name of a computer, and stops at a `#` or a `?`.
 */
export function builtFile(fallback) {
  return pathToFileURL(resolve(process.argv[2] ?? resolve(repo, fallback))).href;
}

/** Everything that went wrong in a page: thrown, or printed as an error. */
export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

/**
 * The app, open and ready to be driven through `window.gardenStore`.
 *
 * `before` runs after the page exists and before it loads anything, for a check
 * that has to be listening, or slowing the processor, from the first request.
 */
export async function openApp(target, { browser, before, ...pageOptions } = {}) {
  const owner = browser ?? (await chromium.launch());
  const page = await owner.newPage(pageOptions);
  const errors = watchErrors(page);
  await before?.(page);
  await page.goto(target, target.startsWith('file:') ? {} : { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.gardenStore));
  return { browser: owner, page, errors };
}

/** Keeps score. `finish` says how it went and ends the process accordingly. */
export function scorecard() {
  const failures = [];
  const check = (ok, label, detail = '') => {
    console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? ` — ${detail}` : ''}`);
    if (!ok) failures.push(label);
  };
  const finish = (passed) => {
    if (failures.length > 0) {
      console.error(`\n${failures.length} failed: ${failures.join(', ')}`);
      process.exit(1);
    }
    console.log(`\n${passed}`);
    process.exit(0);
  };
  return { check, finish };
}

/** For the scripts that only take pictures: an error on the page still fails. */
export function finishPictures(errors) {
  if (errors.length > 0) {
    console.error(`\n${errors.length} console/page error(s):`);
    for (const e of errors.slice(0, 10)) console.error(`  ${e}`);
    process.exit(1);
  }
  console.log('\nno console errors');
}

/** Canopy, structure, shrubs and underplanting — enough to read as a garden. */
export const GARDEN = [
  ['betula-jacquemontii', 3.5, 3.0],
  ['amelanchier-lamarckii', 10.5, 2.6],
  ['acer-osakazuki', 7.0, 7.6],
  ['taxus-baccata', 12.6, 5.2],
  ['taxus-baccata', 12.6, 6.4],
  ['hydrangea-limelight', 2.2, 6.4],
  ['lavandula-hidcote', 5.4, 5.1],
  ['calamagrostis-karl-foerster', 8.6, 4.6],
  ['hosta-halcyon', 4.4, 4.6],
  ['verbena-bonariensis', 6.6, 2.6],
  ['geranium-rozanne', 9.8, 6.2],
];

/** Replace whatever is planted with this, and leave nothing selected. */
export async function plantOnly(page, design) {
  await page.evaluate((plants) => {
    const s = window.gardenStore.getState();
    s.clearPlants();
    for (const [id, x, y] of plants) s.addPlant(id, { x, y });
    s.select(null);
  }, design);
}

export async function setTime(page, time) {
  await page.evaluate((t) => window.gardenStore.getState().setTime(t), time);
}

/** Does the page scroll sideways? */
export async function sideways(page) {
  const { scrollW, clientW } = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }));
  return { overflows: scrollW > clientW, scrollW, clientW };
}
