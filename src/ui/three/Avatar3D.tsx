// Avatar 3D (V4.2) : un buste stylisé, construit entièrement par le code (aucun fichier 3D, marche hors ligne).
// - La tête est une sphère déformée (forme du visage, mâchoire, menton, carrure).
// - Les cheveux et la barbe sont des « coques » qui épousent exactement la tête : plus de cheveux qui flottent
//   ou qui traversent le visage. Les cheveux longs tombent derrière les épaules sans traverser le buste.
// - Les vêtements (revers, cravate, chemise, boutons, poches…) sont collés à la surface du buste.
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Avatar } from '../../engine/types';
import { normAvatar } from '../../engine/style';
import { HAIR_COLORS, SKIN_TONES, OUTFIT_BY_ID, TIE_COLORS, EYE_COLORS, SHIRT_COLORS } from '../../data/style';

const HEAD_Y = 0.6;
const HR = 0.36;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (c1: string, c2: string, t: number) => new THREE.Color(c1).lerp(new THREE.Color(c2), t).getStyle();
const shade = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k).getStyle();

function Mat({ color, rough = 0.75, metal = 0, opacity, side = THREE.FrontSide }: { color: string; rough?: number; metal?: number; opacity?: number; side?: THREE.Side }) {
  return <meshStandardMaterial color={color} roughness={rough} metalness={metal} transparent={opacity !== undefined} opacity={opacity ?? 1} side={side} />;
}

// ---------------------------------------------------------------- la tête
interface FaceP { sx: number; sy: number; sz: number; taper: number; chin: number }
function faceParams(face: number, build: number, cheeks = 1, chin = 1): FaceP {
  const B: FaceP[] = [
    { sx: 0.9, sy: 1.1, sz: 0.98, taper: 0.26, chin: 0.05 }, // ovale
    { sx: 0.93, sy: 1.06, sz: 0.98, taper: 0.1, chin: 0.03 }, // carré
    { sx: 0.85, sy: 1.15, sz: 0.97, taper: 0.28, chin: 0.06 }, // fin
    { sx: 0.96, sy: 1.03, sz: 0.99, taper: 0.15, chin: 0.02 }, // rond
  ];
  const b = B[face] ?? B[0];
  return { ...b, sx: b.sx + (build - 1) * 0.035 + (cheeks - 1) * 0.03, taper: Math.max(0.04, b.taper - (cheeks - 1) * 0.06), chin: b.chin + (chin - 1) * 0.035 };
}
/** Point de la surface de la tête (par rapport au centre) pour une direction unitaire. */
function headPt(d: THREE.Vector3, f: FaceP): THREE.Vector3 {
  let x = d.x;
  let z = d.z;
  const y = d.y;
  if (y < 0) {
    const t = -y;
    x *= 1 - f.taper * Math.pow(t, 1.5);
    z *= 1 - f.taper * 0.45 * t * t;
    if (z > 0) z += f.chin * Math.pow(t, 3) * z;
  }
  if (z < 0) z *= 0.95;
  if (z > 0.55) z = 0.55 + (z - 0.55) * 0.88; // visage un peu plus plat
  return V(x * HR * f.sx, y * HR * f.sy, z * HR * f.sz);
}
function unit(x: number, y: number, z: number) {
  return V(x, y, z).normalize();
}
/** Position sur la tête (coordonnées du buste), décalée vers l'extérieur de `lift`. */
function onHead(f: FaceP, x: number, y: number, z: number, lift = 0) {
  const d = unit(x, y, z);
  const p = headPt(d, f);
  return p.add(p.clone().normalize().multiplyScalar(lift)).add(V(0, HEAD_Y, 0));
}
/** Une sphère déformée par une fonction (tête, cheveux, barbe). */
function shellGeom(map: (d: THREE.Vector3) => THREE.Vector3, ws = 72, hs = 52) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const d = V();
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const p = map(d);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

function Head({ a, f, skin }: { a: Avatar; f: FaceP; skin: string }) {
  const geo = useMemo(() => shellGeom((d) => headPt(d, f), 56, 40), [f]);
  const eye = EYE_COLORS[(a.eyeColor ?? 1) % EYE_COLORS.length];
  const hair = HAIR_COLORS[a.hairColor % HAIR_COLORS.length];
  const browColor = ['#d8d2c8', '#f1ede4', '#e2c27d', '#c99a58'].includes(hair) ? shade(hair, 0.62) : mix(hair, skin, 0.15);
  const lip = mix(skin, '#a4504a', 0.42);
  const line = shade(skin, 0.86);
  const age = a.age ?? 45;
  const brow = 0.011 + (a.brows ?? 1) * 0.005;
  const neckR = 0.13 * (1 + ((a.build ?? 1) - 1) * 0.12);
  const earK = a.ears ?? 1;
  const eyeK = [0.85, 1, 1.14][a.eyeSize ?? 1] ?? 1;
  const noseK = a.nose ?? 1;
  const lipK = [0.72, 1, 1.32][a.lips ?? 1] ?? 1;
  const smile = a.smile ?? 0;
  const tilt = [-0.06, 0.12, -0.24][a.browArch ?? 0] ?? 0;
  return (
    <group>
      <mesh geometry={geo} position={[0, HEAD_Y, 0]}>
        <Mat color={skin} rough={0.62} />
      </mesh>
      {/* cou */}
      <mesh position={[0, HEAD_Y - 0.33, -0.01]}>
        <cylinderGeometry args={[neckR, neckR * 1.12, 0.3, 24]} />
        <Mat color={skin} rough={0.65} />
      </mesh>
      {/* oreilles */}
      {[-1, 1].map((s) => {
        const p = onHead(f, s, 0.02, -0.08, 0.008);
        return (
          <group key={'o' + s} position={p} rotation={[0, s * 0.35, 0]}>
            <mesh scale={[0.45 + earK * 0.12, 1.05, 0.72]}>
              <sphereGeometry args={[0.058 + earK * 0.012, 16, 12]} />
              <Mat color={skin} rough={0.65} />
            </mesh>
            <mesh position={[s * 0.012, 0, 0.005]} scale={[0.2, 0.62, 0.45]}>
              <sphereGeometry args={[0.068, 12, 10]} />
              <Mat color={line} />
            </mesh>
          </group>
        );
      })}
      {/* yeux : globe, iris, pupille, paupière */}
      {[-1, 1].map((s) => {
        const dir = unit(s * 0.34, 0.1, 0.94);
        const c = headPt(dir, f).add(V(0, HEAD_Y, 0)).sub(dir.clone().multiplyScalar(0.022));
        return (
          <group key={'e' + s} position={c} scale={[eyeK, eyeK * (smile >= 2 ? 0.85 : 1), eyeK]}>
            <mesh scale={[1.15, 0.85, 1]}>
              <sphereGeometry args={[0.034, 20, 16]} />
              <Mat color="#f2efe9" rough={0.3} />
            </mesh>
            <mesh position={[0, 0, 0.027]} scale={[1, 1, 0.45]}>
              <sphereGeometry args={[0.017, 18, 14]} />
              <Mat color={eye} rough={0.2} />
            </mesh>
            <mesh position={[0, 0, 0.0345]} scale={[1, 1, 0.4]}>
              <sphereGeometry args={[0.008, 12, 10]} />
              <Mat color="#0b0b0b" rough={0.1} />
            </mesh>
            <mesh position={[0.005, 0.006, 0.036]}>
              <sphereGeometry args={[0.0028, 6, 6]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            {/* paupières */}
            <mesh rotation={[-0.15, 0, 0]} scale={[1.2, 1, 1.05]}>
              <sphereGeometry args={[0.037, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.4]} />
              <Mat color={skin} rough={0.6} />
            </mesh>
            <mesh rotation={[Math.PI + 0.35, 0, 0]} scale={[1.2, 1, 1.05]}>
              <sphereGeometry args={[0.036, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.22]} />
              <Mat color={skin} rough={0.6} />
            </mesh>
            {age >= 58 && (
              <mesh position={[0, -0.042, 0.02]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.006, 0.045, 4, 8]} />
                <Mat color={line} />
              </mesh>
            )}
          </group>
        );
      })}
      {/* sourcils */}
      {[-1, 1].map((s) => (
        <mesh key={'b' + s} position={onHead(f, s * 0.34, 0.3, 0.9, 0.006)} rotation={[-0.25, s * 0.36, s * tilt]}>
          <boxGeometry args={[0.115, brow, 0.02]} />
          <Mat color={browColor} rough={0.95} />
        </mesh>
      ))}
      {/* nez */}
      <group>
        <mesh position={onHead(f, 0, 0.02, 1, 0.012 + (noseK === 2 ? 0.006 : 0))} rotation={[-0.32, 0, 0]} scale={[noseK === 3 ? 1.1 : 0.85, noseK === 0 ? 0.8 : noseK === 2 ? 1.18 : 1, 1]}>
          <capsuleGeometry args={[0.024, 0.11, 6, 12]} />
          <Mat color={skin} rough={0.62} />
        </mesh>
        <mesh position={onHead(f, 0, noseK === 2 ? -0.135 : -0.12, 1, noseK === 0 ? 0.026 : noseK === 2 ? 0.04 : 0.032)} scale={[noseK === 3 ? 1.3 : 1.05, 0.9, 1]}>
          <sphereGeometry args={[noseK === 0 ? 0.025 : 0.03, 16, 12]} />
          <Mat color={skin} rough={0.6} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={'n' + s} position={onHead(f, s * (noseK === 3 ? 0.09 : 0.075), -0.15, 1, 0.014)}>
            <sphereGeometry args={[noseK === 3 ? 0.023 : 0.019, 12, 10]} />
            <Mat color={shade(skin, 0.97)} rough={0.62} />
          </mesh>
        ))}
      </group>
      {/* bouche */}
      <Mouth f={f} lip={lip} lipK={lipK} smile={smile} />
      {/* rides selon l'âge */}
      {age >= 48 && [0.55, 0.62, ...(age >= 62 ? [0.48] : [])].map((y) => (
        <mesh key={'r' + y} position={onHead(f, 0, y, 0.82, 0.002)} rotation={[-0.55 - (y - 0.55), 0, 0]}>
          <torusGeometry args={[0.13, 0.0035, 4, 24, Math.PI * 0.55]} />
          <Mat color={line} />
        </mesh>
      ))}
      {age >= 50 && [-1, 1].map((s) => (
        <mesh key={'nl' + s} position={onHead(f, s * 0.21, -0.26, 0.95, 0.003)} rotation={[0, 0, s * 0.35]}>
          <capsuleGeometry args={[0.0028, 0.07, 4, 8]} />
          <Mat color={line} />
        </mesh>
      ))}
    </group>
  );
}

/** La bouche : deux lèvres courbées ; un sourire relève les coins (et montre les dents). */
function Mouth({ f, lip, lipK, smile }: { f: FaceP; lip: string; lipK: number; smile: number }) {
  const geos = useMemo(() => {
    const w = 0.05 + smile * 0.006;
    const up = smile * 0.009;
    const curve = (y0: number, sag: number) => new THREE.QuadraticBezierCurve3(V(-w, y0 + up, -0.006), V(0, y0 - sag, 0.004), V(w, y0 + up, -0.006));
    return {
      upper: new THREE.TubeGeometry(curve(0.009, 0.004 + up * 0.4), 20, 0.0105 * lipK, 8, false),
      lower: new THREE.TubeGeometry(curve(-0.012 - smile * 0.004, 0.008 + up * 0.9), 20, 0.0135 * lipK, 8, false),
      line: new THREE.TubeGeometry(curve(-0.002 - smile * 0.002, 0.004 + up * 0.7), 20, 0.0032, 6, false),
    };
  }, [lipK, smile]);
  return (
    <group position={onHead(f, 0, -0.37, 0.93, 0.012)}>
      {smile >= 2 && (
        <mesh position={[0, -0.002, -0.001]} scale={[1, 0.45, 0.3]}>
          <sphereGeometry args={[0.045, 16, 10]} />
          <Mat color="#f4f1ea" rough={0.3} />
        </mesh>
      )}
      <mesh geometry={geos.upper}>
        <Mat color={lip} rough={0.45} />
      </mesh>
      <mesh geometry={geos.lower}>
        <Mat color={shade(lip, 1.06)} rough={0.4} />
      </mesh>
      {smile < 2 && (
        <mesh geometry={geos.line}>
          <Mat color={shade(lip, 0.5)} />
        </mesh>
      )}
    </group>
  );
}

// ---------------------------------------------------------------- les cheveux
/** La ligne des cheveux : hauteur (de −1 à 1) selon l'angle autour de la tête (0 devant, 0,5 à l'oreille, 1 derrière). */
type Line = [number, number][];
// homme, cheveux courts : front, golfes, pattes devant l'oreille, au-dessus de l'oreille, nuque
const L_SHORT: Line = [[0, 0.46], [0.17, 0.5], [0.29, 0.32], [0.38, 0.02], [0.44, -0.08], [0.47, 0.12], [0.53, 0.2], [0.62, 0.12], [0.75, -0.2], [1, -0.42]];
const L_HIGH: Line = [[0, 0.56], [0.17, 0.6], [0.29, 0.36], [0.38, 0.04], [0.44, -0.06], [0.47, 0.12], [0.53, 0.2], [0.62, 0.12], [0.75, -0.2], [1, -0.42]];
const L_LOW: Line = [[0, 0.36], [0.17, 0.4], [0.3, 0.25], [0.38, 0.0], [0.44, -0.1], [0.47, 0.08], [0.53, 0.14], [0.62, 0.06], [0.75, -0.25], [1, -0.46]];
// cheveux longs : ils couvrent les oreilles
const L_LONG: Line = [[0, 0.42], [0.15, 0.44], [0.3, 0.25], [0.4, -0.25], [0.6, -0.5], [1, -0.58]];
const L_FRINGE: Line = [[0, 0.14], [0.12, 0.16], [0.22, 0.2], [0.32, 0.05], [0.4, -0.25], [0.6, -0.5], [1, -0.58]];
// cheveux attachés : dégagent les oreilles
const L_TIED: Line = [[0, 0.44], [0.17, 0.46], [0.3, 0.28], [0.4, 0.1], [0.5, 0.18], [0.62, 0.05], [0.75, -0.25], [1, -0.45]];
function lineAt(l: Line, a: number) {
  for (let i = 1; i < l.length; i++) if (a <= l[i][0]) return lerp(l[i - 1][1], l[i][1], smooth(0, 1, (a - l[i - 1][0]) / (l[i][0] - l[i - 1][0])));
  return l[l.length - 1][1];
}
interface HairP { line: Line; thick: number; top?: number; sides?: number; fade?: number; volBack?: number; pomp?: number; part?: boolean; fringe?: number; curls?: number; horseshoe?: boolean }
const HAIR_P: Record<string, HairP> = {
  court: { line: L_SHORT, thick: 0.03, top: 0.02, sides: 0.5 },
  raie: { line: L_SHORT, thick: 0.034, top: 0.02, sides: 0.5, part: true },
  degrade: { line: L_SHORT, thick: 0.036, top: 0.02, fade: 0.36 },
  rase: { line: L_SHORT, thick: 0.009 },
  degarni: { line: L_SHORT, thick: 0.022, horseshoe: true },
  brosse: { line: L_SHORT, thick: 0.04, top: 0.05, sides: 0.45 },
  arriere: { line: L_HIGH, thick: 0.03, sides: 0.55, volBack: 0.03, pomp: 0.035 },
  boucles: { line: L_LOW, thick: 0.05, top: 0.02, curls: 0.02 },
  afro: { line: L_LOW, thick: 0.13, top: 0.06, curls: 0.016 },
  pixie: { line: L_LOW, thick: 0.034, top: 0.02, fringe: 0.022, sides: 0.6 },
  carre: { line: L_LONG, thick: 0.035, top: 0.015, part: true },
  frange: { line: L_FRINGE, thick: 0.035, top: 0.015, fringe: 0.02 },
  mi_long: { line: L_LONG, thick: 0.035, top: 0.015, part: true },
  long: { line: L_LONG, thick: 0.035, top: 0.015, part: true },
  ondule: { line: L_LONG, thick: 0.04, top: 0.02, part: true },
  chignon: { line: L_TIED, thick: 0.022 },
  queue: { line: L_TIED, thick: 0.022 },
  tresses: { line: L_TIED, thick: 0.024, part: true },
};
/** Épaisseur des cheveux dans cette direction (0 = pas de cheveux). */
function hairThickness(d: THREE.Vector3, p: HairP): number {
  const az = Math.atan2(d.x, d.z);
  const a = Math.abs(az) / Math.PI; // 0 devant, 0,5 sur le côté, 1 derrière
  const h = lineAt(p.line, a);
  if (d.y < h - 0.02) return 0;
  if (p.horseshoe && (d.y > 0.5 || a < 0.36)) return 0;
  let t = p.thick * smooth(h - 0.02, h + 0.08, d.y);
  if (p.sides) t *= lerp(p.sides, 1, smooth(0.15, 0.55, d.y));
  if (p.horseshoe) t *= smooth(0.52, 0.42, d.y) * smooth(0.34, 0.42, a);
  if (p.top) t += p.top * Math.max(0, d.y) ** 2;
  if (p.fade !== undefined) t = Math.max(Math.min(t, 0.009), t * smooth(p.fade - 0.08, p.fade + 0.06, d.y));
  if (p.volBack) t += p.volBack * Math.max(0, -d.z) * smooth(-0.2, 0.4, d.y);
  if (p.pomp) t += p.pomp * Math.max(0, d.z) * smooth(0.45, 0.8, d.y);
  if (p.part) {
    t -= 0.012 * Math.exp(-(((d.x - 0.26) / 0.035) ** 2)) * smooth(0.45, 0.6, d.y) * (d.z > -0.4 ? 1 : 0);
    t += 0.014 * smooth(0.25, -0.1, d.x) * Math.max(0, d.z) * smooth(0.45, 0.75, d.y);
  }
  if (p.fringe) t += p.fringe * smooth(0.35, 0.7, d.z) * smooth(h, h + 0.12, d.y) * (d.y < 0.75 ? 1 : 0.4);
  if (p.curls) t += p.curls * Math.max(0, Math.sin(az * 15) * Math.sin(d.y * 19) + 0.3) * smooth(h, h + 0.06, d.y);
  return Math.max(0, t);
}
function hairShell(style: string, f: FaceP, volume = 1) {
  const p = HAIR_P[style] ?? HAIR_P.court;
  const vk = [0.7, 1, 1.5][volume] ?? 1;
  return shellGeom((d) => {
    const t = hairThickness(d, p) * vk;
    const base = headPt(d, f);
    // là où il n'y a pas de cheveux, la coque passe juste sous la peau : le bord reste net et lisse
    return base.add(base.clone().normalize().multiplyScalar(t - 0.005));
  }, 112, 84);
}
/** Rayon de la tête dans le plan horizontal, pour une direction et une hauteur (par rapport au centre). */
function headRadiusAt(az: number, yRel: number, f: FaceP) {
  const dy = Math.max(-0.92, Math.min(0.92, yRel / (HR * f.sy)));
  const hz = Math.sqrt(1 - dy * dy);
  const p = headPt(V(Math.sin(az) * hz, dy, Math.cos(az) * hz), f);
  return Math.hypot(p.x, p.z);
}
/** Profil du buste : rayon horizontal à la hauteur y (coordonnées du buste). */
const PROFILE: [number, number][] = [[0.14, 0.36], [0.26, 0.31], [0.44, 0.25], [0.56, 0.17], [0.6, 0.04], [0.56, -0.3], [0.5, -0.7], [0.49, -1.15]];
function bodyR(y: number) {
  if (y >= PROFILE[0][1]) return PROFILE[0][0];
  for (let i = 1; i < PROFILE.length; i++) {
    const [r1, y1] = PROFILE[i - 1];
    const [r2, y2] = PROFILE[i];
    if (y >= y2) return lerp(r1, r2, (y1 - y) / (y1 - y2));
  }
  return PROFILE[PROFILE.length - 1][0];
}
const DEPTH = 0.62;
/** La nappe des cheveux longs : du haut de la tête jusqu'en bas, sans jamais traverser la tête ni le buste. */
function curtainGeom(f: FaceP, o: { bottom: number; gap: number; gapLow: number; flare: number; wave: number; curl: number; bx: number }) {
  const nu = 48;
  const nv = 30;
  const top = 0.06; // par rapport au centre de la tête
  const pos: number[] = [];
  const idx: number[] = [];
  const running: number[] = new Array(nu + 1).fill(0);
  const uvs: number[] = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    const yRel = lerp(top, o.bottom, v);
    const yAbs = HEAD_Y + yRel;
    const shoulders = smooth(-0.3, -0.48, yRel);
    const gap = lerp(o.gap, o.gapLow, shoulders);
    for (let i = 0; i <= nu; i++) {
      const az = gap + (i / nu) * (Math.PI * 2 - 2 * gap);
      let r = headRadiusAt(az, Math.max(yRel, -0.3), f) + lerp(0.03, 0.045, v);
      // les cheveux tombent droit (jamais vers l'intérieur) et passent par-dessus les épaules
      if (yAbs < 0.33) {
        const a = bodyR(yAbs) * o.bx + 0.03;
        const b = bodyR(yAbs) * DEPTH + 0.03;
        const s = Math.sin(az);
        const c = Math.cos(az);
        r = Math.max(r, 1 / Math.sqrt((s / a) ** 2 + (c / b) ** 2));
      }
      r = Math.max(r, running[i] * 0.995);
      running[i] = r;
      r += o.flare * smooth(0.7, 1, v);
      r -= o.curl * smooth(0.85, 1, v);
      r += o.wave * Math.sin(v * 15 + i * 0.4);
      pos.push(Math.sin(az) * r, yAbs, Math.cos(az) * r * (yAbs < 0.33 ? 1 : 0.98));
      uvs.push((i / nu) * 6, v * 3);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + nu + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Les coiffes : turban, keffieh (avec son cordon noir), toque. */
function Headwear({ kind, f, bx }: { kind: string; f: FaceP; bx: number }) {
  const checker = useMemo(() => {
    if (kind !== 'keffieh') return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#f4f0ea';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#c0283a';
    for (let y = 0; y < 64; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < 64; x += 8) g.fillRect(x, y, 4, 4);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [kind]);
  const cloth = useMemo(() => (kind === 'keffieh' ? curtainGeom(f, { bottom: -0.78, gap: 1.05, gapLow: 1.7, flare: 0.03, wave: 0.006, curl: 0, bx }) : null), [kind, f, bx]);
  const top = HEAD_Y + HR * f.sy;
  if (kind === 'turban')
    return (
      <group>
        <mesh position={[0, top - 0.05, -0.02]} scale={[HR * f.sx * 1.2, 0.17, HR * f.sz * 1.18]}>
          <sphereGeometry args={[1, 32, 20]} />
          <Mat color="#141414" rough={0.85} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, top - 0.1 + i * 0.045, -0.02]} rotation={[Math.PI / 2 + 0.12 - i * 0.05, 0, 0]} scale={[HR * f.sx * 1.12 - i * 0.02, HR * f.sz * 1.1 - i * 0.02, 1]}>
            <torusGeometry args={[1, 0.055, 10, 40]} />
            <Mat color={i % 2 ? '#1c1c1c' : '#101010'} rough={0.85} />
          </mesh>
        ))}
      </group>
    );
  if (kind === 'toque')
    return (
      <mesh position={[0.02, top - 0.03, -0.02]} rotation={[0, 0, -0.12]} scale={[HR * f.sx * 1.08, 0.2, HR * f.sz * 1.08]}>
        <sphereGeometry args={[1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
        <Mat color="#ece4d2" rough={0.8} side={THREE.DoubleSide} />
      </mesh>
    );
  if (kind === 'keffieh' && cloth && checker) {
    // le haut du keffieh s'arrête juste au-dessus des sourcils ; le cordon noir (agal) est posé dessus
    const cy = HEAD_Y + 0.1;
    const rx = HR * f.sx * 1.1;
    const ry = HR * f.sy * 0.95;
    const rz = HR * f.sz * 1.08;
    return (
      <group>
        <mesh position={[0, cy, -0.01]} scale={[rx, ry, rz]}>
          <sphereGeometry args={[1, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial map={checker} roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={cloth}>
          <meshStandardMaterial map={checker} roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
        {[0.42, 0.5].map((k) => {
          const h = ry * k;
          const s = Math.sqrt(1 - k * k);
          return (
            <mesh key={k} position={[0, cy + h, -0.01]} rotation={[Math.PI / 2, 0, 0]} scale={[rx * s + 0.012, rz * s + 0.012, 1]}>
              <torusGeometry args={[1, 0.028, 8, 40]} />
              <Mat color="#111" rough={0.6} />
            </mesh>
          );
        })}
      </group>
    );
  }
  return null;
}

function Hair({ a, f, color, skin }: { a: Avatar; f: FaceP; color: string; skin: string }) {
  const style = a.hairStyle ?? 'court';
  const bx = 1 + ((a.build ?? 1) - 1) * 0.06;
  const temples = a.temples ?? 0;
  const shell = useMemo(() => {
    if (style === 'chauve') return null;
    const g = hairShell(style, f, a.hairVolume ?? 1);
    // tempes grises : on éclaircit les côtés et le bas des cheveux
    const pos = g.attributes.position as THREE.BufferAttribute;
    const cols: number[] = [];
    const base = new THREE.Color(style === 'rase' ? mix(color, skin, 0.4) : color);
    const grey = new THREE.Color('#d4d0c8');
    const c = new THREE.Color();
    const d = V();
    for (let i = 0; i < pos.count; i++) {
      d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const side = smooth(0.35, 0.8, Math.abs(d.x)) * smooth(0.45, 0.05, d.y);
      c.copy(base).lerp(grey, temples * side * 0.85);
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return g;
  }, [style, f, a.hairVolume, temples, color, skin]);
  const curtain = useMemo(() => {
    const C: Record<string, Parameters<typeof curtainGeom>[1]> = {
      carre: { bottom: -0.3, gap: 1.0, gapLow: 1.0, flare: 0, wave: 0, curl: 0.02, bx },
      frange: { bottom: -0.3, gap: 1.0, gapLow: 1.0, flare: 0, wave: 0, curl: 0.02, bx },
      mi_long: { bottom: -0.6, gap: 0.95, gapLow: 2.05, flare: 0.015, wave: 0, curl: 0, bx },
      long: { bottom: -1.02, gap: 0.92, gapLow: 2.1, flare: 0.01, wave: 0, curl: 0, bx },
      ondule: { bottom: -0.95, gap: 0.92, gapLow: 2.05, flare: 0.03, wave: 0.012, curl: 0, bx },
    };
    return C[style] ? curtainGeom(f, C[style]) : null;
  }, [style, f, bx]);
  if (a.headwear) return <Headwear kind={a.headwear} f={f} bx={bx} />;
  if (!shell) return null;
  const back = onHead(f, 0, 0.12, -1, 0);
  return (
    <group>
      <mesh geometry={shell} position={[0, HEAD_Y, 0]}>
        <meshStandardMaterial vertexColors roughness={style === 'rase' ? 1 : 0.82} />
      </mesh>
      {curtain && (
        <mesh geometry={curtain}>
          <Mat color={shade(color, 0.96)} rough={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
      {style === 'chignon' && (
        <group position={onHead(f, 0, 0.42, -0.9, 0.07)}>
          <mesh>
            <sphereGeometry args={[0.105, 20, 16]} />
            <Mat color={color} rough={0.85} />
          </mesh>
          <mesh rotation={[0.9, 0, 0]}>
            <torusGeometry args={[0.085, 0.022, 8, 24]} />
            <Mat color={shade(color, 0.9)} rough={0.85} />
          </mesh>
        </group>
      )}
      {style === 'queue' && (
        <group>
          <mesh position={back.clone().add(V(0, 0, -0.02))} rotation={[Math.PI / 2 - 0.3, 0, 0]}>
            <torusGeometry args={[0.045, 0.014, 8, 16]} />
            <Mat color="#1a1a1a" rough={0.5} />
          </mesh>
          <mesh>
            <tubeGeometry args={[new THREE.CatmullRomCurve3([back.clone().add(V(0, 0, -0.03)), back.clone().add(V(0, -0.12, -0.12)), back.clone().add(V(0, -0.34, -0.14)), back.clone().add(V(0, -0.55, -0.08))]), 24, 0.05, 12, false]} />
            <Mat color={color} rough={0.85} />
          </mesh>
          <mesh position={back.clone().add(V(0, -0.55, -0.08))}>
            <sphereGeometry args={[0.05, 12, 10]} />
            <Mat color={color} rough={0.85} />
          </mesh>
        </group>
      )}
      {style === 'tresses' &&
        [-1, 1].map((s) =>
          Array.from({ length: 9 }, (_, i) => {
            const p = onHead(f, s * 0.75, -0.25, -0.65, 0.02).add(V(s * 0.03, -i * 0.075, -0.05 - i * 0.012));
            return (
              <mesh key={s + ':' + i} position={p} scale={[1, 1.25, 1]}>
                <sphereGeometry args={[0.045 - i * 0.0025, 12, 10]} />
                <Mat color={i % 2 ? shade(color, 0.9) : color} rough={0.85} />
              </mesh>
            );
          }),
        )}
    </group>
  );
}

// ---------------------------------------------------------------- la barbe
function beardThickness(d: THREE.Vector3, style: string): number {
  if (d.z < -0.15) return 0;
  const az = Math.atan2(d.x, d.z);
  const a = Math.abs(az) / Math.PI;
  if (a > 0.56) return 0;
  const mouthHole = Math.abs(d.x) < 0.16 && d.y < -0.31 && d.y > -0.45 && d.z > 0.7;
  const stache = Math.abs(d.x) < 0.21 && d.y <= -0.2 && d.y >= -0.31 && d.z > 0.75;
  const chin = Math.abs(d.x) < 0.24 && d.y < -0.48 && d.z > 0.25;
  if (style === 'moustache') return stache ? 0.018 * smooth(0.21, 0.15, Math.abs(d.x)) : 0;
  if (style === 'bouc') return mouthHole ? 0 : chin || stache ? 0.016 : 0;
  if (mouthHole) return 0;
  // limite haute : des joues (près de la bouche) jusqu'aux pattes (devant les oreilles)
  const top = lineAt([[0, -0.27], [0.12, -0.24], [0.28, -0.16], [0.4, -0.02], [0.47, 0.1], [0.56, 0.1]], a);
  if (d.y > top && !stache) return 0;
  if (style === 'collier') {
    const jaw = d.y < -0.52 || (a > 0.36 && d.y < 0.08);
    return jaw && !stache ? 0.013 : 0;
  }
  const edge = stache ? 1 : smooth(top, top - 0.07, d.y);
  if (style === 'trois_jours') return 0.0065 * (stache ? 1 : smooth(top, top - 0.04, d.y));
  if (style === 'longue') return 0.026 * edge;
  return 0.016 * edge;
}
function Beard({ a, f, color, skin }: { a: Avatar; f: FaceP; color: string; skin: string }) {
  const style = a.beardStyle ?? 'aucune';
  const geo = useMemo(() => {
    if (style === 'aucune') return null;
    return shellGeom((d) => {
      const t = beardThickness(d, style);
      const base = headPt(d, f);
      const p = base.add(base.clone().normalize().multiplyScalar(t - 0.004));
      if (style === 'longue' && d.y < -0.55 && d.z > 0.15) {
        const k = smooth(-0.55, -0.95, d.y) * smooth(0.15, 0.6, d.z);
        p.y -= 0.13 * k;
        p.z += 0.03 * k;
      }
      return p;
    }, 112, 84);
  }, [style, f]);
  if (!geo) return null;
  return (
    <mesh geometry={geo} position={[0, HEAD_Y, 0]}>
      <Mat color={style === 'trois_jours' ? mix(color, skin, 0.5) : style === 'longue' || style === 'moustache' ? color : mix(color, skin, 0.22)} rough={0.95} />
    </mesh>
  );
}

// ---------------------------------------------------------------- les lunettes
function between(p1: THREE.Vector3, p2: THREE.Vector3, r: number, color: string, metal: number) {
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const dir = p2.clone().sub(p1);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
  return (
    <mesh position={mid} quaternion={q}>
      <cylinderGeometry args={[r, r, dir.length(), 8]} />
      <Mat color={color} metal={metal} rough={0.35} />
    </mesh>
  );
}
function frameGeom(w: number, h: number, rad: number, border: number) {
  const shape = (W: number, H: number, R: number) => {
    const s = new THREE.Shape();
    const x = -W / 2;
    const y = -H / 2;
    s.moveTo(x + R, y);
    s.lineTo(x + W - R, y);
    s.quadraticCurveTo(x + W, y, x + W, y + R);
    s.lineTo(x + W, y + H - R);
    s.quadraticCurveTo(x + W, y + H, x + W - R, y + H);
    s.lineTo(x + R, y + H);
    s.quadraticCurveTo(x, y + H, x, y + H - R);
    s.lineTo(x, y + R);
    s.quadraticCurveTo(x, y, x + R, y);
    return s;
  };
  const outer = shape(w + border * 2, h + border * 2, rad + border);
  const inner = shape(w, h, rad);
  outer.holes.push(new THREE.Path(inner.getPoints(16)));
  return new THREE.ExtrudeGeometry(outer, { depth: 0.008, bevelEnabled: false, curveSegments: 12 });
}
function Glasses({ a, f }: { a: Avatar; f: FaceP }) {
  const style = a.glassesStyle ?? 'aucune';
  const geo = useMemo(() => {
    if (style === 'aucune') return null;
    if (style === 'rondes') return frameGeom(0.15, 0.15, 0.075, 0.007);
    if (style === 'rondes_epaisses') return frameGeom(0.145, 0.135, 0.065, 0.016);
    if (style === 'epaisses') return frameGeom(0.16, 0.11, 0.025, 0.017);
    if (style === 'solaires') return frameGeom(0.165, 0.12, 0.04, 0.012);
    return frameGeom(0.155, 0.105, 0.035, 0.006);
  }, [style]);
  if (!geo) return null;
  const color = style === 'fines' || style === 'rondes' ? '#b9bcc4' : '#141414';
  const metal = style === 'fines' || style === 'rondes' ? 0.8 : 0.1;
  const lens = style === 'solaires' ? '#0e1216' : '#dbe9ff';
  return (
    <group>
      {[-1, 1].map((s) => {
        const eye = onHead(f, s * 0.36, 0.1, 0.93, 0.045);
        const ear = onHead(f, s, 0.06, -0.12, 0.01);
        const hinge = eye.clone().add(V(s * 0.085, 0.02, -0.01));
        return (
          <group key={s}>
            <mesh geometry={geo} position={[eye.x, eye.y, eye.z - 0.004]} rotation={[0, s * 0.12, 0]}>
              <Mat color={color} metal={metal} rough={0.35} />
            </mesh>
            <mesh position={[eye.x, eye.y, eye.z]} rotation={[0, s * 0.12, 0]}>
              <planeGeometry args={[0.155, style.startsWith('rondes') ? 0.14 : 0.11]} />
              <Mat color={lens} rough={0.05} opacity={style === 'solaires' ? 0.9 : 0.16} side={THREE.DoubleSide} />
            </mesh>
            {between(hinge, ear, style === 'epaisses' ? 0.008 : 0.005, color, metal)}
          </group>
        );
      })}
      {between(onHead(f, -0.17, 0.12, 0.98, 0.05), onHead(f, 0.17, 0.12, 0.98, 0.05), 0.005, color, metal)}
    </group>
  );
}

// ---------------------------------------------------------------- le buste et les vêtements
// Le costume est DESSINÉ sur le buste (une texture peinte par le code) : chemise, cravate, revers, boutons
// et poches font partie du tissu, rien ne dépasse.
const NP = PROFILE.length;
/** Hauteur du buste → coordonnée verticale de la texture (0 en haut). */
function vOfY(y: number) {
  if (y >= PROFILE[0][1]) return 0;
  for (let j = 0; j < NP - 1; j++) {
    const y1 = PROFILE[j][1];
    const y2 = PROFILE[j + 1][1];
    if (y <= y1 && y >= y2) return (j + (y1 - y) / (y1 - y2)) / (NP - 1);
  }
  return 1;
}
const TW = 1536;
const TH = 768;
/** Point du devant du buste (x, y) → pixel de la texture. */
function px(x: number, y: number, bx: number): [number, number] {
  const r = bodyR(y) * bx;
  const s = Math.max(-0.999, Math.min(0.999, x / r));
  return [(0.5 + Math.asin(s) / (Math.PI * 2)) * TW, vOfY(y) * TH];
}
interface Extras { tiePattern: string; pocket: boolean; bijou: string }
function paintOutfit(o: { id: string }, cloth: string, shirt: string, tie: string | null, skin: string, pin: string, partyColor: string, bx: number, ex: Extras) {
  const cv = document.createElement('canvas');
  cv.width = TW;
  cv.height = TH;
  const g = cv.getContext('2d')!;
  g.fillStyle = cloth;
  g.fillRect(0, 0, TW, TH);
  // un polygone défini sur le buste, dont les côtés suivent la courbure
  const path = (pts: [number, number][]) => {
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % pts.length];
      for (let k = 0; k < 10; k++) {
        const t = k / 10;
        const [cx, cy] = px(lerp(x, nx, t), lerp(y, ny, t), bx);
        if (i === 0 && k === 0) g.moveTo(cx, cy);
        else g.lineTo(cx, cy);
      }
    });
    g.closePath();
  };
  const fill = (pts: [number, number][], c: string, line?: string, lw = 3) => {
    path(pts);
    g.fillStyle = c;
    g.fill();
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = lw;
      g.stroke();
    }
  };
  const lineP = (pts: [number, number][], c: string, lw = 3, dash?: number[]) => {
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const [cx, cy] = px(x, y, bx);
      if (i === 0) g.moveTo(cx, cy);
      else g.lineTo(cx, cy);
    });
    g.setLineDash(dash ?? []);
    g.strokeStyle = c;
    g.lineWidth = lw;
    g.stroke();
    g.setLineDash([]);
  };
  const dot = (x: number, y: number, r: number, c: string) => {
    const [cx, cy] = px(x, y, bx);
    g.beginPath();
    g.ellipse(cx, cy, r, r * 1.6, 0, 0, Math.PI * 2);
    g.fillStyle = c;
    g.fill();
  };
  const dark = shade(cloth, 0.72);
  const light = shade(cloth, 1.25);
  /** Une cravate (nœud + pan) avec son motif, entre la hauteur top et bottom. */
  const drawTie = (tc: string, top: number, bottom: number) => {
    fill([[-0.03, top], [0.03, top], [0.022, top - 0.048], [-0.022, top - 0.048]], shade(tc, 0.88));
    const blade: [number, number][] = [[-0.022, top - 0.048], [0.022, top - 0.048], [0.046, bottom + 0.06], [0, bottom], [-0.046, bottom + 0.06]];
    fill(blade, tc);
    g.save();
    path(blade);
    g.clip();
    if (ex.tiePattern === 'rayures') for (let y = top; y > bottom; y -= 0.035) lineP([[-0.06, y], [0.06, y - 0.05]], shade(tc, 1.45), 4);
    if (ex.tiePattern === 'pois') for (let y = top - 0.06; y > bottom; y -= 0.028) for (let x = -0.03; x <= 0.03; x += 0.02) dot(x + ((Math.round(y * 100) % 2) ? 0.01 : 0), y, 2.2, shade(tc, 1.6));
    g.restore();
    lineP([[0.01, top - 0.05], [0.026, bottom + 0.05]], shade(tc, 0.8), 2);
  };
  /** Un collier sur la peau, en haut du décolleté. */
  const drawBijou = () => {
    if (ex.bijou === 'chaine') lineP([[-0.08, 0.36], [-0.04, 0.27], [0, 0.25], [0.04, 0.27], [0.08, 0.36]], '#d9b45a', 3);
    if (ex.bijou === 'perles') for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      dot(lerp(-0.08, 0.08, u), 0.25 + 0.1 * (2 * u - 1) ** 2, 4, '#f4f1ea');
    }
  };
  const jacket = ['costume', 'costume_ouvert', 'tailleur', 'veste_jean'].includes(o.id);
  if (o.id === 'doudoune') {
    // gilet matelassé : les coutures horizontales, la fermeture éclair
    for (let y = 0.2; y > -1.1; y -= 0.09) lineP([[-0.62, y], [0.62, y]], shade(cloth, 0.7), 5);
    lineP([[0, 0.3], [0, -1.1]], '#9aa0aa', 6);
  }
  if (jacket || o.id === 'doudoune') {
    const vDepth = o.id === 'costume' ? -0.02 : o.id === 'tailleur' ? 0.06 : 0.04;
    // chemise (ou tee-shirt) dans l'ouverture de la veste
    if (o.id === 'veste_jean') fill([[-0.16, 0.37], [0.16, 0.37], [0.1, -0.2], [-0.1, -0.2]], '#e6e6e8');
    else if (o.id === 'doudoune') fill([[-0.17, 0.37], [0.17, 0.37], [0.05, 0.2], [0, 0.18], [-0.05, 0.2]], shirt);
    else fill([[-0.16, 0.37], [0.16, 0.37], [0, vDepth]], shirt);
    if (o.id === 'costume_ouvert' || o.id === 'doudoune') fill([[-0.055, 0.36], [0.055, 0.36], [0, 0.25]], skin); // col ouvert
    if (o.id === 'tailleur') fill([[-0.09, 0.37], [0.09, 0.37], [0, 0.22]], skin);
    if (o.id === 'tailleur' || o.id === 'costume_ouvert') drawBijou();
    // le col de la chemise
    if (o.id !== 'veste_jean' && o.id !== 'tailleur')
      for (const s of [-1, 1]) fill([[s * 0.16, 0.37], [s * 0.035, 0.33], [s * 0.055, 0.26], [s * 0.15, 0.31]], shirt, shade(shirt, 0.82), 3);
    // la cravate : elle ne dépasse jamais de l'ouverture de la veste (elle passe dessous)
    if (tie) {
      g.save();
      path([[-0.16, 0.37], [0.16, 0.37], [0, vDepth]]);
      g.clip();
      drawTie(tie, 0.335, -0.2);
      g.restore();
    }
    if (jacket) {
      // les revers
      const notch = o.id === 'tailleur' ? 0.24 : 0.22;
      for (const s of [-1, 1]) {
        fill([[s * 0.16, 0.37], [s * 0.012, vDepth], [s * 0.07, vDepth + 0.05], [s * 0.22, notch - 0.08], [s * 0.25, notch], [s * 0.2, notch + 0.02], [s * 0.23, 0.32]], dark, light, 2);
      }
      // boutons
      const btn = o.id === 'veste_jean' ? [0.1, -0.05, -0.2] : o.id === 'tailleur' ? [vDepth - 0.06] : [vDepth - 0.1, vDepth - 0.26];
      for (const y of btn) {
        if (o.id === 'veste_jean') for (const s of [-1, 1]) dot(s * 0.1, y, 5, '#c9a227');
        else dot(0.012, y, 6, '#141414');
      }
      // poche de poitrine et poches basses
      if (o.id === 'veste_jean') {
        for (const s of [-1, 1]) {
          fill([[s * 0.18, 0.08], [s * 0.36, 0.08], [s * 0.35, 0.02], [s * 0.19, 0.02]], dark, light, 2);
          lineP([[s * 0.13, 0.36], [s * 0.13, -0.6]], light, 2, [8, 6]);
        }
      } else {
        fill([[0.24, 0.09], [0.37, 0.09], [0.37, 0.075], [0.24, 0.075]], dark);
        if (ex.pocket) fill([[0.255, 0.09], [0.29, 0.125], [0.325, 0.1], [0.355, 0.12], [0.36, 0.09]], '#f4f4f4');
        for (const s of [-1, 1]) lineP([[s * 0.2, -0.42], [s * 0.4, -0.42]], dark, 4);
      }
      // pin's sur le revers
      if (pin && pin !== 'aucun') {
        if (pin === 'drapeau' || pin === 'cocarde') ['#1f3a9f', '#f4f4f4', '#d23b3b'].forEach((c, i) => fill([[0.155 + i * 0.012, 0.19], [0.167 + i * 0.012, 0.19], [0.167 + i * 0.012, 0.16], [0.155 + i * 0.012, 0.16]], c));
        else dot(0.17, 0.175, 7, pin === 'europe' ? '#1f3a9f' : partyColor);
      }
    }
  }
  // chemise sans veste : col, patte de boutonnage
  if (o.id === 'chemise') {
    fill([[-0.08, 0.37], [0.08, 0.37], [0, 0.18]], skin);
    for (const s of [-1, 1]) fill([[s * 0.17, 0.37], [s * 0.07, 0.36], [s * 0.012, 0.18], [s * 0.16, 0.26]], shade(cloth, 0.95), shade(cloth, 0.78), 3);
    lineP([[0, 0.18], [0, -1.1]], shade(cloth, 0.82), 3);
    for (const y of [0.2, 0.06, -0.08, -0.22, -0.36]) dot(0.012, y, 4, shade(cloth, 0.7));
    fill([[0.2, 0.1], [0.33, 0.1], [0.33, -0.02], [0.2, -0.02]], shade(cloth, 0.97), shade(cloth, 0.8), 2);
  }
  // pull sur chemise : col rond côtelé, le col de chemise et la cravate qui dépassent
  if (o.id === 'pull_chemise') {
    const neck: [number, number][] = [[-0.17, 0.37], [0.17, 0.37], [0.11, 0.2], [0, 0.13], [-0.11, 0.2]];
    fill(neck, shirt);
    for (const s of [-1, 1]) fill([[s * 0.16, 0.37], [s * 0.035, 0.335], [s * 0.05, 0.27], [s * 0.15, 0.3]], shirt, shade(shirt, 0.8), 3);
    if (tie) {
      g.save();
      path(neck);
      g.clip();
      drawTie(tie, 0.335, 0.0);
      g.restore();
    }
    lineP([[-0.17, 0.37], [-0.11, 0.2], [0, 0.13], [0.11, 0.2], [0.17, 0.37]], shade(cloth, 0.7), 10);
    lineP([[-0.6, -1.02], [0.6, -1.02]], shade(cloth, 0.78), 12);
  }
  // robe : encolure ronde
  if (o.id === 'robe') {
    fill([[-0.15, 0.37], [0.15, 0.37], [0.1, 0.24], [0, 0.2], [-0.1, 0.24]], skin);
    lineP([[-0.15, 0.37], [-0.1, 0.24], [0, 0.2], [0.1, 0.24], [0.15, 0.37]], shade(cloth, 0.75), 4);
    lineP([[-0.55, -0.45], [0.55, -0.45]], shade(cloth, 0.82), 4);
    drawBijou();
  }
  // chemisier : décolleté en V, petits boutons
  if (o.id === 'blouse') {
    fill([[-0.11, 0.37], [0.11, 0.37], [0, 0.16]], skin);
    for (const s of [-1, 1]) fill([[s * 0.16, 0.37], [s * 0.09, 0.36], [s * 0.005, 0.16], [s * 0.12, 0.23]], shade(cloth, 0.94), shade(cloth, 0.8), 2);
    for (const y of [0.15, 0.02, -0.11, -0.24]) dot(0.006, y, 3.5, shade(cloth, 0.72));
    drawBijou();
  }
  if (o.id === 'col_mao') {
    fill([[-0.014, 0.37], [0.014, 0.37], [0.014, -1.1], [-0.014, -1.1]], dark);
    for (const y of [0.25, 0.1, -0.05, -0.2, -0.35]) dot(0.0, y, 6, '#121212');
    fill([[0.24, 0.09], [0.37, 0.09], [0.37, 0.075], [0.24, 0.075]], dark);
  }
  if (o.id === 'col_roule') for (let x = -0.6; x <= 0.6; x += 0.035) lineP([[x, 0.3], [x * 0.95, -1.1]], shade(cloth, 0.9), 2);
  if (o.id === 'streetwear') {
    fill([[-0.2, -0.3], [0.2, -0.3], [0.25, -0.52], [-0.25, -0.52]], shade(cloth, 0.88), dark, 3);
    for (const s of [-1, 1]) {
      lineP([[s * 0.05, 0.34], [s * 0.055, 0.12]], '#f1f1f1', 5);
      dot(s * 0.055, 0.115, 6, '#d0d0d0');
    }
  }
  if (['terrain', 'bleu_travail', 'martial'].includes(o.id)) {
    if (o.id === 'martial') {
      lineP([[0, 0.36], [0, -1.1]], dark, 3);
      for (const x of [-0.08, 0.08]) for (const y of [0.15, 0, -0.15, -0.3]) dot(x, y, 6, '#c9a227');
    } else {
      lineP([[0, 0.36], [0, -1.1]], '#b8b8b8', 6);
      for (const y of [0.33, 0.2, 0.0, -0.3]) dot(0, y, 4, '#d8d8d8');
    }
    for (const s of [-1, 1]) {
      fill([[s * 0.16, 0.1], [s * 0.34, 0.1], [s * 0.34, -0.06], [s * 0.16, -0.06]], shade(cloth, 0.92), dark, 3);
      fill([[s * 0.16, 0.1], [s * 0.34, 0.1], [s * 0.34, 0.05], [s * 0.16, 0.05]], dark);
    }
  }
  // coutures sur les côtés
  for (const s of [-1, 1]) lineP([[s * 0.5, 0.15], [s * 0.47, -1.1]], shade(cloth, 0.8), 3);
  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = true; // la ligne du haut de l'image = le haut du buste
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function Torso({ a, color, partyColor, skin }: { a: Avatar; color: string; partyColor: string; skin: string }) {
  const o = OUTFIT_BY_ID[a.outfit ?? 'costume'] ?? OUTFIT_BY_ID.costume;
  const bx = 1 + ((a.build ?? 1) - 1) * 0.06;
  // phiStart = −π : le milieu de la texture tombe pile au milieu du devant du buste
  // le profil est donné de bas en haut pour que les faces regardent vers l'extérieur
  const lathe = useMemo(() => new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 72, -Math.PI, Math.PI * 2), []);
  const shirt = a.shirt ? SHIRT_COLORS[a.shirt % SHIRT_COLORS.length] : o.id === 'tailleur' ? '#f3eee6' : o.id === 'doudoune' ? '#a9c4e0' : '#f2f4f7';
  const tie = (a.tie ?? -1) >= 0 && o.tie ? TIE_COLORS[(a.tie ?? 0) % TIE_COLORS.length] : null;
  const base = color;
  const tp = a.tiePattern ?? 'uni';
  const tex = useMemo(() => paintOutfit(o, base, shirt, tie, skin, a.pin ?? 'aucun', partyColor, bx, { tiePattern: tp, pocket: !!a.pocket, bijou: a.bijou ?? 'aucun' }), [o, base, shirt, tie, skin, a.pin, partyColor, bx, tp, a.pocket, a.bijou]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group>
      <mesh geometry={lathe} scale={[bx, 1, DEPTH]}>
        <meshStandardMaterial map={tex} roughness={o.id === 'doudoune' ? 0.45 : 0.82} />
      </mesh>
      {/* les bras, le long du corps */}
      {[-1, 1].map((s) => (
        <mesh key={'arm' + s} position={[s * 0.5 * bx, -0.4, -0.01]} rotation={[0, 0, s * 0.06]}>
          <capsuleGeometry args={[0.11, 0.9, 8, 16]} />
          <Mat color={o.id === 'doudoune' ? shade(shirt, 0.94) : shade(color, 0.94)} rough={0.82} />
        </mesh>
      ))}
      {/* les cols qui entourent le cou (col Mao, col roulé, tenues de terrain) */}
      {(o.id === 'col_mao' || o.id === 'col_roule' || ['terrain', 'bleu_travail', 'martial'].includes(o.id)) && (
        <mesh position={[0, o.id === 'col_roule' ? 0.37 : 0.355, -0.005]}>
          <cylinderGeometry args={[0.145, 0.155, o.id === 'col_roule' ? 0.11 : 0.06, 32, 1, true]} />
          <Mat color={o.id === 'col_mao' || o.id === 'col_roule' ? color : shade(color, 0.85)} rough={o.id === 'col_roule' ? 0.95 : 0.8} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* la capuche du sweat, dans le dos */}
      {o.id === 'streetwear' && (
        <mesh position={[0, 0.33, -0.16]} rotation={[0.35, Math.PI, 0]} scale={[1.1, 0.75, 0.6]}>
          <sphereGeometry args={[0.22, 20, 12, 0, Math.PI, 0, Math.PI / 2]} />
          <Mat color={color} rough={0.92} side={THREE.DoubleSide} />
        </mesh>
      )}
      {o.id === 'martial' &&
        [-1, 1].map((s) => (
          <mesh key={'ep' + s} position={[s * 0.4, 0.235, 0]} rotation={[0, 0, s * -0.45]}>
            <boxGeometry args={[0.2, 0.02, 0.13]} />
            <Mat color="#c9a227" metal={0.6} rough={0.3} />
          </mesh>
        ))}
    </group>
  );
}

// ---------------------------------------------------------------- le buste complet
export function Bust({ a, color, yaw = 0, sway = 0.4, x = 0, talking = false }: { a: Avatar; color: string; yaw?: number; sway?: number; x?: number; talking?: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (g.current) {
      g.current.rotation.y = yaw + Math.sin(t * 0.5 + x) * sway + (talking ? Math.sin(t * 6) * 0.04 : 0);
      g.current.position.y = -0.25 + (talking ? Math.abs(Math.sin(t * 5)) * 0.015 : 0) + Math.sin(t * 1.4 + x) * 0.004;
    }
  });
  const n = normAvatar(a);
  const f = useMemo(() => faceParams(n.face ?? 0, n.build ?? 1, n.cheeks ?? 1, n.chin ?? 1), [n.face, n.build, n.cheeks, n.chin]);
  const o = OUTFIT_BY_ID[n.outfit!] ?? OUTFIT_BY_ID.costume;
  const skin = SKIN_TONES[n.skin % SKIN_TONES.length];
  const hair = HAIR_COLORS[n.hairColor % HAIR_COLORS.length];
  const cloth = o.colors[n.suit % o.colors.length];
  return (
    <group ref={g} position={[x, -0.25, 0]}>
      <Torso a={n} color={cloth} partyColor={color} skin={skin} />
      <Head a={n} f={f} skin={skin} />
      <Hair a={n} f={f} color={hair} skin={skin} />
      <Beard a={n} f={f} color={hair} skin={skin} />
      <Glasses a={n} f={f} />
    </group>
  );
}

export default function Avatar3D({ a, color = '#d4af37', height = 260, close = false }: { a: Avatar; color?: string; height?: number; close?: boolean }) {
  return (
    <div style={{ height, borderRadius: 12, overflow: 'hidden', background: `radial-gradient(circle at 50% 35%, ${color}55, #070b14 72%)` }}>
      {/* close : cadrage serré sur le visage, pour les petits formats (l'accueil) */}
      <Canvas camera={{ position: close ? [0, 0.56, 2.0] : [0, 0.2, 2.65], fov: 36 }} dpr={[1, 2]}>
        <hemisphereLight args={['#f4f1ea', '#20283a', 0.55]} />
        <directionalLight position={[1.6, 2.6, 3]} intensity={1.6} />
        <directionalLight position={[-2.6, 1.2, 1.5]} intensity={0.45} color="#dfe8ff" />
        <directionalLight position={[-3, 1, -2]} intensity={0.7} color={color} />
        <Bust a={a} color={color} />
      </Canvas>
    </div>
  );
}

/** I-18 · Le plateau du grand duel d'entre-deux-tours : deux pupitres face à face. */
export function DuelStudio({ a, b, colorA, colorB, speaking, height = 300 }: { a: Avatar; b: Avatar; colorA: string; colorB: string; speaking?: 'a' | 'b' | null; height?: number }) {
  return (
    <div style={{ height, borderRadius: 14, overflow: 'hidden', background: 'radial-gradient(ellipse at 50% 20%, #1e3a8a 0%, #0b1220 55%, #04070e 100%)' }}>
      <Canvas camera={{ position: [0, 0.55, 4.1], fov: 38 }} dpr={[1, 2]}>
        <hemisphereLight args={['#f4f1ea', '#1a2238', 0.4]} />
        <spotLight position={[-2.2, 3.5, 2.5]} angle={0.5} penumbra={0.6} intensity={speaking === 'a' ? 60 : 25} color="#ffffff" />
        <spotLight position={[2.2, 3.5, 2.5]} angle={0.5} penumbra={0.6} intensity={speaking === 'b' ? 60 : 25} color="#ffffff" />
        <directionalLight position={[0, 2, -3]} intensity={0.8} color="#60a5fa" />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.05, 0]}>
          <circleGeometry args={[4, 48]} />
          <meshStandardMaterial color="#0f172a" roughness={0.25} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0.6, -2.2]}>
          <planeGeometry args={[6.5, 2.6]} />
          <meshStandardMaterial color="#1d4ed8" emissive="#1e40af" emissiveIntensity={0.55} />
        </mesh>
        <mesh position={[0, 0.6, -2.18]}>
          <ringGeometry args={[0.55, 0.62, 48]} />
          <meshStandardMaterial color="#f8fafc" emissive="#f8fafc" emissiveIntensity={0.6} />
        </mesh>
        {[[-1.15, colorA], [1.15, colorB]].map(([px, col]) => (
          <group key={String(px)} position={[px as number, -0.75, 0.45]}>
            <mesh>
              <boxGeometry args={[0.95, 0.6, 0.35]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.12, 0.18]}>
              <boxGeometry args={[0.96, 0.08, 0.01]} />
              <meshStandardMaterial color={col as string} emissive={col as string} emissiveIntensity={0.5} />
            </mesh>
          </group>
        ))}
        <group scale={0.82}>
          <Bust a={a} color={colorA} x={-1.4} yaw={0.55} sway={0.12} talking={speaking === 'a'} />
          <Bust a={b} color={colorB} x={1.4} yaw={-0.55} sway={0.12} talking={speaking === 'b'} />
        </group>
      </Canvas>
    </div>
  );
}
