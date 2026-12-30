// Local server: Next.js plus the online hub on /api/ws. Vercel does not use this file,
// it runs src/app/api/ws/route.ts instead.
import { createServer } from 'node:http';
import next from 'next';
import { WebSocketServer } from 'ws';
import { hubFor } from './src/server/hub';
import { shared } from './src/server/store';

const port = Number(process.env.PORT ?? 3000);
// Next adds its own 'upgrade' listener to the server it is given, which would close our game sockets.
// It gets this dummy one, and we pass hot-reload upgrades on to it ourselves.
const nextSide = createServer();
const app = next({ dev: process.env.NODE_ENV !== 'production', port, httpServer: nextSide });
await app.prepare();
const handle = app.getRequestHandler();
const { store, instance } = shared();
const hub = hubFor(store, instance);
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });

const server = createServer((req, res) => void handle(req, res));
server.on('upgrade', (req, socket, head) => {
  if (new URL(req.url ?? '/', 'http://x').pathname === '/api/ws') wss.handleUpgrade(req, socket, head, (ws) => hub.connect(ws));
  else nextSide.emit('upgrade', req, socket, head);
});
server.listen(port, () => console.log(`Manjha Sky on http://localhost:${port}`));
