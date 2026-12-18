import { useState } from 'react';
import api from '../../services/api';
import ProductionEntryForm, { fetchProductionCapacity, getCapacityBlockers } from './ProductionEntryForm';
import type { ProductionEntryFormData, ProductionCapacity } from './ProductionEntryForm';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import type { SaveStatus } from '../common/Savestatusbanner';

// ── Finished goods entry flow, shared by Production Plan and Production Entry pages ──
// start(plan) → capacity check → blocker popup, or the entry form → POST production-output.

interface EntryPlan {
  productionPlanId: number;
  woCode?:          string | null;
}

interface Options {
  // Reports save progress to the page's SaveStatusBanner
  onStatus: (status: SaveStatus, message: string) => void;
  // Called after a successful save (e.g. to refresh the list)
  onSaved?: () => void;
}

export function useFinishedGoodsEntry({ onStatus, onSaved }: Options) {
  const [plan, setPlan]         = useState<EntryPlan | null>(null);
  const [open, setOpen]         = useState(false);
  const [checking, setChecking] = useState(false);
  const [capacity, setCapacity] = useState<ProductionCapacity | null>(null);
  const [errors, setErrors]     = useState<string[]>([]);

  // Check the plan's capacity first — open the form only if production can be entered
  const start = async (p: EntryPlan) => {
    setPlan(p);
    setChecking(true);
    try {
      const cap = await fetchProductionCapacity(p.productionPlanId);
      const blockers = getCapacityBlockers(cap);
      if (blockers.length) {
        setErrors(blockers);
        return;
      }
      setCapacity(cap);
      setOpen(true);
    } catch (err: any) {
      setErrors([err?.response?.data?.message || 'Failed to load production capacity for this plan.']);
    } finally {
      setChecking(false);
    }
  };

  const close = () => { setOpen(false); setCapacity(null); };

  const save = async (entry: ProductionEntryFormData) => {
    onStatus('saving', '');
    try {
      const res = await api.post('/api/inventory/production-plan/production-output', entry);
      // Endpoint returns the saved SosProductionOutput directly (no ApiResponse wrapper)
      const saved = res.data?.data ?? res.data;
      close();
      onStatus('success', saved?.fgLotNo
        ? `Finished goods saved — FG Lot No: ${saved.fgLotNo}`
        : 'Finished goods saved.');
      onSaved?.();
    } catch (err: any) {
      onStatus('error', err?.response?.data?.message || 'Failed to save finished goods entry.');
    }
  };

  const node = (
    <>
      <ProductionEntryForm
        opened={open}
        onClose={close}
        onSave={save}
        productionPlanId={plan?.productionPlanId ?? null}
        woCode={plan?.woCode ?? null}
        capacity={capacity}
      />

      {/* Shown instead of the form when the plan can't take a finished goods entry */}
      <ConfirmDialog
        opened={errors.length > 0}
        onClose={() => setErrors([])}
        onConfirm={() => { }}
        message=""
        errors={errors}
        errorTitle="Finished goods can't be entered for this plan"
        errorButtonLabel="OK"
      />
    </>
  );

  return { start, checking, node };
}
