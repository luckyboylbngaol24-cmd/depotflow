import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Droplets,
  Plus,
  ReceiptText,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IncomeExpenseChart,
  MonthlySummaryChart,
  Sales7DayChart,
  type MonthlyChartPoint,
} from '../components/charts/SalesCharts';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, SectionHeader } from '../components/ui/Card';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import { buildDailyChartSeries, calculateFinancialSummary } from '../domain/finance';
import { categorizeReceivableForReminder } from '../domain/reminders';
import type { DateRangeFilterState } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import {
  useAppSettings,
  useCustomers,
  useDeliveryOrders,
  useExpenseCategories,
  useExpenses,
  useInventory,
  usePayments,
  useProfile,
  useReceivables,
  useSaleItems,
  useSales,
  useWalletTransactions,
  useWallets,
} from '../hooks/useDepotData';
import { formatDateDDMMYYYY, getPresetDateRange, toWibDateKey } from '../lib/date';
import { formatIDR, formatNumber } from '../lib/format';
import { AppShell } from '../layouts/AppShell';

const MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export const DashboardPage: React.FC = () => {
  const { session } = useAuth();
  const ownerId = session?.ownerId;

  const profile = useProfile(ownerId);
  const settings = useAppSettings(ownerId);
  const customers = useCustomers(ownerId) ?? [];
  const sales = useSales(ownerId) ?? [];
  const saleItems = useSaleItems(ownerId) ?? [];
  const payments = usePayments(ownerId) ?? [];
  const receivables = useReceivables(ownerId) ?? [];
  const expenseCategories = useExpenseCategories(ownerId) ?? [];
  const expenses = useExpenses(ownerId) ?? [];
  const wallets = useWallets(ownerId) ?? [];
  const walletTransactions = useWalletTransactions(ownerId) ?? [];
  const deliveries = useDeliveryOrders(ownerId) ?? [];
  const inventory = useInventory(ownerId) ?? [];

  const [range, setRange] = useState<DateRangeFilterState>({
    preset: 'today',
    ...getPresetDateRange('today'),
  });

  const today = toWibDateKey();

  const summary = useMemo(
    () =>
      calculateFinancialSummary({
        sales,
        saleItems,
        payments,
        receivables,
        expenses,
        expenseCategories,
        wallets,
        walletTransactions,
        settings: settings ?? null,
        startDate: range.startDate,
        endDate: range.endDate,
      }),
    [
      sales,
      saleItems,
      payments,
      receivables,
      expenses,
      expenseCategories,
      wallets,
      walletTransactions,
      settings,
      range,
    ],
  );

  const chart7Days = useMemo(
    () =>
      buildDailyChartSeries({
        days: 7,
        endDateKey: today,
        sales,
        saleItems,
        payments,
        expenses,
        expenseCategories,
      }),
    [today, sales, saleItems, payments, expenses, expenseCategories],
  );

  const monthlySeries: MonthlyChartPoint[] = useMemo(() => {
    const nowDate = new Date();
    const points: MonthlyChartPoint[] = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() - i, 15));
      const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      const start = `${ym}-01`;
      const end = `${ym}-31`;
      const s = calculateFinancialSummary({
        sales,
        saleItems,
        payments,
        receivables,
        expenses,
        expenseCategories,
        wallets,
        walletTransactions,
        settings: settings ?? null,
        startDate: start,
        endDate: end,
      });
      points.push({
        monthLabel: MONTH_SHORT_ID[dt.getUTCMonth()],
        omzet: s.omzet,
        pengeluaran: s.pengeluaranOperasional,
        estimasiLaba: s.estimasiLaba,
      });
    }
    return points;
  }, [sales, saleItems, payments, receivables, expenses, expenseCategories, wallets, walletTransactions, settings]);

  const reminderStats = useMemo(() => {
    let dueToday = 0;
    let overdue = 0;
    const customerDebtIds = new Set<string>();
    for (const r of receivables) {
      const cat = categorizeReceivableForReminder(r, today);
      if (cat === 'due_today') dueToday++;
      if (cat === 'overdue') overdue++;
      if (cat !== 'settled') customerDebtIds.add(r.customer_id);
    }
    return { dueToday, overdue, debtorCount: customerDebtIds.size };
  }, [receivables, today]);

  const pendingDeliveries = deliveries.filter(
    (d) => d.status === 'pending' || d.status === 'processing' || d.status === 'on_delivery',
  ).length;
  const activeCustomerCount = customers.filter((c) => c.is_active).length;
  const filledStock = inventory.find((i) => i.item_type === 'filled_gallon')?.current_quantity ?? 0;

  const periodLabel =
    range.preset === 'today'
      ? 'Hari Ini'
      : range.preset === 'week'
        ? 'Minggu Ini'
        : range.preset === 'month'
          ? 'Bulan Ini'
          : `${formatDateDDMMYYYY(range.startDate)} - ${formatDateDDMMYYYY(range.endDate)}`;

  return (
    <AppShell
      title={profile?.business_name || 'DepotFlow'}
      subtitle={`Ringkasan ${periodLabel} · ${formatDateDDMMYYYY(today)}`}
      rightSlot={
        <Link to="/transactions/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            Jual
          </Button>
        </Link>
      }
    >
      <div className="space-y-5">
        {/* Quick Action Strip */}
        <div className="grid grid-cols-3 gap-2">
          <Link to="/transactions/new">
            <Button fullWidth size="md">
              <Plus className="h-4 w-4" />
              Jual Galon
            </Button>
          </Link>
          <Link to="/payments/collect">
            <Button variant="secondary" fullWidth size="md">
              <Wallet className="h-4 w-4" />
              Bayar Utang
            </Button>
          </Link>
          <Link to="/expenses/new">
            <Button variant="outline" fullWidth size="md">
              <ArrowUpRight className="h-4 w-4 text-[#C83A3A]" />
              Pengeluaran
            </Button>
          </Link>
        </div>

        {/* Date Filter */}
        <DateRangeFilter value={range} onChange={setRange} />

        {/* Financial Summary: Omzet, Uang Masuk, Piutang TERPISAH + Pengeluaran + Saldo Wallet */}
        <section>
          <SectionHeader
            title="Ringkasan Keuangan"
            subtitle="Omzet, uang masuk, dan piutang dipisahkan agar akurat"
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Card className="bg-[#176B61] text-white col-span-2 sm:col-span-1">
              <p className="text-xs font-medium opacity-85">Omzet ({periodLabel})</p>
              <p className="tabular-nums mt-1 text-2xl font-extrabold">{formatIDR(summary.omzet)}</p>
              <p className="mt-1 text-[11px] opacity-80">Total nilai penjualan valid</p>
            </Card>

            <Card>
              <p className="text-xs font-medium text-[#5B6B68]">Uang Masuk ({periodLabel})</p>
              <p className="tabular-nums mt-1 text-xl font-extrabold text-[#168A5B]">
                {formatIDR(summary.uangMasuk)}
              </p>
              <p className="mt-1 text-[11px] text-[#7A8A87]">Tunai + DP + pelunasan utang</p>
            </Card>

            <Card>
              <p className="text-xs font-medium text-[#5B6B68]">Total Piutang Aktif</p>
              <p className="tabular-nums mt-1 text-xl font-extrabold text-[#C83A3A]">
                {formatIDR(summary.totalPiutangSaatIni)}
              </p>
              <p className="mt-1 text-[11px] text-[#7A8A87]">Tagihan belum lunas</p>
            </Card>

            <Card>
              <p className="text-xs font-medium text-[#5B6B68]">Pengeluaran ({periodLabel})</p>
              <p className="tabular-nums mt-1 text-xl font-extrabold text-[#202B29]">
                {formatIDR(summary.pengeluaranOperasional)}
              </p>
              <p className="mt-1 text-[11px] text-[#7A8A87]">Biaya operasional tercatat</p>
            </Card>

            <Card className="col-span-2 sm:col-span-2 bg-[#F2FBF9] border-[#CBE6E0]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#176B61]">Total Saldo Seluruh Wallet</p>
                  <p className="tabular-nums mt-1 text-2xl font-extrabold text-[#176B61]">
                    {formatIDR(summary.totalSaldoWallet)}
                  </p>
                </div>
                <Link to="/wallets">
                  <Button size="sm" variant="secondary">
                    Lihat Wallet
                  </Button>
                </Link>
              </div>
            </Card>
          </div>
        </section>

        {/* Reminder Section */}
        <section>
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4.5 w-4.5 text-[#176B61]" />
                <h2 className="text-sm font-bold text-[#202B29]">Pengingat Tagihan</h2>
              </div>
              <Link to="/reminders" className="flex items-center gap-0.5 text-xs font-semibold text-[#176B61]">
                Buka Pusat Pengingat <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Link to="/reminders" className="rounded-xl bg-[#F4F8F7] p-2.5">
                <p className="tabular-nums text-lg font-extrabold text-[#176B61]">{reminderStats.dueToday}</p>
                <p className="text-[11px] font-medium text-[#5B6B68]">Jatuh Tempo Hari Ini</p>
              </Link>
              <Link
                to="/reminders"
                className={`rounded-xl p-2.5 ${
                  reminderStats.overdue > 0 ? 'bg-red-50 text-[#C83A3A]' : 'bg-[#F4F8F7]'
                }`}
              >
                <p className="tabular-nums text-lg font-extrabold flex items-center justify-center gap-1">
                  {reminderStats.overdue > 0 && <AlertTriangle className="h-4 w-4" />}
                  {reminderStats.overdue}
                </p>
                <p className="text-[11px] font-medium">Terlambat</p>
              </Link>
              <Link to="/receivables" className="rounded-xl bg-[#F4F8F7] p-2.5">
                <p className="tabular-nums text-lg font-extrabold text-[#202B29]">{reminderStats.debtorCount}</p>
                <p className="text-[11px] font-medium text-[#5B6B68]">Pelanggan Berutang</p>
              </Link>
            </div>
          </Card>
        </section>

        {/* Operational Summary */}
        <section>
          <SectionHeader title="Ringkasan Operasional" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DDF2ED] text-[#176B61]">
                <Droplets className="h-5 w-5" />
              </div>
              <div>
                <p className="tabular-nums text-lg font-extrabold">{formatNumber(summary.totalGalonTerjual)}</p>
                <p className="text-[11px] text-[#5B6B68]">Galon Terjual</p>
              </div>
            </Card>
            <Card className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF3F2] text-[#202B29]">
                <ReceiptText className="h-5 w-5" />
              </div>
              <div>
                <p className="tabular-nums text-lg font-extrabold">{formatNumber(summary.jumlahTransaksiValid)}</p>
                <p className="text-[11px] text-[#5B6B68]">Transaksi</p>
              </div>
            </Card>
            <Link to="/customers">
              <Card className="flex items-center gap-3 hover:border-[#B6D7D1]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF3F2] text-[#202B29]">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <p className="tabular-nums text-lg font-extrabold">{formatNumber(activeCustomerCount)}</p>
                  <p className="text-[11px] text-[#5B6B68]">Pelanggan</p>
                </div>
              </Card>
            </Link>
            <Link to="/deliveries">
              <Card className="flex items-center gap-3 hover:border-[#B6D7D1]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[#C97A12]">
                  <Truck className="h-5 w-5" />
                </div>
                <div>
                  <p className="tabular-nums text-lg font-extrabold">{formatNumber(pendingDeliveries)}</p>
                  <p className="text-[11px] text-[#5B6B68]">Antaran Aktif</p>
                </div>
              </Card>
            </Link>
          </div>
          <div className="mt-2.5 flex items-center justify-between rounded-xl border border-[#E3EAE8] bg-white px-4 py-2.5 text-xs">
            <span className="text-[#5B6B68]">
              Stok Galon Isi Tersedia: <strong className="text-[#202B29]">{filledStock} galon</strong>
            </span>
            <Link to="/inventory" className="font-semibold text-[#176B61] hover:underline">
              Kelola Stok &rarr;
            </Link>
          </div>
        </section>

        {/* Charts */}
        <section className="space-y-4">
          <Card>
            <SectionHeader title="Penjualan 7 Hari Terakhir" subtitle="Berdasarkan total omzet harian" />
            <Sales7DayChart data={chart7Days} />
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <SectionHeader title="Uang Masuk vs Pengeluaran" subtitle="7 hari terakhir (non-transfer)" />
              <IncomeExpenseChart data={chart7Days} />
            </Card>
            <Card>
              <SectionHeader title="Ringkasan Bulanan" subtitle="6 bulan terakhir" />
              <MonthlySummaryChart data={monthlySeries} />
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#5B6B68]">
                <Badge variant="teal">Omzet · Pengeluaran · Est. Laba</Badge>
                <Link to="/reports" className="font-semibold text-[#176B61] hover:underline">
                  Detail Laporan &rarr;
                </Link>
              </div>
            </Card>
          </div>
        </section>
      </div>
    </AppShell>
  );
};
