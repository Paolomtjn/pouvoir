import { create } from 'zustand';

interface UI {
  selMsg: string | null;
  worldSel: string | null;
  lastVote: { votes: ('pour' | 'contre' | 'abst')[]; key: number; text: string; title: string } | null;
  /** le mode Élysée : la cérémonie, la feuille de route, le bilan des 100 jours (id du message ouvert) */
  elyseeOpen?: string | null;
  /** l'animation de bascule vers l'interface Élysée, juste après la cérémonie */
  bascule?: number;
  /** les effets d'une décision qui montent vers la barre du haut */
  floatFx?: { id: number; fx: Record<string, any>; capital?: number };
  set: (p: Partial<Omit<UI, 'set'>>) => void;
}
export const useUI = create<UI>((set) => ({
  selMsg: null,
  worldSel: null,
  lastVote: null,
  set: (p) => set(p),
}));
