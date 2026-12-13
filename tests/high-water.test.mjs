import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  start,
  act,
  choices,
  outcome,
  encode,
  restore,
  TOTAL,
  VERSION,
  MINUTES,
} from '../prototype/mission.mjs';
import { roster, people } from '../prototype/squad.mjs';
import { register, orderText, why, memory, sites, replies, epilogue } from '../prototype/story.mjs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/high-water-v1.json', import.meta.url)));
const run = (...commands) => commands.reduce(act, start());
const order = (s, id) => choices(s).find((o) => o.id === id);

test('High Water v1 replays the published command examples', () => {
  assert.equal(fixture.version, VERSION);
  for (const { history, expected } of fixture.runs) {
    const s = run(...history);
    const { minutes, safe, names, squad } = s;
    assert.deepEqual(
      {
        minutes,
        safe,
        names,
        outcome: outcome(s),
        ives: squad.ives.status,
        soto: squad.soto.morale,
        lyle: squad.lyle.morale,
        rusk: squad.rusk.morale,
      },
      expected,
      history.join(' '),
    );
    const list = register(s);
    assert.equal(list.filter((row) => row.location === 'Loft').length, safe);
    assert.equal(list.filter((row) => row.name !== 'Name missing').length, names);
  }
});

test('only sending Fenn ahead preserves the message even if both routes save every name', () => {
  const fast = run(...fixture.runs[0].history);
  const early = run(...fixture.runs[1].history);
  assert.deepEqual(register(fast), register(early));
  assert.doesNotMatch(epilogue(fast).join(' '), /same moon/);
  assert.match(epilogue(early).join(' '), /same moon/);
});

test('Ives stays with Soto or leaves the detachment permanently', () => {
  const before = start();
  const together = act(act(before, 'stay'), 'lane');
  const split = act(act(before, 'salvage'), 'lane');
  assert.deepEqual(before, start());
  assert.equal(together.squad.ives.bond, 2);
  assert.equal(order(together, 'partners').count, 2);
  assert.equal(order(together, 'wheels'), undefined);
  assert.equal(split.squad.ives.status, 'evacuated');
  assert.equal(split.squad.soto.trust, 0);
  assert.equal(order(split, 'wheels').blocked, 'soto');
  assert.throws(() => act(split, 'wheels'), RangeError);
  const heard = act(split, 'reassure');
  assert.equal(heard.minutes, split.minutes - 1);
  assert.equal(heard.squad.soto.morale, 2);
  assert.equal(order(heard, 'wheels').count, 3);
  assert.throws(() => act(heard, 'partners'), RangeError);
  assert.throws(() => act(heard, 'reassure'), RangeError);
});

test('the first trip changes the Reed and Lyle relationship, and Rusk tires', () => {
  const first = run('stay', 'lane', 'carry', 'unload');
  assert.equal(order(first, 'carry').time, 3);
  assert.equal(first.squad.rusk.morale, 2);
  assert.equal(first.squad.lyle.bond, 0);
  assert.equal(order(first, 'porters').blocked, 'lyle');
  const steady = act(first, 'count');
  assert.equal(steady.squad.lyle.bond, 1);
  assert.equal(steady.squad.reed.bond, 1);
  assert.equal(steady.squad.lyle.memory, 'count');
  assert.equal(order(steady, 'porters').blocked, '');
  assert.equal(order(act(act(steady, 'porters'), 'unload'), 'porters').blocked, 'rested');
  const early = run('stay', 'lane', 'porters', 'unload');
  assert.ok(early.squad.lyle.morale > 0);
  assert.equal(order(early, 'count'), undefined);
});

test('a last-minute party is still on the path after reload and can only be delivered once', () => {
  const lastTrip = run(...fixture.runs[1].history.slice(0, -1));
  assert.equal(lastTrip.minutes, 0);
  const resumed = restore(encode(lastTrip));
  assert.deepEqual(resumed.load, { lead: 'wheels', count: 3, team: ['soto'] });
  assert.equal(resumed.safe, 3);
  assert.equal(outcome(resumed), null);
  assert.deepEqual(
    choices(resumed).map((o) => o.id),
    ['unload'],
  );
  const end = act(resumed, 'unload');
  assert.equal(end.safe, 6);
  assert.throws(() => act(end, 'unload'), RangeError);
  assert.equal(lastTrip.safe, 3);
  assert.equal(lastTrip.squad.soto.morale, 1);
});

test('invalid, future and impossible saves are ignored, derived values are never trusted', () => {
  const raw = (history) => JSON.stringify({ version: VERSION, history, safe: 6, minutes: 1000 });
  for (const invalid of [
    null,
    '[',
    'null',
    '{}',
    raw(null),
    raw(['leave']),
    raw(['__proto__']),
    raw([{}]),
    raw(['stay', 'lane', 'leave', 'copy']),
    raw(['salvage', 'lane', 'wheels']),
    raw(Array(999).fill('copy')),
    JSON.stringify({ version: VERSION + 1, history: [] }),
  ])
    assert.equal(restore(invalid), null);
  assert.deepEqual(restore(raw(['stay'])), run('stay'));
});

test('all reachable decisions can be restored, explained and finished', () => {
  assert.equal(roster.length, 8);
  for (const person of roster) assert.equal(people[person.partner].partner, person.id);
  const ends = new Set();
  let visited = 0;
  function visit(s) {
    visited++;
    assert.deepEqual(restore(encode(s)), s);
    assert.ok(s.minutes >= 0 && s.minutes <= MINUTES);
    assert.ok(s.names <= TOTAL && s.safe + (s.load?.count || 0) <= TOTAL);
    assert.ok(replies[s.reply]);
    assert.equal(Object.keys(s.squad).length, 8);
    for (const m of Object.values(s.squad)) {
      for (const value of [m.morale, m.trust, m.bond]) assert.ok(value >= 0 && value <= 3);
      if (m.memory) assert.ok(memory[m.memory]);
    }
    const options = choices(s);
    if (s.phase === 'end') {
      assert.equal(options.length, 0);
      ends.add(outcome(s));
      if (!s.cart && !s.shortcut) assert.ok(s.safe <= 4);
      return;
    }
    assert.ok(options.some((o) => !o.blocked));
    for (const o of options) {
      assert.ok(orderText[o.id] && sites[o.place]);
      if (o.blocked) {
        assert.ok(why[o.blocked]);
        assert.throws(() => act(s, o.id), RangeError);
      } else {
        const next = act(s, o.id);
        assert.equal(next.minutes, s.minutes - o.time);
        if (next.load) assert.ok(next.load.team.every((id) => s.squad[id].status === 'present'));
        visit(next);
      }
    }
  }
  visit(start());
  assert.deepEqual(ends, new Set(['accounted', 'unknown', 'divided', 'cutoff']));
  assert.equal(visited, 2749);
});
