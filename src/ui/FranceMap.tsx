// U-09 · La carte de France qui s'allume à 20 h, département par département.
import { useEffect, useMemo, useState } from 'react';
import { geoConicConformal, geoPath } from 'd3-geo';
import { Delaunay } from 'd3-delaunay';
import { DEPTS } from '../data/departements';
import outline from '../data/json/france-outline.json';

const W = 420;
const H = 420;

export default function FranceMap({ map, animate = true, legend, onSelect, selected }: { map: Record<string, string>; animate?: boolean; legend?: { color: string; label: string }[]; onSelect?: (code: string) => void; selected?: string | null }) {
  const [lit, setLit] = useState(!animate);
  useEffect(() => {
    if (!animate) return;
    const id = setTimeout(() => setLit(true), 150);
    return () => clearTimeout(id);
  }, [animate]);
  const geo = useMemo(() => {
    const gj = { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: (outline as any).polygons.map((p: number[][]) => [p]) } } as any;
    const proj = geoConicConformal().parallels([44, 49]).rotate([-3, 0]).fitExtent([[8, 8], [W - 8, H - 8]], gj);
    const path = geoPath(proj);
    const pts = DEPTS.map((d) => proj([d.lon, d.lat]) as [number, number]);
    const vor = Delaunay.from(pts).voronoi([0, 0, W, H]);
    const cells = DEPTS.map((d, i) => ({ code: d.code, name: d.name, path: vor.renderCell(i), delay: ((i * 7919) % 97) * 22 }));
    return { outline: path(gj) ?? '', cells };
  }, []);
  // compter les départements gagnés par couleur
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const v of Object.values(map)) c[v] = (c[v] ?? 0) + 1;
    return c;
  }, [map]);
  return (
    <div className="row" style={{ gap: 14, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: 'min(360px, 80vw)', height: 'auto' }} role="img" aria-label="Carte des résultats par département">
        <defs>
          <clipPath id="fr-clip">
            <path d={geo.outline} />
          </clipPath>
        </defs>
        <path d={geo.outline} fill="#0f172a" />
        <g clipPath="url(#fr-clip)">
          {geo.cells.map((c) => (
            <path key={c.code} d={c.path} fill={lit ? map[c.code] ?? '#334155' : '#1e293b'} stroke={selected === c.code ? '#fff' : '#0b1220'} strokeWidth={selected === c.code ? 2.5 : 0.8} onClick={() => onSelect?.(c.code)} style={{ transition: 'fill .5s ease', transitionDelay: animate ? `${c.delay}ms` : '0ms', cursor: onSelect ? 'pointer' : undefined }}>
              <title>{c.name}</title>
            </path>
          ))}
        </g>
        <path d={geo.outline} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={1.2} />
      </svg>
      {legend && (
        <div className="small" style={{ minWidth: 160 }}>
          {legend.filter((l) => counts[l.color]).map((l) => (
            <div key={l.label} className="row" style={{ gap: 8, marginBottom: 4 }}>
              <span style={{ width: 12, height: 12, borderRadius: 3, background: l.color, display: 'inline-block' }} />
              <span>{l.label}</span>
              <b className="right num">{counts[l.color]} dép.</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
