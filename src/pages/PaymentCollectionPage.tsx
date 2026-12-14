import { CheckCircle2, Info } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CurrencyInput, Input, Select, Textarea } from '../components/ui/Input';
import type { SettlementMethod } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import { useCustomers, useReceivables, useSales, useWallets } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { formatDateDDMMYYYY, toWibDateKey, wibDateInputToIso } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { allocateAmountFIFO, collectDebtPayment } from '../services/receivableService';

export const PaymentCollectionPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const ownerId = session?.ownerId ?? '';

  const customers = useCustomers(ownerId) ?? [];
  const receivables = useReceivables(ownerId) ?? [];
  const sales = useSales(ownerId) ?? [];
  const wallets = (useWallets(ownerId) ?? []).filter((w) => w.is_active);

  const paramCustomerId = searchParams.get('customerId') || '';
  const paramReceivableId = searchParams.get('receivableId') || '';

  const [customerId, setCustomerId] = useState(paramCustomerId);
  const [walletId, setWalletId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<SettlementMethod>('cash');
  const [paymentDate, setPaymentDate] = useState(toWibDateKey());
  const [amount, setAmount] = useState(0);
  const [manualAllocMap, setManualAllocMap] = useState<Record<string, number>>({});
  const [allocMode, setAllocMode] = useState<'auto' | 'manual'>('auto');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const saleMap = useMemo(() => new Map(sales.map((s) => [s.id, s])), [sales]);

  const customersWithDebt = useMemo(() => {
    const ids = new Set(
      receivables
        .filter((r) => r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue')
        .map((r) => r.customer_id),
    );
    return customers.filter((c) => ids.has(c.id));
  }, [customers, receivables]);

  const openReceivables = useMemo(() => {
    if (!customerId) return [];
    return receivables
      .filter(
        (r) =>
          r.customer_id === customerId &&
          (r.status === 'unpaid' || r.status === 'partially_paid' || r.status === 'overdue') &&
          r.outstanding_amount > 0,
      )
      .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'));
  }, [receivables, customerId]);

  const totalOpenDebt = openReceivables.reduce((s, r) => s + r.outstanding_amount, 0);

  // Set default wallet based on payment method
  useEffect(() => {
    if (wallets.length === 0) return;
    if (paymentMethod === 'cash') {
      setWalletId((wallets.find((w) => w.type === 'cash') ?? wallets[0]).id);
    } else if (paymentMethod === 'bank_transfer') {
      setWalletId((wallets.find((w) => w.type === 'bank') ?? wallets[0]).id);
    } else {
      setWalletId((wallets.find((w) => w.type === 'ewallet') ?? wallets[0]).id);
    }
  }, [paymentMethod, wallets]);

  // Pre-fill specific receivable if requested via query param
  useEffect(() => {
    if (paramReceivableId && openReceivables.length > 0) {
      const target = openReceivables.find((r) => r.id === paramReceivableId);
      if (target) {
        setAllocMode('manual');
        setManualAllocMap({ [target.id]: target.outstanding_amount });
        setAmount(target.outstanding_amount);
      }
    } else if (openReceivables.length > 0 && amount === 0) {
      setAmount(totalOpenDebt);
    }
  }, [paramReceivableId, openReceivables.length]);

  const computedAllocations = useMemo(() => {
    if (allocMode === 'auto') {
      return allocateAmountFIFO(openReceivables, Math.min(amount, totalOpenDebt));
    }
    return openReceivables
      .map((r) => ({
        receivable_id: r.id,
        amount: Math.min(r.outstanding_amount, Math.max(0, manualAllocMap[r.id] ?? 0)),
      }))
      .filter((a) => a.amount > 0);
  }, [allocMode, openReceivables, amount, totalOpenDebt, manualAllocMap]);

  const manualSum = computedAllocations.reduce((s, a) => s + a.amount, 0);
  const effectiveAmount = allocMode === 'manual' ? manualSum : amount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerId) return;
    if (effectiveAmount > totalOpenDebt) {
      showToast('Nominal pembayaran melebihi total sisa piutang pelanggan.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await collectDebtPayment(ownerId, {
        customer_id: customerId,
        wallet_id: walletId,
        payment_method: paymentMethod,
        payment_date: wibDateInputToIso(paymentDate),
        amount: effectiveAmount,
        notes,
        allocations: computedAllocations,
      });
      showToast(`Pembayaran piutang ${formatIDR(effectiveAmount)} berhasil dicatat!`);
      navigate(`/customers/${customerId}`, { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses pembayaran piutang.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Pembayaran Piutang" subtitle="Catat pelunasan satu atau beberapa tagihan" showBack>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-indigo-500/20 dark:border-indigo-400/20 bg-indigo-500/10 dark:bg-indigo-400/12 p-3.5 text-xs leading-relaxed text-indigo-600 dark:text-indigo-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Pelunasan piutang <strong>menambah saldo wallet</strong> dan <strong>mengurangi piutang</strong>, tanpa menghitung ulang omzet penjualan.
          </span>
        </div>

        <Card className="space-y-3.5">
          <Select
            label="Pilih Pelanggan Berutang"
            required
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setManualAllocMap({});
              setAmount(0);
              setAllocMode('auto');
            }}
          >
            <option value="">-- Pilih Pelanggan --</option>
            {customersWithDebt.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          {customerId && (
            <div className="flex items-center justify-between rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] px-3.5 py-2.5 text-xs">
              <span className="font-medium text-slate-500 dark:text-[#98989D]">Total Piutang Pelanggan</span>
              <span className="tabular-nums text-base font-extrabold text-rose-600 dark:text-rose-400">
                {formatIDR(totalOpenDebt)}
              </span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'cash', label: 'Tunai' },
                { id: 'bank_transfer', label: 'Transfer Bank' },
                { id: 'qris', label: 'QRIS' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaymentMethod(m.id)}
                className={`min-h-[42px] rounded-xl border px-2 text-xs font-bold ${
                  paymentMethod === m.id
                    ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300'
                    : 'border-black/[0.08] dark:border-white/[0.12] bg-white text-slate-600 dark:bg-[#2C2C2E] dark:text-[#AEAEB2]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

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

          <Input
            label="Tanggal Pembayaran"
            type="date"
            required
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
          />
        </Card>

        {customerId && openReceivables.length > 0 && (
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                Alokasi ke Tagihan ({openReceivables.length})
              </h2>
              <div className="flex rounded-xl border border-black/[0.08] dark:border-white/[0.12] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAllocMode('auto')}
                  className={`rounded-lg px-2.5 py-1 ${
                    allocMode === 'auto' ? 'bg-[#4338CA] text-white dark:bg-indigo-500 dark:text-white' : 'text-slate-500 dark:text-[#98989D]'
                  }`}
                >
                  Otomatis (FIFO)
                </button>
                <button
                  type="button"
                  onClick={() => setAllocMode('manual')}
                  className={`rounded-lg px-2.5 py-1 ${
                    allocMode === 'manual' ? 'bg-[#4338CA] text-white dark:bg-indigo-500 dark:text-white' : 'text-slate-500 dark:text-[#98989D]'
                  }`}
                >
                  Pilih Manual
                </button>
              </div>
            </div>

            {allocMode === 'auto' && (
              <div className="space-y-2">
                <CurrencyInput
                  label="Nominal Pembayaran Diterima"
                  value={amount}
                  onChange={setAmount}
                  hint="Akan dialokasikan berurutan dari tagihan jatuh tempo terlama."
                />
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="secondary" onClick={() => setAmount(totalOpenDebt)}>
                    Lunasi Semua ({formatIDR(totalOpenDebt)})
                  </Button>
                </div>
              </div>
            )}

            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {openReceivables.map((r) => {
                const sale = saleMap.get(r.sale_id);
                const allocated =
                  computedAllocations.find((a) => a.receivable_id === r.id)?.amount ?? 0;

                return (
                  <div key={r.id} className="space-y-2 py-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-[#F5F5F7]">{sale?.invoice_number ?? 'Tagihan'}</p>
                        <p className="text-slate-500 dark:text-[#98989D]">
                          Sisa: <strong className="text-rose-600 dark:text-rose-400">{formatIDR(r.outstanding_amount)}</strong> · Jatuh tempo:{' '}
                          {r.due_date ? formatDateDDMMYYYY(r.due_date) : 'Tanpa batas'}
                        </p>
                      </div>
                      {allocMode === 'auto' ? (
                        <span className="tabular-nums text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          Alokasi: {formatIDR(allocated)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setManualAllocMap((prev) => ({
                              ...prev,
                              [r.id]: prev[r.id] ? 0 : r.outstanding_amount,
                            }))
                          }
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          {manualAllocMap[r.id] ? 'Kosongkan' : 'Penuh'}
                        </button>
                      )}
                    </div>

                    {allocMode === 'manual' && (
                      <CurrencyInput
                        value={manualAllocMap[r.id] ?? 0}
                        onChange={(val) =>
                          setManualAllocMap((prev) => ({
                            ...prev,
                            [r.id]: Math.min(val, r.outstanding_amount),
                          }))
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <Textarea
              label="Catatan Pembayaran (Opsional)"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mis. Transfer BCA a.n. Budi"
            />
          </Card>
        )}

        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={submitting}
          disabled={!customerId || effectiveAmount <= 0 || computedAllocations.length === 0}
        >
          <CheckCircle2 className="h-5 w-5" />
          Simpan Pembayaran ({formatIDR(effectiveAmount)})
        </Button>
      </form>
    </AppShell>
  );
};
