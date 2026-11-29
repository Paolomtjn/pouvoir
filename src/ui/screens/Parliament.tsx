import { useState, lazy, Suspense } from 'react';
import { useMe } from '../../store';
import { useUI } from '../uiState';
import { Tabs, visible } from '../components';
import FranceMap from '../FranceMap';

const Hemicycle = lazy(() => import('../three/Hemicycle'));

export default function Parliament() {
  const ctx = useMe()!;
  const { country } = ctx;
  const [ch, setCh] = useState(country.chambers[0]?.id ?? '');
  const lastVote = useUI((x) => x.lastVote);
  const [showVote, setShowVote] = useState(false);
  const chamber = country.chambers.find((c) => c.id === ch) ?? country.chambers[0];
  if (!chamber) return <p className="muted">Pas de parlement dans ce pays.</p>;
  const maj = Math.floor(chamber.seats / 2) + 1;
  const lastLeg = [...ctx.s.elections].reverse().find((e) => e.type === 'legislatives' && e.countryId === country.id && e.map);
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>{chamber.name}</h1>
          <div className="sub">{chamber.seats} sièges · majorité absolue : {maj}</div>
        </div>
        {lastVote && chamber === country.chambers[0] && <button className="btn" onClick={() => setShowVote(!showVote)}>{showVote ? 'Voir les groupes' : `Revoir le vote : ${lastVote.title}`}</button>}
      </div>
      {country.chambers.length > 1 && <Tabs value={ch} onChange={setCh} items={country.chambers.map((c) => ({ id: c.id, label: c.name }))} />}
      <div className="hemi-wrap">
        <Suspense fallback={null}>
          <Hemicycle groups={chamber.groups} votes={showVote && lastVote ? lastVote.votes : undefined} revealKey={showVote ? lastVote?.key : 0} />
        </Suspense>
      </div>
      {lastLeg && chamber === country.chambers[0] && (
        <div className="card" style={{ marginTop: 14 }}>
          <h3>{lastLeg.title} — le parti le plus représenté par département</h3>
          <FranceMap animate={false} map={Object.fromEntries(Object.entries(lastLeg.map!).map(([k, v]) => [k, visible(v)]))} legend={lastLeg.results.slice(0, 8).map((r) => ({ color: visible(r.color), label: r.name }))} />
        </div>
      )}
      <div className="card" style={{ marginTop: 14 }}>
        <h3>Groupes</h3>
        <div className="grid g3">
          {chamber.groups.filter((g) => g.seats > 0).map((g) => (
            <div key={g.id} className="row" style={{ gap: 10 }}>
              <span className="dot" style={{ background: g.color, width: 14, height: 14 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <b className="small">{g.short}</b> <span className="tiny muted ellipsis">{g.name}</span>
                <div className="bar" style={{ marginTop: 4 }}><i style={{ width: (g.seats / chamber.seats) * 100 * 3 + '%', maxWidth: '100%', background: g.color }} /></div>
              </div>
              <b className="num">{g.seats}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
