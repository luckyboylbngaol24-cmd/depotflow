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
        <Card className="bg-[#176B61] text-white">
          <p className="text-xs font-medium opacity-85">Total Saldo Seluruh Wallet</p>
          <p className="tabular-nums mt-1 text-3xl font-extrabold tracking-tight">
            {formatIDR(totalBalance)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/20 pt-3 text-xs">
            <div>
              <p className="opacity-80">Total Pemasukan (Non-Transfer)</p>
              <p className="tabular-nums mt-0.5 text-sm font-bold">{formatIDR(totalIn)}</p>
            </div>
            <div>
              <p className="opacity-80">Total Pengeluaran (Non-Transfer)</p>
              <p className="tabular-nums mt-0.5 text-sm font-bold">{formatIDR(totalOut)}</p>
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
              <ArrowUpRight className="h-4 w-4 text-[#C83A3A]" />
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
            <h2 className="text-sm font-bold text-[#202B29]">Daftar Wallet ({wallets.length})</h2>
            <Link to="/settings" className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B61]">
              <Plus className="h-3.5 w-3.5" /> Tambah Wallet
            </Link>
          </div>
          {wallets.map((w) => (
            <Link key={w.id} to={`/wallets/${w.id}`} className="block">
              <Card className="flex items-center justify-between transition-colors hover:border-[#B6D7D1]">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DDF2ED] text-[#176B61]">
                    <WalletIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-[#202B29]">{w.name}</p>
                      {!w.is_active && <Badge variant="neutral">Nonaktif</Badge>}
                    </div>
                    <p className="text-xs text-[#5B6B68]">{WALLET_TYPE_LABEL[w.type] ?? w.type}</p>
                  </div>
                </div>
                <p className="tabular-nums text-base font-extrabold text-[#202B29]">
                  {formatIDR(w.current_balance)}
                </p>
              </Card>
            </Link>
          ))}
        </div>

        {/* Recent Wallet Ledger */}
        <div className="space-y-2.5">
          <h2 className="text-sm font-bold text-[#202B29]">Mutasi Ledger Terbaru</h2>
          {txs.length === 0 ? (
            <EmptyState
              icon={<WalletIcon className="h-6 w-6" />}
              title="Belum ada mutasi wallet"
              description="Setiap penjualan tunai, pembayaran piutang, pengeluaran, modal, dan transfer akan muncul di sini."
            />
          ) : (
            <Card className="divide-y divide-[#EEF2F1] p-0">
              {txs.slice(0, 20).map((tx) => {
                const walletName = walletMap.get(tx.wallet_id)?.name ?? 'Wallet';
                const isIn = tx.direction === 'in';
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#202B29]">
                        {tx.description || TX_LABEL[tx.transaction_type] || tx.transaction_type}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#5B6B68]">
                        {walletName} · {TX_LABEL[tx.transaction_type] ?? tx.transaction_type} ·{' '}
                        {formatDateTimeWIB(tx.transaction_date)}
                      </p>
                    </div>
                    <span
                      className={`tabular-nums shrink-0 text-sm font-extrabold ${
                        isIn ? 'text-[#168A5B]' : 'text-[#C83A3A]'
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
