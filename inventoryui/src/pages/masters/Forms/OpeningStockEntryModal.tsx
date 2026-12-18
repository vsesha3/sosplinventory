import React, { useEffect, useState } from 'react';
import {
  Modal, Paper, Box, Text, Group, Button, Grid, Badge, NumberInput, Alert, Textarea,
} from '@mantine/core';
import type { DateValue } from '@mantine/dates';
import { IconBuildingWarehouse, IconInfoCircle } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import dayjs from 'dayjs';
import api from '../../../services/api';
import FormHeader from '../../common/Formheader';
import { FormTextInput } from '../../../components/common/FormTextInput';
import { FormSelect } from '../../../components/common/FormSelect';
import { FormDatePicker } from '../../../components/common/FormDatePicker';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import type { InwardType, MaterialReceiptRequest } from '../../../types/api.types';

// ── Opening Stock — one material, opened from the Raw Material master (edit mode) ──
// Works for RM and PM items (both live in the RM master, told apart by materialType).
// Saved through the Material Inward endpoint as a NEW receipt with stockTransfer = true.

const SAVE_ENDPOINT = '/api/inventory/material-receipt/save';

// Opening stock is always recorded against supplier "Swathi" (business partner code 39)
const OPENING_STOCK_SUPPLIER_ID = '39';

const INWARD_TYPE_OPTIONS: { value: InwardType; label: string }[] = [
  { value: 'BYPO',      label: 'BY PO (By Purchase Order)' },
  { value: 'JOBINWARD', label: 'JOB INWARD (Job Inward)' },
];

export interface OpeningStockEntryModalProps {
  opened:        boolean;
  onClose:       () => void;
  rmId:          number | null;
  rmName:        string;
  rmCode:        string;
  materialType:  string | null;   // RM / PM / MI
  uomId:         string | null;
  uomName?:      string;
  avgRate?:      string;          // master average rate — sent as the received rate
  onSaved?:      () => void;
}

const MATERIAL_TYPE_LABELS: Record<string, string> = {
  RM: 'Raw Material', PM: 'Packing Material', MI: 'Miscellaneous',
};
const MATERIAL_TYPE_COLORS: Record<string, string> = { RM: 'blue', PM: 'grape', MI: 'gray' };

// RM master type → inward poType
const toPoType = (materialType: string | null) =>
  materialType === 'PM' ? 'PACKING_MATERIAL' : 'RAW_MATERIAL';

const OpeningStockEntryModal: React.FC<OpeningStockEntryModalProps> = ({
  opened, onClose, rmId, rmName, rmCode, materialType, uomId, uomName, avgRate, onSaved,
}) => {
  const [inwardType, setInwardType]       = useState<InwardType>('BYPO');
  const [qty, setQty]                     = useState<number | ''>('');
  const [stockDate, setStockDate]         = useState<DateValue>(new Date());
  const [previousLotNo, setPreviousLotNo] = useState('');
  const [remarks, setRemarks]             = useState('');
  const [saving, setSaving]               = useState(false);

  const [confirmOpen, setConfirmOpen]           = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Fresh form each time it opens
  useEffect(() => {
    if (!opened) return;
    setInwardType('BYPO');
    setQty(''); setStockDate(new Date()); setPreviousLotNo(''); setRemarks('');
    setValidationErrors([]);
  }, [opened]);

  // Mandatory: Quantity and Previous Lot No
  const validate = (): string[] => {
    const errors: string[] = [];
    if (rmId == null)                          errors.push('Save the material before entering opening stock');
    if (qty === '' || Number(qty) <= 0)        errors.push('Quantity must be greater than 0');
    if (!previousLotNo.trim())                 errors.push('Previous Lot No is required');
    if (stockDate && dayjs(stockDate).isAfter(dayjs(), 'day'))
                                               errors.push('Stock Date cannot be in the future');
    return errors;
  };

  const handleSubmit = () => {
    setValidationErrors(validate());
    setConfirmOpen(true);
  };

  // Same request as Material Inward → new receipt (receiptDetId null), one line
  const buildPayload = (): MaterialReceiptRequest => {
    const date = dayjs(stockDate ?? new Date()).startOf('day').toDate().toISOString();
    const qtyStr = Number(qty).toFixed(2);
    return {
      inwardType,
      actualDateTimeOfReceipt: date,
      dateTimeOfReceipt:       date,
      grnNo:                   '',
      ircNo:                   '',
      supplierId:              OPENING_STOCK_SUPPLIER_ID,
      transporterId:           null,
      stnCommercialInvoiceNo:  '',
      invoiceDate:             date,
      modvatCopyNo:            '',
      sapPo:                   '',
      lrNumber:                '',
      poRefNo:                 '',
      poDate:                  '',
      poType:                  toPoType(materialType),
      freight:                 '',
      freightGst:              '',
      receiptDetId:            null,          // always a new receipt
      stockTransfer:           true,          // opening stock from the legacy system
      remarks:                 remarks.trim() || null,
      lines: [{
        receiptId:            '',
        poDetId:              '',
        poRmCode:             String(rmId),   // material id, as job-inward lines send it
        poRmName:             rmName,
        poUom:                uomId ?? '',
        rmOrderQty:           qtyStr,
        rmReceivedQty:        qtyStr,
        sgst:                 '0.00',
        cgst:                 '0.00',
        igst:                 '0.00',
        receivedRate:         avgRate ?? '',
        expectedDeliveryDate: date,
        actualDeliveryDate:   date,
        inspectedBy:          '',
        approvedBy:           '',
        lotNumber:            previousLotNo.trim(),
      }],
    };
  };

  const save = async () => {
    const payload = buildPayload();
    setSaving(true);
    try {
      await api.post(SAVE_ENDPOINT, payload);
      notifications.show({
        color: 'green',
        title: 'Opening stock saved',
        message: `${payload.lines[0].rmReceivedQty} ${uomName ?? ''} added for ${rmName} (lot ${previousLotNo.trim()})`,
      });
      onSaved?.();
      onClose();
    } catch (err: any) {
      notifications.show({
        color: 'red',
        title: 'Opening stock not saved',
        message: err?.response?.data?.message || 'Failed to save opening stock.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        opened={opened}
        onClose={onClose}
        title={null}
        size="lg"
        padding={0}
        radius="md"
        withCloseButton={false}
        zIndex={300}   // above the Raw Material form (200)
        styles={{ body: { padding: 0 } }}
      >
        <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
          <FormHeader
            title="Opening Stock Entry"
            icon={<IconBuildingWarehouse size={18} color="white" />}
            color="#4a6fa5"
            badge="New Entry"
            badgeColor="green"
            onClose={onClose}
          />

          <Box p="lg">
            {/* Material (read-only context) */}
            <Paper withBorder p="sm" mb="md" radius="sm" style={{ backgroundColor: 'var(--mantine-color-gray-0)' }}>
              <Group justify="space-between" wrap="nowrap">
                <Box style={{ minWidth: 0 }}>
                  <Text size="xs" c="dimmed">Material</Text>
                  <Text size="sm" fw={600} truncate>
                    {rmCode ? `${rmCode} — ` : ''}{rmName || '—'}
                  </Text>
                </Box>
                <Group gap={6} wrap="nowrap">
                  {materialType && (
                    <Badge size="sm" variant="light" tt="none" color={MATERIAL_TYPE_COLORS[materialType] ?? 'gray'}>
                      {MATERIAL_TYPE_LABELS[materialType] ?? materialType}
                    </Badge>
                  )}
                  {uomName && <Badge size="sm" variant="outline" color="gray" tt="none">{uomName}</Badge>}
                </Group>
              </Group>
            </Paper>

            <Grid columns={12} gutter="sm">
              <Grid.Col span={6}>
                <FormSelect
                  label="Inward Type"
                  value={inwardType}
                  onChange={v => setInwardType((v as InwardType) ?? 'BYPO')}
                  data={INWARD_TYPE_OPTIONS}
                  required
                />
              </Grid.Col>
              <Grid.Col span={6}>
                <FormDatePicker
                  label="Stock Date"
                  value={stockDate}
                  onChange={setStockDate}
                  placeholder="Today"
                  maxDate={new Date()}
                />
              </Grid.Col>
              <Grid.Col span={6}>
                <NumberInput
                  label="Quantity"
                  withAsterisk
                  size="sm"
                  placeholder="0.00"
                  value={qty}
                  onChange={v => setQty(v === '' ? '' : Number(v))}
                  min={0}
                  decimalScale={2}
                  hideControls
                  rightSection={uomName ? <Text size="xs" c="dimmed" pr={6}>{uomName}</Text> : undefined}
                  rightSectionWidth={uomName ? 50 : undefined}
                  styles={{ input: { textAlign: 'right' } }}
                />
              </Grid.Col>
              <Grid.Col span={6}>
                <FormTextInput
                  label="Previous Lot No"
                  value={previousLotNo}
                  onChange={e => setPreviousLotNo(e.target.value)}
                  placeholder="Lot the stock is transferred from"
                  required
                />
              </Grid.Col>
              <Grid.Col span={12}>
                <Textarea
                  label="Remarks"
                  size="sm"
                  value={remarks}
                  onChange={e => setRemarks(e.currentTarget.value)}
                  placeholder="Optional"
                  rows={2}
                  maxLength={250}   // sos_material_receipt_det_t.remark is 250
                />
              </Grid.Col>
            </Grid>

            <Alert icon={<IconInfoCircle size={14} />} color="blue" variant="light" mt="md" p="xs">
              <Text size="xs">
                Saved as a new inward receipt marked as stock transfer. Stock Date is optional —
                today's date is used when it is left blank.
              </Text>
            </Alert>
          </Box>

          <Box px="lg" py="sm" style={{ borderTop: '1px solid var(--mantine-color-gray-3)' }}>
            <Group justify="flex-end" gap="sm">
              <Button variant="light" size="sm" color="red" onClick={onClose}>Cancel</Button>
              <Button size="sm" color="blue" loading={saving} onClick={handleSubmit}>Save</Button>
            </Group>
          </Box>
        </Paper>
      </Modal>

      <ConfirmDialog
        opened={confirmOpen}
        onClose={() => { setConfirmOpen(false); setValidationErrors([]); }}
        onConfirm={save}
        message={`Add opening stock of ${qty || 0} ${uomName ?? ''} for ${rmName}?`}
        confirmLabel="Save"
        errors={validationErrors}
        zIndex={350}
      />
    </>
  );
};

export default OpeningStockEntryModal;
