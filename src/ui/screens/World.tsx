import { useCallback, useMemo, useState, lazy, Suspense } from 'react';
import { useGame, useMe } from '../../store';
import { isHeadOfState } from '../../engine/core';
import { regimeLabel, democracyLabel, Stat, PolPortrait } from '../components';
import { useUI } from '../uiState';
import { centroidOf } from '../three/Globe';

const Globe = lazy(() => import('../three/Globe'));
type Mode = 'regime' | 'relations' | 'guerres' | 'eco';

function hsl(h: number, s: number, l: number) {
  return `hsl(${h},${s}%,${l}%)`;
}

export default function World() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const tick = useGame((x) => x.tick);
  const { s, pl, country } = ctx;
  const sel = useUI((x) => x.worldSel) ?? country.id;
  const setUI = useUI((x) => x.set);
  const [mode, setMode] = useState<Mode>('regime');
  const chef = isHeadOfState(s, pl);
  const others = s.players.filter((p) => p.id !== pl.id).map((p) => p.countryId);
  const colorOf = useCallback(
    (id: string) => {
      const c = s.countries[id];
      if (!c) return '#1b2338';
      if (id === country.id) return '#d4af37';
      if (others.includes(id)) return '#e879f9';
      if (mode === 'regime') return hsl(c.democracy * 1.2, 45, 26 + c.democracy * 0.12);
      if (mode === 'guerres') return c.atWar.length ? '#b91c1c' : c.stability < 25 ? '#9a3412' : '#22314f';
      if (mode === 'eco') return hsl(Math.max(0, Math.min(130, (c.growth + 2) * 18)), 50, 30);
      const key = c.id < country.id ? `${c.id}|${country.id}` : `${country.id}|${c.id}`;
      const r = s.rel[key] ?? (c.bloc === country.bloc ? 40 : c.democracy < 30 ? -20 : 0);
      return hsl(60 + r * 0.6, 50, 30);
    },
    [mode, country.id, tick],
  );
  const markers = useMemo(
    () =>
      Object.values(s.countries)
        .filter((c) => c.atWar.length)
        .map((c) => {
          const ll = centroidOf(c.id);
          return ll ? { lon: ll[0], lat: ll[1], color: '#ff4d4d' } : null;
        })
        .filter(Boolean) as { lon: number; lat: number; color: string }[],
    [tick],
  );
  const c = s.countries[sel];
  const leader = c?.leaderId ? s.pols[c.leaderId] : undefined;
  const demo = c ? democracyLabel(c.democracy) : null;
  const key = c ? (c.id < country.id ? `${c.id}|${country.id}` : `${country.id}|${c.id}`) : '';
  const act = async (a: string) => useGame.getState().notify((await dispatch({ t: 'act', act: a, target: sel })).text);
  return (
    <div className="globe-wrap">
      <Suspense fallback={<p className="muted" style={{ padding: 30 }}>Chargement du globe…</p>}>
        <Globe colorOf={colorOf} colorKey={mode + tick} selected={sel} onSelect={(id) => setUI({ worldSel: id })} focus={sel} markers={markers} distance={3.1} />
      </Suspense>
      <div className="globe-tools tabs">
        {([['regime', 'Régimes'], ['relations', 'Relations'], ['guerres', 'Conflits'], ['eco', 'Croissance']] as [Mode, string][]).map(([m, l]) => (
          <button key={m} className={'tab' + (mode === m ? ' on' : '')} onClick={() => setMode(m)}>{l}</button>
        ))}
      </div>
      <div className="legend">
        <div className="row" style={{ gap: 6 }}><span className="dot" style={{ background: '#d4af37' }} /> Ton pays</div>
        {others.length > 0 && <div className="row" style={{ gap: 6 }}><span className="dot" style={{ background: '#e879f9' }} /> L'autre joueur</div>}
        <div className="row" style={{ gap: 6 }}><span className="dot" style={{ background: '#ff4d4d' }} /> En guerre</div>
      </div>
      {c && (
        <div className="globe-panel fadein" key={c.id}>
          <h2 style={{ fontSize: 22 }}>{c.name}</h2>
          <div className="row wrap" style={{ gap: 6, margin: '8px 0 12px' }}>
            <span className="chip">{regimeLabel(c.regime)}</span>
            <span className="chip" style={{ color: demo!.c }}>{demo!.t}</span>
            <span className="chip">{c.bloc}</span>
          </div>
          {leader && (
            <div className="row" style={{ marginBottom: 12 }}>
              <PolPortrait s={s} p={leader} size={46} />
              <div><b>{c.leader}</b><div className="tiny muted">{c.leaderTitle}</div></div>
            </div>
          )}
          <Stat label="Démocratie" v={c.democracy} />
          <Stat label="Stabilité" v={c.stability} />
          <Stat label="Popularité" v={c.approval} suffix="%" />
          <Stat label="Armée" v={c.military} color="var(--blue)" />
          <Stat label="Technologie" v={c.tech} color="var(--blue)" />
          <div className="sep" />
          <div className="grid g2 small" style={{ gap: 6 }}>
            <span className="muted">Population</span><b>{c.pop >= 1 ? Math.round(c.pop) : c.pop.toFixed(1)} M</b>
            <span className="muted">PIB</span><b>{Math.round(c.gdp).toLocaleString('fr-FR')} Md$</b>
            <span className="muted">Croissance</span><b>{c.growth.toFixed(1)} %</b>
            <span className="muted">Chômage</span><b>{c.unemployment.toFixed(1)} %</b>
            <span className="muted">Dette</span><b>{Math.round(c.debt)} %</b>
            {c.nextElection && <><span className="muted">Élections</span><b>{c.nextElection.split('-').reverse().join('/')}</b></>}
            {c.id !== country.id && <><span className="muted">Relations</span><b>{Math.round(s.rel[key] ?? 0)}</b></>}
          </div>
          {c.atWar.length > 0 && <p className="small bad" style={{ marginTop: 10 }}>⚔️ En conflit avec : {c.atWar.map((w) => s.countries[w]?.name).join(', ')}</p>}
          {c.notes && <p className="small muted" style={{ marginTop: 10 }}>{c.notes}</p>}
          {c.parties.length > 0 && (
            <>
              <div className="sep" />
              <h3>Partis</h3>
              {(c.chambers[0]?.groups ?? []).filter((g) => g.seats > 0).sort((a, b) => b.seats - a.seats).slice(0, 7).map((g) => (
                <div key={g.id} className="row small" style={{ margin: '4px 0' }}>
                  <span className="dot" style={{ background: g.color }} />
                  <span className="ellipsis">{g.name}</span>
                  <b className="right num">{g.seats}</b>
                </div>
              ))}
            </>
          )}
          {chef && c.id !== country.id && (
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn sm primary" disabled={pl.creneaux < 2} onClick={() => act('visite')}>Visite d'État (2 ⏱)</button>
              <button className="btn sm danger" disabled={pl.creneaux < 1} onClick={() => act('sanctions')}>Sanctions (1 ⏱)</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
