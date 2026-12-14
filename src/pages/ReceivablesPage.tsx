import { MessageCircle, ReceiptText, Wallet } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { buildWhatsAppReminderUrl, getReceivableStatusLabel } from '../domain/reminders';
import { useAuth } from '../hooks/useAuth';
import { useCustomers, useProfile, useReceivables, useSales } from '../hooks/useDepotData';
import { cn } from '../lib/cn';
import { formatDateDDMMYYYY } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { logWhatsAppReminderPrepared } from '../services/reminderService';

type TabFilter = 'active' | 'overdue' | 'paid' | 'all';

export const ReceivablesPage: React.FC = () => {
  const { session } = useAuth();
  const ownerId = session?.ownerId ?? '';
  const profile = useProfile(ownerId);
  const receivables = useReceivables(ownerId) ?? [];
  const customers = useCustomers(ownerId) ?? [];
  const sales = useSales(ownerId) ?? [];

  const [tab, setTab] = useState<TabFilter>('active');
  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const saleMap = useMemo(() => new Map(sales.map((s) => [s.id, s])), [sales]);

  const activeTotal = receivables
    .filter((r) => r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue')
    .reduce((s, r) => s + r.outstanding_amount, 0);

  const overdueCount = receivables.filter((r) => r.status === 'overdue').length;

  const filtered = useMemo(() => {
    return receivables
      .filter((r) => {
        if (r.status === 'void' && tab !== 'all') return false;
        if (tab === 'active') return r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue';
        if (tab === 'overdue') return r.status === 'overdue';
        if (tab === 'paid') return r.status === 'paid';
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'overdue' && b.status !== 'overdue') return -1;
        if (a.status !== 'overdue' && b.status === 'overdue') return 1;
        return b.outstanding_amount - a.outstanding_amount;
      });
  }, [receivables, tab]);

  return (
    <AppShell
      title="Utang Piutang"
      subtitle={`Total piutang aktif: ${formatIDR(activeTotal)}`}
      showBack
      backTo="/customers"
      rightSlot={
        <Link to="/payments/collect">
          <Button size="sm">
            <Wallet className="h-4 w-4" />
            Terima Bayar
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Card className="bg-indigo-500/10 dark:bg-indigo-400/12">
            <p className="text-xs font-medium text-slate-500 dark:text-[#98989D]">Total Piutang Aktif</p>
            <p className="tabular-nums mt-1 text-lg font-extrabold text-indigo-600 dark:text-indigo-400">{formatIDR(activeTotal)}</p>
          </Card>
          <Card className={overdueCount > 0 ? 'border-rose-500/25 dark:border-rose-400/25 bg-rose-500/10 dark:bg-rose-400/12' : ''}>
            <p className="text-xs font-medium text-slate-500 dark:text-[#98989D]">Tagihan Terlambat</p>
            <p className="tabular-nums mt-1 text-lg font-extrabold text-rose-600 dark:text-rose-400">{overdueCount} tagihan</p>
          </Card>
        </div>

        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {[
            { id: 'active' as const, label: 'Belum Lunas' },
            { id: 'overdue' as const, label: `Terlambat (${overdueCount})` },
            { id: 'paid' as const, label: 'Lunas' },
            { id: 'all' as const, label: 'Semua' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'min-h-[38px] shrink-0 rounded-full px-3.5 text-xs font-semibold',
                tab === t.id
                  ? 'bg-[#4338CA] text-white dark:bg-indigo-500 dark:text-white'
                  : 'border border-black/[0.08] dark:border-white/[0.12] bg-white text-slate-600 dark:bg-[#2C2C2E] dark:text-[#AEAEB2]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="h-6 w-6" />}
            title="Tidak ada tagihan pada kategori ini"
            description="Tagihan kredit dan pembayaran sebagian akan muncul di sini."
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((r) => {
              const cust = customerMap.get(r.customer_id);
              const sale = saleMap.get(r.sale_id);
              const badgeVariant =
                r.status === 'paid'
                  ? 'success'
                  : r.status === 'overdue'
                    ? 'danger'
                    : r.status === 'partially_paid'
                      ? 'warning'
                      : 'neutral';

              const waUrl = buildWhatsAppReminderUrl({
                phone: cust?.phone ?? '',
                customerName: cust?.name ?? 'Pelanggan',
                outstandingAmount: r.outstanding_amount,
                depotName: profile?.business_name,
                dueDate: r.due_date,
              });

              return (
                <Card key={r.id} className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/receivables/${r.id}`} className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                          {cust?.name ?? 'Pelanggan'}
                        </span>
                        <Badge variant={badgeVariant}>{getReceivableStatusLabel(r.status)}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#98989D]">
                        {sale?.invoice_number ?? '-'} · Jatuh tempo:{' '}
                        {r.due_date ? formatDateDDMMYYYY(r.due_date) : 'Tanpa jatuh tempo'}
                      </p>
                    </Link>
                    <div className="text-right shrink-0">
                      <p className="tabular-nums text-sm font-extrabold text-rose-600 dark:text-rose-400">
                        {formatIDR(r.outstanding_amount)}
                      </p>
                      <p className="tabular-nums text-[11px] text-slate-500 dark:text-[#98989D]">
                        dari {formatIDR(r.total_amount)}
                      </p>
                    </div>
                  </div>

                  {r.outstanding_amount > 0 && r.status !== 'void' && (
                    <div className="flex gap-2 border-t border-black/[0.06] dark:border-white/[0.08] pt-2.5">
                      <Link
                        to={`/payments/collect?customerId=${r.customer_id}&receivableId=${r.id}`}
                        className="flex-1"
                      >
                        <Button size="sm" fullWidth>
                          Catat Pembayaran
                        </Button>
                      </Link>
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          void logWhatsAppReminderPrepared(
                            ownerId,
                            r.customer_id,
                            r.id,
                            cust?.name ?? 'Pelanggan',
                            r.outstanding_amount,
                          );
                        }}
                      >
                        <Button size="sm" variant="secondary">
                          <MessageCircle className="h-4 w-4" />
                          WA
                        </Button>
                      </a>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
};
