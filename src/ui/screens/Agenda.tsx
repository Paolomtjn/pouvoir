import { useState } from 'react';
import { useGame, useMe } from '../../store';
import { ACTS, type ActDef } from '../../engine/sim';
import { isHeadOfState, candidacyOf } from '../../engine/core';
import { THEMES } from '../../data/themes';
import { FR_CITIES, FR_REGIONS } from '../../data/france';
import { LAWS } from '../../data/laws';
import { PolPortrait, leanColor } from '../components';
import { lean } from '../../engine/media';
import { ideoLabel } from '../../engine/ideology';

export default function Agenda() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl, pol, country } = ctx;
  const chef = isHeadOfState(s, pl);
  const [open, setOpen] = useState<string | null>(null);
  const [results, setResults] = useState<{ label: string; text: string; ok: boolean }[]>([]);
  const multi = s.players.length > 1;
  const cand = candidacyOf(s, pol.id);
  const acts = ACTS.filter((a) => {
    if (a.who === 'chef' && !chef) return false;
    if (a.who === 'candidat' && chef) return false;
    if (a.target === 'player' && !multi) return false;
    if (a.id === 'declarer' && (country.id !== '250' || cand)) return false;
    if (a.id === 'retirer' && !cand) return false;
    if (a.id === 'dissoudre' && country.id !== '250' && country.regime === 'presidentiel') return false;
    return true;
  });

  const run = async (a: ActDef, target?: string, extra?: any) => {
    const r = await dispatch({ t: 'act', act: a.id, target, extra });
    setResults((x) => [{ label: a.label, text: r.text, ok: r.ok }, ...x].slice(0, 12));
    if (!r.ok) useGame.getState().notify(r.text);
    setOpen(null);
  };

  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>Agenda</h1>
          <div className="sub">Il te reste <b className="gold">{pl.creneaux}</b> créneau{pl.creneaux > 1 ? 'x' : ''} cette semaine. Ils se rechargent chaque lundi.</div>
        </div>
      </div>
      {results.length > 0 && (
        <div className="card hl" style={{ marginBottom: 14 }}>
          <h3>Comptes rendus</h3>
          {results.map((r, i) => (
            <div key={i} className="li small fadein">
              <b style={{ minWidth: 150 }}>{r.label}</b>
              <span className={r.ok ? '' : 'bad'}>{r.text}</span>
            </div>
          ))}
        </div>
      )}
      <div className="grid g3">
        {acts.map((a) => (
          <div key={a.id} className={'card' + (open === a.id ? ' hl' : '')}>
            <div className="row">
              <b style={{ fontSize: 16 }}>{a.label}</b>
              <div className="right row" style={{ gap: 4 }}>
                {a.cost > 0 && <span className="chip gold">{a.cost} ⏱</span>}
                {a.money && <span className="chip">{a.money} M€</span>}
              </div>
            </div>
            <p className="small muted" style={{ margin: '6px 0 10px' }}>{a.desc}</p>
            {open === a.id ? (
              <Target a={a} onRun={(t, e) => run(a, t, e)} onCancel={() => setOpen(null)} />
            ) : (
              <button className="btn sm block" disabled={pl.creneaux < a.cost} onClick={() => (a.target ? setOpen(a.id) : run(a))}>
                {a.target ? 'Choisir…' : 'Lancer'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Target({ a, onRun, onCancel }: { a: ActDef; onRun: (target?: string, extra?: any) => void; onCancel: () => void }) {
  const ctx = useMe()!;
  const { s, pl, pol, country } = ctx;
  const [theme, setTheme] = useState(THEMES[0].id);
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const fr = country.id === '250';
  if (a.target === 'city' || a.target === 'region') {
    const list = fr ? (a.target === 'city' ? FR_CITIES : FR_REGIONS) : ['la capitale', 'le nord', 'le sud', 'l\'est', 'l\'ouest', 'une zone rurale'];
    return (
      <div className="col">
        <select className="input" onChange={(e) => onRun(e.target.value)} defaultValue="">
          <option value="" disabled>Choisir…</option>
          {list.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'theme' || a.target === 'stance') {
    const th = THEMES.find((t) => t.id === theme)!;
    return (
      <div className="col">
        <select className="input" value={theme} onChange={(e) => setTheme(e.target.value)}>
          {THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {a.target === 'theme' ? (
          <button className="btn sm primary" onClick={() => onRun(theme)}>Travailler ce dossier</button>
        ) : (
          th.stances.slice().sort((x, y) => lean(x.ideo) - lean(y.ideo)).map((st) => (
            <button key={st.id} className="choice" style={{ padding: '8px 10px', minHeight: 0 }} onClick={() => onRun(theme, st.id)}>
              <span className="dot" style={{ background: leanColor(lean(st.ideo)) }} />
              <div><div className="small t">{st.label}</div><div className="tiny muted">« {st.quote} »</div></div>
            </button>
          ))
        )}
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'pol') {
    let pool = Object.values(s.pols).filter((p) => p.countryId === country.id && p.alive && p.id !== pol.id && !p.playerId);
    if (a.id === 'sonder') {
      const g = s.govs[country.id];
      const ids = new Set([g?.pmId, ...(g?.ministers.map((m) => m.polId) ?? [])]);
      pool = pool.filter((p) => ids.has(p.id));
    }
    if (a.id === 'debaucher') pool = pool.filter((p) => p.partyId !== pl.partyId);
    if (a.id === 'retirer') pool = s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== pol.id).map((c) => s.pols[c.polId]);
    pool = pool.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase())).sort((x, y) => y.notoriete - x.notoriete).slice(0, 40);
    return (
      <div className="col">
        <input className="input" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ maxHeight: 260, overflowY: 'auto' }}>
          {pool.map((p) => (
            <div key={p.id} className="li click" onClick={() => onRun(p.id)}>
              <PolPortrait s={s} p={p} size={32} />
              <div style={{ minWidth: 0 }}>
                <div className="small ellipsis"><b>{p.name}</b></div>
                <div className="tiny muted ellipsis">{p.partyId ? s.parties[p.partyId]?.short : 'SE'} · {p.role} · {ideoLabel(p.ideo)}</div>
              </div>
            </div>
          ))}
        </div>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'country') {
    const list = Object.values(s.countries).filter((c) => c.id !== country.id && c.pop > 1 && (!q || c.name.toLowerCase().includes(q.toLowerCase()))).sort((x, y) => y.gdp - x.gdp).slice(0, 40);
    return (
      <div className="col">
        <input className="input" placeholder="Rechercher un pays…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ maxHeight: 240, overflowY: 'auto' }}>
          {list.map((c) => {
            const key = c.id < country.id ? `${c.id}|${country.id}` : `${country.id}|${c.id}`;
            return (
              <div key={c.id} className="li click" onClick={() => onRun(c.id)}>
                <b className="small">{c.name}</b>
                <span className="tiny muted right">relations {Math.round(s.rel[key] ?? 0)}</span>
              </div>
            );
          })}
        </div>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'law') {
    return (
      <div className="col">
        <select className="input" defaultValue="" onChange={(e) => onRun(e.target.value)}>
          <option value="" disabled>Quelle loi soumettre au peuple ?</option>
          {LAWS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'player') {
    return (
      <div className="col">
        {a.id === 'p2_alliance' && <textarea className="input" rows={3} placeholder="Ta proposition (facultatif)" value={text} onChange={(e) => setText(e.target.value)} />}
        <button className="btn sm primary" onClick={() => onRun(undefined, { text })}>Confirmer</button>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  return null;
}
