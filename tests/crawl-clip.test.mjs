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

test('deep water swims with the swim clip; crawling never does', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /w\.name='Swim'/, 'the swim clip is kept, as Swim, for deep water');
  const depth = +html.match(/SWIM_DEPTH:([\d.]+)/)[1], walk = +html.match(/WADE_WALK:([\d.]+)/)[1];
  assert.ok(depth > walk && depth >= 1.1, 'men wade until chest depth before they swim');
  assert.match(html, /TERRAIN_GAIT\.swim\(s,r,b,v,moving\)/, 'AI soldiers swim in deep water');
  assert.match(html, /setAct\(b,'Swim'\)/, "the player's own body swims in deep water");
  assert.doesNotMatch(html, /setAct\([sb],'Crawl'\)[^;]*Swim/, 'Crawl is never the swim clip');
});
