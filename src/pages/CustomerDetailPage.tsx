import { Edit3, MessageCircle, Plus, Trash2, UserX } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/Dialog';
import { db } from '../data/dexieDb';
import { buildWhatsAppReminderUrl, getReceivableStatusLabel } from '../domain/reminders';
import { useAuth } from '../hooks/useAuth';
import { useProfile } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { formatDateDDMMYYYY } from '../lib/date';
import { formatIDR, formatPhoneDisplay, normalizeWhatsAppPhone } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { deleteCustomerIfUnused, toggleCustomerActive } from '../services/customerService';

export const CustomerDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const ownerId = session?.ownerId ?? '';
  const profile = useProfile(ownerId);

  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  const data = useLiveQuery(async () => {
    if (!id) return null;
    const customer = await db.customers.get(id);
    if (!customer) return null;
    const [sales, payments, receivables] = await Promise.all([
      db.sales.where('customer_id').equals(id).toArray(),
      db.payments.where('customer_id').equals(id).toArray(),
      db.receivables.where('customer_id').equals(id).toArray(),
    ]);
    return {
      customer,
      sales: sales.sort((a, b) => b.transaction_date.localeCompare(a.transaction_date)),
      payments: payments.sort((a, b) => b.payment_date.localeCompare(a.payment_date)),
      receivables: receivables.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  }, [id]);

  if (!data) {
    return (
      <AppShell title="Detail Pelanggan" showBack backTo="/customers">
        <Card>
          <p className="text-sm text-slate-500 dark:text-[#98989D]">Pelanggan tidak ditemukan...</p>
        </Card>
      </AppShell>
    );
  }

  const { customer, sales, payments, receivables } = data;
  const validSales = sales.filter((s) => s.status === 'completed');
  const validPayments = payments.filter((p) => p.status === 'valid');
  const unpaidReceivables = receivables.filter(
    (r) => r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue',
  );
  const totalPurchases = validSales.reduce((s, x) => s + x.total_amount, 0);
  const totalPayments = validPayments.reduce((s, x) => s + x.amount, 0);
  const outstandingBalance = unpaidReceivables.reduce((s, x) => s + x.outstanding_amount, 0);

  const waHref = outstandingBalance > 0
    ? buildWhatsAppReminderUrl({
        phone: customer.phone,
        customerName: customer.name,
        outstandingAmount: outstandingBalance,
        depotName: profile?.business_name,
      })
    : `https://wa.me/${normalizeWhatsAppPhone(customer.phone)}`;

  const handleToggleActive = async () => {
    try {
      await toggleCustomerActive(ownerId, customer.id, !customer.is_active);
      showToast(customer.is_active ? 'Pelanggan dinonaktifkan' : 'Pelanggan diaktifkan kembali');
      setConfirmDeactivate(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status pelanggan.', 'error');
    }
  };

  const handleDelete = async () => {
    try {
      await deleteCustomerIfUnused(ownerId, customer.id);
      showToast('Pelanggan dihapus permanen');
      navigate('/customers', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Tidak dapat menghapus pelanggan.', 'error');
    }
  };

  return (
    <AppShell
      title={customer.name}
      subtitle={`Bergabung ${formatDateDDMMYYYY(customer.created_at)}`}
      showBack
      backTo="/customers"
      rightSlot={
        <Link to={`/customers/${customer.id}/edit`}>
          <Button variant="outline" size="sm">
            <Edit3 className="h-4 w-4" />
            Edit
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-start justify-between">
            <div className="space-y-1 text-sm">
              <p className="text-xs font-semibold text-slate-500 dark:text-[#98989D]">WhatsApp & Alamat</p>
              <p className="font-bold text-slate-900 dark:text-[#F5F5F7]">{formatPhoneDisplay(customer.phone)}</p>
              <p className="text-xs text-slate-600 dark:text-[#AEAEB2]">{customer.address || 'Alamat belum diisi'}</p>
              {customer.notes && <p className="text-xs italic text-slate-500 dark:text-[#98989D]">Catatan: {customer.notes}</p>}
            </div>
            <Badge variant={customer.is_active ? 'teal' : 'neutral'}>
              {customer.is_active ? 'Aktif' : 'Nonaktif'}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-2.5 border-t border-black/[0.06] dark:border-white/[0.08] pt-3 sm:grid-cols-4">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Total Transaksi</p>
              <p className="tabular-nums text-sm font-extrabold">{validSales.length}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Total Pembelian</p>
              <p className="tabular-nums text-sm font-extrabold">{formatIDR(totalPurchases)}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Total Pembayaran</p>
              <p className="tabular-nums text-sm font-extrabold text-emerald-600 dark:text-emerald-400">{formatIDR(totalPayments)}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Sisa Piutang</p>
              <p className="tabular-nums text-sm font-extrabold text-rose-600 dark:text-rose-400">{formatIDR(outstandingBalance)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <a href={waHref} target="_blank" rel="noopener noreferrer">
              <Button variant="secondary" fullWidth size="sm">
                <MessageCircle className="h-4 w-4" />
                {outstandingBalance > 0 ? 'Tagih via WhatsApp' : 'Chat WhatsApp'}
              </Button>
            </a>
            <Link to={`/transactions/new?customerId=${customer.id}`}>
              <Button fullWidth size="sm">
                <Plus className="h-4 w-4" />
                Transaksi Baru
              </Button>
            </Link>
          </div>
        </Card>

        {/* Tagihan Belum Lunas */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
              Tagihan Belum Lunas ({unpaidReceivables.length})
            </h2>
            {unpaidReceivables.length > 0 && (
              <Link to={`/payments/collect?customerId=${customer.id}`}>
                <Button size="sm">Bayar Sekaligus</Button>
              </Link>
            )}
          </div>
          {unpaidReceivables.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#98989D]">Tidak ada tagihan yang belum lunas.</p>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {unpaidReceivables.map((r) => (
                <Link
                  key={r.id}
                  to={`/receivables/${r.id}`}
                  className="flex items-center justify-between rounded-xl px-1 py-2.5 text-sm transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.05]"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-[#F5F5F7]">
                      Sisa {formatIDR(r.outstanding_amount)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#98989D]">
                      Jatuh tempo: {r.due_date ? formatDateDDMMYYYY(r.due_date) : 'Tanpa jatuh tempo'}
                    </p>
                  </div>
                  <Badge variant={r.status === 'overdue' ? 'danger' : 'warning'}>
                    {getReceivableStatusLabel(r.status)}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {/* Riwayat Transaksi */}
        <Card className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Riwayat Transaksi ({sales.length})</h2>
          {sales.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#98989D]">Belum ada transaksi.</p>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {sales.slice(0, 10).map((s) => (
                <Link
                  key={s.id}
                  to={`/transactions/${s.id}`}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-[#F5F5F7]">{s.invoice_number}</p>
                    <p className="text-slate-500 dark:text-[#98989D]">{formatDateDDMMYYYY(s.transaction_date)}</p>
                  </div>
                  <div className="text-right">
                    <p className={`tabular-nums font-bold ${s.status === 'void' ? 'line-through text-slate-400 dark:text-[#636366]' : ''}`}>
                      {formatIDR(s.total_amount)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#98989D]">
                      {s.status === 'void' ? 'Void' : `Bayar ${formatIDR(s.paid_amount)}`}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {/* Riwayat Pembayaran */}
        <Card className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Riwayat Pembayaran ({payments.length})</h2>
          {payments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#98989D]">Belum ada pembayaran tercatat.</p>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {payments.slice(0, 10).map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-[#F5F5F7]">{formatDateDDMMYYYY(p.payment_date)}</p>
                    <p className="text-slate-500 dark:text-[#98989D]">{p.notes || p.payment_method}</p>
                  </div>
                  <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">{formatIDR(p.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="flex gap-2">
          <Button variant="outline" fullWidth onClick={() => setConfirmDeactivate(true)}>
            <UserX className="h-4 w-4" />
            {customer.is_active ? 'Nonaktifkan Pelanggan' : 'Aktifkan Kembali'}
          </Button>
          {sales.length === 0 && payments.length === 0 && (
            <Button variant="danger" onClick={handleDelete}>
              <Trash2 className="h-4 w-4" />
              Hapus
            </Button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeactivate}
        onClose={() => setConfirmDeactivate(false)}
        onConfirm={handleToggleActive}
        title={customer.is_active ? 'Nonaktifkan Pelanggan?' : 'Aktifkan Pelanggan?'}
        description={
          customer.is_active
            ? 'Pelanggan nonaktif tidak muncul di form transaksi baru, namun riwayat keuangannya tetap tersimpan.'
            : 'Pelanggan akan muncul kembali di daftar transaksi.'
        }
        confirmLabel={customer.is_active ? 'Nonaktifkan' : 'Aktifkan'}
      />
    </AppShell>
  );
};
