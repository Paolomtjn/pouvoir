// Les mini-jeux de prise de parole (interviews, meeting). Aucun hasard dans le résultat : c'est ton geste qui compte.
// Ils tournent à chaque réponse ; ton éloquence les rend plus faciles, un journaliste hostile plus durs.
// Chaque jeu rend un score de 0 à 1 : réussi à partir de 0,5 (sinon tu bafouilles), « parfait » à partir de 0,85.
import { useEffect, useMemo, useRef, useState } from 'react';
import { TimingBar, easyGames, type Zone } from './TimingGame';

// Trois jeux simples et calmes : les jeux trop rapides (« Garde le fil », « Chasse les euh ») ont été retirés.
export type GameKind = 'timing' | 'souffle' | 'chiffre';
const ALL: GameKind[] = ['timing', 'souffle', 'chiffre'];
export const GAME_INFO: Record<GameKind, { name: string; ico: string; rate: string }> = {
  timing: { name: 'Le bon moment', ico: '⏱️', rate: '😬 Tu bafouilles…' },
  souffle: { name: 'Prends ton souffle', ico: '🫁', rate: '😬 Tu t\'emballes, la phrase sort de travers…' },
  chiffre: { name: 'Le bon chiffre', ico: '🔢', rate: '😬 Mauvais chiffre… les fact-checkeurs vont adorer.' },
};

/** Option du menu Confort : ne garder que « le bon moment ». */
export const onlyTiming = () => !!localStorage.getItem('pouvoir_onlytiming');
/** Le mini-jeu du n-ième passage : on tourne entre tous, jamais deux fois le même d'affilée. */
export function gameFor(seed: number, n: number): GameKind {
  return onlyTiming() ? 'timing' : ALL[(seed + n) % ALL.length];
}
export const zoneOf = (score: number): Zone => (score >= 0.85 ? 'parfait' : score >= 0.5 ? 'bon' : 'rate');
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** score d'un écart à la cible : plein centre = 1, bord de zone = 0,5, au-delà ça chute vite */
const gapScore = (d: number, h: number) => (d <= h ? 0.5 + 0.5 * (1 - d / h) : Math.max(0, 0.45 - (d - h) * 1.6));

export function MiniGame({ kind, ease, pressure, text, label, instant, onDone }: {
  kind: GameKind;
  /** 0 à 1 : tes chances (éloquence…) ; plus c'est haut, plus c'est facile */
  ease: number;
  /** 0 à 1 : la pression (hostilité, casserole, fin de meeting) */
  pressure: number;
  /** ta phrase (pas utilisée par les jeux actuels, gardée pour de futurs mini-jeux) */
  text?: string;
  label: string;
  /** le parent affiche lui-même le résultat */
  instant?: boolean;
  onDone: (score: number, zone: Zone) => void;
}) {
  const info = GAME_INFO[kind];
  const [res, setRes] = useState<{ score: number; zone: Zone } | null>(null);
  const done = useRef(false);
  const cb = useRef(onDone);
  cb.current = onDone;
  const end = useRef((score: number) => {
    if (done.current) return;
    done.current = true;
    const sc = clamp01(score);
    const z = zoneOf(sc);
    setRes({ score: sc, zone: z });
    if (instant) cb.current(sc, z);
    else setTimeout(() => cb.current(sc, z), 1100);
  }).current;
  const e = clamp01(ease);
  const p = clamp01(pressure);
  return (
    <div className="minigame">
      <div className="minigame-h"><span className="chip gold">{info.ico} {info.name}</span></div>
      {kind === 'timing' ? (
        <TimingBar half={0.13 + e * 0.19} speed={0.0011 + p * 0.0005} label={label} instant={instant} hint="Clique (ou Espace) quand le curseur passe dans la zone dorée. Raté, tu bafouilles." onDone={onDone} />
      ) : (
        <>
          {!res && kind === 'souffle' && <Souffle ease={e} pressure={p} end={end} />}
          {!res && kind === 'chiffre' && <Chiffre ease={e} pressure={p} end={end} />}
          {res && !instant && (
            <p className={'fadein timing-res ' + res.zone}>
              {res.zone === 'parfait' ? '🎯 Parfait : phrase nette, ton assuré.' : res.zone === 'bon' ? '👍 Réponse fluide, sans accroc.' : info.rate}
            </p>
          )}
        </>
      )}
    </div>
  );
}

type GameProps = { ease: number; pressure: number; end: (score: number) => void };

/** Une boucle d'animation qui s'arrête toute seule. */
function useFrame(fn: (dt: number, t: number) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const loop = (t: number) => {
      ref.current(Math.min(0.25, (t - last) / 1000), (t - t0) / 1000);
      last = t;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}

// ------------------------------------------------------------------ 🫁 Prends ton souffle
/** Maintiens le bouton : la jauge se remplit. Relâche quand elle est dans la zone dorée. Trop tard, tu t'emballes. */
function Souffle({ ease, pressure, end }: GameProps) {
  const easy = easyGames();
  const h = Math.min(0.24, (0.1 + ease * 0.1) * (easy ? 1.45 : 1));
  const target = useMemo(() => 0.5 + Math.random() * 0.28, []);
  const speed = (0.28 + pressure * 0.12) * (easy ? 0.75 : 1);
  const [fill, setFill] = useState(0);
  const f = useRef(0);
  const holding = useRef(false);
  const over = useRef(false);
  useFrame((dt) => {
    if (!holding.current || over.current) return;
    f.current = Math.min(1, f.current + dt * speed);
    setFill(f.current);
    if (f.current >= 1) {
      over.current = true;
      end(0.1);
    }
  });
  const press = () => {
    if (!over.current) holding.current = true;
  };
  const release = () => {
    if (!holding.current || over.current) return;
    holding.current = false;
    over.current = true;
    end(gapScore(Math.abs(f.current - target), h));
  };
  useEffect(() => {
    const down = (ev: KeyboardEvent) => {
      if (ev.code !== 'Space') return;
      ev.preventDefault();
      if (!ev.repeat) press();
    };
    const up = (ev: KeyboardEvent) => {
      if (ev.code !== 'Space') return;
      ev.preventDefault();
      release();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('pointerup', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('pointerup', release);
    };
  }, []);
  return (
    <div className="timing">
      <p className="tiny muted">Maintiens le bouton (ou Espace) pour prendre ton souffle, et relâche quand la jauge est dans la zone dorée. Trop long, tu t'emballes.</p>
      <div className="timing-bar" aria-hidden>
        <div className="timing-zone" style={{ left: `${(target - h) * 100}%`, width: `${h * 200}%` }} />
        <div className="timing-perfect" style={{ left: `${(target - h * 0.35) * 100}%`, width: `${h * 70}%` }} />
        <div className="souffle-fill" style={{ width: `${fill * 100}%` }} />
      </div>
      <button className="btn primary lg block hold-btn" onPointerDown={(ev) => { ev.preventDefault(); press(); }} onContextMenu={(ev) => ev.preventDefault()}>
        Maintiens… puis relâche
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ 🔢 Le bon chiffre
/** Les chiffres qu'on cite à l'antenne : une valeur, son unité, et une décimale ou non. */
const FIGURES: { u: string; dec: boolean; min: number; max: number }[] = [
  { u: '% de chômage', dec: true, min: 5, max: 9.9 },
  { u: 'milliards d\'euros', dec: false, min: 8, max: 95 },
  { u: '% d\'inflation', dec: true, min: 1.1, max: 6.9 },
  { u: '000 logements', dec: false, min: 120, max: 980 },
  { u: '000 policiers', dec: false, min: 110, max: 160 },
  { u: '% de déficit', dec: true, min: 3.1, max: 6.8 },
  { u: 'euros de SMIC net', dec: false, min: 1350, max: 1650 },
  { u: 'lits d\'hôpital fermés', dec: false, min: 2100, max: 9800 },
  { u: 'ans de retraite', dec: true, min: 60.5, max: 64.9 },
];
const fmtNum = (v: number, dec: boolean) => (dec ? v.toFixed(1).replace('.', ',') : Math.round(v).toLocaleString('fr-FR'));
/** Un chiffre s'affiche un instant ; il faut ensuite retrouver le bon parmi quatre, vite. */
function Chiffre({ ease, pressure, end }: GameProps) {
  const easy = easyGames();
  const q = useMemo(() => {
    const f = FIGURES[Math.floor(Math.random() * FIGURES.length)];
    const raw = f.min + Math.random() * (f.max - f.min);
    const v = f.dec ? Math.round(raw * 10) / 10 : Math.round(raw);
    // des pièges qui ressemblent : chiffres inversés, ordre de grandeur, petit écart
    const s0 = fmtNum(v, f.dec);
    const swapped = Number(s0.replace(/\s/g, '').replace(',', '.').split('').reverse().join('').replace(/^\./, '0.'));
    const cands = [v * (f.dec ? 1.15 : 1.2), v * (f.dec ? 0.85 : 0.8), swapped, v + (f.dec ? 0.4 : Math.max(2, v * 0.07)), v - (f.dec ? 0.3 : Math.max(2, v * 0.05))]
      .map((x) => (f.dec ? Math.round(x * 10) / 10 : Math.round(x)))
      .filter((x) => x > 0 && fmtNum(x, f.dec) !== s0);
    const traps = [...new Set(cands.map((x) => fmtNum(x, f.dec)))].slice(0, 3);
    const opts = [s0, ...traps].sort(() => Math.random() - 0.5);
    return { u: f.u, good: s0, opts };
  }, []);
  const show = (2.4 + ease * 1.2) * (easy ? 1.4 : 1);
  const limit = (8 + ease * 3) * (easy ? 1.4 : 1);
  const [phase, setPhase] = useState<'voir' | 'choisir'>('voir');
  const [left, setLeft] = useState(limit);
  const t0 = useRef(0);
  const over = useRef(false);
  useFrame((_, t) => {
    if (over.current) return;
    if (t < show) return;
    if (!t0.current) {
      t0.current = t;
      setPhase('choisir');
    }
    const l = Math.max(0, limit - (t - t0.current));
    setLeft(l);
    if (l <= 0) {
      over.current = true;
      end(0.1);
    }
  });
  const pick = (o: string) => {
    if (over.current || phase !== 'choisir') return;
    over.current = true;
    end(o === q.good ? 0.55 + 0.45 * (left / limit) : 0.2);
  };
  return (
    <div className="timing">
      <p className="tiny muted">{phase === 'voir' ? 'Retiens bien ce chiffre : tu vas devoir le citer !' : 'Lequel était le bon ? Vite !'}</p>
      {phase === 'voir' ? (
        <div className="chiffre-big">{q.good} <span>{q.u}</span></div>
      ) : (
        <>
          <div className="bar" style={{ height: 6, margin: '8px 0 10px' }}><i style={{ width: `${(left / limit) * 100}%`, background: left / limit > 0.35 ? 'var(--gold)' : 'var(--red)' }} /></div>
          <div className="grid g2" style={{ gap: 8 }}>
            {q.opts.map((o) => <button key={o} className="btn chiffre-opt" onClick={() => pick(o)}>{o} <span className="tiny muted">{q.u}</span></button>)}
          </div>
        </>
      )}
    </div>
  );
}
