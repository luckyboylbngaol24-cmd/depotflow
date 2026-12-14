import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CheckSquare, Plus, Wallet as WalletIcon } from 'lucide-react';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { useWalletTransactions, useWallets } from '../hooks/useDepotData';
import { formatDateTimeWIB } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';

const WALLET_TYPE_LABEL: Record<string, string> = {
  cash: 'Kas Tunai',
  bank: 'Rekening Bank',
  ewallet: 'E-Wallet / QRIS',
};

const TX_LABEL: Record<string, string> = {
  sale_payment: 'Penjualan',
  debt_payment: 'Pelunasan Piutang',
  capital_in: 'Modal Masuk',
  loan_in: 'Pinjaman Masuk',
  other_income: 'Pendapatan Lain',
  expense: 'Pengeluaran',
  prive_out: 'Pengambilan Pribadi (Prive)',
  loan_repayment: 'Bayar Pinjaman',
  transfer_in: 'Transfer Masuk',
  transfer_out: 'Transfer Keluar',
  reconciliation_adjustment: 'Penyesuaian Tutup Kas',
  sale_void_reversal: 'Reversal Void Penjualan',
  expense_void_reversal: 'Reversal Void Pengeluaran',
};

export const WalletDashboardPage: React.FC = () => {
  const { session } = useAuth();
  const ownerId = session?.ownerId;
  const wallets = useWallets(ownerId) ?? [];
  const txs = useWalletTransactions(ownerId) ?? [];

  const activeWallets = wallets.filter((w) => w.is_active);
  const totalBalance = activeWallets.reduce((s, w) => s + w.current_balance, 0);

  // Exclude internal transfers when showing total money in / out summary
  const { totalIn, totalOut } = useMemo(() => {
    let tin = 0;
    let tout = 0;
    for (const tx of txs) {
      if (tx.transaction_type === 'transfer_in' || tx.transaction_type === 'transfer_out') continue;
      if (tx.direction === 'in') tin += tx.amount;
      else tout += tx.amount;
    }
    return { totalIn: tin, totalOut: tout };
  }, [txs]);

  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  return (
    <AppShell
      title="Wallet & Keuangan"
      subtitle="Saldo multi-akun dan arus kas"
      rightSlot={
        <Link to="/settings">
          <Button size="sm" variant="outline">
            Kelola Akun
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        {/* Hero Balance Card */}
        <Card className="p-5">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-[#98989D]">
            Total Saldo Seluruh Wallet
          </p>
          <p className="tabular-nums mt-1.5 text-[32px] font-bold leading-none tracking-[-0.03em] text-teal-600 dark:text-teal-400">
            {formatIDR(totalBalance)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-black/[0.06] pt-3 text-xs dark:border-white/[0.08]">
            <div>
              <p className="text-slate-500 dark:text-[#98989D]">Total Pemasukan (Non-Transfer)</p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {formatIDR(totalIn)}
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-[#98989D]">Total Pengeluaran (Non-Transfer)</p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-rose-600 dark:text-rose-400">
                {formatIDR(totalOut)}
              </p>
            </div>
          </div>
        </Card>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Link to="/wallets/income">
            <Button variant="secondary" fullWidth size="sm">
              <ArrowDownLeft className="h-4 w-4" />
              Uang Masuk
            </Button>
          </Link>
          <Link to="/expenses/new">
            <Button variant="outline" fullWidth size="sm">
              <ArrowUpRight className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              Pengeluaran
            </Button>
          </Link>
          <Link to="/wallets/transfer">
            <Button variant="outline" fullWidth size="sm">
              <ArrowLeftRight className="h-4 w-4" />
              Transfer
            </Button>
          </Link>
          <Link to="/wallets/reconcile">
            <Button variant="outline" fullWidth size="sm">
              <CheckSquare className="h-4 w-4" />
              Tutup Kas
            </Button>
          </Link>
        </div>

        {/* Wallets List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Daftar Wallet ({wallets.length})</h2>
            <Link to="/settings" className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400">
              <Plus className="h-3.5 w-3.5" /> Tambah Wallet
            </Link>
          </div>
          {wallets.map((w) => (
            <Link key={w.id} to={`/wallets/${w.id}`} className="block">
              <Card className="flex items-center justify-between transition-colors hover:border-teal-500/30 dark:border-teal-400/30">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/12 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
                    <WalletIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">{w.name}</p>
                      {!w.is_active && <Badge variant="neutral">Nonaktif</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#98989D]">{WALLET_TYPE_LABEL[w.type] ?? w.type}</p>
                  </div>
                </div>
                <p className="tabular-nums text-base font-extrabold text-slate-900 dark:text-[#F5F5F7]">
                  {formatIDR(w.current_balance)}
                </p>
              </Card>
            </Link>
          ))}
        </div>

        {/* Recent Wallet Ledger */}
        <div className="space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Mutasi Ledger Terbaru</h2>
          {txs.length === 0 ? (
            <EmptyState
              icon={<WalletIcon className="h-6 w-6" />}
              title="Belum ada mutasi wallet"
              description="Setiap penjualan tunai, pembayaran piutang, pengeluaran, modal, dan transfer akan muncul di sini."
            />
          ) : (
            <Card className="divide-y divide-black/[0.06] dark:divide-white/[0.08] p-0">
              {txs.slice(0, 20).map((tx) => {
                const walletName = walletMap.get(tx.wallet_id)?.name ?? 'Wallet';
                const isIn = tx.direction === 'in';
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-[#F5F5F7]">
                        {tx.description || TX_LABEL[tx.transaction_type] || tx.transaction_type}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#98989D]">
                        {walletName} · {TX_LABEL[tx.transaction_type] ?? tx.transaction_type} ·{' '}
                        {formatDateTimeWIB(tx.transaction_date)}
                      </p>
                    </div>
                    <span
                      className={`tabular-nums shrink-0 text-sm font-extrabold ${
                        isIn ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {formatIDR(tx.amount)}
                    </span>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
};
