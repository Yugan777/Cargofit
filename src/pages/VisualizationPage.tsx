import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { Bounds, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useApp } from '../context/AppContext';
import type { PackedBox } from '../engine/packingAlgorithm';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ChevronLeft, ChevronRight, Eye, EyeOff, RotateCcw, Info, AlertTriangle,
} from 'lucide-react';

// 1 Three.js unit = 20 cm. Every dimension below is the package's REAL size (cm).
const SCALE = 0.05;

// ─── Single packed box mesh ───────────────────────────────────────────────────
function PackedBoxMesh({
  box, onHover, onClick, isSelected,
}: {
  box: PackedBox;
  onHover: (box: PackedBox | null) => void;
  onClick: (box: PackedBox) => void;
  isSelected: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  useFrame(() => {
    if (meshRef.current) {
      const target = (hovered || isSelected) ? 1.04 : 1;
      meshRef.current.scale.lerp(new THREE.Vector3(target, target, target), 0.15);
    }
  });

  const cx = (box.x + box.w / 2) * SCALE;
  const cy = (box.y + box.h / 2) * SCALE;
  const cz = (box.z + box.d / 2) * SCALE;

  const oversize = Boolean(box.overWidth || box.overHeight);
  const color = new THREE.Color(oversize ? '#ff4466' : box.color);

  return (
    <group>
      <mesh
        ref={meshRef}
        position={[cx, cy, cz]}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHovered(true); onHover(box); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHovered(false); onHover(null); document.body.style.cursor = 'default'; }}
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onClick(box); }}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[box.w * SCALE, box.h * SCALE, box.d * SCALE]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered || isSelected ? 0.35 : 0.05}
          roughness={0.4}
          metalness={0.1}
          transparent
          opacity={0.92}
        />
      </mesh>
      <lineSegments position={[cx, cy, cz]}>
        <edgesGeometry args={[new THREE.BoxGeometry(box.w * SCALE, box.h * SCALE, box.d * SCALE)]} />
        <lineBasicMaterial color={oversize ? '#ff4466' : isSelected ? '#ffffff' : '#000000'} opacity={0.3} transparent />
      </lineSegments>
    </group>
  );
}

// ─── Container wireframe (roof / walls selectable so open decks look open) ─────
function WireBox({
  L, W, H, roof = true, walls = true,
}: { L: number; W: number; H: number; roof?: boolean; walls?: boolean }) {
  const geo = useMemo(() => {
    const X = L * SCALE, Y = H * SCALE, Z = W * SCALE;
    const pts: number[] = [];
    const seg = (a: number[], b: number[]) => { pts.push(a[0], a[1], a[2], b[0], b[1], b[2]); };
    const c = (x: number, y: number, z: number) => [x, y, z];
    // floor rectangle
    seg(c(0, 0, 0), c(X, 0, 0));
    seg(c(X, 0, 0), c(X, 0, Z));
    seg(c(X, 0, Z), c(0, 0, Z));
    seg(c(0, 0, Z), c(0, 0, 0));
    if (walls && Y > 0) {
      if (roof) {
        seg(c(0, Y, 0), c(X, Y, 0));
        seg(c(X, Y, 0), c(X, Y, Z));
        seg(c(X, Y, Z), c(0, Y, Z));
        seg(c(0, Y, Z), c(0, Y, 0));
      }
      seg(c(0, 0, 0), c(0, Y, 0));
      seg(c(X, 0, 0), c(X, Y, 0));
      seg(c(X, 0, Z), c(X, Y, Z));
      seg(c(0, 0, Z), c(0, Y, Z));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [L, W, H, roof, walls]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color="#00d4ff" opacity={0.6} transparent />
    </lineSegments>
  );
}

// ─── Deck / floor ─────────────────────────────────────────────────────────────
function DeckFloor({ L, W, solid }: { L: number; W: number; solid: boolean }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[L * SCALE / 2, 0, W * SCALE / 2]} receiveShadow>
      <planeGeometry args={[L * SCALE, W * SCALE]} />
      <meshStandardMaterial color={solid ? '#0e2138' : '#152a44'} roughness={1} />
    </mesh>
  );
}

// ─── Main Visualization Page ──────────────────────────────────────────────────
export default function VisualizationPage() {
  const { packingPlan } = useApp();
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [hoveredBox, setHoveredBox] = useState<PackedBox | null>(null);
  const [selectedBox, setSelectedBox] = useState<PackedBox | null>(null);
  const [showEmpty, setShowEmpty] = useState(false);

  const containerPlan = packingPlan?.containers[index] ?? null;

  if (!packingPlan || packingPlan.containers.length === 0 || !containerPlan) {
    return (
      <div className="page-enter" style={{
        minHeight: '100vh', display: 'flex',
        flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        textAlign: 'center', padding: '120px 24px',
      }}>
        <div style={{ fontSize: '4rem', marginBottom: '16px' }}>📦</div>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '12px' }}>Nothing to Visualize</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
          Calculate a container plan (Step 3) first, then open the 3D view.
        </p>
        <button className="btn-primary" onClick={() => navigate('/results')}>← Container Plan</button>
      </div>
    );
  }

  const c = containerPlan.container;
  const L = Math.round(c.internalLength * 100);     // cm
  const W = Math.round(c.internalWidth * 100);
  const nominalH = Math.round(c.internalHeight * 100);
  const deck = containerPlan.deck;

  const boxes = containerPlan.packed;
  const maxTop = boxes.reduce((m, b) => Math.max(m, b.y + b.h), 0);
  const sceneH = Math.max(nominalH, maxTop);
  const camDist = Math.max(L, W, sceneH) * SCALE * 2.0;
  const center: [number, number, number] = [L * SCALE / 2, sceneH * SCALE / 2, W * SCALE / 2];

  const activeBox = hoveredBox || selectedBox;

  const goTo = (i: number) => {
    setIndex(i);
    setSelectedBox(null);
    setHoveredBox(null);
  };

  // Toolbar label describes the deck type honestly.
  const deckLabel = deck === 'closed' ? 'closed container'
    : deck === 'open-top' ? 'open top — open roof'
    : deck === 'flatrack' ? 'flatrack — open deck, cargo may overhang'
    : 'platform — open deck, no walls';

  return (
    <div style={{ height: '100vh', paddingTop: '64px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Toolbar */}
      <div style={{
        background: 'rgba(5,10,20,0.9)', borderBottom: '1px solid rgba(255,255,255,0.06)',
        padding: '12px 24px', display: 'flex', alignItems: 'center',
        gap: '16px', flexWrap: 'wrap',
      }}>
        <button onClick={() => navigate('/results')} style={{
          background: 'none', border: 'none', color: 'var(--text-secondary)',
          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
          fontSize: '0.85rem', padding: 0,
        }}>
          <ArrowLeft size={14} /> Results
        </button>

        <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.1)' }} />

        {/* Container picker */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button onClick={() => goTo(Math.max(0, index - 1))} disabled={index === 0}
            style={navBtn(index === 0)}>
            <ChevronLeft size={16} />
          </button>
          <select value={index} onChange={(e) => goTo(Number(e.target.value))}
            style={{
              background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
              color: 'var(--text-primary)', borderRadius: '8px', padding: '7px 10px',
              fontSize: '0.82rem', maxWidth: '320px',
            }}>
            {packingPlan.containers.map((cp, i) => (
              <option key={i} value={i} style={{ background: '#0a1628' }}>
                #{i + 1} · {cp.containerName} · {cp.lot} · {cp.packed.length} pkgs
              </option>
            ))}
          </select>
          <button onClick={() => goTo(Math.min(packingPlan.containers.length - 1, index + 1))}
            disabled={index === packingPlan.containers.length - 1}
            style={navBtn(index === packingPlan.containers.length - 1)}>
            <ChevronRight size={16} />
          </button>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            {index + 1} / {packingPlan.containers.length}
          </span>
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button onClick={() => setShowEmpty(!showEmpty)} style={{
            background: showEmpty ? 'rgba(0,212,255,0.1)' : 'rgba(255,255,255,0.04)',
            border: `1px solid ${showEmpty ? 'rgba(0,212,255,0.3)' : 'rgba(255,255,255,0.1)'}`,
            borderRadius: '8px', padding: '6px 14px', cursor: 'pointer',
            color: showEmpty ? '#00d4ff' : 'var(--text-secondary)',
            display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem',
          }}>
            {showEmpty ? <Eye size={14} /> : <EyeOff size={14} />}
            Empty Space
          </button>
          <button onClick={() => setSelectedBox(null)} style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '8px', padding: '6px 14px', cursor: 'pointer',
            color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem',
          }}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {/* Sub-header: container facts */}
      <div style={{
        background: 'rgba(8,16,30,0.75)', borderBottom: '1px solid rgba(255,255,255,0.05)',
        padding: '8px 24px', fontSize: '0.78rem', color: 'var(--text-secondary)',
        display: 'flex', gap: '18px', flexWrap: 'wrap', alignItems: 'center',
      }}>
        <span>📦 <strong style={{ color: 'var(--text-primary)' }}>{c.shortName}</strong> · {deckLabel}</span>
        <span>Lot: <strong style={{ color: 'var(--text-primary)' }}>{containerPlan.lot || '—'}</strong></span>
        <span>Packages: <strong style={{ color: 'var(--text-primary)' }}>{boxes.length}</strong></span>
        <span>Weight: <strong style={{ color: 'var(--text-primary)' }}>{containerPlan.loadedWeightKg.toFixed(0)} kg</strong></span>
        <span>Payload used: <strong style={{ color: 'var(--text-primary)' }}>{containerPlan.payloadPercent.toFixed(0)}%</strong></span>
        {containerPlan.flags.some((f) => f.kind === 'over-width' || f.kind === 'over-height') && (
          <span style={{ color: '#ff4466', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle size={13} /> Over-size cargo — carrier approval required
          </span>
        )}
      </div>

      {/* Canvas */}
      <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        <Canvas
          shadows
          camera={{ position: [camDist * 0.9, camDist * 0.65, camDist * 1.1], fov: 45 }}
          style={{ background: 'linear-gradient(180deg, #050a14 0%, #0a1628 100%)' }}
        >
          <ambientLight intensity={0.5} />
          <directionalLight position={[10, 20, 10]} intensity={1.5} castShadow shadow-mapSize={[2048, 2048]} />
          <pointLight position={[-10, 10, -10]} intensity={0.5} color="#00d4ff" />
          <pointLight position={[10, -5, 10]} intensity={0.3} color="#00ff88" />

          <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={0.5} maxDistance={camDist * 8} />

          {/* Auto-fit the whole container to the viewport, whatever its size.
              Remounts (key) whenever the picked container changes so it refits. */}
          <Bounds key={index} fit clip observe margin={1.2}>
            {/* Centre the container so orbiting happens around its middle. */}
            <group position={[-center[0], -center[1], -center[2]]}>
            <DeckFloor L={L} W={W} solid={deck === 'closed' || deck === 'open-top'} />

            {/* Container shell, built to the real internal size. */}
            {deck === 'closed' && <WireBox L={L} W={W} H={nominalH} roof walls />}
            {deck === 'open-top' && <WireBox L={L} W={W} H={nominalH} roof={false} walls />}
            {deck === 'flatrack' && <WireBox L={L} W={W} H={nominalH} roof={false} walls />}
            {deck === 'platform' && <WireBox L={L} W={W} H={0} roof={false} walls={false} />}

            {/* Translucent shell only for closed boxes. */}
            {deck === 'closed' && (
              <mesh position={[L * SCALE / 2, nominalH * SCALE / 2, W * SCALE / 2]}>
                <boxGeometry args={[L * SCALE, nominalH * SCALE, W * SCALE]} />
                <meshStandardMaterial color="#00d4ff" transparent opacity={0.05} side={THREE.BackSide} />
              </mesh>
            )}

            {boxes.map((box, i) => (
              <PackedBoxMesh
                key={i}
                box={box}
                onHover={setHoveredBox}
                onClick={(b) => setSelectedBox((prev) => (prev === b ? null : b))}
                isSelected={selectedBox === box}
              />
            ))}

            {/* Remaining length / empty space. */}
            {showEmpty && containerPlan.remainingLengthCm > 5 && (
              <mesh position={[
                containerPlan.usedLengthCm * SCALE + (containerPlan.remainingLengthCm * SCALE) / 2,
                nominalH * SCALE * 0.4,
                W * SCALE / 2,
              ]}>
                <boxGeometry args={[
                  Math.max(containerPlan.remainingLengthCm * SCALE, 0.05),
                  Math.max(nominalH, 60) * SCALE * 0.6,
                  W * SCALE * 0.92,
                ]} />
                <meshStandardMaterial color="#334155" transparent opacity={0.15} wireframe />
              </mesh>
            )}
            </group>
          </Bounds>
        </Canvas>

        {/* Hover / selection tooltip */}
        {activeBox && (
          <div style={{
            position: 'absolute', top: '20px', right: '20px',
            background: 'rgba(10,22,40,0.95)', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px', padding: '18px 22px', minWidth: '230px', maxWidth: '320px',
            borderLeft: `3px solid ${activeBox.overWidth || activeBox.overHeight ? '#ff4466' : activeBox.color}`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: activeBox.overWidth || activeBox.overHeight ? '#ff4466' : activeBox.color, flexShrink: 0 }} />
              <strong style={{ fontSize: '0.9rem' }}>{activeBox.itemName}</strong>
            </div>
            {[
              ['Position (x,y,z)', `${activeBox.x.toFixed(0)}, ${activeBox.y.toFixed(0)}, ${activeBox.z.toFixed(0)} cm`],
              ['Real L × W × H', `${activeBox.trueLength.toFixed(0)} × ${activeBox.trueWidth.toFixed(0)} × ${activeBox.trueHeight.toFixed(0)} cm`],
              ['Weight', `${activeBox.weight.toFixed(0)} kg`],
              ['Rotation', activeBox.rotation],
            ].map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{k}</span>
                <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', textAlign: 'right' }}>{v}</span>
              </div>
            ))}
            {(activeBox.overWidth || activeBox.overHeight) && (
              <div style={{ marginTop: '8px', fontSize: '0.72rem', color: '#ff4466' }}>
                ⚠ {activeBox.overWidth ? 'Over-width' : ''}{(activeBox.overWidth && activeBox.overHeight) ? ' · ' : ''}{activeBox.overHeight ? 'Over-height' : ''} — carrier approval required
              </div>
            )}
          </div>
        )}

        {/* Controls hint */}
        <div style={{
          position: 'absolute', bottom: '20px', left: '20px',
          background: 'rgba(10,22,40,0.75)', border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '10px', padding: '10px 14px', fontSize: '0.72rem', color: 'var(--text-secondary)',
          display: 'flex', alignItems: 'center', gap: '8px',
        }}>
          <Info size={13} /> Left drag: rotate &nbsp;|&nbsp; Right drag: pan &nbsp;|&nbsp; Scroll: zoom &nbsp;|&nbsp; Click box: inspect
        </div>

        {/* Legend */}
        <div style={{
          position: 'absolute', bottom: '20px', right: '20px',
          background: 'rgba(10,22,40,0.85)', border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '12px', padding: '14px 18px', maxWidth: '240px', maxHeight: '42%', overflowY: 'auto',
        }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '10px', color: 'var(--text-secondary)' }}>LEGEND</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {Array.from(new Set(boxes.map((b) => b.itemId))).map((id) => {
              const box = boxes.find((b) => b.itemId === id)!;
              const count = boxes.filter((b) => b.itemId === id).length;
              return (
                <div key={id} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: box.color, flexShrink: 0 }} />
                  <span style={{ fontSize: '0.75rem', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{box.itemName}</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 700 }}>×{count}</span>
                </div>
              );
            })}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '3px', border: '1px solid #ff446680', flexShrink: 0 }} />
              <span style={{ fontSize: '0.75rem' }}>Over-size (approval)</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '3px', border: '1px solid #00d4ff50', flexShrink: 0 }} />
              <span style={{ fontSize: '0.75rem' }}>Container walls / deck</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function navBtn(disabled: boolean): CSSProperties {
  return {
    background: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '8px',
    padding: '6px 8px',
    cursor: disabled ? 'not-allowed' : 'pointer',
    color: disabled ? 'rgba(255,255,255,0.25)' : 'var(--text-secondary)',
    display: 'flex',
    alignItems: 'center',
  };
}
