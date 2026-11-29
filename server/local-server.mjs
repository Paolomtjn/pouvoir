// Serveur local pour jouer à deux SANS internet (côte à côte).
// Lance-le sur le Mac avec `npm run local`, puis ouvre l'adresse affichée sur l'iPad (même Wi-Fi ou partage de connexion).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 8787);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://x');
  if (url.pathname === '/__pouvoir_local') {
    res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
    return res.end('pouvoir-local');
  }
  if (url.pathname === '/__pouvoir_ips') {
    const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify(ips));
  }
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end();
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(ROOT, 'index.html');
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Lance d\'abord `npm run build`.');
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const rooms = new Map(); // code -> { host, client }
const enc = (obj) => {
  const b = Buffer.from(JSON.stringify(obj));
  return Buffer.concat([Buffer.from([0]), b]);
};

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/', 'http://x');
  const code = (url.searchParams.get('room') || '').toUpperCase();
  if (!rooms.has(code)) rooms.set(code, {});
  const room = rooms.get(code);
  const asked = url.searchParams.get('role');
  // « auto » : le premier arrivé ouvre le salon, le second le rejoint
  const role = asked === 'auto' ? (room.host ? 'client' : 'host') : asked === 'host' ? 'host' : 'client';
  room[role] = ws;
  if (asked === 'auto') ws.send(enc({ __relay: 'role', role }));
  const other = () => room[role === 'host' ? 'client' : 'host'];
  if (room.host && room.client) {
    room.host.send(enc({ __relay: 'peer-open' }));
    room.client.send(enc({ __relay: 'peer-open' }));
  }
  ws.on('message', (data, isBinary) => {
    const o = other();
    if (o && o.readyState === 1) o.send(data, { binary: isBinary });
  });
  ws.on('close', () => {
    if (room[role] === ws) delete room[role];
    const o = other();
    if (o && o.readyState === 1) o.send(enc({ __relay: 'peer-closed' }));
    if (!room.host && !room.client) rooms.delete(code);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log('\n  POUVOIR — serveur local prêt\n');
  console.log(`  Sur ce Mac :  http://localhost:${PORT}`);
  for (const ip of ips) console.log(`  Sur l'iPad :  http://${ip}:${PORT}`);
  console.log('\n  (Les deux appareils doivent être sur le même Wi-Fi ou le même partage de connexion.)\n');
});
