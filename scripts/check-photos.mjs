/**
 * Site photographs, through the real file picker and the browser's real store.
 *
 * The unit tests cannot reach either, and both fail quietly: a photograph that
 * was never written looks perfect until the page is next opened. So this adds
 * photographs, closes the page and comes back, and then carries the garden to
 * another browser in a file.
 *
 *   node scripts/check-photos.mjs [url] [outDir]
 */
import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';

const url = process.argv[2] ?? 'http://localhost:4173';
const outDir = process.argv[3] ?? 'screenshots';
await mkdir(outDir, { recursive: true });

const failures = [];
const check = (ok, label, detail = '') => {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(label);
};

const browser = await chromium.launch();
const errors = [];
const open = async (context) => {
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.gardenStore));
  return page;
};
const photos = (page) => page.evaluate(() => window.gardenStore.getState().photos);
/** A picture as busy as a real garden, so that its size is a fair test. */
const picture = async (page, width, height) =>
  Buffer.from(
    await page.evaluate(([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#9db8d8';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 60_000; i += 1) {
        ctx.fillStyle = `hsl(${70 + ((i * 37) % 60)} 45% ${15 + ((i * 53) % 45)}%)`;
        ctx.fillRect((i * 7919) % w, h * 0.35 + ((i * 104_729) % (h * 0.65)), 9, 9);
      }
      return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
    }, [width, height]),
    'base64',
  );
const add = async (page, slot, buffer, name = 'photo.jpg') => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.photo-slot').nth(slot).click()]);
  await chooser.setFiles({ name, mimeType: 'image/jpeg', buffer });
};

const home = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
let page = await open(home);
const large = await picture(page, 4032, 3024);
for (let slot = 0; slot < 4; slot += 1) {
  await add(page, slot, large);
  await page.waitForFunction((n) => window.gardenStore.getState().photos.length === n, slot + 1);
}
check((await photos(page)).length === 4, 'four photographs added through the file picker');
await page.locator('.photo-aligner').waitFor();
check((await page.locator('.photo-note').count()) === 0, 'the browser is keeping them');

await page.locator('.photo-slider input[type=range]').first().focus();
await page.keyboard.press('ArrowRight');
check((await photos(page))[3].turn === 0.5, 'the slider turns the chosen one');
await page.locator('.site-photos').screenshot({ path: `${outDir}/site-photos.png` });

// Things that are not usable photographs are refused in words.
await page.locator('.photo-actions button', { hasText: 'Remove' }).click();
await add(page, 3, Buffer.from('not a picture'), 'IMG_1.HEIC');
await page.locator('.photo-note').waitFor();
check(/HEIC/.test(await page.locator('.photo-note').innerText()), 'an unreadable iPhone file is explained');
await add(page, 3, await picture(page, 3000, 800));
await page.waitForFunction(() => /panorama/.test(document.querySelector('.photo-note')?.textContent ?? ''));
check((await photos(page)).length === 3, 'a panorama is turned away');

// Saved, closed, and opened again tomorrow.
await page.evaluate(() => window.gardenStore.getState().saveProjectAs('Photographed garden'));
const [file] = await Promise.all([
  page.waitForEvent('download'),
  (async () => {
    await page.getByRole('button', { name: /^Projects —/ }).click();
    await page.getByRole('button', { name: 'Export file' }).click();
  })(),
]);
const text = await readFile(await file.path(), 'utf8');
await page.close();
page = await open(home);
await page.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => k.startsWith('garden-designer:project:'));
  window.gardenStore.getState().openProject(key.replace('garden-designer:project:', ''));
});
await page.locator('.photo-thumb canvas').nth(2).waitFor({ timeout: 5000 }).catch(() => {});
check((await page.locator('.photo-thumb canvas').count()) === 3, 'they are still there when the garden is opened again');

// The file: everything in it, and small enough for any build to open.
const exported = JSON.parse(text);
check(exported.design.photos.every((p) => p.image.startsWith('data:image/jpeg;base64,')), 'an exported file carries them');
const four = (text.length / 3) * 4;
check(four < 5_000_000, 'four would fit the import limit', `${(four / 1e6).toFixed(1)} MB of 5`);
check(exported.version === 3, 'and the file is still one an older build can open');

// Another machine, and one that forbids the store altogether.
const away = await browser.newContext({ viewport: { width: 390, height: 844 } });
await away.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get() { throw new Error('forbidden'); } }));
const other = await open(away);
await other.getByRole('button', { name: /^Projects —/ }).click();
await other.locator('input[aria-label="Choose a garden file to import"]').setInputFiles({
  name: 'garden.json', mimeType: 'application/json', buffer: Buffer.from(text),
});
await other.waitForFunction(() => window.gardenStore.getState().photos.length === 3, null, { timeout: 5000 }).catch(() => {});
check((await photos(other)).length === 3, 'they arrive in another browser with the file');
await other.keyboard.press('Escape');
await other.locator('.project-dialog').waitFor({ state: 'detached' }).catch(() => {});
// Always tapped: the panel is there from the start on a phone, but off the edge.
await other.getByRole('button', { name: 'Site', exact: true }).click();
await other.locator('.site-photos .photo-thumb canvas').first().waitFor();
await other.locator('.photo-slot').first().click();
await other.locator('.photo-actions').scrollIntoViewIfNeeded();
await other.waitForTimeout(300);
check(/will not keep/.test(await other.locator('.site-photos').innerText()), 'and it says so when they will not be kept there');
await other.screenshot({ path: `${outDir}/site-photos-phone.png` });

check(errors.length === 0, 'no errors along the way', errors.slice(0, 3).join(' | '));
await browser.close();
if (failures.length > 0) {
  console.error(`\n${failures.length} failed: ${failures.join('; ')}`);
  process.exit(1);
}
console.log('\nsite photographs are kept, carried and explained');
