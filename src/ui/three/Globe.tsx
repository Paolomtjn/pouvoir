import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { feature } from 'topojson-client';
import { geoContains, geoEquirectangular, geoGraticule10, geoPath, geoCentroid } from 'd3-geo';
import world from 'world-atlas/countries-110m.json';

type Feat = { id: string; geo: any; centroid: [number, number] };

let FEATS: Feat[] | null = null;
export function features(): Feat[] {
  if (FEATS) return FEATS;
  const fc: any = feature(world as any, (world as any).objects.countries);
  FEATS = fc.features.map((f: any) => ({ id: f.id ?? f.properties.name, geo: f, centroid: geoCentroid(f) as [number, number] }));
  return FEATS!;
}
export function centroidOf(id: string): [number, number] | undefined {
  return features().find((f) => f.id === id)?.centroid;
}

function lonLatToVec(lon: number, lat: number, r = 1) {
  const la = (lat * Math.PI) / 180;
  const lo = (lon * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(la) * Math.cos(lo) * r, Math.sin(la) * r, -Math.cos(la) * Math.sin(lo) * r);
}

const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
const TW = touch ? 2048 : 4096;
const TH = TW / 2;

function useGlobeTexture(colorOf: (id: string) => string, selected?: string, key?: string) {
  const canvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = TW;
    c.height = TH;
    return c;
  }, []);
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [canvas]);
  useEffect(() => {
    const ctx = canvas.getContext('2d')!;
    const proj = geoEquirectangular().scale(TW / (2 * Math.PI)).translate([TW / 2, TH / 2]);
    const path = geoPath(proj, ctx);
    const g = ctx.createLinearGradient(0, 0, 0, TH);
    g.addColorStop(0, '#061224');
    g.addColorStop(0.5, '#0b2040');
    g.addColorStop(1, '#061224');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, TW, TH);
    ctx.beginPath();
    path(geoGraticule10());
    ctx.strokeStyle = 'rgba(120,160,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (const f of features()) {
      ctx.beginPath();
      path(f.geo);
      ctx.fillStyle = colorOf(f.id);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,230,255,0.35)';
      ctx.lineWidth = TW / 4096 * 1.3;
      ctx.stroke();
    }
    if (selected) {
      const f = features().find((x) => x.id === selected);
      if (f) {
        ctx.beginPath();
        path(f.geo);
        ctx.strokeStyle = '#f0d27a';
        ctx.lineWidth = TW / 4096 * 5;
        ctx.stroke();
      }
    }
    tex.needsUpdate = true;
  }, [canvas, tex, colorOf, selected, key]);
  return tex;
}

const atmoVert = `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const atmoFrag = `varying vec3 vN; void main(){ float i = pow(0.72 - dot(vN, vec3(0.0,0.0,1.0)), 3.0); gl_FragColor = vec4(0.32,0.55,1.0,1.0) * i; }`;

function Markers({ markers }: { markers: { lon: number; lat: number; color: string }[] }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    group.current?.children.forEach((m, i) => {
      const k = 1 + 0.45 * Math.sin(t * 3 + i);
      m.scale.setScalar(k);
    });
  });
  return (
    <group ref={group}>
      {markers.map((m, i) => (
        <mesh key={i} position={lonLatToVec(m.lon, m.lat, 1.012)}>
          <sphereGeometry args={[0.012, 10, 10]} />
          <meshBasicMaterial color={m.color} />
        </mesh>
      ))}
    </group>
  );
}

function CameraFocus({ focus }: { focus?: [number, number] }) {
  const { camera } = useThree();
  const target = useRef<THREE.Vector3 | null>(null);
  useEffect(() => {
    if (focus) target.current = lonLatToVec(focus[0], Math.max(-60, Math.min(70, focus[1])), camera.position.length());
  }, [focus, camera]);
  useFrame(() => {
    if (!target.current) return;
    const len = camera.position.length();
    const dest = target.current.clone().setLength(len);
    camera.position.lerp(dest, 0.06);
    camera.position.setLength(len);
    camera.lookAt(0, 0, 0);
    if (camera.position.distanceTo(dest) < 0.01) target.current = null;
  });
  return null;
}

function Earth({ colorOf, selected, onSelect, colorKey, markers }: { colorOf: (id: string) => string; selected?: string; onSelect?: (id: string) => void; colorKey?: string; markers?: { lon: number; lat: number; color: string }[] }) {
  const tex = useGlobeTexture(colorOf, selected, colorKey);
  const down = useRef<[number, number] | null>(null);
  const pick = (e: ThreeEvent<PointerEvent>) => {
    if (!onSelect || !e.uv) return;
    if (down.current) {
      const dx = e.clientX - down.current[0];
      const dy = e.clientY - down.current[1];
      if (dx * dx + dy * dy > 64) return;
    }
    const lon = e.uv.x * 360 - 180;
    const lat = e.uv.y * 180 - 90;
    const f = features().find((ff) => geoContains(ff.geo, [lon, lat]));
    if (f) onSelect(f.id);
  };
  return (
    <group>
      <mesh onPointerDown={(e) => (down.current = [e.clientX, e.clientY])} onPointerUp={pick}>
        <sphereGeometry args={[1, 128, 64]} />
        <meshStandardMaterial map={tex} roughness={0.85} metalness={0.05} />
      </mesh>
      <mesh scale={1.12}>
        <sphereGeometry args={[1, 64, 32]} />
        <shaderMaterial vertexShader={atmoVert} fragmentShader={atmoFrag} blending={THREE.AdditiveBlending} side={THREE.BackSide} transparent depthWrite={false} />
      </mesh>
      {markers && <Markers markers={markers} />}
    </group>
  );
}

export default function Globe(props: { colorOf: (id: string) => string; selected?: string; onSelect?: (id: string) => void; autoRotate?: boolean; focus?: string; colorKey?: string; markers?: { lon: number; lat: number; color: string }[]; distance?: number }) {
  const focusLL = props.focus ? centroidOf(props.focus) : undefined;
  const start = useMemo(() => {
    const ll = centroidOf(props.focus ?? '250') ?? [2, 46];
    return lonLatToVec(ll[0], ll[1] + 10, props.distance ?? 2.6).toArray();
  }, []);
  return (
    <Canvas className="canvas3d" camera={{ position: start as any, fov: 42, near: 0.1, far: 100 }} dpr={[1, 2]} gl={{ antialias: true }}>
      <color attach="background" args={['#05080f']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[5, 3, 5]} intensity={1.6} />
      <directionalLight position={[-5, -2, -3]} intensity={0.35} color="#4060ff" />
      <Stars radius={60} depth={30} count={2500} factor={3} fade speed={0.5} />
      <Earth colorOf={props.colorOf} selected={props.selected} onSelect={props.onSelect} colorKey={props.colorKey} markers={props.markers} />
      <CameraFocus focus={focusLL} />
      <OrbitControls enablePan={false} minDistance={1.35} maxDistance={4.2} autoRotate={props.autoRotate} autoRotateSpeed={0.35} rotateSpeed={0.5} zoomSpeed={0.6} enableDamping />
    </Canvas>
  );
}
