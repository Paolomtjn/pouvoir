import { useGame, useMe } from '../../store';
import { candidacyOf, fmtDay, pollOf } from '../../engine/core';
import { expectedParrainages, deptsOf } from '../../engine/politics';
import { BALANCE } from '../../data/balance';
import { PolPortrait, Bar } from '../components';
import { ideoLabel } from '../../engine/ideology';
import { LIGNES, TONS } from '../../engine/v3';
import { SEGMENTS } from '../../data/france';
import { useState } from 'react';

export default function Campaign() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const showElection = useGame((x) => x.showElection);
  const { s, pol } = ctx;
  const P = s.fr.pres;
  const me = candidacyOf(s, pol.id);
  const steps = [
    { d: 0, t: 'Pré-campagne' },
    { d: P.parrOpen, t: 'Ouverture des parrainages' },
    { d: P.parrClose, t: 'Clôture des parrainages' },
    { d: P.listDay, t: 'Liste officielle' },
    { d: P.round1, t: '1er tour' },
    { d: P.round2, t: '2nd tour' },
  ];
  const showCounts = s.day >= P.parrOpen;
  const cands = P.candidates.filter((c) => c.status !== 'retire' || (P.r1 && P.r1[c.polId] !== undefined)).sort((a, b) => pollOf(s, b.polId) - pollOf(s, a.polId));
  const presElections = s.elections.map((e, i) => ({ e, i })).filter(({ e }) => e.countryId === '250');
  const declare = async () => {
    const r = await dispatch({ t: 'act', act: 'declarer' });
    useGame.getState().notify(r.text);
  };
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>Présidentielle 2027</h1>
          <div className="sub">1er tour le {fmtDay(s, P.round1, true)} · 2nd tour le {fmtDay(s, P.round2, true)}</div>
        </div>
        {!me && s.day < P.parrClose && <button className="btn primary lg" onClick={declare}>Déclarer ma candidature</button>}
      </div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          {steps.map((st, i) => {
            const done = s.day >= st.d;
            return (
              <div key={i} className="center" style={{ flex: 1 }}>
                <div style={{ height: 6, background: done ? 'var(--gold)' : 'var(--line)', borderRadius: 4, margin: '0 4px 8px' }} />
                <b className={'small ' + (done ? 'gold' : 'muted')}>{st.t}</b>
                <div className="tiny dim">{fmtDay(s, st.d)}</div>
              </div>
            );
          })}
        </div>
      </div>
      {presElections.length > 0 && (
        <div className="card hl" style={{ marginBottom: 14 }}>
          <h3>Résultats</h3>
          {presElections.map(({ e, i }) => (
            <div key={i} className="li">
              <b>{e.title}</b>
              <span className="muted small">{e.results.slice(0, 2).map((r) => `${r.name} ${r.pct.toFixed(1)} %`).join(' · ')}</span>
              <button className="btn sm right" onClick={() => showElection(i)}>Revoir la soirée</button>
            </div>
          ))}
        </div>
      )}
      {me && (
        <div className="grid g3" style={{ marginBottom: 14 }}>
          <div className="card">
            <h3>Départements couverts</h3>
            <b style={{ fontSize: 26 }} className={deptsOf(s, me) >= BALANCE.parrainagesDeptsMin ? 'good' : 'bad'}>{deptsOf(s, me)} / 101</b>
            <p className="tiny muted">Il faut des signatures d'au moins 30 départements (50 maximum par département). Les tournées des maires élargissent ton maillage.</p>
          </div>
          <div className="card">
            <h3>Compte de campagne</h3>
            <b style={{ fontSize: 26 }} className={(me.spent ?? 0) - (me.hidden ?? 0) > BALANCE.plafond1 ? 'bad' : ''}>{((me.spent ?? 0) - (me.hidden ?? 0)).toFixed(2)} M€</b>
            <span className="muted small"> / plafond {BALANCE.plafond1} M€</span>
            <p className="tiny muted">Au-dessus du plafond : compte rejeté, pas de remboursement, voire inéligibilité. Au-dessus de 5 % des voix, l'État rembourse jusqu'à 47,5 %.</p>
          </div>
          <div className="card">
            <h3>Temps de parole (Arcom)</h3>
            <b style={{ fontSize: 26 }}>{Math.round(me.arcom ?? 0)} min</b>
            <p className="tiny muted">Compté pendant la campagne officielle (après la liste officielle). Si tu dépasses trop les autres, les chaînes ne peuvent plus t'inviter.</p>
          </div>
        </div>
      )}
      <StrategyCard />
      <div className="card">
        <h3>Candidat·es {showCounts ? '— parrainages validés' : '— promesses de parrainages (estimation)'}</h3>
        {cands.map((c) => {
          const p = s.pols[c.polId];
          const party = s.parties[c.partyId];
          const n = showCounts ? c.parrainages : Math.round(expectedParrainages(s, c));
          const mine = c.polId === pol.id;
          return (
            <div key={c.polId} className="li" style={mine ? { background: 'rgba(212,175,55,.06)' } : undefined}>
              <PolPortrait s={s} p={p} size={40} />
              <div style={{ width: 230, minWidth: 0 }}>
                <b className="ellipsis" style={{ display: 'block' }}>{p.name}{mine ? ' (toi)' : ''}</b>
                <div className="tiny muted ellipsis">{party?.short} · {ideoLabel(p.ideo)} · {c.status === 'pressenti' ? 'pas encore déclaré·e' : c.status === 'retire' ? 'éliminé·e' : 'candidat·e'}</div>
              </div>
              <div style={{ flex: 1 }}>
                <Bar v={Math.min(n, 1000)} max={1000} color={n >= 500 ? 'var(--green)' : 'var(--orange)'} />
                <div className="tiny muted" style={{ marginTop: 3 }}>{n} {showCounts ? 'parrainages' : 'estimés'} · {deptsOf(s, c)} départements {c.validated && '✅'}</div>
              </div>
              <b className="gold num" style={{ width: 60, textAlign: 'right' }}>{P.r1?.[c.polId] !== undefined ? P.r1[c.polId].toFixed(1) : pollOf(s, c.polId)} %</b>
            </div>
          );
        })}
        <p className="tiny dim" style={{ marginTop: 10 }}>Il faut 500 signatures d'élus (maires, parlementaires, conseillers…) venant d'au moins 30 départements. Les petits candidats et les nouveaux partis galèrent : fais des tournées des maires.</p>
      </div>
    </div>
  );
}

/** K-26 · la tactique de campagne, comme la tactique d'un match. */
export function StrategyCard() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const cur = ctx.pl.strategy ?? { ligne: 'rassembler', ton: 'apaise', cible: 'retraites' };
  const [st, setSt] = useState(cur);
  const changed = st.ligne !== cur.ligne || st.ton !== cur.ton || st.cible !== cur.cible || !ctx.pl.strategy;
  const save = async () => useGame.getState().notify((await dispatch({ t: 'strategy', strategy: st })).text);
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h3>Ta stratégie de campagne</h3>
      <p className="tiny muted" style={{ marginBottom: 10 }}>Comme une tactique de match : elle agit un peu chaque semaine, sans te coûter de créneau.</p>
      <div className="grid g3">
        <div>
          <div className="small muted" style={{ marginBottom: 6 }}>Ligne</div>
          {LIGNES.map((l) => (
            <button key={l.id} data-noconfirm className={'choice' + (st.ligne === l.id ? ' on' : '')} style={{ marginBottom: 6, width: '100%' }} onClick={() => setSt({ ...st, ligne: l.id })}>
              <div><div className="t">{st.ligne === l.id ? '● ' : ''}{l.name}</div><div className="tiny muted">{l.desc}</div></div>
            </button>
          ))}
        </div>
        <div>
          <div className="small muted" style={{ marginBottom: 6 }}>Ton</div>
          {TONS.map((l) => (
            <button key={l.id} data-noconfirm className={'choice' + (st.ton === l.id ? ' on' : '')} style={{ marginBottom: 6, width: '100%' }} onClick={() => setSt({ ...st, ton: l.id })}>
              <div><div className="t">{st.ton === l.id ? '● ' : ''}{l.name}</div><div className="tiny muted">{l.desc}</div></div>
            </button>
          ))}
        </div>
        <div>
          <div className="small muted" style={{ marginBottom: 6 }}>Catégorie visée {st.ligne !== 'cibler' && <span className="dim">(si tu choisis « Cibler »)</span>}</div>
          <select value={st.cible} onChange={(e) => setSt({ ...st, cible: e.target.value })} style={{ width: '100%' }} disabled={st.ligne !== 'cibler'}>
            {SEGMENTS.map((sg) => <option key={sg.id} value={sg.id}>{sg.name}</option>)}
          </select>
          <button className="btn primary" style={{ marginTop: 12, width: '100%' }} disabled={!changed} onClick={save}>{ctx.pl.strategy ? 'Changer de stratégie' : 'Adopter cette stratégie'}</button>
        </div>
      </div>
    </div>
  );
}
