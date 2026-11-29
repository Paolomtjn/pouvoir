import { useGame, useMe } from '../../store';
import { candidacyOf, fmtDay, pollOf } from '../../engine/core';
import { expectedParrainages } from '../../engine/politics';
import { PolPortrait, Bar } from '../components';
import { ideoLabel } from '../../engine/ideology';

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
                <div className="tiny muted" style={{ marginTop: 3 }}>{n} {showCounts ? 'parrainages' : 'estimés'} {c.validated && '✅'}</div>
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
