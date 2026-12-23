import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  containerPlanSheet, containerSummarySheet, downloadWorkbook, downloadPlanCsv,
} from '../engine/exportPlan';
import { computeCostEstimate } from '../engine/costCalculator';
import { ArrowLeft, Download, FileSpreadsheet, FileText, CheckCircle, AlertTriangle } from 'lucide-react';

const cardStyle = {
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: '18px',
  padding: '22px 24px',
} as const;

export default function ExportPage() {
  const { packingPlan, rateCard } = useApp();
  const navigate = useNavigate();
  const [includeCost, setIncludeCost] = useState(true);

  const plan = packingPlan;

  if (!plan) {
    return (
      <div className="page-enter" style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '120px 24px',
      }}>
        <div style={{ fontSize: '4rem', marginBottom: '16px' }}>📤</div>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '12px' }}>Nothing to Export</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
          Build a container plan (Step 3) first, then export it here.
        </p>
        <button className="btn-primary" onClick={() => navigate('/results')}>← Container Plan</button>
      </div>
    );
  }

  const planRows = containerPlanSheet(plan).rows;
  const summaryRows = containerSummarySheet(plan).rows;
  const hasRates =
    Object.values(rateCard.freight).some((v) => v !== undefined) || rateCard.oogSurcharge !== undefined;
  const cost = computeCostEstimate(plan, rateCard);

  const handleExcel = () => downloadWorkbook(plan, { rateCard, includeCost });
  const handleCsv = () => downloadPlanCsv(plan);

  const preview = planRows.slice(0, 9); // header + 8 packages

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
          Export
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '28px' }}>
          Download the booking plan as a multi-sheet Excel workbook (or a CSV of the per-package plan).
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginBottom: '24px' }}>
          <div className="stat-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              <FileSpreadsheet size={14} /> Container Plan
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: "'Space Grotesk', sans-serif" }}>
              {planRows.length - 1}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>package rows</div>
          </div>
          <div className="stat-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              <FileSpreadsheet size={14} /> Container Summary
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: "'Space Grotesk', sans-serif" }}>
              {plan.totalContainers}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>containers</div>
          </div>
          <div className="stat-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
              <FileSpreadsheet size={14} /> Cost Estimate
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: "'Space Grotesk', sans-serif", color: cost.complete ? '#00ff88' : '#ffb800' }}>
              {cost.complete ? 'Ready' : 'Incomplete'}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              {hasRates ? `${cost.currency} rates entered` : 'no rates entered yet'}
            </div>
          </div>
        </div>

        {/* Options + actions */}
        <div style={{ ...cardStyle, marginBottom: '24px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.88rem', marginBottom: '18px', cursor: 'pointer' }}>
            <input type="checkbox" checked={includeCost} onChange={(e) => setIncludeCost(e.target.checked)} />
            Include the Cost Estimate sheet in the Excel workbook
          </label>

          {includeCost && !cost.complete && (
            <div className="alert-warning" style={{ marginBottom: '18px', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ fontSize: '0.82rem' }}>
                Cost sheet will be exported as <strong>INCOMPLETE</strong> — {cost.missingRates.length} rate(s) missing.
              </div>
            </div>
          )}
          {includeCost && cost.complete && (
            <div className="alert-success" style={{ marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.82rem' }}>
              <CheckCircle size={16} /> Cost sheet is complete and will be included.
            </div>
          )}

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button className="btn-primary" onClick={handleExcel}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Download size={15} /> Download Excel (.xlsx)
            </button>
            <button className="btn-secondary" onClick={handleCsv}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={15} /> Download CSV (plan only)
            </button>
          </div>
        </div>

        {/* Preview */}
        <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.9rem', fontWeight: 700 }}>
            Preview — Container Plan (first 8 of {planRows.length - 1} package rows)
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>
                  {planRows[0].map((h, i) => (
                    <th key={i} style={{ padding: '8px 12px', fontSize: '0.7rem', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.slice(1).map((row, ri) => (
                  <tr key={ri} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    {row.map((c, ci) => (
                      <td key={ci} style={{
                        padding: '8px 12px', whiteSpace: 'nowrap',
                        fontFamily: ci >= 6 && ci <= 12 ? 'monospace' : 'inherit',
                        color: ci >= 13 && c === 'YES' ? '#ff4466' : 'inherit',
                      }}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ padding: '10px 24px', fontSize: '0.72rem', color: 'var(--text-secondary)', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            {summaryRows.length - 2} container rows + totals in the Container Summary sheet.
          </div>
        </div>

      </div>
    </div>
  );
}
