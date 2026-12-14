import { MessageCircle, Plus, Search, Users } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { useCustomers, usePayments, useReceivables, useSales } from '../hooks/useDepotData';
import { formatIDR, normalizeWhatsAppPhone } from '../lib/format';
import { AppShell } from '../layouts/AppShell';

export const CustomerListPage: React.FC = () => {
  const { session } = useAuth();
  const ownerId = session?.ownerId;
  const customers = useCustomers(ownerId) ?? [];
  const sales = useSales(ownerId) ?? [];
  const payments = usePayments(ownerId) ?? [];
  const receivables = useReceivables(ownerId) ?? [];

  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'with_debt' | 'inactive'>('all');
  const [sortBy, setSortBy] = useState<'debt_desc' | 'name_asc' | 'purchase_desc'>('debt_desc');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers
      .map((c) => {
        const cSales = sales.filter((s) => s.customer_id === c.id && s.status === 'completed');
        const cPays = payments.filter((p) => p.customer_id === c.id && p.status === 'valid');
        const debt = receivables
          .filter(
            (r) =>
              r.customer_id === c.id &&
              (r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue'),
          )
          .reduce((sum, r) => sum + r.outstanding_amount, 0);

        return {
          ...c,
          totalPurchases: cSales.reduce((s, x) => s + x.total_amount, 0),
          totalPayments: cPays.reduce((s, x) => s + x.amount, 0),
          outstandingDebt: debt,
        };
      })
      .filter((c) => {
        if (filterMode === 'all' && !c.is_active) return false;
        if (filterMode === 'with_debt' && (!c.is_active || c.outstandingDebt <= 0)) return false;
        if (filterMode === 'inactive' && c.is_active) return false;
        if (q) {
          return (
            c.name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            c.address.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'debt_desc') return b.outstandingDebt - a.outstandingDebt;
        if (sortBy === 'purchase_desc') return b.totalPurchases - a.totalPurchases;
        return a.name.localeCompare(b.name, 'id');
      });
  }, [customers, sales, payments, receivables, query, filterMode, sortBy]);

  const totalAllDebt = rows.reduce((s, r) => s + r.outstandingDebt, 0);

  return (
    <AppShell
      title="Pelanggan"
      subtitle={`${customers.filter((c) => c.is_active).length} pelanggan aktif`}
      rightSlot={
        <Link to="/customers/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            Tambah
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <Link to="/receivables" className="flex-1">
            <Button variant="secondary" fullWidth size="sm">
              Daftar Piutang ({formatIDR(totalAllDebt)})
            </Button>
          </Link>
          <Link to="/payments/collect" className="flex-1">
            <Button variant="outline" fullWidth size="sm">
              Catat Bayar Utang
            </Button>
          </Link>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#8E8E93]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, nomor WhatsApp, atau alamat..."
            className="min-h-[44px] w-full rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#1C1C1E] pl-9 pr-3 text-sm focus:border-indigo-600 dark:border-indigo-400 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={filterMode}
            onChange={(e) => setFilterMode(e.target.value as 'all' | 'with_debt' | 'inactive')}
            className="min-h-[40px] rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#1C1C1E] px-3 text-xs font-semibold text-slate-900 dark:text-[#F5F5F7]"
          >
            <option value="all">Pelanggan Aktif</option>
            <option value="with_debt">Punya Piutang</option>
            <option value="inactive">Nonaktif</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'debt_desc' | 'name_asc' | 'purchase_desc')}
            className="min-h-[40px] rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#1C1C1E] px-3 text-xs font-semibold text-slate-900 dark:text-[#F5F5F7]"
          >
            <option value="debt_desc">Urut: Piutang Terbesar</option>
            <option value="name_asc">Urut: Nama A-Z</option>
            <option value="purchase_desc">Urut: Pembelian Terbanyak</option>
          </select>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="Belum ada pelanggan sesuai filter"
            description="Tambahkan data pelanggan tetap agar pencatatan piutang, pengantaran, dan penagihan WhatsApp jadi lebih mudah."
            action={
              <Link to="/customers/new">
                <Button size="sm">Tambah Pelanggan</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {rows.map((c) => {
              const waNum = c.phone ? normalizeWhatsAppPhone(c.phone) : '';
              return (
                <Card key={c.id} className="flex items-center justify-between gap-3">
                  <Link to={`/customers/${c.id}`} className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">{c.name}</span>
                      {!c.is_active && <Badge variant="neutral">Nonaktif</Badge>}
                      {c.outstandingDebt > 0 && (
                        <Badge variant="danger">Utang {formatIDR(c.outstandingDebt)}</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-[#98989D]">
                      {c.phone || 'Tanpa WA'} {c.address ? `· ${c.address}` : ''}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 dark:text-[#8E8E93]">
                      Total beli {formatIDR(c.totalPurchases)}
                    </p>
                  </Link>
                  {waNum && (
                    <a
                      href={`https://wa.me/${waNum}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300 hover:bg-[#3730A3]/20"
                      aria-label={`Chat WhatsApp ${c.name}`}
                    >
                      <MessageCircle className="h-4.5 w-4.5" />
                    </a>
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
