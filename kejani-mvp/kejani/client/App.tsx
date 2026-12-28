import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AVATARS, QUICK, LOCATIONS, type View, type Clue, type Message, type Settings } from '../shared/types';

type Send = (m: Record<string, unknown>) => void;
const store = {
  get(k: string, s: 'local' | 'session' = 'local') { try { return (s === 'local' ? localStorage : sessionStorage).getItem(k); } catch { return null; } },
  set(k: string, v: string, s: 'local' | 'session' = 'local') { try { (s === 'local' ? localStorage : sessionStorage).setItem(k, v); } catch { /* private mode */ } },
  del(k: string, s: 'local' | 'session' = 'local') { try { (s === 'local' ? localStorage : sessionStorage).removeItem(k); } catch { /* private mode */ } },
};
type Seat = { code: string; token: string; nick: string };
const readSeat = (s: 'local' | 'session'): Seat | null => { try { return JSON.parse(store.get('kj-seat', s) ?? 'null'); } catch { return null; } };

function useGame() {
  const [view, setView] = useState<View | null>(null);
  const [online, setOnline] = useState(0);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const offset = useRef(0);
  const nick = useRef('');
  const home = () => { store.del('kj-seat', 'session'); store.del('kj-seat'); setView(null); history.replaceState(null, '', '/'); };

  useEffect(() => {
    let stop = false, timer = 0;
    const open = () => {
      const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      ws.current = sock;
      sock.onopen = () => {
        setConnected(true);
        const seat = readSeat('session');
        const invited = new URLSearchParams(location.search).get('room')?.toUpperCase();
        if (seat && (!invited || invited === seat.code)) { nick.current = seat.nick; sock.send(JSON.stringify({ t: 'resume', code: seat.code, token: seat.token })); }
      };
      sock.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.t === 'hello') setOnline(m.online + 1);
        if (m.t === 'joined') {
          const seat = JSON.stringify({ code: m.code, token: m.token, nick: nick.current });
          store.set('kj-seat', seat, 'session'); store.set('kj-seat', seat);
          history.replaceState(null, '', `/?room=${m.code}`); setError('');
        }
        if (m.t === 'state') { offset.current = m.view.now - Date.now(); setView(m.view); }
        if (m.t === 'error') { setError(m.message); if (m.fatal && /seat|No room/.test(m.message)) { store.del('kj-seat', 'session'); setView(null); } }
        if (m.t === 'kicked') { home(); setError('The host removed you from the room.'); }
        if (m.t === 'replaced') { stop = true; setView(null); setError('This seat was opened in another tab. Reload to take it back.'); sock.close(); }
      };
      sock.onclose = () => { setConnected(false); if (!stop) timer = window.setTimeout(open, 1200); };
    };
    open();
    return () => { stop = true; clearTimeout(timer); ws.current?.close(); };
  }, []);
  useEffect(() => { if (!error) return; const t = setTimeout(() => setError(''), 5000); return () => clearTimeout(t); }, [error]);

  const send: Send = useCallback(m => {
    if (ws.current?.readyState === WebSocket.OPEN) { if (typeof m.nick === 'string') nick.current = m.nick; ws.current.send(JSON.stringify(m)); }
    else setError('Reconnecting, try again in a moment.');
  }, []);
  const leave = () => { send({ t: 'leave' }); home(); setTimeout(() => ws.current?.close(), 100); };
  return { view, online, error, connected, send, leave, offset };
}

function Skyline() {
  const windows = Array.from({ length: 70 }, (_, i) => ({ x: (i * 137) % 790 + 5, y: 95 + (i * 53) % 80, on: i % 3 === 0 }));
  return (
    <svg className="skyline" viewBox="0 0 800 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="660" cy="45" r="22" fill="#f4d9a0" opacity=".85" />
      <path fill="#151b30" d="M0 220V110h70V80h60v45h50V70h90v60h55V95h80v35h45V60h75v75h60V88h90v40h55V75h70v145z" />
      {windows.map((w, i) => <rect key={i} x={w.x} y={w.y + 20} width="6" height="9" fill={w.on ? '#f0a63a' : '#262d47'} />)}
      <path fill="#0c0f18" d="M0 220v-40h180v-15h90v15h200l15-22h80l15 22h220v40z" />
      <path stroke="#05070c" fill="none" d="M0 120q200 35 400 0t400 10M0 135q220 30 430-5t370 12" />
      <g stroke="#090b12" strokeWidth="4"><path d="M120 220v-90M700 220v-100" /></g>
      <circle className="lamp" cx="120" cy="128" r="6" fill="#ffc15e" /><circle className="lamp" cx="700" cy="118" r="6" fill="#ffc15e" />
    </svg>
  );
}

function AvatarPick({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return <div className="avatars" role="group" aria-label="Choose an avatar">{AVATARS.map((a, i) => <button type="button" key={a} aria-pressed={i === value} className={i === value ? 'on' : ''} onClick={() => onChange(i)}>{a}</button>)}</div>;
}

function Landing({ send, online }: { send: Send; online: number }) {
  const invited = new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '';
  const [nick, setNick] = useState(store.get('kj-nick') ?? '');
  const [avatar, setAvatar] = useState(Number(store.get('kj-avatar') ?? 0));
  const [code, setCode] = useState(invited);
  const [help, setHelp] = useState(false);
  const saved = readSeat('local');
  const go = (t: 'create' | 'join') => { store.set('kj-nick', nick); store.set('kj-avatar', String(avatar)); send({ t, nick, avatar, code }); };
  return (
    <main className="landing">
      <header>
        <h1>KE JANI<span>?</span></h1>
        <p className="bn">কে জানে?</p>
        <p className="tag">Everyone knows something. Nobody knows everything.</p>
        <p className="muted">{online} online now</p>
      </header>
      <section className="card">
        <h2>{invited ? `You’re invited to room ${invited}` : 'Enter the para'}</h2>
        <label>Nickname<input value={nick} maxLength={18} onChange={e => setNick(e.target.value)} placeholder="e.g. Chotu" /></label>
        <AvatarPick value={avatar} onChange={setAvatar} />
        <form className="row" onSubmit={e => { e.preventDefault(); go('join'); }}>
          <input aria-label="Room code" className="code" value={code} maxLength={6} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="ROOM CODE" />
          <button className="primary" disabled={code.length !== 6}>Join Room</button>
        </form>
        {!invited && <button className="wide" onClick={() => go('create')}>Create Room</button>}
        {saved && <button className="wide ghost" onClick={() => send({ t: 'resume', code: saved.code, token: saved.token, nick: saved.nick })}>Return to room {saved.code} as {saved.nick}</button>}
        <button className="wide ghost" onClick={() => setHelp(!help)}>How to Play</button>
        {help && <ol className="help">
          <li>2–10 players. The host creates a room and shares the link.</li>
          <li>You become a suspect with a secret role. With 4 or more players, one of you is the thief.</li>
          <li>Spend points to search places, question suspects and check alibis.</li>
          <li>The thief left three traces: clothing colour, footwear, scent. Find who matches all three.</li>
          <li>Talk, share, bargain or bluff. Chat can lie. Clue cards are always real, though some mislead.</li>
          <li>Vote. Catch the thief, or get away with it.</li>
        </ol>}
      </section>
      <Skyline />
    </main>
  );
}

function Countdown({ endsAt, offset }: { endsAt: number | null; offset: React.MutableRefObject<number> }) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set(x => x + 1), 500); return () => clearInterval(t); }, []);
  if (!endsAt) return null;
  const s = Math.max(0, Math.ceil((endsAt - Date.now() - offset.current) / 1000));
  return <span className={'timer' + (s <= 15 ? ' hot' : '')}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>;
}

function Lobby({ v, send }: { v: View; send: Send }) {
  const [copied, setCopied] = useState('');
  const link = `${location.origin}/?room=${v.code}`;
  const host = v.players.find(p => p.id === v.you)?.host ?? false;
  const me = v.players.find(p => p.id === v.you)!;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied('Link copied'); }
    catch { const el = document.getElementById('invite') as HTMLInputElement; el.select(); setCopied(document.execCommand('copy') ? 'Link copied' : 'Select the link and copy it'); }
  };
  const set = (k: keyof Settings, val: unknown) => send({ t: 'settings', settings: { [k]: val } });
  const waiting = v.players.filter(p => !p.host && !p.ready).length;
  return (
    <div className="lobby">
      <section className="card">
        <p className="muted">Room code</p>
        <div className="bigcode">{v.code}</div>
        <div className="row"><input id="invite" readOnly value={link} aria-label="Invitation link" /><button onClick={copy}>Copy link</button></div>
        <p className="muted" role="status">{copied}</p>
        <h3>Players ({v.players.length}/10)</h3>
        <ul className="plist">{v.players.map(p => <li key={p.id} className={p.online ? '' : 'off'}>
          <span className="av">{AVATARS[p.avatar]}</span>
          <span className="grow">{p.nick}{p.id === v.you && ' (you)'}{p.host && <em> host</em>}</span>
          <span className={p.ready || p.host ? 'ok' : 'muted'}>{!p.online ? 'offline' : p.host ? 'hosting' : p.ready ? 'ready' : 'not ready'}</span>
          {host && p.id !== v.you && <button className="small" onClick={() => send({ t: 'kick', to: p.id })}>Remove</button>}
        </li>)}</ul>
        {host
          ? <button className="primary wide" disabled={v.players.length < 2 || waiting > 0} onClick={() => send({ t: 'start' })}>{v.players.length < 2 ? 'Waiting for a second player' : waiting ? `Waiting for ${waiting} to be ready` : 'Start Game'}</button>
          : <button className="primary wide" onClick={() => send({ t: 'ready' })}>{me.ready ? 'Not ready' : 'I’m ready'}</button>}
      </section>
      <section className="card">
        <h2>Case 01: The Missing Gold Chain</h2>
        <p>A gold chain disappears during a neighbourhood wedding. Everyone claims they were busy eating biryani.</p>
        <p className="muted">{v.players.length >= 4 ? 'The thief will be one of you.' : 'With 2–3 players you solve it together. From 4 players, one of you is the thief.'} Best with 5–8.</p>
        <h3>Settings {!host && <small className="muted">(host controls)</small>}</h3>
        {([['investigationMin', 'Investigation'], ['discussionMin', 'Discussion']] as const).map(([k, l]) => <label key={k} className="setting">{l}
          <select disabled={!host} value={v.settings[k]} onChange={e => set(k, Number(e.target.value))}>{[2, 3, 5, 7, 10].map(n => <option key={n} value={n}>{n} min</option>)}</select></label>)}
        {([['privateChat', 'Private messages'], ['events', 'Random event'], ['filter', 'Profanity filter']] as const).map(([k, l]) => <label key={k} className="setting">{l}
          <input type="checkbox" disabled={!host} checked={v.settings[k]} onChange={e => set(k, e.target.checked)} /></label>)}
      </section>
    </div>
  );
}

type Board = { pins: string[]; theory: string; links: [string, string][] };
function Evidence({ v, send }: { v: View; send: Send }) {
  const key = `kj-board-${v.code}-${v.you}`;
  const [board, setBoard] = useState<Board>(() => { try { return JSON.parse(store.get(key, 'session') ?? '') as Board; } catch { return { pins: [], theory: '', links: [] }; } });
  useEffect(() => store.set(key, JSON.stringify(board), 'session'), [board, key]);
  const [sel, setSel] = useState<string | null>(null);
  const mine = v.mine?.clues ?? [];
  const pub = v.publicClues.filter(c => !mine.some(m => m.id === c.id));
  const all = [...mine, ...pub].sort((a, b) => Number(board.pins.includes(b.id)) - Number(board.pins.includes(a.id)));
  const title = (id: string) => all.find(c => c.id === id)?.title;
  const canShare = (v.phase === 'investigation' || v.phase === 'discussion') && !!v.mine;
  const connect = (id: string) => {
    if (!sel) return setSel(id);
    if (sel !== id && !board.links.some(([a, b]) => (a === sel && b === id) || (a === id && b === sel))) setBoard({ ...board, links: [...board.links, [sel, id]] });
    setSel(null);
  };
  const card = (c: Clue) => {
    const isPublic = v.publicClues.some(p => p.id === c.id);
    return <details key={c.id} className={'clue' + (board.pins.includes(c.id) ? ' pinned' : '')}>
      <summary><small>{c.source}{isPublic ? ' · public' : ' · only you'}{c.sharedBy && ` · from ${c.sharedBy}`}</small>{c.title}</summary>
      <p>{c.text}</p>
      <div className="row wrap">
        <button className="small" onClick={() => setBoard({ ...board, pins: board.pins.includes(c.id) ? board.pins.filter(x => x !== c.id) : [...board.pins, c.id] })}>{board.pins.includes(c.id) ? 'Unpin' : 'Pin'}</button>
        <button className="small" onClick={() => connect(c.id)}>{sel === c.id ? 'Cancel link' : sel ? 'Link to this' : 'Connect'}</button>
        {canShare && !isPublic && c.id !== 'k-truth' && <>
          <button className="small" onClick={() => send({ t: 'share', clue: c.id })}>Share with all</button>
          <select aria-label="Share privately" value="" onChange={e => send({ t: 'share', clue: c.id, to: e.target.value })}>
            <option value="" disabled>Give to…</option>
            {v.players.filter(p => p.id !== v.you && (v.settings.privateChat || v.mine!.allies.includes(p.id))).map(p => <option key={p.id} value={p.id}>{p.nick}</option>)}
          </select></>}
      </div>
    </details>;
  };
  return <div>
    <div className="clues">{all.map(card)}</div>
    {board.links.length > 0 && <><h3>Connections</h3><ul className="links">{board.links.map(([a, b], i) => title(a) && title(b) && <li key={i}><span>{title(a)} <b>⟷</b> {title(b)}</span><button className="small" onClick={() => setBoard({ ...board, links: board.links.filter((_, j) => j !== i) })}>✕</button></li>)}</ul></>}
    <h3>My theory</h3>
    <textarea aria-label="My theory" rows={3} value={board.theory} onChange={e => setBoard({ ...board, theory: e.target.value })} placeholder="Only you can see this." />
  </div>;
}

function Chat({ v, send, muted, setMuted }: { v: View; send: Send; muted: string[]; setMuted: (m: string[]) => void }) {
  const [text, setText] = useState('');
  const [to, setTo] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const shown = v.messages.filter(m => !muted.includes(m.from));
  const last = shown[shown.length - 1]?.id;
  useEffect(() => { const box = end.current?.parentElement; if (box) box.scrollTop = box.scrollHeight; }, [last]);
  const allies = v.mine?.allies ?? [];
  const others = v.players.filter(p => p.id !== v.you && (v.settings.privateChat || allies.includes(p.id)));
  const target = others.some(p => p.id === to) ? to : '';
  const say = (t: string) => { if (t.trim()) send({ t: 'chat', text: t, to: target || undefined }); };
  const name = (id?: string) => v.players.find(p => p.id === id)?.nick ?? '?';
  const msg = (m: Message) => <div key={m.id} className={`msg ${m.channel}${m.from === v.you ? ' me' : ''}`}>
    <div className="meta">
      {m.from !== 'system' && <span>{AVATARS[v.players.find(p => p.id === m.from)?.avatar ?? 0]} </span>}
      <b>{m.name}</b>{m.channel === 'private' && <span> → {m.to === v.you ? 'you' : name(m.to)} (private)</span>}
      <time>{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
    </div>
    <div>{m.text}</div>
    {m.from !== 'system' && <div className="reacts">
      {['😂', '🤨', '😱', '👍', '🔥'].map(e => <button key={e} className={m.reactions[e]?.includes(v.you) ? 'on' : m.reactions[e]?.length ? '' : 'idle'} onClick={() => send({ t: 'react', id: m.id, emoji: e })}>{e}{m.reactions[e]?.length || ''}</button>)}
    </div>}
  </div>;
  return <div className="chat">
    <div className="log" aria-live="polite">{shown.map(msg)}<div ref={end} /></div>
    <div className="quick">{QUICK.map(q => <button key={q} onClick={() => say(q)}>{q}</button>)}</div>
    <select aria-label="Send to" value={target} onChange={e => setTo(e.target.value)}>
      <option value="">To everyone</option>{others.map(p => <option key={p.id} value={p.id}>Privately to {p.nick}</option>)}
    </select>
    <form className="row" onSubmit={e => { e.preventDefault(); say(text); setText(''); }}>
      <input aria-label="Message" value={text} maxLength={240} onChange={e => setText(e.target.value)} placeholder="Bolo ki janen…" />
      <button className="primary">Send</button>
    </form>
    <details className="mod"><summary>Mute or report</summary>{v.players.filter(p => p.id !== v.you).map(p => <div key={p.id} className="row">
      <span className="grow">{p.nick}</span>
      <button className="small" onClick={() => setMuted(muted.includes(p.id) ? muted.filter(x => x !== p.id) : [...muted, p.id])}>{muted.includes(p.id) ? 'Unmute' : 'Mute'}</button>
      <button className="small" onClick={() => send({ t: 'report', to: p.id })}>Report</button>
    </div>)}</details>
  </div>;
}

function Investigate({ v, send }: { v: View; send: Send }) {
  const m = v.mine!;
  const me = v.players.find(p => p.id === v.you)!;
  const open = v.phase === 'investigation';
  const playerOf = (sid: string) => v.players.find(p => p.suspectId === sid);
  return <div>
    {open ? <p><b>{m.points}</b> investigation point{m.points === 1 ? '' : 's'} left. Each search or question costs 1.</p>
      : <p className="muted">{v.phase === 'incident' ? 'Read your role. Investigation starts soon.' : 'Searching is over. Talk it out.'}</p>}
    <div className="map">{LOCATIONS.map(l => <button key={l.id} disabled={!open || !m.points || m.inspected.includes(l.id)} onClick={() => send({ t: 'inspect', location: l.id })}>
      <span className="ico">{l.icon}</span>{l.name}<small className="bn">{m.inspected.includes(l.id) ? 'searched ✓' : l.bn}</small></button>)}</div>
    <h3>Suspects</h3>
    <ul className="suspects">{v.suspects.map(s => {
      const p = playerOf(s.id); const asked = m.clues.some(c => c.id === `q-${s.id}`); const checked = m.clues.some(c => c.id === `a-${s.id}`);
      const self = s.id === me.suspectId; const talk = p && !self && (v.phase === 'investigation' || v.phase === 'discussion');
      return <li key={s.id}>
        <div className="grow"><b>{s.name}</b> {p ? <span className="tagp">{AVATARS[p.avatar]} {p.nick}</span> : <span className="muted">(not played)</span>}
          <small>{s.bio} · wearing <span className={'swatch ' + s.colour} /> {s.colour}</small></div>
        <div className="row wrap">
          {open && !self && !asked && <button className="small" disabled={!m.points} onClick={() => send({ t: 'question', suspect: s.id })}>Question</button>}
          {open && !self && asked && !checked && <button className="small" disabled={!m.points} onClick={() => send({ t: 'challenge', suspect: s.id })}>Challenge alibi</button>}
          {talk && !m.allies.includes(p.id) && <button className="small" onClick={() => send({ t: 'ally', to: p.id })}>{m.allyRequests.includes(p.id) ? 'Accept alliance' : 'Ally'}</button>}
          {talk && m.allies.includes(p.id) && <span className="ok">ally</span>}
          {talk && m.role === 'detective' && !m.checked && <button className="small gold" onClick={() => send({ t: 'check', to: p.id })}>Detective check</button>}
          {talk && m.role === 'informant' && !m.traded && <button className="small gold" onClick={() => send({ t: 'trade', to: p.id })}>Get a clue</button>}
          {!self && m.role === 'culprit' && !m.rumoured && (v.phase === 'investigation' || v.phase === 'discussion') && <button className="small bad" onClick={() => send({ t: 'rumour', suspect: s.id })}>Plant rumour</button>}
        </div>
      </li>;
    })}</ul>
  </div>;
}

function Voting({ v, send }: { v: View; send: Send }) {
  const [choice, setChoice] = useState('');
  const me = v.players.find(p => p.id === v.you)!;
  const voted = v.mine?.vote;
  return <div>
    <h2>Who took the chain?</h2>
    <p className="muted">{v.votedCount} of {v.players.length} votes locked in.</p>
    <div className="vote">{v.suspects.filter(s => s.id !== me.suspectId).map(s => {
      const p = v.players.find(x => x.suspectId === s.id);
      return <button key={s.id} disabled={!!voted} aria-pressed={(voted ?? choice) === s.id} className={(voted ?? choice) === s.id ? 'on' : ''} onClick={() => setChoice(s.id)}>
        <span className="ico">{p ? AVATARS[p.avatar] : '👤'}</span><b>{s.name}</b><small>{p ? p.nick : 'not played'}</small></button>;
    })}</div>
    <button className="primary wide" disabled={!!voted || !choice} onClick={() => send({ t: 'vote', suspect: choice })}>{voted ? 'Vote locked' : 'Lock my vote'}</button>
  </div>;
}

function Results({ v, send }: { v: View; send: Send }) {
  const r = v.result!;
  const sus = (id: string) => v.suspects.find(s => s.id === id)?.name ?? '?';
  const nick = (id: string) => v.players.find(p => p.id === id)?.nick ?? 'left';
  const who = v.players.find(p => p.suspectId === r.culpritId);
  const host = v.players.find(p => p.id === v.you)?.host;
  const tally = [...new Set(r.votes.map(x => x.target))].map(t => ({ t, voters: r.votes.filter(x => x.target === t) })).sort((a, b) => b.voters.length - a.voters.length);
  return <div className="results">
    <div className="reveal">
      <p className="muted">The thief was…</p>
      <h2>{sus(r.culpritId)}</h2>
      <p>{who ? `played by ${who.nick}` : 'a suspect nobody was playing'}</p>
      <p className={r.caught ? 'ok big' : 'badtext big'}>{r.winners}</p>
    </div>
    <h3>What happened, and why</h3><p>{r.story}</p>
    <h3>Evidence trail</h3><ol>{r.chain.map(c => <li key={c}>{c}</li>)}</ol>
    <h3>Votes</h3>
    {tally.map(x => <p key={x.t}><b>{sus(x.t)}</b>: {x.voters.length} ({x.voters.map(y => nick(y.voter)).join(', ')})</p>)}
    {r.tieNote && <p>{r.tieNote}</p>}
    <h3>Scores</h3>
    <ul className="plist">{r.scores.map(s => <li key={s.playerId}><span className="grow"><b>{s.nick}</b> <em>{s.role}</em><small>{s.notes.join(' · ') || 'no points this time'}</small></span><b className="pts">{s.points}</b></li>)}</ul>
    {host ? <button className="primary wide" onClick={() => send({ t: 'rematch' })}>Rematch</button> : <p className="muted">Waiting for the host to start a rematch.</p>}
  </div>;
}

const PHASES = { lobby: 'Lobby', incident: 'The Incident', investigation: 'Investigation', discussion: 'Open Discussion', voting: 'Voting', reveal: 'The Reveal' };

function Game({ v, send, offset }: { v: View; send: Send; offset: React.MutableRefObject<number> }) {
  const [tab, setTab] = useState<'main' | 'evidence'>('main');
  const [chat, setChat] = useState(false);
  const [muted, setMuted] = useState<string[]>([]);
  const [seen, setSeen] = useState(0);
  const last = v.messages[v.messages.length - 1]?.id ?? 0;
  useEffect(() => { if (chat) setSeen(last); }, [chat, last]);
  const me = v.players.find(p => p.id === v.you)!;
  const m = v.mine;
  const unread = v.messages.filter(x => x.id > seen && x.from !== v.you).length;
  const inPlay = v.phase !== 'reveal';
  return <div className="game">
    <div className="phasebar">
      <b>{PHASES[v.phase]}</b><Countdown endsAt={v.endsAt} offset={offset} />
      {inPlay && v.phase !== 'voting' && <button className="small" onClick={() => send({ t: 'ready' })}>{me.ready ? 'Waiting ✓' : 'I’m done'}</button>}
      {inPlay && me.host && <button className="small" onClick={() => send({ t: 'skip' })}>Next phase</button>}
    </div>
    <aside className="players">
      {v.players.map(p => <div key={p.id} className={p.online ? '' : 'off'}><span className="av">{AVATARS[p.avatar]}</span><span><b>{p.nick}</b><small>{v.suspects.find(s => s.id === p.suspectId)?.name}{p.ready ? ' · done' : ''}{!p.online ? ' · offline' : ''}</small></span></div>)}
    </aside>
    <main>
      {v.phase === 'reveal' ? <Results v={v} send={send} /> : <>
        {m && <details className={'role ' + m.role} open={v.phase === 'incident'}>
          <summary><span className="muted">Your secret role</span> <b>{m.roleName}</b></summary>
          <p>{m.brief}</p><p><b>Objective:</b> {m.objective}</p><p>{m.alibi}</p>
        </details>}
        {v.phase === 'incident' && <section className="incident"><h2>The Missing Gold Chain</h2>
          <p><b>Where:</b> Shantibag Lane, the Chowdhury family’s wedding house<br /><b>When:</b> Last night, 9:40–9:55 PM, while the biryani was being served</p>
          <p>The bride’s gold chain vanished from the steel almirah. Everyone claims they were busy eating biryani. Someone is lying.</p>
          <p><b>Goal:</b> find the thief’s three traces, work out who matches all three, and vote.</p></section>}
        {v.phase === 'voting' ? <Voting v={v} send={send} /> : null}
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'main'} onClick={() => setTab('main')}>Investigate</button>
          <button role="tab" aria-selected={tab === 'evidence'} onClick={() => setTab('evidence')}>Evidence Board ({new Set([...(m?.clues ?? []), ...v.publicClues].map(c => c.id)).size})</button>
        </div>
        <div hidden={tab !== 'main'}>{m && <Investigate v={v} send={send} />}</div>
        <div hidden={tab !== 'evidence'}><Evidence v={v} send={send} /></div>
      </>}
    </main>
    <section className={'chatpane' + (chat ? ' open' : '')}>
      <button className="chattoggle" aria-expanded={chat} onClick={() => setChat(!chat)}>💬 Chat {chat ? '▾' : '▴'}{!chat && unread > 0 && <span className="badge">{unread}</span>}</button>
      <Chat v={v} send={send} muted={muted} setMuted={setMuted} />
    </section>
  </div>;
}

function App() {
  const { view, online, error, connected, send, leave, offset } = useGame();
  return <>
    {view && <nav><span className="logo">KE JANI?</span><span className="muted">Room {view.code}</span><button className="small" onClick={leave}>Leave</button></nav>}
    {!connected && <div className="banner">Connecting…</div>}
    {error && <div className="toast" role="alert">{error}</div>}
    {!view ? <Landing send={send} online={online} /> : view.phase === 'lobby' ? <Lobby v={view} send={send} /> : <Game v={view} send={send} offset={offset} />}
  </>;
}
createRoot(document.getElementById('root')!).render(<App />);
