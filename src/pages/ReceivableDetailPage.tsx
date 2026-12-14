import { Bell, MessageCircle, Save } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Textarea } from '../components/ui/Input';
import { db } from '../data/dexieDb';
import { buildWhatsAppReminderUrl, getReceivableStatusLabel, resolveDueDatePreset } from '../domain/reminders';
import type { DueDatePreset } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import { useProfile } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { formatDateDDMMYYYY, formatDateLongID, formatDateTimeWIB, toWibDateKey } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { updateReceivableDetails } from '../services/receivableService';
import { logWhatsAppReminderPrepared } from '../services/reminderService';

export const ReceivableDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';
  const profile = useProfile(ownerId);

  const detail = useLiveQuery(async () => {
    if (!id) return null;
    const rec = await db.receivables.get(id);
    if (!rec) return null;
    const [customer, sale, allocations, logs] = await Promise.all([
      db.customers.get(rec.customer_id),
      db.sales.get(rec.sale_id),
      db.payment_allocations.where('receivable_id').equals(id).toArray(),
      db.notifications.where('receivable_id').equals(id).toArray(),
    ]);
    const payments = await Promise.all(allocations.map((a) => db.payments.get(a.payment_id)));
    return {
      rec,
      customer,
      sale,
      allocations,
      payments: payments.filter(Boolean),
      logs: logs.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  }, [id]);

  const [dueDate, setDueDate] = useState('');
  const [noDueDate, setNoDueDate] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!detail) return;
    setDueDate(detail.rec.due_date ?? '');
    setNoDueDate(detail.rec.due_date === null);
    setReminderEnabled(detail.rec.reminder_enabled);
    setNotes(detail.rec.notes);
  }, [detail]);

  if (!detail) {
    return (
      <AppShell title="Detail Piutang" showBack backTo="/receivables">
        <Card>
          <p className="text-sm text-slate-500 dark:text-[#98989D]">Data piutang tidak ditemukan...</p>
        </Card>
      </AppShell>
    );
  }

  const { rec, customer, sale, allocations, payments, logs } = detail;

  const applyPreset = (preset: DueDatePreset) => {
    const resolved = resolveDueDatePreset(preset, toWibDateKey());
    if (resolved === null) {
      setNoDueDate(true);
      setDueDate('');
    } else {
      setNoDueDate(false);
      setDueDate(resolved);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateReceivableDetails(ownerId, rec.id, {
        due_date: noDueDate ? null : dueDate || null,
        reminder_enabled: reminderEnabled,
        notes,
      });
      showToast('Pengaturan tagihan diperbarui');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const waUrl = buildWhatsAppReminderUrl({
    phone: customer?.phone ?? '',
    customerName: customer?.name ?? 'Pelanggan',
    outstandingAmount: rec.outstanding_amount,
    depotName: profile?.business_name,
    dueDate: rec.due_date,
  });

  return (
    <AppShell
      title="Detail Piutang"
      subtitle={sale?.invoice_number ?? ''}
      showBack
      backTo="/receivables"
    >
      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <Link
                to={`/customers/${rec.customer_id}`}
                className="text-base font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                {customer?.name ?? 'Pelanggan'}
              </Link>
              <p className="text-xs text-slate-500 dark:text-[#98989D]">
                {sale ? (
                  <Link to={`/transactions/${sale.id}`} className="hover:underline">
                    Invoice {sale.invoice_number} · {formatDateDDMMYYYY(sale.transaction_date)}
                  </Link>
                ) : (
                  '-'
                )}
              </p>
            </div>
            <Badge
              variant={
                rec.status === 'paid'
                  ? 'success'
                  : rec.status === 'overdue'
                    ? 'danger'
                    : rec.status === 'partially_paid'
                      ? 'warning'
                      : 'neutral'
              }
            >
              {getReceivableStatusLabel(rec.status)}
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] p-3">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Total Tagihan</p>
              <p className="tabular-nums text-sm font-bold">{formatIDR(rec.total_amount)}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Sudah Dibayar</p>
              <p className="tabular-nums text-sm font-bold text-emerald-600 dark:text-emerald-400">{formatIDR(rec.paid_amount)}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Sisa Utang</p>
              <p className="tabular-nums text-sm font-extrabold text-rose-600 dark:text-rose-400">
                {formatIDR(rec.outstanding_amount)}
              </p>
            </div>
          </div>

          {rec.outstanding_amount > 0 && rec.status !== 'void' && (
            <div className="grid grid-cols-2 gap-2">
              <Link to={`/payments/collect?customerId=${rec.customer_id}&receivableId=${rec.id}`}>
                <Button fullWidth>Terima Pembayaran</Button>
              </Link>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void logWhatsAppReminderPrepared(
                    ownerId,
                    rec.customer_id,
                    rec.id,
                    customer?.name ?? 'Pelanggan',
                    rec.outstanding_amount,
                  );
                }}
              >
                <Button variant="secondary" fullWidth>
                  <MessageCircle className="h-4 w-4" />
                  Tagih via WhatsApp
                </Button>
              </a>
            </div>
          )}
        </Card>

        {rec.status !== 'paid' && rec.status !== 'void' && (
          <Card>
            <form onSubmit={handleSave} className="space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Jatuh Tempo & Pengingat</h2>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'today' as const, label: 'Hari ini' },
                  { id: 'tomorrow' as const, label: 'Besok' },
                  { id: '3_days' as const, label: '3 hari' },
                  { id: '7_days' as const, label: '7 hari' },
                  { id: '14_days' as const, label: '14 hari' },
                  { id: 'end_of_month' as const, label: 'Akhir bulan' },
                  { id: 'none' as const, label: 'Tanpa jatuh tempo' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className="rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#1C1C1E] px-3 py-1 text-xs font-semibold text-slate-600 dark:text-[#AEAEB2] hover:border-indigo-600 dark:border-indigo-400"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {!noDueDate && (
                <Input
                  type="date"
                  label="Tanggal Jatuh Tempo"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  hint={dueDate ? `Jatuh tempo: ${formatDateLongID(dueDate)}` : undefined}
                />
              )}

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-900 dark:text-[#F5F5F7]">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600 dark:accent-indigo-400"
                />
                Aktifkan pengingat harian otomatis hingga lunas
              </label>

              <Textarea
                label="Catatan Tagihan"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />

              <Button type="submit" fullWidth loading={saving}>
                <Save className="h-4 w-4" />
                Simpan Pengaturan Piutang
              </Button>
            </form>
          </Card>
        )}

        <Card className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Alokasi Pembayaran ({allocations.length})</h2>
          {allocations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#98989D]">Belum ada pembayaran dialokasikan ke tagihan ini.</p>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {allocations.map((a) => {
                const p = payments.find((x) => x?.id === a.payment_id);
                return (
                  <div key={a.id} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-[#F5F5F7]">
                        {p ? formatDateTimeWIB(p.payment_date) : '-'}
                      </p>
                      <p className="text-slate-500 dark:text-[#98989D]">{p?.payment_method.toUpperCase()}</p>
                    </div>
                    <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                      {formatIDR(a.allocated_amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
            <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Log Pengingat ({logs.length})
          </h2>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#98989D]">Belum ada riwayat pengingat untuk tagihan ini.</p>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {logs.map((l) => (
                <div key={l.id} className="py-2 text-xs">
                  <div className="flex justify-between font-semibold text-slate-900 dark:text-[#F5F5F7]">
                    <span>{l.title}</span>
                    <span className="text-slate-500 dark:text-[#98989D]">{formatDateTimeWIB(l.created_at)}</span>
                  </div>
                  <p className="mt-0.5 whitespace-pre-line text-slate-600 dark:text-[#AEAEB2]">{l.message}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
};
