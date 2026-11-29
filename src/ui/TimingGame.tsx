// Le mini-jeu de timing (meeting, interviews) : un curseur va et vient, tu cliques (ou Espace / Entrée)
// quand il passe dans la zone dorée. Rien n'est tiré au hasard : si tu rates, tu bafouilles ; sinon, non.
import { useEffect, useRef, useState } from 'react';

export type Zone = 'parfait' | 'bon' | 'rate';

/** Option du menu Confort : zone plus large et curseur plus lent. */
export const easyGames = () => !!localStorage.getItem('pouvoir_easygames');

export function TimingBar({ half, perfect, speed, label, hint, instant, onDone }: {
  /** demi-largeur de la zone dorée (0,5 = toute la barre) */
  half: number;
  /** demi-largeur du cœur de la zone, le « parfait » */
  perfect?: number;
  /** vitesse du curseur */
  speed: number;
  label: string;
  hint?: string;
  /** le parent affiche lui-même le résultat : on le prévient tout de suite */
  instant?: boolean;
  onDone: (score: number, zone: Zone) => void;
}) {
  const easy = easyGames();
  const h = Math.min(0.42, half * (easy ? 1.45 : 1));
  const pf = Math.min(h, (perfect ?? half * 0.35) * (easy ? 1.45 : 1));
  const sp = speed * (easy ? 0.7 : 1);
  const [pos, setPos] = useState(0);
  const posRef = useRef(0);
  const [res, setRes] = useState<{ score: number; zone: Zone } | null>(null);
  useEffect(() => {
    if (res) return;
    const t0 = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      const p = (Math.sin((t - t0) * sp - Math.PI / 2) + 1) / 2;
      posRef.current = p;
      setPos(p);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [res, sp]);
  const go = () => {
    if (res) return;
    const d = Math.abs(posRef.current - 0.5);
    const zone: Zone = d <= pf ? 'parfait' : d <= h ? 'bon' : 'rate';
    const score = d <= h ? 0.5 + 0.5 * (1 - d / h) : Math.max(0, 0.45 - (d - h) * 1.6);
    setRes({ score, zone });
    if (instant) onDone(score, zone);
    else setTimeout(() => onDone(score, zone), 1000);
  };
  // Espace ou Entrée lancent aussi la phrase
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        go();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  return (
    <div className="timing">
      {hint && <p className="tiny muted">{hint}</p>}
      <div className="timing-bar" aria-hidden>
        <div className="timing-zone" style={{ left: `${(0.5 - h) * 100}%`, width: `${h * 200}%` }} />
        <div className="timing-perfect" style={{ left: `${(0.5 - pf) * 100}%`, width: `${pf * 200}%` }} />
        <div className={'timing-cursor' + (res ? ' ' + res.zone : '')} style={{ left: `calc(${pos * 100}% - 4px)` }} />
      </div>
      {!res || instant ? (
        <button className="btn primary lg block" disabled={!!res} onClick={go}>{label}</button>
      ) : (
        <p className={'fadein timing-res ' + res.zone}>
          {res.zone === 'parfait' ? '🎯 Parfait : phrase nette, ton assuré.' : res.zone === 'bon' ? '👍 Réponse fluide, sans accroc.' : '😬 Tu bafouilles…'}
        </p>
      )}
    </div>
  );
}
