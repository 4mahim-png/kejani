import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, addPlayer, startGame, advance, act, viewFor, locationClue, type Room } from '../server/game';
import { LOCATIONS } from '../shared/types';

const seeded = (s: number) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function make(n: number, seed: number) {
  const rng = seeded(seed); const room = createRoom('ABC234', rng);
  for (let i = 0; i < n; i++) { addPlayer(room, 'P' + i, i, 'id' + i, 'tok' + i); room.players[i].ready = true; }
  startGame(room, 'id0', 1000, rng); return { room, rng };
}
const byRole = (r: Room, role: string) => Object.keys(r.secrets).find(k => r.secrets[k].role === role)!;

test('every match has exactly one solution that needs all three traces', () => {
  for (let n = 2; n <= 10; n++) for (let seed = 0; seed < 600; seed++) {
    const { room } = make(n, seed);
    const c = room.suspects.find(s => s.id === room.culpritId)!;
    const keys = ['colour', 'footwear', 'scent'] as const;
    assert.equal(room.suspects.filter(s => keys.every(k => s[k] === c[k])).length, 1);
    for (const skip of keys) assert.ok(room.suspects.filter(s => keys.every(k => k === skip || s[k] === c[k])).length >= 2);
    assert.equal(c.isPlayer, n >= 4);
    const roles = Object.values(room.secrets).map(s => s.role);
    assert.equal(roles.filter(r => r === 'culprit').length, n >= 4 ? 1 : 0);
    assert.equal(roles.filter(r => r === 'detective').length, 1);
    // the whole table has enough points to search every location
    assert.ok(Object.values(room.secrets).reduce((a, s) => a + s.points, 0) >= LOCATIONS.length);
    for (const l of LOCATIONS) assert.ok(locationClue(room, l.id).text);
  }
});

test('private views never contain the answer or other people’s secrets', () => {
  for (let seed = 0; seed < 300; seed++) {
    const { room, rng } = make(6, seed); advance(room, 2000, rng);
    for (const p of room.players) {
      const v = viewFor(room, p.id, 3000); const json = JSON.stringify(v);
      for (const k of ['culpritId', 'footwear"', 'scent"', 'vouched', 'token', 'tok']) assert.ok(!json.includes(k), k);
      if (v.mine!.role !== 'culprit') assert.ok(!json.includes('k-truth'));
    }
  }
});

test('voting, ties, validation and rematch', () => {
  const { room, rng } = make(5, 7);
  const [a, b] = room.players;
  assert.throws(() => act(room, a.id, { t: 'vote', suspect: room.culpritId }, 2000, rng), /phase/);
  advance(room, 2000, rng);
  act(room, a.id, { t: 'inspect', location: 'tea' }, 2000, rng);
  assert.throws(() => act(room, a.id, { t: 'inspect', location: 'tea' }, 2000, rng), /already/);
  act(room, a.id, { t: 'share', clue: 'r-feet' }, 2000, rng);
  assert.ok(viewFor(room, b.id, 2000).publicClues.some(c => c.id === 'r-feet'));
  assert.throws(() => act(room, b.id, { t: 'share', clue: 'nope' }, 2000, rng));
  act(room, a.id, { t: 'chat', text: 'গোপন কথা', to: b.id }, 2000, rng);
  assert.ok(!viewFor(room, room.players[2].id, 2000).messages.some(m => m.text === 'গোপন কথা'));
  assert.ok(viewFor(room, b.id, 2000).messages.some(m => m.text === 'গোপন কথা'));
  for (let i = 0; i < 4; i++) act(room, a.id, { t: 'chat', text: 'x' + i }, 2000, rng);
  assert.throws(() => act(room, a.id, { t: 'chat', text: 'more' }, 2000, rng), /Slow/);
  advance(room, 3000, rng); advance(room, 4000, rng);
  const self = a.suspectId!;
  assert.throws(() => act(room, a.id, { t: 'vote', suspect: self }, 5000, rng), /yourself/);
  const culprit = byRole(room, 'culprit');
  const innocentTarget = room.players.find(p => p.id !== culprit)!.suspectId!;
  for (const p of room.players) act(room, p.id, { t: 'vote', suspect: p.id === culprit ? innocentTarget : p.suspectId === room.culpritId ? innocentTarget : room.culpritId }, 5000, rng);
  assert.equal(room.phase, 'reveal'); assert.equal(room.result!.caught, true);
  assert.throws(() => act(room, b.id, { t: 'rematch' }, 6000, rng), /host/);
  act(room, a.id, { t: 'rematch' }, 6000, rng);
  assert.equal(room.phase, 'lobby'); assert.equal(Object.keys(room.secrets).length, 0);
});
