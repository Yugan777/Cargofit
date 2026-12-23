import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import containers from '../data/containers';
import type { ContainerSpec } from '../data/containers';
import { ArrowRight, Ruler, Weight, DoorOpen, Layers } from 'lucide-react';

const maxVolume = Math.max(...containers.map(c => c.volume), 1);

function ContainerCard({ c, selected, onSelect }: {
  c: ContainerSpec;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <div
      className={`container-card ${selected ? 'selected' : ''}`}
      onClick={onSelect}
      style={{ padding: '24px', position: 'relative' }}
    >
      {selected && (
        <div style={{
          position: 'absolute', top: '14px', right: '14px',
          background: 'linear-gradient(135deg, #00d4ff, #00ff88)',
          color: '#050a14', fontSize: '0.7rem', fontWeight: 700,
          padding: '3px 10px', borderRadius: '20px',
        }}>SELECTED</div>
      )}

      {c.referenceOnly && (
        <div style={{
          position: 'absolute', top: '14px', left: '14px',
          background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.16)',
          color: 'var(--text-secondary)', fontSize: '0.65rem', fontWeight: 700,
          padding: '3px 10px', borderRadius: '20px',
        }}>REFERENCE ONLY</div>
      )}
      {c.reefer && (
        <div style={{
          position: 'absolute', top: '14px', left: '14px',
          background: 'rgba(77,208,225,0.12)', border: '1px solid rgba(77,208,225,0.35)',
          color: '#4dd0e1', fontSize: '0.65rem', fontWeight: 700,
          padding: '3px 10px', borderRadius: '20px',
        }}>TEMPERATURE-CONTROLLED</div>
      )}

      <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>{c.icon}</div>
      <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '4px' }}>{c.name}</h3>
      <div style={{
        display: 'inline-block', background: `${c.color}18`, color: c.color,
        border: `1px solid ${c.color}40`, borderRadius: '20px',
        padding: '2px 10px', fontSize: '0.72rem', fontWeight: 600, marginBottom: '16px',
      }}>{c.type}</div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <SpecRow icon={<Ruler size={13} />} label="Interior" value={c.referenceOnly ? '—' : `${c.internalLength}m × ${c.internalWidth}m × ${c.internalHeight}m`} />
        <SpecRow icon={<DoorOpen size={13} />} label="Door" value={c.hasDoor ? `${c.doorWidth}m × ${c.doorHeight}m` : 'No door (open)'} />
        <SpecRow icon={<Layers size={13} />} label={c.roofOpeningLength ? 'Roof / Deck' : 'Volume'} value={c.roofOpeningLength ? `${c.roofOpeningLength}m × ${c.roofOpeningWidth}m` : `${c.volume} m³`} />
        <SpecRow icon={<Weight size={13} />} label="Max Payload" value={c.maxPayload > 0 ? `${(c.maxPayload / 1000).toFixed(1)}t` : '—'} />
      </div>

      <div style={{ marginTop: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Relative volume</span>
          <span style={{ fontSize: '0.72rem', color: c.color, fontWeight: 600 }}>{c.volume > 0 ? `${c.volume} m³` : '—'}</span>
        </div>
        <div className="progress-bar-track">
          <div className="progress-bar-fill" style={{
            width: `${(c.volume / maxVolume) * 100}%`,
            background: `linear-gradient(90deg, ${c.color}, ${c.color}88)`,
          }} />
        </div>
      </div>
    </div>
  );
}

function SpecRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <span style={{ color: 'var(--text-secondary)' }}>{icon}</span>
      <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', minWidth: '70px' }}>{label}:</span>
      <span style={{ fontSize: '0.82rem', fontWeight: 500 }}>{value}</span>
    </div>
  );
}

export default function HomePage() {
  const { selectedContainer, setSelectedContainer, cargoItems } = useApp();
  const navigate = useNavigate();
  const canContinue = !!selectedContainer || cargoItems.length > 0;

  return (
    <div className="page-enter bg-grid" style={{ minHeight: '100vh', paddingTop: '64px' }}>
      {/* Hero */}
      <section style={{
        maxWidth: '1280px', margin: '0 auto', padding: '80px 24px 60px',
        textAlign: 'center',
      }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: '8px',
          background: 'rgba(0, 212, 255, 0.08)', border: '1px solid rgba(0, 212, 255, 0.2)',
          borderRadius: '20px', padding: '6px 16px', marginBottom: '28px',
          fontSize: '0.8rem', color: '#00d4ff', fontWeight: 600,
        }}>
          <span>🚀</span> AI-Powered Logistics Optimization
        </div>

        <h1 style={{ fontSize: 'clamp(2.5rem, 6vw, 4.5rem)', fontWeight: 900, lineHeight: 1.1, marginBottom: '20px' }}>
          Pack Smarter.<br />
          <span className="gradient-text">Ship Faster.</span>
        </h1>

        <p style={{
          fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: '560px',
          margin: '0 auto 40px', lineHeight: 1.7,
        }}>
          Optimize your container packing with advanced 3D algorithms. Minimize waste,
          maximize efficiency — all in real time.
        </p>

        {/* Feature pills */}
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '60px' }}>
          {['3D Visualization', 'Door Validation', 'Multi-Item Packing', 'Smart Recommendations', 'Space Analysis'].map(f => (
            <div key={f} style={{
              background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '20px', padding: '6px 16px', fontSize: '0.82rem', color: 'var(--text-secondary)',
            }}>✦ {f}</div>
          ))}
        </div>

        {/* Stats row */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: '16px', maxWidth: '700px', margin: '0 auto 80px',
        }}>
          {[
            { val: String(containers.length), label: 'Container Types', color: '#00d4ff' },
            { val: '6', label: 'Box Rotations', color: '#00ff88' },
            { val: '100%', label: 'Browser-Based', color: '#a855f7' },
            { val: '∞', label: 'Cargo Types', color: '#ffb800' },
          ].map(s => (
            <div key={s.label} className="stat-card" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: s.color, fontFamily: "'Space Grotesk', sans-serif" }}>{s.val}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Container selection */}
      <section style={{ maxWidth: '1280px', margin: '0 auto', padding: '0 24px 80px' }}>
        <div style={{ marginBottom: '32px' }}>
          <h2 style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '8px' }}>
            Step 1: Select Your Container
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Choose the shipping container type for your cargo. Specs are from ISO standard measurements.
          </p>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '20px', marginBottom: '40px',
        }}>
          {containers.map(c => (
            <ContainerCard
              key={c.id}
              c={c}
              selected={selectedContainer?.id === c.id}
              onSelect={() => setSelectedContainer(c)}
            />
          ))}
        </div>

        {/* CTA */}
        <div style={{ textAlign: 'center' }}>
          <button
            className="btn-primary"
            disabled={!canContinue}
            onClick={() => navigate('/cargo')}
            style={{
              opacity: canContinue ? 1 : 0.4,
              cursor: canContinue ? 'pointer' : 'not-allowed',
              fontSize: '1rem', padding: '14px 36px',
              display: 'inline-flex', alignItems: 'center', gap: '10px',
            }}
          >
            Continue to Cargo Input <ArrowRight size={18} />
          </button>
          {!canContinue && (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginTop: '10px' }}>
              Select a container above to continue
            </p>
          )}
          {cargoItems.length > 0 && (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginTop: '10px' }}>
              {cargoItems.length} imported cargo type{cargoItems.length !== 1 ? 's' : ''} ready — the planner
              will choose the containers for you.
            </p>
          )}
        </div>
      </section>

      {/* How it works */}
      <section style={{
        background: 'rgba(255,255,255,0.02)', borderTop: '1px solid rgba(255,255,255,0.05)',
        borderBottom: '1px solid rgba(255,255,255,0.05)',
        padding: '60px 24px',
      }}>
        <div style={{ maxWidth: '1280px', margin: '0 auto', textAlign: 'center' }}>
          <h2 style={{ fontSize: '1.6rem', fontWeight: 700, marginBottom: '40px' }}>How It Works</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '24px' }}>
            {[
              { step: '01', title: 'Select Container', desc: `Choose from ${containers.length} ISO-standard container types`, color: '#00d4ff' },
              { step: '02', title: 'Enter Cargo', desc: 'Add multiple cargo types with dimensions & weight', color: '#00ff88' },
              { step: '03', title: 'Calculate', desc: 'Our 3D algorithm packs boxes optimally', color: '#a855f7' },
              { step: '04', title: 'Visualize', desc: 'See results in interactive 3D view', color: '#ffb800' },
            ].map(s => (
              <div key={s.step} style={{ padding: '24px' }}>
                <div style={{
                  fontFamily: "'Space Grotesk', sans-serif", fontWeight: 800,
                  fontSize: '2.5rem', color: `${s.color}30`, marginBottom: '12px',
                }}>{s.step}</div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '8px', color: s.color }}>{s.title}</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
