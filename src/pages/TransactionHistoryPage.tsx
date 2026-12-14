import { Plus, ReceiptText, Search } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { EmptyState } from '../components/ui/EmptyState';
import type { DateRangeFilterState } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import { useCustomers, useSaleItems, useSales } from '../hooks/useDepotData';
import { formatDateDDMMYYYY, formatDateTimeWIB, getPresetDateRange, isDateInRange } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';

const METHOD_LABEL: Record<string, string> = {
  cash: 'Tunai',
  bank_transfer: 'Transfer Bank',
  qris: 'QRIS',
  credit: 'Kredit',
  partial: 'Sebagian',
};

export const TransactionHistoryPage: React.FC = () => {
  const { session } = useAuth();
  const ownerId = session?.ownerId;
  const sales = useSales(ownerId) ?? [];
  const saleItems = useSaleItems(ownerId) ?? [];
  const customers = useCustomers(ownerId) ?? [];

  const [range, setRange] = useState<DateRangeFilterState>({
    preset: 'month',
    ...getPresetDateRange('month'),
  });
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'void'>('all');
  const [query, setQuery] = useState('');

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const qtyBySale = useMemo(() => {
    const map = new Map<string, number>();
    for (const si of saleItems) {
      map.set(si.sale_id, (map.get(si.sale_id) ?? 0) + si.quantity);
    }
    return map;
  }, [saleItems]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sales.filter((s) => {
      if (!isDateInRange(s.transaction_date, range.startDate, range.endDate)) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q) {
        const custName = s.customer_id ? customerMap.get(s.customer_id)?.name.toLowerCase() ?? '' : 'umum';
        return s.invoice_number.toLowerCase().includes(q) || custName.includes(q);
      }
      return true;
    });
  }, [sales, range, statusFilter, query, customerMap]);

  const validTotal = filtered
    .filter((s) => s.status === 'completed')
    .reduce((sum, s) => sum + s.total_amount, 0);

  return (
    <AppShell
      title="Riwayat Transaksi"
      subtitle={`${formatDateDDMMYYYY(range.startDate)} - ${formatDateDDMMYYYY(range.endDate)}`}
      rightSlot={
        <Link to="/transactions/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            Baru
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        <Link to="/transactions/new" className="block md:hidden">
          <Button fullWidth size="lg">
            <Plus className="h-5 w-5" />
            Catat Penjualan Baru
          </Button>
        </Link>

        <DateRangeFilter value={range} onChange={setRange} />

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8A87]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nomor invoice atau nama pelanggan..."
              className="min-h-[44px] w-full rounded-xl border border-[#D5E0DD] bg-white pl-9 pr-3 text-sm focus:border-[#176B61] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'completed' | 'void')}
            className="min-h-[44px] rounded-xl border border-[#D5E0DD] bg-white px-3 text-sm font-medium text-[#202B29]"
          >
            <option value="all">Semua Status</option>
            <option value="completed">Valid / Selesai</option>
            <option value="void">Dibatalkan (Void)</option>
          </select>
        </div>

        <Card className="flex items-center justify-between bg-[#F2FBF9]">
          <div>
            <p className="text-xs font-medium text-[#5B6B68]">Omzet Periode Terpilih</p>
            <p className="tabular-nums text-lg font-extrabold text-[#176B61]">{formatIDR(validTotal)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-[#5B6B68]">Jumlah Transaksi</p>
            <p className="tabular-nums text-base font-bold text-[#202B29]">{filtered.length}</p>
          </div>
        </Card>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="h-6 w-6" />}
            title="Belum ada transaksi"
            description="Transaksi penjualan pada periode atau filter ini masih kosong."
            action={
              <Link to="/transactions/new">
                <Button size="sm">Buat Transaksi Pertama</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((s) => {
              const custName = s.customer_id
                ? customerMap.get(s.customer_id)?.name ?? 'Pelanggan'
                : 'Pelanggan Umum';
              const qty = qtyBySale.get(s.id) ?? 0;
              const unpaid = Math.max(0, s.total_amount - s.paid_amount);

              return (
                <Link key={s.id} to={`/transactions/${s.id}`} className="block">
                  <Card className="transition-colors hover:border-[#B6D7D1]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold text-[#202B29]">{custName}</span>
                          {s.status === 'void' ? (
                            <Badge variant="danger">Void</Badge>
                          ) : unpaid > 0 ? (
                            <Badge variant="warning">Piutang {formatIDR(unpaid)}</Badge>
                          ) : (
                            <Badge variant="success">Lunas</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#5B6B68]">
                          {s.invoice_number} · {qty} galon · {METHOD_LABEL[s.payment_method] ?? s.payment_method}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#7A8A87]">
                          {formatDateTimeWIB(s.transaction_date)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`tabular-nums text-sm font-extrabold ${
                            s.status === 'void' ? 'line-through text-[#8E9E9B]' : 'text-[#202B29]'
                          }`}
                        >
                          {formatIDR(s.total_amount)}
                        </p>
                        {s.paid_amount > 0 && s.paid_amount < s.total_amount && s.status !== 'void' && (
                          <p className="tabular-nums text-[11px] font-medium text-[#168A5B]">
                            Bayar {formatIDR(s.paid_amount)}
                          </p>
                        )}
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
};
