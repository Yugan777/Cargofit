import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  computeCostEstimate, formatMoney, CURRENCIES,
} from '../engine/costCalculator';
import type { Currency } from '../engine/costCalculator';
import { ArrowLeft, IndianRupee, AlertTriangle, CheckCircle, Info } from 'lucide-react';

const cardStyle = {
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: '18px',
  padding: '22px 24px',
} as const;

const numInputStyle = {
  width: '160px',
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: '8px',
  padding: '8px 10px',
  color: 'var(--text-primary)',
  fontSize: '0.85rem',
  textAlign: 'right',
  fontFamily: 'monospace',
} as const;

export default function CostsPage() {
  const { packingPlan, rateCard, setRateCard } = useApp();
  const navigate = useNavigate();

  const plan = packingPlan;

  const estimate = useMemo(
    () => (plan ? computeCostEstimate(plan, rateCard) : null),
    [plan, rateCard],
  );

  if (!plan || !estimate) {
    return (
      <div className="page-enter" style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '120px 24px',
      }}>
        <div style={{ fontSize: '4rem', marginBottom: '16px' }}>₹</div>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '12px' }}>No Plan to Cost</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
          Build a container plan (Step 3) first, then enter your rates here.
        </p>
        <button className="btn-primary" onClick={() => navigate('/results')}>← Container Plan</button>
      </div>
    );
  }

  const { currency } = estimate;
  const money = (v: number | undefined) => (v === undefined ? '—' : formatMoney(v, currency));

  const setFreight = (id: string, raw: string) => {
    const trimmed = raw.trim();
    const value = trimmed === '' ? undefined : Number(trimmed);
    const next = value === undefined || Number.isFinite(value) ? value : undefined;
    setRateCard({ ...rateCard, freight: { ...rateCard.freight, [id]: next } });
  };

  const setOog = (raw: string) => {
    const trimmed = raw.trim();
    const value = trimmed === '' ? undefined : Number(trimmed);
    setRateCard({ ...rateCard, oogSurcharge: value === undefined || Number.isFinite(value) ? value : undefined });
  };

  return (
    <div className="page-enter" style={{ minHeight: '100vh', paddingTop: '88px', paddingBottom: '60px' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 24px' }}>

        <button onClick={() => navigate('/results')} style={{
          background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', padding: 0, marginBottom: '16px',
        }}>
          <ArrowLeft size={14} /> Container Plan
        </button>

        <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: '1.9rem', fontWeight: 800, marginBottom: '6px' }}>
          Cost Estimate
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '28px' }}>
          Enter your own ocean-freight rates. Nothing is prefilled — the total stays
          <strong style={{ color: '#ffb800' }}> incomplete </strong>
          until every required rate is filled in.
        </p>

        {/* Rate card */}
        <div style={{ ...cardStyle, marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <IndianRupee size={18} color="var(--accent-cyan)" />
              <strong style={{ fontSize: '1rem' }}>Rate Card</strong>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Currency
              <select
                value={currency}
                onChange={(e) => setRateCard({ ...rateCard, currency: e.target.value as Currency })}
                style={{
                  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.14)',
                  color: 'var(--text-primary)', borderRadius: '8px', padding: '7px 10px', fontSize: '0.82rem',
                }}>
                {CURRENCIES.map((c) => <option key={c} value={c} style={{ background: '#0a1628' }}>{c}</option>)}
              </select>
            </label>
          </div>

          {/* Freight per container type used in the plan */}
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '10px' }}>
            OCEAN FREIGHT PER CONTAINER
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {estimate.perType.map((t) => (
              <div key={t.containerId} style={{
                display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap',
                padding: '10px 14px', background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px',
              }}>
                <span style={{ flex: 1, minWidth: '200px', fontSize: '0.88rem', fontWeight: 600 }}>
                  {t.containerName}
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 400, marginLeft: '8px', fontSize: '0.78rem' }}>
                    × {t.count}
                  </span>
                </span>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Rate / container
                  <input
                    type="number" min={0} inputMode="numeric"
                    value={t.rate === undefined ? '' : t.rate}
                    onChange={(e) => setFreight(t.containerId, e.target.value)}
                    placeholder="enter rate"
                    style={numInputStyle}
                  />
                </label>
                <span style={{
                  minWidth: '140px', textAlign: 'right', fontFamily: 'monospace', fontSize: '0.85rem',
                  color: t.subtotal === undefined ? 'var(--text-secondary)' : 'var(--text-primary)',
                }}>
                  {t.subtotal === undefined ? '—' : money(t.subtotal)}
                </span>
              </div>
            ))}
          </div>

          {/* Out-of-gauge surcharge */}
          <div style={{
            marginTop: '18px', padding: '14px 16px', borderRadius: '12px',
            background: 'rgba(255,68,102,0.05)', border: '1px solid rgba(255,68,102,0.18)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              <span style={{ flex: 1, minWidth: '240px', fontSize: '0.85rem' }}>
                <strong>Out-of-gauge surcharge</strong>
                <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.75rem', marginTop: '2px' }}>
                  Charged once per flatrack / platform / open top carrying over-width or over-height cargo
                  {' '}— <strong style={{ color: '#ff4466' }}>{estimate.oogCount}</strong> such container(s) in this plan.
                </span>
              </span>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Surcharge / container
                <input
                  type="number" min={0} inputMode="numeric"
                  value={rateCard.oogSurcharge === undefined ? '' : rateCard.oogSurcharge}
                  onChange={(e) => setOog(e.target.value)}
                  placeholder="enter rate"
                  style={numInputStyle}
                />
              </label>
              <span style={{ minWidth: '140px', textAlign: 'right', fontFamily: 'monospace', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                {estimate.oogSubtotal === undefined ? '—' : money(estimate.oogSubtotal)}
              </span>
            </div>
          </div>

          {!estimate.complete && (
            <div className="alert-warning" style={{ marginTop: '16px', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ fontSize: '0.82rem' }}>
                <strong>Estimate incomplete — {estimate.missingRates.length} rate(s) missing.</strong>
                <div style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {estimate.missingRates.join(' · ')}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Totals */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '28px' }}>
          <div className="stat-card">
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>Ocean freight</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: "'Space Grotesk', sans-serif" }}>
              {money(estimate.freightSubtotal)}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              {plan.totalContainers} containers
            </div>
          </div>
          <div className="stat-card">
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>Out-of-gauge surcharges</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: "'Space Grotesk', sans-serif" }}>
              {money(estimate.oogSubtotal)}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              {estimate.oogCount} container(s)
            </div>
          </div>
          <div className="stat-card" style={{
            borderColor: estimate.complete ? 'rgba(0,255,136,0.3)' : 'rgba(255,184,0,0.35)',
          }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {estimate.complete ? <CheckCircle size={13} color="#00ff88" /> : <Info size={13} color="#ffb800" />}
              Total
            </div>
            <div style={{
              fontSize: '1.7rem', fontWeight: 800, fontFamily: "'Space Grotesk', sans-serif",
              color: estimate.complete ? '#00ff88' : '#ffb800',
            }}>
              {estimate.complete ? money(estimate.total) : 'Incomplete'}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              {estimate.complete ? `${currency} · all rates entered` : `${estimate.missingRates.length} missing rate(s)`}
            </div>
          </div>
        </div>

        {/* Per-container breakdown */}
        <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <strong style={{ fontSize: '0.95rem' }}>Per-container breakdown</strong>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>
                  {['#', 'Container', 'Lot', 'Cargo', 'Freight', 'OOG', 'Total'].map((h) => (
                    <th key={h} style={{ padding: '10px 16px', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {estimate.lines.map((l) => (
                  <tr key={l.index} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '10px 16px', color: 'var(--text-secondary)' }}>{l.index + 1}</td>
                    <td style={{ padding: '10px 16px', fontWeight: 600, whiteSpace: 'nowrap' }}>{l.containerName}</td>
                    <td style={{ padding: '10px 16px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{l.lot || '—'}</td>
                    <td style={{ padding: '10px 16px' }}>
                      {l.overSize
                        ? <span style={{ color: '#ff4466', fontSize: '0.75rem' }}>over-size</span>
                        : <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>within gauge</span>}
                    </td>
                    <td style={{ padding: '10px 16px', fontFamily: 'monospace' }}>{money(l.freightRate)}</td>
                    <td style={{ padding: '10px 16px', fontFamily: 'monospace', color: l.oogApplies ? '#ff4466' : 'var(--text-secondary)' }}>
                      {l.oogApplies ? money(l.oogRate) : '—'}
                    </td>
                    <td style={{ padding: '10px 16px', fontFamily: 'monospace', fontWeight: 700 }}>
                      {l.total === undefined ? '—' : money(l.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
