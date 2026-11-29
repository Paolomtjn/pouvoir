import type { Ideo } from '../engine/types';
import lawsJson from './json/laws.json';

export interface LawDef {
  id: string;
  name: string;
  desc: string;
  ideo: Partial<Ideo>;
  portfolio: string;
  fx: {
    growth?: number; // points de croissance / an
    unemployment?: number;
    deficit?: number; // points de PIB
    stability?: number;
    democracy?: number;
    seg?: Record<string, number>; // image auprès des segments
    approval?: number;
    tension?: number; // tension sociale (risque de grève)
  };
  constitutional?: boolean; // exige 3/5 du Congrès ou un référendum
  authoritarian?: boolean;
  /** L-01 · loi « à la carte » : un réglage (âge, taux, montant) qui module les effets. */
  param?: { label: string; min: number; max: number; step: number; def: number; neutral: number; unit: string; nameT: string };
}

// Les lois elles-mêmes sont dans json/laws.json (idée X-01) : on peut en ajouter sans toucher au code.
export const LAWS: LawDef[] = (lawsJson as { laws: LawDef[] }).laws;

export const LAW_BY_ID: Record<string, LawDef> = Object.fromEntries(LAWS.map((l) => [l.id, l]));


/** Version « réglée » d'une loi : les effets sont proportionnels à l'écart au statu quo (L-01). */
export function lawWithParam(law: LawDef, v?: number): LawDef {
  const P = law.param;
  if (!P || v === undefined || v === P.def) return law;
  const f = (v - P.neutral) / (P.def - P.neutral);
  const sc = (x?: number) => (x === undefined ? undefined : Math.round(x * f * 100) / 100);
  const seg = law.fx.seg ? Object.fromEntries(Object.entries(law.fx.seg).map(([k, x]) => [k, Math.round(x * f * 10) / 10])) : undefined;
  const ext = Math.max(0.4, Math.min(1.5, 0.6 + 0.4 * f));
  const ideo = Object.fromEntries(Object.entries(law.ideo).map(([k, x]) => [k, Math.max(-100, Math.min(100, (x as number) * ext))]));
  const fmt = (x: number) => (Number.isInteger(x) ? x.toLocaleString('fr-FR') : x.toFixed(1).replace('.', ','));
  return { ...law, name: P.nameT.replace('{v}', fmt(v)), ideo, fx: { ...law.fx, growth: sc(law.fx.growth), unemployment: sc(law.fx.unemployment), deficit: sc(law.fx.deficit), tension: sc(law.fx.tension), seg } };
}

/** L-15 · ce qu'on peut offrir à un groupe pour obtenir ses voix. */
export const DEALS: { id: string; label: string; bonus: number; cost: string }[] = [
  { id: 'amendement', label: 'Accepter un de leurs amendements', bonus: 0.3, cost: 'La loi est un peu adoucie (−0,5 crédibilité).' },
  { id: 'poste', label: 'Leur promettre un secrétariat d\'État', bonus: 0.4, cost: 'Ta majorité grince (−3 cohésion du parti).' },
  { id: 'enveloppe', label: 'Une enveloppe pour leurs circonscriptions', bonus: 0.45, cost: 'Ça coûte de l\'argent public (+0,05 pt de déficit).' },
  { id: 'circo', label: 'Leur réserver des circonscriptions aux prochaines législatives', bonus: 0.35, cost: 'Tes propres candidats seront déçus.' },
];
