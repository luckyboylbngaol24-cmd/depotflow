import { CheckSquare } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CurrencyInput, Input, Select, Textarea } from '../components/ui/Input';
import { db } from '../data/dexieDb';
import { useAuth } from '../hooks/useAuth';
import { useWallets } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { formatDateTimeWIB, toWibDateKey, wibDateInputToIso } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { recordCashReconciliation } from '../services/walletService';

export const CashReconciliationPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';
  const wallets = (useWallets(ownerId) ?? []).filter((w) => w.is_active);

  const history = useLiveQuery(async () => {
    if (!ownerId) return [];
    const list = await db.cash_reconciliations.where('owner_id').equals(ownerId).toArray();
    return list.sort((a, b) => b.checked_at.localeCompare(a.checked_at));
  }, [ownerId]) ?? [];

  const [walletId, setWalletId] = useState('');
  const [actualBalance, setActualBalance] = useState(0);
  const [checkedDate, setCheckedDate] = useState(toWibDateKey());
  const [notes, setNotes] = useState('');
  const [applyAdjustment, setApplyAdjustment] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (wallets.length > 0 && !walletId) {
      const cash = wallets.find((w) => w.type === 'cash') ?? wallets[0];
      setWalletId(cash.id);
      setActualBalance(cash.current_balance);
    }
  }, [wallets, walletId]);

  const selectedWallet = wallets.find((w) => w.id === walletId);
  const appBalance = selectedWallet?.current_balance ?? 0;
  const difference = actualBalance - appBalance;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await recordCashReconciliation(ownerId, {
        wallet_id: walletId,
        actual_balance: actualBalance,
        notes,
        checked_at: wibDateInputToIso(checkedDate),
        apply_adjustment: applyAdjustment,
      });
      showToast('Pemeriksaan tutup kas disimpan!');
      setNotes('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan tutup kas.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Tutup Kas" subtitle="Cocokkan saldo aplikasi dengan uang fisik" showBack backTo="/wallets">
      <div className="space-y-4">
        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Select
              label="Pilih Wallet"
              value={walletId}
              onChange={(e) => {
                setWalletId(e.target.value);
                const w = wallets.find((x) => x.id === e.target.value);
                if (w) setActualBalance(w.current_balance);
              }}
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] p-3">
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-[#98989D]">Saldo Menurut Aplikasi</p>
                <p className="tabular-nums text-base font-extrabold text-slate-900 dark:text-[#F5F5F7]">
                  {formatIDR(appBalance)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-medium text-slate-500 dark:text-[#98989D]">Selisih</p>
                <p
                  className={`tabular-nums text-base font-extrabold ${
                    difference === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {difference > 0 ? '+' : ''}
                  {formatIDR(difference)}
                </p>
              </div>
            </div>

            <CurrencyInput
              label="Saldo Aktual (Hasil Hitung Fisik / Mutasi)"
              value={actualBalance}
              onChange={setActualBalance}
              required
            />

            <Input
              label="Tanggal Pemeriksaan"
              type="date"
              value={checkedDate}
              onChange={(e) => setCheckedDate(e.target.value)}
            />

            <Textarea
              label="Catatan Selisih"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mis. Uang kembalian pas / Selisih uang receh"
            />

            {difference !== 0 && (
              <label className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 dark:border-amber-400/25 bg-amber-500/12 dark:bg-amber-400/15 p-3 text-xs font-medium text-amber-800 dark:text-amber-200">
                <input
                  type="checkbox"
                  checked={applyAdjustment}
                  onChange={(e) => setApplyAdjustment(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-indigo-600 dark:accent-indigo-400"
                />
                <span>
                  Sesuaikan saldo wallet di aplikasi mengikuti saldo aktual ({formatIDR(actualBalance)}) dengan mencatat entri penyesuaian ledger.
                </span>
              </label>
            )}

            <Button type="submit" fullWidth size="lg" loading={saving}>
              <CheckSquare className="h-5 w-5" />
              Simpan Pemeriksaan Tutup Kas
            </Button>
          </form>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Riwayat Tutup Kas ({history.length})</h2>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#98989D]">Belum ada riwayat pemeriksaan kas.</p>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {history.map((h) => {
                const wName = wallets.find((w) => w.id === h.wallet_id)?.name ?? 'Wallet';
                return (
                  <div key={h.id} className="space-y-1 py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-[#F5F5F7]">{wName}</span>
                      <Badge variant={h.difference === 0 ? 'success' : 'warning'}>
                        {h.difference === 0 ? 'Cocok' : `Selisih ${formatIDR(h.difference)}`}
                      </Badge>
                    </div>
                    <p className="text-slate-500 dark:text-[#98989D]">
                      Aplikasi: {formatIDR(h.app_balance)} · Aktual: {formatIDR(h.actual_balance)}
                    </p>
                    {h.notes && <p className="text-slate-600 dark:text-[#AEAEB2]">Catatan: {h.notes}</p>}
                    <p className="text-[11px] text-slate-400 dark:text-[#8E8E93]">{formatDateTimeWIB(h.checked_at)}</p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
};
