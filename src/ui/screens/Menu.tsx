import { useEffect, useState, lazy, Suspense } from 'react';
import { hasSave, useGame } from '../../store';
import { WORLD } from '../../data/world';
import { localServerAvailable } from '../../net/transport';

const Globe = lazy(() => import('../three/Globe'));

function demoColor(id: string) {
  const row = WORLD[id];
  if (!row) return '#2a3550';
  const d = row[3];
  if (id === '250') return '#d4af37';
  if (d >= 80) return '#1e3a6e';
  if (d >= 60) return '#28477a';
  if (d >= 40) return '#4a3f6b';
  if (d >= 20) return '#5d2f4f';
  return '#6b2233';
}

export default function Menu({ onSolo, onHost, onJoin, onHotseat }: { onSolo: () => void; onHost: (kind: 'peer' | 'ws') => void; onJoin: () => void; onHotseat: () => void }) {
  const load = useGame((s) => s.load);
  const [local, setLocal] = useState(false);
  const [showHost, setShowHost] = useState(false);
  const save = hasSave();
  useEffect(() => {
    localServerAvailable().then(setLocal);
  }, []);
  return (
    <div className="menu">
      <div className="menu-globe">
        <Suspense fallback={null}>
          <Globe colorOf={demoColor} autoRotate distance={2.4} />
        </Suspense>
      </div>
      <div className="menu-left">
        <div className="logo">POUVOIR</div>
        <div className="tagline">Prends le pouvoir. Garde-le. Simulation politique, 29 novembre 2026.</div>
        {save && (
          <button className="btn primary lg block" onClick={() => load()}>
            ▶ Continuer la partie
          </button>
        )}
        <button className={'btn lg block ' + (save ? '' : 'primary')} onClick={onSolo}>
          Nouvelle partie solo
        </button>
        {!showHost ? (
          <button className="btn lg block" onClick={() => setShowHost(true)}>
            Créer une partie à deux
          </button>
        ) : (
          <div className="card col fadein">
            <b>Comment allez-vous jouer ?</b>
            <button className="btn block blue" onClick={() => onHost('peer')}>
              🌍 Chacun chez soi (internet)
            </button>
            <button className="btn block" onClick={() => onHost('ws')} disabled={!local}>
              📶 Côte à côte, en Wi-Fi local
            </button>
            <button className="btn block" onClick={onHotseat}>
              📱 Sur le même appareil (zéro réseau)
            </button>
            {!local && (
              <p className="tiny muted">
                Wi-Fi local : lance d'abord <span className="kbd">npm run local</span> sur le Mac, puis ouvre l'adresse affichée sur le Mac et sur l'iPad. Sans aucun réseau : jouez sur le même appareil, chacun son tour.
              </p>
            )}
          </div>
        )}
        <button className="btn lg block" onClick={onJoin}>
          Rejoindre une partie
        </button>
        <p className="tiny dim" style={{ marginTop: 20 }}>
          Les personnalités sont réelles, mais tout ce qui leur arrive dans le jeu est fictif et généré au hasard.
        </p>
      </div>
    </div>
  );
}
