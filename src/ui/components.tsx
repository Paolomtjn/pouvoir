import React from 'react';
import type { Avatar, GameState, Politician } from '../engine/types';

import { normAvatar } from '../engine/style';
import { SKIN_TONES, HAIR_COLORS, OUTFIT_BY_ID, TIE_COLORS, EYE_COLORS, SHIRT_COLORS } from '../data/style';
export const SKINS = SKIN_TONES;
export const HAIRS = HAIR_COLORS;
export const SUITS = ['#1e2a44', '#2b2f36', '#3a2a4a', '#5a1f24', '#244a3a', '#3a3a28'];

/** Portrait vectoriel généré à partir de l'avatar (même style pour tous les persos). */
export function Portrait({ a: a0, size = 48, bg = '#1c2a48', name }: { a: Avatar; size?: number; bg?: string; name?: string }) {
  const a = normAvatar(a0);
  const skin = SKIN_TONES[a.skin % SKIN_TONES.length];
  const hair = HAIR_COLORS[a.hairColor % HAIR_COLORS.length];
  const eye = EYE_COLORS[(a.eyeColor ?? 1) % EYE_COLORS.length];
  const o = OUTFIT_BY_ID[a.outfit!] ?? OUTFIT_BY_ID.costume;
  const cloth = o.colors[a.suit % o.colors.length];
  const dark = (c: string, k = 0.78) => {
    const n = parseInt(c.replace('#', ''), 16);
    const f = (v: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, '0');
    return '#' + f((n >> 16) & 255) + f((n >> 8) & 255) + f(n & 255);
  };
  const shirt = a.shirt ? SHIRT_COLORS[a.shirt % SHIRT_COLORS.length] : o.id === 'doudoune' ? '#a9c4e0' : o.id === 'tailleur' ? '#f3eee6' : '#eef1f5';
  const smile = a.smile ?? 0;
  const eyeK = [0.85, 1, 1.15][a.eyeSize ?? 1] ?? 1;
  const lipK = [0.7, 1, 1.35][a.lips ?? 1] ?? 1;
  const noseK = a.nose ?? 1;
  const tilt = [-0.6, 1.2, -1.6][a.browArch ?? 0] ?? 0;
  const vol = [-1.5, 0, 2][a.hairVolume ?? 1] ?? 0;
  const tie = (a.tie ?? -1) >= 0 && o.tie ? TIE_COLORS[(a.tie ?? 0) % TIE_COLORS.length] : null;
  const age = a.age ?? 45;
  // forme du visage : demi-largeur aux tempes, largeur de la mâchoire, hauteur du menton
  const FS = [{ w: 17.5, jaw: 10, chin: 63 }, { w: 18, jaw: 14, chin: 62 }, { w: 15.8, jaw: 9, chin: 64.5 }, { w: 19.2, jaw: 13, chin: 61.5 }][a.face ?? 0] ?? { w: 17.5, jaw: 10, chin: 63 };
  const w = FS.w + ((a.build ?? 1) - 1) * 0.9 + ((a.cheeks ?? 1) - 1) * 0.8;
  const jaw = FS.jaw + ((a.build ?? 1) - 1) * 0.9 + ((a.cheeks ?? 1) - 1) * 1.5;
  const chin = FS.chin + ((a.chin ?? 1) - 1) * 0.8;
  const face = `M${50 - w} 42 C${50 - w} 28 ${50 - w * 0.6} 22.5 50 22.5 C${50 + w * 0.6} 22.5 ${50 + w} 28 ${50 + w} 42 C${50 + w} 52 ${50 + jaw} ${chin - 5} 50 ${chin} C${50 - jaw} ${chin - 5} ${50 - w} 52 ${50 - w} 42 Z`;
  const gid = `pg${a.skin}${a.suit}${o.id}${(bg ?? '').replace('#', '')}`;
  const hs = a.hairStyle!;
  const gl = a.glassesStyle;
  const bd = a.beardStyle;
  const brow = 1.4 + (a.brows ?? 1) * 0.6;
  const browC = ['#d8d2c8', '#f1ede4', '#e2c27d', '#c99a58'].includes(hair) ? dark(hair, 0.65) : hair;
  const lip = dark(skin, 0.72);
  const line = dark(skin, 0.84);
  // le haut de la tête (les cheveux courts suivent cette forme)
  const cap = (top0: number, front: number, side: number, top = top0 - vol) => `M${50 - w - 1} ${side} C${50 - w - 2} ${top + 6} ${50 - w * 0.55} ${top} 50 ${top} C${50 + w * 0.55} ${top} ${50 + w + 2} ${top + 6} ${50 + w + 1} ${side} C${50 + w - 1} ${front + 2} ${50 + w * 0.5} ${front} 50 ${front} C${50 - w * 0.5} ${front} ${50 - w + 1} ${front + 2} ${50 - w - 1} ${side} Z`;
  const beardPath = (low: number) => `M${50 - w + 0.5} 44 C${50 - w + 1} 54 ${50 - jaw - 2} ${chin + low - 4} 50 ${chin + low} C${50 + jaw + 2} ${chin + low - 4} ${50 + w - 1} 54 ${50 + w - 0.5} 44 C${50 + w - 4} 50 ${56} 51 50 51.5 C${44} 51 ${50 - w + 4} 50 ${50 - w + 0.5} 44 Z`;
  return (
    <svg className="portrait" width={size} height={size} viewBox="0 0 100 100" aria-label={name}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={bg} stopOpacity="0.95" />
          <stop offset="1" stopColor="#070b14" />
        </linearGradient>
        <radialGradient id={gid + 'f'} cx="0.45" cy="0.4" r="0.7">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.18" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${gid})`} />
      {/* cheveux de derrière */}
      {(hs === 'long' || hs === 'ondule') && <path d={`M${50 - w - 2} 44 C${50 - w - 6} 84 ${50 - w} 97 ${50 - w + 4} 99 L${50 + w - 4} 99 C${50 + w} 97 ${50 + w + 6} 84 ${50 + w + 2} 44 Z`} fill={dark(hair, 0.9)} />}
      {hs === 'mi_long' && <path d={`M${50 - w - 2} 44 C${50 - w - 4} 70 ${50 - w} 79 ${50 - w + 4} 80 L${50 + w - 4} 80 C${50 + w} 79 ${50 + w + 4} 70 ${50 + w + 2} 44 Z`} fill={dark(hair, 0.9)} />}
      {(hs === 'carre' || hs === 'frange') && <path d={`M${50 - w - 2.5} 42 C${50 - w - 3.5} 60 ${50 - w} 66 ${50 - w + 3} 66 L${50 + w - 3} 66 C${50 + w} 66 ${50 + w + 3.5} 60 ${50 + w + 2.5} 42 Z`} fill={dark(hair, 0.9)} />}
      {hs === 'queue' && <path d={`M${50 + w - 4} 30 C${50 + w + 14} 34 ${50 + w + 12} 62 ${50 + w + 4} 74 C${50 + w + 6} 58 ${50 + w + 2} 44 ${50 + w - 6} 38 Z`} fill={dark(hair, 0.9)} />}
      {hs === 'afro' && <ellipse cx="50" cy="36" rx={w + 12} ry="26" fill={hair} />}
      {hs === 'chignon' && <circle cx="50" cy="19.5" r="7.5" fill={hair} />}
      {/* buste */}
      <path d="M10 100 C12 78 28 70 50 70 C72 70 88 78 90 100 Z" fill={o.id === 'doudoune' ? shirt : cloth} />
      {o.id === 'doudoune' && <path d="M17 100 C19 82 30 74 40 72 L50 82 L60 72 C70 74 81 82 83 100 Z" fill={cloth} />}
      {o.id === 'doudoune' && [80, 86, 92, 98].map((y) => <path key={y} d={`M18 ${y} Q50 ${y - 3} 82 ${y}`} stroke={dark(cloth, 0.7)} strokeWidth="1" fill="none" />)}
      {o.id === 'col_roule' && <rect x="40" y="61" width="20" height="13" rx="5" fill={dark(cloth, 0.9)} />}
      {o.id === 'col_mao' && (
        <g>
          <path d="M40 66 L60 66 L61 73 C56 74.5 44 74.5 39 73 Z" fill={dark(cloth, 0.88)} />
          <rect x="49.2" y="73" width="1.6" height="27" fill={dark(cloth, 0.7)} />
          {[79, 86, 93].map((y) => <circle key={y} cx="50" cy={y} r="1.1" fill="#111" />)}
        </g>
      )}
      {o.id === 'streetwear' && <path d="M30 74 C36 64 64 64 70 74 C62 70 38 70 30 74 Z" fill={dark(cloth, 0.85)} />}
      {o.id === 'streetwear' && <g stroke="#eee" strokeWidth="0.8"><line x1="46" y1="72" x2="46" y2="84" /><line x1="54" y1="72" x2="54" y2="84" /></g>}
      {['costume', 'costume_ouvert', 'tailleur', 'veste_jean'].includes(o.id) && <path d={o.id === 'veste_jean' ? 'M42 70 L58 70 L57 100 L43 100 Z' : 'M42 70 L50 88 L58 70 Z'} fill={o.id === 'veste_jean' ? '#e6e6e8' : shirt} />}
      {o.id === 'doudoune' && <path d="M43 70 L50 79 L57 70 Z" fill={shirt} />}
      {(o.id === 'costume_ouvert' || o.id === 'tailleur') && <path d="M46.5 70 L50 76 L53.5 70 Z" fill={skin} />}
      {['costume', 'costume_ouvert', 'tailleur', 'veste_jean'].includes(o.id) && (
        <g fill={dark(cloth)}>
          <path d="M42 70 L50 90 L40 100 L33 74 Z" />
          <path d="M58 70 L50 90 L60 100 L67 74 Z" />
        </g>
      )}
      {tie && o.id !== 'pull_chemise' && <path d="M48 72.5 L52 72.5 L53.5 76 L52.4 87 L50 89 L47.6 87 L46.5 76 Z" fill={tie} />}
      {tie && o.id !== 'pull_chemise' && a.tiePattern === 'rayures' && <g stroke={dark(tie, 1.5)} strokeWidth=".8">{[76, 79.5, 83].map((y) => <line key={y} x1="46.8" y1={y + 1.5} x2="53.2" y2={y - 1} />)}</g>}
      {tie && o.id !== 'pull_chemise' && a.tiePattern === 'pois' && <g fill={dark(tie, 1.6)}>{[[49, 77], [51, 79.5], [49, 82], [51, 84.5]].map(([x, y]) => <circle key={y} cx={x} cy={y} r=".55" />)}</g>}
      {a.pocket && ['costume', 'costume_ouvert'].includes(o.id) && <path d="M60.5 82 L63 80 L64.5 81.5 L66 80 L67 82 Z" fill="#f4f4f4" />}
      {o.id === 'pull_chemise' && (
        <g>
          <path d="M40 70 L50 82 L60 70 Z" fill={shirt} />
          <path d="M42 70 L48.5 74 L46 77 Z M58 70 L51.5 74 L54 77 Z" fill={dark(shirt, 0.92)} />
          {tie && <path d="M48.3 73 L51.7 73 L52.6 75.5 L51.2 81 L50 82 L48.8 81 L47.4 75.5 Z" fill={tie} />}
          <path d="M39 70 L50 83 L61 70" stroke={dark(cloth, 0.7)} strokeWidth="2.2" fill="none" />
        </g>
      )}
      {o.id === 'chemise' && (
        <g>
          <path d="M45.5 70 L50 79 L54.5 70 Z" fill={skin} />
          <path d="M41 70 L45.5 70 L50 79 L46 76 Z M59 70 L54.5 70 L50 79 L54 76 Z" fill={dark(cloth, 0.93)} />
          <line x1="50" y1="79" x2="50" y2="100" stroke={dark(cloth, 0.8)} strokeWidth=".8" />
          {[84, 90, 96].map((y) => <circle key={y} cx="51" cy={y} r=".7" fill={dark(cloth, 0.7)} />)}
        </g>
      )}
      {(o.id === 'robe' || o.id === 'blouse') && <path d={o.id === 'robe' ? 'M41 70 Q50 80 59 70 Z' : 'M44 70 L50 81 L56 70 Z'} fill={skin} />}
      {(o.id === 'robe' || o.id === 'blouse' || o.id === 'tailleur') && a.bijou && a.bijou !== 'aucun' && <path d={o.id === 'robe' ? 'M44.5 70.5 Q50 76 55.5 70.5' : 'M45.5 70.5 Q50 75.5 54.5 70.5'} stroke={a.bijou === 'perles' ? '#f4f1ea' : '#d9b45a'} strokeWidth={a.bijou === 'perles' ? 1.4 : 0.7} strokeDasharray={a.bijou === 'perles' ? '0.1 1.6' : undefined} strokeLinecap="round" fill="none" />}
      {['terrain', 'bleu_travail', 'martial'].includes(o.id) && (
        <g>
          <path d="M40 70 L50 78 L60 70 L60 74 L50 82 L40 74 Z" fill={dark(cloth, 0.85)} />
          <line x1="50" y1="80" x2="50" y2="100" stroke={o.id === 'martial' ? '#c9a227' : '#c8c8c8'} strokeWidth="1" />
          <rect x="31" y="84" width="11" height="8" rx="1" fill={dark(cloth, 0.8)} />
          <rect x="58" y="84" width="11" height="8" rx="1" fill={dark(cloth, 0.8)} />
          {o.id === 'martial' && <g fill="#c9a227"><rect x="18" y="76" width="14" height="3" rx="1" /><rect x="68" y="76" width="14" height="3" rx="1" /></g>}
        </g>
      )}
      {a.pin && a.pin !== 'aucun' && (a.pin === 'europe' ? <circle cx="64" cy="80" r="2.6" fill="#1f3a9f" stroke="#e8c547" strokeWidth=".8" /> : a.pin === 'parti' ? <circle cx="64" cy="80" r="2.6" fill={bg} stroke="#fff" strokeWidth=".6" /> : <g><rect x="61.5" y="78" width="1.8" height="4" fill="#1f3a9f" /><rect x="63.3" y="78" width="1.8" height="4" fill="#fff" /><rect x="65.1" y="78" width="1.8" height="4" fill="#d23b3b" /></g>)}
      {/* cou et tête */}
      <path d={`M${44 - (a.build ?? 1) * 0.5} 56 L${56 + (a.build ?? 1) * 0.5} 56 L${57 + (a.build ?? 1) * 0.5} 72 C53 73.5 47 73.5 ${43 - (a.build ?? 1) * 0.5} 72 Z`} fill={dark(skin, 0.92)} />
      <ellipse cx={50 - w} cy="45" rx="2.6" ry="4.2" fill={skin} />
      <ellipse cx={50 + w} cy="45" rx="2.6" ry="4.2" fill={skin} />
      <path d={face} fill={skin} />
      <path d={face} fill={`url(#${gid}f)`} />
      {/* rides */}
      {age >= 48 && <path d="M41 33.5 Q50 31.5 59 33.5" stroke={line} strokeWidth=".7" fill="none" />}
      {age >= 62 && <path d="M42.5 30.8 Q50 29 57.5 30.8" stroke={line} strokeWidth=".6" fill="none" />}
      {age >= 50 && <g stroke={line} strokeWidth=".7" fill="none"><path d="M44.2 50 Q42.6 53 43.6 56" /><path d="M55.8 50 Q57.4 53 56.4 56" /></g>}
      {age >= 58 && <g stroke={line} strokeWidth=".55" fill="none"><path d="M39.5 47.3 Q42.5 48.6 45.5 47.3" /><path d="M54.5 47.3 Q57.5 48.6 60.5 47.3" /></g>}
      {/* barbe */}
      {(bd === 'courte' || bd === 'longue' || bd === 'trois_jours') && <path d={beardPath(bd === 'longue' ? 12 : 1.5)} fill={hair} opacity={bd === 'trois_jours' ? 0.32 : 0.92} />}
      {bd === 'collier' && <path d={`M${50 - w + 0.5} 44 C${50 - w + 1} 54 ${50 - jaw - 2} ${chin - 3} 50 ${chin + 0.8} C${50 + jaw + 2} ${chin - 3} ${50 + w - 1} 54 ${50 + w - 0.5} 44`} stroke={hair} strokeWidth="2.6" fill="none" />}
      {bd === 'bouc' && <path d={`M44.5 57.5 C45.5 ${chin + 1.5} 54.5 ${chin + 1.5} 55.5 57.5 C53 60 47 60 44.5 57.5 Z`} fill={hair} />}
      {(bd === 'moustache' || bd === 'bouc' || bd === 'courte' || bd === 'longue') && <path d="M42.5 53 C46 50.4 54 50.4 57.5 53 C54 54.2 46 54.2 42.5 53 Z" fill={hair} />}
      {/* sourcils, yeux, nez, bouche */}
      <g fill={browC}>
        <path d={`M37.8 ${39.6 - brow / 2} Q42.5 ${37.6 - brow / 2 - tilt} 47 ${39 - brow / 2 + (tilt < 0 ? 1 : 0)} L47 ${39 + brow / 2 + (tilt < 0 ? 1 : 0)} Q42.5 ${37.8 + brow / 2 - tilt} 37.8 ${39.6 + brow / 2} Z`} />
        <path d={`M62.2 ${39.6 - brow / 2} Q57.5 ${37.6 - brow / 2 - tilt} 53 ${39 - brow / 2 + (tilt < 0 ? 1 : 0)} L53 ${39 + brow / 2 + (tilt < 0 ? 1 : 0)} Q57.5 ${37.8 + brow / 2 - tilt} 62.2 ${39.6 + brow / 2} Z`} />
      </g>
      {[42.5, 57.5].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="44.2" rx={3.3 * eyeK} ry={2.1 * eyeK * (smile >= 2 ? 0.8 : 1)} fill="#f6f4f0" />
          <circle cx={x} cy="44.2" r={1.75 * eyeK} fill={eye} />
          <circle cx={x} cy="44.2" r={0.8 * eyeK} fill="#0d0d0d" />
          <circle cx={x + 0.6} cy="43.6" r="0.35" fill="#fff" />
          <path d={`M${x - 3.5} 43.9 Q${x} 41.4 ${x + 3.5} 43.9`} stroke={dark(skin, 0.6)} strokeWidth=".7" fill="none" />
        </g>
      ))}
      <path d={`M50 44.5 L${noseK === 3 ? 47.4 : 48.2} ${noseK === 2 ? 51.8 : noseK === 0 ? 49.8 : 50.6} Q50 ${noseK === 2 ? 53 : 51.8} ${noseK === 3 ? 52.6 : 51.8} ${noseK === 2 ? 51.8 : noseK === 0 ? 49.8 : 50.6}`} stroke={dark(skin, 0.72)} strokeWidth="1.1" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {smile >= 2 ? (
        <path d={`M44.6 54.6 Q50 ${55.4} 55.4 54.6 Q50 ${60 + lipK} 44.6 54.6 Z`} fill="#f4f1ea" stroke={lip} strokeWidth={1.3 * lipK} />
      ) : (
        <>
          <path d={`M45.2 ${55.6 - smile * 0.6} Q50 ${55.6 - 1.2 * lipK} 54.8 ${55.6 - smile * 0.6} Q50 ${56.4} 45.2 ${55.6 - smile * 0.6} Z`} fill={lip} />
          <path d={`M45.6 ${55.8 - smile * 0.6} Q50 ${56.8 + 1.8 * lipK + smile * 0.5} 54.4 ${55.8 - smile * 0.6} Q50 ${56.8} 45.6 ${55.8 - smile * 0.6} Z`} fill={dark(lip, 1.08)} />
        </>
      )}
      {/* cheveux de devant */}
      {hs === 'court' && <path d={cap(21, 32.5, 43)} fill={hair} />}
      {hs === 'raie' && <path d={`${cap(20.5, 32, 43)} M40 31 C46 26 56 27 63 32 C57 29.5 47 29.5 40 31 Z`} fill={hair} />}
      {hs === 'raie' && <path d="M57 22 Q58.5 26 58 30" stroke={dark(hair, 0.7)} strokeWidth=".7" fill="none" />}
      {hs === 'degrade' && <><path d={cap(21, 33, 42)} fill={hair} opacity=".5" /><path d={cap(20.5, 32.5, 33)} fill={hair} /></>}
      {hs === 'rase' && <path d={cap(22, 33, 42)} fill={hair} opacity=".45" />}
      {hs === 'brosse' && <path d={`M${50 - w - 1} 43 L${50 - w} 26 Q50 17.5 ${50 + w} 26 L${50 + w + 1} 43 C${50 + w - 1} 35 ${50 + w * 0.5} 32.5 50 32.5 C${50 - w * 0.5} 32.5 ${50 - w + 1} 35 ${50 - w - 1} 43 Z`} fill={hair} />}
      {hs === 'arriere' && <path d={cap(18.5, 30, 42)} fill={hair} />}
      {hs === 'arriere' && <path d="M41 25 Q50 21 59 25" stroke={dark(hair, 0.75)} strokeWidth=".8" fill="none" />}
      {hs === 'degarni' && <g fill={hair} opacity=".92"><path d={`M${50 - w - 1} 47 C${50 - w - 1.5} 37 ${50 - w + 2} 32 ${50 - w + 5} 31 C${50 - w + 3} 36 ${50 - w + 2} 41 ${50 - w + 2} 47 Z`} /><path d={`M${50 + w + 1} 47 C${50 + w + 1.5} 37 ${50 + w - 2} 32 ${50 + w - 5} 31 C${50 + w - 3} 36 ${50 + w - 2} 41 ${50 + w - 2} 47 Z`} /></g>}
      {hs === 'boucles' && <g fill={hair}>{[-15, -9, -3, 3, 9, 15].map((dx, i) => <circle key={i} cx={50 + dx * (w / 17)} cy={28.5 + (i % 2) * 3 - (i > 1 && i < 4 ? 3 : 0)} r="6.2" />)}<path d={cap(23, 33, 41)} /></g>}
      {hs === 'afro' && <path d={cap(24, 33, 40)} fill={hair} />}
      {hs === 'pixie' && <path d={`${cap(20.5, 31, 46)} M${50 - w + 1} 36 C44 28 56 27 ${50 + w - 2} 32 C56 33 46 35 ${50 - w + 1} 36 Z`} fill={hair} />}
      {(hs === 'long' || hs === 'mi_long' || hs === 'carre' || hs === 'ondule') && <path d={`M${50 - w - 2.5} 52 C${50 - w - 6} 18 ${50 + w + 6} 18 ${50 + w + 2.5} 52 L${50 + w - 1} 39 C${50 + w - 5} 31 ${53} 29 ${45} 32 C${40} 33.5 ${50 - w + 2} 36 ${50 - w + 1} 41 Z`} fill={hair} />}
      {hs === 'frange' && <path d={`M${50 - w - 2.5} 52 C${50 - w - 6} 18 ${50 + w + 6} 18 ${50 + w + 2.5} 52 L${50 + w - 0.5} 40 L${50 + w - 2} 36.5 L${50 - w + 2} 36.5 L${50 - w + 0.5} 40 Z`} fill={hair} />}
      {(hs === 'chignon' || hs === 'queue' || hs === 'tresses') && <path d={cap(21, 32, 43)} fill={hair} />}
      {(a.temples ?? 0) > 0 && !['chauve', 'long', 'mi_long', 'carre', 'frange', 'ondule'].includes(hs) && <g fill="#d4d0c8" opacity={0.75 * (a.temples ?? 0)}><path d={`M${50 - w - 1} 43 C${50 - w - 1} 37 ${50 - w + 1} 34 ${50 - w + 3} 33 L${50 - w + 3} 43 Z`} /><path d={`M${50 + w + 1} 43 C${50 + w + 1} 37 ${50 + w - 1} 34 ${50 + w - 3} 33 L${50 + w - 3} 43 Z`} /></g>}
      {hs === 'tresses' && [-1, 1].map((s) => <g key={s} fill={hair}>{[0, 1, 2, 3, 4, 5].map((i) => <ellipse key={i} cx={50 + s * (w + 1.5)} cy={52 + i * 7} rx={3 - i * 0.2} ry="3.8" />)}</g>)}
      {/* coiffes */}
      {a.headwear === 'turban' && <g><path d={`M${50 - w - 3} 36 C${50 - w - 4} 14 ${50 + w + 4} 14 ${50 + w + 3} 36 C${50 + w - 2} 31 ${50 - w + 2} 31 ${50 - w - 3} 36 Z`} fill="#141414" /><path d={`M${50 - w - 2} 31 Q50 25 ${50 + w + 2} 31`} stroke="#2a2a2a" strokeWidth="1.2" fill="none" /></g>}
      {a.headwear === 'toque' && <path d={`M${50 - w - 1} 33 C${50 - w} 17 ${50 + w + 2} 15 ${50 + w + 2} 31 C${50 + w - 4} 28 ${50 - w + 4} 29 ${50 - w - 1} 33 Z`} fill="#ece4d2" />}
      {a.headwear === 'keffieh' && <g><path d={`M${50 - w - 4} 74 C${50 - w - 8} 40 ${50 - w - 6} 16 50 16 C${50 + w + 6} 16 ${50 + w + 8} 40 ${50 + w + 4} 74 L${50 + w - 1} 72 C${50 + w + 1} 52 ${50 + w} 34 50 31 C${50 - w} 34 ${50 - w - 1} 52 ${50 - w + 1} 72 Z`} fill="#f4f0ea" /><g fill="#c0283a" opacity=".55">{[22, 28, 34, 40, 46, 52, 58, 64].map((y) => [-1, 1].map((s) => <rect key={y + ':' + s} x={50 + s * (w + 2.5) - 1} y={y} width="2" height="2" />))}</g><path d={`M${50 - w - 2} 27 Q50 20 ${50 + w + 2} 27`} stroke="#111" strokeWidth="2.2" fill="none" /></g>}
      {/* lunettes */}
      {gl && gl !== 'aucune' && (
        <g stroke={gl === 'fines' || gl === 'rondes' ? '#b8bcc6' : '#111'} strokeWidth={gl === 'epaisses' || gl === 'solaires' || gl === 'rondes_epaisses' ? 2.3 : 1.1} fill={gl === 'solaires' ? 'rgba(10,14,20,.88)' : 'rgba(200,220,255,.12)'}>
          {gl === 'rondes' || gl === 'rondes_epaisses' ? <><circle cx="42.5" cy="44.5" r="5.6" /><circle cx="57.5" cy="44.5" r="5.6" /></> : <><rect x="36" y="40.5" width="13" height="8.5" rx={gl === 'fines' ? 3.2 : 2} /><rect x="51" y="40.5" width="13" height="8.5" rx={gl === 'fines' ? 3.2 : 2} /></>}
          <path d="M49 44 L51 44" fill="none" />
          <path d={`M36 43 L${50 - w + 0.5} 42.5 M64 43 L${50 + w - 0.5} 42.5`} fill="none" />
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
  const ticks = (maxV > 60 ? [0, 20, 40, 60, 80, 100] : [0, 10, 20, 30, 40, 50]).filter((t) => t < maxV);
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

/** La petite flèche des menus qui se déroulent (pointe vers le bas quand c'est ouvert). */
export function Chev() {
  return (
    <svg className="chev-svg" width="12" height="12" viewBox="0 0 12 12" aria-hidden>
      <path d="M3 4.5 L6 7.5 L9 4.5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Un encadré qui se replie d'un clic (son état reste en mémoire sur l'appareil). « Tout replier » le pilote aussi. */
export function Fold({ id, title, right, defaultOpen = true, className = '', style, children }: { id: string; title: React.ReactNode; right?: React.ReactNode; defaultOpen?: boolean; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const key = 'pouvoir_fold_' + id;
  const [open, setOpen] = React.useState(() => {
    const v = localStorage.getItem(key);
    return v == null ? defaultOpen : v === '1';
  });
  const set = (v: boolean) => {
    setOpen(v);
    localStorage.setItem(key, v ? '1' : '0');
  };
  React.useEffect(() => {
    const on = (e: Event) => set(!!(e as CustomEvent).detail);
    window.addEventListener('pouvoir-fold', on);
    return () => window.removeEventListener('pouvoir-fold', on);
  }, []);
  return (
    <div className={'card fold' + (open ? ' open' : '') + (className ? ' ' + className : '')} style={style}>
      <div className="fold-head">
        <button className="fold-toggle" aria-expanded={open} onClick={() => set(!open)}>
          <span className="fold-chev" aria-hidden><Chev /></span>
          <h3>{title}</h3>
        </button>
        {right && open && <div className="fold-right">{right}</div>}
      </div>
      {open && <div className="fold-body">{children}</div>}
    </div>
  );
}

/** Replier ou déplier d'un coup tous les encadrés de l'écran. */
export function FoldAll() {
  return (
    <div className="row" style={{ gap: 6 }}>
      <button className="btn sm ghost" onClick={() => window.dispatchEvent(new CustomEvent('pouvoir-fold', { detail: false }))}>Tout replier</button>
      <button className="btn sm ghost" onClick={() => window.dispatchEvent(new CustomEvent('pouvoir-fold', { detail: true }))}>Tout déplier</button>
    </div>
  );
}

/** Filet de sécurité : si une scène 3D plante (carte graphique, mémoire), le jeu continue sans elle. */
export class Safe extends React.Component<{ children: React.ReactNode; fallback?: React.ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  componentDidCatch() {}
  render() {
    return this.state.err ? (this.props.fallback ?? null) : this.props.children;
  }
}
