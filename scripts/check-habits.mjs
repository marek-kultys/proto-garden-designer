/**
 * Every new habit gets a plant on the plan and one in front of the eye, because
 * a habit that falls through to the wrong draw function still renders — it just
 * renders a clematis as a small tree, which no test can see.
 *
 *   node scripts/check-habits.mjs [url] [outDir]
 */
import { openApp, scorecard, served } from './lib/harness.mjs';

const { url, outDir } = await served();
const { check, finish } = scorecard();
const { browser, page, errors } = await openApp(url, { viewport: { width: 1440, height: 960 } });

// One representative of each new habit, plus a familiar tree for scale.
const NEW_HABITS = [
  ['clematis-montana', 'climber', 3.0, 1.2],
  ['vitis-coignetiae', 'climber', 11.0, 1.2],
  ['dryopteris-filix-mas', 'fern', 2.2, 5.0],
  ['dicksonia-antarctica', 'treefern', 5.0, 5.0],
  ['delphinium-elatum', 'spire', 7.6, 5.0],
  ['digitalis-purpurea', 'spire', 9.2, 5.2],
  ['betula-jacquemontii', 'round', 12.0, 2.4],
  ['pleached-tree', 'pleached', 3.5, 8.2],
  ['umbrella-tree', 'umbrella', 6.5, 8.2],
  ['fan-trained-tree', 'fan', 9.5, 8.6],
  ['cordon-tree', 'cordon', 12.4, 8.6],
];

await page.evaluate((plants) => {
  const s = window.gardenStore.getState();
  s.clearPlants();
  for (const [id, , x, y] of plants) s.addPlant(id, { x, y });
  const st = window.gardenStore.getState();
  st.select(null);
  st.setTime({ doy: 172, hour: 14, year: 8 });
}, NEW_HABITS);
await page.waitForTimeout(600);

check(
  await page.evaluate((n) => window.gardenStore.getState().plants.length === n, NEW_HABITS.length),
  'every representative plant was placed',
);

// The habits must reach the species data intact.
for (const [id, habit] of NEW_HABITS) {
  const actual = await page.evaluate(
    (pid) => window.gardenStore.getState().plants.find((p) => p.speciesId === pid) && pid,
    id,
  );
  check(Boolean(actual), `${id} (${habit}) is on the plan`);
}

await page.screenshot({ path: `${outDir}/habits-plan.png` });

// Elevation: run the sight line through the whole row so all of them draw.
await page.evaluate(() => {
  const s = window.gardenStore.getState();
  s.setStageView('elevation');
  s.setSightEnd('a', { x: 0.5, y: 3.6 });
  s.setSightEnd('b', { x: 13.5, y: 3.6 });
});
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/habits-elevation.png` });

// The 360 view uses the same elevation draw, so a habit that throws there
// takes the whole panorama down rather than drawing nothing.
await page.evaluate(() => {
  const s = window.gardenStore.getState();
  s.setStageView('panorama');
  s.moveObserver({ x: 7, y: 9.2 });
  s.setHeading(0);
});
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/habits-panorama.png` });

// Winter: bare climbers, dormant ferns and spires, so the dormant paths run too.
await page.evaluate(() => {
  const s = window.gardenStore.getState();
  s.setStageView('elevation');
  s.setTime({ doy: 20, hour: 12, year: 8 });
});
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/habits-winter.png` });

check(errors.length === 0, 'no console or page errors', errors.slice(0, 3).join(' | '));

await browser.close();
finish('all habit checks passed');
