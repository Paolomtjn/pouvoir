// Avatar 3D : buste stylisé avec vraies coiffures, lunettes, barbes et tenues.
import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Avatar } from '../../engine/types';
import { normAvatar } from '../../engine/style';
import { HAIR_COLORS, SKIN_TONES, OUTFIT_BY_ID, TIE_COLORS } from '../../data/style';

const M = ({ color, rough = 0.7, metal = 0, flat = false, opacity }: { color: string; rough?: number; metal?: number; flat?: boolean; opacity?: number }) => (
  <meshStandardMaterial color={color} roughness={rough} metalness={metal} flatShading={flat} transparent={opacity !== undefined} opacity={opacity ?? 1} side={THREE.DoubleSide} />
);

const HEAD_Y = 0.62;
const HR = 0.36; // rayon de la tête

function Hair({ style, color }: { style: string; color: string }) {
  // calotte inclinée vers l'arrière : la ligne des cheveux reste au-dessus du front, l'arrière descend sur la nuque
  const cap = (scale: [number, number, number], theta = 0.5, y = 0.02, z = -0.01) => (
    <mesh position={[0, HEAD_Y + y, z]} scale={scale} rotation={[-0.55, 0, 0]}>
      <sphereGeometry args={[HR * 1.06, 32, 16, 0, Math.PI * 2, 0, Math.PI * theta * 0.92]} />
      <M color={color} rough={0.9} />
    </mesh>
  );
  const back = (h: number, w = 1.02) => (
    <mesh position={[0, HEAD_Y - h / 2 + 0.06, -0.03]} scale={[w, 1, 0.95]}>
      <cylinderGeometry args={[HR * 1.07, HR * 1.12, h, 32, 1, true, Math.PI * 0.62, Math.PI * 1.76]} />
      <M color={color} rough={0.9} />
    </mesh>
  );
  switch (style) {
    case 'chauve':
      return null;
    case 'degarni':
      return (
        <mesh position={[0, HEAD_Y + 0.02, -0.02]}>
          <sphereGeometry args={[HR * 1.04, 32, 12, Math.PI * 0.75, Math.PI * 1.5, Math.PI * 0.3, Math.PI * 0.28]} />
          <M color={color} rough={0.95} />
        </mesh>
      );
    case 'rase':
      return (
        <mesh position={[0, HEAD_Y + 0.01, -0.005]} rotation={[-0.5, 0, 0]}>
          <sphereGeometry args={[HR * 1.015, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.46]} />
          <M color={color} rough={1} opacity={0.55} />
        </mesh>
      );
    case 'degrade':
      return (
        <group>
          {cap([0.97, 0.85, 1], 0.42, 0.04)}
          <mesh position={[0, HEAD_Y, -0.005]}>
            <sphereGeometry args={[HR * 1.015, 32, 16, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.25]} />
            <M color={color} rough={1} opacity={0.5} />
          </mesh>
        </group>
      );
    case 'raie':
      return (
        <group>
          {cap([1, 0.92, 1.02], 0.5)}
          <mesh position={[0.1, HEAD_Y + 0.3, 0.08]} rotation={[0.4, 0, -0.5]} scale={[1.4, 0.45, 0.9]}>
            <sphereGeometry args={[0.14, 16, 10]} />
            <M color={color} rough={0.9} />
          </mesh>
        </group>
      );
    case 'boucles':
      return (
        <group>
          {cap([1.05, 0.95, 1.05], 0.5)}
          {Array.from({ length: 18 }, (_, i) => {
            const a = (i / 18) * Math.PI * 2;
            const r = 0.3;
            return (
              <mesh key={i} position={[Math.cos(a) * r, HEAD_Y + 0.26 + (i % 3) * 0.03, Math.sin(a) * r - 0.02]}>
                <sphereGeometry args={[0.075, 10, 8]} />
                <M color={color} rough={0.95} />
              </mesh>
            );
          })}
        </group>
      );
    case 'afro':
      return (
        <mesh position={[0, HEAD_Y + 0.16, -0.05]} scale={[1.25, 1.05, 1.15]}>
          <sphereGeometry args={[HR * 1.15, 24, 18]} />
          <M color={color} rough={1} />
        </mesh>
      );
    case 'carre':
      return (
        <group>
          {cap([1.04, 0.95, 1.05], 0.5)}
          {back(0.42, 1.06)}
        </group>
      );
    case 'mi_long':
      return (
        <group>
          {cap([1.04, 0.96, 1.05], 0.5)}
          {back(0.55, 1.06)}
        </group>
      );
    case 'long':
      return (
        <group>
          {cap([1.05, 0.97, 1.06], 0.5)}
          {back(0.85, 1.1)}
        </group>
      );
    case 'chignon':
      return (
        <group>
          {cap([1.02, 0.94, 1.03], 0.5)}
          <mesh position={[0, HEAD_Y + 0.22, -0.32]}>
            <sphereGeometry args={[0.13, 16, 12]} />
            <M color={color} rough={0.9} />
          </mesh>
        </group>
      );
    case 'queue':
      return (
        <group>
          {cap([1.02, 0.94, 1.03], 0.5)}
          <mesh position={[0, HEAD_Y - 0.05, -0.38]} rotation={[0.35, 0, 0]}>
            <capsuleGeometry args={[0.07, 0.4, 6, 12]} />
            <M color={color} rough={0.9} />
          </mesh>
        </group>
      );
    default:
      return cap([1, 0.9, 1.02], 0.48);
  }
}

function Glasses({ style }: { style: string }) {
  if (style === 'aucune') return null;
  const thick = style === 'epaisses' || style === 'solaires';
  const color = style === 'fines' || style === 'rondes' ? '#b8b8c0' : '#111';
  const r = style === 'rondes' ? 0.085 : 0.078;
  const segs = style === 'epaisses' || style === 'solaires' ? 4 : 28;
  const tube = thick ? 0.016 : 0.007;
  const y = HEAD_Y + 0.04;
  const z = HR * 1.04;
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.115, y, z]}>
          <mesh rotation={[0, 0, segs === 4 ? Math.PI / 4 : 0]} scale={segs === 4 ? [1.15, 0.85, 1] : [1, 1, 1]}>
            <torusGeometry args={[r, tube, 8, segs]} />
            <M color={color} metal={style === 'fines' ? 0.8 : 0.1} rough={0.35} />
          </mesh>
          <mesh>
            <circleGeometry args={[r * 0.97, 24]} />
            <M color={style === 'solaires' ? '#101418' : '#cfe3ff'} rough={0.1} opacity={style === 'solaires' ? 0.92 : 0.18} />
          </mesh>
          <mesh position={[s * 0.085, 0.01, -0.15]} rotation={[0, s * 0.18, 0]}>
            <boxGeometry args={[0.01, 0.012, 0.3]} />
            <M color={color} metal={0.5} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, y + 0.01, z + 0.005]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[tube * 0.8, tube * 0.8, 0.06, 8]} />
        <M color={color} metal={0.5} />
      </mesh>
    </group>
  );
}

function Beard({ style, color }: { style: string; color: string }) {
  if (style === 'aucune') return null;
  if (style === 'moustache')
    return (
      <mesh position={[0, HEAD_Y - 0.115, HR * 0.9]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.022, 0.1, 4, 8]} />
        <M color={color} rough={0.95} />
      </mesh>
    );
  if (style === 'bouc')
    return (
      <group>
        <mesh position={[0, HEAD_Y - 0.25, HR * 0.72]} scale={[0.8, 1.1, 0.7]}>
          <sphereGeometry args={[0.07, 12, 10]} />
          <M color={color} rough={0.95} />
        </mesh>
        <mesh position={[0, HEAD_Y - 0.115, HR * 0.9]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.018, 0.08, 4, 8]} />
          <M color={color} rough={0.95} />
        </mesh>
      </group>
    );
  return (
    <group>
      <mesh position={[0, HEAD_Y - 0.02, 0.01]} scale={[0.95, 1.08, 1]}>
        <sphereGeometry args={[HR * 1.03, 32, 16, -Math.PI * 0.05, Math.PI * 1.1, Math.PI * 0.68, Math.PI * 0.22]} />
        <M color={color} rough={1} opacity={style === 'courte' ? 0.9 : 1} />
      </mesh>
      <mesh position={[0, HEAD_Y - 0.115, HR * 0.93]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.02, 0.1, 4, 8]} />
        <M color={color} rough={0.95} />
      </mesh>
      {style === 'longue' && (
        <mesh position={[0, HEAD_Y - 0.36, HR * 0.55]} rotation={[0.2, 0, Math.PI]}>
          <coneGeometry args={[0.16, 0.26, 16]} />
          <M color={color} rough={1} />
        </mesh>
      )}
    </group>
  );
}

function Head({ skin }: { skin: string }) {
  return (
    <group>
      <mesh position={[0, HEAD_Y, 0]} scale={[0.92, 1.08, 0.98]}>
        <sphereGeometry args={[HR, 40, 32]} />
        <M color={skin} rough={0.75} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * HR * 0.9, HEAD_Y + 0.0, -0.02]} scale={[0.5, 1, 0.8]}>
            <sphereGeometry args={[0.065, 12, 10]} />
            <M color={skin} />
          </mesh>
          <mesh position={[s * 0.115, HEAD_Y + 0.04, HR * 0.86]}>
            <sphereGeometry args={[0.038, 16, 12]} />
            <M color="#f4f4f4" rough={0.3} />
          </mesh>
          <mesh position={[s * 0.115, HEAD_Y + 0.04, HR * 0.86 + 0.026]}>
            <sphereGeometry args={[0.018, 12, 10]} />
            <M color="#2a1d14" rough={0.2} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, HEAD_Y - 0.03, HR * 0.95]} rotation={[0.3, 0, 0]}>
        <coneGeometry args={[0.035, 0.09, 12]} />
        <M color={skin} />
      </mesh>
      <mesh position={[0, HEAD_Y - 0.15, HR * 0.86]} rotation={[0.1, 0, 0]}>
        <torusGeometry args={[0.045, 0.008, 6, 16, Math.PI]} />
        <M color="#8a4a3a" />
      </mesh>
      <mesh position={[0, HEAD_Y - 0.36, 0]}>
        <cylinderGeometry args={[0.12, 0.14, 0.22, 20]} />
        <M color={skin} />
      </mesh>
    </group>
  );
}

function Torso({ a, color, partyColor }: { a: Avatar; color: string; partyColor: string }) {
  const o = OUTFIT_BY_ID[a.outfit!] ?? OUTFIT_BY_ID.costume;
  const shirt = o.id === 'tailleur' ? '#f2efe9' : o.id === 'doudoune' ? '#a9c4e0' : '#f1f3f6';
  const tieColor = (a.tie ?? -1) >= 0 ? TIE_COLORS[(a.tie ?? 0) % TIE_COLORS.length] : null;
  const body = (c: string) => (
    <group>
      <mesh position={[0, -0.2, 0]} scale={[1, 1, 0.62]}>
        <cylinderGeometry args={[0.46, 0.6, 0.85, 32]} />
        <M color={c} rough={0.75} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.43, 0.16, 0]} scale={[1, 0.7, 0.75]}>
          <sphereGeometry args={[0.17, 20, 14]} />
          <M color={c} rough={0.75} />
        </mesh>
      ))}
    </group>
  );
  const vneck = (depth = 0.36) => (
    <mesh position={[0, 0.14 - depth / 2 + 0.02, 0.29]} rotation={[0.08, 0, Math.PI]}>
      <coneGeometry args={[0.14, depth, 3]} />
      <M color={shirt} rough={0.6} />
    </mesh>
  );
  const lapels = (c: string) =>
    [-1, 1].map((s) => (
      <mesh key={s} position={[s * 0.1, 0.0, 0.305]} rotation={[0.08, 0, s * 0.35]}>
        <boxGeometry args={[0.07, 0.34, 0.015]} />
        <M color={new THREE.Color(c).multiplyScalar(0.8).getStyle()} rough={0.6} />
      </mesh>
    ));
  const pin = () => {
    if (!a.pin || a.pin === 'aucun') return null;
    const pos: [number, number, number] = [0.2, 0.02, 0.32];
    if (a.pin === 'europe')
      return (
        <mesh position={pos}>
          <cylinderGeometry args={[0.025, 0.025, 0.01, 16]} />
          <M color="#1f3a9f" metal={0.4} />
        </mesh>
      );
    if (a.pin === 'parti')
      return (
        <mesh position={pos} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.01, 16]} />
          <M color={partyColor} metal={0.4} />
        </mesh>
      );
    return (
      <group position={pos}>
        {['#1f3a9f', '#f4f4f4', '#d23b3b'].map((c, i) => (
          <mesh key={i} position={[(i - 1) * 0.016, 0, 0]}>
            <boxGeometry args={[0.016, 0.04, 0.01]} />
            <M color={c} />
          </mesh>
        ))}
      </group>
    );
  };
  switch (o.id) {
    case 'col_roule':
      return (
        <group>
          {body(color)}
          <mesh position={[0, 0.27, 0]}>
            <torusGeometry args={[0.15, 0.06, 12, 24]} />
            <M color={color} rough={0.9} />
          </mesh>
          <mesh position={[0, 0.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.16, 0.18, 0.1, 24, 1, true]} />
            <M color={color} rough={0.9} />
          </mesh>
        </group>
      );
    case 'streetwear':
      return (
        <group>
          {body(color)}
          <mesh position={[0, 0.3, -0.2]} rotation={[-0.25, 0, 0]} scale={[1.25, 0.85, 0.75]}>
            <sphereGeometry args={[0.22, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <M color={color} rough={0.9} />
          </mesh>
          <mesh position={[0, 0.22, 0.02]} rotation={[Math.PI / 2 - 0.1, 0, 0]}>
            <torusGeometry args={[0.17, 0.05, 10, 28]} />
            <M color={new THREE.Color(color).multiplyScalar(0.85).getStyle()} rough={0.9} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.05, 0.05, 0.29]}>
              <cylinderGeometry args={[0.006, 0.006, 0.22, 6]} />
              <M color="#f1f1f1" />
            </mesh>
          ))}
          <mesh position={[0, -0.32, 0.31]} rotation={[0.12, 0, 0]}>
            <boxGeometry args={[0.36, 0.14, 0.02]} />
            <M color={new THREE.Color(color).multiplyScalar(0.8).getStyle()} />
          </mesh>
        </group>
      );
    case 'doudoune':
      return (
        <group>
          {body(shirt)}
          {[0.05, -0.08, -0.21, -0.34].map((y, i) => (
            <mesh key={i} position={[0, y, 0]} scale={[1.02 + i * 0.03, 1, 0.66]}>
              <torusGeometry args={[0.47 + i * 0.03, 0.055, 10, 32]} />
              <M color={color} rough={0.35} />
            </mesh>
          ))}
          {vneck(0.25)}
        </group>
      );
    case 'bleu_travail':
    case 'terrain':
    case 'martial':
      return (
        <group>
          {body(color)}
          <mesh position={[0, 0.23, 0.0]} rotation={[Math.PI / 2 - 0.15, 0, 0]}>
            <torusGeometry args={[0.18, 0.045, 10, 28]} />
            <M color={new THREE.Color(color).multiplyScalar(0.85).getStyle()} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.18, -0.12, 0.315]} rotation={[0.1, 0, 0]}>
              <boxGeometry args={[0.13, 0.11, 0.02]} />
              <M color={new THREE.Color(color).multiplyScalar(0.8).getStyle()} />
            </mesh>
          ))}
          <mesh position={[0, -0.15, 0.32]}>
            <boxGeometry args={[0.012, 0.6, 0.012]} />
            <M color="#c9c9c9" metal={0.7} />
          </mesh>
          {o.id === 'martial' &&
            [-1, 1].map((s) => (
              <mesh key={'e' + s} position={[s * 0.42, 0.27, 0]}>
                <boxGeometry args={[0.2, 0.025, 0.12]} />
                <M color="#c9a227" metal={0.6} rough={0.3} />
              </mesh>
            ))}
          {o.id === 'terrain' && (
            <mesh position={[0, 0.3, -0.2]} rotation={[-0.2, 0, 0]} scale={[1.1, 0.7, 0.6]}>
              <sphereGeometry args={[0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <M color={color} rough={0.9} />
            </mesh>
          )}
        </group>
      );
    case 'veste_jean':
      return (
        <group>
          {body(color)}
          <mesh position={[0, 0.0, 0.295]} rotation={[0.08, 0, 0]}>
            <boxGeometry args={[0.2, 0.42, 0.01]} />
            <M color="#e8e8e8" />
          </mesh>
          {lapels(color)}
          {pin()}
        </group>
      );
    default: {
      // costume, costume ouvert, tailleur
      return (
        <group>
          {body(color)}
          {vneck(o.id === 'costume' ? 0.42 : 0.3)}
          {lapels(color)}
          {o.id === 'costume' && tieColor && (
            <group>
              <mesh position={[0, 0.15, 0.33]}>
                <boxGeometry args={[0.055, 0.05, 0.03]} />
                <M color={tieColor} rough={0.5} />
              </mesh>
              <mesh position={[0, -0.03, 0.325]} rotation={[0.08, 0, Math.PI]}>
                <coneGeometry args={[0.048, 0.32, 4]} />
                <M color={tieColor} rough={0.5} />
              </mesh>
            </group>
          )}
          {o.id !== 'costume' &&
            [-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.06, 0.15, 0.3]} rotation={[0, 0, s * 0.7]}>
                <boxGeometry args={[0.07, 0.03, 0.01]} />
                <M color={shirt} />
              </mesh>
            ))}
          {[0, 1].map((i) => (
            <mesh key={i} position={[0.0, -0.24 - i * 0.12, 0.33]}>
              <sphereGeometry args={[0.012, 8, 8]} />
              <M color="#222" />
            </mesh>
          ))}
          {pin()}
        </group>
      );
    }
  }
}

function Bust({ a, color, yaw = 0, sway = 0.4, x = 0, talking = false }: { a: Avatar; color: string; yaw?: number; sway?: number; x?: number; talking?: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (g.current) {
      g.current.rotation.y = yaw + Math.sin(t * 0.5 + x) * sway + (talking ? Math.sin(t * 6) * 0.04 : 0);
      g.current.position.y = -0.25 + (talking ? Math.abs(Math.sin(t * 5)) * 0.015 : 0);
    }
  });
  const n = normAvatar(a);
  const o = OUTFIT_BY_ID[n.outfit!] ?? OUTFIT_BY_ID.costume;
  const skin = SKIN_TONES[n.skin % SKIN_TONES.length];
  const hair = HAIR_COLORS[n.hairColor % HAIR_COLORS.length];
  const cloth = o.colors[n.suit % o.colors.length];
  return (
    <group ref={g} position={[x, -0.25, 0]}>
      <Torso a={n} color={cloth} partyColor={color} />
      <Head skin={skin} />
      <Hair style={n.hairStyle!} color={hair} />
      <Beard style={n.beardStyle!} color={hair} />
      <Glasses style={n.glassesStyle!} />
    </group>
  );
}

export default function Avatar3D({ a, color = '#d4af37', height = 260 }: { a: Avatar; color?: string; height?: number }) {
  return (
    <div style={{ height, borderRadius: 12, overflow: 'hidden', background: `radial-gradient(circle at 50% 35%, ${color}55, #070b14 72%)` }}>
      <Canvas camera={{ position: [0, 0.18, 2.75], fov: 36 }} dpr={[1, 2]}>
        <ambientLight intensity={0.55} />
        <directionalLight position={[2, 3, 3]} intensity={1.7} />
        <directionalLight position={[-3, 1, -2]} intensity={0.7} color={color} />
        <pointLight position={[0, 1.5, 2]} intensity={2} distance={6} />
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
        <ambientLight intensity={0.45} />
        <spotLight position={[-2.2, 3.5, 2.5]} angle={0.5} penumbra={0.6} intensity={speaking === 'a' ? 60 : 25} color="#ffffff" />
        <spotLight position={[2.2, 3.5, 2.5]} angle={0.5} penumbra={0.6} intensity={speaking === 'b' ? 60 : 25} color="#ffffff" />
        <directionalLight position={[0, 2, -3]} intensity={0.8} color="#60a5fa" />
        {/* sol brillant et écran du fond */}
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
        {/* les deux pupitres */}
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
