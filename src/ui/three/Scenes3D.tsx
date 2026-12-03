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

function Town({ seed, day }: { seed: number; day?: boolean }) {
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
            <meshStandardMaterial map={b.tex} emissive="#ffd9a0" emissiveMap={b.tex} emissiveIntensity={day ? 0.06 : 0.55} roughness={0.8} />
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
            <meshStandardMaterial color="#ffe2a8" emissive="#ffcf7a" emissiveIntensity={day ? 0 : 2} />
          </mesh>
          {!day && <pointLight position={[0, 2.8, 0]} intensity={2.2} distance={6} color="#ffcf8a" />}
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

// ---------------------------------------------------------------- en plein jour : le marché (et ce qui s'en sert)
/** Cadre la scène plus haut quand un panneau de jeu la recouvre en bas de l'écran. */
function useViewOffset(focusY: number) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (focusY !== 0.5) cam.setViewOffset(size.width, size.height, 0, (0.5 - focusY) * size.height, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    return () => { cam.clearViewOffset(); cam.updateProjectionMatrix(); };
  }, [camera, size.width, size.height, focusY]);
}
function SceneCamera({ pos, look, focusY = 0.5, orbit = 0 }: { pos: [number, number, number]; look: [number, number, number]; focusY?: number; orbit?: number }) {
  const { camera } = useThree();
  useViewOffset(focusY);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    camera.position.set(pos[0] + Math.sin(t * 0.1) * orbit, pos[1] + Math.sin(t * 0.13) * 0.08, pos[2]);
    camera.lookAt(look[0], look[1], look[2]);
  });
  return null;
}

/** Ton personnage en pied : le buste du jeu, plus des jambes et des chaussures. */
export function Walker({ a, color, x = 0, z = 0, yaw = 0, scale = 0.32, talking = false }: { a: Avatar; color: string; x?: number; z?: number; yaw?: number; scale?: number; talking?: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (g.current) g.current.rotation.y = yaw + Math.sin(clock.getElapsedTime() * 0.5) * 0.18;
  });
  return (
    <group ref={g} position={[x, 2.98 * scale, z]} scale={scale}>
      <Bust a={a} color={color} sway={0.05} talking={talking} />
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.2, -2.15, 0]}>
          <capsuleGeometry args={[0.19, 1.25, 6, 12]} />
          <meshStandardMaterial color="#262a33" roughness={0.8} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={'f' + s} position={[s * 0.2, -2.92, 0.1]}>
          <boxGeometry args={[0.26, 0.12, 0.45]} />
          <meshStandardMaterial color="#15171c" roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function stripesTexture(c: string) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const g = cv.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#f5f0e6' : c;
    g.fillRect(i * 32, 0, 32, 64);
  }
  // le petit festonné du bord
  g.fillStyle = c;
  for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(i * 16 + 8, 60, 8, 0, Math.PI); g.fill(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const STALLS = [
  { sign: 'PRIMEUR', stripe: '#2e7d32', goods: ['#d63c2f', '#e8a33a', '#5aa83a', '#f2d24b', '#7a3b8f'], kind: 'ball' },
  { sign: 'FROMAGER', stripe: '#c9a227', goods: ['#f3d57a', '#e8c35a', '#fff1c1'], kind: 'wheel' },
  { sign: 'FLEURISTE', stripe: '#c2185b', goods: ['#e91e63', '#ffffff', '#ffeb3b', '#9c27b0', '#ff7043'], kind: 'ball' },
  { sign: 'POISSONNIER', stripe: '#1565c0', goods: ['#b0bec5', '#90a4ae', '#cfd8dc'], kind: 'fish' },
  { sign: 'BOULANGER', stripe: '#8d5524', goods: ['#c68642', '#a0522d', '#deb887'], kind: 'bread' },
  { sign: 'OLIVES', stripe: '#558b2f', goods: ['#33691e', '#4e342e', '#827717'], kind: 'ball' },
  { sign: 'MIEL', stripe: '#f9a825', goods: ['#ffb300', '#ffa000', '#ffca28'], kind: 'jar' },
  { sign: 'VOLAILLER', stripe: '#b71c1c', goods: ['#d7a86e', '#c99a5b'], kind: 'bread' },
] as const;
function Stall({ x, z, rot, k }: { x: number; z: number; rot: number; k: number }) {
  const st = STALLS[k % STALLS.length];
  const awning = useMemo(() => stripesTexture(st.stripe), [st.stripe]);
  const sign = useMemo(() => textTexture([st.sign], '#23302a', '#f5f0e6', 512, 128, 'bold 76px -apple-system, Helvetica, Arial'), [st.sign]);
  const goods = useMemo(() => {
    const r = rnd(k * 31 + 5);
    const out: { x: number; z: number; c: string }[] = [];
    for (let gx = 0; gx < 6; gx++) for (let gz = 0; gz < 3; gz++) out.push({ x: -0.66 + gx * 0.26 + (r() - 0.5) * 0.04, z: -0.24 + gz * 0.22, c: st.goods[Math.floor(r() * st.goods.length)] });
    return out;
  }, [k]);
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.82, 0]}>
        <boxGeometry args={[1.75, 0.06, 0.82]} />
        <meshStandardMaterial color={st.kind === 'fish' ? '#eef5f8' : '#a07850'} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.45, 0.4]}>
        <boxGeometry args={[1.75, 0.72, 0.02]} />
        <meshStandardMaterial color={st.stripe} roughness={0.8} />
      </mesh>
      {[[-0.84, -0.38], [0.84, -0.38], [-0.84, 0.38], [0.84, 0.38]].map(([px, pz], i) => (
        <mesh key={i} position={[px, 1.05, pz]}>
          <cylinderGeometry args={[0.025, 0.025, 2.1, 6]} />
          <meshStandardMaterial color="#d9d9d9" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 2.08, 0.05]} rotation={[-Math.PI / 2 + 0.28, 0, 0]}>
        <planeGeometry args={[1.95, 1.05]} />
        <meshStandardMaterial map={awning} side={THREE.DoubleSide} roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.6, 0.47]}>
        <planeGeometry args={[0.95, 0.24]} />
        <meshStandardMaterial map={sign} roughness={0.8} />
      </mesh>
      {goods.map((g, i) => (
        <mesh key={i} position={[g.x, st.kind === 'wheel' ? 0.89 : st.kind === 'jar' ? 0.93 : 0.91, g.z]} scale={st.kind === 'fish' ? [1.9, 0.45, 0.7] : st.kind === 'bread' ? [1.6, 0.7, 0.9] : [1, 1, 1]}>
          {st.kind === 'wheel' ? <cylinderGeometry args={[0.11, 0.11, 0.08, 14]} /> : st.kind === 'jar' ? <cylinderGeometry args={[0.06, 0.06, 0.16, 10]} /> : <sphereGeometry args={[0.075, 10, 8]} />}
          <meshStandardMaterial color={g.c} roughness={st.kind === 'fish' ? 0.3 : 0.6} metalness={st.kind === 'fish' ? 0.4 : 0} transparent={st.kind === 'jar'} opacity={st.kind === 'jar' ? 0.85 : 1} />
        </mesh>
      ))}
    </group>
  );
}

const NM = 64;
/** Les passants du marché : ils flânent, puis viennent autour de toi si ça se passe bien (et s'écartent sinon). */
type Area = { x0: number; x1: number; z0: number; z1: number };
function MarketCrowd({ warm, mood, cx = 0, cz = 0, area = { x0: -1.3, x1: 1.3, z0: -6.5, z1: 1 }, arc = [1.0, 2.33], most = 30, count = NM, oneSide = false }: { warm: number; mood: 'cheer' | 'boo' | null; cx?: number; cz?: number; area?: Area; arc?: [number, number]; most?: number; count?: number; oneSide?: boolean }) {
  const bodies = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const arms = useRef<THREE.InstancedMesh>(null);
  const ppl = useMemo(() => {
    const r = rnd(99);
    // ils flânent dans l'allée, mais pas collés à la caméra
    return Array.from({ length: NM }, (_, i) => ({ hx: area.x0 + r() * (area.x1 - area.x0), hz: area.z0 + r() * (area.z1 - area.z0), phase: r() * 6.28, h: 0.88 + r() * 0.24, speed: 0.8 + r() * 0.6, i }));
  }, []);
  const cur = useRef(ppl.map((p) => ({ x: p.hx, z: p.hz, yaw: 0 })));
  const cheer = useRef(0);
  useEffect(() => {
    if (mood === 'cheer') cheer.current = 1;
    if (mood === 'boo') cheer.current = -1;
  }, [mood]);
  useEffect(() => {
    const r = rnd(13);
    const c = new THREE.Color();
    for (let i = 0; i < NM; i++) {
      bodies.current?.setColorAt(i, c.set(CLOTHES[Math.floor(r() * CLOTHES.length)]));
      heads.current?.setColorAt(i, c.set(SKINS[Math.floor(r() * SKINS.length)]));
      arms.current?.setColorAt(i * 2, c.set(CLOTHES[(i * 3) % CLOTHES.length]));
      arms.current?.setColorAt(i * 2 + 1, c.set(CLOTHES[(i * 3) % CLOTHES.length]));
    }
    for (const m of [bodies.current, heads.current, arms.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  useFrame(({ clock }, dt0) => {
    const dt = Math.min(dt0, 0.1);
    const t = clock.getElapsedTime();
    cheer.current *= Math.pow(0.4, dt);
    const target = Math.round(3 + warm * most);
    for (let i = 0; i < NM; i++) {
      const p = ppl[i];
      const c = cur.current[i];
      if (i >= count) {
        // pas de monde en trop : ceux-là restent cachés
        m4.compose(v.set(0, -10, 0), q.identity(), sc.set(0.0001, 0.0001, 0.0001));
        bodies.current?.setMatrixAt(i, m4);
        heads.current?.setMatrixAt(i, m4);
        arms.current?.setMatrixAt(i * 2, m4);
        arms.current?.setMatrixAt(i * 2 + 1, m4);
        continue;
      }
      const near = i < target;
      let tx: number;
      let tz: number;
      if (near) {
        // autour de toi, sur les côtés et derrière : la caméra te voit toujours
        const side = oneSide || i % 2 ? 1 : -1;
        const slot = oneSide ? i % 6 : (i >> 1) % 8;
        const a = side * (arc[0] + (slot / (oneSide ? 5 : 7)) * (arc[1] - arc[0]));
        const ring = 0.95 + Math.floor(i / (oneSide ? 6 : 16)) * 0.5 + (cheer.current < -0.2 ? 1.1 : 0);
        tx = cx + Math.sin(a) * ring;
        tz = cz + Math.cos(a) * ring * 0.85;
      } else {
        tx = p.hx + Math.sin(t * 0.13 + p.phase) * 0.5;
        tz = Math.max(area.z0, Math.min(area.z1, p.hz + Math.sin(t * 0.09 + p.phase * 2) * 1.6));
      }
      const dx = tx - c.x;
      const dz = tz - c.z;
      const d = Math.hypot(dx, dz);
      const stepLen = Math.min(d, dt * p.speed * (near ? 1.4 : 0.6));
      if (d > 0.001) {
        c.x += (dx / d) * stepLen;
        c.z += (dz / d) * stepLen;
      }
      const moving = d > 0.05;
      const want = near && !moving ? Math.atan2(cx - c.x, cz - c.z) : moving ? Math.atan2(dx, dz) : c.yaw;
      let dy = want - c.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      c.yaw += dy * Math.min(1, dt * 4);
      const bob = moving ? Math.abs(Math.sin(t * 7 + p.phase)) * 0.04 : 0;
      const cheerAmt = near ? Math.max(0, cheer.current) : 0;
      const jump = Math.max(0, Math.sin(t * 7 + p.phase)) * 0.2 * cheerAmt;
      e.set(0, c.yaw, 0);
      q.setFromEuler(e);
      m4.compose(v.set(c.x, 0.45 * p.h + bob + jump, c.z), q, sc.set(1, p.h, 1));
      bodies.current?.setMatrixAt(i, m4);
      m4.compose(v.set(c.x, 0.98 * p.h + bob + jump, c.z), q, sc.set(1, 1, 1));
      heads.current?.setMatrixAt(i, m4);
      const raise = Math.min(1, cheerAmt * 1.4);
      for (const s of [-1, 1]) {
        e.set(0, c.yaw, s * (0.22 + raise * 2.4));
        q.setFromEuler(e);
        const ox = s * (0.17 + raise * 0.1);
        m4.compose(v.set(c.x + ox * Math.cos(c.yaw), (0.72 + raise * 0.22) * p.h + bob + jump, c.z - ox * Math.sin(c.yaw)), q, sc.set(1, 1, 1));
        arms.current?.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m4);
      }
    }
    for (const m of [bodies.current, heads.current, arms.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={bodies} args={[undefined, undefined, NM]} frustumCulled={false}>
        <capsuleGeometry args={[0.15, 0.48, 4, 10]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, NM]} frustumCulled={false}>
        <sphereGeometry args={[0.12, 12, 10]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[undefined, undefined, NM * 2]} frustumCulled={false}>
        <capsuleGeometry args={[0.045, 0.34, 4, 6]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

/** Lumière et ciel du matin, partagés par les scènes de jour. */
function DayLights() {
  return (
    <>
      <fog attach="fog" args={['#d4e4f2', 14, 34]} />
      <hemisphereLight args={['#e3eeff', '#6b5a45', 1.05]} />
      <directionalLight position={[5, 9, 4]} intensity={1.55} color="#fff3dc" />
    </>
  );
}
const DAY_SKY = 'linear-gradient(180deg, #86bff5 0%, #cfe7ff 55%, #c8d3c4 100%)';

export function MarketScene({ me, color, warm, mood, focusY = 0.5, height = '100%' }: { me: Avatar; color: string; warm: number; mood: 'cheer' | 'boo' | null; focusY?: number; height?: number | string }) {
  const stalls = useMemo(() => [-5.6, -3.4, -1.2, 1.0].flatMap((z, i) => [{ x: -2.1, z, rot: Math.PI / 2, k: i * 2 }, { x: 2.1, z, rot: -Math.PI / 2, k: i * 2 + 1 }]), []);
  return (
    <div style={{ height, overflow: 'hidden', background: DAY_SKY }}>
      <Canvas camera={{ position: [0.3, 2.5, 5.6], fov: 46 }} dpr={[1, 1.75]}>
        <DayLights />
        <SceneCamera pos={[0.25, 2.2, 5.0]} look={[0, 0.95, -0.4]} focusY={focusY} orbit={0.6} />
        <Town seed={77} day />
        {stalls.map((st) => <Stall key={st.k} {...st} />)}
        <Walker a={me} color={color} z={1.2} scale={0.36} talking />
        <MarketCrowd warm={warm} mood={mood} cx={0} cz={1.2} />
      </Canvas>
    </div>
  );
}

// ---------------------------------------------------------------- le porte-à-porte
const HOUSES = ['#e8d9c0', '#cfd8dc', '#f3e1c7', '#d7c4a8', '#e6cfc2', '#c9d3bd'];
const DOOR_X = [-4.4, -2.2, 0, 2.2, 4.4];
function House({ x, k, open }: { x: number; k: number; open: boolean }) {
  const num = useMemo(() => textTexture([String(12 + k * 2)], '#1d3557', '#ffffff', 128, 128, 'bold 80px -apple-system, Helvetica, Arial'), [k]);
  const door = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (door.current) door.current.rotation.y += ((open ? -1.25 : 0) - door.current.rotation.y) * Math.min(1, dt * 3);
  });
  const c = HOUSES[k % HOUSES.length];
  return (
    <group position={[x, 0, -1.6]}>
      <mesh position={[0, 1.6, 0]}>
        <boxGeometry args={[2.15, 3.2, 1.6]} />
        <meshStandardMaterial color={c} roughness={0.9} />
      </mesh>
      {/* le toit */}
      <mesh position={[0, 3.55, 0]} rotation={[0, 0, 0]} scale={[1.25, 0.55, 0.95]}>
        <cylinderGeometry args={[0, 1.0, 1.2, 4, 1]} />
        <meshStandardMaterial color="#8d3b2f" roughness={0.85} />
      </mesh>
      {/* les fenêtres */}
      {[[-0.6, 2.25], [0.6, 2.25], [0.62, 1.0]].map(([wx, wy], i) => (
        <group key={i} position={[wx, wy, 0.81]}>
          <mesh><planeGeometry args={[0.55, 0.6]} /><meshStandardMaterial color="#9fc4e0" roughness={0.2} metalness={0.3} /></mesh>
          <mesh position={[0, 0, -0.005]}><planeGeometry args={[0.65, 0.7]} /><meshStandardMaterial color="#f5f0e6" /></mesh>
        </group>
      ))}
      {/* la porte, qui s'ouvre */}
      <mesh position={[-0.45, 0.95, 0.805]}><planeGeometry args={[0.85, 1.9]} /><meshStandardMaterial color="#1a1410" /></mesh>
      <group ref={door} position={[-0.85, 0.95, 0.83]}>
        <mesh position={[0.4, 0, 0]}>
          <boxGeometry args={[0.8, 1.85, 0.05]} />
          <meshStandardMaterial color={['#5d4037', '#2e5a3e', '#1d3557', '#7a2430'][k % 4]} roughness={0.6} />
        </mesh>
        <mesh position={[0.68, 0, 0.04]}><sphereGeometry args={[0.03, 8, 6]} /><meshStandardMaterial color="#d4af37" metalness={0.8} roughness={0.3} /></mesh>
      </group>
      <mesh position={[-0.45, 2.05, 0.82]}><planeGeometry args={[0.22, 0.22]} /><meshStandardMaterial map={num} /></mesh>
      <mesh position={[-0.45, 0.05, 1.0]}><boxGeometry args={[1.0, 0.1, 0.4]} /><meshStandardMaterial color="#9e9e9e" roughness={0.9} /></mesh>
    </group>
  );
}
function StreetCamera({ door, focusY }: { door: number; focusY: number }) {
  const { camera } = useThree();
  useViewOffset(focusY);
  const pos = useMemo(() => new THREE.Vector3(DOOR_X[1] + 0.9, 2.05, 5.4), []);
  const look = useMemo(() => new THREE.Vector3(DOOR_X[1], 1.1, -0.8), []);
  useFrame(({ clock }, dt) => {
    const dx = DOOR_X[1 + (door % 3)];
    pos.lerp(new THREE.Vector3(dx + 0.9 + Math.sin(clock.getElapsedTime() * 0.15) * 0.25, 2.05, 5.4), Math.min(1, dt * 1.6));
    look.lerp(new THREE.Vector3(dx - 0.05, 1.0, -0.6), Math.min(1, dt * 1.6));
    camera.position.copy(pos);
    camera.lookAt(look);
  });
  return null;
}
/** Ton candidat sonne à la porte n (0, 1, 2) ; l'habitant ouvre ; les voisins sortent si ça se passe bien. */
export function StreetScene({ me, color, resident, door, open, warm, mood, focusY = 0.5, height = '100%' }: { me: Avatar; color: string; resident: Avatar; door: number; open: boolean; warm: number; mood: 'cheer' | 'boo' | null; focusY?: number; height?: number | string }) {
  const d = 1 + (door % 3);
  const dx = DOOR_X[d];
  return (
    <div style={{ height, overflow: 'hidden', background: DAY_SKY }}>
      <Canvas camera={{ position: [dx + 0.9, 2.05, 5.4], fov: 46 }} dpr={[1, 1.75]}>
        <DayLights />
        <StreetCamera door={door} focusY={focusY} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2]}><planeGeometry args={[40, 12]} /><meshStandardMaterial color="#3b3f45" roughness={0.95} /></mesh>
        <mesh position={[0, 0.06, -0.15]}><boxGeometry args={[40, 0.12, 1.6]} /><meshStandardMaterial color="#b8b4ac" roughness={0.95} /></mesh>
        {[-8, -4, 0, 4, 8].map((x) => <mesh key={x} position={[x, 0.005, 2.6]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[1.6, 0.12]} /><meshStandardMaterial color="#e8e8e8" /></mesh>)}
        {[-6.6, ...DOOR_X, 6.6].map((x, k) => <House key={k} x={x} k={k} open={open && Math.abs(x - dx) < 0.01} />)}
        {/* l'habitant, dans l'encadrement de la porte */}
        {open && <Walker a={resident} color="#888888" x={dx - 0.45} z={-0.5} yaw={0.55} scale={0.32} />}
        <Walker a={me} color={color} x={dx + 0.55} z={-0.15} yaw={-0.85} scale={0.34} talking={open} />
        <MarketCrowd warm={warm} mood={mood} cx={dx + 0.75} cz={0.15} area={{ x0: -9, x1: 9, z0: 0.9, z1: 2.4 }} arc={[0.75, 2.3]} most={12} count={19} oneSide />
      </Canvas>
    </div>
  );
}

// ---------------------------------------------------------------- la conférence de presse et l'allocution
function flagTexture(kind: 'fr' | 'eu') {
  const cv = document.createElement('canvas');
  cv.width = 192;
  cv.height = 128;
  const g = cv.getContext('2d')!;
  if (kind === 'fr') {
    ['#0055a4', '#ffffff', '#ef4135'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 64, 0, 64, 128); });
  } else {
    g.fillStyle = '#003399';
    g.fillRect(0, 0, 192, 128);
    g.fillStyle = '#ffcc00';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.arc(96 + Math.cos(a) * 38, 64 + Math.sin(a) * 38, 5, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Un drapeau sur sa hampe, qui ondule doucement. */
function Flag({ x, z, kind }: { x: number; z: number; kind: 'fr' | 'eu' }) {
  const tex = useMemo(() => flagTexture(kind), [kind]);
  const cloth = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (cloth.current) cloth.current.rotation.y = Math.sin(clock.getElapsedTime() * 1.3 + x) * 0.12;
  });
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 1.25, 0]}><cylinderGeometry args={[0.022, 0.022, 2.5, 8]} /><meshStandardMaterial color="#d4af37" metalness={0.8} roughness={0.3} /></mesh>
      <mesh ref={cloth} position={[0.36, 2.0, 0]}><planeGeometry args={[0.7, 0.9]} /><meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.8} /></mesh>
    </group>
  );
}

/** Les journalistes assis, de dos ; des mains se lèvent, des flashs crépitent. */
function PressCrowd() {
  const N = 27;
  const bodies = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const hands = useRef<THREE.InstancedMesh>(null);
  const flash = useRef<THREE.PointLight>(null);
  const seats = useMemo(() => {
    const r = rnd(5);
    return Array.from({ length: N }, (_, i) => ({ x: ((i % 9) - 4) * 0.62 + (r() - 0.5) * 0.08, z: 1.2 + Math.floor(i / 9) * 0.85, phase: r() * 6.28, h: 0.9 + r() * 0.2 }));
  }, []);
  useEffect(() => {
    const r = rnd(3);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      bodies.current?.setColorAt(i, c.set(CLOTHES[Math.floor(r() * CLOTHES.length)]));
      heads.current?.setColorAt(i, c.set(SKINS[Math.floor(r() * SKINS.length)]));
    }
    for (const m of [bodies.current, heads.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    for (let i = 0; i < N; i++) {
      const s = seats[i];
      m4.compose(v.set(s.x, 0.62 * s.h, s.z), q.identity(), sc.set(1, 0.75 * s.h, 1));
      bodies.current?.setMatrixAt(i, m4);
      m4.compose(v.set(s.x + Math.sin(t * 0.7 + s.phase) * 0.02, 1.02 * s.h, s.z), q.identity(), sc.set(1, 1, 1));
      heads.current?.setMatrixAt(i, m4);
      // une main levée de temps en temps : « Une question ! »
      const up = Math.sin(t * 0.6 + s.phase * 3) > 0.82 ? 1 : 0;
      m4.compose(v.set(s.x + 0.15, up ? 1.25 * s.h : -5, s.z), q.identity(), sc.set(1, 1, 1));
      hands.current?.setMatrixAt(i, m4);
    }
    for (const m of [bodies.current, heads.current, hands.current]) if (m) m.instanceMatrix.needsUpdate = true;
    // les flashs des photographes
    if (flash.current) {
      const f = Math.max(0, Math.sin(t * 9.3) * Math.sin(t * 2.1 + 1) - 0.7) * 25;
      flash.current.intensity = f;
      flash.current.position.set(Math.sin(t * 1.7) * 2.2, 1.6, 2.2);
    }
  });
  return (
    <group>
      {seats.map((s, i) => <mesh key={i} position={[s.x, 0.25, s.z + 0.12]}><boxGeometry args={[0.42, 0.5, 0.4]} /><meshStandardMaterial color="#2a2f3a" roughness={0.8} /></mesh>)}
      <instancedMesh ref={bodies} args={[undefined, undefined, N]} frustumCulled={false}>
        <capsuleGeometry args={[0.16, 0.5, 4, 10]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, N]} frustumCulled={false}>
        <sphereGeometry args={[0.12, 12, 10]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      <instancedMesh ref={hands} args={[undefined, undefined, N]} frustumCulled={false}>
        <capsuleGeometry args={[0.035, 0.26, 4, 6]} />
        <meshStandardMaterial color="#d9a27c" roughness={0.8} />
      </instancedMesh>
      {/* deux caméras de télé sur pied */}
      {[-2.6, 2.6].map((x) => (
        <group key={x} position={[x, 0, 2.4]} rotation={[0, x > 0 ? 0.35 : -0.35, 0]}>
          <mesh position={[0, 0.7, 0]}><cylinderGeometry args={[0.03, 0.03, 1.4, 6]} /><meshStandardMaterial color="#222" /></mesh>
          <mesh position={[0, 1.5, 0]}><boxGeometry args={[0.3, 0.26, 0.55]} /><meshStandardMaterial color="#1b1b1b" metalness={0.4} roughness={0.5} /></mesh>
          <mesh position={[0, 1.5, -0.32]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.09, 0.11, 0.12, 14]} /><meshStandardMaterial color="#0b0b0b" /></mesh>
        </group>
      ))}
      <pointLight ref={flash} color="#ffffff" intensity={0} distance={7} />
    </group>
  );
}

export function PressRoomScene({ me, color, partyName, title = 'CONFÉRENCE DE PRESSE', focusY = 0.5, height = '100%' }: { me: Avatar; color: string; partyName: string; title?: string; focusY?: number; height?: number | string }) {
  const wall = useMemo(() => textTexture([title, partyName.toUpperCase()], color, '#ffffff', 1024, 256, 'bold 84px -apple-system, Helvetica, Arial'), [title, partyName, color]);
  return (
    <div style={{ height, overflow: 'hidden', background: '#0e1320' }}>
      <Canvas camera={{ position: [0.4, 2.3, 6], fov: 44 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.45} />
        <spotLight position={[0, 4.5, 2]} angle={0.5} penumbra={0.6} intensity={45} color="#fff3dd" target-position={[0, 1.3, -1.5]} />
        <directionalLight position={[-3, 4, 5]} intensity={0.5} />
        <SceneCamera pos={[0.35, 2.95, 6.3]} look={[0, 1.3, -1.3]} focusY={focusY} orbit={0.45} />
        {/* le fond de scène et le sol */}
        <mesh position={[0, 2, -2.4]}><planeGeometry args={[12, 4]} /><meshStandardMaterial color="#1c2436" roughness={0.9} /></mesh>
        <mesh position={[0, 2.6, -2.38]}><planeGeometry args={[4.4, 1.1]} /><meshStandardMaterial map={wall} emissive="#ffffff" emissiveMap={wall} emissiveIntensity={0.25} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[14, 12]} /><meshStandardMaterial color="#2b2320" roughness={0.9} /></mesh>
        <mesh position={[0, 0.15, -1.3]}><boxGeometry args={[4.2, 0.3, 1.8]} /><meshStandardMaterial color="#232a3a" roughness={0.7} /></mesh>
        <Flag x={-1.7} z={-1.9} kind="fr" />
        <Flag x={1.7} z={-1.9} kind="eu" />
        <group position={[0, 1.26, -1.3]} scale={0.6}>
          <Bust a={me} color={color} sway={0.2} talking />
        </group>
        <mesh position={[0, 0.62, -0.85]}><boxGeometry args={[0.72, 0.64, 0.34]} /><meshStandardMaterial color="#e8e6e0" roughness={0.5} /></mesh>
        <mesh position={[0, 0.7, -0.67]}><planeGeometry args={[0.6, 0.24]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} /></mesh>
        {[-0.16, 0, 0.16].map((x) => <mesh key={x} position={[x, 1.02, -0.8]} rotation={[0.55, 0, 0]}><cylinderGeometry args={[0.012, 0.012, 0.3, 6]} /><meshStandardMaterial color="#111" /></mesh>)}
        <PressCrowd />
      </Canvas>
    </div>
  );
}

/** L'allocution : ton bureau, les drapeaux, la bibliothèque ; la caméra s'approche lentement. */
function OfficeCamera({ focusY }: { focusY: number }) {
  const { camera } = useThree();
  useViewOffset(focusY);
  useFrame(({ clock }) => {
    const k = Math.min(1, clock.getElapsedTime() / 14);
    const e = k * k * (3 - 2 * k);
    camera.position.set(Math.sin(clock.getElapsedTime() * 0.1) * 0.15, 1.55 - e * 0.1, 4.6 - e * 1.6);
    camera.lookAt(0, 1.3, -1);
  });
  return null;
}
export function OfficeScene({ me, color, focusY = 0.5, height = '100%' }: { me: Avatar; color: string; focusY?: number; height?: number | string }) {
  const books = useMemo(() => {
    const r = rnd(21);
    const cols = ['#7a2430', '#2e5a3e', '#1d3557', '#8a5a2b', '#4a4f5c', '#b7a37a', '#5b2a6e'];
    const out: { x: number; y: number; h: number; w: number; c: string }[] = [];
    for (const y of [0.55, 1.15, 1.75, 2.35]) for (let x = -2.6; x < 2.6; ) { const w = 0.05 + r() * 0.05; out.push({ x, y, h: 0.38 + r() * 0.14, w, c: cols[Math.floor(r() * cols.length)] }); x += w + 0.005; }
    return out;
  }, []);
  return (
    <div style={{ height, overflow: 'hidden', background: '#1a1410' }}>
      <Canvas camera={{ position: [0, 1.55, 4.6], fov: 40 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.5} />
        <spotLight position={[1.5, 3.5, 2.5]} angle={0.55} penumbra={0.7} intensity={35} color="#fff1dc" target-position={[0, 1.2, -1]} />
        <directionalLight position={[-3, 3, 4]} intensity={0.45} color="#ffe2c0" />
        <OfficeCamera focusY={focusY} />
        {/* les murs lambrissés et la bibliothèque */}
        <mesh position={[0, 1.6, -2.2]}><planeGeometry args={[9, 3.4]} /><meshStandardMaterial color="#c9b48f" roughness={0.9} /></mesh>
        <mesh position={[0, 1.45, -2.15]}><boxGeometry args={[5.4, 2.6, 0.3]} /><meshStandardMaterial color="#4e3524" roughness={0.8} /></mesh>
        {books.map((b, i) => <mesh key={i} position={[b.x, b.y + b.h / 2 - 0.2, -1.98]}><boxGeometry args={[b.w, b.h, 0.22]} /><meshStandardMaterial color={b.c} roughness={0.8} /></mesh>)}
        <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[10, 8]} /><meshStandardMaterial color="#5a2e24" roughness={0.9} /></mesh>
        <Flag x={-1.3} z={-1.55} kind="fr" />
        <Flag x={1.3} z={-1.55} kind="eu" />
        <group position={[0, 1.32, -0.95]} scale={0.6}>
          <Bust a={me} color={color} sway={0.08} talking />
        </group>
        {/* le bureau */}
        <mesh position={[0, 0.74, -0.35]}><boxGeometry args={[2.2, 0.08, 0.95]} /><meshStandardMaterial color="#3b2416" roughness={0.45} metalness={0.1} /></mesh>
        <mesh position={[0, 0.37, -0.1]}><boxGeometry args={[2.1, 0.7, 0.05]} /><meshStandardMaterial color="#2e1c11" roughness={0.6} /></mesh>
        <mesh position={[0.75, 0.95, -0.45]}><cylinderGeometry args={[0.02, 0.06, 0.35, 8]} /><meshStandardMaterial color="#d4af37" metalness={0.8} roughness={0.3} /></mesh>
        <mesh position={[0.75, 1.15, -0.45]}><coneGeometry args={[0.13, 0.14, 16, 1, true]} /><meshStandardMaterial color="#1f5132" side={THREE.DoubleSide} emissive="#ffd28a" emissiveIntensity={0.2} /></mesh>
        <mesh position={[-0.4, 0.79, -0.25]} rotation={[-Math.PI / 2, 0, 0.1]}><planeGeometry args={[0.32, 0.42]} /><meshStandardMaterial color="#f5f0e6" /></mesh>
      </Canvas>
    </div>
  );
}

// ---------------------------------------------------------------- l'Élysée : la cour d'honneur, le parc, les Champs-Élysées
export type ElyseePhase = 'arrivee' | 'depart' | 'cour' | 'parc' | 'champs';
const ELYSEE_CAM: Record<ElyseePhase, { pos: [number, number, number]; look: [number, number, number]; orbit: number }> = {
  arrivee: { pos: [0.6, 2.7, 8.2], look: [0, 1.1, -1.6], orbit: 0.5 },
  depart: { pos: [5.4, 1.9, 5.6], look: [2.6, 0.8, 0.6], orbit: 0.3 },
  cour: { pos: [0, 1.75, 3.2], look: [0, 1.15, -2.4], orbit: 0.25 },
  parc: { pos: [5.2, 1.9, 2.6], look: [0, 0.8, 0.4], orbit: 0.2 },
  champs: { pos: [0.4, 1.9, 5.4], look: [0, 1.0, -3], orbit: 0.35 },
};
/** Un garde républicain : tunique bleue, ceinture blanche, casque doré à crinière rouge. */
function Guard({ x, z, yaw = 0 }: { x: number; z: number; yaw?: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      {[-0.07, 0.07].map((s) => <mesh key={s} position={[s, 0.28, 0]}><capsuleGeometry args={[0.055, 0.42, 4, 8]} /><meshStandardMaterial color="#f2f2f2" roughness={0.7} /></mesh>)}
      <mesh position={[0, 0.78, 0]}><capsuleGeometry args={[0.15, 0.42, 4, 10]} /><meshStandardMaterial color="#1b2a4a" roughness={0.7} /></mesh>
      <mesh position={[0, 0.66, 0]}><cylinderGeometry args={[0.165, 0.165, 0.06, 12]} /><meshStandardMaterial color="#f5f5f5" /></mesh>
      <mesh position={[0, 1.17, 0]}><sphereGeometry args={[0.1, 12, 10]} /><meshStandardMaterial color="#e3b18f" roughness={0.7} /></mesh>
      <mesh position={[0, 1.27, 0]}><cylinderGeometry args={[0.1, 0.11, 0.12, 12]} /><meshStandardMaterial color="#d4af37" metalness={0.8} roughness={0.3} /></mesh>
      <mesh position={[0, 1.4, -0.04]} rotation={[0.5, 0, 0]}><cylinderGeometry args={[0.025, 0.05, 0.3, 6]} /><meshStandardMaterial color="#b3121e" /></mesh>
      <mesh position={[0.17, 0.95, 0.05]}><cylinderGeometry args={[0.012, 0.012, 0.9, 6]} /><meshStandardMaterial color="#c0c0c0" metalness={0.9} roughness={0.2} /></mesh>
    </group>
  );
}
function Facade() {
  const wins = useMemo(() => {
    const out: [number, number][] = [];
    for (const y of [1.0, 2.6]) for (let x = -7; x <= 7; x += 1.25) if (Math.abs(x) > 1.9) out.push([x, y]);
    return out;
  }, []);
  return (
    <group>
      <mesh position={[0, 2.25, -4]}><boxGeometry args={[16, 4.5, 1.5]} /><meshStandardMaterial color="#e9dfc8" roughness={0.85} /></mesh>
      <mesh position={[0, 4.8, -4]}><boxGeometry args={[16.3, 0.6, 1.7]} /><meshStandardMaterial color="#5a6372" roughness={0.6} /></mesh>
      <mesh position={[0, 4.48, -3.22]}><boxGeometry args={[16.2, 0.12, 0.1]} /><meshStandardMaterial color="#d8ccb0" /></mesh>
      {wins.map(([x, y], i) => (
        <group key={i} position={[x, y, -3.23]}>
          <mesh><boxGeometry args={[0.55, 1.05, 0.04]} /><meshStandardMaterial color="#26303d" roughness={0.3} metalness={0.3} /></mesh>
          <mesh position={[0, 0.62, 0.02]}><boxGeometry args={[0.7, 0.1, 0.06]} /><meshStandardMaterial color="#d8ccb0" /></mesh>
        </group>
      ))}
      {/* le portique, la porte et le perron */}
      <mesh position={[0, 1.2, -3.2]}><boxGeometry args={[1.3, 2.3, 0.05]} /><meshStandardMaterial color="#2a1d14" roughness={0.6} /></mesh>
      {[-1.25, -0.45, 0.45, 1.25].map((x) => <mesh key={x} position={[x, 1.75, -2.75]}><cylinderGeometry args={[0.13, 0.15, 2.7, 14]} /><meshStandardMaterial color="#f1e9d6" roughness={0.7} /></mesh>)}
      <mesh position={[0, 3.2, -2.85]}><boxGeometry args={[3.3, 0.35, 0.6]} /><meshStandardMaterial color="#e9dfc8" /></mesh>
      {[0, 1, 2].map((i) => <mesh key={i} position={[0, 0.075 + i * 0.15, -2.15 - i * 0.22]}><boxGeometry args={[4 - i * 0.3, 0.15, 0.9 - i * 0.2]} /><meshStandardMaterial color="#d9d1c0" roughness={0.9} /></mesh>)}
      {/* les ailes qui ferment la cour */}
      {[-1, 1].map((s) => <mesh key={s} position={[s * 8.6, 1.9, 0]}><boxGeometry args={[1.4, 3.8, 9]} /><meshStandardMaterial color="#e3d8bf" roughness={0.85} /></mesh>)}
      <Flag x={-2.4} z={-2.6} kind="fr" />
      <Flag x={2.4} z={-2.6} kind="eu" />
    </group>
  );
}
function Car({ x, z, yaw = 0, open = false }: { x: number; z: number; yaw?: number; open?: boolean }) {
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      <mesh position={[0, 0.32, 0]}><boxGeometry args={[0.9, 0.36, 2.1]} /><meshStandardMaterial color="#0d0f14" metalness={0.6} roughness={0.25} /></mesh>
      {!open && <mesh position={[0, 0.62, -0.1]}><boxGeometry args={[0.82, 0.3, 1.1]} /><meshStandardMaterial color="#1a222e" metalness={0.5} roughness={0.15} /></mesh>}
      {[[-0.42, 0.65], [0.42, 0.65], [-0.42, -0.65], [0.42, -0.65]].map(([wx, wz], i) => <mesh key={i} position={[wx, 0.16, wz]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.16, 0.16, 0.1, 14]} /><meshStandardMaterial color="#111" /></mesh>)}
      {[-0.3, 0.3].map((fx) => <mesh key={fx} position={[fx, 0.66, 0.95]}><cylinderGeometry args={[0.006, 0.006, 0.28, 4]} /><meshStandardMaterial color="#ccc" /></mesh>)}
      {[-0.3, 0.3].map((fx, i) => <mesh key={'f' + fx} position={[fx + 0.07, 0.75, 0.95]}><planeGeometry args={[0.14, 0.09]} /><meshStandardMaterial color={i ? '#ef4135' : '#0055a4'} side={THREE.DoubleSide} /></mesh>)}
    </group>
  );
}
/** La foule massée le long des Champs-Élysées : elle agite les bras. */
function Spectators({ count = 90 }: { count?: number }) {
  const bodies = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const ppl = useMemo(() => {
    const r = rnd(17);
    return Array.from({ length: count }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (2.35 + r() * 1.1), z: -14 + r() * 19, ph: r() * 6.28, h: 0.85 + r() * 0.25 }));
  }, [count]);
  useEffect(() => {
    const r = rnd(8);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      bodies.current?.setColorAt(i, c.set(CLOTHES[Math.floor(r() * CLOTHES.length)]));
      heads.current?.setColorAt(i, c.set(SKINS[Math.floor(r() * SKINS.length)]));
    }
    for (const m of [bodies.current, heads.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
  }, [count]);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    ppl.forEach((p, i) => {
      const hop = Math.max(0, Math.sin(t * 3 + p.ph)) * 0.05;
      m4.compose(v.set(p.x, 0.5 * p.h + hop, p.z), q.identity(), sc.set(1, p.h, 1));
      bodies.current?.setMatrixAt(i, m4);
      m4.compose(v.set(p.x, 1.0 * p.h + hop, p.z), q.identity(), sc.set(1, 1, 1));
      heads.current?.setMatrixAt(i, m4);
    });
    for (const m of [bodies.current, heads.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={bodies} args={[undefined, undefined, count]} frustumCulled={false}><capsuleGeometry args={[0.15, 0.5, 4, 8]} /><meshStandardMaterial roughness={0.85} /></instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, count]} frustumCulled={false}><sphereGeometry args={[0.11, 10, 8]} /><meshStandardMaterial roughness={0.7} /></instancedMesh>
    </group>
  );
}
function Avenue() {
  const trees = useMemo(() => Array.from({ length: 22 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * 4.2, z: 5 - Math.floor(i / 2) * 2.4 })), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -8]}><planeGeometry args={[4.4, 40]} /><meshStandardMaterial color="#6d6a66" roughness={0.95} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -8]}><planeGeometry args={[30, 40]} /><meshStandardMaterial color="#cfc6b3" roughness={0.95} /></mesh>
      {trees.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          <mesh position={[0, 0.8, 0]}><cylinderGeometry args={[0.07, 0.1, 1.6, 8]} /><meshStandardMaterial color="#5a4632" /></mesh>
          <mesh position={[0, 2.0, 0]}><sphereGeometry args={[0.85, 12, 10]} /><meshStandardMaterial color={i % 3 ? '#4f7a3a' : '#5c8a45'} roughness={0.9} /></mesh>
        </group>
      ))}
      {/* l'Arc de Triomphe, au bout de l'avenue */}
      <group position={[0, 0, -22]}>
        {[-1.9, 1.9].map((x) => <mesh key={x} position={[x, 2.4, 0]}><boxGeometry args={[1.6, 4.8, 1.8]} /><meshStandardMaterial color="#e7dcc3" roughness={0.9} /></mesh>)}
        <mesh position={[0, 5.4, 0]}><boxGeometry args={[5.4, 1.4, 1.9]} /><meshStandardMaterial color="#e1d5ba" roughness={0.9} /></mesh>
        <mesh position={[0, 6.25, 0]}><boxGeometry args={[5.6, 0.3, 2]} /><meshStandardMaterial color="#d6c9ac" /></mesh>
      </group>
      {Array.from({ length: 8 }, (_, i) => <Flag key={i} x={(i % 2 ? 1 : -1) * 2.25} z={2 - Math.floor(i / 2) * 4.5} kind="fr" />)}
    </group>
  );
}
export function ElyseeScene({ phase, me, meColor, other, otherColor = '#5b6b8a', open = true, focusY = 0.38, height = '100%' }: { phase: ElyseePhase; me: Avatar; meColor: string; other?: Avatar; otherColor?: string; open?: boolean; focusY?: number; height?: number | string }) {
  const cam = ELYSEE_CAM[phase];
  const guards = useMemo(() => Array.from({ length: 12 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * 1.35, z: -1.4 + Math.floor(i / 2) * 0.95 })), []);
  return (
    <div style={{ height, overflow: 'hidden', background: DAY_SKY }}>
      <Canvas camera={{ position: cam.pos, fov: 44 }} dpr={[1, 1.75]}>
        <DayLights />
        <SceneCamera key={phase} pos={cam.pos} look={cam.look} focusY={focusY} orbit={cam.orbit} />
        {phase === 'champs' ? (
          <>
            <Avenue />
            <Spectators />
            <Car x={0} z={0.4} open={open} />
            {open ? <group position={[0, 0.5, 0.25]}><Walker a={me} color={meColor} scale={0.3} talking /></group> : null}
          </>
        ) : (
          <>
            <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[30, 22]} /><meshStandardMaterial color="#d8cdb3" roughness={0.95} /></mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 1]}><planeGeometry args={[1.15, 6.4]} /><meshStandardMaterial color="#9b111e" roughness={0.8} /></mesh>
            <Facade />
            {guards.map((g, i) => <Guard key={i} x={g.x} z={g.z} yaw={g.x > 0 ? -Math.PI / 2 : Math.PI / 2} />)}
            {phase === 'arrivee' && (
              <>
                <Car x={2.7} z={3.9} yaw={0.35} />
                <Walker a={me} color={meColor} z={3.1} yaw={Math.PI} scale={0.34} />
                {other && <group position={[0, 0.45, -2.25]}><Walker a={other} color={otherColor} scale={0.34} talking /></group>}
              </>
            )}
            {phase === 'depart' && (
              <>
                <Car x={3.9} z={0.6} yaw={-0.25} />
                {other && <Walker a={other} color={otherColor} x={3.1} z={1.2} yaw={0.9} scale={0.34} />}
                <Walker a={me} color={meColor} x={2.3} z={1.5} yaw={0.4} scale={0.34} talking />
              </>
            )}
            {phase === 'cour' && <group position={[0, 0.45, -2.3]}><Walker a={me} color={meColor} scale={0.34} talking /></group>}
            {phase === 'parc' && <Walker a={me} color={meColor} x={0} z={0.4} yaw={Math.PI / 2} scale={0.34} />}
          </>
        )}
      </Canvas>
    </div>
  );
}

// ---------------------------------------------------------------- le salon Murat : le Conseil des ministres
export interface ConseilSeat { a: Avatar; color: string; name: string }
export function ConseilScene({ me, meColor, pm, ministers, speaking, height = 260 }: { me: Avatar; meColor: string; pm?: ConseilSeat; ministers: ConseilSeat[]; speaking?: number | 'me' | 'pm' | null; height?: number | string }) {
  // côté fenêtre (face à la caméra) : toi au centre ; côté caméra (de dos) : le Premier ministre en face de toi
  const far = [-2.3, -1.15, 1.15, 2.3];
  const near = [-1.9, -0.95, 0.95, 1.9];
  const seats = ministers.slice(0, 8).map((m, i) => (i < 4 ? { ...m, x: far[i], z: -1.05, yaw: 0, i } : { ...m, x: near[i - 4], z: 1.05, yaw: Math.PI, i }));
  return (
    <div style={{ height, overflow: 'hidden', background: '#2a2018' }}>
      <Canvas camera={{ position: [0, 2.3, 3.6], fov: 42 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.55} color="#fff1dc" />
        <pointLight position={[0, 3.2, 0]} intensity={18} distance={9} color="#ffe2b0" />
        <directionalLight position={[-4, 4, 3]} intensity={0.5} color="#ffe9c9" />
        <SceneCamera pos={[0, 2.25, 3.55]} look={[0, 1.0, -0.45]} orbit={0.3} />
        {/* les murs crème et or, les tapisseries, le parquet */}
        <mesh position={[0, 2, -2.6]}><planeGeometry args={[12, 4.4]} /><meshStandardMaterial color="#efe4cc" roughness={0.9} /></mesh>
        {[-3.2, 0, 3.2].map((x) => <mesh key={x} position={[x, 2.1, -2.58]}><planeGeometry args={[1.8, 2.2]} /><meshStandardMaterial color="#8a1c2b" roughness={0.8} /></mesh>)}
        <mesh position={[0, 3.6, -2.55]}><boxGeometry args={[12, 0.12, 0.08]} /><meshStandardMaterial color="#c9a24a" metalness={0.7} roughness={0.35} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[14, 10]} /><meshStandardMaterial color="#6e4528" roughness={0.75} /></mesh>
        {/* le lustre */}
        <mesh position={[0, 3.3, 0]}><sphereGeometry args={[0.32, 16, 12]} /><meshStandardMaterial color="#fff4d6" emissive="#ffd890" emissiveIntensity={0.9} /></mesh>
        {/* la grande table ovale */}
        <mesh position={[0, 0.72, 0]} scale={[3.3, 1, 1.25]}><cylinderGeometry args={[1, 1, 0.08, 40]} /><meshStandardMaterial color="#3b2416" roughness={0.4} metalness={0.1} /></mesh>
        <mesh position={[0, 0.765, 0]} scale={[3.1, 1, 1.12]}><cylinderGeometry args={[1, 1, 0.01, 40]} /><meshStandardMaterial color="#2f4a3a" roughness={0.8} /></mesh>
        <mesh position={[0, 0.36, 0]} scale={[2.6, 1, 0.8]}><cylinderGeometry args={[1, 1, 0.7, 24]} /><meshStandardMaterial color="#2e1c11" roughness={0.6} /></mesh>
        {/* les dossiers sur la table */}
        {[-2.3, -1.15, 0, 1.15, 2.3].map((x) => <mesh key={x} position={[x, 0.78, -0.62]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.28, 0.36]} /><meshStandardMaterial color="#f5f0e6" /></mesh>)}
        <group position={[0, 1.08, -1.05]} scale={0.5}><Bust a={me} color={meColor} sway={0.1} talking={speaking === 'me'} /></group>
        {pm && <group position={[0, 1.08, 1.05]} scale={0.5}><Bust a={pm.a} color={pm.color} yaw={Math.PI} sway={0.1} talking={speaking === 'pm'} /></group>}
        {seats.map((m) => <group key={m.i} position={[m.x, 1.08, m.z]} scale={0.46}><Bust a={m.a} color={m.color} yaw={m.yaw + (m.z < 0 ? -m.x * 0.12 : m.x * 0.12)} sway={0.12} x={m.x} talking={speaking === m.i} /></group>)}
      </Canvas>
    </div>
  );
}
