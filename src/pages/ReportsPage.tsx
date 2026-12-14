import { Download, FileSpreadsheet, FileText, Info } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { DateRangeFilter } from '../components/ui/DateRangeFilter';
import type { DateRangeFilterState } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import { useProfile } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { cn } from '../lib/cn';
import { formatDateDDMMYYYY, getPresetDateRange } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { exportReportToCSV, exportReportToExcel, exportReportToPDF } from '../services/exportService';
import { generateFullReport, type FullReportData } from '../services/reportService';

type ReportTab = 'summary' | 'customers' | 'receivables' | 'wallets' | 'expenses' | 'inventory';

export const ReportsPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';
  const profile = useProfile(ownerId);

  const [range, setRange] = useState<DateRangeFilterState>({
    preset: 'month',
    ...getPresetDateRange('month'),
  });
  const [tab, setTab] = useState<ReportTab>('summary');
  const [report, setReport] = useState<FullReportData | null>(null);

  useEffect(() => {
    if (!ownerId) return;
    void generateFullReport(ownerId, range.startDate, range.endDate).then(setReport);
  }, [ownerId, range]);

  const depotName = profile?.business_name || 'DepotFlow';

  return (
    <AppShell
      title="Laporan Keuangan"
      subtitle={`${formatDateDDMMYYYY(range.startDate)} - ${formatDateDDMMYYYY(range.endDate)}`}
    >
      <div className="space-y-4">
        <DateRangeFilter value={range} onChange={setRange} />

        {/* Export Actions */}
        {report && (
          <div className="grid grid-cols-3 gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                exportReportToExcel(report, depotName);
                showToast('File Excel (.xlsx) berhasil diunduh');
              }}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                exportReportToPDF(report, depotName);
                showToast('File PDF berhasil diunduh');
              }}
            >
              <FileText className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              PDF
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                exportReportToCSV(report);
                showToast('File CSV berhasil diunduh');
              }}
            >
              <Download className="h-4 w-4" />
              CSV
            </Button>
          </div>
        )}

        {/* Sub-Report Tabs */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {[
            { id: 'summary' as const, label: 'Ringkasan' },
            { id: 'customers' as const, label: 'Pelanggan' },
            { id: 'receivables' as const, label: 'Piutang' },
            { id: 'wallets' as const, label: 'Wallet' },
            { id: 'expenses' as const, label: 'Pengeluaran' },
            { id: 'inventory' as const, label: 'Stok Galon' },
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

        {report && tab === 'summary' && (
          <div className="space-y-4">
            <Card className="divide-y divide-black/[0.06] dark:divide-white/[0.08] p-0">
              <div className="px-4 py-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Rekapitulasi Keuangan</h2>
              </div>
              {[
                { label: 'Total Omzet (Penjualan Valid)', val: formatIDR(report.summary.omzet), bold: true },
                { label: 'Uang Diterima (Tunai/DP + Pelunasan)', val: formatIDR(report.summary.uangMasuk), tone: 'text-emerald-600 dark:text-emerald-400' },
                { label: 'Piutang Baru Timbul Periode Ini', val: formatIDR(report.summary.piutangBaru) },
                { label: 'Pelunasan Piutang Periode Ini', val: formatIDR(report.summary.pelunasanPiutang) },
                { label: 'Total Piutang Aktif Saat Ini', val: formatIDR(report.summary.totalPiutangSaatIni), tone: 'text-rose-600 dark:text-rose-400' },
                { label: 'Pengeluaran Operasional', val: formatIDR(report.summary.pengeluaranOperasional) },
                { label: 'Prive / Pengambilan Pribadi (Non-Biaya)', val: formatIDR(report.summary.pengeluaranPrive) },
                { label: 'Tambahan Modal (Non-Omzet)', val: formatIDR(report.summary.modalMasuk) },
                { label: 'Jumlah Galon Terjual', val: `${report.summary.totalGalonTerjual} galon` },
                { label: 'Total Saldo Seluruh Wallet', val: formatIDR(report.summary.totalSaldoWallet), bold: true },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="text-slate-600 dark:text-[#AEAEB2]">{row.label}</span>
                  <span className={cn('tabular-nums font-bold', row.bold && 'text-indigo-600 dark:text-indigo-400', row.tone)}>
                    {row.val}
                  </span>
                </div>
              ))}
            </Card>

            <Card className="space-y-2 border-indigo-500/20 dark:border-indigo-400/20 bg-indigo-500/10 dark:bg-indigo-400/12">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  {report.summary.hasCogsConfigured ? 'Estimasi Laba Operasional' : 'Estimasi Laba (Belum Termasuk HPP)'}
                </span>
                <span className="tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  {formatIDR(report.summary.estimasiLaba)}
                </span>
              </div>
              <p className="flex items-start gap-2 text-xs leading-relaxed text-indigo-800 dark:text-indigo-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {report.summary.profitDisclaimer} Pelunasan utang, modal masuk, transfer antar-wallet, dan prive tidak mendistorsi omzet atau biaya operasional.
                </span>
              </p>
            </Card>
          </div>
        )}

        {report && tab === 'customers' && (
          <Card className="divide-y divide-black/[0.06] dark:divide-white/[0.08] p-0">
            <div className="px-4 py-3">
              <h2 className="text-sm font-bold">Laporan Pelanggan ({report.customerRows.length})</h2>
            </div>
            {report.customerRows.map((c) => (
              <div key={c.customerId} className="flex items-center justify-between px-4 py-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-[#F5F5F7]">{c.name}</p>
                  <p className="text-slate-500 dark:text-[#98989D]">
                    {c.transactions} transaksi · Beli {formatIDR(c.totalPurchases)} · Bayar {formatIDR(c.totalPayments)}
                  </p>
                </div>
                <span className={`tabular-nums font-bold ${c.outstandingDebt > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {c.outstandingDebt > 0 ? formatIDR(c.outstandingDebt) : 'Lunas'}
                </span>
              </div>
            ))}
          </Card>
        )}

        {report && tab === 'receivables' && (
          <Card className="divide-y divide-black/[0.06] dark:divide-white/[0.08] p-0">
            <div className="px-4 py-3">
              <h2 className="text-sm font-bold">Laporan Piutang ({report.receivableRows.length})</h2>
            </div>
            {report.receivableRows.map((r) => (
              <div key={r.receivableId} className="flex items-center justify-between px-4 py-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-[#F5F5F7]">
                    {r.customerName} ({r.invoiceNumber})
                  </p>
                  <p className="text-slate-500 dark:text-[#98989D]">
                    Jatuh tempo: {r.dueDate} · Terbayar {formatIDR(r.paidAmount)} / {formatIDR(r.totalAmount)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="tabular-nums font-bold text-rose-600 dark:text-rose-400">{formatIDR(r.outstandingAmount)}</p>
                  <Badge variant={r.outstandingAmount === 0 ? 'success' : 'warning'}>{r.statusLabel}</Badge>
                </div>
              </div>
            ))}
          </Card>
        )}

        {report && tab === 'wallets' && (
          <Card className="divide-y divide-black/[0.06] dark:divide-white/[0.08] p-0">
            <div className="px-4 py-3">
              <h2 className="text-sm font-bold">Rekonsiliasi Laporan Wallet</h2>
            </div>
            {report.walletRows.map((w) => (
              <div key={w.wallet.id} className="flex items-center justify-between px-4 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-[#F5F5F7]">{w.wallet.name}</span>
                    <Badge variant={w.ledgerMatches ? 'success' : 'danger'}>
                      {w.ledgerMatches ? 'Ledger Cocok' : 'Perlu Cek'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-slate-500 dark:text-[#98989D]">
                    Masuk: {formatIDR(w.totalIn)} · Keluar: {formatIDR(w.totalOut)}
                  </p>
                </div>
                <span className="tabular-nums text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                  {formatIDR(w.wallet.current_balance)}
                </span>
              </div>
            ))}
          </Card>
        )}

        {report && tab === 'expenses' && (
          <Card className="divide-y divide-black/[0.06] dark:divide-white/[0.08] p-0">
            <div className="px-4 py-3">
              <h2 className="text-sm font-bold">Pengeluaran per Kategori</h2>
            </div>
            {report.expenseCategoryRows.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-[#98989D]">Tidak ada pengeluaran pada periode ini.</p>
            ) : (
              report.expenseCategoryRows.map((c) => (
                <div key={c.categoryId} className="flex items-center justify-between px-4 py-3 text-xs">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-[#F5F5F7]">{c.categoryName}</p>
                    <p className="text-slate-500 dark:text-[#98989D]">
                      {c.count} transaksi ·{' '}
                      {c.kind === 'operational' ? 'Biaya Operasional' : c.kind === 'equity' ? 'Prive' : 'Pinjaman'}
                    </p>
                  </div>
                  <span className="tabular-nums font-extrabold text-rose-600 dark:text-rose-400">{formatIDR(c.totalAmount)}</span>
                </div>
              ))
            )}
          </Card>
        )}

        {report && tab === 'inventory' && (
          <Card className="divide-y divide-black/[0.06] dark:divide-white/[0.08] p-0">
            <div className="px-4 py-3">
              <h2 className="text-sm font-bold">Laporan Stok Galon</h2>
            </div>
            {report.inventoryRows.map((i) => (
              <div key={i.item.id} className="flex items-center justify-between px-4 py-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-[#F5F5F7]">{i.label}</p>
                  <p className="text-slate-500 dark:text-[#98989D]">
                    Awal: {i.item.initial_quantity} · Masuk: +{i.totalIn} · Keluar: -{i.totalOut}
                  </p>
                </div>
                <span className="tabular-nums text-base font-extrabold text-indigo-600 dark:text-indigo-400">
                  {i.item.current_quantity} galon
                </span>
              </div>
            ))}
          </Card>
        )}
      </div>
    </AppShell>
  );
};
