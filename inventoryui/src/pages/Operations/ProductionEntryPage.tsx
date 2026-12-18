import React, { useCallback, useEffect, useState } from 'react';
import {
  Title, Text, Box, Alert, Table, Checkbox, Button, Tooltip, Badge,
} from '@mantine/core';
import { IconAlertCircle, IconPlus } from '@tabler/icons-react';
import api from '../../services/api';
import MasterTable from '../../components/common/MasterTable';
import type { ColumnDef } from '../../components/common/MasterTable';
import SaveStatusBanner from '../common/Savestatusbanner';
import type { SaveStatus } from '../common/Savestatusbanner';
import ProductionPlanPickerModal from './ProductionPlanPickerModal';
import type { ProductionPlanApiData } from '../../types/production.types';
import { useFinishedGoodsEntry } from './useFinishedGoodsEntry';

// ── Production Entry — finished goods (production output) saved against plans ──
// List of sos_fg_produced_t records. "New Entry" → pick a plan → capacity check
// → Finished Goods form → POST /api/inventory/production-plan/production-output.

// Returns List<SosProductionOutput> (plain array, no paging / keyword) — search and
// paging are done here. A paged ApiResponse<PagedResponse<…>> is also handled.
const LIST_ENDPOINT = '/api/inventory/production-plan/production-outputs';

const PAGE_SIZE = 10;

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ProductionOutputRow {
  fgProducedId:     number;
  productionPlanId: number | null;
  woCode:           string | null;
  productName:      string | null;
  fgLotNo:          string | null;
  productionLotNo:  string | null;
  productionDate:   string | null;
  producedQty:      number | null;
  validatedBy:      string | null;
  remarks:          string | null;
  createdAt:        string | null;
}

// Decimal fields arrive as a number or as { source, parsedValue }
const toNum = (v: any): number | null => {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'object') {
    const n = v.parsedValue ?? (v.source != null ? Number(v.source) : null);
    return n != null && !isNaN(n) ? Number(n) : null;
  }
  const n = Number(v);
  return isNaN(n) ? null : n;
};

// Field names follow SosProductionOutput; joined names (woCode, productName,
// validatedByName) are picked up if the list API returns them
const mapRow = (d: any): ProductionOutputRow => ({
  fgProducedId:     d.fgProducedId,
  productionPlanId: d.productionPlanId ?? null,
  woCode:           d.woCode ?? null,
  productName:      d.productName ?? null,
  fgLotNo:          d.fgLotNo ?? null,
  productionLotNo:  d.productionLotNo ?? null,
  productionDate:   d.productionDate ?? null,
  producedQty:      toNum(d.producedQty),
  validatedBy:      d.validatedByName ?? d.validatedBy ?? d.createdBy ?? null,
  remarks:          d.remarks ?? null,
  createdAt:        d.createdAt ?? null,
});

const COLUMNS: ColumnDef[] = [
  { key: 'fgProducedId',     label: 'FG ID',            width: 70  },
  { key: 'fgLotNo',          label: 'FG Lot No',        width: 200 },
  { key: 'productionDate',   label: 'Production Date',  width: 150 },
  { key: 'productionPlanId', label: 'Plan ID',          width: 80  },
  { key: 'woCode',           label: 'WO Code',          width: 170 },
  { key: 'productName',      label: 'Product',          width: 180 },
  { key: 'producedQty',      label: 'Produced Qty',     width: 110, align: 'right' },
  { key: 'validatedBy',      label: 'Validated By',     width: 140 },
  { key: 'remarks',          label: 'Remarks',          width: 180, wrap: true },
];

const fmtDateTime = (val: string | null): string => {
  if (!val) return '—';
  const d = new Date(val);
  if (isNaN(d.getTime())) return val;
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

const dash = (v: string | number | null | undefined) =>
  v != null && v !== '' ? String(v) : '—';

// ── Page ──────────────────────────────────────────────────────────────────────

const ProductionEntryPage: React.FC = () => {
  const [data, setData]                   = useState<ProductionOutputRow[]>([]);
  // Full list when the API returns a plain array (searched/paged client-side)
  const [allRows, setAllRows]             = useState<ProductionOutputRow[]>([]);
  const [serverPaged, setServerPaged]     = useState(false);
  const [loading, setLoading]             = useState(false);
  const [error, setError]                 = useState<string | null>(null);
  const [searchInput, setSearchInput]     = useState('');
  const [keyword, setKeyword]             = useState('');
  const [selected, setSelected]           = useState<number[]>([]);
  const [page, setPage]                   = useState(1);
  const [totalPages, setTotalPages]       = useState(1);
  const [totalElements, setTotalElements] = useState(0);

  const [pickerOpen, setPickerOpen]   = useState(false);
  const [saveStatus, setSaveStatus]   = useState<SaveStatus>('idle');
  const [saveMessage, setSaveMessage] = useState('');

  // ── Fetch ─────────────────────────────────────────────────────────────────

  const fetchData = useCallback(async (currentPage: number, currentKeyword: string) => {
    setLoading(true);
    setError(null);
    setSelected([]);
    try {
      const params: Record<string, any> = {
        page: currentPage - 1,
        size: PAGE_SIZE,
        ...(currentKeyword.trim() ? { keyword: currentKeyword.trim() } : {}),
      };
      const res = await api.get(LIST_ENDPOINT, { params });
      const d   = res.data?.data ?? res.data;

      if (Array.isArray(d)) {
        // Newest first
        setServerPaged(false);
        setAllRows(d.map(mapRow).sort((a, b) => b.fgProducedId - a.fgProducedId));
      } else if (d?.content) {
        setServerPaged(true);
        setData(d.content.map(mapRow));
        setTotalPages(d.totalPages ?? 1);
        setTotalElements(d.totalElements ?? 0);
      } else {
        setAllRows([]);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to fetch production entries.');
      setData([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Plain-array API: fetch once (and on refresh / after save).
  // Paged API: fetch per page / keyword.
  useEffect(() => { fetchData(1, ''); }, [fetchData]);
  useEffect(() => {
    if (serverPaged) fetchData(page, keyword);
  }, [serverPaged, page, keyword, fetchData]);

  // Client-side search + paging over the full list
  useEffect(() => {
    if (serverPaged) return;
    const q = keyword.trim().toLowerCase();
    const filtered = q
      ? allRows.filter(r =>
          [r.fgProducedId, r.fgLotNo, r.productionLotNo, r.productionPlanId,
           r.woCode, r.productName, r.validatedBy, r.remarks]
            .some(v => v != null && String(v).toLowerCase().includes(q)))
      : allRows;
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    setTotalPages(pages);
    setTotalElements(filtered.length);
    setData(filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
  }, [serverPaged, allRows, keyword, page]);

  useEffect(() => {
    const timer = setTimeout(() => { setKeyword(searchInput); setPage(1); }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // ── New entry: plan picker → capacity check → form ───────────────────────

  const fgEntry = useFinishedGoodsEntry({
    onStatus: (status, message) => { setSaveStatus(status); setSaveMessage(message); },
    onSaved:  () => fetchData(page, keyword),
  });

  const handlePlanPicked = (plan: ProductionPlanApiData) => {
    fgEntry.start({ productionPlanId: plan.productionPlanId, woCode: plan.woCode });
  };

  // ── Selection ─────────────────────────────────────────────────────────────

  const allIds       = data.map(d => d.fgProducedId);
  const allSelected  = allIds.length > 0 && allIds.every(id => selected.includes(id));
  const someSelected = allIds.some(id => selected.includes(id)) && !allSelected;

  const toggleAll = () =>
    allSelected
      ? setSelected(prev => prev.filter(id => !allIds.includes(id)))
      : setSelected(prev => [...new Set([...prev, ...allIds])]);

  const toggleRow = (id: number) =>
    setSelected(prev => (prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]));

  // ── Rows ──────────────────────────────────────────────────────────────────

  const rows = data.map(item => {
    const isSel = selected.includes(item.fgProducedId);
    return (
      <Table.Tr key={item.fgProducedId} bg={isSel ? 'var(--mantine-color-blue-0)' : undefined}>
        <Table.Td>
          <Checkbox checked={isSel} onChange={() => toggleRow(item.fgProducedId)} size="sm" />
        </Table.Td>
        <Table.Td><Text size="xs" fw={500} c="blue">{item.fgProducedId}</Text></Table.Td>
        <Table.Td>
          {item.fgLotNo
            ? <Badge size="sm" variant="light" color="teal" tt="none">{item.fgLotNo}</Badge>
            : <Text size="xs" c="dimmed">—</Text>}
          {item.productionLotNo && (
            <Text size="10px" c="dimmed">Prod Lot: {item.productionLotNo}</Text>
          )}
        </Table.Td>
        <Table.Td><Text size="xs">{fmtDateTime(item.productionDate)}</Text></Table.Td>
        <Table.Td><Text size="xs">{dash(item.productionPlanId)}</Text></Table.Td>
        <Table.Td><Text size="xs" fw={500}>{dash(item.woCode)}</Text></Table.Td>
        <Table.Td><Text size="xs">{dash(item.productName)}</Text></Table.Td>
        <Table.Td ta="right">
          <Text size="xs" fw={600}>{item.producedQty != null ? item.producedQty.toFixed(2) : '—'}</Text>
        </Table.Td>
        <Table.Td><Text size="xs">{dash(item.validatedBy)}</Text></Table.Td>
        <Table.Td><Text size="xs">{dash(item.remarks)}</Text></Table.Td>
      </Table.Tr>
    );
  });

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <Box p="md" style={{ width: '100%', overflowX: 'auto' }}>

      <Box mb="md">
        <Title order={3}>Production Entry</Title>
        <Text c="dimmed" size="sm">Finished goods produced against production plans</Text>
      </Box>

      {error && (
        <Alert icon={<IconAlertCircle size={16} />} color="red" mb="md">{error}</Alert>
      )}

      <MasterTable
        columns={COLUMNS}
        rows={rows}
        colSpan={COLUMNS.length + 1}
        totalElements={totalElements}
        loading={loading}
        page={page}
        totalPages={totalPages}
        pageSize={PAGE_SIZE}
        onPageChange={val => { setPage(val); setSelected([]); }}
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search by FG lot no, WO code, product..."
        allSelected={allSelected}
        someSelected={someSelected}
        onToggleSelectAll={toggleAll}
        selectedCount={selected.length}
        onRefresh={() => fetchData(page, keyword)}
        showCrudActions={false}
        extraActions={
          <Tooltip label="Pick a production plan and enter the finished goods produced">
            <Button size="xs" leftSection={<IconPlus size={14} />}
              loading={fgEntry.checking}
              onClick={() => setPickerOpen(true)}>
              New Entry
            </Button>
          </Tooltip>
        }
      />

      {!loading && data.length === 0 && (
        <Text size="sm" c="dimmed" ta="center" py="md">No production entries found.</Text>
      )}

      <ProductionPlanPickerModal
        opened={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handlePlanPicked}
        blockRequested={false}
        title="Select Production Plan for Finished Goods"
      />

      {fgEntry.node}

      <SaveStatusBanner
        status={saveStatus}
        successMessage={saveMessage}
        errorMessage={saveMessage}
        onDismiss={() => setSaveStatus('idle')}
      />
    </Box>
  );
};

export default ProductionEntryPage;
