import { Ban, Edit3, MessageCircle, Save } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/Dialog';
import { CurrencyInput, Input, Select, Textarea } from '../components/ui/Input';
import { db } from '../data/dexieDb';
import { useAuth } from '../hooks/useAuth';
import { useCustomers, useProfile } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { formatDateDDMMYYYY, formatDateTimeWIB, toWibDateKey, wibDateInputToIso } from '../lib/date';
import { formatIDR, normalizeWhatsAppPhone } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { editSale, voidSale } from '../services/salesService';

export const TransactionDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';

  const profile = useProfile(ownerId);
  const customers = (useCustomers(ownerId) ?? []).filter((c) => c.is_active);

  const detail = useLiveQuery(async () => {
    if (!id) return null;
    const sale = await db.sales.get(id);
    if (!sale) return null;
    const [items, customer, receivable, allocations] = await Promise.all([
      db.sale_items.where('sale_id').equals(id).toArray(),
      sale.customer_id ? db.customers.get(sale.customer_id) : Promise.resolve(undefined),
      db.receivables.where('sale_id').equals(id).first(),
      db.payment_allocations.where('sale_id').equals(id).toArray(),
    ]);
    const payments = await Promise.all(allocations.map((a) => db.payments.get(a.payment_id)));
    return { sale, items, customer, receivable, allocations, payments: payments.filter(Boolean) };
  }, [id]);

  const [editing, setEditing] = useState(false);
  const [editCustomerId, setEditCustomerId] = useState('');
  const [editQty, setEditQty] = useState(1);
  const [editPrice, setEditPrice] = useState(5000);
  const [editDiscount, setEditDiscount] = useState(0);
  const [editDate, setEditDate] = useState(toWibDateKey());
  const [editDueDate, setEditDueDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [voidOpen, setVoidOpen] = useState(false);
  const [voiding, setVoiding] = useState(false);

  useEffect(() => {
    if (!detail) return;
    const firstItem = detail.items[0];
    setEditCustomerId(detail.sale.customer_id ?? '');
    setEditQty(firstItem?.quantity ?? 1);
    setEditPrice(firstItem?.unit_price ?? 5000);
    setEditDiscount(detail.sale.discount);
    setEditDate(toWibDateKey(detail.sale.transaction_date));
    setEditDueDate(detail.receivable?.due_date ?? '');
    setEditNotes(detail.sale.notes);
  }, [detail]);

  if (!detail) {
    return (
      <AppShell title="Detail Transaksi" showBack backTo="/transactions">
        <Card>
          <p className="text-sm text-slate-500 dark:text-[#98989D]">Memuat atau transaksi tidak ditemukan...</p>
        </Card>
      </AppShell>
    );
  }

  const { sale, items, customer, receivable, allocations, payments } = detail;
  const outstanding = Math.max(0, sale.total_amount - sale.paid_amount);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      const first = items[0];
      await editSale(ownerId, sale.id, {
        customer_id: editCustomerId || null,
        transaction_date: wibDateInputToIso(editDate),
        items: [
          {
            product_id: first?.product_id ?? null,
            product_name: first?.product_name ?? 'Air Isi Ulang',
            quantity: editQty,
            unit_price: editPrice,
          },
        ],
        discount: editDiscount,
        due_date: editDueDate || null,
        notes: editNotes,
      });
      showToast('Transaksi diperbarui & penyesuaian stok/piutang diterapkan');
      setEditing(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah transaksi.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleVoid = async (reason?: string) => {
    if (!reason) return;
    setVoiding(true);
    try {
      await voidSale(ownerId, sale.id, reason);
      showToast('Transaksi dibatalkan (Void). Saldo wallet, piutang & stok dikembalikan.');
      setVoidOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membatalkan transaksi.', 'error');
    } finally {
      setVoiding(false);
    }
  };

  const waReceiptText = encodeURIComponent(
    `Struk ${profile?.business_name || 'DepotFlow'}\nNo: ${sale.invoice_number}\nTanggal: ${formatDateDDMMYYYY(
      sale.transaction_date,
    )}\nPelanggan: ${customer?.name || 'Umum'}\nItem: ${items
      .map((i) => `${i.product_name} ${i.quantity}x ${formatIDR(i.unit_price)}`)
      .join(', ')}\nTotal: ${formatIDR(sale.total_amount)}\nDibayar: ${formatIDR(
      sale.paid_amount,
    )}\nSisa Tagihan: ${formatIDR(outstanding)}\nTerima kasih!`,
  );
  const waPhone = customer?.phone ? normalizeWhatsAppPhone(customer.phone) : '';
  const waHref = waPhone ? `https://wa.me/${waPhone}?text=${waReceiptText}` : `https://wa.me/?text=${waReceiptText}`;

  return (
    <AppShell title={sale.invoice_number} subtitle={formatDateTimeWIB(sale.transaction_date)} showBack backTo="/transactions">
      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Pelanggan</p>
              <p className="text-base font-bold text-slate-900 dark:text-[#F5F5F7]">
                {customer ? (
                  <Link to={`/customers/${customer.id}`} className="text-indigo-600 dark:text-indigo-400 hover:underline">
                    {customer.name}
                  </Link>
                ) : (
                  'Pelanggan Umum'
                )}
              </p>
            </div>
            {sale.status === 'void' ? (
              <Badge variant="danger">Dibatalkan (Void)</Badge>
            ) : outstanding > 0 ? (
              <Badge variant="warning">Sisa Piutang {formatIDR(outstanding)}</Badge>
            ) : (
              <Badge variant="success">Lunas</Badge>
            )}
          </div>

          {sale.status === 'void' && (
            <div className="rounded-xl border border-rose-500/25 dark:border-rose-400/25 bg-rose-500/12 dark:bg-rose-400/15 p-3 text-xs text-rose-600 dark:text-rose-400">
              <strong>Alasan pembatalan:</strong> {sale.void_reason} ({formatDateTimeWIB(sale.voided_at)})
            </div>
          )}

          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08] border-t border-black/[0.06] dark:border-white/[0.08] pt-2 text-sm">
            {items.map((it) => (
              <div key={it.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-[#F5F5F7]">{it.product_name}</p>
                  <p className="text-xs text-slate-500 dark:text-[#98989D]">
                    {it.quantity} × {formatIDR(it.unit_price)}
                  </p>
                </div>
                <p className="tabular-nums font-bold">{formatIDR(it.subtotal)}</p>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-black/[0.06] dark:border-white/[0.08] pt-3 text-sm">
            <div className="flex justify-between text-slate-500 dark:text-[#98989D]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatIDR(sale.subtotal)}</span>
            </div>
            {sale.discount > 0 && (
              <div className="flex justify-between text-slate-500 dark:text-[#98989D]">
                <span>Diskon</span>
                <span className="tabular-nums">-{formatIDR(sale.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-extrabold text-slate-900 dark:text-[#F5F5F7]">
              <span>Total Penjualan</span>
              <span className="tabular-nums">{formatIDR(sale.total_amount)}</span>
            </div>
            <div className="flex justify-between text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              <span>Sudah Dibayar</span>
              <span className="tabular-nums">{formatIDR(sale.paid_amount)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-rose-600 dark:text-rose-400">
              <span>Sisa Tagihan</span>
              <span className="tabular-nums">{formatIDR(outstanding)}</span>
            </div>
          </div>

          {sale.notes && (
            <p className="rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] p-2.5 text-xs text-slate-600 dark:text-[#AEAEB2]">Catatan: {sale.notes}</p>
          )}
        </Card>

        {receivable && sale.status !== 'void' && (
          <Card className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">Status Piutang</p>
              <p className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                Jatuh tempo: {receivable.due_date ? formatDateDDMMYYYY(receivable.due_date) : 'Tanpa batas'}
              </p>
            </div>
            <div className="flex gap-2">
              <Link to={`/receivables/${receivable.id}`}>
                <Button variant="outline" size="sm">Detail Piutang</Button>
              </Link>
              {outstanding > 0 && (
                <Link to={`/payments/collect?customerId=${receivable.customer_id}&receivableId=${receivable.id}`}>
                  <Button size="sm">Bayar</Button>
                </Link>
              )}
            </div>
          </Card>
        )}

        {allocations.length > 0 && (
          <Card className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-[#98989D]">Riwayat Pembayaran</h2>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {allocations.map((a) => {
                const pay = payments.find((p) => p?.id === a.payment_id);
                return (
                  <div key={a.id} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-[#F5F5F7]">
                        {pay ? formatDateTimeWIB(pay.payment_date) : '-'}
                      </p>
                      <p className="text-slate-500 dark:text-[#98989D]">
                        {pay?.payment_method.toUpperCase()} {pay?.status === 'void' ? '(Void)' : ''}
                      </p>
                    </div>
                    <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                      {formatIDR(a.allocated_amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* Action Buttons */}
        {sale.status !== 'void' && !editing && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="block">
              <Button variant="secondary" fullWidth>
                <MessageCircle className="h-4 w-4" />
                Kirim Struk WA
              </Button>
            </a>
            <Button variant="outline" fullWidth onClick={() => setEditing(true)}>
              <Edit3 className="h-4 w-4" />
              Edit Transaksi
            </Button>
            <Button variant="danger" fullWidth onClick={() => setVoidOpen(true)}>
              <Ban className="h-4 w-4" />
              Void / Batalkan
            </Button>
          </div>
        )}

        {/* Inline Edit Form */}
        {editing && sale.status !== 'void' && (
          <Card className="space-y-3 border-indigo-600 dark:border-indigo-400">
            <h2 className="text-sm font-bold text-indigo-600 dark:text-indigo-400">Edit Transaksi</h2>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <Select
                label="Pelanggan"
                value={editCustomerId}
                onChange={(e) => setEditCustomerId(e.target.value)}
              >
                <option value="">Pelanggan Umum</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Jumlah Galon"
                  type="number"
                  min={1}
                  value={editQty}
                  onChange={(e) => setEditQty(Math.max(1, Number(e.target.value) || 1))}
                />
                <CurrencyInput label="Harga Satuan" value={editPrice} onChange={setEditPrice} />
                <CurrencyInput label="Diskon" value={editDiscount} onChange={setEditDiscount} />
                <Input
                  label="Tanggal Transaksi"
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </div>
              <Input
                label="Jatuh Tempo (Opsional)"
                type="date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
              />
              <Textarea
                label="Catatan"
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
              <div className="flex gap-2">
                <Button type="button" variant="outline" fullWidth onClick={() => setEditing(false)}>
                  Batal
                </Button>
                <Button type="submit" fullWidth loading={savingEdit}>
                  <Save className="h-4 w-4" />
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        onConfirm={handleVoid}
        loading={voiding}
        variant="danger"
        title="Batalkan (Void) Transaksi?"
        description="Transaksi finansial tidak pernah dihapus permanen. Status akan ditandai Void, pembayaran akan dikembalikan dari saldo wallet, piutang dinonaktifkan, dan stok galon dikembalikan."
        confirmLabel="Ya, Void Transaksi"
        requireReason
        reasonLabel="Alasan Pembatalan"
        reasonPlaceholder="Mis. Salah input jumlah galon atau pesanan dibatalkan"
      />
    </AppShell>
  );
};
