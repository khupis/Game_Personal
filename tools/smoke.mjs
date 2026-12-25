// Plays the built file in a real browser at three screen shapes and saves pictures to shots/.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { console.error('This check needs Playwright: npm i -D playwright'); process.exit(1); }
mkdirSync('shots', { recursive: true });
const SCREENS = [
  { name: 'desktop', viewport: { width: 1280, height: 720 } },
  { name: 'phone-wide', viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  { name: 'phone-tall', viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
];
const browser = await chromium.launch();
const runs = await Promise.all(SCREENS.map(async ({ name, ...o }) => {
  const bad = [], page = await (await browser.newContext(o)).newPage();
  page.on('pageerror', (e) => bad.push(e.message)); page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
  const shot = (n) => page.screenshot({ path: `shots/${name}-${n}.png` });
  try {
    await page.goto('file://' + resolve('wickfall.html')); await page.waitForTimeout(800); await shot('title');
    await page.waitForFunction(() => window.wickfall, null, { timeout: 5000 });
    await page.evaluate(() => window.wickfall.quick({ seed: 7, size: 'small' }));
    await page.waitForFunction(() => window.wickfall.game?.tick > 60, null, { timeout: 30000 }); await shot('start');
    const x = await page.evaluate(() => window.wickfall.game.player.x);
    if (o.hasTouch) {
      const cdp = await page.context().newCDPSession(page), at = (type, px, py) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py }] });
      const sx = o.viewport.width * 0.16, sy = o.viewport.height * 0.8;
      await at('touchStart', sx, sy); await at('touchMove', sx + 45, sy); await page.waitForTimeout(900); await shot('walk'); await at('touchEnd');
    } else { await page.keyboard.down('KeyD'); await page.waitForTimeout(900); await page.keyboard.up('KeyD'); }
    const moved = await page.evaluate((a) => window.wickfall.game.player.x - a, x);
    if (moved < 30) bad.push(`walking moved ${moved.toFixed(0)} px`);
    for (const panel of ['bag', 'map', 'ledger', 'menu']) { await page.evaluate((q) => window.wickfall.ui.open(q), panel); await page.waitForTimeout(250); await shot(panel); await page.evaluate(() => window.wickfall.ui.close()); }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) bad.push(`page is ${over} px too wide`);
  } catch (e) { bad.push(e.message.split('\n')[0]); }
  return { name, bad };
}));
await browser.close();
for (const r of runs) console.log(r.bad.length ? 'FAIL' : 'ok  ', r.name, r.bad.join(' | '));
process.exit(runs.some((r) => r.bad.length) ? 1 : 0);
