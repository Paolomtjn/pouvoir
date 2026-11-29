// PERSONNALITÉ DES IA (W-24) — le style de campagne de chaque personnalité gérée par l'ordinateur.
// tv / social / meeting / attaque / polemique / programme : poids relatifs des types d'actions ; prudence : 0 à 3 (rareté des apparitions).
export interface AiProfile {
  tv: number;
  social: number;
  meeting: number;
  attaque: number;
  polemique: number;
  programme: number;
  prudence: number;
  themes: string[];
  style: string;
}
// Les profils sont dans json/ai-profiles.json (idée X-01).
import data from './json/ai-profiles.json';

export const AI_PROFILES: Record<string, AiProfile> = data.profiles;
export const DEFAULT_PROFILE: AiProfile = data.default;
