// Élysée 3 à l'écran : les jours de transition, le vote dans l'hémicycle, le baromètre et le mois en une,
// les objets du Bureau, le « Pourquoi ? » des chiffres, et les panneaux du Parlement, du Pays, du Monde,
// de la Presse, du Cabinet, du Gouvernement et de l'Histoire.
import { useEffect, useMemo, useState } from 'react';
import { useGame, useMe } from '../store';
import { useUI } from './uiState';
import { fmtDay, weekday } from '../engine/core';
import { elyseeOn, censureSurvival, prioProgress, type Fx } from '../engine/elysee';
import { TRANS_ACTIONS, SECRETAIRES, DOSSIERS, TRANS_SLOTS } from '../engine/transition';
import { groupesMaj, risqueCensure, equilibreGouv, majoriteVoix } from '../engine/majorite';
import { sgPrecision } from '../engine/pouvoir';
import { placeHistoire, MEDAILLES, AXES } from '../engine/histoire';
import { rdvUpcoming } from '../engine/calendrier';
import { oppositionRole } from '../engine/duo';
import { activeReformes, REF_BY_ID, ETAPES } from '../engine/reformes';
import { promisesKept, MEASURE_LAW } from '../engine/v2';
import { lobbyRel, LOBBIES } from '../engine/societe';
import { SEGMENTS } from '../data/france';
import { PROGRAM_MEASURES } from '../data/backgrounds';
import type { Message } from '../engine/types';
import { Paper, FxChips } from './Elysee';
import { PolPortrait, LineChart } from './components';

const SEG_NAME: Record<string, string> = Object.fromEntries(SEGMENTS.map((g) => [g.id, g.name]));

// ============================================================ les jours de transition
export function TransitionOverlay({ msg, onClose }: { msg: Message; onClose: () => void }) {
  const { s, pol } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const p = msg.ref!.p as { dossiers: string[]; consult: string[] };
  const [acts, setActs] = useState<string[]>([]);
  const [sg, setSg] = useState('grand_commis');
  const [consult, setConsult] = useState<string[]>(p.consult.slice(0, 2));
  const [dos, setDos] = useState<Record<string, string>>({});
  const [res, setRes] = useState<string[] | null>(msg.resolved ? (msg.outcome ?? '').split('\n') : null);
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setActs((a) => (a.includes(id) ? a.filter((x) => x !== id) : a.length >= TRANS_SLOTS ? a : [...a, id]));
  const go = async () => {
    setBusy(true);
    const r = await dispatch({ t: 'elysee', step: 'transition', msgId: msg.id, data: { acts, sg, consult, dossiers: dos } });
    setBusy(false);
    if (!r.ok) { useGame.getState().notify(r.text); return; }
    setRes(r.data?.lines ?? r.text.split('\n'));
  };
  return (
    <div className="overlay paper-overlay">
      <Paper from="Ton équipe de transition" objet="Préparer la passation" fem={pol.gender === 'F'} className="wide" stamp={res ? 'PRÊT' : null}>
        {res ? (
          <>
            <div className="recap" style={{ marginTop: 8 }}>{res.map((l, i) => <p key={i}>{l}</p>)}</div>
            <button className="btn ink" style={{ marginTop: 12 }} onClick={onClose}>En route pour l'Élysée</button>
          </>
        ) : (
          <>
            <p style={{ margin: '8px 0 10px' }}>D'ici la passation, tu as <b>{TRANS_SLOTS} créneaux</b> pour préparer ton arrivée. Il y a {TRANS_ACTIONS.length} chantiers : il faudra en laisser de côté. <b>({acts.length}/{TRANS_SLOTS})</b></p>
            <div className="grid g3" style={{ gap: 8 }}>
              {TRANS_ACTIONS.map((a) => {
                const on = acts.includes(a.id);
                return (
                  <button key={a.id} data-noconfirm disabled={!on && acts.length >= TRANS_SLOTS} className={'pick-card' + (on ? ' on' : '')} onClick={() => toggle(a.id)}>
                    <b>{on ? '✓ ' : ''}{a.ico} {a.nom}</b>
                    <span className="tiny muted">{a.desc}</span>
                  </button>
                );
              })}
            </div>
            {acts.includes('cabinet') && (
              <div style={{ marginTop: 12 }}>
                <h4 className="rdv-step">Ton secrétaire général</h4>
                <div className="grid g3" style={{ gap: 8 }}>
                  {SECRETAIRES.map((x) => (
                    <button key={x.id} data-noconfirm className={'pick-card' + (sg === x.id ? ' on' : '')} onClick={() => setSg(x.id)}>
                      <b className="small">{x.nom}</b><span className="tiny muted">{x.desc}</span>
                      <span className="tiny">Compétence {x.comp} · Loyauté {x.loy} · Discrétion {x.disc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {acts.includes('consultations') && (
              <div style={{ marginTop: 12 }}>
                <h4 className="rdv-step">Qui reçois-tu en secret ? ({consult.length}/2)</h4>
                <div className="grid g4" style={{ gap: 8 }}>
                  {p.consult.map((id) => {
                    const q = s.pols[id];
                    const on = consult.includes(id);
                    return q && (
                      <button key={id} data-noconfirm className={'pick-card' + (on ? ' on' : '')} disabled={!on && consult.length >= 2} onClick={() => setConsult((c) => (on ? c.filter((x) => x !== id) : [...c, id]))}>
                        <span className="row" style={{ gap: 8 }}><PolPortrait s={s} p={q} size={34} /><b className="small">{q.name}</b></span>
                        <span className="tiny muted">{q.partyId ? s.parties[q.partyId]?.short : ''} · {q.role}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {acts.includes('dossier') && (
              <div style={{ marginTop: 12 }}>
                <h4 className="rdv-step">🗂️ Le dossier noir</h4>
                <p className="tiny muted" style={{ marginBottom: 6 }}>La révéler tout de suite : la faute retombe sur ton prédécesseur. La garder pour toi : rien maintenant, mais si elle éclate plus tard, ce sera ta faute.</p>
                {p.dossiers.map((id) => {
                  const d = DOSSIERS.find((x) => x.id === id);
                  if (!d) return null;
                  const v = dos[id] ?? 'reveler';
                  return (
                    <div key={id} className="dossier-line">
                      <span className="small">« {d.texte} »</span>
                      <span className="row" style={{ gap: 6 }}>
                        <button data-noconfirm className={'btn sm ' + (v === 'reveler' ? 'ink' : 'ghost-ink')} onClick={() => setDos((x) => ({ ...x, [id]: 'reveler' }))}>La révéler</button>
                        <button data-noconfirm className={'btn sm ' + (v === 'garder' ? 'ink' : 'ghost-ink')} onClick={() => setDos((x) => ({ ...x, [id]: 'garder' }))}>La garder pour moi</button>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn ghost-ink" onClick={onClose}>Plus tard</button>
              <button className="btn ink right" disabled={busy} onClick={go}>Valider la transition ({acts.length}/{TRANS_SLOTS})</button>
            </div>
          </>
        )}
      </Paper>
    </div>
  );
}

// ============================================================ le vote dans l'hémicycle
const SEATS: { x: number; y: number }[] = (() => {
  const out: { x: number; y: number; a: number }[] = [];
  const rows = 11;
  const radii = Array.from({ length: rows }, (_, i) => 70 + i * 13);
  const tot = radii.reduce((a, r) => a + r, 0);
  let left = 577;
  radii.forEach((r, i) => {
    const n = i === rows - 1 ? left : Math.round((577 * r) / tot);
    left -= n;
    for (let k = 0; k < n; k++) {
      const a = Math.PI - (Math.PI * (k + 0.5)) / n;
      out.push({ x: 220 + r * Math.cos(a), y: 215 - r * Math.sin(a), a });
    }
  });
  return out.sort((p, q) => q.a - p.a);
})();
export function VoteOverlay({ msg, onClose }: { msg: Message; onClose: () => void }) {
  const dispatch = useGame((x) => x.dispatch);
  const v = msg.ref!.p as { titre: string; kind: string; pour: number; contre: number; needed?: number; passed: boolean; texte: string };
  const [n, setN] = useState(0);
  const total = v.pour + v.contre;
  const red = v.kind !== 'reforme';
  useEffect(() => {
    const dur = red ? 9000 : 6000;
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / dur);
      setN(Math.round(total * k));
      if (k >= 1) clearInterval(id);
    }, 60);
    return () => clearInterval(id);
  }, []);
  const done = n >= total;
  const pourShown = Math.min(v.pour, n);
  const contreShown = Math.max(0, n - v.pour);
  const close = async () => { await dispatch({ t: 'elysee', step: 'lu', msgId: msg.id }); onClose(); };
  const lineIdx = v.needed ? Math.min(576, v.needed - 1) : -1;
  return (
    <div className={'overlay vote-overlay' + (red ? ' red' : '')}>
      <div className="vote-box">
        <div className="caps-red" style={{ color: red ? '#ef4135' : '#e6c983' }}>{v.kind === 'censure' ? 'Motion de censure' : v.kind === 'destitution' ? 'La Haute Cour' : 'Le vote solennel'}</div>
        <h2 className="vote-title">{v.titre}</h2>
        <svg viewBox="0 0 440 230" className="hemi">
          {SEATS.map((p, i) => {
            const lit = i < pourShown ? 'pour' : i >= v.pour && i < v.pour + contreShown ? 'contre' : '';
            return <circle key={i} cx={p.x} cy={p.y} r={3.6} className={'seat ' + lit + (i === lineIdx ? ' line' : '')} />;
          })}
          {v.needed && <text x="220" y="225" textAnchor="middle" className="hemi-line">Il faut {v.needed} voix</text>}
        </svg>
        <div className="vote-count"><span className="p">{red ? 'Pour la censure' : 'Pour'} <b>{pourShown}</b></span><span className="c">{red ? 'Contre' : 'Contre'} <b>{contreShown}</b></span></div>
        {done && (
          <div className={'vote-verdict fadein ' + (v.passed ? (red ? 'bad' : 'good') : red ? 'good' : 'bad')}>
            {v.kind === 'reforme' ? (v.passed ? '✨ Adopté' : 'Rejeté') : v.passed ? (v.kind === 'destitution' ? 'Destitution votée' : 'Le gouvernement tombe') : 'La motion échoue'}
            <p className="small">{v.texte}</p>
          </div>
        )}
        <button className="btn primary" disabled={!done} style={{ marginTop: 12 }} onClick={close}>{done ? 'Fermer' : 'Le vote est en cours…'}</button>
      </div>
    </div>
  );
}

// ============================================================ le baromètre et le mois en une
export function BarometreOverlay({ msg, onClose }: { msg: Message; onClose: () => void }) {
  const dispatch = useGame((x) => x.dispatch);
  const b = msg.ref!.p as { conf: number; seg: Record<string, number>; prev: { conf: number; seg: Record<string, number> } | null; mois: string; best: string | null; worst: string | null; une: string[] };
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / 1600);
      setShown(Math.round(b.conf * k));
      if (k >= 1) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, []);
  const d = b.prev ? b.conf - b.prev.conf : 0;
  const close = async () => { await dispatch({ t: 'elysee', step: 'lu', msgId: msg.id }); onClose(); };
  return (
    <div className="overlay paper-overlay">
      <div className="paper journal">
        <div className="journal-top">Le baromètre du mois</div>
        <h1>{msg.subject.split(' et ')[0]}</h1>
        <div className="baro-big">{shown}<small> %</small>{shown === b.conf && b.prev && <span className={'baro-d ' + (d >= 0 ? 'up' : 'down')}>{d >= 0 ? '▲' : '▼'}{Math.abs(d)}</span>}</div>
        <p className="center small muted">ont confiance dans le président</p>
        <div className="journal-rule" />
        {Object.entries(b.seg).map(([k, v]) => {
          const dd = b.prev ? v - (b.prev.seg[k] ?? v) : 0;
          return <div key={k} className="journal-note"><span>{SEG_NAME[k] ?? k}</span><div className="bar ink"><i style={{ width: v + '%' }} /></div><b>{v} %{dd ? <small className={dd > 0 ? 'up' : 'down'}> {dd > 0 ? '+' : '−'}{Math.abs(dd)}</small> : null}</b></div>;
        })}
        <div className="journal-rule" />
        <div className="journal-top" style={{ color: '#14213d' }}>Le mois de {b.mois} en une</div>
        {b.une.map((t, i) => <p key={i} className="une-line">« {t} »</p>)}
        <div className="grid g2" style={{ gap: 10, marginTop: 8 }}>
          <div className="mois-box good"><span className="tiny caps-ink">La meilleure décision</span><b className="small">{b.best ?? 'Aucune décision marquante'}</b></div>
          <div className="mois-box bad"><span className="tiny caps-ink">La pire décision</span><b className="small">{b.worst ?? 'Aucun faux pas notable'}</b></div>
        </div>
        <button className="btn ink" style={{ marginTop: 14 }} onClick={close}>Fermer le journal</button>
      </div>
    </div>
  );
}

// ============================================================ les objets du Bureau
export function BureauObjets() {
  const ctx = useMe();
  const setTab = useGame((x) => x.setTab);
  const setUI = useUI((x) => x.set);
  const [pop, setPop] = useState<string | null>(null);
  if (!ctx?.pl.elysee) return null;
  const { s, pl, country } = ctx;
  const e = pl.elysee!;
  const tension = Math.round(s.govs['250']?.mods?.tension ?? 30);
  const sky = tension < 35 ? '☀️' : tension < 50 ? '⛅' : tension < 65 ? '🌧️' : '⛈️';
  const calls = pl.inbox.filter((m) => !m.resolved && m.ref?.tpl === '_appel');
  const todo = pl.inbox.filter((m) => !m.resolved && (m.choices?.length || m.kind === 'elysee')).length;
  const next = rdvUpcoming(s, pl, 120).slice(0, 4);
  const moral = Math.round(country.approval * 0.6 + (100 - e.usure) * 0.4);
  const items: { id: string; ico: string; label: string; badge?: number }[] = [
    { id: 'tel', ico: '📞', label: 'Le téléphone', badge: calls.length },
    { id: 'parapheur', ico: todo > 6 ? '📚' : todo > 2 ? '📂' : '📁', label: 'Le parapheur', badge: todo },
    { id: 'globe', ico: '🌍', label: 'Le globe' },
    { id: 'fenetre', ico: sky, label: 'La fenêtre' },
    { id: 'horloge', ico: '🕰️', label: 'L\'horloge' },
    { id: 'cadre', ico: '🖼️', label: 'Le cadre photo' },
  ];
  const click = (id: string) => {
    if (id === 'parapheur') { setTab('inbox'); return; }
    if (id === 'globe') { setTab('inter'); return; }
    if (id === 'tel' && calls[0]) { setUI({ selMsg: calls[0].id }); setTab('inbox'); return; }
    setPop(pop === id ? null : id);
  };
  return (
    <>
      <div className={'bureau-sky sky' + (tension < 35 ? 1 : tension < 50 ? 2 : tension < 65 ? 3 : 4)} />
      <div className="bureau-objets">
        {items.map((it) => (
          <button key={it.id} className={'objet' + (pop === it.id ? ' on' : '')} title={it.label} onClick={() => click(it.id)}>
            <span>{it.ico}</span>{!!it.badge && <i>{it.badge}</i>}
          </button>
        ))}
        {pop && (
          <div className="objet-pop fadein">
            {pop === 'tel' && <p className="small">Personne ne t'appelle en ce moment.</p>}
            {pop === 'fenetre' && <><b>{sky} L'humeur du pays</b><p className="small">Tension sociale : {tension}/100. {tension < 35 ? 'Le pays est serein.' : tension < 50 ? 'Quelques nuages.' : tension < 65 ? 'L\'inquiétude monte.' : 'De la pluie, et des cris au loin.'}</p></>}
            {pop === 'horloge' && <><b>🕰️ Les grands rendez-vous</b>{next.map((u) => <div key={u.def.id + u.day} className="tiny">{fmtDay(s, u.day)} · {u.def.ico} {u.def.nom}</div>)}</>}
            {pop === 'cadre' && <><b>🖼️ Ta famille</b><p className="small">Ton moral : {moral}/100. {moral > 65 ? 'Tu tiens bon, et ça se voit.' : moral > 45 ? 'La fonction pèse, mais tu tiens.' : 'Les soirées sont longues à l\'Élysée.'}</p></>}
          </div>
        )}
      </div>
    </>
  );
}

// ============================================================ le « Pourquoi ? » des chiffres de la barre du haut
export function WhyKpi({ k, children }: { k: 'pop' | 'capital' | 'maj' | 'grace'; children: React.ReactNode }) {
  const ctx = useMe();
  const [open, setOpen] = useState(false);
  if (!ctx?.pl.elysee) return <>{children}</>;
  const { s, pl } = ctx;
  const e = pl.elysee!;
  const c = s.countries['250'];
  const ceiling = Math.round(75 - e.usure * 0.5 - (e.cohab ? 8 : 0));
  const mv = majoriteVoix(s, pl);
  const txt: Record<string, string[]> = {
    pop: [`Ta popularité : ${Math.round(c.approval)} %.`, `Plafond actuel : ${ceiling} % (l'usure l'abaisse).`, 'Elle monte avec la croissance, les bonnes décisions, les crises bien gérées. Elle baisse avec le chômage, l\'inflation, les passages en force.'],
    capital: [`Capital politique : ${Math.round(e.capital)}/100.`, 'Il monte : lois votées, objectifs tenus, crises notées A, victoires électorales, popularité au-dessus de 45 %.', 'Il baisse : réformes (10 à 30), 49.3 (15), remaniement (10), changer de Premier ministre (20), trop de notes renvoyées.'],
    maj: [e.cohab ? 'Cohabitation : c\'est la majorité de Matignon.' : `Ton camp : ${mv.seats} sièges, dont ${mv.frondeurs} frondeurs. Majorité absolue : 289.`, `Risque de censure : ${risqueCensure(s, pl)} %. L'opposition est ${e.oppositionUnie ? 'unie' : 'divisée'}.`],
    grace: ['L\'état de grâce : au début du mandat, les lois passent plus facilement.', `L'usure : ${Math.round(e.usure)}/100. Elle monte avec le temps, les 49.3, les scandales. Elle abaisse le plafond de ta popularité.`],
  };
  return (
    <span className="why-wrap" onClick={() => setOpen(!open)}>
      {children}
      {open && <span className="why-pop">{txt[k].map((t, i) => <span key={i}>{t}</span>)}<small>Pourquoi ? · toucher pour fermer</small></span>}
    </span>
  );
}

// ============================================================ Le Parlement : la majorité
export function ParlementPanel() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  if (!ctx?.pl.elysee || !elyseeOn(ctx.s, ctx.pl)) return null;
  const { s, pl, pol } = ctx;
  const e = pl.elysee!;
  const gs = groupesMaj(s, pl);
  const ch = s.countries['250'].chambers[0];
  const risque = risqueCensure(s, pl);
  const act = activeReformes(s);
  const recevoir = async (pid: string) => {
    const r = await dispatch({ t: 'act', act: 'recevoir_groupe', target: pid });
    useGame.getState().notify(r.text);
  };
  return (
    <Paper objet={`La majorité · ${e.cohab ? 'cohabitation' : `${majoriteVoix(s, pl).voix} voix sûres sur 577`}`} fem={pol.gender === 'F'} style={{ marginBottom: 14 }}>
      <div className="hemi-bar">
        {ch?.groups.map((g) => <i key={g.id} title={`${g.short} : ${g.seats}`} style={{ width: (g.seats / 577) * 100 + '%', background: g.color }} />)}
        <b className="hemi-289" title="Majorité absolue : 289" />
      </div>
      <div className="tiny muted" style={{ margin: '4px 0 10px' }}>La ligne d'or : la majorité absolue, 289 sièges.</div>
      {e.cohab ? <p className="small">En cohabitation, la majorité est celle de Matignon. Toi, tu gardes la dissolution.</p> : (
        <div className="grid g3" style={{ gap: 8 }}>
          {gs.map((g) => (
            <div key={g.pid} className="groupe-card">
              <div className="row small"><span className="dot" style={{ background: g.color }} /><b>{g.short}</b><span className="right tiny">{g.seats} députés</span></div>
              <div className="tiny muted">Humeur {g.humeur}/100 · {g.frondeurs} frondeurs</div>
              <div className="bar ink"><i style={{ width: g.humeur + '%', background: g.humeur < 40 ? '#b5121b' : undefined }} /></div>
              {!g.mine && <button className="btn sm ghost-ink" style={{ marginTop: 6 }} onClick={() => recevoir(g.pid)}>Recevoir le groupe (−3 capital)</button>}
            </div>
          ))}
        </div>
      )}
      <div className="row wrap" style={{ gap: 10, marginTop: 12 }}>
        <span className="small">Risque de censure : <b className={risque > 50 ? 'red-ink' : ''}>{risque} %</b> · Opposition {e.oppositionUnie ? 'unie' : 'divisée'} · {e.censures ?? 0} motion(s) survécue(s)</span>
        <button className="btn sm ink right" onClick={() => setTab('reformes')}>Les réformes ({act.length})</button>
      </div>
      {act.length > 0 && <div style={{ marginTop: 8 }}>{act.map((r) => <div key={r.uid} className="tiny">{REF_BY_ID[r.id]?.ico} {REF_BY_ID[r.id]?.nom} · {ETAPES[r.etape]?.nom}</div>)}</div>}
    </Paper>
  );
}

// ============================================================ Le Pays : le baromètre, la rue, les groupes d'intérêt
export function PaysPanel() {
  const ctx = useMe();
  if (!ctx?.pl.elysee || !elyseeOn(ctx.s, ctx.pl)) return null;
  const { s, pl, pol } = ctx;
  const e = pl.elysee!;
  const b = e.barometre ?? [];
  const last = b[b.length - 1];
  const pts: [number, number][] = b.map((x) => [x.day, x.conf]);
  const mv = (s.movements ?? []).slice(0, 4);
  return (
    <div className="grid g2" style={{ gap: 14, marginBottom: 14 }}>
      <Paper objet="Le baromètre du mois" fem={pol.gender === 'F'}>
        {pts.length > 1 ? <LineChart series={[{ id: 'c', name: 'Confiance', color: '#a8812f', pts }]} days={[pts[0][0], pts[pts.length - 1][0]]} fmtX={(d) => fmtDay(s, d).split(' ').slice(1, 2).join(' ')} height={140} /> : <p className="small muted">Le premier baromètre arrive le 1er du mois.</p>}
        {last && <div className="figs" style={{ marginTop: 8 }}>{Object.entries(last.seg).map(([k, v]) => <div key={k} className="fig"><span>{SEG_NAME[k]}</span><b>{v} %</b></div>)}</div>}
      </Paper>
      <Paper objet="La rue et les groupes d'intérêt" fem={pol.gender === 'F'}>
        <div className="small">Tension sociale : <b>{Math.round(s.govs['250']?.mods?.tension ?? 30)}/100</b></div>
        {mv.length ? mv.map((m: any) => <div key={m.id} className="tiny" style={{ margin: '3px 0' }}>✊ {m.name} · force {Math.round(m.strength)} · depuis le {fmtDay(s, m.since)}</div>) : <p className="tiny muted">Aucun mouvement en cours.</p>}
        <div className="journal-rule" />
        <div className="lobby-dots">{LOBBIES.slice(0, 10).map((l: any) => { const v = lobbyRel(s, pl, l.id); const n = Math.round((v + 100) / 40); return <div key={l.id} className="tiny"><span>{l.name}</span><b className="gold-ink">{'●'.repeat(n)}{'○'.repeat(5 - n)}</b></div>; })}</div>
      </Paper>
    </div>
  );
}

// ============================================================ Le Monde : le téléphone, les sommets, la défense
export function MondePanel() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  const setUI = useUI((x) => x.set);
  if (!ctx?.pl.elysee || !elyseeOn(ctx.s, ctx.pl)) return null;
  const { s, pl, pol } = ctx;
  const e = pl.elysee!;
  const d = e.defense;
  const calls = pl.inbox.filter((m) => !m.resolved && m.ref?.tpl === '_appel');
  const diplo = rdvUpcoming(s, pl, 365).filter((u) => /ce_|g7|g20|onu|otan|cop/.test(u.def.id)).slice(0, 5);
  const defense = async () => { const r = await dispatch({ t: 'act', act: 'conseil_defense' }); useGame.getState().notify(r.text); };
  return (
    <div className="grid g3 monde-el" style={{ gap: 14, marginBottom: 14 }}>
      <Paper objet={`Le poids de la France · ${Math.round(e.poids ?? 50)}/100`} fem={pol.gender === 'F'}>
        <div className="bar ink"><i style={{ width: (e.poids ?? 50) + '%' }} /></div>
        <div className="tiny caps-ink" style={{ marginTop: 10 }}>Le téléphone</div>
        {calls.length ? calls.map((m) => <button key={m.id} className="todo-line" onClick={() => { setUI({ selMsg: m.id }); setTab('inbox'); }}>📞 {m.from}</button>) : <p className="tiny muted">Pas d'appel en attente.</p>}
      </Paper>
      <Paper objet="Le calendrier diplomatique" fem={pol.gender === 'F'}>
        {diplo.length ? diplo.map((u) => <div key={u.def.id + u.day} className="date-line"><span className="tiny muted">{fmtDay(s, u.day)}</span><span className="small">{u.def.ico} {u.def.nom}</span></div>) : <p className="tiny muted">Rien de prévu.</p>}
        <div className="tiny muted" style={{ marginTop: 6 }}>Sommets européens réussis : {e.sommetsOk ?? 0}</div>
      </Paper>
      <Paper objet="La défense" fem={pol.gender === 'F'}>
        {d ? <>
          <div className="figs"><div className="fig"><span>Moral des armées</span><b>{Math.round(d.moral)}/100</b></div><div className="fig"><span>Menace</span><b className={d.menace > 60 ? 'bad' : ''}>{Math.round(d.menace)}/100</b></div><div className="fig"><span>Opérations réussies</span><b>{d.succes}</b></div><div className="fig"><span>Programmation militaire</span><b>{d.lpm ? 'votée' : 'non'}</b></div></div>
          {d.opex && <p className="small" style={{ marginTop: 6 }}>🎖️ Opération en cours, résultat vers le {fmtDay(s, d.opex.end)}.</p>}
        </> : <p className="tiny muted">Le chef d'état-major attend tes ordres.</p>}
        <button className="btn sm ink" style={{ marginTop: 8 }} onClick={defense}>Réunir le Conseil de défense</button>
      </Paper>
    </div>
  );
}

// ============================================================ La Presse : la parole présidentielle
export function PressePanel() {
  const ctx = useMe();
  if (!ctx?.pl.elysee || !elyseeOn(ctx.s, ctx.pl)) return null;
  const { s, pl, pol } = ctx;
  const x = Math.round(pl.elysee!.expo ?? 30);
  const topics = Object.entries(s.fr.topics ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k.replace('_', ' '));
  return (
    <Paper objet={`La parole présidentielle · exposition ${x}/100`} fem={pol.gender === 'F'} style={{ marginBottom: 14 }}>
      <div className="expo-bar"><i className="z1" /><i className="z2" /><i className="z3" /><b style={{ left: x + '%' }} /></div>
      <div className="row tiny muted" style={{ justifyContent: 'space-between' }}><span>Trop rare (« Où est le président ? »)</span><span>La zone idéale : 25 à 55</span><span>Hyperprésidence</span></div>
      <p className="small" style={{ marginTop: 8 }}>{x > 70 ? 'Tu parles trop : chaque allocution porte 30 % de moins, et la presse se moque.' : x < 15 ? 'Tu te fais rare. En crise, ton silence coûtera cher.' : 'Ta parole est rare et elle pèse. C\'est la bonne mesure.'}</p>
      <p className="tiny muted">On attend ta parole sur : {topics.join(', ') || '—'}. Un post présidentiel engage la France : prudence sur les réseaux.</p>
    </Paper>
  );
}

// ============================================================ Le Cabinet
export function CabinetPanel() {
  const ctx = useMe();
  if (!ctx?.pl.elysee?.cabinet || !elyseeOn(ctx.s, ctx.pl)) return null;
  const { pl, pol } = ctx;
  const prec = sgPrecision(pl);
  return (
    <Paper objet="Le cabinet de l'Élysée" fem={pol.gender === 'F'} style={{ marginBottom: 14 }}>
      <div className="grid g3" style={{ gap: 8 }}>
        {pl.elysee!.cabinet!.map((m) => (
          <div key={m.role} className="groupe-card">
            <div className="tiny caps-ink">{m.role}</div>
            <b className="small">{m.name}</b>
            {(['comp', 'loy', 'disc', 'risque'] as const).map((k) => <div key={k} className="pm-bar"><span>{{ comp: 'Compétence', loy: 'Loyauté', disc: 'Discrétion', risque: 'Risque' }[k]}</span><div className="bar ink"><i style={{ width: m[k] + '%', background: k === 'risque' && m[k] > 40 ? '#b5121b' : undefined }} /></div><b>{m[k]}</b></div>)}
          </div>
        ))}
      </div>
      <p className="tiny muted" style={{ marginTop: 8 }}>{prec >= 70 ? 'Ton secrétaire général est solide : les effets annoncés dans tes notes sont fiables.' : 'Ton secrétaire général est moyen : les effets annoncés peuvent se tromper de moitié.'} Plus un conseiller est risqué, plus une affaire peut le toucher.</p>
    </Paper>
  );
}

// ============================================================ Le Gouvernement : l'équilibre, l'usure, le grand remaniement
export function GouvPanel() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  if (!ctx?.pl.elysee || !elyseeOn(ctx.s, ctx.pl)) return null;
  const { s, pl, pol } = ctx;
  const e = pl.elysee!;
  const eq = equilibreGouv(s, pl);
  const u = Math.round(e.usureGouv ?? 0);
  const rem = async () => {
    if (!window.confirm('Un grand remaniement : cinq ministres changent. Capital politique −10. Continuer ?')) return;
    const r = await dispatch({ t: 'elysee', step: 'remaniement', msgId: '' });
    useGame.getState().notify(r.text.split('\n')[0]);
  };
  const g4 = (label: string, v: number, max: number, txt: string, ok: boolean) => <div className="eq-row"><span className="small">{label}</span><div className="bar ink"><i style={{ width: Math.min(100, (v / Math.max(1, max)) * 100) + '%', background: ok ? undefined : '#c9772b' }} /></div><span className="tiny">{txt} {ok ? '✓' : '⚠'}</span></div>;
  return (
    <Paper objet="L'équilibre du gouvernement" fem={pol.gender === 'F'} style={{ marginBottom: 14 }}>
      {g4('Parité', eq.f, eq.f + eq.h, `${eq.f} femmes / ${eq.h} hommes`, eq.pariteOk)}
      {g4('Alliés servis', eq.servis, eq.promis || 1, `${eq.servis} postes sur ${eq.promis} promis`, eq.alliesOk)}
      {g4('Régions', eq.regions, 13, `${eq.regions} régions représentées`, eq.regions >= 7)}
      {g4('Poids lourds', eq.poids, 6, `${eq.poids} ministres connus du public`, eq.poids >= 3)}
      <div className="row wrap" style={{ gap: 10, marginTop: 10 }}>
        <span className="small">Usure du gouvernement : <b className={u > 70 ? 'red-ink' : ''}>{u}/100</b>{u > 70 ? ' · la presse réclame un remaniement' : ''}</span>
        <button className="btn sm ink right" disabled={!!e.cohab} onClick={rem}>Grand remaniement (−10 capital)</button>
      </div>
      <p className="tiny muted" style={{ marginTop: 6 }}>Remplacer un ou deux ministres (remaniement technique) coûte 5 de capital. Changer de Premier ministre en coûte 20, mais donne un effet nouveauté.</p>
    </Paper>
  );
}

// ============================================================ L'Histoire
const PORTRAITS = [{ id: 'bureau', label: 'Au bureau, drapeaux derrière' }, { id: 'bibliotheque', label: 'Dans la bibliothèque' }, { id: 'jardin', label: 'Dans les jardins' }, { id: 'perron', label: 'Sur le perron' }];
interface Galerie { nom: string; annees: string; titre: string; portrait: string; savedAt: number }
function galerie(): Galerie[] { try { return JSON.parse(localStorage.getItem('pouvoir_galerie') ?? '[]'); } catch { return []; } }
export function HistoirePanel() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  const [gal, setGal] = useState<Galerie[]>(galerie());
  const e = ctx?.pl.elysee;
  const pi = useMemo(() => (ctx && e ? placeHistoire(ctx.s, ctx.pl) : null), [ctx?.s.day, e?.stage]);
  // à la fin du mandat, le portrait rejoint la galerie des présidents (sur cet appareil)
  useEffect(() => {
    if (!ctx || !e?.finale || !pi) return;
    const key = `${ctx.pol.name}-${e.since}`;
    const g = galerie();
    if (g.some((x) => `${x.nom}-${x.savedAt}` === key || (x.nom === ctx.pol.name && x.annees.startsWith(String(new Date(Date.parse(ctx.s.start) + e.since * 86400000).getUTCFullYear()))))) return;
    const y0 = new Date(Date.parse(ctx.s.start) + e.since * 86400000).getUTCFullYear();
    const y1 = new Date(Date.parse(ctx.s.start) + e.finale.day * 86400000).getUTCFullYear();
    const nv = [...g, { nom: ctx.pol.name, annees: `${y0}–${y1}`, titre: pi.titre, portrait: e.portrait ?? 'bureau', savedAt: e.since }];
    localStorage.setItem('pouvoir_galerie', JSON.stringify(nv));
    setGal(nv);
  }, [e?.finale?.day]);
  if (!ctx || !e || !pi) return null;
  const { s, pl, pol, party } = ctx;
  const fem = pol.gender === 'F';
  const prog = (party?.program ?? []).map((id) => PROGRAM_MEASURES.find((m) => m.id === id)).filter(Boolean) as typeof PROGRAM_MEASURES;
  const g = s.govs['250'];
  const statut = (id: string) => {
    const law = MEASURE_LAW[id];
    if (!law) return { k: 'o', t: 'à faire' };
    if (g?.laws.some((l) => l.id === law && l.status === 'adoptee')) return { k: 'ok', t: 'tenue' };
    const r = (s.reformes ?? []).find((x) => REF_BY_ID[x.id]?.loi === law);
    if (r?.status === 'encours') return { k: 'run', t: 'en cours' };
    if (r && r.status !== 'faite') return { k: 'ko', t: 'abandonnée' };
    return { k: 'o', t: 'à faire' };
  };
  const pk = promisesKept(s, pl);
  const got = e.medailles ?? {};
  const setPortrait = async (style: string) => { await dispatch({ t: 'elysee', step: 'portrait', msgId: '', data: { style } }); };
  return (
    <div className="histoire-el" style={{ marginBottom: 16 }}>
      <Paper objet={`Ta place dans l'Histoire · ${e.finale ? 'le verdict' : 'estimation actuelle'}`} fem={fem}>
        <div className="axes">{AXES.map((a) => <div key={a.k} className="axe"><span>{a.nom}</span><b className="gold-ink">{'★'.repeat(pi.ax[a.k])}{'☆'.repeat(5 - pi.ax[a.k])}</b></div>)}</div>
        <h3 className="histoire-titre">« {pi.titre} »{pi.pire && <small> · ou « {pi.pire} », selon ses adversaires</small>}</h3>
        <p className="histoire-para">{pi.para}</p>
      </Paper>
      <div className="grid g2" style={{ gap: 14, marginTop: 14 }}>
        <Paper objet={`Les promesses de campagne · ${pk.done} tenues sur ${pk.total}`} fem={fem}>
          {prog.length ? prog.map((m) => { const st = statut(m.id); return <div key={m.id} className={'promesse ' + st.k}><span>{st.k === 'ok' ? '✓' : st.k === 'ko' ? '✕' : st.k === 'run' ? '◐' : '○'}</span>{m.label}<i>{st.t}</i></div>; }) : <p className="small muted">Ton parti n'a pas de programme détaillé.</p>}
        </Paper>
        <Paper objet={`Les médailles du mandat · ${Object.keys(got).length}/${MEDAILLES.length}`} fem={fem}>
          <div className="medailles">{MEDAILLES.map((m) => <div key={m.id} className={'medaille' + (got[m.id] ? ' on' : '')} title={m.desc}><span>{m.ico}</span><b>{m.nom}</b><i>{got[m.id] ? fmtDay(s, got[m.id]) : m.desc}</i></div>)}</div>
        </Paper>
      </div>
      <Paper objet="Les grandes dates du mandat" fem={fem} style={{ marginTop: 14 }}>
        <div className="frise">{e.dates.map((d, i) => <div key={i} className="frise-item"><i>{/Crise|crise|gestion/.test(d.text) ? '🚨' : /Réforme|Loi/.test(d.text) ? '📜' : /sommet|Conseil européen|G7|G20/.test(d.text) ? '🌐' : /Médaille/.test(d.text) ? '🏅' : /Investiture|passation/i.test(d.text) ? '🏛️' : '•'}</i><span className="tiny muted">{fmtDay(s, d.day)}</span><span className="small">{d.text}</span></div>)}</div>
      </Paper>
      <div className="grid g2" style={{ gap: 14, marginTop: 14 }}>
        <Paper objet="Ton portrait officiel" fem={fem}>
          <div className={'portrait-officiel p-' + (e.portrait ?? 'bureau') + ((pl.flags.photoOfficielle ?? 50) >= 70 ? ' belle' : '')}><PolPortrait s={s} p={pol} size={92} /><span>{pol.name}</span></div>
          <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>{PORTRAITS.map((p) => <button key={p.id} className={'btn sm ' + ((e.portrait ?? 'bureau') === p.id ? 'ink' : 'ghost-ink')} onClick={() => setPortrait(p.id)}>{p.label}</button>)}</div>
        </Paper>
        <Paper objet="La galerie des présidents" fem={fem}>
          {gal.length ? <div className="galerie">{gal.map((x, i) => <div key={i} className={'galerie-item p-' + x.portrait}><b>{x.nom}</b><span className="tiny">{x.annees}</span><i className="tiny">« {x.titre} »</i></div>)}</div> : <p className="small muted">À la fin de ton mandat, ton portrait sera accroché ici, à côté de ceux de tes parties suivantes.</p>}
        </Paper>
      </div>
    </div>
  );
}

// ============================================================ le chef de l'opposition (jeu à deux)
export function OppositionPanel() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  if (!ctx || !oppositionRole(ctx.s, ctx.pl)) return null;
  const { s } = ctx;
  const pres = s.players.find((p) => p.elysee?.stage === 'ok')!;
  const g = s.govs['250'];
  const sv = g?.pmId ? censureSurvival(s, pres, g.pmId) : null;
  const go = async (step: 'motion' | 'contre_budget') => {
    if (step === 'motion' && !window.confirm('Déposer une motion de censure ? Il faut 289 voix pour renverser le gouvernement.')) return;
    const r = await dispatch({ t: 'elysee', step, msgId: '' });
    useGame.getState().notify(r.text);
  };
  return (
    <div className="card hl" style={{ marginBottom: 14 }}>
      <h3>🗳️ Le chef de l'opposition</h3>
      <p className="small muted">{pres.pseudo} est à l'Élysée. Toi, tu prépares la prochaine présidentielle. Chaque mardi, tu l'attaques aux questions au gouvernement. Une fois par an, un débat télévisé est possible si vous acceptez tous les deux.</p>
      <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
        <button className="btn primary" onClick={() => go('motion')}>Déposer une motion de censure{sv ? ` (~${sv.votes} voix aujourd'hui)` : ''}</button>
        <button className="btn ghost" onClick={() => go('contre_budget')}>Présenter un contre-budget</button>
      </div>
    </div>
  );
}

/** Le Premier ministre joueur (duo) voit la feuille de route partagée. */
export function DuoPanel() {
  const ctx = useMe();
  if (!ctx?.pl.matignon) return null;
  const { s, pl } = ctx;
  const pres = s.players.find((p) => p.id === pl.matignon!.presId);
  if (!pres?.elysee) return null;
  const prio = prioProgress(pres);
  return (
    <div className="card hl" style={{ marginBottom: 14 }}>
      <h3>🏛️ Matignon · {pl.matignon!.duo ? `le duo avec ${pres.pseudo}` : `cohabitation avec ${pres.pseudo}`}</h3>
      <p className="small muted">Confiance avec l'Élysée : {Math.round(pres.elysee.pmTrust)}/100.{pl.matignon!.duo ? ' Le président te donne une consigne chaque vendredi.' : ' Chaque mercredi, tu prépares le Conseil des ministres.'}</p>
      {pl.matignon!.duo && <div className="row wrap" style={{ gap: 12, marginTop: 6 }}>{prio.map(({ p, n }) => <span key={p.id} className="chip">{p.ico} {p.nom} {n}/3</span>)}</div>}
    </div>
  );
}

export { weekday, FxChips };
export type { Fx };
