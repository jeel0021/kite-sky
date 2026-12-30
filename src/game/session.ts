// Where the sky comes from: a simulation in this tab, or the online terrace.
import { TERRACES, type Terrace } from './data';
import { addBot, addFlyer, applyInput, createWorld, drainEvents, step, view, type Ev, type Input, type Profile, type View } from './sim';

export type Session = {
  id: string;
  status: 'connecting' | 'live' | 'offline';
  view: View | null;
  send(input: Input): void;
  /** Advance and return what happened since the last call. */
  update(dt: number): Ev[];
  close(): void;
};

export function localSession(terrace: Terrace, profile: Profile, o: { seed: number; bots: number; skill?: number; rival?: Profile }): Session {
  const world = createWorld(terrace, o.seed);
  addFlyer(world, 'me', profile);
  if (o.rival) addFlyer(world, 'rival', o.rival, true, o.skill ?? terrace.skill);
  else for (let i = 0; i < o.bots; i++) addBot(world, o.skill ?? terrace.skill);
  let acc = 0;
  const s: Session = {
    id: 'me', status: 'live', view: view(world),
    send: (input) => applyInput(world, 'me', input),
    update(dt) {
      acc = Math.min(0.25, acc + dt);
      while (acc >= 1 / 60) { step(world, 1 / 60); acc -= 1 / 60; }
      s.view = view(world);
      return drainEvents(world);
    },
    close: () => {},
  };
  return s;
}

export function onlineSession(terrace: number, profile: Profile, secret: string): Session {
  const tab = Math.random().toString(36).slice(2, 10);
  let ws: WebSocket, closed = false, delay = 500, events: Ev[] = [];
  let retry: ReturnType<typeof setTimeout>, heard = 0;
  const s: Session = {
    id: '', status: 'connecting', view: null,
    send(input) { if (ws.readyState === WebSocket.OPEN && s.id) ws.send(JSON.stringify({ type: 'input', ...input })); },
    update() { const e = events; events = []; return e; },
    close() { closed = true; clearTimeout(retry); clearInterval(ping); ws.close(); },
  };
  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`);
    heard = Date.now();
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', terrace: TERRACES[terrace].id, secret, tab, ...profile, design: { ...profile.design, photo: undefined } }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      heard = Date.now();
      if (m.type === 'welcome') s.id = m.id;
      if (m.type === 'state') { s.view = m.view; s.status = 'live'; delay = 500; events.push(...m.events); }
    };
    // Vercel ends long connections; we simply join again and keep the same kite.
    ws.onclose = () => {
      if (closed) return;
      s.status = 'offline';
      retry = setTimeout(connect, delay);
      delay = Math.min(8000, delay * 2);
    };
  }
  connect();
  const ping = setInterval(() => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (Date.now() - heard > 6000) ws.close();
    else ws.send('{"type":"ping"}');
  }, 2000);
  return s;
}
