import React from 'react';
import type { Avatar, GameState, Politician } from '../engine/types';

export const SKINS = ['#f6d7c3', '#eec1a0', '#d9a27c', '#b97c56', '#8d5a3b', '#5e3b26'];
export const HAIRS = ['#1b1b1b', '#4a3222', '#8a5a2b', '#c99a58', '#d8d2c8', '#8c8c8c'];
export const SUITS = ['#1e2a44', '#2b2f36', '#3a2a4a', '#5a1f24', '#244a3a', '#3a3a28'];

/** Portrait vectoriel généré à partir de l'avatar (même style pour tous les persos). */
export function Portrait({ a, size = 48, bg = '#1c2a48', name }: { a: Avatar; size?: number; bg?: string; name?: string }) {
  const skin = SKINS[a.skin % SKINS.length];
  const hair = HAIRS[a.hairColor % HAIRS.length];
  const suit = SUITS[a.suit % SUITS.length];
  const fw = a.face === 1 ? 30 : a.face === 2 ? 26 : 28;
  return (
    <svg className="portrait" width={size} height={size} viewBox="0 0 100 100" aria-label={name}>
      <defs>
        <linearGradient id={`g${a.skin}${a.suit}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={bg} stopOpacity="0.9" />
          <stop offset="1" stopColor="#070b14" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#g${a.skin}${a.suit})`} />
      <path d="M14 100 C16 76 30 70 50 70 C70 70 84 76 86 100 Z" fill={suit} />
      <path d="M43 70 L50 84 L57 70 Z" fill="#e8ecf2" />
      <path d="M48 74 L50 92 L52 74 Z" fill={bg} />
      <rect x="44" y="58" width="12" height="14" fill={skin} />
      <ellipse cx="50" cy="44" rx={fw / 2 + 4} ry="19" fill={skin} />
      {a.hair === 0 && <path d="M32 40 C32 22 68 22 68 40 C66 32 60 29 50 29 C40 29 34 32 32 40 Z" fill={hair} />}
      {a.hair === 1 && <path d="M31 44 C28 20 72 18 69 44 C67 34 62 30 50 31 C38 30 33 34 31 44 Z" fill={hair} />}
      {a.hair === 2 && <path d="M33 38 C36 26 64 26 67 38 C60 33 40 33 33 38 Z" fill={hair} opacity=".85" />}
      {a.hair === 3 && <path d="M30 46 C26 16 74 16 70 46 L68 36 C60 30 40 30 32 36 Z" fill={hair} />}
      {a.hair === 4 && <path d="M29 62 C22 24 78 24 71 62 L66 44 C64 34 36 34 34 44 Z" fill={hair} />}
      {a.hair === 5 && <path d="M30 50 C26 18 74 18 70 50 C69 36 62 31 50 31 C38 31 31 36 30 50 Z M66 30 C78 34 76 52 72 58 Z" fill={hair} />}
      {a.hair >= 6 && <path d="M28 72 C20 20 80 20 72 72 L68 46 C65 33 35 33 32 46 Z" fill={hair} />}
      {a.beard && <path d="M36 50 C38 66 62 66 64 50 C60 60 40 60 36 50 Z" fill={hair} opacity=".9" />}
      <ellipse cx="43" cy="45" rx="2.2" ry="2.6" fill="#1a1a1a" />
      <ellipse cx="57" cy="45" rx="2.2" ry="2.6" fill="#1a1a1a" />
      <path d="M44 55 Q50 58 56 55" stroke="#7a3b2e" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {a.glasses && (
        <g stroke="#111" strokeWidth="1.6" fill="rgba(200,220,255,.15)">
          <rect x="36.5" y="40.5" width="12" height="9" rx="3" />
          <rect x="51.5" y="40.5" width="12" height="9" rx="3" />
          <path d="M48.5 44 L51.5 44" />
        </g>
      )}
    </svg>
  );
}

export function PolPortrait({ s, p, size = 48 }: { s: GameState; p: Politician; size?: number }) {
  const color = p.partyId ? s.parties[p.partyId]?.color : '#2a3550';
  return <Portrait a={p.avatar} size={size} bg={color ?? '#2a3550'} name={p.name} />;
}

export function Bar({ v, max = 100, color = 'var(--gold)', h = 8 }: { v: number; max?: number; color?: string; h?: number }) {
  const pct = Math.max(0, Math.min(100, (v / max) * 100));
  return (
    <div className="bar" style={{ height: h }}>
      <i style={{ width: pct + '%', background: color }} />
    </div>
  );
}

export function Stat({ label, v, max = 100, color, suffix = '', range }: { label: string; v: number; max?: number; color?: string; suffix?: string; range?: [number, number] }) {
  const c = color ?? (v / max > 0.66 ? 'var(--green)' : v / max > 0.4 ? 'var(--gold)' : 'var(--red)');
  return (
    <div className="stat">
      <span className="muted">{label}</span>
      {range ? (
        <div className="bar">
          <i style={{ marginLeft: range[0] + '%', width: Math.max(4, range[1] - range[0]) + '%', background: 'repeating-linear-gradient(90deg, var(--gold) 0 6px, rgba(212,175,55,.4) 6px 10px)' }} />
        </div>
      ) : (
        <Bar v={v} max={max} color={c} />
      )}
      <b>{range ? `${range[0]}–${range[1]}` : Math.round(v) + suffix}</b>
    </div>
  );
}

/** Jauge signée (-100..100) */
export function Signed({ v, label }: { v: number; label: string }) {
  const pct = (Math.max(-100, Math.min(100, v)) + 100) / 2;
  return (
    <div className="stat">
      <span className="muted">{label}</span>
      <div className="bar" style={{ background: 'linear-gradient(90deg, rgba(239,68,68,.25), #0a1020 50%, rgba(34,197,94,.25))' }}>
        <i style={{ position: 'absolute', left: `calc(${pct}% - 3px)`, width: 6, background: v >= 0 ? 'var(--green)' : 'var(--red)' }} />
      </div>
      <b className={v >= 0 ? 'good' : 'bad'}>{v > 0 ? '+' : ''}{Math.round(v)}</b>
    </div>
  );
}

export function leanColor(l: number) {
  // -1 gauche (rouge) -> 0 centre (or) -> +1 droite (bleu)
  const t = (l + 1) / 2;
  const a = [220, 38, 38];
  const m = [212, 175, 55];
  const b = [37, 99, 235];
  const mix = (x: number[], y: number[], k: number) => x.map((v, i) => Math.round(v + (y[i] - v) * k));
  const c = t < 0.5 ? mix(a, m, t * 2) : mix(m, b, (t - 0.5) * 2);
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Courbe des sondages. */
export function LineChart({ series, height = 260, days, fmtX }: { series: { id: string; name: string; color: string; pts: [number, number][] }[]; height?: number; days: [number, number]; fmtX: (d: number) => string }) {
  const W = 760;
  const H = height;
  const pad = { l: 34, r: 110, t: 12, b: 26 };
  const maxV = Math.max(10, ...series.flatMap((s) => s.pts.map((p) => p[1]))) * 1.1;
  const x = (d: number) => pad.l + ((d - days[0]) / Math.max(1, days[1] - days[0])) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / maxV) * (H - pad.t - pad.b);
  const ticks = [0, 10, 20, 30, 40, 50].filter((t) => t < maxV);
  const xt = 5;
  const lastLabels = series
    .map((s) => ({ s, last: s.pts[s.pts.length - 1] }))
    .filter((o) => o.last)
    .sort((a, b) => b.last[1] - a.last[1]);
  const placed: number[] = [];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#1d2945" />
          <text x={pad.l - 6} y={y(t) + 4} fill="#5d6b88" fontSize="11" textAnchor="end">{t}%</text>
        </g>
      ))}
      {Array.from({ length: xt }, (_, i) => days[0] + ((days[1] - days[0]) * i) / (xt - 1)).map((d, i) => (
        <text key={i} x={x(d)} y={H - 6} fill="#5d6b88" fontSize="11" textAnchor="middle">{fmtX(Math.round(d))}</text>
      ))}
      {series.map((s) => (
        <polyline key={s.id} fill="none" stroke={s.color} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" points={s.pts.map((p) => `${x(p[0])},${y(p[1])}`).join(' ')} />
      ))}
      {lastLabels.map(({ s, last }) => {
        let yy = y(last[1]);
        for (const p of placed) if (Math.abs(p - yy) < 13) yy = p + 13;
        placed.push(yy);
        return (
          <g key={s.id + 'l'}>
            <circle cx={x(last[0])} cy={y(last[1])} r={3.5} fill={s.color} />
            <text x={W - pad.r + 8} y={yy + 4} fill={s.color} fontSize="12" fontWeight="700">{s.name} {last[1]}%</text>
          </g>
        );
      })}
    </svg>
  );
}

export function Section({ title, children, right, className = '' }: { title: string; children: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <div className={'card ' + className}>
      <div className="row" style={{ marginBottom: 12 }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        {right && <div className="right">{right}</div>}
      </div>
      {children}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; badge?: number }[] }) {
  return (
    <div className="tabs">
      {items.map((it) => (
        <button key={it.id} className={'tab' + (value === it.id ? ' on' : '')} onClick={() => onChange(it.id)}>
          {it.label} {it.badge ? <span className="badge" style={{ marginLeft: 6 }}>{it.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Nom court : « Le Pen », « Mélenchon », « Villepin ». */
export function shortName(name: string) {
  const w = name.split(' ');
  if (w.length <= 1) return name;
  let rest = w.slice(1).join(' ');
  if (rest.startsWith('de ')) rest = rest.slice(3);
  return rest;
}

/** Éclaircit une couleur trop sombre pour qu'elle reste lisible sur fond sombre. */
export function visible(hex: string) {
  const m = hex.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.38) {
    const k = (0.42 - lum) / (1 - lum) + 0.15;
    r = Math.round(r + (255 - r) * k);
    g = Math.round(g + (255 - g) * k);
    b = Math.round(b + (255 - b) * k);
  }
  return `rgb(${r},${g},${b})`;
}

export const money = (m: number) => (m >= 1 ? `${m.toFixed(2)} M€` : `${Math.round(m * 1000)} k€`);
export const pct = (v: number, d = 1) => `${v.toFixed(d)} %`;

export function regimeLabel(r: string) {
  return (
    {
      presidentiel: 'Régime présidentiel',
      semi_presidentiel: 'Semi-présidentiel',
      parlementaire: 'Parlementaire',
      monarchie_parlementaire: 'Monarchie parlementaire',
      monarchie_absolue: 'Monarchie absolue',
      parti_unique: 'Parti unique',
      junte: 'Junte militaire',
      theocratie: 'Théocratie',
      collegial: 'Gouvernement collégial',
    } as Record<string, string>
  )[r] ?? r;
}

export function democracyLabel(d: number) {
  if (d >= 85) return { t: 'Démocratie libérale', c: '#22c55e' };
  if (d >= 65) return { t: 'Démocratie imparfaite', c: '#84cc16' };
  if (d >= 45) return { t: 'Régime hybride', c: '#f59e0b' };
  if (d >= 25) return { t: 'Régime autoritaire', c: '#f97316' };
  return { t: 'Dictature', c: '#ef4444' };
}

export function reliability(p: Politician, knowledge: number) {
  const L = p.stats.loyaute;
  const C = p.stats.competence;
  const U = p.stats.imprevisibilite;
  if (knowledge < 35) return 'Tu le/la connais encore mal.';
  if (L > 70 && C < 50) return 'Fidèle, fera ce que tu demandes… mais limité·e.';
  if (L > 70 && C >= 65) return 'Pilier : loyal·e et efficace.';
  if (L < 45 && C >= 65) return 'Brillant·e mais à surveiller : peut te trahir.';
  if (U > 55 && C >= 55) return 'Imprévisible, mais fait passer les textes.';
  if (U > 55) return 'Électron libre.';
  if (p.stats.ambition > 80) return 'Très ambitieux·se : vise ta place.';
  return 'Profil classique.';
}

export function knownRange(v: number, knowledge: number): [number, number] | undefined {
  const w = Math.round((100 - knowledge) / 3);
  if (w <= 3) return undefined;
  const lo = Math.max(0, Math.min(100 - w * 2, v - w + ((v * 7) % 5) - 2));
  return [Math.round(lo), Math.round(Math.min(100, lo + w * 2))];
}
