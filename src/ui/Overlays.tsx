// Les surcouches de confort : « Précédemment dans Pouvoir… » (2K-03), premiers pas par écran (2Q-01), tutoriel (T-01),
// décisions en attente (2Q-03), sélection de départ à deux (2P-01), résumé de l'avance rapide (2E-08).
import { useEffect, useState } from 'react';
import { useGame, useMe } from '../store';
import { previously } from '../engine/vie';
import { blockers } from '../engine/sim';
import { prologueScenes } from '../engine/prologue';
import { fmtDay } from '../engine/core';
import { useUI } from './uiState';
import aideJson from '../data/json/aide.json';
import tutoJson from '../data/json/tutoriel.json';
import newsJson from '../data/json/nouveautes.json';

const AIDE = (aideJson as any).aide as Record<string, string>;
const TUTO = (tutoJson as any).steps as { tab: string; t: string }[];

export function Previously() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  const [lines, setLines] = useState<string[] | null>(null);
  useEffect(() => {
    if (!ctx) return;
    if (ctx.pl.lastSeen && ctx.s.day - ctx.pl.lastSeen.day >= 1) setLines(previously(ctx.s, ctx.pl));
    else dispatch({ t: 'seen' });
  }, [ctx?.pl.id]);
  if (!lines || !ctx) return null;
  return (
    <div className="overlay" onClick={() => { setLines(null); dispatch({ t: 'seen' }); }}>
      <div className="card" style={{ width: 'min(620px, 94vw)' }}>
        <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Précédemment dans Pouvoir…</div>
        {lines.map((l, i) => <p key={i} className={i === 0 ? '' : 'small'} style={{ marginTop: 8, animation: `fade .5s ease ${i * 0.35}s both` }}>{l}</p>)}
        <button className="btn primary" style={{ marginTop: 16 }} onClick={() => { setLines(null); dispatch({ t: 'seen' }); }}>Reprendre la partie</button>
      </div>
    </div>
  );
}

export function FirstVisit({ tab }: { tab: string }) {
  const key = 'pouvoir_aide_' + tab;
  const [seen, setSeen] = useState(() => !!localStorage.getItem(key));
  useEffect(() => setSeen(!!localStorage.getItem(key)), [tab]);
  if (seen || !AIDE[tab] || localStorage.getItem('pouvoir_tuto')) return null;
  return (
    <div className="card hl fadein" style={{ marginBottom: 12, display: 'flex', gap: 12, alignItems: 'center' }}>
      <span style={{ fontSize: 22 }}>💡</span>
      <p className="small" style={{ flex: 1 }}>{AIDE[tab]}</p>
      <button className="btn sm" onClick={() => { localStorage.setItem(key, '1'); setSeen(true); }}>Compris</button>
    </div>
  );
}

export function Tutorial() {
  const setTab = useGame((x) => x.setTab);
  const [step, setStep] = useState(() => Number(localStorage.getItem('pouvoir_tuto') ?? -1));
  useEffect(() => {
    if (step >= 0 && TUTO[step]) setTab(TUTO[step].tab);
  }, [step]);
  if (step < 0 || !TUTO[step]) return null;
  const next = () => {
    const n = step + 1;
    if (n >= TUTO.length) { localStorage.removeItem('pouvoir_tuto'); setStep(-1); return; }
    localStorage.setItem('pouvoir_tuto', String(n));
    setStep(n);
  };
  return (
    <div style={{ position: 'fixed', right: 18, bottom: 18, zIndex: 90, width: 'min(380px, 90vw)' }} className="card hl fadein">
      <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.15em' }}>Tutoriel · {step + 1}/{TUTO.length}</div>
      <p className="small" style={{ margin: '8px 0' }}>{TUTO[step].t}</p>
      <div className="row"><button className="btn sm ghost" onClick={() => { localStorage.removeItem('pouvoir_tuto'); setStep(-1); }}>Passer</button><button className="btn sm primary right" onClick={next}>{step + 1 >= TUTO.length ? 'Terminer' : 'Suivant'}</button></div>
    </div>
  );
}

export function PendingDecisions() {
  const ctx = useMe()!;
  const setTab = useGame((x) => x.setTab);
  const setUI = useUI((x) => x.set);
  const [open, setOpen] = useState(false);
  const { s, pl } = ctx;
  const list = pl.inbox.filter((m) => (m.choices || m.kind === 'nego' || m.kind === 'debate') && !m.resolved).sort((a, b) => (a.expires ?? 9e9) - (b.expires ?? 9e9));
  if (!list.length) return null;
  const block = new Set(blockers(s, pl).map((m) => m.id));
  return (
    <div style={{ position: 'relative' }}>
      <button className="btn sm" onClick={() => setOpen(!open)} title="Décisions en attente">📌 {list.length}</button>
      {open && (
        <div className="card" style={{ position: 'absolute', right: 0, top: 36, width: 340, zIndex: 95, maxHeight: 360, overflowY: 'auto' }}>
          <b className="small">Décisions en attente</b>
          {list.map((m) => (
            <div key={m.id} className="li click small" onClick={() => { setUI({ selMsg: m.id }); setTab(m.kind === 'debate' ? 'debat' : 'inbox'); setOpen(false); }}>
              <span>{block.has(m.id) ? '🔴' : '🟡'}</span>
              <span className="ellipsis" style={{ flex: 1 }}>{m.subject}</span>
              <span className="tiny muted">{m.expires !== undefined ? `avant le ${fmtDay(s, m.expires)}` : ''}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DraftOverlay() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  if (!ctx) return null;
  const d = ctx.s.draft;
  if (!d || d.done) return null;
  const hot = useGame.getState().role === 'hotseat';
  const mine = d.turn === ctx.pl.id || hot;
  const turnName = ctx.s.players.find((p) => p.id === d.turn)?.pseudo;
  const pick = async (id: string) => {
    const me0 = useGame.getState().me;
    if (hot) useGame.setState({ me: d.turn } as any);
    const r = await dispatch({ t: 'draft', pick: id });
    if (hot) useGame.setState({ me: me0 } as any);
    useGame.getState().notify(r.text);
  };
  return (
    <div className="overlay">
      <div className="card" style={{ width: 'min(760px, 96vw)', maxHeight: '88vh', overflowY: 'auto' }}>
        <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Sélection de départ · choix {d.round + 1}/6</div>
        <h2 style={{ margin: '6px 0 10px' }}>{hot ? `Au tour de ${turnName}` : mine ? 'À toi de choisir' : `${turnName} choisit…`}</h2>
        <p className="small muted" style={{ marginBottom: 10 }}>Chacun son tour : un conseiller, un allié ou une région forte. Ce que tu prends, l'autre ne l'aura pas.</p>
        {ctx.s.players.map((p) => <p key={p.id} className="tiny">{p.pseudo} : {d.picks[p.id]?.length ? d.picks[p.id].join(', ') : '—'}</p>)}
        <div className="grid g2" style={{ marginTop: 10 }}>
          {d.pool.map((x) => (
            <button key={x.id} className="choice" disabled={!mine} onClick={() => pick(x.id)}>
              <div><div className="tiny gold">{x.kind === 'staff' ? 'Conseiller' : x.kind === 'allie' ? 'Allié·e' : 'Région'}</div><div className="t small">{x.label}</div></div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** 2B-16 · le prologue : une année dans ton ancien métier, avant d'entrer en politique. */
export function PrologueOverlay() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  const [res, setRes] = useState<string | null>(null);
  if (!ctx) return null;
  const pr = ctx.pl.prologue;
  if (!pr || (pr.done && !res)) return null;
  const scenes = prologueScenes(ctx.s, ctx.pl);
  const sc = scenes[Math.min(pr.step, scenes.length - 1)];
  const choose = async (id: string) => setRes((await dispatch({ t: 'prologue', choice: id })).text);
  return (
    <div className="overlay">
      <div className="card" style={{ width: 'min(640px, 96vw)', maxHeight: '88vh', overflowY: 'auto' }}>
        <div className="row">
          <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Prologue · ta vie d'avant · {Math.min(pr.step + (res ? 0 : 1), scenes.length)}/{scenes.length}</div>
          {!pr.done && <button className="btn sm ghost right" onClick={() => choose('_skip')}>Passer le prologue</button>}
        </div>
        {res ? (
          <>
            <h2 style={{ margin: '8px 0' }}>{pr.done ? 'Ta nouvelle vie commence' : 'Ce que ça a changé'}</h2>
            <p style={{ marginBottom: 10 }}>{res}</p>
            {pr.done && pr.log.length > 0 && <div className="tiny muted" style={{ marginBottom: 10 }}>{pr.log.map((l) => <div key={l}>• {l}</div>)}</div>}
            <button className="btn primary" onClick={() => setRes(null)}>{pr.done ? 'Entrer en politique →' : 'Suite →'}</button>
          </>
        ) : (
          <>
            <h2 style={{ margin: '8px 0' }}>{sc.title}</h2>
            <p style={{ marginBottom: 12 }}>{sc.text}</p>
            <div className="col">
              {sc.choices.map((c) => <button key={c.id} className="choice" onClick={() => choose(c.id)}><div className="t small">{c.label}</div></button>)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function FFSummary() {
  const sum = useGame((x) => (x as any).ffSummary) as { from: number; to: number; lines: string[] } | null;
  const ctx = useMe();
  if (!sum || !ctx) return null;
  return (
    <div className="overlay" onClick={() => useGame.setState({ ffSummary: null } as any)}>
      <div className="card" style={{ width: 'min(620px, 94vw)' }}>
        <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Avance rapide</div>
        <h2 style={{ margin: '6px 0' }}>Du {fmtDay(ctx.s, sum.from)} au {fmtDay(ctx.s, sum.to)}</h2>
        {sum.lines.map((l, i) => <p key={i} className="small" style={{ marginTop: 6 }}>{l}</p>)}
        <button className="btn primary" style={{ marginTop: 14 }}>Continuer</button>
      </div>
    </div>
  );
}

/** 2Q-10 · une nouvelle version est prête, avec la liste des nouveautés. */
export function UpdateBanner() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(true);
    window.addEventListener('pouvoir-update', f);
    return () => window.removeEventListener('pouvoir-update', f);
  }, []);
  if (!on) return null;
  const n = newsJson as any;
  return (
    <div className="card hl" style={{ position: 'fixed', left: 16, bottom: 16, zIndex: 120, width: 'min(420px, 92vw)' }}>
      <b>✨ Une nouvelle version de Pouvoir est prête ({n.version})</b>
      <ul className="small" style={{ margin: '6px 0' }}>{(n.nouveautes as string[]).slice(0, 5).map((x) => <li key={x}>{x}</li>)}</ul>
      <div className="row"><button className="btn sm ghost" onClick={() => setOn(false)}>Plus tard</button><button className="btn sm primary right" onClick={() => location.reload()}>Recharger maintenant</button></div>
    </div>
  );
}
