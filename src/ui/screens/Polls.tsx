import { crossedVote } from '../../engine/extras';
import { useState } from 'react';
import { useMe } from '../../store';
import { fmtDay } from '../../engine/core';
import { LineChart, Tabs, shortName, visible } from '../components';

export default function Polls() {
  const ctx = useMe()!;
  const { s, pol } = ctx;
  const [tab, setTab] = useState<'t1' | 't2' | 'liste'>('t1');
  const P = s.fr.pres;
  const colorOf = (id: string) => {
    const c = P.candidates.find((k) => k.polId === id);
    return visible((c && s.parties[c.partyId]?.color) || '#888');
  };
  const t1 = s.polls.filter((p) => p.kind === 'T1');
  const t2 = s.polls.filter((p) => p.kind === 'T2').slice(-20).reverse();
  const last = t1[t1.length - 1];
  const ids = last ? Object.keys(last.scores).sort((a, b) => last.scores[b] - last.scores[a]) : [];
  const series = ids.map((id) => ({ id, name: shortName(s.pols[id].name), color: id === pol.id ? '#f0d27a' : colorOf(id), pts: t1.filter((p) => p.scores[id] !== undefined).map((p) => [p.day, p.scores[id]] as [number, number]) }));
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>Sondages</h1>
          <div className="sub">Intentions de vote pour la présidentielle du 18 avril 2027. Marge d'erreur : environ ±2 à 3 points.</div>
        </div>
      </div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 't1', label: 'Premier tour' }, { id: 't2', label: 'Second tour' }, { id: 'liste', label: 'Tous les sondages' }]} />
      {tab === 't1' && (
        <div className="card">
          <LineChart series={series.slice(0, 10)} days={[t1[0]?.day ?? 0, Math.max(1, s.day)]} fmtX={(d) => fmtDay(s, d).split(' ').slice(0, 2).join(' ')} height={340} />
          {last && <p className="tiny muted" style={{ marginTop: 6 }}>Dernier sondage : {last.institute}, {fmtDay(s, last.day)}, {last.n} personnes interrogées.</p>}
        </div>
      )}
      {tab === 't2' && (
        <div className="grid g2">
          {t2.map((p, i) => {
            const [a, b] = Object.keys(p.scores);
            return (
              <div key={i} className="card tight">
                <div className="tiny muted">{p.institute} · {fmtDay(s, p.day)}</div>
                {[a, b].map((id) => (
                  <div key={id} className="resbar" style={{ gridTemplateColumns: '150px 1fr 54px', margin: '6px 0' }}>
                    <b className="small ellipsis">{s.pols[id].name}</b>
                    <div className="bar" style={{ height: 14 }}><i style={{ width: p.scores[id] + '%', background: colorOf(id) }} /></div>
                    <b className="num small">{p.scores[id]} %</b>
                  </div>
                ))}
              </div>
            );
          })}
          {!t2.length && <p className="muted">Pas encore de sondage de second tour.</p>}
        </div>
      )}
      {tab === 'liste' && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr className="muted">
                <th style={{ textAlign: 'left', padding: 6 }}>Institut</th>
                <th style={{ textAlign: 'left', padding: 6 }}>Date</th>
                {ids.slice(0, 10).map((id) => <th key={id} style={{ padding: 6, color: colorOf(id) }}>{shortName(s.pols[id].name)}</th>)}
              </tr>
            </thead>
            <tbody>
              {t1.slice().reverse().slice(0, 40).map((p, i) => (
                <tr key={i} style={{ borderTop: '1px solid var(--line)' }}>
                  <td style={{ padding: 6 }}>{p.institute}</td>
                  <td style={{ padding: 6 }} className="muted">{fmtDay(s, p.day)}</td>
                  {ids.slice(0, 10).map((id) => <td key={id} className="num center" style={{ padding: 6 }}>{p.scores[id] ?? '—'}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Crossed />
    </div>
  );
}

/** B-01 · les électeurs croisés : catégorie × territoire et × âge. */
function Crossed() {
  const ctx = useMe()!;
  const { s, pol } = ctx;
  const P = s.fr.pres;
  const ids = P.candidates.filter((c) => c.status !== 'retire').map((c) => c.polId).sort((a, b) => (b === pol.id ? 1 : 0) - (a === pol.id ? 1 : 0)).slice(0, 3);
  if (!ids.length) return null;
  const data = ids.map((id) => ({ id, ...crossedVote(s, id) }));
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h3>Qui vote pour qui ? Par territoire et par âge</h3>
      <p className="tiny muted" style={{ marginBottom: 8 }}>On croise les 9 catégories avec 4 types de territoire et 4 tranches d'âge : le « retraité rural » ne vote pas comme le « jeune de banlieue ».</p>
      <table className="small" style={{ width: '100%' }}>
        <thead><tr><th style={{ textAlign: 'left' }}></th>{data.map((d) => <th key={d.id} style={{ textAlign: 'right' }}>{s.pols[d.id].name.split(' ').slice(-1)[0]}</th>)}</tr></thead>
        <tbody>
          {data[0].territoires.map((t, i) => <tr key={t.name}><td>{t.name}</td>{data.map((d) => <td key={d.id} className="num" style={{ textAlign: 'right' }}>{d.territoires[i].v.toFixed(1)} %</td>)}</tr>)}
          {data[0].ages.map((t, i) => <tr key={t.name}><td>{t.name}</td>{data.map((d) => <td key={d.id} className="num" style={{ textAlign: 'right' }}>{d.ages[i].v.toFixed(1)} %</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
