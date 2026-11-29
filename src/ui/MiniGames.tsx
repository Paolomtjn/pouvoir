// Les mini-jeux de prise de parole (interviews, meeting). Aucun hasard dans le résultat : c'est ton geste qui compte.
// Ils tournent à chaque réponse ; ton éloquence les rend plus faciles, un journaliste hostile plus durs.
// Chaque jeu rend un score de 0 à 1 : réussi à partir de 0,5 (sinon tu bafouilles), « parfait » à partir de 0,85.
import { useEffect, useMemo, useRef, useState } from 'react';
import { TimingBar, easyGames, type Zone } from './TimingGame';

export type GameKind = 'timing' | 'souffle' | 'phrase' | 'fil' | 'euh';
const ALL: GameKind[] = ['timing', 'souffle', 'phrase', 'fil', 'euh'];
export const GAME_INFO: Record<GameKind, { name: string; ico: string; rate: string }> = {
  timing: { name: 'Le bon moment', ico: '⏱️', rate: '😬 Tu bafouilles…' },
  souffle: { name: 'Prends ton souffle', ico: '🫁', rate: '😬 Tu t\'emballes, la phrase sort de travers…' },
  phrase: { name: 'Remets ta phrase dans l\'ordre', ico: '🧩', rate: '😬 Tu t\'emmêles dans ta phrase…' },
  fil: { name: 'Garde le fil', ico: '🎯', rate: '😬 Tu perds le fil…' },
  euh: { name: 'Chasse les « euh »', ico: '🗯️', rate: '😬 « Euh… » : ça s\'entend.' },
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
  /** ta phrase, pour « Remets ta phrase dans l'ordre » */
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
        <TimingBar half={0.11 + e * 0.19} speed={0.0017 + p * 0.0011} label={label} instant={instant} hint="Clique (ou Espace) quand le curseur passe dans la zone dorée. Raté, tu bafouilles." onDone={onDone} />
      ) : (
        <>
          {!res && kind === 'souffle' && <Souffle ease={e} pressure={p} end={end} />}
          {!res && kind === 'phrase' && <Phrase ease={e} pressure={p} text={text ?? ''} end={end} />}
          {!res && kind === 'fil' && <Fil ease={e} pressure={p} end={end} />}
          {!res && kind === 'euh' && <Euh ease={e} pressure={p} end={end} />}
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
  const h = Math.min(0.2, (0.08 + ease * 0.1) * (easy ? 1.45 : 1));
  const target = useMemo(() => 0.5 + Math.random() * 0.28, []);
  const speed = (0.42 + pressure * 0.3) * (easy ? 0.75 : 1);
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

// ------------------------------------------------------------------ 🧩 Remets ta phrase dans l'ordre
function chunksOf(text: string): string[] {
  const words = text.replace(/[«»"“”]/g, '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 12);
  if (words.length < 3) return ['Je m\'engage', 'devant vous', 'ce soir'];
  const n = words.length <= 5 ? 3 : 4;
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(words.slice(Math.round((i * words.length) / n), Math.round(((i + 1) * words.length) / n)).join(' '));
  return out.filter(Boolean);
}
/** Les morceaux de ta phrase arrivent dans le désordre : clique-les dans le bon ordre avant la fin du temps. */
function Phrase({ ease, pressure, text, end }: GameProps & { text: string }) {
  const easy = easyGames();
  const chunks = useMemo(() => chunksOf(text), [text]);
  const order = useMemo(() => {
    let o = chunks.map((_, i) => i);
    for (let k = 0; k < 8 && o.every((v, i) => v === i); k++) o = o.slice().sort(() => Math.random() - 0.5);
    return o;
  }, [chunks]);
  const T = (5.5 + ease * 5) * (easy ? 1.4 : 1) * (1 - pressure * 0.2);
  const [placed, setPlaced] = useState(0);
  const [used, setUsed] = useState<number[]>([]);
  const [errors, setErrors] = useState(0);
  const [left, setLeft] = useState(T);
  const [shake, setShake] = useState<number | null>(null);
  const over = useRef(false);
  const leftRef = useRef(T);
  useFrame((dt) => {
    if (over.current) return;
    leftRef.current = Math.max(0, leftRef.current - dt);
    setLeft(leftRef.current);
    if (leftRef.current <= 0) {
      over.current = true;
      end((placed / chunks.length) * 0.45);
    }
  });
  const tap = (idx: number) => {
    if (over.current) return;
    if (chunks[idx] === chunks[placed]) {
      const np = placed + 1;
      setPlaced(np);
      setUsed([...used, idx]);
      if (np === chunks.length) {
        over.current = true;
        let sc = 0.55 + 0.45 * (leftRef.current / T) - 0.12 * errors;
        if (errors >= 3) sc = Math.min(sc, 0.45);
        end(sc);
      }
    } else {
      setErrors(errors + 1);
      setShake(idx);
      setTimeout(() => setShake(null), 350);
    }
  };
  return (
    <div className="timing">
      <p className="tiny muted">Ta phrase arrive en morceaux : clique-les dans le bon ordre avant la fin du temps. Chaque erreur te coûte.</p>
      <div className="phrase-line">« {chunks.slice(0, placed).join(' ')}{placed < chunks.length ? ' …' : ''} »</div>
      <div className="bar" style={{ height: 6, margin: '8px 0 10px' }}><i style={{ width: `${(left / T) * 100}%`, background: left / T > 0.35 ? 'var(--gold)' : 'var(--red)' }} /></div>
      <div className="row wrap" style={{ gap: 8 }}>
        {order.filter((idx) => !used.includes(idx)).map((idx) => (
          <button key={idx} className={'btn phrase-chunk' + (shake === idx ? ' shake' : '')} onClick={() => tap(idx)}>{chunks[idx]}</button>
        ))}
      </div>
      {errors > 0 && <p className="tiny" style={{ color: '#fca5a5', marginTop: 6 }}>{errors} erreur{errors > 1 ? 's' : ''}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ 🎯 Garde le fil
/** Le point doré bouge (le journaliste te coupe, relance…) : garde ton curseur ou ton doigt dessus. */
function Fil({ ease, pressure, end }: GameProps) {
  const easy = easyGames();
  const box = useRef<HTMLDivElement>(null);
  const r = (24 + ease * 16) * (easy ? 1.3 : 1);
  const D = 3.6;
  const w = (1.05 + pressure * 0.8) * (easy ? 0.75 : 1);
  const ptr = useRef<{ x: number; y: number } | null>(null);
  const [tgt, setTgt] = useState({ x: 0.5, y: 0.5 });
  const [on, setOn] = useState(false);
  const [started, setStarted] = useState(false);
  const st = useRef({ started: false, t: 0, onT: 0, over: false, phase: Math.random() * 6 });
  const [prog, setProg] = useState(0);
  useFrame((dt) => {
    const k = st.current;
    const el = box.current;
    if (!el || k.over) return;
    const W = el.clientWidth;
    const H = el.clientHeight;
    let x = 0.5;
    let y = 0.5;
    if (k.started) {
      k.t += dt;
      x = 0.5 + 0.38 * Math.sin(k.t * w + k.phase);
      y = 0.5 + 0.3 * Math.sin(k.t * w * 1.37 + k.phase * 0.7);
    }
    setTgt({ x, y });
    const P = ptr.current;
    const inside = !!P && Math.hypot(P.x - x * W, P.y - y * H) <= r;
    setOn(inside);
    if (!k.started) {
      if (inside) {
        k.started = true;
        setStarted(true);
      }
      return;
    }
    if (inside) k.onT += dt;
    setProg(k.t / D);
    if (k.t >= D) {
      k.over = true;
      const frac = k.onT / D;
      end(frac >= 0.6 ? 0.5 + (0.5 * (frac - 0.6)) / 0.4 : (frac / 0.6) * 0.45);
    }
  });
  const move = (ev: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    ptr.current = { x: ev.clientX - b.left, y: ev.clientY - b.top };
  };
  return (
    <div className="timing">
      <p className="tiny muted">{started ? 'Ne le lâche pas !' : 'Pose ton curseur (ou ton doigt) sur le point doré pour commencer, puis suis-le sans le lâcher.'}</p>
      <div ref={box} className="fil-box" onPointerMove={move} onPointerDown={move} onPointerLeave={() => (ptr.current = null)}>
        <div className={'fil-dot' + (on ? ' on' : '')} style={{ left: `calc(${tgt.x * 100}% - ${r}px)`, top: `calc(${tgt.y * 100}% - ${r}px)`, width: r * 2, height: r * 2 }} />
      </div>
      <div className="bar" style={{ height: 6, marginTop: 8 }}><i style={{ width: `${Math.min(1, prog) * 100}%`, background: 'var(--gold)' }} /></div>
    </div>
  );
}

// ------------------------------------------------------------------ 🗯️ Chasse les « euh »
const TICS = ['euh…', 'bah…', 'en fait…', 'voilà…', 'du coup…', 'hum…', 'genre…', 'bon…'];
/** Les tics de langage surgissent : clique chacun avant qu'il ne t'échappe. */
function Euh({ ease, pressure, end }: GameProps) {
  const easy = easyGames();
  const N = 6;
  const life = (0.8 + ease * 0.8) * (easy ? 1.4 : 1) * (1 - pressure * 0.25);
  const spawns = useMemo(() => Array.from({ length: N }, (_, i) => ({ id: i, word: TICS[Math.floor(Math.random() * TICS.length)], x: 6 + Math.random() * 74, y: 8 + Math.random() * 64, t0: 0.5 + i * 0.75 })), []);
  const [now, setNow] = useState(0);
  const [caught, setCaught] = useState<number[]>([]);
  const c = useRef<number[]>([]);
  const over = useRef(false);
  useFrame((_, t) => {
    if (over.current) return;
    setNow(t);
    if (t > spawns[N - 1].t0 + life + 0.1) {
      over.current = true;
      const k = c.current.length;
      end(k >= 4 ? 0.5 + (0.5 * (k - 4)) / (N - 4) : (k / 4) * 0.45);
    }
  });
  return (
    <div className="timing">
      <p className="tiny muted">Les tics de langage arrivent : clique sur chaque « euh » avant qu'il ne t'échappe. Il en faut au moins 4 sur {N}.</p>
      <div className="fil-box">
        {spawns.filter((b) => now >= b.t0 && now < b.t0 + life && !caught.includes(b.id)).map((b) => (
          <button key={b.id} className="euh-bubble" style={{ left: `${b.x}%`, top: `${b.y}%` }} onPointerDown={() => { if (!c.current.includes(b.id)) { c.current = [...c.current, b.id]; setCaught(c.current); } }}>{b.word}</button>
        ))}
      </div>
      <p className="tiny muted" style={{ marginTop: 6 }}>Attrapés : <b>{caught.length}</b> / {N}</p>
    </div>
  );
}
