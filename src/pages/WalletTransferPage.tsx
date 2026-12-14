import { ArrowLeftRight, Info } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/Dialog';
import { CurrencyInput, Input, Select, Textarea } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import { useWallets } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { toWibDateKey, wibDateInputToIso } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { transferWallet } from '../services/walletService';

export const WalletTransferPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const ownerId = session?.ownerId ?? '';
  const wallets = (useWallets(ownerId) ?? []).filter((w) => w.is_active);

  const [sourceId, setSourceId] = useState('');
  const [destId, setDestId] = useState('');
  const [amount, setAmount] = useState(0);
  const [transferDate, setTransferDate] = useState(toWibDateKey());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmOverdraft, setConfirmOverdraft] = useState(false);

  useEffect(() => {
    if (wallets.length >= 2 && !sourceId) {
      setSourceId(wallets[0].id);
      setDestId(wallets[1].id);
    }
  }, [wallets, sourceId]);

  const srcWallet = wallets.find((w) => w.id === sourceId);

  const executeTransfer = async (allowOverdraft: boolean) => {
    setSaving(true);
    try {
      await transferWallet(ownerId, {
        source_wallet_id: sourceId,
        destination_wallet_id: destId,
        amount,
        transfer_date: wibDateInputToIso(transferDate),
        notes,
        confirm_overdraft: allowOverdraft,
      });
      showToast(`Transfer ${formatIDR(amount)} berhasil dicatat!`);
      navigate('/wallets', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal transfer wallet.', 'error');
    } finally {
      setSaving(false);
      setConfirmOverdraft(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (srcWallet && amount > srcWallet.current_balance) {
      setConfirmOverdraft(true);
      return;
    }
    void executeTransfer(false);
  };

  return (
    <AppShell title="Transfer Antar-Wallet" subtitle="Pemindahan saldo internal" showBack backTo="/wallets">
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-indigo-500/20 dark:border-indigo-400/20 bg-indigo-500/10 dark:bg-indigo-400/12 p-3.5 text-xs text-indigo-600 dark:text-indigo-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Transfer internal memindahkan dana antar akun Anda (mis. setor Kas Tunai ke Bank). Total saldo seluruh wallet tetap sama dan tidak dihitung sebagai omzet atau pengeluaran.
          </span>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Select
              label="Dari Wallet Asal"
              required
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatIDR(w.current_balance)})
                </option>
              ))}
            </Select>

            <Select
              label="Ke Wallet Tujuan"
              required
              value={destId}
              onChange={(e) => setDestId(e.target.value)}
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatIDR(w.current_balance)})
                </option>
              ))}
            </Select>

            <CurrencyInput label="Nominal Transfer" value={amount} onChange={setAmount} required />

            <Input
              label="Tanggal Transfer"
              type="date"
              required
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
            />

            <Textarea
              label="Catatan (Opsional)"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mis. Setoran tunai ke rekening BCA"
            />

            <Button type="submit" fullWidth size="lg" loading={saving}>
              <ArrowLeftRight className="h-5 w-5" />
              Proses Transfer
            </Button>
          </form>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOverdraft}
        onClose={() => setConfirmOverdraft(false)}
        onConfirm={() => executeTransfer(true)}
        loading={saving}
        title="Saldo Wallet Asal Tidak Mencukupi"
        description={`Saldo ${srcWallet?.name} saat ini ${formatIDR(
          srcWallet?.current_balance,
        )}, lebih kecil dari transfer ${formatIDR(amount)}. Tetap lanjutkan transfer?`}
        confirmLabel="Tetap Transfer"
      />
    </AppShell>
  );
};
