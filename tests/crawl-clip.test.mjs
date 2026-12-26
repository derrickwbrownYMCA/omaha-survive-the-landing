import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CRAWL, crawlLimbs, handTarget, footTarget } from '../crawl-clip.mjs';

test('crawl gait: the reaching elbow is matched by the opposite knee drawing up', () => {
  for (let i = 0; i <= 20; i++) {
    const L = crawlLimbs(i / 20);
    assert.ok(Math.abs(L.armL - L.kneeR) < 1e-9 && Math.abs(L.armR - L.kneeL) < 1e-9);
    assert.notEqual(L.plantL, L.plantR, 'exactly one forearm supports the body at a time');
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

test('a planted hand pulls backward at constant rate while the other hand recovers', () => {
  const phases = [.05, .15, .25, .35, .45];
  const pulls = phases.map(p => handTarget(crawlLimbs(p), 'L'));
  const deltas = pulls.slice(1).map((hand, i) => pulls[i].fwd - hand.fwd);
  for (const d of deltas) assert.ok(Math.abs(d - deltas[0]) < 1e-9, 'planted contact should not skate');
  for (const h of pulls) { assert.equal(h.planted, true); assert.ok(h.up <= .041); }
  const recovering = handTarget(crawlLimbs(.25), 'R');
  assert.equal(recovering.planted, false);
  assert.ok(recovering.up > pulls[2].up, 'the returning hand rises slightly');
  const still = crawlLimbs(0), end = crawlLimbs(1);
  for (const k of ['armL','armR','bodySide','bodyFwd','shoulderYaw','hipYaw','headPitch'])
    assert.ok(Math.abs(still[k] - end[k]) < 1e-9, 'animation should loop seamlessly: ' + k);
});
test('shoulder, hip and head motion are subtle, alternating, and remain low', () => {
  let shoulderRange = [Infinity,-Infinity], sideRange=[Infinity,-Infinity];
  for (let i = 0; i < 80; i++) {
    const L=crawlLimbs(i/80);
    shoulderRange=[Math.min(shoulderRange[0],L.shoulderYaw),Math.max(shoulderRange[1],L.shoulderYaw)];
    sideRange=[Math.min(sideRange[0],L.bodySide),Math.max(sideRange[1],L.bodySide)];
    assert.ok(Math.abs(L.shoulderRoll)<=.051);
    assert.ok(Math.abs(L.bodyLift)<=.015);
    assert.ok(Math.abs(L.headPitch)<.06);
    assert.ok(Math.abs(L.hipYaw)<=.056);
  }
  assert.ok(shoulderRange[0]<-.06&&shoulderRange[1]>.06,'shoulders should rotate each way');
  assert.ok(sideRange[0]<-.02&&sideRange[1]>.02,'body should shift its weight');
  assert.ok(Math.abs(CRAWL.TRAVEL_SPEED-(CRAWL.REACH[1]-CRAWL.REACH[0])/(CRAWL.DURATION/2))<1e-9);
});
test('crawl playback cadence follows actual ground speed on player and AI', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /r\.cs\/CRAWL\.TRAVEL_SPEED/);
  assert.match(html, /v\/CRAWL\.TRAVEL_SPEED/);
});

test('bake helper preserves nonzero world up axis for body and elbow IK', () => {
  const source = readFileSync(new URL('../crawl-clip.mjs', import.meta.url), 'utf8');
  assert.match(source, /const V = \(\.\.\.xyz\) => new THREE\.Vector3\(\.\.\.xyz\)/);
  assert.match(source, /const U = V\(0, 1, 0\)/);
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
