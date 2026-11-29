// Transport réseau entre les deux joueurs.
// - En ligne (chacun chez soi) : WebRTC pair-à-pair via PeerJS. Seul un petit serveur public gratuit sert à se trouver.
// - Réseau local (côte à côte, sans internet) : le Mac lance `npm run local`, l'iPad se connecte au Mac en Wi-Fi.
//   Avec un partage de connexion de téléphone, le trafic entre les deux appareils ne consomme pas de forfait.
import Peer, { type DataConnection } from 'peerjs';

export interface Transport {
  kind: 'peer' | 'ws';
  send(obj: unknown): void;
  onMessage: (cb: (obj: any) => void) => void;
  onStatus: (cb: (status: 'open' | 'closed' | 'error', info?: string) => void) => void;
  close(): void;
}

async function pack(obj: unknown): Promise<Uint8Array<ArrayBuffer>> {
  const json = JSON.stringify(obj);
  if (typeof CompressionStream !== 'undefined' && json.length > 4000) {
    const cs = new CompressionStream('gzip');
    const stream = new Blob([json]).stream().pipeThrough(cs);
    const buf = new Uint8Array(await new Response(stream).arrayBuffer());
    const out = new Uint8Array(buf.length + 1);
    out[0] = 1;
    out.set(buf, 1);
    return out;
  }
  const enc = new TextEncoder().encode(json);
  const out = new Uint8Array(enc.length + 1);
  out[0] = 0;
  out.set(enc, 1);
  return out;
}

async function unpack(data: ArrayBuffer | Uint8Array | Blob | string): Promise<any> {
  if (typeof data === 'string') return JSON.parse(data);
  let u8: Uint8Array;
  if (data instanceof Blob) u8 = new Uint8Array(await data.arrayBuffer());
  else if (data instanceof Uint8Array) u8 = data;
  else u8 = new Uint8Array(data);
  const flag = u8[0];
  const body = u8.slice(1);
  if (flag === 1) {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([body]).stream().pipeThrough(ds);
    return JSON.parse(await new Response(stream).text());
  }
  return JSON.parse(new TextDecoder().decode(body));
}

export function makeCode(): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 5; i++) c += A[Math.floor(Math.random() * A.length)];
  return c;
}

// ---------- PeerJS ----------
export function peerHost(code: string): Transport {
  return hostOn(new Peer('pouvoir-jeu-' + code.toLowerCase(), { debug: 0 }));
}
/** L'hôte, sur un Peer déjà créé. */
function hostOn(peer: Peer): Transport {
  let msgCb: (o: any) => void = () => {};
  let statusCb: (s: 'open' | 'closed' | 'error', i?: string) => void = () => {};
  let conn: DataConnection | null = null;
  peer.on('error', (e) => statusCb('error', String((e as any).type ?? e)));
  peer.on('connection', (c) => {
    conn = c;
    c.on('open', () => statusCb('open'));
    c.on('data', async (d) => msgCb(await unpack(d as any)));
    c.on('close', () => statusCb('closed'));
  });
  return {
    kind: 'peer',
    send: async (o) => {
      if (conn?.open) conn.send(await pack(o));
    },
    onMessage: (cb) => (msgCb = cb),
    onStatus: (cb) => (statusCb = cb),
    close: () => peer.destroy(),
  };
}

export function peerJoin(code: string): Transport {
  let msgCb: (o: any) => void = () => {};
  let statusCb: (s: 'open' | 'closed' | 'error', i?: string) => void = () => {};
  const peer = new Peer({ debug: 0 });
  let conn: DataConnection | null = null;
  peer.on('open', () => {
    conn = peer.connect('pouvoir-jeu-' + code.toLowerCase(), { reliable: true });
    conn.on('open', () => statusCb('open'));
    conn.on('data', async (d) => msgCb(await unpack(d as any)));
    conn.on('close', () => statusCb('closed'));
    conn.on('error', (e) => statusCb('error', String(e)));
  });
  peer.on('error', (e) => statusCb('error', String((e as any).type ?? e)));
  return {
    kind: 'peer',
    send: async (o) => {
      if (conn?.open) conn.send(await pack(o));
    },
    onMessage: (cb) => (msgCb = cb),
    onStatus: (cb) => (statusCb = cb),
    close: () => peer.destroy(),
  };
}

/** Le code d'un salon : lettres et chiffres seulement (« Paolo 27 » → « PAOLO27 »). */
export function salonCode(raw: string) {
  return raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}
/** Le salon : les deux joueurs tapent le même code. Le premier arrivé ouvre le salon (il devient l'hôte),
 *  le second trouve le code déjà pris et rejoint automatiquement. */
export function peerSalon(code: string): Promise<{ role: 'host' | 'client'; t: Transport }> {
  return new Promise((resolve, reject) => {
    const peer = new Peer('pouvoir-jeu-' + code.toLowerCase(), { debug: 0 });
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(() => finish(() => { peer.destroy(); reject(new Error('Pas de réponse du serveur de salons (internet coupé ?)')); }), 15000);
    peer.on('open', () => finish(() => resolve({ role: 'host', t: hostOn(peer) })));
    peer.on('error', (e: any) => finish(() => {
      peer.destroy();
      if (e?.type === 'unavailable-id') resolve({ role: 'client', t: peerJoin(code) });
      else reject(new Error(String(e?.type ?? e)));
    }));
  });
}

/** Le salon sans internet (Mac + iPad sur le même réseau) : même code des deux côtés, le Mac attribue les rôles. */
export function wsSalon(code: string): Promise<{ role: 'host' | 'client'; t: Transport }> {
  return new Promise((resolve, reject) => {
    let t: Transport | null = null;
    const timer = setTimeout(() => reject(new Error('Le Mac ne répond pas (même réseau ?)')), 8000);
    t = wsConnect(code, 'auto', (role) => {
      clearTimeout(timer);
      resolve({ role, t: t! });
    });
  });
}
/** Les adresses du Mac sur le réseau local, à taper dans Safari sur l'iPad. */
export async function localAddresses(): Promise<string[]> {
  try {
    const r = await fetch('./__pouvoir_ips', { cache: 'no-store' });
    const ips = (await r.json()) as string[];
    return ips.map((ip) => `http://${ip}:${location.port || 80}`);
  } catch {
    return [];
  }
}

// ---------- Réseau local (WebSocket vers le serveur du Mac) ----------
export async function localServerAvailable(): Promise<boolean> {
  try {
    const r = await fetch('./__pouvoir_local', { cache: 'no-store' });
    return r.ok && (await r.text()).startsWith('pouvoir');
  } catch {
    return false;
  }
}

export function wsConnect(code: string, role: 'host' | 'client' | 'auto', onRole?: (r: 'host' | 'client') => void): Transport {
  let msgCb: (o: any) => void = () => {};
  let statusCb: (s: 'open' | 'closed' | 'error', i?: string) => void = () => {};
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws?room=${encodeURIComponent(code)}&role=${role}`);
  ws.binaryType = 'arraybuffer';
  ws.onmessage = async (e) => {
    const d = await unpack(e.data);
    if (d && d.__relay === 'role') return onRole?.(d.role);
    if (d && d.__relay === 'peer-open') return statusCb('open');
    if (d && d.__relay === 'peer-closed') return statusCb('closed');
    msgCb(d);
  };
  ws.onclose = () => statusCb('closed');
  ws.onerror = () => statusCb('error', 'Connexion au Mac impossible');
  return {
    kind: 'ws',
    send: async (o) => {
      if (ws.readyState === 1) ws.send((await pack(o)) as unknown as ArrayBuffer);
    },
    onMessage: (cb) => (msgCb = cb),
    onStatus: (cb) => (statusCb = cb),
    close: () => ws.close(),
  };
}
