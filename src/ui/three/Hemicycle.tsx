import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { visible } from '../components';

export type Vote = 'pour' | 'contre' | 'abst';
const VOTE_COLOR: Record<Vote, string> = { pour: '#22c55e', contre: '#ef4444', abst: '#9ca3af' };

/** Positions des sièges en demi-cercle, triées de gauche à droite. */
function layout(total: number) {
  const rows = total > 450 ? 11 : total > 250 ? 9 : total > 120 ? 7 : 5;
  const r0 = 2.2;
  const dr = 0.36;
  const radii = Array.from({ length: rows }, (_, i) => r0 + i * dr);
  const sum = radii.reduce((a, b) => a + b, 0);
  const counts = radii.map((r) => Math.floor((total * r) / sum));
  let rest = total - counts.reduce((a, b) => a + b, 0);
  for (let i = rows - 1; rest > 0; i = (i - 1 + rows) % rows, rest--) counts[i]++;
  const seats: { x: number; z: number; y: number; a: number; row: number }[] = [];
  radii.forEach((r, ri) => {
    const n = counts[ri];
    for (let k = 0; k < n; k++) {
      const a = Math.PI - (Math.PI * (k + 0.5)) / n; // de gauche (pi) à droite (0)
      seats.push({ x: Math.cos(a) * r, z: -Math.sin(a) * r, y: ri * 0.12, a, row: ri });
    }
  });
  seats.sort((p, q) => q.a - p.a || p.row - q.row);
  return seats;
}

function Seats({ groups, votes, revealKey }: { groups: { color: string; seats: number }[]; votes?: Vote[]; revealKey?: number }) {
  const total = groups.reduce((a, g) => a + g.seats, 0);
  const seats = useMemo(() => layout(total), [total]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const baseColors = useMemo(() => {
    const arr: string[] = [];
    for (const g of groups) {
      const col = visible(g.color);
      for (let i = 0; i < g.seats; i++) arr.push(col);
    }
    return arr;
  }, [groups]);
  const start = useRef(0);
  useEffect(() => {
    start.current = performance.now();
  }, [revealKey, votes]);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    seats.forEach((p, i) => {
      o.position.set(p.x, p.y + 0.08, p.z);
      o.rotation.y = p.a - Math.PI / 2;
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, new THREE.Color(baseColors[i] ?? '#444'));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [seats, baseColors]);
  const c = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    const m = ref.current;
    if (!m || !votes) return;
    const t = (performance.now() - start.current) / 2600;
    const shown = Math.min(seats.length, Math.floor(t * seats.length));
    for (let i = 0; i < seats.length; i++) {
      if (i < shown) c.set(VOTE_COLOR[votes[i] ?? 'abst']);
      else c.set(baseColors[i] ?? '#444').multiplyScalar(0.35);
      m.setColorAt(i, c);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, seats.length]} key={seats.length}>
      <boxGeometry args={[0.13, 0.13, 0.13]} />
      <meshStandardMaterial roughness={0.5} metalness={0.1} />
    </instancedMesh>
  );
}

export default function Hemicycle({ groups, votes, revealKey }: { groups: { color: string; seats: number }[]; votes?: Vote[]; revealKey?: number }) {
  return (
    <Canvas className="canvas3d" camera={{ position: [0, 6.2, 5.6], fov: 42 }} dpr={[1, 2]}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 6, 4]} intensity={1.3} />
      <pointLight position={[0, 3, 1]} intensity={8} color="#ffd27a" distance={10} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -1.2]}>
        <circleGeometry args={[6.4, 64, 0, Math.PI]} />
        <meshStandardMaterial color="#3a1420" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]}>
        <planeGeometry args={[16, 10]} />
        <meshStandardMaterial color="#0b1222" />
      </mesh>
      <mesh position={[0, 0.35, 0.6]}>
        <boxGeometry args={[1.6, 0.7, 0.5]} />
        <meshStandardMaterial color="#6b4a2a" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.9, 0.95]}>
        <boxGeometry args={[0.9, 0.5, 0.3]} />
        <meshStandardMaterial color="#7d5a35" roughness={0.6} />
      </mesh>
      <Seats groups={groups} votes={votes} revealKey={revealKey} />
      <OrbitControls enablePan={false} minDistance={3} maxDistance={9} maxPolarAngle={1.35} target={[0, 0, -1.6]} />
    </Canvas>
  );
}
