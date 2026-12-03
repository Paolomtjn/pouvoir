// Les effets d'une décision montent en petites étiquettes vers la barre du haut : on voit où va chaque effet.
import { useEffect, useState } from 'react';
import { useUI } from './uiState';
import { fxLabels } from '../engine/elysee';

export function FloatFx() {
  const f = useUI((x) => x.floatFx);
  const [items, setItems] = useState<{ id: number; t: string; good: boolean; i: number }[]>([]);
  useEffect(() => {
    if (!f) return;
    const l = fxLabels(f.fx, f.capital).slice(0, 6).map((x, i) => ({ id: f.id * 10 + i, t: x.t, good: x.good, i }));
    setItems(l);
    const t = setTimeout(() => setItems([]), 2600);
    return () => clearTimeout(t);
  }, [f?.id]);
  if (!items.length) return null;
  return <div className="float-fx">{items.map((x) => <span key={x.id} className={'fx ' + (x.good ? 'up' : 'down')} style={{ animationDelay: x.i * 0.12 + 's' }}>{x.t}</span>)}</div>;
}
/** Montrer les effets d'une décision qui s'envolent. */
export function showFx(fx: Record<string, any> | undefined, capital?: number) {
  if (!fx || !Object.keys(fx).length) return;
  useUI.getState().set({ floatFx: { id: Date.now(), fx, capital } });
}
