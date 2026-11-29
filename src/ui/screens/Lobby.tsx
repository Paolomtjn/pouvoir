import { useEffect, useState } from 'react';
import { useGame } from '../../store';
import { localServerAvailable, salonCode } from '../../net/transport';

export default function Lobby() {
  const { code, role, netStatus, netKind, setScreen, quit } = useGame();
  return (
    <div className="setup" style={{ maxWidth: 720, textAlign: 'center', paddingTop: 80 }}>
      {role === 'host' ? (
        <>
          <h1 style={{ fontSize: 30 }}>{netKind === 'peer' ? 'Salon ouvert' : 'Partie créée'}</h1>
          <p className="muted" style={{ margin: '10px 0 26px' }}>{netKind === 'peer' ? 'Ton ami tape ce même code dans « Jouer à deux › En ligne » :' : 'Donne ce code à l\'autre joueur :'}</p>
          <div className="code-big">{code}</div>
          <div className="card" style={{ margin: '28px 0', textAlign: 'left' }}>
            <b>{netKind === 'peer' ? 'Pour ton ami :' : 'Sur l\'iPad :'}</b>
            {netKind === 'ws' ? (
              <p className="muted small" style={{ marginTop: 6 }}>
                1. Connecte l'iPad au même Wi-Fi (ou au même partage de connexion) que ce Mac.<br />
                2. Ouvre Safari à l'adresse affichée dans le terminal du Mac (du style <span className="kbd">http://192.168.x.x:8787</span>).<br />
                3. Appuie sur « Rejoindre une partie » et tape le code.
              </p>
            ) : (
              <p className="muted small" style={{ marginTop: 6 }}>
                1. Il ouvre le jeu (la même version que toi).<br />
                2. « Jouer à deux » › « En ligne : salon », et il tape <b>{code}</b>.<br />
                3. Il crée son personnage : il arrive dans ta partie. Vos deux appareils se parlent directement.
              </p>
            )}
          </div>
          <p className="muted">Statut : <b>{netStatus}</b></p>
          <div className="row" style={{ justifyContent: 'center', marginTop: 20, gap: 12 }}>
            <button className="btn primary lg" onClick={() => setScreen('game')}>Commencer (l'autre pourra arriver en cours)</button>
            <button className="btn ghost" onClick={quit}>Annuler</button>
          </div>
        </>
      ) : (
        <>
          <h1 style={{ fontSize: 30 }}>{netKind === 'peer' ? `Salon ${code}` : `Connexion à la partie ${code}`}</h1>
          <p className="muted" style={{ marginTop: 20 }}>Statut : <b>{netStatus}</b></p>
          <p className="muted small" style={{ marginTop: 10 }}>La partie s'affichera dès que l'hôte aura accepté ta connexion.</p>
          <button className="btn ghost" style={{ marginTop: 30 }} onClick={quit}>Annuler</button>
        </>
      )}
    </div>
  );
}

/** Le salon en ligne : vous choisissez un code ensemble et vous le tapez tous les deux. */
export function SalonCode({ onNext }: { onNext: (code: string) => void }) {
  const setScreen = useGame((s) => s.setScreen);
  const [raw, setRaw] = useState('');
  const code = salonCode(raw);
  return (
    <div className="setup" style={{ maxWidth: 600, paddingTop: 70 }}>
      <h1 style={{ fontSize: 30 }}>🌍 Salon en ligne</h1>
      <p className="muted" style={{ margin: '8px 0 20px' }}>Choisissez un code ensemble (un mot à vous, par exemple <b>PAOLO27</b>) et tapez-le <b>tous les deux</b>. Le premier arrivé ouvre le salon, l'autre le rejoint tout seul. Chacun crée ensuite son personnage, et vous jouez dans la même partie.</p>
      <input className="input" style={{ fontSize: 32, letterSpacing: '.2em', textAlign: 'center', fontFamily: 'var(--mono)', minHeight: 70 }} maxLength={20} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="CODE DU SALON" autoFocus />
      {raw && code !== raw.toUpperCase() && <p className="tiny muted" style={{ marginTop: 6 }}>Code retenu : <b>{code}</b> (lettres et chiffres seulement)</p>}
      <p className="tiny dim" style={{ marginTop: 10 }}>Il faut internet des deux côtés et la même version du jeu. Prenez un code original, pour ne pas tomber dans le salon de quelqu'un d'autre.</p>
      <div className="row" style={{ marginTop: 24, gap: 10 }}>
        <button className="btn ghost" onClick={() => setScreen('menu')}>Retour</button>
        <button className="btn primary lg right" disabled={code.length < 4} onClick={() => onNext(code)}>Créer mon perso →</button>
      </div>
    </div>
  );
}

export function Join({ onNext }: { onNext: (code: string, kind: 'peer' | 'ws') => void }) {
  const setScreen = useGame((s) => s.setScreen);
  const [code, setCode] = useState('');
  const [local, setLocal] = useState(false);
  const [kind, setKind] = useState<'peer' | 'ws'>('peer');
  useEffect(() => {
    localServerAvailable().then((ok) => {
      setLocal(ok);
      if (ok) setKind('ws');
    });
  }, []);
  return (
    <div className="setup" style={{ maxWidth: 560, paddingTop: 80 }}>
      <h1 style={{ fontSize: 30 }}>Rejoindre une partie</h1>
      <p className="muted" style={{ margin: '8px 0 24px' }}>Tape le code affiché sur l'écran de l'hôte.</p>
      <input className="input" style={{ fontSize: 34, letterSpacing: '.3em', textAlign: 'center', fontFamily: 'var(--mono)', minHeight: 70 }} maxLength={5} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCDE" autoFocus />
      <div className="row" style={{ marginTop: 16, gap: 8 }}>
        <button className={'btn ' + (kind === 'peer' ? 'blue' : '')} onClick={() => setKind('peer')}>🌍 Par internet</button>
        <button className={'btn ' + (kind === 'ws' ? 'blue' : '')} onClick={() => setKind('ws')} disabled={!local}>📶 Réseau local</button>
      </div>
      <div className="row" style={{ marginTop: 26, gap: 10 }}>
        <button className="btn ghost" onClick={() => setScreen('menu')}>Retour</button>
        <button className="btn primary lg right" disabled={code.length < 5} onClick={() => onNext(code, kind)}>Créer mon perso →</button>
      </div>
    </div>
  );
}
