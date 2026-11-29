import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Avatar } from '../../engine/types';
import { HAIRS, SKINS, SUITS } from '../components';

function Bust({ a, tie }: { a: Avatar; tie: string }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (g.current) g.current.rotation.y = Math.sin(clock.getElapsedTime() * 0.6) * 0.45;
  });
  const skin = SKINS[a.skin % SKINS.length];
  const hair = HAIRS[a.hairColor % HAIRS.length];
  const suit = SUITS[a.suit % SUITS.length];
  const longHair = a.hair >= 4;
  const headScale: [number, number, number] = a.face === 1 ? [1.06, 1, 1] : a.face === 2 ? [0.92, 1.05, 0.95] : [1, 1, 1];
  return (
    <group ref={g} position={[0, -0.35, 0]}>
      {/* buste */}
      <mesh position={[0, -0.95, 0]}>
        <cylinderGeometry args={[0.55, 0.85, 1.1, 7]} />
        <meshStandardMaterial color={suit} flatShading roughness={0.7} />
      </mesh>
      <mesh position={[0, -0.55, 0.36]} rotation={[0.25, 0, 0]}>
        <coneGeometry args={[0.18, 0.5, 3]} />
        <meshStandardMaterial color="#e8ecf2" flatShading />
      </mesh>
      <mesh position={[0, -0.62, 0.43]} rotation={[0.25, 0, Math.PI]}>
        <coneGeometry args={[0.06, 0.38, 3]} />
        <meshStandardMaterial color={tie} flatShading />
      </mesh>
      {/* cou */}
      <mesh position={[0, -0.28, 0]}>
        <cylinderGeometry args={[0.16, 0.19, 0.3, 6]} />
        <meshStandardMaterial color={skin} flatShading />
      </mesh>
      {/* tête */}
      <mesh position={[0, 0.18, 0]} scale={headScale}>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshStandardMaterial color={skin} flatShading roughness={0.8} />
      </mesh>
      <mesh position={[-0.14, 0.22, 0.36]}>
        <sphereGeometry args={[0.04, 6, 6]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <mesh position={[0.14, 0.22, 0.36]}>
        <sphereGeometry args={[0.04, 6, 6]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <mesh position={[0, 0.12, 0.41]} rotation={[0.3, 0, 0]}>
        <coneGeometry args={[0.05, 0.14, 4]} />
        <meshStandardMaterial color={skin} flatShading />
      </mesh>
      {a.glasses && (
        <mesh position={[0, 0.22, 0.38]}>
          <torusGeometry args={[0.2, 0.012, 4, 12, Math.PI]} />
          <meshStandardMaterial color="#111" />
        </mesh>
      )}
      {a.beard && (
        <mesh position={[0, 0.0, 0.18]} scale={[1, 0.7, 0.8]}>
          <icosahedronGeometry args={[0.34, 0]} />
          <meshStandardMaterial color={hair} flatShading />
        </mesh>
      )}
      {/* cheveux */}
      {a.hair !== 2 && (
        <mesh position={[0, 0.34, -0.04]} scale={[1.05, a.hair === 3 ? 0.9 : 0.75, 1.08]}>
          <sphereGeometry args={[0.44, 7, 5, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={hair} flatShading roughness={0.9} />
        </mesh>
      )}
      {longHair && (
        <mesh position={[0, -0.05, -0.16]} scale={[1.1, 1.3, 0.8]}>
          <cylinderGeometry args={[0.4, 0.46, 0.6, 7, 1, true]} />
          <meshStandardMaterial color={hair} flatShading side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

export default function Avatar3D({ a, color = '#d4af37', height = 260 }: { a: Avatar; color?: string; height?: number }) {
  return (
    <div style={{ height, borderRadius: 12, overflow: 'hidden', background: `radial-gradient(circle at 50% 35%, ${color}55, #070b14 70%)` }}>
      <Canvas camera={{ position: [0, 0.1, 2.6], fov: 40 }} dpr={[1, 2]}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[2, 3, 3]} intensity={1.6} />
        <directionalLight position={[-3, 1, -2]} intensity={0.6} color={color} />
        <Bust a={a} tie={color} />
      </Canvas>
    </div>
  );
}
