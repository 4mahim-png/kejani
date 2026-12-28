import http from 'node:http';
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { createRoom, addPlayer, removePlayer, act, tick, viewFor, GameError, type Room } from './game';

const PORT = Number(process.env.PORT ?? 3000);
const DATA = process.env.DATA_FILE ?? path.join(__dirname, '..', 'rooms.json');
const PUBLIC = path.join(__dirname, 'public');
const rng = () => randomInt(0, 2 ** 32) / 2 ** 32;
const rooms = new Map<string, Room>();
const socks = new Map<WebSocket, { code: string; pid: string }>();

try { if (existsSync(DATA)) for (const r of JSON.parse(readFileSync(DATA, 'utf8')) as Room[]) { r.players.forEach(p => { p.online = false; p.lastSeen = Date.now(); }); rooms.set(r.code, r); } }
catch (e) { console.error('Could not restore rooms:', e); }
let dirty = false;
function save() { if (!dirty) return; dirty = false; writeFileSync(DATA + '.tmp', JSON.stringify([...rooms.values()])); renameSync(DATA + '.tmp', DATA); }

const FILES: Record<string, [string, string]> = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };
const server = http.createServer((req, res) => {
  const url = (req.url ?? '/').split('?')[0];
  const f = FILES[url];
  if (!f) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': f[1] + '; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
  res.end(readFileSync(path.join(PUBLIC, f[0])));
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
const send = (ws: WebSocket, m: unknown) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
function broadcast(room: Room) {
  dirty = true; room.touched = Date.now();
  for (const [ws, s] of socks) {
    if (s.code !== room.code) continue;
    if (!room.players.some(p => p.id === s.pid)) { send(ws, { t: 'kicked' }); socks.delete(ws); continue; }
    send(ws, { t: 'state', view: viewFor(room, s.pid, Date.now()) });
  }
}
const onlineCount = () => socks.size;
function code() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c: string; do c = Array.from({ length: 6 }, () => A[randomInt(A.length)]).join(''); while (rooms.has(c));
  return c;
}

const hits = new Map<string, number[]>();
function limited(key: string, max: number, ms: number) {
  const now = Date.now(); const list = (hits.get(key) ?? []).filter(t => now - t < ms);
  list.push(now); hits.set(key, list); return list.length > max;
}

wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
  // TRUST_PROXY=1 behind a host's proxy, otherwise the header is ignored (it can be faked).
  const ip = (process.env.TRUST_PROXY && String(req.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim()) || req.socket.remoteAddress || '?';
  const conn = randomBytes(6).toString('hex');
  send(ws, { t: 'hello', online: onlineCount() });
  ws.on('message', (raw: Buffer) => {
    let room: Room | undefined;
    try {
      if (limited('c' + conn, 30, 5000)) throw new GameError('Too many requests.');
      const m = JSON.parse(String(raw));
      if (!m || typeof m.t !== 'string') return;
      if (m.t === 'create' || m.t === 'join' || m.t === 'resume') {
        if (socks.has(ws)) throw new GameError('Already in a room.');
        if (limited('j' + ip, 60, 60_000)) throw new GameError('Too many tries. Wait a minute.');
        const pid = randomBytes(8).toString('hex'), token = randomBytes(24).toString('hex');
        let player;
        if (m.t === 'create') {
          if (rooms.size >= 500) throw new GameError('Server is busy.');
          room = createRoom(code());
          player = addPlayer(room, m.nick, m.avatar, pid, token);
          rooms.set(room.code, room);
        } else {
          room = rooms.get(String(m.code ?? '').toUpperCase().trim());
          if (!room) throw new GameError('No room with that code.');
          if (m.t === 'join') player = addPlayer(room, m.nick, m.avatar, pid, token);
          else {
            player = room.players.find(p => p.token === m.token);
            if (!player) throw new GameError('Your seat in that room is gone.');
            for (const [other, s] of socks) if (s.pid === player.id) { send(other, { t: 'replaced' }); socks.delete(other); }
          }
        }
        player.online = true;
        socks.set(ws, { code: room.code, pid: player.id });
        send(ws, { t: 'joined', code: room.code, token: player.token });
        broadcast(room);
        return;
      }
      const s = socks.get(ws);
      if (!s) throw new GameError('Join a room first.');
      room = rooms.get(s.code);
      if (!room) throw new GameError('Room closed.');
      if (m.t === 'leave') {
        socks.delete(ws);
        if (room.phase === 'lobby' || room.phase === 'reveal') removePlayer(room, s.pid);
        else { const p = room.players.find(p => p.id === s.pid); if (p) p.online = false; }
      } else act(room, s.pid, m, Date.now(), rng);
      broadcast(room);
    } catch (e) {
      if (!(e instanceof GameError)) console.error(e);
      send(ws, { t: 'error', message: e instanceof GameError ? e.message : 'Something went wrong.', fatal: !socks.has(ws) });
    }
  });
  ws.on('close', () => {
    const s = socks.get(ws); socks.delete(ws);
    if (!s) return;
    const room = rooms.get(s.code); const p = room?.players.find(p => p.id === s.pid);
    if (room && p) { p.online = false; p.lastSeen = Date.now(); broadcast(room); }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    let changed = tick(room, now, rng);
    const host = room.players.find(p => p.id === room.hostId);
    if (host && !host.online && now - host.lastSeen > 20_000) {
      const next = room.players.find(p => p.online);
      if (next) { room.hostId = next.id; changed = true; }
    }
    if (changed) broadcast(room);
    if (now - room.touched > 3 * 3600_000 && !room.players.some(p => p.online)) { rooms.delete(room.code); dirty = true; }
  }
  if (hits.size > 5000) hits.clear();
  save();
}, 500);

server.listen(PORT, () => console.log(`KE JANI? running on http://localhost:${PORT}`));
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { dirty = true; save(); process.exit(0); });
