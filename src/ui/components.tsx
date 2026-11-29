import React from 'react';
import type { Avatar, GameState, Politician } from '../engine/types';

import { normAvatar } from '../engine/style';
import { SKIN_TONES, HAIR_COLORS, OUTFIT_BY_ID, TIE_COLORS } from '../data/style';
export const SKINS = SKIN_TONES;
export const HAIRS = HAIR_COLORS;
export const SUITS = ['#1e2a44', '#2b2f36', '#3a2a4a', '#5a1f24', '#244a3a', '#3a3a28'];

/** Portrait vectoriel généré à partir de l'avatar (même style pour tous les persos). */
export function Portrait({ a: a0, size = 48, bg = '#1c2a48', name }: { a: Avatar; size?: number; bg?: string; name?: string }) {
  const a = normAvatar(a0);
  const skin = SKIN_TONES[a.skin % SKIN_TONES.length];
  const hair = HAIR_COLORS[a.hairColor % HAIR_COLORS.length];
  const o = OUTFIT_BY_ID[a.outfit!] ?? OUTFIT_BY_ID.costume;
  const cloth = o.colors[a.suit % o.colors.length];
  const dark = (c: string, k = 0.78) => {
    const n = parseInt(c.replace('#', ''), 16);
    const f = (v: number) => Math.round(v * k).toString(16).padStart(2, '0');
    return '#' + f((n >> 16) & 255) + f((n >> 8) & 255) + f(n & 255);
  };
  const shirt = o.id === 'doudoune' ? '#a9c4e0' : '#eef1f5';
  const tie = (a.tie ?? -1) >= 0 ? TIE_COLORS[(a.tie ?? 0) % TIE_COLORS.length] : null;
  const fw = a.face === 1 ? 31 : a.face === 2 ? 26 : 28.5;
  const gid = `pg${a.skin}${a.suit}${o.id}`;
  const hs = a.hairStyle;
  const gl = a.glassesStyle;
  const bd = a.beardStyle;
  return (
    <svg className="portrait" width={size} height={size} viewBox="0 0 100 100" aria-label={name}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={bg} stopOpacity="0.95" />
          <stop offset="1" stopColor="#070b14" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${gid})`} />
      {/* cheveux arrière (longs) */}
      {hs === 'long' && <path d="M27 46 C24 84 30 96 36 98 L64 98 C70 96 76 84 73 46 Z" fill={hair} />}
      {hs === 'mi_long' && <path d="M28 46 C26 70 30 78 36 80 L64 80 C70 78 74 70 72 46 Z" fill={hair} />}
      {hs === 'carre' && <path d="M27 44 C25 62 29 70 34 71 L66 71 C71 70 75 62 73 44 Z" fill={hair} />}
      {hs === 'queue' && <path d="M60 30 C82 34 80 62 72 74 C74 58 70 44 60 38 Z" fill={hair} />}
      {hs === 'afro' && <ellipse cx="50" cy="36" rx="30" ry="26" fill={hair} />}
      {/* buste */}
      <path d="M12 100 C14 77 29 70 50 70 C71 70 86 77 88 100 Z" fill={cloth} />
      {o.id === 'col_roule' && <rect x="40" y="62" width="20" height="13" rx="5" fill={dark(cloth, 0.9)} />}
      {o.id === 'streetwear' && <path d="M30 74 C36 64 64 64 70 74 C62 70 38 70 30 74 Z" fill={dark(cloth, 0.85)} />}
      {o.id === 'doudoune' && [78, 85, 92].map((y) => <path key={y} d={`M16 ${y} Q50 ${y - 4} 84 ${y}`} stroke={dark(cloth, 0.7)} strokeWidth="1.2" fill="none" />)}
      {['costume', 'costume_ouvert', 'tailleur', 'veste_jean', 'doudoune'].includes(o.id) && <path d="M42 70 L50 88 L58 70 Z" fill={shirt} />}
      {['costume', 'costume_ouvert', 'tailleur', 'veste_jean'].includes(o.id) && (
        <g fill={dark(cloth)}>
          <path d="M42 70 L50 90 L40 100 L33 74 Z" />
          <path d="M58 70 L50 90 L60 100 L67 74 Z" />
        </g>
      )}
      {o.id === 'costume' && tie && <path d="M48 73 L52 73 L53.5 76 L52 92 L50 95 L48 92 L46.5 76 Z" fill={tie} />}
      {['terrain', 'bleu_travail', 'martial'].includes(o.id) && (
        <g>
          <path d="M40 70 L50 78 L60 70 L60 74 L50 82 L40 74 Z" fill={dark(cloth, 0.85)} />
          <line x1="50" y1="80" x2="50" y2="100" stroke="#c8c8c8" strokeWidth="1" />
          <rect x="31" y="84" width="11" height="8" rx="1" fill={dark(cloth, 0.8)} />
          <rect x="58" y="84" width="11" height="8" rx="1" fill={dark(cloth, 0.8)} />
          {o.id === 'martial' && <g fill="#c9a227"><rect x="18" y="76" width="14" height="3" rx="1" /><rect x="68" y="76" width="14" height="3" rx="1" /></g>}
        </g>
      )}
      {a.pin && a.pin !== 'aucun' && (a.pin === 'europe' ? <circle cx="64" cy="80" r="2.6" fill="#1f3a9f" stroke="#e8c547" strokeWidth=".8" /> : a.pin === 'parti' ? <circle cx="64" cy="80" r="2.6" fill={bg} stroke="#fff" strokeWidth=".6" /> : <g><rect x="61.5" y="78" width="1.8" height="4" fill="#1f3a9f" /><rect x="63.3" y="78" width="1.8" height="4" fill="#fff" /><rect x="65.1" y="78" width="1.8" height="4" fill="#d23b3b" /></g>)}
      {/* cou et tête */}
      <rect x="44" y="57" width="12" height="15" rx="3" fill={skin} />
      <ellipse cx="50" cy="43" rx={fw / 2 + 4} ry="19.5" fill={skin} />
      <ellipse cx={50 - fw / 2 - 4} cy="45" rx="2.4" ry="4" fill={skin} />
      <ellipse cx={50 + fw / 2 + 4} cy="45" rx="2.4" ry="4" fill={skin} />
      {/* barbe */}
      {(bd === 'courte' || bd === 'longue') && <path d={bd === 'longue' ? 'M33 46 C33 74 44 80 50 80 C56 80 67 74 67 46 C64 58 58 61 50 61 C42 61 36 58 33 46 Z' : 'M33 46 C34 64 44 67 50 67 C56 67 66 64 67 46 C64 57 58 60 50 60 C42 60 36 57 33 46 Z'} fill={hair} opacity=".95" />}
      {bd === 'bouc' && <path d="M45 58 C46 66 54 66 55 58 C53 61 47 61 45 58 Z" fill={hair} />}
      {(bd === 'moustache' || bd === 'bouc' || bd === 'courte' || bd === 'longue') && <path d="M42.5 52.5 C46 50 54 50 57.5 52.5 C54 53.6 46 53.6 42.5 52.5 Z" fill={hair} />}
      {/* sourcils, yeux, nez, bouche */}
      <g fill={hair}><rect x="38" y="38.6" width="9" height="1.8" rx=".9" /><rect x="53" y="38.6" width="9" height="1.8" rx=".9" /></g>
      <ellipse cx="42.5" cy="44" rx="2.2" ry="2.5" fill="#1a1a1a" />
      <ellipse cx="57.5" cy="44" rx="2.2" ry="2.5" fill="#1a1a1a" />
      <path d="M50 45 L48 51 L51 51" stroke={dark(skin, 0.75)} strokeWidth="1.2" fill="none" strokeLinecap="round" />
      <path d="M45 55.5 Q50 58.5 55 55.5" stroke="#7a3b2e" strokeWidth="1.7" fill="none" strokeLinecap="round" />
      {/* cheveux avant */}
      {hs === 'court' && <path d="M31 41 C30 21 70 21 69 41 C66 31 60 28 50 28 C40 28 34 31 31 41 Z" fill={hair} />}
      {hs === 'raie' && <path d="M31 42 C29 20 71 19 69 42 C67 31 62 28 56 28 C50 29 44 33 38 31 C34 33 32 37 31 42 Z" fill={hair} />}
      {hs === 'degrade' && <path d="M33 37 C35 22 65 22 67 37 C60 31 40 31 33 37 Z" fill={hair} />}
      {hs === 'rase' && <path d="M31 40 C31 23 69 23 69 40 C63 33 37 33 31 40 Z" fill={hair} opacity=".45" />}
      {hs === 'degarni' && <g fill={hair} opacity=".9"><path d="M30 46 C29 36 33 32 36 31 C34 36 33 41 33 47 Z" /><path d="M70 46 C71 36 67 32 64 31 C66 36 67 41 67 47 Z" /></g>}
      {hs === 'boucles' && <g fill={hair}>{[32, 39, 46, 54, 61, 68].map((x, i) => <circle key={i} cx={x} cy={30 + (i % 2) * 3 - (i > 1 && i < 4 ? 3 : 0)} r="6" />)}</g>}
      {hs === 'afro' && <path d="M31 38 C33 28 67 28 69 38 C62 33 38 33 31 38 Z" fill={hair} />}
      {(hs === 'long' || hs === 'mi_long' || hs === 'carre') && <path d="M29 50 C25 18 75 18 71 50 L68 38 C64 31 52 29 44 32 C38 33 33 36 32 40 Z" fill={hair} />}
      {(hs === 'chignon' || hs === 'queue') && <path d="M31 42 C29 20 71 20 69 42 C66 32 60 29 50 29 C40 29 34 32 31 42 Z" fill={hair} />}
      {hs === 'chignon' && <circle cx="50" cy="21" r="7.5" fill={hair} />}
      {/* lunettes */}
      {gl && gl !== 'aucune' && (
        <g stroke={gl === 'fines' || gl === 'rondes' ? '#b8bcc6' : '#111'} strokeWidth={gl === 'epaisses' || gl === 'solaires' ? 2.4 : 1.2} fill={gl === 'solaires' ? 'rgba(10,14,20,.88)' : 'rgba(200,220,255,.12)'}>
          {gl === 'rondes' ? <><circle cx="42.5" cy="44.5" r="6" /><circle cx="57.5" cy="44.5" r="6" /></> : <><rect x="35.5" y="40" width="13" height="9" rx={gl === 'fines' ? 3.5 : 2} /><rect x="51.5" y="40" width="13" height="9" rx={gl === 'fines' ? 3.5 : 2} /></>}
          <path d="M48.5 44 L51.5 44" fill="none" />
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
