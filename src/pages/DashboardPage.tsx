import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Droplets,
  HardDrive,
  Plus,
  ReceiptText,
  ShieldAlert,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SyncStatusPill } from '../components/SyncStatusPill';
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
import { isSupabaseConfigured } from '../data/supabaseClient';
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
import { AppShell } from '../layouts/AppShell';
import { formatDateDDMMYYYY, getPresetDateRange, toWibDateKey, toWibTimeString } from '../lib/date';
import { formatIDR, formatNumber } from '../lib/format';
import { isIosDevice, isStandalonePwa } from '../lib/pushNotifications';

const MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function getGreeting(hhmm: string): string {
  const hour = Number.parseInt(hhmm.slice(0, 2), 10);
  if (hour < 11) return 'Selamat Pagi';
  if (hour < 15) return 'Selamat Siang';
  if (hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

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
  const [dismissedSafariBanner, setDismissedSafariBanner] = useState(false);
  const [dismissedBackupReminder, setDismissedBackupReminder] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem('depotflow_backup_snooze_until');
    return raw ? Number(raw) > Date.now() : false;
  });

  const today = toWibDateKey();
  const nowTime = toWibTimeString();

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
        startDate: `${ym}-01`,
        endDate: `${ym}-31`,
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
    <AppShell title={profile?.business_name || 'DepotFlow'} subtitle={`${formatDateDDMMYYYY(today)} · ${nowTime} WIB`}>
      <div className="space-y-4">
        {/* Top iOS Large Greeting Row */}
        <section className="flex items-end justify-between gap-3 pt-1">
          <div>
            <p className="text-[12.5px] font-medium text-slate-500 dark:text-[#98989D]">
              {getGreeting(nowTime)} · {formatDateDDMMYYYY(today)}
            </p>
            <h2 className="mt-0.5 text-[26px] font-bold tracking-[-0.03em] text-slate-900 dark:text-white">
              Dashboard
            </h2>
          </div>
          <SyncStatusPill />
        </section>

        {!isSupabaseConfigured && isIosDevice() && !isStandalonePwa() && !dismissedSafariBanner && (
          <section className="flex items-start justify-between gap-3 rounded-[18px] border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs dark:bg-amber-400/10">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
              <div className="leading-relaxed text-amber-900 dark:text-amber-200">
                Buka dari ikon <strong>Home Screen</strong> (Share → Add to Home Screen) agar data lokal tidak terhapus otomatis oleh Safari setelah 7 hari.{' '}
                <Link to="/backup-sync" className="font-bold underline">
                  Cek Status
                </Link>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDismissedSafariBanner(true)}
              className="rounded-full p-1 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
              aria-label="Tutup pemberitahuan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </section>
        )}

        {!isSupabaseConfigured &&
          !(isIosDevice() && !isStandalonePwa() && !dismissedSafariBanner) &&
          sales.length >= 5 &&
          (!settings?.last_backup_at || Date.now() - Date.parse(settings.last_backup_at) > 7 * 86400_000) &&
          !dismissedBackupReminder && (
            <section className="flex items-start justify-between gap-3 rounded-[18px] border border-indigo-500/20 bg-indigo-500/10 px-3.5 py-2.5 text-xs dark:bg-indigo-400/12">
              <div className="flex items-start gap-2.5">
                <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <div className="leading-relaxed text-indigo-900 dark:text-indigo-200">
                  Sudah ada <strong>{sales.length} transaksi lokal</strong>. Simpan salinan Backup JSON ke Files / iCloud supaya ekstra aman.{' '}
                  <Link to="/backup-sync" className="font-bold underline">
                    Backup Sekarang
                  </Link>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDismissedBackupReminder(true);
                  if (typeof localStorage !== 'undefined') {
                    localStorage.setItem('depotflow_backup_snooze_until', String(Date.now() + 7 * 86400_000));
                  }
                }}
                className="rounded-full p-1 text-indigo-700 hover:bg-indigo-500/15 dark:text-indigo-300"
                aria-label="Ingatkan nanti"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </section>
          )}

        {/* Hero Omzet Card (Komisiku iOS Signature Elevated Card) */}
        <section className="ios-card rounded-[24px] p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-[#98989D]">
                Omzet ({periodLabel})
              </p>
              <p className="tabular-nums mt-1.5 text-[32px] font-bold leading-none tracking-[-0.03em] text-indigo-600 dark:text-indigo-400">
                {formatIDR(summary.omzet)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-[#8E8E93]">
                Nilai penjualan valid setelah diskon
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/12 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300">
              <Droplets className="h-3.5 w-3.5" />
              <span className="tabular-nums">{formatNumber(summary.totalGalonTerjual)} galon</span>
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <Link to="/transactions/new">
              <Button fullWidth size="sm">
                <Plus className="h-4 w-4" />
                Jual Galon
              </Button>
            </Link>
            <Link to="/payments/collect">
              <Button variant="secondary" fullWidth size="sm">
                <Wallet className="h-4 w-4" />
                Bayar Utang
              </Button>
            </Link>
            <Link to="/expenses/new">
              <Button variant="outline" fullWidth size="sm">
                <ArrowUpRight className="h-4 w-4 text-rose-500" />
                Pengeluaran
              </Button>
            </Link>
          </div>
        </section>

        {/* iOS Segmented Date Filter */}
        <DateRangeFilter value={range} onChange={setRange} />

        {/* Separated Financial Cards (Uang Masuk, Piutang, Pengeluaran, Total Wallet) */}
        <section>
          <SectionHeader title="Ringkasan Keuangan" />
          <div className="grid grid-cols-2 gap-3">
            <Card className="p-4">
              <p className="text-[11.5px] font-semibold text-slate-500 dark:text-[#98989D]">Uang Masuk</p>
              <p className="tabular-nums mt-1 text-[20px] font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
                {formatIDR(summary.uangMasuk)}
              </p>
              <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-[#8E8E93]">Tunai + DP + piutang</p>
            </Card>

            <Card className="p-4">
              <p className="text-[11.5px] font-semibold text-slate-500 dark:text-[#98989D]">Total Piutang Aktif</p>
              <p className="tabular-nums mt-1 text-[20px] font-bold tracking-tight text-rose-600 dark:text-rose-400">
                {formatIDR(summary.totalPiutangSaatIni)}
              </p>
              <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-[#8E8E93]">Tagihan belum lunas</p>
            </Card>

            <Link to="/expenses" className="block">
              <Card className="h-full p-4 transition-transform active:scale-[0.99]">
                <p className="text-[11.5px] font-semibold text-slate-500 dark:text-[#98989D]">Pengeluaran</p>
                <p className="tabular-nums mt-1 text-[20px] font-bold tracking-tight text-amber-600 dark:text-amber-400">
                  {formatIDR(summary.pengeluaranOperasional)}
                </p>
                <p className="mt-0.5 text-[11.5px] font-semibold text-indigo-600 dark:text-indigo-400">
                  Lihat &amp; catat &rarr;
                </p>
              </Card>
            </Link>

            <Link to="/wallets" className="block">
              <Card className="h-full p-4 transition-transform active:scale-[0.99]">
                <p className="text-[11.5px] font-semibold text-slate-500 dark:text-[#98989D]">Saldo Wallet</p>
                <p className="tabular-nums mt-1 text-[20px] font-bold tracking-tight text-sky-600 dark:text-sky-400">
                  {formatIDR(summary.totalSaldoWallet)}
                </p>
                <p className="mt-0.5 text-[11.5px] font-semibold text-indigo-600 dark:text-indigo-400">
                  Kelola akun &rarr;
                </p>
              </Card>
            </Link>
          </div>
        </section>

        {/* Reminder Section */}
        <section>
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300">
                  <Bell className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Pengingat Tagihan</h3>
              </div>
              <Link
                to="/reminders"
                className="flex items-center gap-0.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400"
              >
                Buka <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Link
                to="/reminders"
                className="rounded-2xl bg-[#F2F2F7] p-2.5 dark:bg-[#2C2C2E]"
              >
                <p className="tabular-nums text-lg font-bold text-indigo-600 dark:text-indigo-400">
                  {reminderStats.dueToday}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-[#98989D]">Jatuh Tempo</p>
              </Link>
              <Link
                to="/reminders"
                className={`rounded-2xl p-2.5 ${
                  reminderStats.overdue > 0
                    ? 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300'
                    : 'bg-[#F2F2F7] dark:bg-[#2C2C2E]'
                }`}
              >
                <p className="tabular-nums flex items-center justify-center gap-1 text-lg font-bold">
                  {reminderStats.overdue > 0 && <AlertTriangle className="h-4 w-4" />}
                  {reminderStats.overdue}
                </p>
                <p className="text-[11px] font-medium">Terlambat</p>
              </Link>
              <Link
                to="/receivables"
                className="rounded-2xl bg-[#F2F2F7] p-2.5 dark:bg-[#2C2C2E]"
              >
                <p className="tabular-nums text-lg font-bold text-slate-900 dark:text-white">
                  {reminderStats.debtorCount}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-[#98989D]">Berutang</p>
              </Link>
            </div>
          </Card>
        </section>

        {/* Operational Summary */}
        <section>
          <SectionHeader title="Operasional Depot" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {settings?.auto_deduct_filled ? (
              <Link to="/inventory">
                <Card className="flex items-center gap-3 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300">
                    <Droplets className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="tabular-nums text-lg font-bold">{formatNumber(filledStock)}</p>
                    <p className="text-[11.5px] text-slate-500 dark:text-[#98989D]">Stok Galon Isi</p>
                  </div>
                </Card>
              </Link>
            ) : (
              <Link to="/transactions">
                <Card className="flex items-center gap-3 p-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300">
                    <Droplets className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="tabular-nums text-lg font-bold">{formatNumber(summary.totalGalonTerjual)}</p>
                    <p className="text-[11.5px] text-slate-500 dark:text-[#98989D]">Galon Diisi</p>
                  </div>
                </Card>
              </Link>
            )}
            <Card className="flex items-center gap-3 p-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300">
                <ReceiptText className="h-5 w-5" />
              </div>
              <div>
                <p className="tabular-nums text-lg font-bold">{formatNumber(summary.jumlahTransaksiValid)}</p>
                <p className="text-[11.5px] text-slate-500 dark:text-[#98989D]">Transaksi</p>
              </div>
            </Card>
            <Link to="/customers">
              <Card className="flex items-center gap-3 p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <p className="tabular-nums text-lg font-bold">{formatNumber(activeCustomerCount)}</p>
                  <p className="text-[11.5px] text-slate-500 dark:text-[#98989D]">Pelanggan</p>
                </div>
              </Card>
            </Link>
            <Link to="/deliveries">
              <Card className="flex items-center gap-3 p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
                  <Truck className="h-5 w-5" />
                </div>
                <div>
                  <p className="tabular-nums text-lg font-bold">{formatNumber(pendingDeliveries)}</p>
                  <p className="text-[11.5px] text-slate-500 dark:text-[#98989D]">Antaran Aktif</p>
                </div>
              </Card>
            </Link>
          </div>
        </section>

        {/* Charts */}
        <section className="space-y-4">
          <Card>
            <div className="mb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Penjualan 7 Hari Terakhir</h3>
              <p className="text-xs text-slate-500 dark:text-[#98989D]">Berdasarkan total omzet harian</p>
            </div>
            <Sales7DayChart data={chart7Days} />
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <div className="mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Uang Masuk vs Pengeluaran</h3>
                <p className="text-xs text-slate-500 dark:text-[#98989D]">7 hari terakhir (non-transfer)</p>
              </div>
              <IncomeExpenseChart data={chart7Days} />
            </Card>
            <Card>
              <div className="mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Ringkasan Bulanan</h3>
                <p className="text-xs text-slate-500 dark:text-[#98989D]">6 bulan terakhir</p>
              </div>
              <MonthlySummaryChart data={monthlySeries} />
              <div className="mt-2 flex items-center justify-between text-[11.5px] text-slate-500 dark:text-[#98989D]">
                <Badge variant="teal">Omzet · Pengeluaran · Est. Laba</Badge>
                <Link to="/reports" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                  Detail &rarr;
                </Link>
              </div>
            </Card>
          </div>
        </section>
      </div>
    </AppShell>
  );
};
