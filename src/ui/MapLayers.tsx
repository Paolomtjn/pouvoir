// 2A-37 · Les couches de la carte de France : résultat, abstention, progression, force de ton parti, tes déplacements.
import { useState } from 'react';
import type { GameState, Player, ElectionResult } from '../engine/types';
import FranceMap from './FranceMap';
import { visible } from './components';
import { DEPTS, familyOfParty } from '../data/departements';

const scale = (v: number, c1: [number, number, number], c2: [number, number, number]) => {
  const t = Math.max(0, Math.min(1, v));
  const c = c1.map((x, i) => Math.round(x + (c2[i] - x) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};

export default function MapLayers({ s, pl, e, animate = true }: { s: GameState; pl: Player; e: ElectionResult; animate?: boolean }) {
  const [layer, setLayer] = useState<'res' | 'abst' | 'prog' | 'parti' | 'visites'>('res');
  const prev = [...s.elections].reverse().find((x) => x !== e && x.type === e.type && x.countryId === e.countryId && x.day < e.day && x.map);
  const party = pl.partyId ? s.parties[pl.partyId] : null;
  const fam = party ? familyOfParty(party.id, party.ideo) : null;
  const myColor = party ? visible(party.color) : '';
  let map: Record<string, string> = {};
  let legend: { color: string; label: string }[] | undefined;
  if (layer === 'res') {
    map = Object.fromEntries(Object.entries(e.map ?? {}).map(([k, v]) => [k, visible(v)]));
    legend = e.results.slice(0, 8).map((r) => ({ color: visible(r.color), label: r.name }));
  } else if (layer === 'abst') {
    for (const d of DEPTS) {
      const ab = (100 - e.turnout) / 100 + (d.lean.rn - 1) * 0.15 - (d.lean.c - 1) * 0.1;
      map[d.code] = scale((ab - 0.15) / 0.35, [30, 41, 59], [239, 68, 68]);
    }
  } else if (layer === 'prog') {
    for (const d of DEPTS) {
      const now = visible(e.map?.[d.code] ?? '');
      const before = prev?.map?.[d.code] ? visible(prev.map[d.code]) : '';
      map[d.code] = !prev ? '#334155' : now === myColor && before !== myColor ? '#22c55e' : before === myColor && now !== myColor ? '#ef4444' : now === before ? '#334155' : '#f59e0b';
    }
    legend = [{ color: '#22c55e', label: 'Gagné par ton camp' }, { color: '#ef4444', label: 'Perdu par ton camp' }, { color: '#f59e0b', label: 'Changé de camp' }, { color: '#334155', label: 'Inchangé' }];
  } else if (layer === 'parti') {
    for (const d of DEPTS) map[d.code] = fam ? scale((d.lean[fam] - 0.6) / 1, [30, 41, 59], [212, 175, 55]) : '#334155';
  } else {
    const max = Math.max(1, ...Object.values(pl.visits ?? {}));
    for (const d of DEPTS) map[d.code] = (pl.visits?.[d.code] ?? 0) ? scale((pl.visits![d.code]) / max, [59, 130, 246], [212, 175, 55]) : '#1e293b';
  }
  return (
    <div>
      <div className="row wrap" style={{ gap: 6, marginBottom: 8, justifyContent: 'center' }}>
        {[['res', 'Résultat'], ['abst', 'Abstention'], ['prog', 'Progression'], ['parti', 'Force de ton camp'], ['visites', 'Tes déplacements']].map(([id, l]) => <button key={id} className={'btn sm ' + (layer === id ? 'primary' : 'ghost')} onClick={() => setLayer(id as any)}>{l}</button>)}
      </div>
      <FranceMap key={layer} map={map} legend={legend} animate={animate && layer === 'res'} />
      {layer === 'prog' && !prev && <p className="tiny muted center">Pas encore d'élection du même type à comparer.</p>}
      {layer === 'visites' && !Object.keys(pl.visits ?? {}).length && <p className="tiny muted center">Tu n'as pas encore fait de meeting ou de déplacement.</p>}
    </div>
  );
}
