import { addDaysToWibKey, endOfMonthWibKey, formatDateLongID, toWibDateKey } from '../lib/date';
import { formatIDR, normalizeWhatsAppPhone } from '../lib/format';
import type { DueDatePreset, Receivable, ReceivableStatus } from './types';

export function resolveDueDatePreset(
  preset: DueDatePreset,
  referenceDateKey: string = toWibDateKey(),
  customDate?: string | null,
): string | null {
  switch (preset) {
    case 'today':
      return referenceDateKey;
    case 'tomorrow':
      return addDaysToWibKey(referenceDateKey, 1);
    case '3_days':
      return addDaysToWibKey(referenceDateKey, 3);
    case '7_days':
      return addDaysToWibKey(referenceDateKey, 7);
    case '14_days':
      return addDaysToWibKey(referenceDateKey, 14);
    case 'end_of_month':
      return endOfMonthWibKey(referenceDateKey);
    case 'custom':
      return customDate || referenceDateKey;
    case 'none':
    default:
      return null;
  }
}

export function computeReceivableStatus(
  outstandingAmount: number,
  paidAmount: number,
  dueDate: string | null,
  todayWibKey: string = toWibDateKey(),
): ReceivableStatus {
  if (outstandingAmount <= 0) return 'paid';
  if (dueDate && dueDate < todayWibKey) return 'overdue';
  if (paidAmount > 0) return 'partially_paid';
  return 'unpaid';
}

export function categorizeReceivableForReminder(
  rec: Receivable,
  todayWibKey: string = toWibDateKey(),
): 'overdue' | 'due_today' | 'upcoming' | 'no_due_date' | 'settled' {
  if (rec.status === 'paid' || rec.status === 'void' || rec.outstanding_amount <= 0) {
    return 'settled';
  }
  if (!rec.due_date) return 'no_due_date';
  if (rec.due_date < todayWibKey) return 'overdue';
  if (rec.due_date === todayWibKey) return 'due_today';
  return 'upcoming';
}

export function getReceivableStatusLabel(status: ReceivableStatus): string {
  switch (status) {
    case 'paid':
      return 'Lunas';
    case 'partially_paid':
      return 'Dibayar Sebagian';
    case 'overdue':
      return 'Terlambat';
    case 'void':
      return 'Dibatalkan';
    case 'unpaid':
    default:
      return 'Belum Lunas';
  }
}

export function buildReminderNotificationText(params: {
  customerName: string;
  outstandingAmount: number;
  status: ReceivableStatus;
  dueDate: string | null;
}): { title: string; message: string } {
  const statusLabel = getReceivableStatusLabel(params.status);
  const dueText = params.dueDate ? formatDateLongID(params.dueDate) : 'Tanpa tanggal jatuh tempo';
  return {
    title: 'Pengingat Tagihan DepotFlow',
    message: `${params.customerName} masih memiliki tagihan ${formatIDR(params.outstandingAmount)}.\n\nStatus: ${statusLabel}.\nJatuh tempo: ${dueText}.\n\nSilakan lakukan penagihan.`,
  };
}

export function buildWhatsAppReminderMessage(params: {
  customerName: string;
  outstandingAmount: number;
  depotName?: string;
  dueDate?: string | null;
}): string {
  const dueInfo = params.dueDate ? ` (jatuh tempo ${formatDateLongID(params.dueDate)})` : '';
  const sender = params.depotName ? `\n\nSalam,\n${params.depotName}` : '';
  return `Halo ${params.customerName}, kami ingin mengingatkan bahwa masih ada tagihan air galon sebesar ${formatIDR(params.outstandingAmount)}${dueInfo} yang belum dibayarkan.\n\nMohon konfirmasi apabila sudah melakukan pembayaran. Terima kasih.${sender}`;
}

export function buildWhatsAppReminderUrl(params: {
  phone: string;
  customerName: string;
  outstandingAmount: number;
  depotName?: string;
  dueDate?: string | null;
}): string {
  const normalized = normalizeWhatsAppPhone(params.phone);
  const text = encodeURIComponent(
    buildWhatsAppReminderMessage({
      customerName: params.customerName,
      outstandingAmount: params.outstandingAmount,
      depotName: params.depotName,
      dueDate: params.dueDate,
    }),
  );
  return normalized ? `https://wa.me/${normalized}?text=${text}` : `https://wa.me/?text=${text}`;
}
