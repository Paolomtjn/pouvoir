import { useState } from 'react';
import { useGame } from './store';
import Menu from './ui/screens/Menu';
import Setup from './ui/screens/Setup';
import Lobby, { Join, SalonCode } from './ui/screens/Lobby';
import Game from './ui/screens/Game';
import type { PlayerSetup } from './engine/world';
import { UpdateBanner } from './ui/Overlays';

export type Purpose = 'solo' | 'host' | 'join' | 'hotseat' | 'salon' | 'salonLocal';

export default function App() {
  const screen = useGame((s) => s.screen);
  const toast = useGame((s) => s.toast);
  const setScreen = useGame((s) => s.setScreen);
  const startSolo = useGame((s) => s.startSolo);
  const startHotseat = useGame((s) => s.startHotseat);
  const [hot, setHot] = useState<PlayerSetup[]>([]);
  const hostGame = useGame((s) => s.hostGame);
  const joinGame = useGame((s) => s.joinGame);
  const [purpose, setPurpose] = useState<Purpose>('solo');
  const [join, setJoin] = useState<{ code: string; kind: 'peer' | 'ws' }>({ code: '', kind: 'peer' });
  const [hostKind, setHostKind] = useState<'peer' | 'ws'>('peer');
  const salon = useGame((s) => s.salon);
  const [salonCode, setSalonCode] = useState('');
  const [salonLocal, setSalonLocal] = useState(false);

  const onDone = (setup: PlayerSetup) => {
    if (purpose === 'hotseat') {
      if (hot.length === 0) setHot([setup]);
      else {
        startHotseat([hot[0], setup]);
        setHot([]);
      }
      return;
    }
    if (purpose === 'salon' || purpose === 'salonLocal') { salon(salonCode, setup, purpose === 'salonLocal'); return; }
    if (purpose === 'solo') startSolo(setup);
    else if (purpose === 'host') hostGame(setup, hostKind);
    else joinGame(join.code, join.kind, setup);
  };

  return (
    <>
      {screen === 'menu' && (
        <Menu
          onSolo={() => {
            setPurpose('solo');
            setScreen('setup');
          }}
          onHost={(kind) => {
            setPurpose('host');
            setHostKind(kind);
            setScreen('setup');
          }}
          onJoin={() => setScreen('join')}
          onSalon={(local) => { setSalonLocal(!!local); setScreen('salon'); }}
          onHotseat={() => {
            setPurpose('hotseat');
            setHot([]);
            setScreen('setup');
          }}
        />
      )}
      {screen === 'salon' && (
        <SalonCode
          local={salonLocal}
          onNext={(code) => {
            setSalonCode(code);
            setPurpose(salonLocal ? 'salonLocal' : 'salon');
            setScreen('setup');
          }}
        />
      )}
      {screen === 'join' && (
        <Join
          onNext={(code, kind) => {
            setJoin({ code, kind });
            setPurpose('join');
            setScreen('setup');
          }}
        />
      )}
      {screen === 'setup' && <Setup key={purpose + hot.length} purpose={purpose} label={purpose === 'hotseat' ? `Joueur ${hot.length + 1} sur 2` : undefined} onDone={onDone} onBack={() => { setHot([]); setScreen('menu'); }} />}
      {screen === 'lobby' && <Lobby />}
      {screen === 'game' && <Game />}
      <UpdateBanner />
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
