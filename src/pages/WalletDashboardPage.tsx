import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CheckSquare, Plus, Wallet as WalletIcon } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Dialog } from '../components/ui/Dialog';
import { EmptyState } from '../components/ui/EmptyState';
import { CurrencyInput, Input, Select } from '../components/ui/Input';
import type { WalletType } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import { useWalletTransactions, useWallets } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { AppShell } from '../layouts/AppShell';
import { formatDateTimeWIB } from '../lib/date';
import { formatIDR } from '../lib/format';
import { createWallet } from '../services/walletService';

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
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';
  const wallets = useWallets(ownerId) ?? [];
  const txs = useWalletTransactions(ownerId) ?? [];

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<WalletType>('bank');
  const [newBalance, setNewBalance] = useState(0);
  const [savingWallet, setSavingWallet] = useState(false);

  const activeWallets = wallets.filter((w) => w.is_active);
  const totalBalance = activeWallets.reduce((s, w) => s + w.current_balance, 0);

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

  const handleAddWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerId) return;
    setSavingWallet(true);
    try {
      await createWallet(ownerId, {
        name: newName,
        type: newType,
        initial_balance: newBalance,
      });
      showToast(`Wallet "${newName.trim()}" berhasil ditambahkan!`);
      setAddOpen(false);
      setNewName('');
      setNewType('bank');
      setNewBalance(0);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menambah wallet.', 'error');
    } finally {
      setSavingWallet(false);
    }
  };

  return (
    <AppShell
      title="Wallet & Keuangan"
      subtitle="Saldo multi-akun dan arus kas"
      rightSlot={
        <Button size="sm" variant="secondary" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Wallet
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Hero Balance Card */}
        <Card className="p-5">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-[#98989D]">
            Total Saldo Seluruh Wallet
          </p>
          <p className="tabular-nums mt-1.5 text-[32px] font-bold leading-none tracking-[-0.03em] text-indigo-600 dark:text-indigo-400">
            {formatIDR(totalBalance)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-black/[0.06] pt-3 text-xs dark:border-white/[0.08]">
            <div>
              <p className="text-slate-500 dark:text-[#98989D]">Total Pemasukan (Non-Transfer)</p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {formatIDR(totalIn)}
              </p>
            </div>
            <Link to="/expenses" className="block transition-opacity hover:opacity-80">
              <p className="text-slate-500 dark:text-[#98989D]">Total Pengeluaran (Non-Transfer)</p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-rose-600 dark:text-rose-400">
                {formatIDR(totalOut)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                Lihat daftar pengeluaran &rarr;
              </p>
            </Link>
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
              Catat Biaya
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

        <Link
          to="/expenses"
          className="ios-card flex items-center justify-between rounded-2xl px-4 py-3 text-xs transition-colors hover:border-indigo-500/30 dark:hover:border-indigo-400/30"
        >
          <span className="font-semibold text-slate-700 dark:text-[#E5E5EA]">
            Daftar Pengeluaran (Bensin, Maintenance Filter, Galon Baru)
          </span>
          <span className="shrink-0 font-bold text-indigo-600 dark:text-indigo-400">Buka &rarr;</span>
        </Link>

        {/* Wallets List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
              Daftar Wallet ({wallets.length})
            </h2>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <Plus className="h-3.5 w-3.5" /> Tambah Wallet
            </button>
          </div>
          {wallets.map((w) => (
            <Link key={w.id} to={`/wallets/${w.id}`} className="block">
              <Card className="flex items-center justify-between transition-colors hover:border-indigo-500/30 dark:hover:border-indigo-400/30">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300">
                    <WalletIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">{w.name}</p>
                      {!w.is_active && <Badge variant="neutral">Nonaktif</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#98989D]">
                      {WALLET_TYPE_LABEL[w.type] ?? w.type}
                    </p>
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
            <Card className="divide-y divide-black/[0.06] p-0 dark:divide-white/[0.08]">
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

      <Dialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Tambah Wallet Baru"
        subtitle="Buat rekening bank, e-wallet, atau kas tambahan"
      >
        <form onSubmit={handleAddWallet} className="space-y-4">
          <Input
            label="Nama Wallet"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Mis. BCA Bisnis / GoPay / Kas Cadangan"
          />
          <Select
            label="Jenis Akun"
            value={newType}
            onChange={(e) => setNewType(e.target.value as WalletType)}
          >
            <option value="cash">Kas Tunai</option>
            <option value="bank">Rekening Bank</option>
            <option value="ewallet">E-Wallet / QRIS</option>
          </Select>
          <CurrencyInput
            label="Saldo Awal"
            value={newBalance}
            onChange={setNewBalance}
          />
          <Button type="submit" fullWidth size="lg" loading={savingWallet}>
            <Plus className="h-4 w-4" />
            Simpan Wallet Baru
          </Button>
        </form>
      </Dialog>
    </AppShell>
  );
};
