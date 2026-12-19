import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CRAWL, crawlLimbs, handTarget, footTarget } from '../crawl-clip.mjs';

test('crawl gait: the reaching elbow is matched by the opposite knee drawing up', () => {
  for (let i = 0; i <= 20; i++) {
    const L = crawlLimbs(i / 20);
    assert.ok(Math.abs(L.armL - L.kneeR) < 1e-9 && Math.abs(L.armR - L.kneeL) < 1e-9);
    assert.ok(Math.abs(L.armL + L.armR - 1) < 1e-9);
    assert.ok(!(L.liftL > 0 && L.liftR > 0), 'only one hand leaves the sand at a time');
  }
  assert.ok(crawlLimbs(0).armL > .99 && crawlLimbs(.5).armR > .99);
});

test('crawl gait keeps hands and feet low on the sand: no swim stroke or kick', () => {
  for (let i = 0; i <= 40; i++) {
    const L = crawlLimbs(i / 40);
    for (const s of 'LR') {
      const h = handTarget(L, s), f = footTarget(L, s);
      assert.ok(h.up <= .12, 'hand stays near the sand');
      assert.ok(h.fwd >= CRAWL.REACH[0] && h.fwd <= CRAWL.REACH[1]);
      assert.ok(f.up <= .1, 'boot stays on the sand');
      assert.ok(f.fwd < 0, 'feet trail behind the hips');
    }
  }
});

test('the game crawls with the baked clip, not the swim clip', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /bakeCrawlClip\(/);
  assert.doesNotMatch(html, /c\.name='Crawl'/, 'Swim_Fwd_Loop is no longer renamed to Crawl');
});
