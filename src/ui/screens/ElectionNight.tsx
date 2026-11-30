import { useEffect, useState, lazy, Suspense } from 'react';
import { useGame, useMe } from '../../store';
import { PolPortrait, visible } from '../components';
import MapLayers from '../MapLayers';
import { tick, jingle, crowd, marseillaise } from '../sound';

const Hemicycle = lazy(() => import('../three/Hemicycle'));

export default function ElectionNight({ idx }: { idx: number }) {
  const ctx = useMe()!;
  const close = useGame((x) => x.closeOverlay);
  const { s } = ctx;
  const e = s.elections[idx];
  const [t, setT] = useState(10);
  const [grow, setGrow] = useState(false);
  const dispatch = useGame((x) => x.dispatch);
  useEffect(() => {
    if (t <= 0) {
      jingle();
      const e0 = s.elections[idx];
      const mine = e0?.results[0]?.id === ctx.pol.id || e0?.results[0]?.id === ctx.pol.partyId;
      setTimeout(() => crowd(2.8, true), 400);
      if (mine) setTimeout(() => marseillaise(), 1800);
      const id = setTimeout(() => setGrow(true), 300);
      return () => clearTimeout(id);
    }
    tick();
    const id = setTimeout(() => setT(t - 1), 700);
    return () => clearTimeout(id);
  }, [t]);
  // Échap ou Entrée : passer le compte à rebours, puis fermer
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' && ev.key !== 'Enter') return;
      if (t > 0) setT(0);
      else close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [t, close]);
  const recent = s.chat.filter((m) => m.text.startsWith('[réaction]') && Date.now() - m.t < 60000).slice(-6);
  if (!e) return null;
  const winner = e.results[0];
  const winPol = s.pols[winner.id];
  const isLeg = e.type === 'legislatives';
  const c = s.countries[e.countryId];
  return (
    <div className="overlay" onClick={() => t > 0 && setT(0)}>
      <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em', marginBottom: 10 }}>Soirée électorale · {c?.name}</div>
      <h1 style={{ fontSize: 30, marginBottom: 20, textAlign: 'center' }}>{e.title}</h1>
      {t > 0 ? (
        <>
          <div className="countdown">19:59:{(60 - t).toString().padStart(2, '0')}</div>
          <p className="muted" style={{ marginTop: 14 }}>Les bureaux de vote ferment… (touche pour passer)</p>
        </>
      ) : (
        <div className="reveal" style={{ width: 'min(900px, 94vw)' }}>
          <button className="btn overlay-close" onClick={close} aria-label="Fermer la soirée électorale">✕ Fermer</button>
          <div className="row" style={{ justifyContent: 'center', gap: 20, marginBottom: 24 }}>
            {winPol ? <PolPortrait s={s} p={winPol} size={140} /> : <div style={{ width: 120, height: 120, borderRadius: 16, background: winner.color }} />}
            <div>
              <div className="countdown" style={{ fontSize: 46 }}>20:00</div>
              <h2 style={{ fontSize: 32 }}>{winner.name}</h2>
              <div className="gold" style={{ fontSize: 24, fontWeight: 800 }}>{winner.pct.toFixed(2)} %</div>
              <div className="muted small">Participation : {e.turnout} %</div>
            </div>
          </div>
          {isLeg && c && (
            <div className="hemi-wrap" style={{ height: 260, marginBottom: 14 }}>
              <Suspense fallback={null}>
                <Hemicycle groups={c.chambers[0].groups} />
              </Suspense>
            </div>
          )}
          {e.map && Object.keys(e.map).length > 0 && (
            <div className="card" style={{ marginBottom: 14 }}>
              <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.12em', marginBottom: 6 }}>{isLeg ? 'Le parti en tête dans chaque département' : 'Le candidat en tête dans chaque département'}</div>
              <MapLayers s={s} pl={ctx.pl} e={e} />
            </div>
          )}
          <div className="card">
            {e.results.map((r) => (
              <div key={r.id} className={'resbar' + (r.id === ctx.pol.id || r.id === ctx.pol.partyId ? ' me' : '')}>
                <b className="ellipsis">{r.name}{r.id === ctx.pol.id || r.id === ctx.pol.partyId ? ' (toi)' : ''}</b>
                <div className="bar"><i style={{ width: grow ? Math.min(100, r.pct * (e.results.length <= 2 ? 1 : 2)) + '%' : '0%', background: r.color }} /></div>
                <b className="num">{r.pct.toFixed(1)} %{r.seats !== undefined ? ` · ${r.seats}` : ''}</b>
              </div>
            ))}
          </div>
          {s.players.length > 1 && (
            <div className="row" style={{ justifyContent: 'center', gap: 8, marginTop: 14 }}>
              {['🎉', '😱', '😂', '💀', '👏', '🤬'].map((e) => <button key={e} className="btn" style={{ fontSize: 22 }} onClick={() => dispatch({ t: 'chat', text: `[réaction] ${e}` })}>{e}</button>)}
            </div>
          )}
          {recent.length > 0 && <div className="center" style={{ marginTop: 8, fontSize: 18 }}>{recent.map((m, i) => <span key={i} style={{ marginRight: 10 }}>{s.players.find((p) => p.id === m.from)?.pseudo} {m.text.replace('[réaction] ', '')}</span>)}</div>}
          <div className="center" style={{ marginTop: 18 }}>
            <button className="btn primary lg" onClick={close}>Fermer</button>
          </div>
        </div>
      )}
    </div>
  );
}
