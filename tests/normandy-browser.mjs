// Render the first complete 3D frame for repeatable comparisons. Point
// SUBJECT at a second checkout to capture the same four views of that build.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { checkout } from './checkout.mjs';

const { CHROMIUM, OUTPUT, SUBJECT } = process.env;
const views = {
  approach: { chapter: 0, node: 'start', helped: false },
  tower: { chapter: 0, node: 'tower', helped: true },
  lane: { chapter: 0, node: 'tower', helped: true,
    rallyPosition: { x: -2.8, z: -8, yaw: 0, pitch: 0 } },
  village: { chapter: 1, node: 'start', helped: true },
};
const browser = await chromium.launch({
  executablePath: CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
try {
  if (OUTPUT) await mkdir(OUTPUT, { recursive: true });
  for (const [name, state] of Object.entries(views)) {
    const page = await browser.newPage({ viewport: { width: 1360, height: 765 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' || /Using flat material|view unavailable/.test(m.text()))
        errors.push(m.text());
    });
    await checkout(page, SUBJECT);
    await page.addInitScript(checkpoint => {
      localStorage.setItem('omaha.fieldbook.v1', JSON.stringify(checkpoint));
      localStorage.setItem('omahaMute', 'true');
      const style = document.createElement('style');
      style.textContent = '#green{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';
      const observer = new MutationObserver(() => {
        if (document.documentElement && !style.isConnected) document.documentElement.append(style);
        const canvas = document.querySelector('#green[data-squad="rigged"][data-position] canvas');
        if (!canvas || canvas.width !== 1360 || canvas.height !== 765) return;
        observer.disconnect();
        window.landscapeFrame = canvas.toDataURL('image/png');
      });
      observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-position'] });
    }, state);
    await page.goto('http://checkout.test/campaign/', { waitUntil: 'commit' });
    await page.waitForFunction(() => window.landscapeFrame || document.querySelector('#plateNo')?.textContent.includes('unavailable'),
      null, { timeout: 90000, polling: 100 });
    const frame = await page.evaluate(() => window.landscapeFrame);
    assert.deepEqual(errors, []);
    assert.ok(frame?.startsWith('data:image/png;base64,') && frame.length > 150000, name + ' rendered');
    if (OUTPUT) await writeFile(join(OUTPUT, name + '.png'), Buffer.from(frame.split(',')[1], 'base64'));
    console.log('Rendered', name);
    await page.close();
  }
} finally {
  await browser.close();
}
