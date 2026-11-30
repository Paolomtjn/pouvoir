// L'autre joueur : le voir, savoir ce qu'il ou elle fait en ce moment, et lui faire signe.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useGame, useMe } from '../../store';
import { blockers, ACTS } from '../../engine/sim';
import { candidacyOf, fmtDay, pollOf } from '../../engine/core';
import { PolPortrait, Safe, money } from '../components';
import { tick } from '../sound';
import type { GameState, Player } from '../../engine/types';

const Avatar3D = lazy(() => import('../three/Avatar3D'));

/** Les activités qui se voient (meetings, terrain, médias…). Les autres restent discrètes. */
const PUBLIC_ACTS = new Set(['meeting', 'maires', 'porte', 'conf', 'declarer', 'retirer', 'allocution', 'deplacement', 'syndicats', 'visite', 'marche', 'chantier', 'meeting_multi', 'motion_censure', 'negocier_syndicats', 'defier', 'sommet_joueurs', 'accuser', 'dissoudre', 'referendum', 'sanctions', 'pleins_pouvoirs', 'attaque', 'denoncer', 'repos', 'edito', 'interview_pol']);

/** Les petits signes qu'on peut s'envoyer : ils apparaissent en grand sur l'écran de l'autre. */
export const PINGS = ['👋', '😄', '😂', '😱', '👏', '🤝', '😈', '🤬'];
export const PING = '[ping] ';

const elle = (p: { gender: 'H' | 'F' }) => (p.gender === 'F' ? 'elle' : 'il');

/** Sa dernière activité d'agenda, si elle se voit. */
export function lastActLabel(s: GameState, p: Player): string | null {
  const la = p.lastAct;
  if (!la) return null;
  const when = la.day === s.day ? "aujourd'hui" : la.day === s.day - 1 ? 'hier' : 'le ' + fmtDay(s, la.day);
  if (la.id.startsWith('interview:')) return `Interview sur ${s.medias[la.id.slice(10)]?.name ?? 'un média'} (${when})`;
  const def = ACTS.find((a) => a.id === la.id);
  if (!def) return null;
  return PUBLIC_ACTS.has(la.id) ? `${def.label} (${when})` : `Une activité discrète 🤫 (${when})`;
}

/** Ce que fait l'autre joueur en ce moment, en quelques mots. */
export function presenceOf(s: GameState, other: Player, role: string, netStatus: string): { dot: string; text: string } {
  if (role !== 'hotseat' && netStatus !== 'connecté') return { dot: '#64748b', text: 'pas connecté·e' };
  if (other.ready) return { dot: '#22c55e', text: 'prêt·e à continuer ▶' };
  const nb = blockers(s, other).length;
  if (role !== 'hotseat' && other.where) return { dot: nb ? '#f59e0b' : '#3b82f6', text: `dans « ${other.where.label} »` };
  if (nb) return { dot: '#f59e0b', text: `${nb} décision${nb > 1 ? 's' : ''} à prendre` };
  return { dot: '#3b82f6', text: 'réfléchit…' };
}

/** Prévient l'autre appareil de l'écran où tu es (seulement quand vous jouez sur deux appareils). */
export function PresenceSync({ label }: { label: string }) {
  const role = useGame((x) => x.role);
  const dispatch = useGame((x) => x.dispatch);
  const netStatus = useGame((x) => x.netStatus);
  useEffect(() => {
    if (role !== 'host' && role !== 'client') return;
    const id = setTimeout(() => dispatch({ t: 'where', label }), 400);
    return () => clearTimeout(id);
  }, [label, role, netStatus === 'connecté']);
  return null;
}

/** Les signes et les messages de l'autre joueur apparaissent en grand, où que tu sois dans le jeu. */
export function PingLayer() {
  const { s, pl } = useMe()!;
  const role = useGame((x) => x.role);
  const tab = useGame((x) => x.tab);
  const setTab = useGame((x) => x.setTab);
  const tail = s.chat.length ? s.chat[s.chat.length - 1].t : 0;
  const seen = useRef(tail);
  const [items, setItems] = useState<{ k: number; who: string; e?: string; text?: string }[]>([]);
  useEffect(() => {
    if (role !== 'host' && role !== 'client') return;
    const fresh = s.chat.filter((m) => m.t > seen.current && m.from !== pl.id);
    seen.current = Math.max(seen.current, tail);
    const add = fresh
      .filter((m) => m.text.startsWith(PING) || (!m.text.startsWith('[') && tab !== 'chat'))
      .map((m, i) => ({ k: m.t + i / 10, who: s.players.find((p) => p.id === m.from)?.pseudo ?? '', ...(m.text.startsWith(PING) ? { e: m.text.slice(PING.length) } : { text: m.text }) }));
    if (!add.length) return;
    tick();
    setItems((x) => [...x, ...add].slice(-4));
    const ids = add.map((a) => a.k);
    const id = setTimeout(() => setItems((x) => x.filter((a) => !ids.includes(a.k))), 5000);
    return () => clearTimeout(id);
  }, [tail]);
  if (!items.length) return null;
  return (
    <div className="ping-layer" aria-live="polite">
      {items.map((p) =>
        p.e ? (
          <div key={p.k} className="ping-bubble">
            <span className="e">{p.e}</span>
            <small>{p.who}</small>
          </div>
        ) : (
          <button key={p.k} className="ping-bubble msg" onClick={() => setTab('chat')}>
            <span className="e sm">💬</span>
            <span className="t"><small>{p.who} t'écrit :</small>{p.text!.length > 90 ? p.text!.slice(0, 90) + '…' : p.text}</span>
          </button>
        ),
      )}
    </div>
  );
}

export default function Duo() {
  const { s, pl, pol } = useMe()!;
  const role = useGame((x) => x.role);
  const netStatus = useGame((x) => x.netStatus);
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  const notify = useGame((x) => x.notify);
  const other = s.players.find((p) => p.id !== pl.id);
  if (!other) return <div className="card">Tu joues seul·e pour l'instant.</div>;
  const op = s.pols[other.polId];
  const oparty = op.partyId ? s.parties[op.partyId] : undefined;
  const myParty = pol.partyId ? s.parties[pol.partyId] : undefined;
  const hot = role === 'hotseat';
  const pres = presenceOf(s, other, role, netStatus);
  const act = lastActLabel(s, other);
  const posts = (s.feed ?? []).filter((p) => p.author === op.name).slice(0, 4);
  const news = s.news.filter((n) => n.title.includes(op.name)).slice(0, 6);
  const showPoll = !!(candidacyOf(s, op.id) || candidacyOf(s, pol.id));
  const signed = (v: number) => (v > 0 ? '+' + v : String(v));
  const rows: [string, string | number, string | number][] = [
    ...(showPoll ? ([['Sondage', pollOf(s, pol.id) + ' %', pollOf(s, op.id) + ' %']] as [string, string, string][]) : []),
    ['Notoriété', Math.round(pol.notoriete), Math.round(op.notoriete)],
    ['Opinion des Français', signed(Math.round(pol.sympathie)), signed(Math.round(op.sympathie))],
    ['Crédibilité', Math.round(pol.credibilite), Math.round(op.credibilite)],
    ['Caisse du parti', myParty ? money(myParty.treasury) : '—', oparty ? money(oparty.treasury) : '—'],
  ];
  const ping = async (e: string) => {
    await dispatch({ t: 'chat', text: PING + e });
    notify(`${e} envoyé à ${other.pseudo}`);
  };
  const il = elle(op);
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>👀 {other.pseudo}</h1>
          <div className="sub">L'autre joueur : ce que {il} fait en ce moment, et vous deux côte à côte.</div>
        </div>
      </div>

      <div className="card hl" style={{ marginBottom: 14 }}>
        <div className="row" style={{ gap: 16, alignItems: 'center' }}>
          <div style={{ width: 130, flex: 'none' }}>
            <Safe fallback={<PolPortrait s={s} p={op} size={90} />}>
              <Suspense fallback={<PolPortrait s={s} p={op} size={90} />}>
                <Avatar3D a={op.avatar} color={oparty?.color ?? '#d4af37'} height={130} close />
              </Suspense>
            </Safe>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: 24 }}>{op.name}</h2>
            <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
              {oparty && <span className="chip" style={{ borderColor: oparty.color }}>{oparty.short}</span>}
              <span className="chip gold">{op.role}</span>
              <span className="chip">🎂 {op.age} ans</span>
              <span className="chip">📍 {s.countries[op.countryId]?.name}</span>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 12, alignItems: 'center' }}>
              <span className="duo-dot" style={{ background: pres.dot }} />
              <b>{hot ? 'Vous jouez sur le même appareil' : `En ce moment : ${pres.text}`}</b>
            </div>
            <p className="small muted" style={{ marginTop: 4 }}>{act ? `Dernière activité : ${act}` : `Pas encore d'activité d'agenda.`}</p>
          </div>
        </div>
      </div>

      {!hot && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3>Lui faire signe</h3>
          <p className="tiny muted" style={{ marginBottom: 8 }}>Ton signe apparaît en grand sur son écran, où qu'{il} soit dans le jeu.</p>
          <div className="row wrap" style={{ gap: 8 }}>
            {PINGS.map((e) => (
              <button key={e} className="btn" style={{ fontSize: 24, padding: '6px 12px' }} aria-label={`Envoyer ${e}`} onClick={() => ping(e)}>{e}</button>
            ))}
          </div>
          <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
            <button className="btn primary" onClick={() => setTab('chat')}>☎️ Lui écrire</button>
            <button className="btn" onClick={() => setTab('chat')}>📜 Proposer un pacte</button>
          </div>
        </div>
      )}

      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>Vous deux, côte à côte</h3>
          <table className="duo-table">
            <thead>
              <tr><th /><th>Toi</th><th>{other.pseudo}</th></tr>
            </thead>
            <tbody>
              {rows.map(([l, a, b]) => (
                <tr key={l}><td className="muted">{l}</td><td><b>{a}</b></td><td><b>{b}</b></td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>Ce qu'on dit de {op.gender === 'F' ? 'elle' : 'lui'}</h3>
          {!news.length && !posts.length && <p className="tiny muted">Rien pour l'instant. Ses meetings, ses interviews et ses posts apparaîtront ici.</p>}
          {news.map((n) => <p key={n.id} className="small" style={{ marginTop: 4 }}><span className="tiny muted">{fmtDay(s, n.day)}</span> · 📰 {n.title}</p>)}
          {posts.length > 0 && <div className="sep" />}
          {posts.map((p) => <p key={p.id} className="small" style={{ marginTop: 4 }}><span className="tiny muted">{fmtDay(s, p.day)} · {p.platform}</span> · « {p.text} »</p>)}
        </div>
      </div>

      <DuoPanel />
    </div>
  );
}

/** La guerre des médias et le carnet de vos confrontations. */
export function DuoPanel() {
  const { s } = useMe()!;
  const [a, b] = s.players;
  if (!a || !b) return null;
  const camps = Object.values(s.medias).filter((m) => s.countries['250'].medias.includes(m.id)).map((m) => {
    const ra = a.flags['rel_' + m.id] ?? 0;
    const rb = b.flags['rel_' + m.id] ?? 0;
    return { m, side: ra - rb > 8 ? a.pseudo : rb - ra > 8 ? b.pseudo : 'neutre' };
  });
  const events = [
    ...(s.pacts ?? []).map((p) => ({ day: p.day, t: `Pacte ${p.secret ? 'secret ' : ''}proposé par ${s.players.find((x) => x.id === p.from)?.pseudo} : ${p.status}` })),
    ...a.log.filter((l) => l.text.includes(s.pols[b.polId].name)).map((l) => ({ day: l.day, t: `${a.pseudo} : ${l.text}` })),
    ...b.log.filter((l) => l.text.includes(s.pols[a.polId].name)).map((l) => ({ day: l.day, t: `${b.pseudo} : ${l.text}` })),
    ...Object.values(s.pvp ?? {}).filter((x: any) => x.results).map((x: any) => ({ day: x.day, t: `Débat entre vous : ${x.results[a.id]?.headline ?? ''}` })),
  ].sort((x, y) => y.day - x.day);
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h3>Votre partie à deux</h3>
      <b className="small">La guerre des médias</b>
      <div className="row wrap" style={{ gap: 6, margin: '6px 0' }}>{camps.map((c) => <span key={c.m.id} className="chip">{c.m.name} : {c.side}</span>)}</div>
      <div className="sep" />
      <b className="small">Le carnet de vos confrontations</b>
      {!events.length && <p className="tiny muted">Rien encore. Pactes, débats et coups bas apparaîtront ici.</p>}
      {events.slice(0, 15).map((e, i) => <p key={i} className="tiny" style={{ marginTop: 3 }}><span className="muted">{fmtDay(s, e.day)}</span> · {e.t}</p>)}
    </div>
  );
}
