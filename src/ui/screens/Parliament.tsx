import { useState, lazy, Suspense } from 'react';
import { useMe } from '../../store';
import { useUI } from '../uiState';
import { Tabs, visible } from '../components';
import MapLayers from '../MapLayers';
import { deputes, circoLabel } from '../../engine/parlement';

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
          <MapLayers s={ctx.s} pl={ctx.pl} e={lastLeg} animate={false} />
        </div>
      )}
      {chamber === country.chambers[0] && <Deputes />}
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

function Deputes() {
  const ctx = useMe()!;
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const list = deputes(ctx.s, ctx.country);
  const groups = Object.fromEntries(ctx.country.chambers[0].groups.map((g) => [g.id, g]));
  const shown = list.filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase()) || circoLabel(d.circo).toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="row"><h3 style={{ margin: 0 }}>Les députés un par un ({list.length})</h3><button className="btn sm right" onClick={() => setOpen(!open)}>{open ? 'Fermer' : 'Voir la liste'}</button></div>
      {open && (
        <>
          <input className="input" placeholder="Chercher un nom ou un département…" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: '8px 0' }} />
          <p className="tiny muted">Les frondeurs votent parfois contre leur groupe. Personnages inventés.</p>
          <div style={{ maxHeight: 340, overflowY: 'auto' }}>
            {shown.map((d) => <div key={d.id} className="li small"><span className="dot" style={{ background: groups[d.groupId]?.color }} /><b style={{ width: 190 }} className="ellipsis">{d.name}</b><span className="muted" style={{ flex: 1 }}>{circoLabel(d.circo)}</span><span className="chip">{groups[d.groupId]?.short}</span><span className={'tiny ' + (d.rebel >= 0.3 ? 'bad' : 'muted')} style={{ width: 120, textAlign: 'right' }}>{d.trait}</span></div>)}
          </div>
        </>
      )}
    </div>
  );
}
