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
import { advanceDay, applyAction, blockers, dailyOn, actedToday, type ActResult } from './engine/sim';
import { migrate } from './engine/v2';
import { fmtDay, pollOf } from './engine/core';
import { idbGet, idbSet, idbDel, persistStorage } from './idb';
import { makeCode, peerHost, peerJoin, peerSalon, wsSalon, wsConnect, type Transport } from './net/transport';

/** La version du protocole à deux : les deux joueurs doivent avoir la même. */
const NET_V = 5;

export type Screen = 'menu' | 'setup' | 'lobby' | 'join' | 'salon' | 'game';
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
  hostGame: (setup: PlayerSetup, kind: 'peer' | 'ws', code?: string, t?: Transport) => void;
  joinGame: (code: string, kind: 'peer' | 'ws', setup: PlayerSetup, t?: Transport) => void;
  /** le salon en ligne : même code pour les deux, le premier arrivé ouvre */
  salon: (code: string, setup: PlayerSetup, local?: boolean) => Promise<void>;
  /** l'invité revient dans son salon (après une coupure), sans recréer de personnage */
  rejoinSalon: () => boolean;
  /** l'hôte rouvre le salon d'une partie à deux reprise depuis « Mes parties » */
  resumeHost: (s: GameState) => void;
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
    // chaque matin, une activité à choisir : le temps s'arrête pour te laisser la choisir (solo et même appareil)
    if (st.role === 'solo' || st.role === 'hotseat') {
      const who = s.players.find((x) => dailyOn(s, x) && x.creneaux > 0 && !actedToday(s, x));
      if (who) {
        for (const x of s.players) x.ready = false;
        stopLoop();
        bump();
        get().save();
        get().notify(`☀️ ${fmtDay(s, s.day, true)} : choisis ton activité du jour dans l'Agenda, ou appuie sur Continuer pour passer la journée.`);
        return;
      }
    }
    // si un nouveau message bloquant arrive, on s'arrête au prochain pas
    loop = setTimeout(step, st.speed);
  };

  /** L'hôte écoute l'autre joueur ; s'il part, la partie continue et il peut revenir avec le même code. */
  const attachHost = (t: Transport) => {
    t.onMessage(handleHostMessage);
    t.onStatus((status, info) => {
      if (get().transport !== t) return;
      set({ netStatus: status === 'open' ? 'connecté' : status === 'closed' ? 'déconnecté' : 'erreur : ' + (info ?? '') });
      if (status === 'open') broadcast(true);
      if (status === 'closed') get().notify('L\'autre joueur s\'est déconnecté. La partie continue : il revient tout seul dès que sa connexion repart.');
    });
  };
  // l'invité : s'il perd la connexion (mise en veille, Wi-Fi qui coupe), il se reconnecte tout seul
  let retry: ReturnType<typeof setTimeout> | null = null;
  let tries = 0;
  const connectClient = (code: string, kind: 'peer' | 'ws', setup: PlayerSetup, t0?: Transport) => {
    if (retry) { clearTimeout(retry); retry = null; }
    const old = get().transport;
    const t = t0 ?? (kind === 'ws' ? wsConnect(code, 'client') : peerJoin(code));
    set({ transport: t });
    if (old && old !== t) old.close();
    t.onMessage(handleClientMessage);
    t.onStatus((status, info) => {
      if (get().transport !== t || get().role !== 'client') return;
      if (status === 'open') {
        tries = 0;
        set({ netStatus: 'connecté' });
        t.send({ type: 'hello', setup, v: NET_V });
        return;
      }
      set({ netStatus: status === 'closed' ? 'reconnexion…' : 'reconnexion… (' + (info ?? 'erreur') + ')' });
      if (retry) return;
      if (tries++ < 100) {
        retry = setTimeout(() => {
          retry = null;
          if (get().role === 'client' && get().transport === t) connectClient(code, kind, setup);
        }, 3000);
      } else get().notify('Impossible de retrouver l\'autre appareil. Reviens dans le salon depuis le menu.');
    });
  };

  const handleHostMessage = (msg: any) => {
    const st = get();
    const s = st.s;
    if (!s) return;
    if (msg.type === 'hello') {
      if (msg.v !== NET_V) {
        st.transport?.send({ type: 'refused', text: 'Vous n\'avez pas la même version du jeu : mettez-le à jour tous les deux.' });
        get().notify('Ton ami a une autre version du jeu : il faut la même des deux côtés.');
        return;
      }
      if (s.players.length < 2) {
        addPlayer(s, msg.setup, 'p2');
        if (msg.setup.role === 'journaliste') makeJournalist(s, s.players[1], msg.setup.media ?? 'monde');
        else if (msg.setup.role && msg.setup.role !== 'politique') makeRole(s, s.players[1], msg.setup.role, msg.setup.roleTarget);
        if (msg.setup.prologue && msg.setup.custom) startPrologue(s, s.players[1]);
        get().notify(`${msg.setup.pseudo || 'Le joueur 2'} a rejoint la partie !`);
        set({ screen: 'game' });
        // on sauvegarde tout de suite : si le Mac redémarre, le second joueur garde son personnage
        get().save();
      }
      st.transport?.send({ type: 'welcome', pid: 'p2' });
      bump();
      broadcast(true);
    } else if (msg.type === 'action') {
      const r = applyAction(s, 'p2', msg.action);
      st.transport?.send({ type: 'result', id: msg.id, r });
      // les messages entre vous sont gardés tout de suite (pas les petits signes)
      if (msg.action.t === 'chat' && !msg.action.text.startsWith('[')) get().save();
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
    } else if (msg.type === 'refused') {
      get().notify(msg.text);
      set({ netStatus: 'refusé : ' + msg.text });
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
    hostGame: (setup, kind, code0, t0) => {
      const code = code0 ?? makeCode();
      const s = migrate(createGame((Math.random() * 2 ** 31) | 0, [setup]));
      applySetupOptions(s, [setup]);
      s.salon = { code, kind };
      const t = t0 ?? (kind === 'ws' ? wsConnect(code, 'host') : peerHost(code));
      attachHost(t);
      set({ s, role: 'host', me: 'p1', code, transport: t, netKind: kind, screen: 'lobby', netStatus: 'en attente du joueur 2…' });
      get().save();
    },
    resumeHost: (s0) => {
      const s = migrate(s0);
      const sal = s.salon!;
      for (const p of s.players) p.ready = false;
      const t = sal.kind === 'ws' ? wsConnect(sal.code, 'host') : peerHost(sal.code);
      attachHost(t);
      set({ s, role: 'host', me: 'p1', code: sal.code, transport: t, netKind: sal.kind, screen: 'game', tab: 'accueil', handoff: null, overlay: null, netStatus: 'en attente de l\'autre joueur…' });
      get().save();
      // s'il ne reste que toi (l'autre joueur n'a pas été sauvegardé), il peut revenir : il recrée son perso et entre dans la partie
      get().notify(s.players.length > 1 ? `Salon ${sal.code} rouvert : sur l'autre appareil, « Revenir dans le salon ».` : `Salon ${sal.code} rouvert : sur l'iPad, « Revenir dans le salon » (ou « Jouer à deux › Mac + iPad » et le code ${sal.code}).`);
    },
    joinGame: (code, kind, setup, t0) => {
      const c = code.toUpperCase();
      set({ role: 'client', me: 'p2', code: c, netKind: kind, screen: 'lobby', netStatus: 'connexion…', pendingSetup: setup });
      try { localStorage.setItem('pouvoir_salon', JSON.stringify({ code: c, kind, setup, at: Date.now() })); } catch { /* rien */ }
      tries = 0;
      connectClient(c, kind, setup, t0);
    },
    rejoinSalon: () => {
      try {
        const m = JSON.parse(localStorage.getItem('pouvoir_salon') ?? 'null');
        if (!m?.code) return false;
        get().joinGame(m.code, m.kind, m.setup);
        return true;
      } catch {
        return false;
      }
    },
    salon: async (code, setup, local) => {
      const kind = local ? 'ws' : 'peer';
      set({ screen: 'lobby', role: 'client', code, netKind: kind, netStatus: 'recherche du salon…' });
      try {
        // en ligne : le serveur de rencontre ; sans internet : le Mac relaie, l'iPad charge le jeu depuis lui
        const r = local ? await wsSalon(code) : await peerSalon(code);
        if (r.role === 'host') get().hostGame(setup, kind, code, r.t);
        else get().joinGame(code, kind, setup, r.t);
      } catch (e) {
        set({ netStatus: 'impossible d\'ouvrir le salon : ' + String((e as Error).message ?? e) });
      }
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
      if (a.t === 'chat' && st.role === 'host' && !a.text.startsWith('[')) get().save();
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
      const b = { day: s0.day, noto: pol0.notoriete, symp: pol0.sympathie, poll: pollOf(s0, pol0.id), appr: c0.approval, news: s0.news.length, el: s0.elections.length, cap: me0.elysee?.capital, ref: (s0.reformes ?? []).map((r) => r.uid + ':' + r.etape + ':' + r.status).join('|') };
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
      // à l'Élysée : le résumé de la semaine, en trois lignes
      const elLines: string[] = [];
      if (me.elysee?.stage === 'ok' && b.cap !== undefined) {
        const moved = (s.reformes ?? []).filter((r) => !b.ref.includes(r.uid + ':' + r.etape + ':' + r.status) && r.by === me.id);
        elLines.push(`Cette semaine : popularité ${Math.round(b.appr)} % → ${Math.round(c.approval)} %, capital politique ${Math.round(b.cap)} → ${Math.round(me.elysee.capital)}.`);
        if (moved.length) elLines.push(`📜 ${moved.length} réforme${moved.length > 1 ? 's avancent' : ' avance'} sur son chemin.`);
        if (me.elysee.crise) elLines.push('🚨 Une crise est en cours.');
      }
      const lines = [
        s.day - b.day > 1 ? `${s.day - b.day} jours passés.` : s.day - b.day === 1 ? '1 jour passé.' : 'Une décision t\'attend avant d\'avancer.',
        ...elLines,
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
        // une partie à deux sur deux appareils : on rouvre le salon au lieu d'effacer le second joueur
        if (s.salon) {
          get().resumeHost(s);
          return true;
        }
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
      // chaque partie a sa propre sauvegarde dans « Mes parties » : une nouvelle partie n'écrase jamais les autres
      s.saveId ??= newSaveId();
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
      packed.then((v) => writeGame(s, v, mode, role === 'host')).catch(() => {});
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

// ---------- « Mes parties » : le centre des sauvegardes, une par partie ----------
export interface GameMeta {
  id: string;
  name: string;
  party?: string;
  partyColor?: string;
  avatar?: any;
  country: string;
  date: string;
  day: number;
  savedAt: number;
  pseudo: string;
  mode: 'solo' | 'hotseat';
  online?: boolean;
  role?: string;
  copy?: boolean;
}
function newSaveId() {
  return 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
}
function metaOf(s: GameState, mode: 'solo' | 'hotseat', online = false, copy = false): GameMeta {
  const pl = s.players[0];
  const pol = s.pols[pl.polId];
  const party = pol.partyId ? s.parties[pol.partyId] : undefined;
  return {
    id: s.saveId!,
    name: s.players.length > 1 ? s.players.map((p) => s.pols[p.polId].name).join(' & ') : pol.name,
    party: party?.name,
    partyColor: party?.color,
    avatar: pol.avatar,
    country: s.countries[pl.countryId]?.name ?? '',
    date: fmtDay(s, s.day),
    day: s.day,
    savedAt: Date.now(),
    pseudo: s.players.map((p) => p.pseudo).join(' & '),
    mode,
    online,
    role: pol.role,
    copy,
  };
}
async function addToIndex(id: string) {
  const idx = (await idbGet<string[]>('games')) ?? [];
  if (!idx.includes(id)) await idbSet('games', [...idx, id]);
}
async function writeGame(s: GameState, packed: unknown, mode: 'solo' | 'hotseat', online = false, copy = false) {
  const id = s.saveId!;
  const prev = await idbGet<GameMeta>(`game_${id}_meta`);
  await idbSet(`game_${id}`, packed);
  await idbSet(`game_${id}_meta`, { ...metaOf(s, mode, online, copy || !!prev?.copy) });
  await idbSet('autosave_id', id);
  await addToIndex(id);
}
/** Toutes tes parties, la plus récente en premier. */
export async function listGames(): Promise<GameMeta[]> {
  await ensureCenter();
  const idx = (await idbGet<string[]>('games')) ?? [];
  const metas = await Promise.all(idx.map((id) => idbGet<GameMeta>(`game_${id}_meta`)));
  return metas.filter((m): m is GameMeta => !!m).sort((a, b) => b.savedAt - a.savedAt);
}
/** Reprendre une partie du centre (la partie en cours est sauvegardée avant). */
export async function loadGame(id: string) {
  const st = useGame.getState();
  const raw = await unpackSave(await idbGet(`game_${id}`));
  const meta = await idbGet<GameMeta>(`game_${id}_meta`);
  if (!raw) return false;
  // la partie en cours est sauvegardée et arrêtée proprement avant d'ouvrir l'autre
  if (st.s) st.quit();
  const s = JSON.parse(raw) as GameState;
  s.saveId = id;
  // une partie à deux en réseau : on rouvre le salon, le second joueur garde son personnage
  if (s.salon) useGame.getState().resumeHost(s);
  else loadState(s, meta?.mode === 'hotseat');
  return true;
}
/** Supprimer une partie (pour de bon). */
export async function deleteGame(id: string) {
  await idbDel(`game_${id}`);
  await idbDel(`game_${id}_meta`);
  const idx = (await idbGet<string[]>('games')) ?? [];
  await idbSet('games', idx.filter((x) => x !== id));
  // si c'était la partie de « Continuer », on l'oublie aussi
  if ((await idbGet<string>('autosave_id')) === id) {
    await idbDel('autosave');
    await idbDel('autosave_id');
    try { localStorage.removeItem(SAVE_KEY); } catch { /* rien */ }
  }
}
/** Mettre de côté une copie de la partie en cours (elle devient une partie à part dans le centre). */
export async function copyCurrentGame() {
  const { s, role } = useGame.getState();
  if (!s || role === 'client') return false;
  const copy = JSON.parse(JSON.stringify(compactState(s))) as GameState;
  copy.saveId = newSaveId();
  const id = copy.saveId;
  await idbSet(`game_${id}`, await packSave(JSON.stringify(copy)));
  await idbSet(`game_${id}_meta`, { ...metaOf(copy, role === 'hotseat' ? 'hotseat' : 'solo', false, true) });
  await addToIndex(id);
  return true;
}
let centerReady: Promise<void> | null = null;
/** La première fois : on range dans le centre la partie en cours et les anciens emplacements de sauvegarde. */
export function ensureCenter() {
  centerReady ??= (async () => {
    if (await idbGet<string[]>('games')) return;
    const idx: string[] = [];
    // la partie de « Continuer » (copie localStorage d'abord, comme au chargement)
    let raw: string | null = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch { raw = null; }
    if (!raw) raw = await unpackSave(await idbGet('autosave'));
    if (raw) {
      const s = JSON.parse(raw) as GameState;
      s.saveId ??= newSaveId();
      const json = JSON.stringify(s);
      const mode = (localStorage.getItem(SAVE_KEY + '_mode') ?? (await idbGet<string>('autosave_mode'))) === 'hotseat' ? 'hotseat' : 'solo';
      try { localStorage.setItem(SAVE_KEY, json); } catch { /* la copie IndexedDB suffit */ }
      const packed = await packSave(json);
      await idbSet('autosave', packed);
      await idbSet(`game_${s.saveId}`, packed);
      await idbSet(`game_${s.saveId}_meta`, metaOf(migrateLite(s), mode));
      await idbSet('autosave_id', s.saveId);
      idx.push(s.saveId);
    }
    // les anciens emplacements 1 à 5 deviennent des parties du centre (les emplacements restent intacts)
    for (let n = 1; n <= 5; n++) {
      const r = await unpackSave(await idbGet(`slot_${n}`)).catch(() => null);
      const m = await idbGet<SlotMeta>(`slot_${n}_meta`);
      if (!r || !m) continue;
      const s = JSON.parse(r) as GameState;
      s.saveId = newSaveId();
      await idbSet(`game_${s.saveId}`, await packSave(JSON.stringify(s)));
      await idbSet(`game_${s.saveId}_meta`, { ...metaOf(migrateLite(s), m.mode, false, true), savedAt: m.savedAt });
      idx.push(s.saveId);
    }
    await idbSet('games', idx);
  })().catch(() => { centerReady = null; });
  return centerReady;
}
/** Juste ce qu'il faut pour lire le nom, le parti et la date d'une vieille sauvegarde. */
function migrateLite(s: GameState): GameState {
  return s;
}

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
  // une partie à deux sur deux appareils : on rouvre le salon au lieu d'effacer le second joueur
  if (s0.salon) return useGame.getState().resumeHost(s0);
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
  s.saveId = newSaveId(); // un fichier importé devient une partie à part dans « Mes parties »
  const st = useGame.getState();
  if (st.s) st.quit();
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
