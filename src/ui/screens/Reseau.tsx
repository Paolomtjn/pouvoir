// 2D-01 le graphe des relations, 2D-15 la fiche relation, 2D-10 les SMS, 2D-02 les faveurs, 2J-13 la fiche de rival.
import { useState } from 'react';
import { useGame, useMe } from '../../store';
import { relOf, linkOf, type LinkType } from '../../engine/rel';
import { aiTactic } from '../../engine/equipe2';
import { aiGoal } from '../../engine/extras';
import { AI_PROFILES, DEFAULT_PROFILE } from '../../data/ai';
import { THEME_BY_ID } from '../../data/themes';
import { pollOf, fmtDay } from '../../engine/core';
import { PolPortrait, Stat, Tabs, knownRange, shortName } from '../components';

const COL: Record<LinkType, string> = { ami: '#22c55e', allie: '#86efac', neutre: '#64748b', rival: '#fb923c', ennemi: '#ef4444', mentor: '#d4af37', protege: '#60a5fa' };
const LBL: Record<LinkType, string> = { ami: 'Ami·e', allie: 'Allié·e', neutre: 'Neutre', rival: 'Rival·e', ennemi: 'Ennemi·e', mentor: 'Parrain', protege: 'Protégé·e' };

export default function Reseau() {
  const ctx = useMe()!;
  const { s, pl } = ctx;
  const [tab, setTab] = useState<'graphe' | 'sms' | 'rivaux'>('graphe');
  const unread = (pl.sms ?? []).filter((m) => m.day >= s.day - 3).length;
  return (
    <div className="fadein">
      <div className="page-title"><div><h1>Ton réseau</h1><div className="sub">Amis, alliés, rivaux, ennemis : la politique se joue aussi au carnet d'adresses.</div></div></div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'graphe', label: 'Le graphe' }, { id: 'sms', label: 'Messages', badge: unread }, { id: 'rivaux', label: 'Fiches des rivaux' }]} />
      {tab === 'graphe' && <Graphe />}
      {tab === 'sms' && <Sms />}
      {tab === 'rivaux' && <Rivaux />}
      <p className="tiny dim" style={{ marginTop: 10 }}>{s.players.length > 1 ? 'Le réseau de chaque joueur est personnel.' : ''}</p>
    </div>
  );
}

function Graphe() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl, pol } = ctx;
  const [sel, setSel] = useState<string | null>(null);
  const pool = Object.values(s.pols)
    .filter((p) => p.alive && p.id !== pol.id && p.countryId === pol.countryId && (p.notoriete > 45 || pl.rel?.[p.id] !== undefined))
    .map((p) => ({ p, v: relOf(s, pl, p.id) }))
    .sort((a, b) => Math.abs(b.v) + b.p.notoriete / 3 - (Math.abs(a.v) + a.p.notoriete / 3))
    .slice(0, 22);
  const W = 520;
  const H = 440;
  const cx = W / 2;
  const cy = H / 2;
  const nodes = pool.map((n, i) => {
    const a = (i / pool.length) * Math.PI * 2 - Math.PI / 2;
    const r = 120 + (1 - (n.v + 100) / 200) * 70;
    return { ...n, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, t: linkOf(s, pl, n.p.id) };
  });
  const cur = sel ? nodes.find((n) => n.p.id === sel) : null;
  const act = async (a: string, t: string) => useGame.getState().notify((await dispatch({ t: 'act', act: a, target: t })).text);
  return (
    <div className="grid g2">
      <div className="card" style={{ padding: 8 }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }}>
          {nodes.map((n) => <line key={'l' + n.p.id} x1={cx} y1={cy} x2={n.x} y2={n.y} stroke={COL[n.t]} strokeWidth={Math.max(1, Math.abs(n.v) / 25)} opacity={0.55} strokeDasharray={n.t === 'rival' || n.t === 'ennemi' ? '5 4' : undefined} />)}
          <circle cx={cx} cy={cy} r={26} fill="#d4af37" />
          <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0b1220">TOI</text>
          {nodes.map((n) => (
            <g key={n.p.id} onClick={() => setSel(n.p.id)} style={{ cursor: 'pointer' }}>
              <circle cx={n.x} cy={n.y} r={sel === n.p.id ? 17 : 13} fill="#0f172a" stroke={COL[n.t]} strokeWidth={3} />
              {pl.grudges?.[n.p.id] && <text x={n.x + 12} y={n.y - 10} fontSize={11}>😠</text>}
              {(pl.favors?.[n.p.id] ?? 0) > 0 && <text x={n.x - 20} y={n.y - 10} fontSize={11}>🤝</text>}
              <text x={n.x} y={n.y + 28} textAnchor="middle" fontSize={10} fill="#cbd5e1">{shortName(n.p.name)}</text>
            </g>
          ))}
        </svg>
        <div className="row wrap tiny" style={{ gap: 8, padding: 6 }}>{(Object.keys(COL) as LinkType[]).filter((k) => k !== 'protege').map((k) => <span key={k}><span className="dot" style={{ background: COL[k] }} />{LBL[k]}</span>)}<span>😠 rancune</span><span>🤝 te doit un service</span></div>
      </div>
      <div className="card">
        {!cur && <p className="muted small">Touche une personnalité pour voir sa fiche : ce qu'elle pense de toi, pourquoi, et l'historique de vos échanges.</p>}
        {cur && (
          <>
            <div className="row" style={{ gap: 10 }}>
              <PolPortrait s={s} p={cur.p} size={54} />
              <div>
                <b>{cur.p.name}</b>
                <div className="tiny muted">{cur.p.partyId ? s.parties[cur.p.partyId]?.short : 'SE'} · {cur.p.role}</div>
                <span className="chip" style={{ borderColor: COL[cur.t], color: COL[cur.t] }}>{LBL[cur.t]} ({Math.round(cur.v)})</span>
              </div>
            </div>
            {pl.grudges?.[cur.p.id] && <p className="small bad" style={{ marginTop: 8 }}>Rancune : {Math.round(pl.grudges[cur.p.id].v)}/100 — à cause de {pl.grudges[cur.p.id].why}. Il/elle attend son heure.</p>}
            {(pl.favors?.[cur.p.id] ?? 0) !== 0 && <p className="small gold" style={{ marginTop: 6 }}>{(pl.favors![cur.p.id] ?? 0) > 0 ? `Te doit ${pl.favors![cur.p.id]} service(s).` : `Tu lui dois ${-pl.favors![cur.p.id]} service(s).`}</p>}
            <div className="sep" />
            <b className="small">Historique</b>
            {(pl.relLog ?? []).filter((l) => l.polId === cur.p.id).slice(0, 8).map((l, i) => <p key={i} className="tiny" style={{ marginTop: 3 }}><span className="muted">{fmtDay(s, l.day)}</span> · {l.why} <b className={l.d >= 0 ? 'good' : 'bad'}>{l.d >= 0 ? '+' : ''}{l.d}</b></p>)}
            {!(pl.relLog ?? []).some((l) => l.polId === cur.p.id) && <p className="tiny muted">Pas encore d'échange : ce qu'il ou elle pense de toi vient de vos idées et de vos partis.</p>}
            <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
              <button className="btn sm" disabled={pl.creneaux < 1} onClick={() => act('dejeuner', cur.p.id)}>Déjeuner (1 ⏱)</button>
              {cur.v <= -25 && <button className="btn sm" disabled={pl.creneaux < 2} onClick={() => act('reconcilier', cur.p.id)}>Se réconcilier (2 ⏱)</button>}
              {(pl.favors?.[cur.p.id] ?? 0) > 0 && <button className="btn sm primary" onClick={() => act('faveur', cur.p.id)}>Encaisser la faveur</button>}
              <button className="btn sm ghost" disabled={pl.creneaux < 1} onClick={() => act('observer', cur.p.id)}>Rapport d'observation (1 ⏱)</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Sms() {
  const ctx = useMe()!;
  const { s, pl } = ctx;
  const list = pl.sms ?? [];
  return (
    <div className="card" style={{ maxWidth: 640 }}>
      {!list.length && <p className="muted">Pas encore de message. Les personnalités t'écriront après une attaque, une victoire, une nomination…</p>}
      {list.slice(0, 60).map((m) => {
        const p = s.pols[m.from];
        return (
          <div key={m.id} className="li" style={{ alignItems: 'flex-start' }}>
            {p && <PolPortrait s={s} p={p} size={34} />}
            <div style={{ flex: 1 }}>
              <div className="row"><b className="small">{p?.name ?? 'Inconnu'}</b><span className="tiny muted right">{fmtDay(s, m.day)}</span></div>
              <div style={{ marginTop: 4, padding: '8px 12px', borderRadius: 12, background: m.tone === 'neg' ? 'rgba(239,68,68,.12)' : m.tone === 'pos' ? 'rgba(34,197,94,.12)' : 'var(--panel2)', display: 'inline-block' }} className="small">{m.text}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Rivaux() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl, pol } = ctx;
  const P = s.fr.pres;
  const rivals = (pol.countryId === '250' ? P.candidates.filter((c) => c.status !== 'retire' && c.polId !== pol.id).map((c) => s.pols[c.polId]) : Object.values(s.pols).filter((p) => p.countryId === pol.countryId && p.alive && p.id !== pol.id && p.notoriete > 55))
    .filter(Boolean)
    .sort((a, b) => pollOf(s, b.id) - pollOf(s, a.id))
    .slice(0, 6);
  const act = async (a: string, t: string) => useGame.getState().notify((await dispatch({ t: 'act', act: a, target: t })).text);
  return (
    <div className="grid g2">
      {rivals.map((r) => {
        const k = pl.knowledge[r.id] ?? 20;
        const t = aiTactic(r.id);
        const prof = AI_PROFILES[r.id] ?? DEFAULT_PROFILE;
        const known = s.aiSecrets?.[r.id]?.known?.includes(pl.id);
        const isPlayer = !!r.playerId;
        return (
          <div key={r.id} className="card">
            <div className="row" style={{ gap: 10 }}>
              <PolPortrait s={s} p={r} size={48} />
              <div style={{ flex: 1 }}>
                <b>{r.name}</b>
                <div className="tiny muted">{r.partyId ? s.parties[r.partyId]?.short : 'SE'} · {pol.countryId === '250' ? `${pollOf(s, r.id)} %` : r.role}{isPlayer ? ' · l\'autre joueur' : ''}</div>
              </div>
              <span className="chip">relation {Math.round(relOf(s, pl, r.id))}</span>
            </div>
            {!isPlayer && <p className="small" style={{ marginTop: 8 }}>Tactique {k >= 50 ? <b>{t.ligne === 'cliver' ? 'clivante' : t.ligne === 'rassembler' ? 'de rassemblement' : 'ciblée'}, ton {t.ton === 'offensif' ? 'offensif' : 'apaisé'}</b> : <span className="muted">inconnue (commande un rapport)</span>}. Style : {prof.style}.</p>}
            {!isPlayer && k >= 50 && <p className="tiny muted">Sujets favoris : {prof.themes.map((x) => THEME_BY_ID[x]?.name ?? x).join(', ') || 'variés'}.</p>}
            {!isPlayer && <p className="tiny">🎯 Son objectif : <b>{k >= 40 ? aiGoal(s, r.id) : 'à découvrir'}</b></p>}
            <div style={{ marginTop: 6 }}>
              <Stat label="Éloquence" v={r.stats.eloquence} range={knownRange(r.stats.eloquence, k)} />
              <Stat label="Charisme" v={r.stats.charisme} range={knownRange(r.stats.charisme, k)} />
              <Stat label="Intégrité" v={r.stats.integrite} range={knownRange(r.stats.integrite, k)} color="var(--blue)" />
            </div>
            {known && <p className="small bad">⚠️ Tu sais : {s.aiSecrets![r.id].label.toLowerCase()}.</p>}
            {pl.flags['atk_' + r.id] ? <p className="tiny gold">Attaque préparée : {pl.flags['atk_' + r.id]}/2</p> : null}
            <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
              <button className="btn sm" disabled={pl.creneaux < 1} onClick={() => act('observer', r.id)}>Rapport (1 ⏱)</button>
              <button className="btn sm" disabled={pl.creneaux < 1} onClick={() => act('preparer_attaque', r.id)}>Préparer une attaque (1 ⏱)</button>
              {(known || isPlayer) && <button className="btn sm danger" disabled={pl.creneaux < 1} onClick={() => act('denoncer', r.id)}>Dénoncer (1 ⏱)</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
