import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { CargoItem } from '../engine/packingAlgorithm';
import { planContainers } from '../engine/multiPacker';
import { Plus, Trash2, ArrowRight, ArrowLeft, Package, AlertTriangle, Boxes } from 'lucide-react';

const BOX_COLORS = [
  '#00d4ff', '#00ff88', '#a855f7', '#ffb800', '#ff6644',
  '#38bdf8', '#4ade80', '#c084fc', '#fbbf24', '#f87171',
];

let idCounter = 1;
function newItem(): CargoItem {
  return {
    id: `item-${idCounter++}`,
    name: `Cargo Box ${idCounter - 1}`,
    length: 60,
    width: 40,
    height: 40,
    weight: 25,
    quantity: 10,
    color: BOX_COLORS[(idCounter - 2) % BOX_COLORS.length],
  };
}

function ItemRow({ item, onUpdate, onDelete, index }: {
  item: CargoItem;
  onUpdate: (updated: CargoItem) => void;
  onDelete: () => void;
  index: number;
}) {
  const update = (field: keyof CargoItem, value: string | number) =>
    onUpdate({ ...item, [field]: value });

  return (
    <div style={{
      background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: '16px', padding: '20px', position: 'relative',
      borderLeft: `3px solid ${item.color || '#00d4ff'}`,
      transition: 'all 0.2s ease',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
        <div style={{
          width: '28px', height: '28px', borderRadius: '8px',
          background: `${item.color}22`, border: `1px solid ${item.color}44`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '0.72rem', fontWeight: 700, color: item.color,
        }}>{index + 1}</div>

        <input
          className="input-field"
          value={item.name}
          onChange={e => update('name', e.target.value)}
          style={{ flex: 1, fontWeight: 600 }}
          placeholder="Cargo name"
        />

        <button onClick={onDelete} style={{
          background: 'rgba(255, 68, 102, 0.1)', border: '1px solid rgba(255, 68, 102, 0.2)',
          borderRadius: '8px', padding: '6px 10px', cursor: 'pointer',
          color: '#ff4466', transition: 'all 0.2s',
        }}>
          <Trash2 size={14} />
        </button>
      </div>

      {/* Dimension row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: '10px' }}>
        {[
          { label: 'Length (cm)', field: 'length', icon: '↔' },
          { label: 'Width (cm)', field: 'width', icon: '↕' },
          { label: 'Height (cm)', field: 'height', icon: '↑' },
          { label: 'Weight (kg)', field: 'weight', icon: '⚖' },
          { label: 'Quantity', field: 'quantity', icon: '#' },
        ].map(({ label, field, icon }) => (
          <div key={field}>
            <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
              {icon} {label}
            </label>
            <input
              type="number"
              className="input-field"
              value={(item as any)[field]}
              min={field === 'quantity' ? 1 : 0.1}
              step={field === 'weight' || field === 'quantity' ? 1 : 0.5}
              onChange={e => update(field as keyof CargoItem, parseFloat(e.target.value) || 0)}
            />
          </div>
        ))}
      </div>

      {/* Volume preview */}
      <div style={{
        marginTop: '12px', fontSize: '0.75rem', color: 'var(--text-secondary)',
        display: 'flex', gap: '16px', flexWrap: 'wrap',
      }}>
        <span>📦 Single vol: <strong style={{ color: 'var(--text-primary)' }}>
          {((item.length * item.width * item.height) / 1_000_000).toFixed(4)} m³
        </strong></span>
        <span>📊 Total vol: <strong style={{ color: item.color }}>
          {((item.length * item.width * item.height * item.quantity) / 1_000_000).toFixed(3)} m³
        </strong></span>
        <span>⚖ Total weight: <strong style={{ color: 'var(--text-primary)' }}>
          {(item.weight * item.quantity).toFixed(0)} kg
        </strong></span>
      </div>
    </div>
  );
}

export default function CargoInputPage() {
  const {
    selectedContainer, cargoItems, setCargoItems,
    setPackingResult, setPackingPlan, mixLots, setMixLots,
  } = useApp();
  const navigate = useNavigate();
  const [items, setItems] = useState<CargoItem[]>(
    cargoItems.length > 0 ? cargoItems : [newItem()]
  );

  const addItem = () => setItems(prev => [...prev, newItem()]);
  const deleteItem = (id: string) => setItems(prev => prev.filter(i => i.id !== id));
  const updateItem = (updated: CargoItem) =>
    setItems(prev => prev.map(i => i.id === updated.id ? updated : i));

  const totalVolume = items.reduce((s, i) => s + i.length * i.width * i.height * i.quantity / 1_000_000, 0);
  const totalWeight = items.reduce((s, i) => s + i.weight * i.quantity, 0);
  const containerVol = selectedContainer
    ? selectedContainer.internalLength * selectedContainer.internalWidth * selectedContainer.internalHeight
    : 0;
  const fillEstimate = containerVol > 0 ? Math.min((totalVolume / containerVol) * 100, 100) : 0;
  const weightPercent = selectedContainer && selectedContainer.maxPayload > 0
    ? Math.min((totalWeight / selectedContainer.maxPayload) * 100, 100)
    : 0;

  const handleCalculate = () => {
    const validItems = items.filter(i =>
      i.length > 0 && i.width > 0 && i.height > 0 && i.quantity > 0
    );
    setCargoItems(validItems);

    // Multi-container booking plan — the planner chooses the container types.
    const plan = planContainers(validItems, { separateLots: !mixLots });
    setPackingPlan(plan);

    // Legacy single-container result (first planned container) — used by the 3D view.
    const first = plan.containers[0];
    if (first) {
      setPackingResult({
        packed: first.packed,
        unpacked: [],
        usedVolume: first.usedVolumeCm3,
        totalVolume: first.capacityVolumeCm3,
        usagePercent: first.usagePercent,
        remainingVolumeCm3: Math.max(0, first.capacityVolumeCm3 - first.usedVolumeCm3),
        totalWeightKg: first.loadedWeightKg,
        itemsFitted: first.packed.length,
        itemsTotal: first.packed.length,
        containerName: first.containerName,
      });
    } else {
      setPackingResult(null);
    }
    navigate('/results');
  };

  return (
    <div className="page-enter bg-grid" style={{ minHeight: '100vh', paddingTop: '64px' }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '40px 24px' }}>

        {/* Header */}
        <div style={{ marginBottom: '32px' }}>
          <button
            onClick={() => navigate('/')}
            style={{
              background: 'none', border: 'none', color: 'var(--text-secondary)',
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
              fontSize: '0.85rem', marginBottom: '16px', padding: 0,
            }}
          >
            <ArrowLeft size={14} /> Back to Container Selection
          </button>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '8px' }}>
            Step 2: Enter <span className="gradient-text">Cargo Details</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Add all cargo types you want to pack. Dimensions in centimetres, weight in kilograms.
          </p>
        </div>

        {/* Container banner — a picked container is shown, otherwise the planner picks. */}
        {selectedContainer ? (
          <div style={{
            background: `${selectedContainer.color}10`, border: `1px solid ${selectedContainer.color}30`,
            borderRadius: '16px', padding: '16px 20px', marginBottom: '28px',
            display: 'flex', alignItems: 'center', gap: '14px',
          }}>
            <span style={{ fontSize: '1.8rem' }}>{selectedContainer.icon}</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: selectedContainer.color }}>
                {selectedContainer.name}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {selectedContainer.internalLength}m × {selectedContainer.internalWidth}m × {selectedContainer.internalHeight}m
                &nbsp;|&nbsp; {selectedContainer.volume} m³ &nbsp;|&nbsp; Max {(selectedContainer.maxPayload / 1000).toFixed(1)}t
              </div>
            </div>
            <button
              onClick={() => navigate('/')}
              style={{
                marginLeft: 'auto', background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px',
                padding: '6px 14px', cursor: 'pointer', color: 'var(--text-secondary)',
                fontSize: '0.8rem',
              }}
            >Change</button>
          </div>
        ) : (
          <div style={{
            background: 'rgba(0,255,136,0.06)', border: '1px solid rgba(0,255,136,0.25)',
            borderRadius: '16px', padding: '16px 20px', marginBottom: '28px',
            display: 'flex', alignItems: 'center', gap: '14px',
          }}>
            <Boxes size={26} color="#00ff88" />
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: '#00ff88' }}>
                Automatic container selection
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                The planner will pick the container types and how many are needed.
              </div>
            </div>
          </div>
        )}

        {/* Live summary bar */}
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '28px',
        }}>
          {(selectedContainer ? [
            {
              label: 'Estimated Volume Fill',
              val: `${fillEstimate.toFixed(1)}%`,
              raw: fillEstimate,
              color: fillEstimate > 90 ? '#ff4466' : fillEstimate > 75 ? '#ffb800' : '#00ff88',
              sub: `${totalVolume.toFixed(2)} m³ of ${containerVol.toFixed(1)} m³`,
            },
            {
              label: 'Weight Usage',
              val: `${weightPercent.toFixed(1)}%`,
              raw: weightPercent,
              color: weightPercent > 90 ? '#ff4466' : weightPercent > 75 ? '#ffb800' : '#00d4ff',
              sub: `${totalWeight.toFixed(0)} kg of ${selectedContainer.maxPayload.toLocaleString()} kg`,
            },
          ] : [
            {
              label: 'Total Cargo Volume',
              val: `${totalVolume.toFixed(2)} m³`,
              raw: 0,
              color: '#00ff88',
              sub: `${items.reduce((s, i) => s + i.quantity, 0)} packages`,
            },
            {
              label: 'Total Cargo Weight',
              val: `${(totalWeight / 1000).toFixed(2)} t`,
              raw: 0,
              color: '#00d4ff',
              sub: `${totalWeight.toFixed(0)} kg gross`,
            },
          ]).map(s => (
            <div key={s.label} className="stat-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{s.label}</span>
                <span style={{ fontSize: '0.9rem', fontWeight: 700, color: s.color }}>{s.val}</span>
              </div>
              <div className="progress-bar-track">
                <div className="progress-bar-fill" style={{ width: `${s.raw}%`, background: s.color }} />
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '6px' }}>{s.sub}</div>
            </div>
          ))}
        </div>

        {/* Warning */}
        {fillEstimate > 100 && (
          <div className="alert-danger" style={{ marginBottom: '20px', display: 'flex', gap: '10px', alignItems: 'center' }}>
            <AlertTriangle size={18} color="#ff4466" />
            <div>
              <strong style={{ color: '#ff4466' }}>Cargo exceeds container volume!</strong>
              <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Not all items will fit. Consider a larger container or reduce cargo.
              </p>
            </div>
          </div>
        )}

        {/* Cargo items */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
          {items.map((item, i) => (
            <ItemRow
              key={item.id}
              item={item}
              index={i}
              onUpdate={updateItem}
              onDelete={() => deleteItem(item.id)}
            />
          ))}
        </div>

        {/* Add item button */}
        <button
          onClick={addItem}
          style={{
            width: '100%', background: 'rgba(255,255,255,0.03)',
            border: '2px dashed rgba(255,255,255,0.1)', borderRadius: '16px',
            padding: '18px', cursor: 'pointer', color: 'var(--text-secondary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
            fontSize: '0.9rem', transition: 'all 0.2s ease', marginBottom: '32px',
          }}
          onMouseEnter={e => (e.currentTarget.style.borderColor = 'rgba(0,212,255,0.3)')}
          onMouseLeave={e => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)')}
        >
          <Plus size={18} /> Add Another Cargo Type
        </button>

        {/* Summary + CTA */}
        <div style={{
          background: 'rgba(0,212,255,0.05)', border: '1px solid rgba(0,212,255,0.15)',
          borderRadius: '20px', padding: '24px', display: 'flex',
          alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px',
        }}>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Ready to pack</div>
            <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>
              <Package size={16} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
              {items.reduce((s, i) => s + i.quantity, 0).toLocaleString()} total items across {items.length} cargo type{items.length !== 1 ? 's' : ''}
            </div>
            <label style={{
              display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '10px',
              fontSize: '0.82rem', color: 'var(--text-secondary)', cursor: 'pointer',
            }}>
              <input
                type="checkbox"
                checked={mixLots}
                onChange={(e) => setMixLots(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#00d4ff', cursor: 'pointer' }}
              />
              Mix lots in the same containers
              <span style={{ color: 'var(--text-secondary)', opacity: 0.7 }}>
                (unchecked = each lot kept separate)
              </span>
            </label>
          </div>
          <button
            className="btn-primary"
            onClick={handleCalculate}
            disabled={items.length === 0}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '10px',
              fontSize: '1rem', padding: '14px 32px',
            }}
          >
            Calculate Packing <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
