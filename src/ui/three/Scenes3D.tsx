// Les scènes 3D animées (retour de jeu) :
// - le meeting : ton personnage sur une estrade, sur la place d'une petite ville ; la foule grossit quand tes
//   phrases plaisent (les gens arrivent des rues voisines) et fond quand ça déplaît (ils s'en vont) ;
// - l'interview : toi face au ou à la journaliste, dans un studio de télé, de radio, de web ou dans une rédaction.
// Tout est construit par le code (aucun fichier 3D), donc ça marche hors ligne.
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Avatar } from '../../engine/types';
import { Bust } from './Avatar3D';

const rnd = (seed: number) => {
  let x = seed % 2147483647 || 1;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
};
/** Une texture de texte (bannières, enseignes, écrans). */
function textTexture(lines: string[], bg: string, fg = '#ffffff', w = 1024, h = 256, font = 'bold 96px -apple-system, Helvetica, Arial') {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, new THREE.Color(bg).multiplyScalar(0.55).getStyle());
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => {
    g.font = i === 0 ? font : font.replace(/\d+px/, `${Math.round(parseInt(font.match(/(\d+)px/)?.[1] ?? '96') * 0.42)}px`);
    g.fillText(l, w / 2, h * (lines.length === 1 ? 0.5 : i === 0 ? 0.42 : 0.78));
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  // pas de mipmaps : les textures de texte s'affichent partout (iPad, vieux Mac, rendu logiciel)
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}
function windowsTexture(seed: number) {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 256;
  const g = cv.getContext('2d')!;
  const r = rnd(seed);
  g.fillStyle = '#1a1f2c';
  g.fillRect(0, 0, 128, 256);
  for (let y = 12; y < 250; y += 28) for (let x = 10; x < 120; x += 26) {
    g.fillStyle = r() < 0.55 ? `rgba(255, ${200 + Math.floor(r() * 40)}, ${120 + Math.floor(r() * 60)}, ${0.6 + r() * 0.4})` : '#0c1018';
    g.fillRect(x, y, 14, 18);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- le meeting
const MAX = 240;
const CLOTHES = ['#22324f', '#7a2430', '#2e5a3e', '#4a4f5c', '#b7a37a', '#1c1c22', '#355d8f', '#8a5a2b', '#e6e1d6', '#5b2a6e', '#2f6f73', '#a33b3b'];
const SKINS = ['#f6d7c3', '#eec1a0', '#d9a27c', '#b97c56', '#8d5a3b', '#5e3b26'];

function Crowd({ amb, mood, color }: { amb: number; mood: 'cheer' | 'boo' | null; color: string }) {
  const bodies = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const arms = useRef<THREE.InstancedMesh>(null);
  const flags = useRef<THREE.InstancedMesh>(null);
  // des places sur la place, des plus proches de l'estrade aux plus loin
  const slots = useMemo(() => {
    const r = rnd(42);
    const out: { x: number; z: number; side: number; phase: number; h: number; flag: boolean }[] = [];
    for (let i = 0; i < MAX; i++) {
      const row = Math.floor(i / 16);
      const col = i % 16;
      out.push({ x: (col - 7.5) * 0.48 + (r() - 0.5) * 0.25 + (row % 2 ? 0.2 : 0), z: -1.6 + row * 0.5 + (r() - 0.5) * 0.2, side: r() < 0.5 ? -1 : 1, phase: r() * Math.PI * 2, h: 0.9 + r() * 0.2, flag: r() < 0.12 });
    }
    return out;
  }, []);
  const presence = useRef(new Float32Array(MAX));
  const cheer = useRef(0);
  useEffect(() => {
    if (mood === 'cheer') cheer.current = 1;
    if (mood === 'boo') cheer.current = -1;
  }, [mood]);
  useEffect(() => {
    const r = rnd(7);
    const c = new THREE.Color();
    for (let i = 0; i < MAX; i++) {
      bodies.current?.setColorAt(i, c.set(CLOTHES[Math.floor(r() * CLOTHES.length)]));
      heads.current?.setColorAt(i, c.set(SKINS[Math.floor(r() * SKINS.length)]));
      arms.current?.setColorAt(i * 2, c.set(CLOTHES[i % CLOTHES.length]));
      arms.current?.setColorAt(i * 2 + 1, c.set(CLOTHES[i % CLOTHES.length]));
    }
    for (const m of [bodies.current, heads.current, arms.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }, dt) => {
    const t = clock.getElapsedTime();
    const target = Math.round(14 + (amb / 100) * (MAX - 14));
    cheer.current *= Math.pow(0.4, dt);
    const energy = amb / 100;
    let fi = 0;
    for (let i = 0; i < MAX; i++) {
      const s = slots[i];
      const p = presence.current;
      // les gens arrivent (ou repartent) un par un
      const want = i < target ? 1 : 0;
      p[i] += (want - p[i]) * Math.min(1, dt * (0.8 + ((i * 37) % 10) / 10));
      const k = p[i];
      const walk = 1 - k;
      const x = s.x + s.side * walk * 7;
      const z = s.z + walk * 1.5;
      const cheerAmt = Math.max(0, cheer.current) * (0.6 + 0.4 * Math.sin(s.phase));
      const jump = Math.max(0, Math.sin(t * (6 + (i % 5)) + s.phase)) * (0.05 * energy + 0.22 * cheerAmt);
      const sway = Math.sin(t * 1.5 + s.phase) * 0.04 * energy;
      const vis = k > 0.03 ? 1 : 0.0001;
      // le corps
      e.set(0, s.side * walk * 1.2, sway);
      q.setFromEuler(e);
      m4.compose(v.set(x, 0.45 * s.h + jump, z), q, sc.set(vis, vis * s.h, vis));
      bodies.current?.setMatrixAt(i, m4);
      // la tête
      m4.compose(v.set(x + sway * 0.6, 0.98 * s.h + jump, z), q, sc.set(vis, vis, vis));
      heads.current?.setMatrixAt(i, m4);
      // les bras : levés quand la foule exulte
      const raise = Math.min(1, cheerAmt * 1.4 + (energy > 0.75 ? 0.35 * (Math.sin(t * 3 + s.phase) + 1) : 0));
      for (const side of [-1, 1]) {
        e.set(0, 0, side * (0.25 + raise * 2.4));
        q.setFromEuler(e);
        const ax = x + side * 0.17;
        const ay = (0.72 + raise * 0.22) * s.h + jump;
        m4.compose(v.set(ax + side * raise * 0.12, ay, z), q, sc.set(vis, vis, vis));
        arms.current?.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m4);
      }
      // quelques drapeaux aux couleurs du parti
      if (s.flag && fi < 30) {
        const wave = Math.sin(t * 4 + s.phase) * 0.35 * (0.3 + energy);
        e.set(0, wave, 0);
        q.setFromEuler(e);
        m4.compose(v.set(x + 0.18, 1.55 * s.h + jump, z), q, sc.set(vis, vis, vis));
        flags.current?.setMatrixAt(fi++, m4);
      }
    }
    for (; fi < 30; fi++) {
      m4.compose(v.set(0, -10, 0), q.identity(), sc.set(0.0001, 0.0001, 0.0001));
      flags.current?.setMatrixAt(fi, m4);
    }
    for (const m of [bodies.current, heads.current, arms.current, flags.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={bodies} args={[undefined, undefined, MAX]} frustumCulled={false}>
        <capsuleGeometry args={[0.15, 0.48, 4, 10]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, MAX]} frustumCulled={false}>
        <sphereGeometry args={[0.12, 12, 10]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[undefined, undefined, MAX * 2]} frustumCulled={false}>
        <capsuleGeometry args={[0.045, 0.34, 4, 6]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={flags} args={[undefined, undefined, 30]} frustumCulled={false}>
        <boxGeometry args={[0.42, 0.28, 0.01]} />
        <meshStandardMaterial color={color} roughness={0.6} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}

function Town({ seed }: { seed: number }) {
  const blocks = useMemo(() => {
    const r = rnd(seed);
    const out: { x: number; z: number; w: number; h: number; d: number; c: string; tex: THREE.Texture }[] = [];
    const facades = ['#c9b79c', '#b8a48a', '#d6c7ad', '#a79783', '#c2a98d', '#bfb4a2'];
    for (let i = 0; i < 9; i++) out.push({ x: -9 + i * 2.2, z: -6.2, w: 2.1, h: 2.4 + r() * 2.2, d: 1.6, c: facades[i % facades.length], tex: windowsTexture(seed + i) });
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) out.push({ x: side * 8.4, z: -4 + i * 2.6, w: 1.6, h: 2.2 + r() * 2, d: 2.4, c: facades[(i + 2) % facades.length], tex: windowsTexture(seed + 20 + i * side) });
    return out;
  }, [seed]);
  const ground = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#3d3a36';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < 256; x += 16) {
      g.fillStyle = `rgb(${70 + ((x * y) % 25)}, ${66 + ((x + y) % 20)}, ${60 + (x % 18)})`;
      g.fillRect(x + 1, y + 1, 14, 14);
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 8);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial map={ground} roughness={0.95} />
      </mesh>
      {blocks.map((b, i) => (
        <group key={i} position={[b.x, b.h / 2, b.z]}>
          <mesh>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial color={b.c} roughness={0.9} />
          </mesh>
          <mesh position={[0, 0, b.d / 2 + 0.005]} rotation={[0, 0, 0]}>
            <planeGeometry args={[b.w * 0.86, b.h * 0.86]} />
            <meshStandardMaterial map={b.tex} emissive="#ffd9a0" emissiveMap={b.tex} emissiveIntensity={0.55} roughness={0.8} />
          </mesh>
          <mesh position={[0, b.h / 2 + 0.18, 0]}>
            <boxGeometry args={[b.w + 0.1, 0.36, b.d + 0.1]} />
            <meshStandardMaterial color="#7a4a3a" roughness={0.9} />
          </mesh>
        </group>
      ))}
      {/* réverbères */}
      {[-5.5, -2.5, 2.5, 5.5].map((x) => (
        <group key={x} position={[x, 0, 3.6]}>
          <mesh position={[0, 1.4, 0]}>
            <cylinderGeometry args={[0.04, 0.05, 2.8, 8]} />
            <meshStandardMaterial color="#1f2328" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 2.85, 0]}>
            <sphereGeometry args={[0.13, 12, 10]} />
            <meshStandardMaterial color="#ffe2a8" emissive="#ffcf7a" emissiveIntensity={2} />
          </mesh>
          <pointLight position={[0, 2.8, 0]} intensity={2.2} distance={6} color="#ffcf8a" />
        </group>
      ))}
    </group>
  );
}

function MeetingCamera({ amb, focusY = 0.5 }: { amb: number; focusY?: number }) {
  const { camera, size } = useThree();
  // en plein écran, la scène est cadrée plus haut pour rester visible au-dessus du panneau de jeu
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (focusY !== 0.5) cam.setViewOffset(size.width, size.height, 0, (0.5 - focusY) * size.height, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    return () => { cam.clearViewOffset(); cam.updateProjectionMatrix(); };
  }, [camera, size.width, size.height, focusY]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    // la caméra recule quand la foule grossit, avec un léger mouvement de grue
    const back = 6.2 + (amb / 100) * 2.4;
    camera.position.set(Math.sin(t * 0.12) * 1.4, 2.7 + (amb / 100) * 0.9, back);
    camera.lookAt(0, 1.35, -2.8);
  });
  return null;
}

export function MeetingScene({ me, color, amb, mood, city, name, height = 340, full, focusY }: { me: Avatar; color: string; amb: number; mood: 'cheer' | 'boo' | null; city: string; name: string; height?: number | string; full?: boolean; focusY?: number }) {
  const banner = useMemo(() => textTexture([name.toUpperCase(), `MEETING · ${city.toUpperCase()}`], color), [name, city, color]);
  return (
    <div style={{ height, borderRadius: full ? 0 : 14, overflow: 'hidden', background: 'linear-gradient(180deg, #1b2a4a 0%, #3a2f4a 45%, #0c111c 100%)' }}>
      <Canvas camera={{ position: [0, 3.2, 7.5], fov: full ? 46 : 42 }} dpr={[1, 1.75]}>
        <fog attach="fog" args={['#1a2236', 10, 26]} />
        <hemisphereLight args={['#9fb4ff', '#2a2018', 0.5]} />
        <directionalLight position={[-4, 6, 4]} intensity={0.6} color="#ffd9b0" />
        <spotLight position={[0, 6, 1]} angle={0.45} penumbra={0.5} intensity={60} color="#fff2d6" target-position={[0, 1, -3]} />
        <MeetingCamera amb={amb} focusY={focusY} />
        <Town seed={city.length * 97 + 13} />
        {/* l'estrade, le pupitre et la bannière */}
        <group position={[0, 0, -3.2]}>
          <mesh position={[0, 0.3, 0]}>
            <boxGeometry args={[4.4, 0.6, 1.8]} />
            <meshStandardMaterial color="#20283a" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.61, 0.9]}>
            <boxGeometry args={[4.4, 0.04, 0.04]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
          </mesh>
          <mesh position={[0, 2.25, -0.85]}>
            <planeGeometry args={[4.6, 1.15]} />
            <meshStandardMaterial map={banner} emissive="#ffffff" emissiveMap={banner} emissiveIntensity={0.35} />
          </mesh>
          {[-2.4, 2.4].map((x) => (
            <mesh key={x} position={[x, 1.5, -0.85]}>
              <cylinderGeometry args={[0.05, 0.05, 3, 8]} />
              <meshStandardMaterial color="#cfcfcf" metalness={0.7} roughness={0.3} />
            </mesh>
          ))}
          <group position={[0, 1.36, 0.1]} scale={0.7}>
            <Bust a={me} color={color} sway={0.25} talking />
          </group>
          <mesh position={[0, 0.93, 0.62]}>
            <boxGeometry args={[0.7, 0.66, 0.36]} />
            <meshStandardMaterial color="#e8e6e0" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.98, 0.81]}>
            <planeGeometry args={[0.7, 0.3]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} />
          </mesh>
        </group>
        <Crowd amb={amb} mood={mood} color={color} />
      </Canvas>
    </div>
  );
}

// ---------------------------------------------------------------- l'interview
export type StudioKind = 'tv' | 'radio' | 'presse' | 'web';

function StudioCamera({ speaking }: { speaking: 'me' | 'them' | null }) {
  const { camera } = useThree();
  const target = useMemo(() => new THREE.Vector3(), []);
  const pos = useMemo(() => new THREE.Vector3(0, 1.6, 4.6), []);
  useFrame(({ clock }, dt) => {
    const t = clock.getElapsedTime();
    // plan large par défaut, gros plan sur celui ou celle qui parle
    if (speaking === 'them') { pos.set(1.3, 1.45, 2.5); target.set(-0.85, 1.2, 0); } else if (speaking === 'me') { pos.set(-1.3, 1.45, 2.5); target.set(0.85, 1.2, 0); } else { pos.set(Math.sin(t * 0.15) * 0.6, 1.7, 4.4); target.set(0, 1.05, 0); }
    camera.position.lerp(pos, Math.min(1, dt * 1.8));
    camera.lookAt(target);
  });
  return null;
}

function TvSet({ color, name }: { color: string; name: string }) {
  const wall = useMemo(() => textTexture([name, 'EN DIRECT'], color, '#ffffff', 1024, 512, 'bold 140px -apple-system, Helvetica, Arial'), [name, color]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[7, 48]} />
        <meshStandardMaterial color="#0e1626" roughness={0.25} metalness={0.5} />
      </mesh>
      <mesh position={[0, 2.1, -2.6]}>
        <planeGeometry args={[7.5, 3.6]} />
        <meshStandardMaterial map={wall} emissive="#ffffff" emissiveMap={wall} emissiveIntensity={0.55} />
      </mesh>
      {/* la table en arc */}
      <mesh position={[0, 0.72, 0.15]} rotation={[0, 0, 0]}>
        <cylinderGeometry args={[1.45, 1.45, 0.08, 40, 1, false, -Math.PI * 0.38, Math.PI * 0.76]} />
        <meshStandardMaterial color="#f1f3f7" roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.36, 0.15]}>
        <cylinderGeometry args={[1.38, 1.38, 0.72, 40, 1, true, -Math.PI * 0.38, Math.PI * 0.76]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} side={THREE.DoubleSide} />
      </mesh>
      {/* caméras sur pied */}
      {[-2.6, 2.6].map((x) => (
        <group key={x} position={[x, 0, 2.4]} rotation={[0, x > 0 ? -0.5 : 0.5, 0]}>
          <mesh position={[0, 0.7, 0]}>
            <cylinderGeometry args={[0.04, 0.12, 1.4, 8]} />
            <meshStandardMaterial color="#222" />
          </mesh>
          <mesh position={[0, 1.5, -0.1]}>
            <boxGeometry args={[0.3, 0.28, 0.55]} />
            <meshStandardMaterial color="#1a1a1a" metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.5, -0.42]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.11, 0.18, 16]} />
            <meshStandardMaterial color="#0a0a0a" />
          </mesh>
          <mesh position={[0, 1.7, -0.05]}>
            <sphereGeometry args={[0.03, 8, 8]} />
            <meshStandardMaterial color="#ff2a2a" emissive="#ff2a2a" emissiveIntensity={3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function RadioSet({ color, name, web }: { color: string; name: string; web?: boolean }) {
  const sign = useMemo(() => textTexture([web ? 'LIVE' : 'ON AIR'], '#c81e1e', '#fff', 512, 128, 'bold 96px -apple-system, Helvetica, Arial'), [web]);
  const logo = useMemo(() => textTexture([name], color, '#fff', 1024, 256, 'bold 110px -apple-system, Helvetica, Arial'), [name, color]);
  const foam = useMemo(() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d')!;
    for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) {
      const grad = g.createLinearGradient(x, y, x + 32, y + 32);
      grad.addColorStop(0, web ? '#3b2a5a' : '#2a2f3a');
      grad.addColorStop(1, web ? '#1a1030' : '#14171d');
      g.fillStyle = grad;
      g.fillRect(x, y, 32, 32);
    }
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(10, 5);
    return t;
  }, [web]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, 10]} />
        <meshStandardMaterial color="#1a1c22" roughness={0.8} />
      </mesh>
      <mesh position={[0, 2, -2.4]}>
        <planeGeometry args={[9, 4.4]} />
        <meshStandardMaterial map={foam} roughness={1} />
      </mesh>
      <mesh position={[0, 2.9, -2.35]}>
        <planeGeometry args={[1.6, 0.5]} />
        <meshStandardMaterial map={sign} emissive="#ffffff" emissiveMap={sign} emissiveIntensity={1} />
      </mesh>
      <mesh position={[0, 2.25, -2.35]}>
        <planeGeometry args={[2.6, 0.65]} />
        <meshStandardMaterial map={logo} emissive="#ffffff" emissiveMap={logo} emissiveIntensity={0.5} />
      </mesh>
      {web && (
        <mesh position={[0, 1.7, -2.3]}>
          <torusGeometry args={[0.9, 0.05, 12, 48]} />
          <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={2} />
        </mesh>
      )}
      <mesh position={[0, 0.72, 0.2]}>
        <boxGeometry args={[2.8, 0.06, 1.1]} />
        <meshStandardMaterial color="#3a2e24" roughness={0.6} />
      </mesh>
      {/* les micros sur leurs bras articulés */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.62, 0.76, 0.35]}>
          <mesh position={[0, 0.28, 0]} rotation={[0, 0, s * 0.3]}>
            <cylinderGeometry args={[0.015, 0.015, 0.6, 6]} />
            <meshStandardMaterial color="#222" metalness={0.6} />
          </mesh>
          <mesh position={[s * -0.14, 0.55, 0]} rotation={[0, 0, Math.PI / 2 + s * 0.4]}>
            <capsuleGeometry args={[0.045, 0.16, 6, 12]} />
            <meshStandardMaterial color="#111" metalness={0.5} roughness={0.4} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.9, -0.15]}>
        <boxGeometry args={[0.7, 0.3, 0.05]} />
        <meshStandardMaterial color="#0d1b2a" emissive="#1e90ff" emissiveIntensity={0.5} />
      </mesh>
    </group>
  );
}

function PresseSet({ color, name }: { color: string; name: string }) {
  const logo = useMemo(() => textTexture([name], color, '#fff', 1024, 256, 'bold 110px Georgia, serif'), [name, color]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, 10]} />
        <meshStandardMaterial color="#6b4f37" roughness={0.85} />
      </mesh>
      <mesh position={[0, 2, -2.5]}>
        <planeGeometry args={[9, 4.4]} />
        <meshStandardMaterial color="#d8d0c2" roughness={0.95} />
      </mesh>
      <mesh position={[1.9, 2, -2.45]}>
        <planeGeometry args={[1.6, 1.4]} />
        <meshStandardMaterial color="#bcd6f0" emissive="#bcd6f0" emissiveIntensity={0.7} />
      </mesh>
      <mesh position={[-1.4, 2.7, -2.45]}>
        <planeGeometry args={[2.4, 0.6]} />
        <meshStandardMaterial map={logo} emissive="#ffffff" emissiveMap={logo} emissiveIntensity={0.3} />
      </mesh>
      {/* la bibliothèque */}
      <group position={[-1.6, 0, -2.25]}>
        <mesh position={[0, 1.1, 0]}>
          <boxGeometry args={[2.2, 2.2, 0.4]} />
          <meshStandardMaterial color="#4a3526" roughness={0.8} />
        </mesh>
        {[0.45, 1.05, 1.65].map((y) => Array.from({ length: 9 }, (_, i) => (
          <mesh key={y + ':' + i} position={[-0.9 + i * 0.22, y + 0.18, 0.12]}>
            <boxGeometry args={[0.16, 0.38 + ((i * 7) % 5) * 0.03, 0.22]} />
            <meshStandardMaterial color={['#7a2430', '#2e5a3e', '#22324f', '#b7a37a', '#5b2a6e'][(i + Math.round(y * 3)) % 5]} roughness={0.8} />
          </mesh>
        )))}
      </group>
      <mesh position={[0, 0.72, 0.2]}>
        <cylinderGeometry args={[0.95, 0.95, 0.06, 32]} />
        <meshStandardMaterial color="#efe9df" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.36, 0.2]}>
        <cylinderGeometry args={[0.08, 0.16, 0.72, 12]} />
        <meshStandardMaterial color="#2a2a2a" />
      </mesh>
      {/* tasses de café, carnet, dictaphone */}
      {[-0.45, 0.45].map((x) => (
        <mesh key={x} position={[x, 0.8, 0.45]}>
          <cylinderGeometry args={[0.06, 0.05, 0.1, 16]} />
          <meshStandardMaterial color="#f8f8f8" roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[-0.25, 0.76, 0.1]} rotation={[0, 0.3, 0]}>
        <boxGeometry args={[0.32, 0.02, 0.42]} />
        <meshStandardMaterial color="#f4f0e2" roughness={0.9} />
      </mesh>
      <mesh position={[0.12, 0.77, 0.25]}>
        <boxGeometry args={[0.08, 0.03, 0.18]} />
        <meshStandardMaterial color="#202020" metalness={0.4} />
      </mesh>
    </group>
  );
}

export function StudioScene({ kind, me, meColor, journalist, mediaColor, mediaName, speaking, height = 300 }: { kind: StudioKind; me: Avatar; meColor: string; journalist: Avatar; mediaColor: string; mediaName: string; speaking: 'me' | 'them' | null; height?: number | string }) {
  const bg = kind === 'tv' ? 'radial-gradient(ellipse at 50% 20%, #1e3a8a 0%, #0b1220 60%, #04070e 100%)' : kind === 'presse' ? 'linear-gradient(180deg, #3a2e24, #120d09)' : 'linear-gradient(180deg, #161a24, #07090e)';
  return (
    <div style={{ height, borderRadius: 14, overflow: 'hidden', background: bg }}>
      <Canvas camera={{ position: [0, 1.7, 4.4], fov: 40 }} dpr={[1, 1.75]}>
        <hemisphereLight args={['#f4f1ea', '#1a2238', kind === 'presse' ? 0.75 : 0.45]} />
        <spotLight position={[-2.5, 4, 3]} angle={0.5} penumbra={0.6} intensity={speaking === 'them' ? 55 : 30} />
        <spotLight position={[2.5, 4, 3]} angle={0.5} penumbra={0.6} intensity={speaking === 'me' ? 55 : 30} />
        <directionalLight position={[0, 3, -3]} intensity={0.6} color={mediaColor} />
        <StudioCamera speaking={speaking} />
        {kind === 'tv' && <TvSet color={mediaColor} name={mediaName} />}
        {(kind === 'radio' || kind === 'web') && <RadioSet color={mediaColor} name={mediaName} web={kind === 'web'} />}
        {kind === 'presse' && <PresseSet color={mediaColor} name={mediaName} />}
        {/* le ou la journaliste à gauche, toi à droite, face à face de part et d'autre de la table */}
        <group position={[-0.95, 1.27, 0.05]} scale={0.52}>
          <Bust a={journalist} color={mediaColor} yaw={0.75} sway={0.08} talking={speaking === 'them'} />
        </group>
        <group position={[0.95, 1.27, 0.05]} scale={0.52}>
          <Bust a={me} color={meColor} yaw={-0.75} sway={0.08} talking={speaking === 'me'} />
        </group>
      </Canvas>
    </div>
  );
}
