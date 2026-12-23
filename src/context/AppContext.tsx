import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import type { CargoItem, PackingResult } from '../engine/packingAlgorithm';
import type { PackingPlan } from '../engine/multiPacker';
import type { RateCard } from '../engine/costCalculator';
import type { ContainerSpec } from '../data/containers';
import type { SkippedRow } from '../engine/importParser';

interface AppState {
  selectedContainer: ContainerSpec | null;
  cargoItems: CargoItem[];
  /** Legacy single-container result (kept for the 3D view). */
  packingResult: PackingResult | null;
  /** Full multi-container booking plan (Step 3). */
  packingPlan: PackingPlan | null;
  /** Keep each lot in its own containers (default true). */
  mixLots: boolean;
  /** Freight rates entered by the user (Step 5). Never prefilled. */
  rateCard: RateCard;
  skippedRows: SkippedRow[];
  setSelectedContainer: (c: ContainerSpec | null) => void;
  setCargoItems: (items: CargoItem[]) => void;
  setPackingResult: (r: PackingResult | null) => void;
  setPackingPlan: (p: PackingPlan | null) => void;
  setMixLots: (v: boolean) => void;
  setRateCard: (r: RateCard) => void;
  setSkippedRows: (rows: SkippedRow[]) => void;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [selectedContainer, setSelectedContainer] = useState<ContainerSpec | null>(null);
  const [cargoItems, setCargoItems] = useState<CargoItem[]>([]);
  const [packingResult, setPackingResult] = useState<PackingResult | null>(null);
  const [packingPlan, setPackingPlan] = useState<PackingPlan | null>(null);
  const [mixLots, setMixLots] = useState(false);
  const [rateCard, setRateCard] = useState<RateCard>({ currency: 'INR', freight: {} });
  const [skippedRows, setSkippedRows] = useState<SkippedRow[]>([]);

  return (
    <AppContext.Provider value={{
      selectedContainer,
      cargoItems,
      packingResult,
      packingPlan,
      mixLots,
      rateCard,
      skippedRows,
      setSelectedContainer,
      setCargoItems,
      setPackingResult,
      setPackingPlan,
      setMixLots,
      setRateCard,
      setSkippedRows,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
