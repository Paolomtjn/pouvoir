import { useGame } from '../../store';
import { useEffect, useState, lazy, Suspense } from 'react';
import { hasAnySave, loadAuto, listSlots, loadSlot, importSave, type SlotMeta } from '../../store';
import { WORLD } from '../../data/world';
import { localServerAvailable } from '../../net/transport';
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

export default function Menu({ onSolo, onHost, onJoin, onHotseat }: { onSolo: () => void; onHost: (kind: 'peer' | 'ws') => void; onJoin: () => void; onHotseat: () => void }) {
  const [local, setLocal] = useState(false);
  const [showHost, setShowHost] = useState(false);
  const [save, setSave] = useState(false);
  const [showLoad, setShowLoad] = useState(false);
  const [slots, setSlots] = useState<(SlotMeta | null)[]>([]);
  const [err, setErr] = useState('');
  useEffect(() => {
    localServerAvailable().then(setLocal);
    hasAnySave().then(setSave);
    listSlots().then(setSlots);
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
        {!showLoad ? (
          <button className="btn lg block" onClick={() => setShowLoad(true)}>Charger une partie</button>
        ) : (
          <div className="card col fadein">
            <b>Charger une partie</b>
            {slots.map((m, i) => m && (
              <button key={i} className="pick" style={{ minHeight: 0, padding: '8px 12px', flexDirection: 'column', alignItems: 'flex-start' }} onClick={() => loadSlot(i + 1)}>
                <b className="small">{i + 1}. {m.name}</b>
                <span className="tiny muted">{m.date} · {m.pseudo}</span>
              </button>
            ))}
            {!slots.some(Boolean) && <p className="tiny muted">Aucun emplacement utilisé. Tu peux sauvegarder dans un emplacement depuis l'onglet « Partie » en jeu.</p>}
            <label className="btn block">📂 Ouvrir un fichier de sauvegarde<input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await importSave(f); } catch { setErr('Ce fichier n\'est pas une sauvegarde de Pouvoir.'); } }} /></label>
            {err && <p className="tiny bad">{err}</p>}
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
