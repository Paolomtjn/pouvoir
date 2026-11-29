// Le cadre commun des scènes en 3D plein écran (meeting, marché…) : la scène derrière, l'ambiance en haut,
// le bouton pour sortir en haut à droite, et le panneau de décision qui flotte en bas.
import { Suspense, type ReactNode } from 'react';
import { Safe } from './components';

export function StageOverlay({ scene, hud, exitLabel, onExit, children }: { scene: ReactNode; hud?: ReactNode; exitLabel?: string; onExit?: () => void; children: ReactNode }) {
  return (
    <div className="overlay meeting-overlay">
      <div className="meeting-stage">
        <Safe>
          <Suspense fallback={<div className="meeting-scene-wait">La scène se prépare…</div>}>{scene}</Suspense>
        </Safe>
        {exitLabel && onExit && <button className="btn sm ghost meeting-exit" onClick={onExit}>{exitLabel}</button>}
        {hud && <div className="meeting-hud">{hud}</div>}
      </div>
      <div className="meeting-panel">{children}</div>
    </div>
  );
}

/** La jauge d'ambiance du haut de l'écran. */
export function StageHud({ title, label, v }: { title: string; label: string; v: number }) {
  return (
    <>
      <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>{title}</div>
      <div className="row small" style={{ marginTop: 6 }}><span>{label}</span><b className="right num">{Math.round(v)}/100</b></div>
      <div className="bar" style={{ height: 10, marginTop: 4 }}><i style={{ width: v + '%', background: v > 60 ? 'var(--green)' : v > 35 ? 'var(--gold)' : 'var(--red)', transition: 'width .5s' }} /></div>
    </>
  );
}
