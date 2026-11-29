// Le terrain en 3D : le marché du dimanche et le porte-à-porte. Des rencontres une par une, la foule (ou les voisins)
// vient autour de toi ou s'écarte selon tes choix ; certaines réponses se jouent sur un mini-jeu.
import { lazy, useEffect, useMemo, useState } from 'react';
import type { Avatar, GameState, Politician } from '../engine/types';
import { Rng, hashStr } from '../engine/rng';
import { randomAvatar } from '../engine/world';
import { StageOverlay, StageHud } from './Stage3D';
import { MiniGame, gameFor } from './MiniGames';
import MARCHE from '../data/json/marche.json';
import PORTE from '../data/json/porte.json';

const MarketScene = lazy(() => import('./three/Scenes3D').then((m) => ({ default: m.MarketScene })));
const StreetScene = lazy(() => import('./three/Scenes3D').then((m) => ({ default: m.StreetScene })));

type Choice = { l: string; v: number; r: string; jeu?: boolean; rate?: number; rr?: string };
type Rencontre = { id: string; t: string; c: Choice[] };
export type TerrainKind = 'marche' | 'porte';
const CONF: Record<TerrainKind, { data: { lieux: string[]; rencontres: Rencontre[] }; n: number; title: string; step: string; start: number }> = {
  marche: { data: MARCHE as any, n: 4, title: 'Marché du dimanche', step: 'Rencontre', start: 0.3 },
  porte: { data: PORTE as any, n: 3, title: 'Porte-à-porte', step: 'Porte', start: 0.25 },
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Un habitant au hasard pour chaque porte (toujours le même pour une porte donnée). */
function residentOf(key: string): Avatar {
  const r = new Rng(hashStr(key));
  return { ...randomAvatar(r, r.next() < 0.5 ? 'F' : 'H'), outfit: 'chemise' };
}

export default function TerrainGame({ kind, s, me, onDone, onCancel }: { kind: TerrainKind; s: GameState; me: Politician; onDone: (score: number) => void; onCancel: () => void }) {
  const cf = CONF[kind];
  const party = me.partyId ? s.parties[me.partyId] : undefined;
  const color = party?.color ?? '#d4af37';
  const [seed] = useState(() => Math.floor(Math.random() * 1e6));
  // des rencontres différentes, dont au moins une qui se joue au mini-jeu
  const steps = useMemo(() => {
    const r = new Rng(seed);
    const pool = r.shuffle([...cf.data.rencontres]);
    const out = pool.slice(0, cf.n);
    if (!out.some((x) => x.c.some((c) => c.jeu))) out[out.length - 1] = pool.find((x) => x.c.some((c) => c.jeu))!;
    return out;
  }, []);
  const lieu = cf.data.lieux[seed % cf.data.lieux.length];
  const [i, setI] = useState(0);
  const [sc, setSc] = useState(cf.start);
  const [mood, setMood] = useState<'cheer' | 'boo' | null>(null);
  const [fb, setFb] = useState<string | null>(null);
  const [playing, setPlaying] = useState<Choice | null>(null);
  const ease = clamp01((me.stats.charisme * 0.6 + me.stats.eloquence * 0.4) / 100);
  const apply = (v: number, text: string) => {
    setSc((x) => clamp01(x + v));
    setMood(v > 0.12 ? 'cheer' : v < 0 ? 'boo' : null);
    setTimeout(() => setMood(null), 1600);
    setFb(text || (v > 0 ? 'Ça se passe bien.' : v < 0 ? 'Ça se passe mal.' : 'Rien de marquant.'));
  };
  // un seul minuteur fait passer à la rencontre suivante : rien ne peut rester bloqué
  useEffect(() => {
    if (!fb) return;
    const t = setTimeout(() => {
      setFb(null);
      setPlaying(null);
      setI((x) => x + 1);
    }, 2100);
    return () => clearTimeout(t);
  }, [fb]);
  const choose = (c: Choice) => (c.jeu ? setPlaying(c) : apply(c.v, c.r));
  const step = steps[i];
  const over = i >= steps.length;
  const resident = useMemo(() => residentOf(`${seed}|${Math.min(i, steps.length - 1)}`), [i]);
  const scene =
    kind === 'marche' ? (
      <MarketScene me={me.avatar} color={color} warm={sc} mood={mood} focusY={0.34} />
    ) : (
      <StreetScene me={me.avatar} color={color} resident={resident} door={Math.min(i, steps.length - 1)} open={!over} warm={sc} mood={mood} focusY={0.34} />
    );
  const label = kind === 'marche' ? `Ambiance · ${Math.round(3 + sc * 30)} personnes autour de toi` : `Accueil du quartier · ${Math.round(sc * 12)} voisins sortis`;
  return (
    <StageOverlay
      scene={scene}
      hud={<StageHud title={`${cf.title} · ${lieu}`} label={label} v={sc * 100} />}
      exitLabel={over ? undefined : i === 0 && !playing && !fb ? '✕ Annuler' : '⏭ Finir maintenant'}
      onExit={() => (i === 0 && !playing && !fb ? onCancel() : onDone(clamp01(sc - 0.05)))}
    >
      {!over ? (
        <div className="card fadein" key={i}>
          <span className="chip gold">{cf.step} {i + 1} / {steps.length}</span>
          <p style={{ margin: '10px 0' }}>{step.t}</p>
          {fb ? (
            <p className="fadein"><b>{fb}</b></p>
          ) : playing ? (
            <>
              <p className="small muted" style={{ marginBottom: 4 }}>« {playing.l} »</p>
              <MiniGame
                key={'mg' + i}
                kind={gameFor(seed, i)}
                ease={ease}
                pressure={0.3}
                text={playing.l}
                instant
                label="Vas-y !"
                onDone={(score) => (score >= 0.5 ? apply(playing.v, playing.r) : apply(playing.rate ?? -0.15, playing.rr ?? 'Ça tombe à plat.'))}
              />
            </>
          ) : (
            step.c.map((c) => (
              <button key={c.l} className="choice" onClick={() => choose(c)}>
                <div>{c.jeu && <div className="tiny gold">🎮 Se joue sur un mini-jeu</div>}<div className="t">{c.l}</div></div>
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="card fadein center">
          <h2>{sc > 0.7 ? (kind === 'marche' ? 'Un marché parfait' : 'Un quartier conquis') : sc > 0.4 ? (kind === 'marche' ? 'Un marché sympathique' : 'Une bonne tournée') : kind === 'marche' ? 'Un marché compliqué' : 'Des portes qui restent closes'}</h2>
          <p className="muted" style={{ margin: '6px 0 12px' }}>Accueil final : {Math.round(sc * 100)}/100.</p>
          <button className="btn primary lg" onClick={() => onDone(sc)}>Rentrer</button>
        </div>
      )}
    </StageOverlay>
  );
}
