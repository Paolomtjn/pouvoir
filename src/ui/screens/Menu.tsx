import { useGame } from '../../store';
import { useEffect, useState, lazy, Suspense } from 'react';
import { hasAnySave, loadAuto, listGames, ensureCenter } from '../../store';
import SaveCenter from '../SaveCenter';
import { WORLD } from '../../data/world';
import { localServerAvailable, localAddresses } from '../../net/transport';
import { LANGS, currentLang, setLang } from '../../i18n';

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

export default function Menu({ onSolo, onHost, onJoin, onHotseat, onSalon }: { onSolo: () => void; onHost: (kind: 'peer' | 'ws') => void; onJoin: () => void; onHotseat: () => void; onSalon: (local?: boolean) => void }) {
  const [local, setLocal] = useState(false);
  const [showHost, setShowHost] = useState(false);
  const [save, setSave] = useState(false);
  const [showLoad, setShowLoad] = useState(false);
  const [count, setCount] = useState(0);
  const [addrs, setAddrs] = useState<string[]>([]);
  // le dernier salon rejoint (moins de 2 jours) : on peut y revenir d'un clic, sans recréer de personnage
  const lastSalon = (() => {
    try {
      const m = JSON.parse(localStorage.getItem('pouvoir_salon') ?? 'null');
      return m && Date.now() - m.at < 2 * 86400000 ? (m as { code: string; kind: 'peer' | 'ws' }) : null;
    } catch {
      return null;
    }
  })();
  useEffect(() => {
    localServerAvailable().then((ok) => {
      setLocal(ok);
      // sur le Mac, on affiche l'adresse que l'iPad doit ouvrir (pas besoin quand on est déjà sur l'iPad)
      if (ok && ['localhost', '127.0.0.1'].includes(location.hostname)) localAddresses().then(setAddrs);
    });
    hasAnySave().then(setSave);
    // la première fois, ta partie en cours et tes anciens emplacements sont rangés dans « Mes parties »
    ensureCenter()?.then(() => listGames()).then((l) => setCount(l?.length ?? 0)).catch(() => {});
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
          <button className="btn primary lg block" onClick={() => loadAuto()}>
            ▶ Continuer la partie
          </button>
        )}
        <button className="btn lg block" onClick={() => { localStorage.setItem('pouvoir_tuto', '0'); useGame.getState().startSolo({ pseudo: 'Élève', mode: 'carriere', countryId: '250', custom: { name: 'Camille Durand', gender: 'F', age: 38, background: 'avocat', traits: ['mediatique'], ideo: { eco: 0, auth: 0, souv: 0, soc: -10, env: 20 }, avatar: { skin: 1, hair: 4, hairColor: 2, face: 0, glasses: false, beard: false, suit: 0, outfit: 'costume' } as any }, newParty: { name: 'Nouvel Élan', short: 'NÉ', color: '#14b8a6', slogan: 'Le temps du renouveau' } }); }}>
          🎓 Tutoriel : une première partie guidée
        </button>
        {lastSalon && (
          <button className="btn lg block blue" onClick={() => useGame.getState().rejoinSalon()}>
            ↩︎ Revenir dans le salon {lastSalon.code}
          </button>
        )}
        <button className={'btn lg block ' + (save ? '' : 'primary')} onClick={onSolo}>
          Nouvelle partie solo
        </button>
        {!showHost ? (
          <button className="btn lg block" onClick={() => setShowHost(true)}>
            👥 Jouer à deux
          </button>
        ) : (
          <div className="card col fadein">
            <b>Jouer à deux</b>
            {local && (
              <>
                <button className="btn block blue" onClick={() => onSalon(true)}>
                  📶 Mac + iPad, sans internet
                </button>
                <p className="tiny muted" style={{ marginTop: -4 }}>Sur le même Wi-Fi ou le partage de connexion d'un téléphone (même sans internet). L'iPad ouvre le jeu depuis ce Mac, puis vous tapez le même code.</p>
                {addrs.length > 0 && <p className="tiny" style={{ marginTop: -2 }}>Sur l'iPad, dans Safari : {addrs.map((a) => <b key={a} className="gold" style={{ marginRight: 8 }}>{a}</b>)}</p>}
              </>
            )}
            <button className={'btn block' + (local ? '' : ' blue')} onClick={() => onSalon(false)}>
              🌍 En ligne : un salon, un code
            </button>
            <p className="tiny muted" style={{ marginTop: -4 }}>Chacun chez soi, avec internet : vous tapez tous les deux le même code, chacun crée son personnage, et vous êtes dans la même partie.</p>
            <button className="btn block" onClick={onHotseat}>
              📱 Sur ce Mac, chacun son tour
            </button>
            <p className="tiny muted" style={{ marginTop: -4 }}>Sans internet : vous vous passez l'écran à chaque tour.</p>
          </div>
        )}
        <button className="btn lg block" onClick={() => setShowLoad(true)}>📂 Mes parties{count ? ` (${count})` : ''}</button>
        {showLoad && (
          <div className="overlay" onClick={(e) => e.target === e.currentTarget && setShowLoad(false)}>
            <div className="card fadein" style={{ width: 'min(720px, 94vw)', maxHeight: '86vh', overflowY: 'auto' }}>
              <div className="row" style={{ marginBottom: 10 }}><h2 style={{ margin: 0 }}>Mes parties</h2><button className="btn sm ghost right" onClick={() => setShowLoad(false)}>✕ Fermer</button></div>
              <p className="small muted" style={{ marginBottom: 12 }}>Chaque partie se sauvegarde toute seule ici. Lancer une nouvelle partie n'efface jamais les autres.</p>
              <SaveCenter />
            </div>
          </div>
        )}
        <div className="row wrap" style={{ gap: 6, marginTop: 14 }}>
          {LANGS.map((l) => <button key={l.id} className={'btn sm ' + (currentLang() === l.id ? 'primary' : 'ghost')} onClick={() => currentLang() !== l.id && setLang(l.id)}>{l.label}</button>)}
        </div>
        {currentLang() !== 'fr' && <p className="tiny dim">{currentLang() === 'en' ? 'Menus and screens are translated; events and dialogue are still in French for now.' : 'Los menús y pantallas están traducidos; los acontecimientos y diálogos siguen en francés por ahora.'}</p>}
        <p className="tiny dim" style={{ marginTop: 20 }}>
          Les personnalités sont réelles, mais tout ce qui leur arrive dans le jeu est fictif et généré au hasard.
        </p>
      </div>
    </div>
  );
}
