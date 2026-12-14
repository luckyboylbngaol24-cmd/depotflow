import { ArrowUpRight, Image as ImageIcon, Plus, Search, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { ConfirmDialog, Dialog } from '../components/ui/Dialog';
import { EmptyState } from '../components/ui/EmptyState';
import type { DateRangeFilterState, Expense } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import { useExpenseCategories, useExpenses, useWallets } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { cn } from '../lib/cn';
import { formatDateDDMMYYYY, getPresetDateRange, isDateInRange } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { voidExpense } from '../services/expenseService';

export const ExpensesPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';

  const expenses = useExpenses(ownerId) ?? [];
  const categories = useExpenseCategories(ownerId) ?? [];
  const wallets = useWallets(ownerId) ?? [];

  const [range, setRange] = useState<DateRangeFilterState>({
    preset: 'month',
    ...getPresetDateRange('month'),
  });
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'valid' | 'all' | 'void'>('valid');
  const [query, setQuery] = useState('');
  const [voidTarget, setVoidTarget] = useState<Expense | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  const inRangeValidExpenses = useMemo(
    () =>
      expenses.filter(
        (e) => e.status === 'valid' && isDateInRange(e.expense_date, range.startDate, range.endDate),
      ),
    [expenses, range],
  );

  const { totalOperasional, totalNonOperasional, categoryBreakdown } = useMemo(() => {
    let op = 0;
    let nonOp = 0;
    const grouped = new Map<string, { categoryId: string; name: string; count: number; total: number }>();

    for (const e of inRangeValidExpenses) {
      const cat = categoryMap.get(e.category_id);
      if (!cat || cat.kind === 'operational') op += e.amount;
      else nonOp += e.amount;

      const name = cat?.name ?? 'Biaya Lainnya';
      const cur = grouped.get(e.category_id) ?? { categoryId: e.category_id, name, count: 0, total: 0 };
      cur.count += 1;
      cur.total += e.amount;
      grouped.set(e.category_id, cur);
    }

    return {
      totalOperasional: op,
      totalNonOperasional: nonOp,
      categoryBreakdown: Array.from(grouped.values()).sort((a, b) => b.total - a.total),
    };
  }, [inRangeValidExpenses, categoryMap]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return expenses.filter((e) => {
      if (!isDateInRange(e.expense_date, range.startDate, range.endDate)) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && e.category_id !== categoryFilter) return false;
      if (q) {
        const catName = categoryMap.get(e.category_id)?.name.toLowerCase() ?? '';
        const walletName = walletMap.get(e.wallet_id)?.name.toLowerCase() ?? '';
        return (
          e.description.toLowerCase().includes(q) ||
          catName.includes(q) ||
          walletName.includes(q)
        );
      }
      return true;
    });
  }, [expenses, range, statusFilter, categoryFilter, query, categoryMap, walletMap]);

  const handleVoid = async (reason?: string) => {
    if (!voidTarget || !reason) return;
    setVoiding(true);
    try {
      await voidExpense(ownerId, voidTarget.id, reason);
      showToast('Pengeluaran dibatalkan & saldo wallet dikembalikan.');
      setVoidTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membatalkan pengeluaran.', 'error');
    } finally {
      setVoiding(false);
    }
  };

  return (
    <AppShell
      title="Pengeluaran Usaha"
      subtitle="Bensin, maintenance filter, beli galon baru & biaya"
      showBack
      backTo="/more"
      rightSlot={
        <Link to="/expenses/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            Catat
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        <DateRangeFilter value={range} onChange={setRange} />

        {/* Summary */}
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4">
            <p className="text-[11.5px] font-semibold text-slate-500 dark:text-[#98989D]">Biaya Operasional</p>
            <p className="tabular-nums mt-1 text-lg font-extrabold text-rose-600 dark:text-rose-400">
              {formatIDR(totalOperasional)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#8E8E93]">
              {inRangeValidExpenses.filter((e) => (categoryMap.get(e.category_id)?.kind ?? 'operational') === 'operational').length} transaksi
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[11.5px] font-semibold text-slate-500 dark:text-[#98989D]">Prive &amp; Pinjaman</p>
            <p className="tabular-nums mt-1 text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
              {formatIDR(totalNonOperasional)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#8E8E93]">Non-operasional</p>
          </Card>
        </div>

        {/* Category breakdown pills */}
        {categoryBreakdown.length > 0 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={cn(
                'min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors',
                categoryFilter === 'all'
                  ? 'bg-[#4338CA] text-white dark:bg-indigo-500'
                  : 'border border-black/[0.08] bg-white text-slate-600 dark:border-white/[0.12] dark:bg-[#2C2C2E] dark:text-[#AEAEB2]',
              )}
            >
              Semua ({inRangeValidExpenses.length})
            </button>
            {categoryBreakdown.map((cb) => (
              <button
                key={cb.categoryId}
                type="button"
                onClick={() => setCategoryFilter(categoryFilter === cb.categoryId ? 'all' : cb.categoryId)}
                className={cn(
                  'min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors',
                  categoryFilter === cb.categoryId
                    ? 'bg-[#4338CA] text-white dark:bg-indigo-500'
                    : 'border border-black/[0.08] bg-white text-slate-600 dark:border-white/[0.12] dark:bg-[#2C2C2E] dark:text-[#AEAEB2]',
                )}
              >
                {cb.name} · {formatIDR(cb.total)}
              </button>
            ))}
          </div>
        )}

        {/* Search & Status filter */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#8E8E93]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari bensin, filter, galon, wallet..."
              className="min-h-[44px] w-full rounded-[14px] border border-black/[0.08] bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-white/[0.12] dark:bg-[#1C1C1E] dark:text-[#F5F5F7] dark:placeholder:text-[#8E8E93]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'valid' | 'all' | 'void')}
            className="min-h-[44px] rounded-[14px] border border-black/[0.08] bg-white px-3 text-xs font-semibold text-slate-900 dark:border-white/[0.12] dark:bg-[#1C1C1E] dark:text-[#F5F5F7]"
            aria-label="Filter status pengeluaran"
          >
            <option value="valid">Valid</option>
            <option value="all">Semua</option>
            <option value="void">Void</option>
          </select>
        </div>

        {/* Expense list */}
        {filtered.length === 0 ? (
          <EmptyState
            icon={<ArrowUpRight className="h-6 w-6" />}
            title="Belum ada pengeluaran"
            description="Catat biaya operasional seperti pembelian bensin, maintenance filter, atau pembelian galon baru."
            action={
              <Link to="/expenses/new">
                <Button>
                  <Plus className="h-4 w-4" />
                  Catat Pengeluaran Pertama
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((exp) => {
              const cat = categoryMap.get(exp.category_id);
              const wallet = walletMap.get(exp.wallet_id);
              const isVoid = exp.status === 'void';
              return (
                <Card key={exp.id} className={cn('space-y-2', isVoid && 'opacity-65')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={isVoid ? 'danger' : cat?.kind === 'operational' ? 'indigo' : 'warning'}>
                          {cat?.name ?? 'Biaya'}
                        </Badge>
                        {isVoid && <Badge variant="danger">Dibatalkan</Badge>}
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                        {exp.description || cat?.name || 'Pengeluaran Depot'}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#98989D]">
                        {wallet?.name ?? 'Wallet'} · {formatDateDDMMYYYY(exp.expense_date)}
                      </p>
                    </div>
                    <p
                      className={cn(
                        'tabular-nums shrink-0 text-sm font-extrabold',
                        isVoid ? 'line-through text-slate-400' : 'text-rose-600 dark:text-rose-400',
                      )}
                    >
                      -{formatIDR(exp.amount)}
                    </p>
                  </div>

                  {(exp.receipt_url || !isVoid) && (
                    <div className="flex items-center justify-end gap-3 border-t border-black/[0.06] pt-2 dark:border-white/[0.08]">
                      {exp.receipt_url && (
                        <button
                          type="button"
                          onClick={() => setReceiptPreviewUrl(exp.receipt_url)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          Foto Nota
                        </button>
                      )}
                      {!isVoid && (
                        <button
                          type="button"
                          onClick={() => setVoidTarget(exp)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Batalkan
                        </button>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        onConfirm={handleVoid}
        title="Batalkan (Void) Pengeluaran?"
        description={`Nominal ${voidTarget ? formatIDR(voidTarget.amount) : ''} akan dikembalikan otomatis ke saldo wallet asal.`}
        confirmLabel="Ya, Batalkan & Kembalikan Saldo"
        variant="danger"
        requireReason
        reasonLabel="Alasan Pembatalan"
        reasonPlaceholder="Mis. Salah input nominal / batal beli"
        loading={voiding}
      />

      <Dialog open={Boolean(receiptPreviewUrl)} onClose={() => setReceiptPreviewUrl(null)} title="Foto Nota Pengeluaran">
        {receiptPreviewUrl && (
          <img
            src={receiptPreviewUrl}
            alt="Foto nota pengeluaran"
            className="max-h-[70vh] w-full rounded-xl object-contain"
          />
        )}
      </Dialog>
    </AppShell>
  );
};
