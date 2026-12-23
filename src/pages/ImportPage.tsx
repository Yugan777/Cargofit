import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { CargoItem } from '../engine/packingAlgorithm';
import {
  readSpreadsheet,
  parseRows,
  autoDetectMapping,
  detectHeaderRow,
  ALL_FIELDS,
  FIELD_LABELS,
} from '../engine/importParser';
import type { ColumnMapping, FieldKey, SheetData, SkippedRow } from '../engine/importParser';
import { Upload, FileSpreadsheet, AlertTriangle, CheckCircle, ArrowRight, X } from 'lucide-react';

const BOX_COLORS = [
  '#00d4ff', '#00ff88', '#a855f7', '#ffb800', '#ff6644',
  '#38bdf8', '#4ade80', '#c084fc', '#fbbf24', '#f87171',
];

function columnLabel(index: number): string {
  let n = index;
  let label = '';
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

export default function ImportPage() {
  const { setCargoItems, setSkippedRows } = useApp();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState<string>('');
  const [sheets, setSheets] = useState<SheetData[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [headerRowIndex, setHeaderRowIndex] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [error, setError] = useState<string>('');

  const rows = sheets[sheetIdx]?.rows ?? [];

  // Re-derive header + mapping whenever the sheet (or its contents) changes.
  useEffect(() => {
    if (!rows.length) return;
    const h = detectHeaderRow(rows);
    setHeaderRowIndex(h);
    setMapping(autoDetectMapping((rows[h] ?? []).map((c) => (c == null ? '' : String(c)))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheets, sheetIdx]);

  const result = useMemo(() => {
    if (!rows.length) return null;
    return parseRows(rows, mapping, headerRowIndex);
  }, [rows, mapping, headerRowIndex]);

  const headers = result?.headers ?? [];

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const parsed = await readSpreadsheet(file);
      if (!parsed.length) {
        setError('No sheets found in the file.');
        return;
      }
      setFileName(file.name);
      setSheets(parsed);
      setSheetIdx(0);
    } catch (e) {
      setError(`Could not read "${file.name}". Please check the file format.`);
      console.error(e);
    }
  };

  const updateField = (field: FieldKey, value: number) => {
    setMapping((prev) => {
      const next = { ...prev };
      if (value < 0) delete next[field];
      else next[field] = value;
      return next;
    });
  };

  const missingDims = !result || result.items.length === 0;

  const handleLoad = () => {
    if (!result || result.items.length === 0) return;
    const items: CargoItem[] = result.items.map((it, i) => ({
      id: `${it.packageNo}-${i + 1}`,
      name: it.description || it.packageNo || `Package ${i + 1}`,
      length: it.length,
      width: it.width,
      height: it.height,
      weight: it.grossWeight,
      quantity: it.quantity,
      color: BOX_COLORS[i % BOX_COLORS.length],
      lot: it.lot,
      thisSideUp: it.thisSideUp,
      stackable: it.stackable,
      maxWeightOnTop: it.maxWeightOnTop,
      tempControlled: it.tempControlled,
    }));
    setCargoItems(items);
    setSkippedRows(result.skipped);
    navigate('/');
  };

  return (
    <div className="page-enter bg-grid" style={{ minHeight: '100vh', paddingTop: '64px' }}>
      <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Header */}
        <div style={{ marginBottom: '28px' }}>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '8px' }}>
            Step 1: <span className="gradient-text">Import Packing List</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Upload an Excel (.xlsx) or CSV packing list. Sizes in centimetres, weights in kilograms.
            Columns are detected automatically and you can remap them below.
          </p>
        </div>

        {/* Dropzone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); handleFile(e.dataTransfer.files?.[0]); }}
          style={{
            border: '2px dashed rgba(0,212,255,0.25)', borderRadius: '18px',
            padding: '36px 24px', textAlign: 'center', cursor: 'pointer',
            background: 'rgba(0,212,255,0.03)', marginBottom: '20px',
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            style={{ display: 'none' }}
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <Upload size={30} color="#00d4ff" style={{ marginBottom: '10px' }} />
          <div style={{ fontWeight: 700, marginBottom: '4px' }}>
            {fileName ? fileName : 'Click or drag a file here'}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Supported: .xlsx, .xls, .csv
          </div>
        </div>

        {error && (
          <div className="alert-danger" style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '20px' }}>
            <AlertTriangle size={18} color="#ff4466" />
            <span style={{ color: '#ff4466', fontSize: '0.85rem' }}>{error}</span>
          </div>
        )}

        {sheets.length > 0 && result && (
          <>
            {/* Sheet + header row pickers */}
            <div className="glass" style={{ borderRadius: '16px', padding: '18px 20px', marginBottom: '20px', display: 'flex', gap: '24px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div>
                <label style={labelStyle}>Sheet</label>
                <select
                  className="input-field"
                  value={sheetIdx}
                  onChange={(e) => setSheetIdx(Number(e.target.value))}
                  style={{ minWidth: '200px' }}
                >
                  {sheets.map((s, i) => (
                    <option key={s.name} value={i}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Header row</label>
                <input
                  type="number"
                  className="input-field"
                  min={1}
                  max={rows.length}
                  value={headerRowIndex + 1}
                  onChange={(e) => setHeaderRowIndex(Math.max(0, Number(e.target.value) - 1))}
                  style={{ width: '110px' }}
                />
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <FileSpreadsheet size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
                {result.items.length} items parsed · {result.skipped.length} rows skipped
              </div>
            </div>

            {/* Column mapping */}
            <div className="glass" style={{ borderRadius: '16px', padding: '20px', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '14px' }}>
                Column matching
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                {ALL_FIELDS.map((field) => (
                  <div key={field}>
                    <label style={labelStyle}>
                      {FIELD_LABELS[field]}
                      {(field === 'length' || field === 'width' || field === 'height') && (
                        <span style={{ color: '#ff4466' }}> *</span>
                      )}
                    </label>
                    <select
                      className="input-field"
                      value={mapping[field] ?? -1}
                      onChange={(e) => updateField(field, Number(e.target.value))}
                    >
                      <option value={-1}>— none —</option>
                      {headers.map((h, i) => (
                        <option key={i} value={i}>
                          {columnLabel(i)}: {h || '(blank)'}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '12px' }}>
                Quantity is optional — when not mapped, every row counts as 1 package.
              </div>
            </div>

            {/* Preview */}
            <div className="glass" style={{ borderRadius: '16px', padding: '20px', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '14px' }}>Preview</h3>
              {result.items.length === 0 ? (
                <div className="alert-warning" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <AlertTriangle size={18} color="#ffb800" />
                  <span style={{ color: '#ffb800', fontSize: '0.85rem' }}>
                    No usable rows. Map at least Length, Width and Height (plus Gross Weight).
                  </span>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>
                        {['#', 'Package No', 'Description', 'L (cm)', 'W (cm)', 'H (cm)', 'Gross (kg)', 'Qty'].map((h) => (
                          <th key={h} style={thStyle}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.items.slice(0, 50).map((it, i) => (
                        <tr key={i} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                          <td style={tdStyle}>{i + 1}</td>
                          <td style={tdStyle}>{it.packageNo}</td>
                          <td style={{ ...tdStyle, maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={it.description}>{it.description || '—'}</td>
                          <td style={tdStyle}>{it.length}</td>
                          <td style={tdStyle}>{it.width}</td>
                          <td style={tdStyle}>{it.height}</td>
                          <td style={tdStyle}>{it.grossWeight}</td>
                          <td style={tdStyle}>{it.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {result.items.length > 50 && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
                      Showing first 50 of {result.items.length} rows.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Skipped rows */}
            {result.skipped.length > 0 && (
              <div className="glass" style={{ borderRadius: '16px', padding: '20px', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={16} color="#ffb800" />
                  Skipped rows ({result.skipped.length})
                </h3>
                <div style={{ overflowX: 'auto', maxHeight: '320px', overflowY: 'auto' }}>
                  <table style={tableStyle}>
                    <thead>
                      <tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>
                        <th style={thStyle}>Row</th>
                        <th style={thStyle}>Reason</th>
                        <th style={thStyle}>Content</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.skipped.map((s: SkippedRow, i: number) => (
                        <tr key={i} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                          <td style={tdStyle}>{s.rowNumber}</td>
                          <td style={{ ...tdStyle, color: '#ffb800' }}>{s.reason}</td>
                          <td style={{ ...tdStyle, maxWidth: '420px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.raw.map((c) => (c == null ? '' : String(c))).join(' | ')}>
                            {s.raw.map((c) => (c == null ? '' : String(c))).join(' | ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Actions */}
            <div style={{
              background: 'rgba(0,212,255,0.05)', border: '1px solid rgba(0,212,255,0.15)',
              borderRadius: '20px', padding: '20px 24px', display: 'flex',
              alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {missingDims
                  ? <AlertTriangle size={18} color="#ffb800" />
                  : <CheckCircle size={18} color="#00ff88" />}
                <span style={{ fontWeight: 600 }}>
                  {result.items.length} items ready
                  {result.skipped.length > 0 && ` · ${result.skipped.length} skipped`}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  className="btn-secondary"
                  onClick={() => { setSheets([]); setFileName(''); setError(''); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <X size={15} /> Clear
                </button>
                <button
                  className="btn-primary"
                  disabled={missingDims}
                  onClick={handleLoad}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '8px',
                    opacity: missingDims ? 0.4 : 1, cursor: missingDims ? 'not-allowed' : 'pointer',
                  }}
                >
                  Load {result.items.length} items <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '6px',
};

const tableStyle: React.CSSProperties = {
  width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem',
};

const thStyle: React.CSSProperties = {
  padding: '8px 10px', fontSize: '0.72rem', fontWeight: 600, whiteSpace: 'nowrap',
};

const tdStyle: React.CSSProperties = {
  padding: '8px 10px', whiteSpace: 'nowrap',
};
