// État de l'application : partie en cours, rôle (solo / hôte / invité), réseau, avancée du temps.
import { create } from 'zustand';
import type { Action, GameState } from './engine/types';
import { applySetupOptions } from './engine/v4';
import { makeJournalist } from './engine/roles';
import { makeRole } from './engine/roles2';
import { fastForwardInWorker } from './simClient';
import { compactState } from './engine/compact';
import { packSave, unpackSave, diffState, snapOf, applyDelta, deltaEmpty, type NetSnap } from './saveCodec';
import { startPrologue } from './engine/prologue';
import { createGame, addPlayer, type PlayerSetup } from './engine/world';
import { advanceDay, applyAction, blockers, type ActResult } from './engine/sim';
import { migrate } from './engine/v2';
import { fmtDay, pollOf } from './engine/core';
import { idbGet, idbSet, idbDel, persistStorage } from './idb';
import { makeCode, peerHost, peerJoin, wsConnect, type Transport } from './net/transport';

export type Screen = 'menu' | 'setup' | 'lobby' | 'join' | 'game';
type Role = 'solo' | 'host' | 'client' | 'hotseat';

interface Store {
  screen: Screen;
  role: Role;
  s: GameState | null;
  tick: number;
  me: 'p1' | 'p2';
  tab: string;
  running: boolean;
  speed: number;
  code: string;
  netStatus: string;
  netKind: 'peer' | 'ws';
  transport: Transport | null;
  pendingSetup: PlayerSetup | null;
  toast: string | null;
  overlay: { kind: 'election'; idx: number } | null;
  handoff: 'p1' | 'p2' | null;
  setScreen: (s: Screen) => void;
  setTab: (t: string) => void;
  startSolo: (setup: PlayerSetup) => void;
  startHotseat: (setups: PlayerSetup[]) => void;
  takeHandoff: () => void;
  hostGame: (setup: PlayerSetup, kind: 'peer' | 'ws') => void;
  joinGame: (code: string, kind: 'peer' | 'ws', setup: PlayerSetup) => void;
  dispatch: (a: Action) => Promise<ActResult>;
  toggleRun: () => void;
  setSpeed: (n: number) => void;
  load: () => boolean;
  save: () => void;
  quit: () => void;
  notify: (t: string) => void;
  showElection: (idx: number) => void;
  closeOverlay: () => void;
  fastForward: (maxDays?: number) => void;
  ffSummary: { from: number; to: number; lines: string[] } | null;
  undoSnap: string | null;
  undo: () => void;
  restorePoint: (packed: unknown) => void;
  focus: boolean;
}

const SAVE_KEY = 'pouvoir_save_v1';
let loop: ReturnType<typeof setTimeout> | null = null;
let lastBroadcast = 0;
// 2R-09 : photo du dernier état envoyé, pour n'envoyer que ce qui a changé
let netSnap: NetSnap | null = null;
let netCount = 0;
let broadcastTimer: ReturnType<typeof setTimeout> | null = null;
let reqId = 0;
const pending = new Map<number, (r: ActResult) => void>();

export const useGame = create<Store>((set, get) => {
  const bump = () => set((st) => ({ tick: st.tick + 1 }));

  const broadcast = (force = false) => {
    const { role, transport, s } = get();
    if (role !== 'host' || !transport || !s) return;
    const now = Date.now();
    const send = (full: boolean) => {
      lastBroadcast = Date.now();
      broadcastTimer = null;
      const cur = get().s;
      if (!cur) return;
      netCount++;
      // un état complet de temps en temps (et sur demande), sinon seulement les changements
      if (full || !netSnap || netCount % 20 === 0) {
        netSnap = snapOf(cur);
        transport.send({ type: 'state', s: cur });
      } else {
        const d = diffState(cur, netSnap);
        if (!deltaEmpty(d)) transport.send({ type: 'delta', d });
      }
    };
    if (force) send(true);
    else if (now - lastBroadcast > 450) send(false);
    else if (!broadcastTimer) broadcastTimer = setTimeout(() => send(false), 450 - (now - lastBroadcast));
  };

  const stopLoop = () => {
    if (loop) clearTimeout(loop);
    loop = null;
    set({ running: false });
  };

  const canRun = (s: GameState) => {
    for (const pl of s.players) if (blockers(s, pl).length) return false;
    if (s.players.length > 1 && !s.players.every((p) => p.ready)) return false;
    return true;
  };

  /** Soirée électorale partagée (S-21) : elle s'ouvre toute seule chez chaque joueur. */
  const autoElection = () => {
    const { s, me, overlay } = get();
    if (!s || overlay) return;
    const pl = s.players.find((p) => p.id === me);
    const m = pl?.inbox.find((x) => x.kind === 'election' && !x.read && x.day >= s.day - 1 && x.ref?.tpl === '_election');
    if (m && (get() as any).lastAuto !== m.id) {
      set({ overlay: { kind: 'election', idx: m.ref!.p.idx } } as any);
      (get() as any).lastAuto = m.id;
    }
  };

  const step = () => {
    const st = get();
    const s = st.s;
    if (!s || st.role === 'client') return;
    if (!canRun(s)) {
      for (const p of s.players) p.ready = false;
      stopLoop();
      if (st.role === 'hotseat') {
        const cur = s.players.find((p) => p.id === st.me)!;
        const other = s.players.find((p) => p.id !== st.me);
        if (other && !blockers(s, cur).length && blockers(s, other).length) set({ handoff: other.id });
      }
      bump();
      broadcast(true);
      get().save();
      return;
    }
    advanceDay(s);
    autoElection();
    bump();
    broadcast();
    if (s.day % 7 === 0) get().save();
    // si un nouveau message bloquant arrive, on s'arrête au prochain pas
    loop = setTimeout(step, st.speed);
  };

  const handleHostMessage = (msg: any) => {
    const st = get();
    const s = st.s;
    if (!s) return;
    if (msg.type === 'hello') {
      if (s.players.length < 2) {
        addPlayer(s, msg.setup, 'p2');
        if (msg.setup.role === 'journaliste') makeJournalist(s, s.players[1], msg.setup.media ?? 'monde');
        else if (msg.setup.role && msg.setup.role !== 'politique') makeRole(s, s.players[1], msg.setup.role, msg.setup.roleTarget);
        if (msg.setup.prologue && msg.setup.custom) startPrologue(s, s.players[1]);
        get().notify(`${msg.setup.pseudo || 'Le joueur 2'} a rejoint la partie !`);
        set({ screen: 'game' });
      }
      st.transport?.send({ type: 'welcome', pid: 'p2' });
      bump();
      broadcast(true);
    } else if (msg.type === 'action') {
      const r = applyAction(s, 'p2', msg.action);
      st.transport?.send({ type: 'result', id: msg.id, r });
      if (msg.action.t === 'ready' && msg.action.ready && canRun(s) && !get().running) {
        set({ running: true });
        loop = setTimeout(step, get().speed);
      }
      if (msg.action.t === 'ready' && !msg.action.ready) stopLoop();
      bump();
      broadcast(true);
    }
  };

  const handleClientMessage = (msg: any) => {
    if (msg.type === 'state') {
      set({ s: msg.s, screen: 'game' });
      autoElection();
      bump();
    } else if (msg.type === 'delta') {
      const cur = get().s;
      if (!cur) return; // l'état complet arrivera au prochain envoi
      set({ s: applyDelta(cur, msg.d), screen: 'game' });
      autoElection();
      bump();
    } else if (msg.type === 'welcome') {
      set({ me: msg.pid });
    } else if (msg.type === 'result') {
      const cb = pending.get(msg.id);
      if (cb) {
        pending.delete(msg.id);
        cb(msg.r);
      }
    }
  };

  return {
    screen: 'menu',
    role: 'solo',
    s: null,
    tick: 0,
    me: 'p1',
    tab: 'accueil',
    running: false,
    speed: 140,
    code: '',
    netStatus: '',
    netKind: 'peer',
    transport: null,
    pendingSetup: null,
    toast: null,
    overlay: null,
    handoff: null,
    setScreen: (screen) => set({ screen }),
    setTab: (tab) => set({ tab }),
    startSolo: (setup) => {
      const s = migrate(createGame((Math.random() * 2 ** 31) | 0, [setup]));
      applySetupOptions(s, [setup]);
      set({ s, role: 'solo', me: 'p1', screen: 'game', tab: 'accueil' });
      get().save();
    },
    startHotseat: (setups) => {
      const s = migrate(createGame((Math.random() * 2 ** 31) | 0, setups.slice(0, 2)));
      applySetupOptions(s, setups.slice(0, 2));
      set({ s, role: 'hotseat', me: 'p1', screen: 'game', tab: 'accueil', handoff: null });
      get().save();
    },
    takeHandoff: () => {
      const h = get().handoff;
      if (h) set({ me: h, handoff: null, tab: 'accueil' });
    },
    hostGame: (setup, kind) => {
      const code = makeCode();
      const s = migrate(createGame((Math.random() * 2 ** 31) | 0, [setup]));
      applySetupOptions(s, [setup]);
      const t = kind === 'ws' ? wsConnect(code, 'host') : peerHost(code);
      t.onMessage(handleHostMessage);
      t.onStatus((status, info) => {
        set({ netStatus: status === 'open' ? 'connecté' : status === 'closed' ? 'déconnecté' : 'erreur : ' + (info ?? '') });
        if (status === 'open') broadcast(true);
        if (status === 'closed') get().notify('L\'autre joueur s\'est déconnecté. La partie continue, il pourra revenir avec le même code.');
      });
      set({ s, role: 'host', me: 'p1', code, transport: t, netKind: kind, screen: 'lobby', netStatus: 'en attente du joueur 2…' });
      get().save();
    },
    joinGame: (code, kind, setup) => {
      const t = kind === 'ws' ? wsConnect(code.toUpperCase(), 'client') : peerJoin(code.toUpperCase());
      t.onMessage(handleClientMessage);
      t.onStatus((status, info) => {
        set({ netStatus: status === 'open' ? 'connecté' : status === 'closed' ? 'déconnecté' : 'erreur : ' + (info ?? '') });
        if (status === 'open') t.send({ type: 'hello', setup });
        if (status === 'closed') get().notify('Connexion perdue avec l\'hôte.');
      });
      set({ role: 'client', me: 'p2', code: code.toUpperCase(), transport: t, netKind: kind, screen: 'lobby', netStatus: 'connexion…', pendingSetup: setup });
    },
    dispatch: async (a) => {
      const st = get();
      if (!st.s) return { ok: false, text: '' };
      if (st.role === 'client') {
        const id = ++reqId;
        return new Promise<ActResult>((resolve) => {
          pending.set(id, resolve);
          st.transport?.send({ type: 'action', id, action: a });
          setTimeout(() => {
            if (pending.has(id)) {
              pending.delete(id);
              resolve({ ok: false, text: 'Pas de réponse de l\'hôte.' });
            }
          }, 8000);
        });
      }
      // 2Q-06 : en mode facile, on peut annuler la dernière décision
      if (a.t === 'choose' && st.role === 'solo' && st.s.difficulty === 'facile') set({ undoSnap: JSON.stringify(st.s) });
      // 2R-04 : des statistiques de jeu qui restent sur l'appareil
      try {
        const k = 'pouvoir_stats';
        const o = JSON.parse(localStorage.getItem(k) ?? '{}');
        const key = a.t === 'act' ? 'act:' + a.act : a.t === 'choose' ? 'choix:' + (st.s.players.find((p) => p.id === st.me)?.inbox.find((m) => m.id === a.msgId)?.choices?.find((c) => c.id === a.choice)?.label ?? a.choice) : a.t;
        o[key] = (o[key] ?? 0) + 1;
        localStorage.setItem(k, JSON.stringify(o));
      } catch {
        /* rien */
      }
      const r = applyAction(st.s, st.me, a);
      bump();
      broadcast(true);
      return r;
    },
    undoSnap: null,
    undo: () => {
      const snap = get().undoSnap;
      if (!snap) return;
      set({ s: migrate(JSON.parse(snap)), undoSnap: null });
      get().notify('Dernière décision annulée.');
    },
    restorePoint: async (packed) => {
      const json = await unpackSave(packed);
      if (!json) return get().notify('Ce point de retour est illisible sur cet appareil.');
      stopLoop();
      set({ s: migrate(JSON.parse(json)), running: false, overlay: null } as any);
      get().save();
      get().notify('Retour en arrière effectué.');
    },
    focus: false,
    ffSummary: null,
    // 2E-08 : l'avance rapide intelligente, jusqu'au prochain moment important
    fastForward: async (maxDays = 60) => {
      const st = get();
      const s0 = st.s;
      if (!s0 || (st.role !== 'solo' && st.role !== 'hotseat') || (st as any).ffBusy) return;
      stopLoop();
      set({ running: false });
      const me0 = s0.players.find((p) => p.id === st.me)!;
      const pol0 = s0.pols[me0.polId];
      const c0 = s0.countries[me0.countryId];
      const b = { day: s0.day, noto: pol0.notoriete, symp: pol0.sympathie, poll: pollOf(s0, pol0.id), appr: c0.approval, news: s0.news.length, el: s0.elections.length };
      const P = s0.fr.pres;
      const keyDays = [P.round1, P.round2, P.parrClose, P.debatT2 ?? -1, ...(P.debates ?? [])];
      for (const p of s0.players) p.ready = true;
      // 2R-01 : d'abord dans le fil séparé (l'écran reste fluide), sinon dans le fil principal
      set({ ffBusy: true } as any);
      const fromWorker = await fastForwardInWorker({ s: s0, me: st.me, maxDays, keyDays });
      set({ ffBusy: false } as any);
      if (get().s !== s0) return; // la partie a changé entre-temps
      let s = s0;
      if (fromWorker) {
        s = fromWorker;
        set({ s });
        autoElection();
      } else {
        const key = new Set(keyDays);
        for (let i = 0; i < maxDays; i++) {
          if (!canRun(s)) break;
          if (i > 0 && key.has(s.day + 1)) break;
          advanceDay(s);
          autoElection();
          if (get().overlay) break;
        }
      }
      const me = s.players.find((p) => p.id === st.me)!;
      const pol = s.pols[me.polId];
      const c = s.countries[me.countryId];
      const news = s.news.slice(0, Math.max(0, s.news.length - b.news)).filter((n) => n.countryId === me.countryId).slice(0, 5);
      const lines = [
        s.day - b.day > 1 ? `${s.day - b.day} jours passés.` : s.day - b.day === 1 ? '1 jour passé.' : 'Une décision t\'attend avant d\'avancer.',
        `Notoriété ${Math.round(b.noto)} → ${Math.round(pol.notoriete)} · Opinion ${Math.round(b.symp)} → ${Math.round(pol.sympathie)}${b.poll ? ` · Sondage ${b.poll} % → ${pollOf(s, pol.id)} %` : ''}${me.countryId && s.govs[me.countryId] ? ` · Popularité ${Math.round(b.appr)} % → ${Math.round(c.approval)} %` : ''}.`,
        ...news.map((n) => `📰 ${n.title}`),
        s.elections.length > b.el ? '🗳️ Une élection a eu lieu.' : '',
        blockers(s, me).length ? `⚠️ ${blockers(s, me).length} décision(s) t'attendent.` : '',
      ].filter(Boolean);
      for (const p of s.players) p.ready = false;
      set({ ffSummary: { from: b.day, to: s.day, lines } });
      bump();
      get().save();
    },
    toggleRun: () => {
      const st = get();
      const s = st.s;
      if (!s) return;
      const me = s.players.find((p) => p.id === st.me);
      if (st.role === 'client') {
        const ready = !me?.ready;
        st.dispatch({ t: 'ready', ready });
        return;
      }
      if (st.running) {
        if (me) me.ready = false;
        stopLoop();
        bump();
        broadcast(true);
        get().save();
        return;
      }
      if (me) me.ready = true;
      bump();
      broadcast(true);
      if (st.role === 'hotseat' && !canRun(s)) {
        const other = s.players.find((p) => p.id !== st.me);
        if (other && !other.ready) {
          set({ handoff: other.id });
          return;
        }
      }
      if (canRun(s)) {
        set({ running: true });
        loop = setTimeout(step, st.speed);
      } else if (s.players.length > 1 && !s.players.every((p) => p.ready)) {
        get().notify('En attente de l\'autre joueur…');
      }
    },
    setSpeed: (speed) => set({ speed }),
    load: () => {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return false;
        const s = migrate(JSON.parse(raw) as GameState);
        const hot = localStorage.getItem(SAVE_KEY + '_mode') === 'hotseat' && s.players.length > 1;
        if (!hot) s.players = s.players.slice(0, 1);
        for (const p of s.players) p.ready = false;
        set({ s, role: hot ? 'hotseat' : 'solo', me: 'p1', screen: 'game', tab: 'accueil', handoff: null });
        return true;
      } catch {
        return false;
      }
    },
    save: () => {
      const { s, role } = get();
      if (!s || role === 'client') return;
      compactState(s); // 2R-09 : on retire ce qui ne sert plus avant d'écrire
      const json = JSON.stringify(s);
      const mode = role === 'hotseat' ? 'hotseat' : 'solo';
      try {
        localStorage.setItem(SAVE_KEY, json);
        localStorage.setItem(SAVE_KEY + '_mode', mode);
      } catch {
        /* stockage plein : la copie IndexedDB prend le relais */
      }
      const packed = packSave(json);
      packed.then((v) => idbSet('autosave', v)).catch(() => {});
      // 2Q-07 : des points de retour sur les dernières semaines (compressés eux aussi)
      if (s.day % 7 === 0 && s.day !== (get() as any)._lastPoint) {
        (get() as any)._lastPoint = s.day;
        packed.then((v) => idbGet<{ day: number; json: unknown }[]>('retours').then((list) => idbSet('retours', [{ day: s.day, json: v }, ...(list ?? []).filter((x) => x.day !== s.day)].slice(0, 4)))).catch(() => {});
      }
      idbSet('autosave_mode', mode).catch(() => {});
      persistStorage();
    },
    quit: () => {
      stopLoop();
      get().save();
      get().transport?.close();
      set({ s: null, screen: 'menu', transport: null, role: 'solo', code: '', handoff: null });
    },
    notify: (t) => {
      set({ toast: t });
      setTimeout(() => {
        if (get().toast === t) set({ toast: null });
      }, 4200);
    },
    showElection: (idx) => set({ overlay: { kind: 'election', idx } }),
    closeOverlay: () => set({ overlay: null }),
  };
});

// ---------- Emplacements de sauvegarde (T-03), export et partage (X-07) ----------
export interface SlotMeta {
  slot: number;
  name: string;
  date: string;
  savedAt: number;
  pseudo: string;
  mode: 'solo' | 'hotseat';
}
export async function listSlots(): Promise<(SlotMeta | null)[]> {
  const out: (SlotMeta | null)[] = [];
  for (let i = 1; i <= 5; i++) {
    try {
      out.push((await idbGet<SlotMeta>(`slot_${i}_meta`)) ?? null);
    } catch {
      out.push(null);
    }
  }
  return out;
}
export async function saveToSlot(n: number, name?: string) {
  const { s, role } = useGame.getState();
  if (!s || role === 'client') return false;
  const pl = s.players[0];
  const meta: SlotMeta = { slot: n, name: name || `${s.pols[pl.polId].name} — ${s.countries[pl.countryId].name}`, date: fmtDay(s, s.day), savedAt: Date.now(), pseudo: s.players.map((p) => p.pseudo).join(' & '), mode: role === 'hotseat' ? 'hotseat' : 'solo' };
  await idbSet(`slot_${n}`, await packSave(JSON.stringify(compactState(s))));
  await idbSet(`slot_${n}_meta`, meta);
  return true;
}
export function loadState(s0: GameState, hotseat: boolean) {
  const s = migrate(s0);
  const hot = hotseat && s.players.length > 1;
  if (!hot) s.players = s.players.slice(0, 1);
  for (const p of s.players) p.ready = false;
  useGame.setState({ s, role: hot ? 'hotseat' : 'solo', me: 'p1', screen: 'game', tab: 'accueil', handoff: null, overlay: null });
  useGame.getState().save();
}
export async function loadSlot(n: number) {
  const raw = await unpackSave(await idbGet(`slot_${n}`));
  const meta = await idbGet<SlotMeta>(`slot_${n}_meta`);
  if (!raw) return false;
  loadState(JSON.parse(raw), meta?.mode === 'hotseat');
  return true;
}
export async function deleteSlot(n: number) {
  await idbDel(`slot_${n}`);
  await idbDel(`slot_${n}_meta`);
}
function saveBlob() {
  const { s, role } = useGame.getState();
  if (!s) return null;
  const name = `pouvoir-${fmtDay(s, s.day).replace(/[ .]/g, '-')}.json`;
  const blob = new Blob([JSON.stringify({ pouvoir: 2, mode: role === 'hotseat' ? 'hotseat' : 'solo', s })], { type: 'application/json' });
  return { name, blob };
}
export function exportSave() {
  const b = saveBlob();
  if (!b) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b.blob);
  a.download = b.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
/** Partage système (iPad / Mac) : AirDrop, iCloud Drive, Messages… */
export async function shareSave(): Promise<boolean> {
  const b = saveBlob();
  if (!b) return false;
  const file = new File([b.blob], b.name, { type: 'application/json' });
  const nav = navigator as any;
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Sauvegarde Pouvoir' });
      return true;
    } catch {
      return false;
    }
  }
  exportSave();
  return true;
}
export async function importSave(file: File) {
  const data = JSON.parse(await file.text());
  const s = (data.s ?? data) as GameState;
  if (!s.players || !s.countries) throw new Error('Fichier invalide');
  loadState(s, data.mode === 'hotseat');
}

/** Reprend la dernière partie (sauvegarde automatique), même après un redémarrage. */
export async function loadAuto(): Promise<boolean> {
  if (useGame.getState().load()) return true;
  try {
    const raw = await unpackSave(await idbGet('autosave'));
    if (!raw) return false;
    loadState(JSON.parse(raw), (await idbGet<string>('autosave_mode')) === 'hotseat');
    return true;
  } catch {
    return false;
  }
}
export async function hasAnySave(): Promise<boolean> {
  if (hasSave()) return true;
  try {
    return !!(await idbGet('autosave'));
  } catch {
    return false;
  }
}

export function hasSave() {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
}

export function useMe() {
  const s = useGame((x) => x.s);
  const me = useGame((x) => x.me);
  useGame((x) => x.tick);
  if (!s) return null;
  const pl = s.players.find((p) => p.id === me) ?? s.players[0];
  return { s, pl, pol: s.pols[pl.polId], country: s.countries[pl.countryId], party: pl.partyId ? s.parties[pl.partyId] : null };
}

// outil de test en développement uniquement (absent de la version en ligne)
if (import.meta.env.DEV) (window as any).__pouvoir = useGame;
