// Sons synthétisés (aucun fichier à télécharger, marche hors ligne) : compte à rebours, jingle, foule, Marseillaise.
let ctx: AudioContext | null = null;
const KEY = 'pouvoir_son';

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}
export function setSoundOn(v: boolean) {
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* rien */
  }
}

function ac(): AudioContext | null {
  if (!soundOn()) return null;
  if (!ctx) {
    const C = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx!.state === 'suspended') ctx!.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, c.currentTime + start);
  g.gain.linearRampToValueAtTime(vol, c.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.05);
}

export function tick() {
  tone(1200, 0, 0.06, 'square', 0.05);
}

/** Le jingle des chaînes à 20 h. */
export function jingle() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.12, 0.5, 'triangle', 0.12));
  [261.63, 329.63, 392].forEach((f) => tone(f, 0.5, 1.4, 'sine', 0.08));
}

/** Les cris et applaudissements du QG (bruit filtré). */
export function crowd(seconds = 2.5, happy = true) {
  const c = ac();
  if (!c) return;
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.min(1, i / (c.sampleRate * 0.15)) * Math.min(1, (len - i) / (c.sampleRate * 0.8));
    d[i] = (Math.random() * 2 - 1) * env * (0.6 + 0.4 * Math.sin(i / 900));
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = happy ? 1400 : 700;
  f.Q.value = 0.6;
  const g = c.createGain();
  g.gain.value = 0.25;
  src.connect(f).connect(g).connect(c.destination);
  src.start();
}

/** Les premières mesures de la Marseillaise (domaine public). */
export function marseillaise() {
  const N: Record<string, number> = { D4: 293.66, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25 };
  const seq: [string, number][] = [
    ['D4', 0.25], ['D4', 0.375], ['D4', 0.125], ['G4', 0.5], ['G4', 0.5], ['A4', 0.5], ['A4', 0.5], ['D5', 0.75], ['B4', 0.25],
    ['G4', 0.375], ['G4', 0.125], ['B4', 0.375], ['G4', 0.125], ['E4' in N ? 'E4' : 'D4', 0.5], ['C5', 1], ['A4', 0.375], ['G4', 0.125], ['A4', 1],
  ];
  let t = 0;
  for (const [n, d] of seq) {
    tone(N[n] ?? 392, t, d * 0.95 * 0.9, 'triangle', 0.1);
    tone((N[n] ?? 392) / 2, t, d * 0.95 * 0.9, 'sine', 0.05);
    t += d * 0.9;
  }
}

/** Le tampon qui s'écrase sur une note (mode Élysée). */
export function stamp() {
  const c = ac();
  if (!c) return;
  tone(90, 0, 0.18, 'square', 0.12);
  tone(60, 0.01, 0.25, 'sine', 0.18);
}
/** La plume sur le papier. */
export function plume() {
  for (let i = 0; i < 5; i++) tone(2400 + i * 180, i * 0.035, 0.03, 'triangle', 0.02);
}
