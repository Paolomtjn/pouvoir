import { create } from 'zustand';

interface UI {
  selMsg: string | null;
  worldSel: string | null;
  lastVote: { votes: ('pour' | 'contre' | 'abst')[]; key: number; text: string; title: string } | null;
  set: (p: Partial<Omit<UI, 'set'>>) => void;
}
export const useUI = create<UI>((set) => ({
  selMsg: null,
  worldSel: null,
  lastVote: null,
  set: (p) => set(p),
}));
