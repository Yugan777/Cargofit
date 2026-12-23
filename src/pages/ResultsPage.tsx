import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import containers from '../data/containers';
import type { ContainerCategory } from '../data/containers';
import type { PlanFlag } from '../engine/multiPacker';
import { FR_CONSOLIDATION, LOT_INVOICE_TOTALS, LOT_INVOICE_BY_LOT } from '../data/teamReference';
import { checkPlan } from '../engine/planChecker';
import {
  Boxes, Box, Weight, Layers, AlertTriangle, XCircle, CheckCircle,
  ArrowRight, RotateCcw, Ship, ScanLine,
} from 'lucide-react';

const FLAG_SEVERITY_COLOR: Record<PlanFlag['severity'], string> = {
  info: '#00d4ff',
  warning: '#ffb800',
  approval: '#ff4466',
};

const FLAG_LABEL: Record<PlanFlag['kind'], string> = {
  'over-width': 'Over-width (carrier approval)',
  'over-height': 'Over-height (carrier approval)',
  door: 'Door clearance',
  'floor-load': 'Floor load per metre',
  'off-centre': 'Off-centre weight',
  oversize: 'Open deck (carrier approval)',
};

function categoryOf(containerId: string): ContainerCategory | 'unknown' {
  return containers.find((c) => c.id === containerId)?.category ?? 'unknown';
}

/** Bucket a container into the shorthand the team's own sheets use. */
function bucketOf(containerId: string): 'FR' | 'OT' | 'HC' | 'GP' | 'OTHER' {
  const c = containers.find((x) => x.id === containerId);
  if (!c) return 'OTHER';
  if (c.category === 'flatrack' || c.category === 'platform') return 'FR';
  if (c.category === 'open-top' || c.category === 'hardtop') return 'OT';
  if (c.type === 'High Cube') return 'HC';
  if (c.category === 'general-purpose') return 'GP';
  return 'OTHER';
}

function StatCard({ label, value, sub, color, icon }: {
  label: string; value: string; sub: string; color: string; icon: ReactNode;
}) {
  return (
    <div className="stat-card">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>{label}</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color, fontFamily: "'Space Grotesk', sans-serif" }}>{value}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>{sub}</div>
        </div>
        <div style={{ background: `${color}15`, border: `1px solid ${color}30`, borderRadius: '12px', padding: '10px', color }}>{icon}</div>
      </div>
    </div>
  );
}

function Bar({ percent, color }: { percent: number; color: string }) {
  return (
    <div className="progress-bar-track">
      <div className="progress-bar-fill" style={{ width: `${Math.min(percent, 100)}%`, background: color }} />
    </div>
  );
}

export default function ResultsPage() {
  const { packingPlan, cargoItems } = useApp();
  const navigate = useNavigate();

  const plan = packingPlan;

  const totals = useMemo(() => {
    if (!plan) return null;
    const placedUnits = plan.totalPlacedUnits;
    const totalUnits = plan.totalUnits;
    const totalWeight = cargoItems.reduce((s, i) => s + i.weight * i.quantity, 0);
    return { placedUnits, totalUnits, totalWeight };
  }, [plan, cargoItems]);

  // Independent sanity check — reads only the finished plan.
  const check = useMemo(() => (plan ? checkPlan(plan) : null), [plan]);

  if (!plan || !totals) {
    return (
      <div className="page-enter" style={{
        minHeight: '100vh', paddingTop: '120px', display: 'flex',
        flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        textAlign: 'center', padding: '120px 24px',
      }}>
        <div style={{ fontSize: '4rem', marginBottom: '16px' }}>📊</div>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '12px' }}>No Plan Yet</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
          Import a packing list or enter cargo, then calculate a plan.
        </p>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button className="btn-secondary" onClick={() => navigate('/import')}>Import Packing List</button>
          <button className="btn-primary" onClick={() => navigate('/cargo')}>← Enter Cargo</button>
        </div>
      </div>
    );
  }

  // Aggregate flags across the whole plan.
  const approvalFlags: PlanFlag[] = [];
  const warningFlags: PlanFlag[] = [];
  for (const c of plan.containers) {
    for (const f of c.flags) {
      if (f.severity === 'approval') approvalFlags.push(f);
      else if (f.severity === 'warning') warningFlags.push(f);
    }
  }

  // Team-reference comparison.
  const planCounts = { FR: 0, OT: 0, HC: 0, GP: 0, OTHER: 0 };
  for (const c of plan.containerCounts) planCounts[bucketOf(c.containerId)] += c.count;
  const teamFrTotal = FR_CONSOLIDATION.reduce((s, r) => s + r.count, 0);
  const teamLotTotal = LOT_INVOICE_TOTALS.reduce((s, r) => s + r.count, 0);

  // Per-lot comparison against the LOT-INVOICE sheet.
  const perLotPlan = new Map<string, { FR: number; OT: number; HC: number; GP: number; OTHER: number }>();
  for (const c of plan.containers) {
    if (!perLotPlan.has(c.lot)) perLotPlan.set(c.lot, { FR: 0, OT: 0, HC: 0, GP: 0, OTHER: 0 });
    perLotPlan.get(c.lot)![bucketOf(c.containerId)]++;
  }
  const orderedLots = [
    ...LOT_INVOICE_BY_LOT.map((r) => r.lot),
    ...[...perLotPlan.keys()].filter((l) => !LOT_INVOICE_BY_LOT.some((r) => r.lot === l)),
  ];

  const usageColor = (p: number) => (p > 95 ? '#ff4466' : p > 80 ? '#ffb800' : '#00ff88');
  const payloadColor = (p: number) => (p > 95 ? '#ff4466' : p > 80 ? '#ffb800' : '#00d4ff');

  return (
    <div className="page-enter bg-grid" style={{ minHeight: '100vh', paddingTop: '64px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Header */}
        <div style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h1 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '6px' }}>
              Step 3: <span className="gradient-text">Container Plan</span>
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              {plan.totalContainers} containers · {plan.totalPlacedUnits} of {plan.totalUnits} packages placed ·
              {' '}lots {plan.mixLots ? 'mixed' : 'kept separate'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button className="btn-secondary" onClick={() => navigate('/cargo')} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.875rem' }}>
              <RotateCcw size={15} /> Recalculate
            </button>
            <button className="btn-primary" onClick={() => navigate('/visualize')} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem', padding: '10px 22px' }}>
              3D View <ArrowRight size={15} />
            </button>
          </div>
        </div>

        {/* Approval / warning banners */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '28px' }}>
          {approvalFlags.length > 0 && (
            <div className="alert-danger" style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <AlertTriangle size={18} color="#ff4466" style={{ marginTop: '2px', flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#ff4466' }}>
                  {approvalFlags.length} package group(s) need carrier approval
                </strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  {approvalFlags.map((f, i) => <li key={i}>{f.message}</li>)}
                </ul>
              </div>
            </div>
          )}
          {warningFlags.length > 0 && (
            <div className="alert-warning" style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <AlertTriangle size={18} color="#ffb800" style={{ marginTop: '2px', flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#ffb800' }}>{warningFlags.length} weight / balance warning(s)</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  {warningFlags.map((f, i) => <li key={i}>{f.message}</li>)}
                </ul>
              </div>
            </div>
          )}
          {approvalFlags.length === 0 && warningFlags.length === 0 && plan.unplaced.length === 0 && (
            <div className="alert-success" style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <CheckCircle size={18} color="#00ff88" />
              <strong style={{ color: '#00ff88' }}>Every package placed — no approvals or warnings raised ✓</strong>
            </div>
          )}
        </div>

        {/* Summary stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '28px' }}>
          <StatCard label="Containers" value={`${plan.totalContainers}`} sub="used in this plan" color="#00d4ff" icon={<Boxes size={20} />} />
          <StatCard label="Packages Placed" value={`${totals.placedUnits}`} sub={`of ${totals.totalUnits} total`} color="#00ff88" icon={<Box size={20} />} />
          <StatCard label="Placed Weight" value={`${(plan.totalLoadedWeightKg / 1000).toFixed(2)} t`} sub={`of ${(totals.totalWeight / 1000).toFixed(2)} t gross`} color="#a855f7" icon={<Weight size={20} />} />
          <StatCard label="Unplaced" value={`${plan.unplaced.length}`} sub={plan.unplaced.length ? 'see reasons below' : 'nothing left over'} color={plan.unplaced.length ? '#ff4466' : '#00ff88'} icon={<Layers size={20} />} />
        </div>

        {/* Independent checker status */}
        {check && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '28px',
            background: check.ok ? 'rgba(0,255,136,0.06)' : 'rgba(255,68,102,0.08)',
            border: `1px solid ${check.ok ? 'rgba(0,255,136,0.30)' : 'rgba(255,68,102,0.35)'}`,
            borderRadius: '14px', padding: '14px 18px',
          }}>
            {check.ok ? <CheckCircle size={18} color="#00ff88" style={{ flexShrink: 0 }} />
              : <XCircle size={18} color="#ff4466" style={{ flexShrink: 0 }} />}
            <div style={{ fontSize: '0.82rem' }}>
              <strong style={{ color: check.ok ? '#00ff88' : '#ff4466' }}>
                Independent checker: {check.ok ? 'PASSED' : 'FAILED'}
              </strong>
              <span style={{ color: 'var(--text-secondary)', marginLeft: '10px' }}>
                {check.checked.packages} packages across {check.checked.containers} containers · overlap {check.counts.overlap} ·
                overhang-into-neighbour {check.counts['overhang-neighbour']} · floating {check.counts.floating} ·
                stacking {check.counts.stacking} · overweight {check.counts.overweight}
              </span>
            </div>
          </div>
        )}

        {/* Container mix summary */}
        <div className="glass" style={{ borderRadius: '20px', padding: '24px', marginBottom: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
            <Ship size={18} color="#00d4ff" />
            <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Containers to book</h3>
          </div>
          {plan.containerCounts.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>No containers required.</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
              {plan.containerCounts.map((cc) => {
                const c = containers.find((x) => x.id === cc.containerId);
                return (
                  <div key={cc.containerId} style={{
                    background: 'rgba(255,255,255,0.03)', border: `1px solid ${(c?.color ?? '#00d4ff')}30`,
                    borderRadius: '14px', padding: '16px', borderLeft: `3px solid ${c?.color ?? '#00d4ff'}`,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '1.4rem' }}>{c?.icon ?? '📦'}</span>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{cc.name}</div>
                    </div>
                    <div style={{ fontSize: '1.6rem', fontWeight: 800, color: c?.color ?? '#00d4ff', marginTop: '8px', fontFamily: "'Space Grotesk', sans-serif" }}>
                      × {cc.count}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Team reference comparison */}
        <div className="glass" style={{ borderRadius: '20px', padding: '24px', marginBottom: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
            <ScanLine size={18} color="#ffb800" />
            <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Compared with the team's sheets</h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Source</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>FR (flatrack)</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>OT (open top / hardtop)</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>HC (high cube)</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>GP / other</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>Team — FR consolidation sheet</td>
                  <td style={{ padding: '8px 10px' }}>19</td>
                  <td style={{ padding: '8px 10px' }}>0</td>
                  <td style={{ padding: '8px 10px' }}>2</td>
                  <td style={{ padding: '8px 10px' }}>0</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{teamFrTotal}</td>
                </tr>
                <tr style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>Team — LOT-INVOICE sheet</td>
                  <td style={{ padding: '8px 10px' }}>19</td>
                  <td style={{ padding: '8px 10px' }}>15</td>
                  <td style={{ padding: '8px 10px' }}>7</td>
                  <td style={{ padding: '8px 10px' }}>0</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{teamLotTotal}</td>
                </tr>
                <tr style={{ borderTop: '2px solid rgba(0,212,255,0.25)', background: 'rgba(0,212,255,0.05)' }}>
                  <td style={{ padding: '8px 10px', color: '#00d4ff', fontWeight: 700 }}>This plan</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{planCounts.FR}</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{planCounts.OT}</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{planCounts.HC}</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{planCounts.GP + planCounts.OTHER}</td>
                  <td style={{ padding: '8px 10px', fontWeight: 800, color: '#00d4ff' }}>{plan.totalContainers}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '14px' }}>
            By lot vs the LOT-INVOICE sheet:
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Lot</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Plan FR</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Plan OT</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Plan HC</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Plan total</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Team fr</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Team ot</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Team hc</th>
                  <th style={{ padding: '8px 10px', fontSize: '0.72rem' }}>Team total</th>
                </tr>
              </thead>
              <tbody>
                {orderedLots.map((lot) => {
                  const p = perLotPlan.get(lot) ?? { FR: 0, OT: 0, HC: 0, GP: 0, OTHER: 0 };
                  const team = LOT_INVOICE_BY_LOT.find((r) => r.lot === lot);
                  const planTotal = p.FR + p.OT + p.HC + p.GP + p.OTHER;
                  const teamTotal = team ? team.fr + team.ot + team.hc : 0;
                  return (
                    <tr key={lot} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                      <td style={{ padding: '8px 10px', fontWeight: 600 }}>{lot}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 700 }}>{p.FR}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 700 }}>{p.OT}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 700 }}>{p.HC}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 800, color: '#00d4ff' }}>{planTotal}</td>
                      <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{team ? team.fr : '—'}</td>
                      <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{team ? team.ot : '—'}</td>
                      <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{team ? team.hc : '—'}</td>
                      <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{team ? teamTotal : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '10px' }}>
            The team's sheets are their own manual booking decisions — differences are expected. This plan keeps
            the total container count and cost as low as the rules allow (closed containers preferred).
          </p>
        </div>

        {/* Per-container cards */}
        <div style={{ marginBottom: '28px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '16px' }}>Loading plan — one card per container</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px' }}>
            {plan.containers.map((cp, idx) => {
              const c = cp.container;
              return (
                <div key={idx} className="glass" style={{
                  borderRadius: '18px', padding: '20px', borderLeft: `3px solid ${c.color}`,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                    <span style={{ fontSize: '1.3rem' }}>{c.icon}</span>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{cp.containerName}</div>
                    <span style={{
                      marginLeft: 'auto', fontSize: '0.65rem', fontWeight: 700,
                      background: `${c.color}18`, color: c.color, border: `1px solid ${c.color}40`,
                      borderRadius: '20px', padding: '2px 10px',
                    }}>#{idx + 1}</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                    {categoryOf(cp.containerId)} · lot: <strong style={{ color: 'var(--text-primary)' }}>{cp.lot || '—'}</strong>
                    {cp.deck !== 'closed' && ` · ${cp.deck} deck`}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span>Volume</span><span style={{ color: usageColor(cp.usagePercent) }}>{cp.usagePercent.toFixed(1)}%</span>
                      </div>
                      <Bar percent={cp.usagePercent} color={usageColor(cp.usagePercent)} />
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span>Payload</span><span style={{ color: payloadColor(cp.payloadPercent) }}>{cp.payloadPercent.toFixed(1)}%</span>
                      </div>
                      <Bar percent={cp.payloadPercent} color={payloadColor(cp.payloadPercent)} />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    <div>Packages: <strong style={{ color: 'var(--text-primary)' }}>{cp.packed.length}</strong></div>
                    <div>Weight: <strong style={{ color: 'var(--text-primary)' }}>{cp.loadedWeightKg.toFixed(0)} kg</strong></div>
                    <div>Used length: <strong style={{ color: 'var(--text-primary)' }}>{(cp.usedLengthCm / 100).toFixed(2)} m</strong></div>
                    <div>Free length: <strong style={{ color: 'var(--text-primary)' }}>{(cp.remainingLengthCm / 100).toFixed(2)} m</strong></div>
                    <div>Payload left: <strong style={{ color: 'var(--text-primary)' }}>{cp.remainingPayloadKg.toFixed(0)} kg</strong></div>
                    <div>CoG: <strong style={{ color: 'var(--text-primary)' }}>{(cp.cogCm.x / 100).toFixed(2)} m</strong> from front</div>
                  </div>

                  {cp.flags.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '14px' }}>
                      {cp.flags.map((f, i) => (
                        <div key={i} style={{
                          display: 'flex', gap: '8px', alignItems: 'flex-start',
                          fontSize: '0.74rem', color: FLAG_SEVERITY_COLOR[f.severity],
                          background: `${FLAG_SEVERITY_COLOR[f.severity]}10`,
                          border: `1px solid ${FLAG_SEVERITY_COLOR[f.severity]}30`,
                          borderRadius: '10px', padding: '8px 10px',
                        }}>
                          {f.severity === 'approval' ? <AlertTriangle size={13} style={{ marginTop: '2px', flexShrink: 0 }} />
                            : <XCircle size={13} style={{ marginTop: '2px', flexShrink: 0 }} />}
                          <div>
                            <strong>{FLAG_LABEL[f.kind]}</strong>
                            <div style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>{f.message}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Unplaced */}
        {plan.unplaced.length > 0 && (
          <div className="alert-danger" style={{ marginBottom: '28px' }}>
            <h4 style={{ color: '#ff4466', marginBottom: '10px' }}>
              ⚠ {plan.unplaced.length} package(s) could not be placed
            </h4>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '6px 10px', fontSize: '0.72rem' }}>Package</th>
                    <th style={{ padding: '6px 10px', fontSize: '0.72rem' }}>Lot</th>
                    <th style={{ padding: '6px 10px', fontSize: '0.72rem' }}>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.unplaced.map((u, i) => (
                    <tr key={i} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                      <td style={{ padding: '6px 10px' }}>{u.item.name}</td>
                      <td style={{ padding: '6px 10px', color: 'var(--text-secondary)' }}>{u.lot || '—'}</td>
                      <td style={{ padding: '6px 10px', color: '#ffb800' }}>{u.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CTA */}
        <div style={{ textAlign: 'center' }}>
          <button className="btn-primary" onClick={() => navigate('/visualize')}
            style={{ fontSize: '1rem', padding: '14px 36px', display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
            View 3D Packing Visualization <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
