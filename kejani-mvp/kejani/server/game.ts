// Authoritative game rules. Pure in-memory logic: no sockets, no timers.
import { LOCATIONS, AVATARS, type Clue, type Message, type Phase, type Role, type Settings, type View, type Result, type Colour, type Footwear, type Scent } from '../shared/types';
import { CHARACTERS, COLOURS, FOOTWEAR, SCENTS, INCIDENT, ALIBIS, RUMOURS, HERRINGS } from './case01';

export type Rng = () => number;
export interface Player { id: string; token: string; nick: string; avatar: number; ready: boolean; online: boolean; lastSeen: number; suspectId?: string; chatTimes: number[]; lastText: string }
export interface Person { id: string; name: string; bio: string; colour: Colour; footwear: Footwear; scent: Scent; alibi: string; vouched: boolean; isPlayer: boolean }
export interface Secret { role: Role; points: number; clues: Clue[]; checked: boolean; traded: boolean; rumoured: boolean; inspected: string[]; allies: string[]; requests: string[]; target?: string; vote?: string; shared: number }
export interface Room {
  code: string; hostId: string; phase: Phase; endsAt: number | null; settings: Settings; players: Player[];
  suspects: Person[]; culpritId: string; secrets: Record<string, Secret>; messages: Message[]; publicClues: Clue[];
  nextId: number; eventAt: number | null; result?: Result; reports: { by: string; against: string; at: number; recent: string[] }[];
  touched: number;
}
export class GameError extends Error {}
const fail = (m: string): never => { throw new GameError(m); };

const pick = <T>(a: T[], rng: Rng): T => a[Math.floor(rng() * a.length)];
const shuffle = <T>(a: T[], rng: Rng): T[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export const DEFAULTS: Settings = { investigationMin: 5, discussionMin: 5, privateChat: true, events: true, filter: false };
export const MIN_PLAYERS = 2, MAX_PLAYERS = 10, HIDDEN_CULPRIT_FROM = 4, MIN_SUSPECTS = 6;

export function cleanNick(n: unknown): string {
  const s = String(n ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().replace(/\s+/g, ' ').slice(0, 18);
  return s.length >= 2 ? s : fail('Nickname needs at least 2 characters.');
}
export function createRoom(code: string, rng: Rng = Math.random): Room {
  return { code, hostId: '', phase: 'lobby', endsAt: null, settings: { ...DEFAULTS }, players: [], suspects: [], culpritId: '', secrets: {}, messages: [], publicClues: [], nextId: 1, eventAt: null, reports: [], touched: Date.now() };
}
export function addPlayer(room: Room, nick: unknown, avatar: unknown, id: string, token: string): Player {
  if (room.phase !== 'lobby') fail('That game has already started. Ask the host to add you at the rematch.');
  if (room.players.length >= MAX_PLAYERS) fail('This room is full.');
  const name = cleanNick(nick);
  if (room.players.some(p => p.nick.toLowerCase() === name.toLowerCase())) fail('Someone in this room already uses that nickname.');
  let av = Number.isInteger(avatar) && (avatar as number) >= 0 && (avatar as number) < AVATARS.length ? avatar as number : 0;
  while (room.players.some(p => p.avatar === av)) av = (av + 1) % AVATARS.length; // avatars are unique in a room
  const p: Player = { id, token, nick: name, avatar: av, ready: false, online: true, lastSeen: Date.now(), chatTimes: [], lastText: '' };
  room.players.push(p);
  if (!room.hostId) room.hostId = id;
  return p;
}
export function removePlayer(room: Room, id: string) {
  room.players = room.players.filter(p => p.id !== id);
  if (room.hostId === id) room.hostId = (room.players.find(p => p.online) ?? room.players[0])?.id ?? '';
}

function system(room: Room, text: string, now: number, to?: string) {
  room.messages.push({ id: room.nextId++, at: now, from: 'system', name: 'Para News', text, channel: 'system', to, reactions: {} });
}
const person = (room: Room, id: string) => room.suspects.find(s => s.id === id) ?? fail('Unknown suspect.');
const charOf = (room: Room, playerId: string) => person(room, room.players.find(p => p.id === playerId)!.suspectId!);
function give(s: Secret, clue: Clue) { if (!s.clues.some(c => c.id === clue.id)) s.clues.push(clue); }

/** Everything a location can reveal in this particular match. */
export function locationClue(room: Room, loc: string): Clue {
  const c = person(room, room.culpritId);
  const source = LOCATIONS.find(l => l.id === loc)?.name ?? fail('Unknown location.');
  const list = (f: (p: Person) => string) => room.suspects.map(p => `${p.name}: ${f(p)}`).join(' · ');
  switch (loc) {
    case 'almirah': return { id: 'c-thread', source, title: 'A snagged thread', text: `A ${c.colour} thread is caught on the almirah hinge. The thief was wearing ${c.colour}.` };
    case 'verandah': return { id: 'c-print', source, title: 'Print in the spilled flour', text: `A fresh print left by ${c.footwear} leads from the almirah room window.` };
    case 'club': return { id: 'c-scent', source, title: 'A scented pawn ticket', text: `The empty chain box was dumped behind the carrom board. It smells strongly of ${c.scent}.` };
    case 'tea': return { id: 'r-feet', source, title: 'What the tea-wala saw', text: `Mokbul Mia stares at feet all day. ${list(p => p.footwear)}` };
    case 'grocery': return { id: 'r-scent', source, title: 'The grocer’s credit book', text: `Who bought what this evening. ${list(p => p.scent)}` };
    default: return HERRINGS[loc];
  }
}

function buildSuspects(room: Room, rng: Rng) {
  const hidden = room.players.length >= HIDDEN_CULPRIT_FROM;
  const count = Math.max(MIN_SUSPECTS, room.players.length);
  const chosen = shuffle(CHARACTERS, rng).slice(0, count);
  const seats = shuffle(chosen.map((_, i) => i), rng).slice(0, room.players.length);
  room.players.forEach((p, i) => { p.suspectId = chosen[seats[i]].id; });
  const culpritIndex = hidden ? pick(seats, rng) : pick(chosen.map((_, i) => i).filter(i => !seats.includes(i)), rng);
  const truth = { colour: pick(COLOURS, rng), footwear: pick(FOOTWEAR, rng), scent: pick(SCENTS, rng) };
  const pools = { colour: COLOURS as string[], footwear: FOOTWEAR as string[], scent: SCENTS as string[] };
  const keys = ['colour', 'footwear', 'scent'] as const;
  // Three decoys each match exactly two traces, so no two traces are enough.
  const others = shuffle(chosen.map((_, i) => i).filter(i => i !== culpritIndex), rng);
  const traits = chosen.map((_, i) => {
    if (i === culpritIndex) return { ...truth };
    const rank = others.indexOf(i);
    const t: Record<string, string> = { ...truth };
    if (rank < 3) t[keys[rank]] = pick(pools[keys[rank]].filter(v => v !== truth[keys[rank]]), rng);
    else do { for (const k of keys) t[k] = pick(pools[k], rng); } while (keys.every(k => t[k] === truth[k]));
    return t as typeof truth;
  });
  const alibis = shuffle(ALIBIS, rng);
  const lonely = pick(others, rng); // one honest person nobody can vouch for
  room.suspects = chosen.map((c, i) => ({ ...c, ...traits[i], alibi: alibis[i % alibis.length], vouched: i !== culpritIndex && i !== lonely, isPlayer: seats.includes(i) }));
  room.culpritId = chosen[culpritIndex].id;
}

export function startGame(room: Room, by: string, now: number, rng: Rng = Math.random) {
  if (by !== room.hostId) fail('Only the host can start.');
  if (room.phase !== 'lobby') fail('Already started.');
  if (room.players.length < MIN_PLAYERS) fail(`Need at least ${MIN_PLAYERS} players.`);
  if (room.players.some(p => p.id !== room.hostId && !p.ready)) fail('Everyone needs to be ready first.');
  room.players = room.players.filter(p => p.online || p.id === by);
  if (room.players.length < MIN_PLAYERS) fail('Not enough players are connected.');
  buildSuspects(room, rng);
  room.messages = []; room.publicClues = []; room.result = undefined; room.secrets = {};

  const n = room.players.length;
  const hidden = n >= HIDDEN_CULPRIT_FROM;
  const roles: Record<string, Role> = {};
  let rest = shuffle(room.players, rng);
  if (hidden) { const c = rest.find(p => p.suspectId === room.culpritId)!; roles[c.id] = 'culprit'; rest = rest.filter(p => p !== c); }
  const order: Role[] = ['detective', 'witness', ...(n >= 5 ? ['insider' as Role] : []), ...(n >= 6 ? ['informant' as Role] : [])];
  rest.forEach((p, i) => { roles[p.id] = order[i] ?? 'innocent'; });

  const points = Math.max(3, Math.ceil(LOCATIONS.length / n) + 1);
  for (const p of room.players) {
    room.secrets[p.id] = { role: roles[p.id], points, clues: [], checked: false, traded: false, rumoured: false, inspected: [], allies: [], requests: [], shared: 0 };
  }
  const culprit = person(room, room.culpritId);
  for (const p of room.players) {
    const s = room.secrets[p.id];
    const me = charOf(room, p.id);
    // Everyone noticed one thing about one other person.
    const other = pick(room.suspects.filter(x => x.id !== me.id), rng);
    const useFeet = rng() < 0.5;
    give(s, { id: `o-${p.id}`, source: 'Your own eyes', title: `Something about ${other.name}`, text: useFeet ? `You noticed ${other.name} wearing ${other.footwear}.` : `When ${other.name} walked past, you smelled ${other.scent}.` });
    const innocents = room.suspects.filter(x => x.id !== room.culpritId && x.id !== me.id);
    if (s.role === 'witness') give(s, { id: 'w-colour', source: 'Witness memory', title: 'A flash at the window', text: `At 9:47 you saw a flash of ${culprit.colour} cloth slip past the almirah room window.` });
    if (s.role === 'detective') { const clear = pick(innocents, rng); give(s, { id: 'd-lead', source: 'Detective’s notebook', title: 'A confirmed alibi', text: `A reliable guest kept ${clear.name} talking the whole time. ${clear.name} did not do it.` }); }
    if (s.role === 'insider') { const friend = pick(innocents, rng); s.target = friend.id; give(s, { id: 'i-friend', source: 'Family secret', title: `${friend.name} is clean`, text: `${friend.name} was secretly helping you plan the bride’s surprise gift. They did not take the chain.` }); }
    if (s.role === 'culprit') {
      s.target = pick(innocents, rng).id;
      give(s, { id: 'k-truth', source: 'You were there', title: 'What really happened', text: `You took the chain at 9:47 and dumped the box. You left three traces: ${me.colour} thread, ${me.footwear} print, and the smell of ${me.scent}.` });
    }
  }
  room.publicClues = [
    { id: 'p-window', source: 'Police', title: 'The window was open', text: 'The almirah was not forced. The back window of the room was left open.' },
    { id: 'p-time', source: 'Family', title: 'A 15-minute gap', text: 'The chain was seen at 9:40 and missing at 9:55.' },
  ];
  system(room, hidden ? 'The thief is one of the players. Trust carefully.' : 'With fewer than 4 players, the thief is a suspect nobody is playing. Work it out together.', now);
  room.phase = 'incident';
  room.endsAt = now + 45_000;
  room.players.forEach(p => { p.ready = false; });
}

function randomEvent(room: Room, now: number, rng: Rng) {
  const kind = pick(['powercut', 'anonymous', 'gossip', 'police'], rng);
  if (kind === 'powercut') {
    room.publicClues.push({ id: 'e-power', source: 'Power cut', title: 'Seen by torchlight', text: `When the current went, a child with a torch found a ${person(room, room.culpritId).colour} button under the almirah room window.` });
    system(room, '⚡ Power cut! A new clue appeared on the public board.', now);
  } else if (kind === 'anonymous') {
    const p = pick(room.players, rng);
    const innocent = pick(room.suspects.filter(s => s.id !== room.culpritId && s.id !== p.suspectId), rng);
    give(room.secrets[p.id], { id: 'e-anon', source: 'Anonymous SMS', title: 'Unknown number', text: `“Stop wasting time on ${innocent.name}. I was with them.”` });
    system(room, '📱 An anonymous message just reached your phone. Check your clues.', now, p.id);
    system(room, '📱 Somebody’s phone buzzed suspiciously...', now);
  } else if (kind === 'gossip') {
    const r = shuffle(RUMOURS, rng);
    room.players.forEach((p, i) => system(room, `🗣️ Gossip only you heard: ${r[i % r.length]}`, now, p.id));
  } else {
    system(room, '🚓 Police are coming! Discussion time is shortened.', now);
    room.settings = { ...room.settings };
    (room as Room & { police?: boolean }).police = true;
  }
}

export function advance(room: Room, now: number, rng: Rng = Math.random) {
  room.players.forEach(p => { p.ready = false; });
  if (room.phase === 'incident') {
    room.phase = 'investigation';
    const ms = room.settings.investigationMin * 60_000;
    room.endsAt = now + ms;
    room.eventAt = room.settings.events ? now + Math.min(ms / 3, 60_000) : null;
    delete (room as Room & { police?: boolean }).police;
    system(room, '🔎 Investigation open. Tap a location.', now);
  } else if (room.phase === 'investigation') {
    const police = (room as Room & { police?: boolean }).police;
    room.phase = 'discussion';
    room.endsAt = now + room.settings.discussionMin * 60_000 * (police ? 0.7 : 1);
    room.eventAt = null;
    system(room, '💬 Open discussion. Share what you know, or don’t.', now);
  } else if (room.phase === 'discussion') {
    room.phase = 'voting';
    room.endsAt = now + 60_000;
    system(room, '🗳️ Vote now. Votes stay secret until everyone is done.', now);
  } else if (room.phase === 'voting') reveal(room, now);
}

export function tick(room: Room, now: number, rng: Rng = Math.random): boolean {
  if (room.phase === 'investigation' && room.eventAt && now >= room.eventAt) { room.eventAt = null; randomEvent(room, now, rng); return true; }
  if (room.endsAt && now >= room.endsAt) { advance(room, now, rng); return true; }
  return false;
}

function reveal(room: Room, now: number) {
  const votes = Object.entries(room.secrets).filter(([, s]) => s.vote).map(([id, s]) => ({ voter: id, target: s.vote! }));
  const count = new Map<string, number>();
  votes.forEach(v => count.set(v.target, (count.get(v.target) ?? 0) + 1));
  const max = Math.max(0, ...count.values());
  const top = [...count].filter(([, c]) => c === max).map(([id]) => id);
  let accused: string | null = top.length === 1 ? top[0] : null;
  let tieNote = '';
  if (top.length > 1) {
    const det = Object.values(room.secrets).find(s => s.role === 'detective');
    if (det?.vote && top.includes(det.vote)) { accused = det.vote; tieNote = 'It was a tie, so the Detective’s vote decided it.'; }
    else tieNote = 'It was a tie the Detective could not break. Nobody was accused.';
  }
  if (!votes.length) tieNote = 'Nobody voted.';
  const c = person(room, room.culpritId);
  const caught = accused === room.culpritId;
  const scores = room.players.map(p => {
    const s = room.secrets[p.id]; let points = 0; const notes: string[] = [];
    const add = (n: number, why: string) => { points += n; notes.push(`+${n} ${why}`); };
    if (s.role !== 'culprit' && s.vote === room.culpritId) add(3, 'correct accusation');
    if (s.role !== 'culprit' && caught) add(2, 'team caught the thief');
    if (s.role === 'culprit' && !caught) add(6, 'got away with it');
    if (s.role === 'culprit' && votes.some(v => v.target === s.target)) add(2, `framed ${person(room, s.target!).name}`);
    if (s.role === 'insider' && !votes.some(v => v.target === s.target)) add(2, `protected ${person(room, s.target!).name}`);
    if (s.shared) add(Math.min(2, s.shared), 'shared evidence');
    return { playerId: p.id, nick: p.nick, role: s.role, points, notes };
  }).sort((a, b) => b.points - a.points);
  const herring = room.suspects.find(s => s.id !== c.id && !s.vouched);
  room.result = {
    culpritId: c.id, accusedId: accused, caught, tieNote, votes, scores,
    winners: caught ? 'The para wins. The thief is caught!' : 'The thief wins. The chain is gone!',
    story: `${c.name} owed money and saw the almirah left unlocked. At 9:47, while everyone queued for biryani, ${c.name} took the chain, slipped past the open back window, and dumped the empty box behind the club’s carrom board, meaning to pawn the chain in the morning.`,
    chain: [
      `The thread showed the thief wore ${c.colour}.`,
      `The flour print showed ${c.footwear}.`,
      `The chain box smelled of ${c.scent}.`,
      `Only ${c.name} matches all three. Every other suspect misses at least one.`,
      ...(herring ? [`${herring.name} had nobody to vouch for them, but the traces do not all match: a false trail.`] : []),
      'The rooftop loan envelope and the 9:20 runner were red herrings.',
    ],
  };
  room.phase = 'reveal';
  room.endsAt = null;
  system(room, '🎭 The truth is out.', now);
}

const BAD = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'shala', 'harami', 'kutta'];

export type Action = { t: string; [k: string]: unknown };

export function act(room: Room, pid: string, a: Action, now: number, rng: Rng = Math.random) {
  const me = room.players.find(p => p.id === pid) ?? fail('You are not in this room.');
  const host = room.hostId === pid;
  const str = (k: string) => String(a[k] ?? '');
  const other = (k: string) => room.players.find(p => p.id === str(k) && p.id !== pid) ?? fail('Pick another player.');
  const secret = () => room.secrets[pid] ?? fail('No game in progress.');
  const during = (...ph: Phase[]) => { if (!ph.includes(room.phase)) fail('You can’t do that in this phase.'); };
  const spend = () => { const s = secret(); if (s.points < 1) fail('No investigation points left.'); s.points--; };

  switch (a.t) {
    case 'ready': {
      me.ready = !me.ready;
      if (room.phase !== 'lobby' && room.phase !== 'reveal' && room.players.filter(p => p.online).every(p => p.ready)) advance(room, now, rng);
      return;
    }
    case 'settings': {
      during('lobby'); if (!host) fail('Host only.');
      const s = (a.settings ?? {}) as Partial<Settings>;
      const mins = (v: unknown, d: number) => [2, 3, 5, 7, 10].includes(v as number) ? v as number : d;
      const bool = (v: unknown, d: boolean) => typeof v === 'boolean' ? v : d;
      const c = room.settings;
      room.settings = { investigationMin: mins(s.investigationMin, c.investigationMin), discussionMin: mins(s.discussionMin, c.discussionMin), privateChat: bool(s.privateChat, c.privateChat), events: bool(s.events, c.events), filter: bool(s.filter, c.filter) };
      return;
    }
    case 'kick': {
      during('lobby', 'reveal'); if (!host) fail('Host only.');
      removePlayer(room, other('to').id); return;
    }
    case 'start': startGame(room, pid, now, rng); return;
    case 'skip': if (!host) fail('Host only.'); during('incident', 'investigation', 'discussion', 'voting'); advance(room, now, rng); return;
    case 'rematch': {
      during('reveal'); if (!host) fail('Only the host can start a rematch.');
      room.phase = 'lobby'; room.endsAt = null; room.result = undefined; room.secrets = {}; room.suspects = []; room.culpritId = ''; room.messages = []; room.publicClues = [];
      room.players = room.players.filter(p => p.online);
      room.players.forEach(p => { p.ready = false; p.suspectId = undefined; });
      return;
    }
    case 'inspect': {
      during('investigation');
      const loc = str('location'); const clue = locationClue(room, loc);
      if (secret().inspected.includes(loc)) fail('You already searched there.');
      spend(); secret().inspected.push(loc); give(secret(), clue); return;
    }
    case 'question': {
      during('investigation');
      const sus = person(room, str('suspect'));
      if (sus.id === me.suspectId) fail('That is you.');
      if (secret().clues.some(c => c.id === `q-${sus.id}`)) fail('You already questioned them.');
      spend(); give(secret(), { id: `q-${sus.id}`, source: 'Questioning', title: `${sus.name}’s alibi`, text: `${sus.name} says: “${sus.alibi}”` });
      if (sus.isPlayer) system(room, `❓ ${me.nick} questioned you.`, now, room.players.find(p => p.suspectId === sus.id)!.id);
      return;
    }
    case 'challenge': {
      during('investigation');
      const sus = person(room, str('suspect'));
      if (!secret().clues.some(c => c.id === `q-${sus.id}`)) fail('Question them first.');
      if (secret().clues.some(c => c.id === `a-${sus.id}`)) fail('Already checked.');
      spend(); give(secret(), { id: `a-${sus.id}`, source: 'Alibi check', title: `Checking ${sus.name}`, text: sus.vouched ? `Two guests back up ${sus.name}’s story.` : `Nobody remembers seeing ${sus.name} there. Suspicious, but not proof.` });
      return;
    }
    case 'check': {
      during('investigation', 'discussion');
      const s = secret(); if (s.role !== 'detective') fail('Detective only.'); if (s.checked) fail('You already used your check.');
      const t = other('to'); const c = charOf(room, t.id); s.checked = true;
      give(s, { id: `d-${t.id}`, source: 'Detective check', title: `Checked ${c.name}`, text: `${c.name} (${t.nick}) is wearing ${c.footwear} and smells of ${c.scent}.` });
      system(room, '🕵️ The Detective is looking at you closely...', now, t.id); return;
    }
    case 'trade': {
      during('investigation', 'discussion');
      const s = secret(); if (s.role !== 'informant') fail('Informant only.'); if (s.traded) fail('You already made your deal.');
      const t = other('to'); const theirs = room.secrets[t.id].clues.filter(c => c.id !== 'k-truth' && !s.clues.some(m => m.id === c.id));
      if (!theirs.length) fail('They have nothing new for you yet.');
      s.traded = true; const got = pick(theirs, rng); give(s, { ...got, sharedBy: t.nick });
      system(room, `🤝 ${me.nick} (Informant) got hold of your clue “${got.title}”.`, now, t.id); return;
    }
    case 'rumour': {
      during('investigation', 'discussion');
      const s = secret(); if (s.role !== 'culprit') fail('Not available.'); if (s.rumoured) fail('One rumour only.');
      const sus = person(room, str('suspect')); s.rumoured = true;
      system(room, `🗣️ Anonymous gossip: “I saw ${sus.name} near that window...”`, now); return;
    }
    case 'share': {
      during('investigation', 'discussion');
      const s = secret(); const clue = s.clues.find(c => c.id === str('clue')) ?? fail('You don’t have that clue.');
      if (clue.id === 'k-truth') fail('Sharing your own confession is a bad idea.');
      const copy = { ...clue, sharedBy: me.nick };
      if (a.to) {
        const t = other('to');
        if (!room.settings.privateChat && !s.allies.includes(t.id)) fail('Make an alliance first.');
        give(room.secrets[t.id], copy); system(room, `📎 ${me.nick} privately gave you “${clue.title}”.`, now, t.id);
        system(room, `📎 You gave ${t.nick} “${clue.title}”.`, now, pid);
      } else {
        if (room.publicClues.some(c => c.id === clue.id)) fail('Already public.');
        room.publicClues.push(copy); s.shared++; system(room, `📌 ${me.nick} put “${clue.title}” on the public board.`, now);
      }
      return;
    }
    case 'ally': {
      during('investigation', 'discussion');
      const t = other('to'); const s = secret(); const them = room.secrets[t.id];
      if (s.allies.includes(t.id)) fail('Already allies.');
      if (s.requests.includes(t.id)) {
        s.requests = s.requests.filter(x => x !== t.id); s.allies.push(t.id); them.allies.push(pid);
        system(room, `🤫 You and ${me.nick} are now secret allies.`, now, t.id); system(room, `🤫 You and ${t.nick} are now secret allies.`, now, pid);
      } else {
        if (them.requests.includes(pid)) fail('Request already sent.');
        them.requests.push(pid); system(room, `🤫 ${me.nick} wants a secret alliance.`, now, t.id);
      }
      return;
    }
    case 'vote': {
      during('voting'); const s = secret();
      if (s.vote) fail('Your vote is already locked.');
      const sus = person(room, str('suspect'));
      if (sus.id === me.suspectId) fail('You cannot vote for yourself.');
      s.vote = sus.id;
      if (room.players.filter(p => p.online || room.secrets[p.id].vote).every(p => room.secrets[p.id].vote)) reveal(room, now);
      return;
    }
    case 'chat': {
      let text = str('text').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 240);
      if (!text) return;
      me.chatTimes = me.chatTimes.filter(t => now - t < 6000);
      if (me.chatTimes.length >= 5) fail('Slow down a little.');
      if (text === me.lastText && me.chatTimes.length) fail('You just said that.');
      let to: string | undefined;
      if (a.to) {
        const t = other('to');
        const allied = room.secrets[pid]?.allies.includes(t.id);
        if (!room.settings.privateChat && !allied) fail('Private messages are off.');
        to = t.id;
      }
      if (room.settings.filter) for (const w of BAD) text = text.replace(new RegExp(`\\b${w}\\b`, 'gi'), '***');
      me.chatTimes.push(now); me.lastText = text;
      room.messages.push({ id: room.nextId++, at: now, from: pid, name: me.nick, text, channel: to ? 'private' : 'public', to, reactions: {} });
      if (room.messages.length > 300) room.messages.splice(0, room.messages.length - 300);
      return;
    }
    case 'react': {
      const m = room.messages.find(x => x.id === a.id && canSee(x, pid)) ?? fail('Message not found.');
      const e = str('emoji'); if (!['😂', '🤨', '😱', '👍', '🔥'].includes(e)) fail('Unknown emoji.');
      const list = m.reactions[e] ?? [];
      m.reactions[e] = list.includes(pid) ? list.filter(x => x !== pid) : [...list, pid];
      return;
    }
    case 'report': {
      const t = other('to');
      if (room.reports.some(r => r.by === pid && r.against === t.id)) fail('Already reported.');
      room.reports.push({ by: pid, against: t.id, at: now, recent: room.messages.filter(m => m.from === t.id && canSee(m, pid)).slice(-10).map(m => m.text) });
      system(room, `Report about ${t.nick} recorded.`, now, pid); return;
    }
    default: fail('Unknown action.');
  }
}

function canSee(m: Message, pid: string) {
  if (m.channel === 'private') return m.from === pid || m.to === pid;
  return !m.to || m.to === pid;
}

const ROLE_TEXT: Record<Role, [string, string]> = {
  culprit: ['The Culprit', 'You took the chain. Lie well. You can spread one anonymous rumour.'],
  detective: ['The Detective', 'Check one player’s shoes and scent. Your vote breaks ties.'],
  witness: ['The Witness', 'You saw something at the window. Decide when to reveal it.'],
  insider: ['The Insider', 'You know someone who is innocent, and you want to protect them.'],
  informant: ['The Informant', 'Once per game, quietly get one clue from another player.'],
  innocent: ['The Innocent', 'You have an alibi and one observation. Help find the truth.'],
};

/** The only data that ever leaves the server, built per player. */
export function viewFor(room: Room, pid: string, now: number): View {
  const s = room.secrets[pid];
  const meP = room.players.find(p => p.id === pid);
  const view: View = {
    code: room.code, phase: room.phase, endsAt: room.endsAt, now, you: pid, settings: room.settings,
    players: room.players.map(p => ({ id: p.id, nick: p.nick, avatar: p.avatar, host: p.id === room.hostId, ready: p.ready, online: p.online, suspectId: p.suspectId })),
    suspects: room.suspects.map(x => ({ id: x.id, name: x.name, bio: x.bio, colour: x.colour, isPlayer: x.isPlayer })),
    messages: room.messages.filter(m => canSee(m, pid)).slice(-150),
    publicClues: room.publicClues,
    votedCount: Object.values(room.secrets).filter(x => x.vote).length,
    result: room.phase === 'reveal' ? room.result : undefined,
  };
  if (s && meP?.suspectId) {
    const c = person(room, meP.suspectId);
    const [roleName, brief] = ROLE_TEXT[s.role];
    const target = s.target ? person(room, s.target).name : '';
    view.mine = {
      role: s.role, roleName, brief,
      objective: s.role === 'culprit' ? `Escape. Bonus if anyone votes for ${target}.` : s.role === 'insider' ? `Catch the thief. Bonus if nobody votes for ${target}.` : 'Vote for the real thief.',
      alibi: `You are wearing ${c.colour} and ${c.footwear}, and smell of ${c.scent}. Your story: “${c.alibi}”`,
      points: s.points, clues: s.clues, checked: s.checked, traded: s.traded, rumoured: s.rumoured, inspected: s.inspected, allies: s.allies, allyRequests: s.requests, vote: s.vote,
    };
  }
  return view;
}
export { INCIDENT };
