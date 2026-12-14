import { ArrowDownLeft, Info } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CurrencyInput, Input, Select } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import { useWallets } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { toWibDateKey, wibDateInputToIso } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { recordWalletIncome } from '../services/walletService';

export const AddIncomePage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const ownerId = session?.ownerId ?? '';
  const wallets = (useWallets(ownerId) ?? []).filter((w) => w.is_active);

  const [incomeType, setIncomeType] = useState<'capital_in' | 'loan_in' | 'other_income'>('capital_in');
  const [walletId, setWalletId] = useState('');
  const [amount, setAmount] = useState(0);
  const [txDate, setTxDate] = useState(toWibDateKey());
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (wallets.length > 0 && !walletId) {
      setWalletId(wallets[0].id);
    }
  }, [wallets, walletId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await recordWalletIncome(ownerId, {
        wallet_id: walletId,
        transaction_type: incomeType,
        amount,
        transaction_date: wibDateInputToIso(txDate),
        description,
      });
      showToast(`Pemasukan ${formatIDR(amount)} dicatat ke wallet!`);
      navigate('/wallets', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pemasukan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Catat Uang Masuk / Modal" subtitle="Modal, pinjaman, atau pendapatan lain" showBack backTo="/wallets">
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-indigo-500/20 dark:border-indigo-400/20 bg-indigo-500/10 dark:bg-indigo-400/12 p-3.5 text-xs leading-relaxed text-indigo-600 dark:text-indigo-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            Modal tambahan & pinjaman tidak dihitung sebagai omzet penjualan. Untuk <strong>pembayaran piutang pelanggan</strong>, gunakan{' '}
            <Link to="/payments/collect" className="font-bold underline">
              Halaman Pembayaran Piutang
            </Link>
            , dan untuk <strong>penjualan baru</strong> gunakan{' '}
            <Link to="/transactions/new" className="font-bold underline">
              Transaksi Baru
            </Link>
            .
          </div>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Select
              label="Jenis Uang Masuk"
              value={incomeType}
              onChange={(e) => setIncomeType(e.target.value as 'capital_in' | 'loan_in' | 'other_income')}
            >
              <option value="capital_in">Tambahan Modal / Modal Awal</option>
              <option value="loan_in">Pinjaman Masuk</option>
              <option value="other_income">Pendapatan Lain (Non-Galon)</option>
            </Select>

            <Select
              label="Wallet Penerima"
              required
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatIDR(w.current_balance)})
                </option>
              ))}
            </Select>

            <CurrencyInput label="Nominal" value={amount} onChange={setAmount} required />

            <Input
              label="Tanggal"
              type="date"
              required
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
            />

            <Input
              label="Keterangan"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mis. Setoran modal pemilik untuk beli filter baru"
            />

            <Button type="submit" fullWidth size="lg" loading={saving}>
              <ArrowDownLeft className="h-5 w-5" />
              Simpan Pemasukan Wallet
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
};
