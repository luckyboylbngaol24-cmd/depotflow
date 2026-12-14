import { Check, Minus, Plus, Search, UserCheck } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CurrencyInput, Input, Select, Textarea } from '../components/ui/Input';
import { calculateSaleTotals } from '../domain/finance';
import { resolveDueDatePreset } from '../domain/reminders';
import type { DueDatePreset, PaymentMethod } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import {
  useAppSettings,
  useCustomers,
  useDeliveryOrders,
  useInventory,
  useProducts,
  useWallets,
} from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { cn } from '../lib/cn';
import { toWibDateKey, wibDateInputToIso } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { updateDeliveryStatus } from '../services/deliveryService';
import { createSale } from '../services/salesService';

const QUICK_QTYS = [1, 2, 3, 5, 10, 20];

const PAYMENT_OPTIONS: Array<{ id: PaymentMethod; label: string }> = [
  { id: 'cash', label: 'Tunai (Cash)' },
  { id: 'bank_transfer', label: 'Transfer Bank' },
  { id: 'qris', label: 'QRIS / E-Wallet' },
  { id: 'partial', label: 'Bayar Sebagian' },
  { id: 'credit', label: 'Kredit / Belum Bayar' },
];

const DUE_PRESETS: Array<{ id: DueDatePreset; label: string }> = [
  { id: 'today', label: 'Hari ini' },
  { id: 'tomorrow', label: 'Besok' },
  { id: '3_days', label: '3 hari' },
  { id: '7_days', label: '7 hari' },
  { id: '14_days', label: '14 hari' },
  { id: 'end_of_month', label: 'Akhir bulan' },
  { id: 'custom', label: 'Custom' },
  { id: 'none', label: 'Tanpa jatuh tempo' },
];

export const NewTransactionPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const ownerId = session?.ownerId ?? '';
  const settings = useAppSettings(ownerId);
  const products = useProducts(ownerId) ?? [];
  const customers = (useCustomers(ownerId) ?? []).filter((c) => c.is_active);
  const wallets = (useWallets(ownerId) ?? []).filter((w) => w.is_active);
  const inventory = useInventory(ownerId) ?? [];
  const deliveries = useDeliveryOrders(ownerId) ?? [];

  const deliveryId = searchParams.get('deliveryId');
  const paramCustomerId = searchParams.get('customerId');

  const activeProducts = products.filter((p) => p.is_active);
  const defaultProduct = activeProducts[0];

  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [unitPrice, setUnitPrice] = useState<number>(5000);
  const [discount, setDiscount] = useState<number>(0);
  const [customerId, setCustomerId] = useState<string>('');
  const [customerQuery, setCustomerQuery] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [walletId, setWalletId] = useState<string>('');
  const [paidAmount, setPaidAmount] = useState<number>(5000);
  const [duePreset, setDuePreset] = useState<DueDatePreset>('7_days');
  const [customDueDate, setCustomDueDate] = useState<string>(toWibDateKey());
  const [txDate, setTxDate] = useState<string>(toWibDateKey());
  const [deductFilled, setDeductFilled] = useState<boolean>(true);
  const [emptyReturned, setEmptyReturned] = useState<number>(1);
  const [allowNegativeStock, setAllowNegativeStock] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Sync defaults once loaded
  useEffect(() => {
    if (defaultProduct && !selectedProductId) {
      setSelectedProductId(defaultProduct.id);
      setUnitPrice(defaultProduct.price);
    } else if (settings && !defaultProduct) {
      setUnitPrice(settings.default_price);
    }
  }, [defaultProduct, selectedProductId, settings]);

  useEffect(() => {
    if (settings) {
      setDeductFilled(settings.auto_deduct_filled);
    }
  }, [settings]);

  useEffect(() => {
    if (paramCustomerId) setCustomerId(paramCustomerId);
  }, [paramCustomerId]);

  const prefilledDeliveryRef = useRef<string | null>(null);
  useEffect(() => {
    if (!deliveryId || deliveries.length === 0 || prefilledDeliveryRef.current === deliveryId) return;
    const order = deliveries.find((d) => d.id === deliveryId);
    if (order) {
      prefilledDeliveryRef.current = deliveryId;
      setQuantity(order.quantity);
      if (settings?.auto_add_empty_on_return) setEmptyReturned(order.quantity);
      if (order.customer_id) setCustomerId(order.customer_id);
      setNotes(`Pesanan antar: ${order.customer_name} (${order.address})`);
    }
  }, [deliveryId, deliveries, settings]);

  // Auto pick wallet matching payment method
  useEffect(() => {
    if (wallets.length === 0) return;
    if (paymentMethod === 'cash' || paymentMethod === 'partial') {
      const cashW = wallets.find((w) => w.type === 'cash') ?? wallets[0];
      setWalletId((prev) => prev || cashW.id);
      if (paymentMethod === 'cash') setWalletId(cashW.id);
    } else if (paymentMethod === 'bank_transfer') {
      const bankW = wallets.find((w) => w.type === 'bank') ?? wallets[0];
      setWalletId(bankW.id);
    } else if (paymentMethod === 'qris') {
      const ew = wallets.find((w) => w.type === 'ewallet') ?? wallets[0];
      setWalletId(ew.id);
    }
  }, [paymentMethod, wallets]);

  const selectedProduct = activeProducts.find((p) => p.id === selectedProductId) ?? defaultProduct;

  const { subtotal, totalAmount } = useMemo(
    () => calculateSaleTotals([{ quantity: Math.max(1, quantity), unit_price: unitPrice }], discount),
    [quantity, unitPrice, discount],
  );

  // Sync paidAmount when paymentMethod is full or credit
  useEffect(() => {
    if (paymentMethod === 'cash' || paymentMethod === 'bank_transfer' || paymentMethod === 'qris') {
      setPaidAmount(totalAmount);
    } else if (paymentMethod === 'credit') {
      setPaidAmount(0);
    } else if (paymentMethod === 'partial' && paidAmount > totalAmount) {
      setPaidAmount(totalAmount);
    }
  }, [paymentMethod, totalAmount]);

  // Sync customer default due days when customer selected
  useEffect(() => {
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;
    if (cust.default_due_days === 0) setDuePreset('today');
    else if (cust.default_due_days === 3) setDuePreset('3_days');
    else if (cust.default_due_days === 7) setDuePreset('7_days');
    else if (cust.default_due_days === 14) setDuePreset('14_days');
    else if (cust.default_due_days === null) setDuePreset('none');
  }, [customerId, customers]);

  const effectivePaid =
    paymentMethod === 'credit'
      ? 0
      : paymentMethod === 'partial'
        ? Math.min(paidAmount, totalAmount)
        : totalAmount;
  const remainingDebt = Math.max(0, totalAmount - effectivePaid);
  const resolvedDueDate = remainingDebt > 0 ? resolveDueDatePreset(duePreset, txDate, customDueDate) : null;

  const filledStock = inventory.find((i) => i.item_type === 'filled_gallon')?.current_quantity ?? 0;

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(customerQuery.toLowerCase()) ||
      c.phone.includes(customerQuery),
  );

  const handleQtyChange = (nextQty: number) => {
    const safe = Math.max(1, nextQty);
    setQuantity(safe);
    if (settings?.auto_add_empty_on_return) {
      setEmptyReturned(safe);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerId) return;
    setSubmitting(true);
    try {
      const { sale } = await createSale(ownerId, {
        customer_id: customerId || null,
        transaction_date: wibDateInputToIso(txDate),
        items: [
          {
            product_id: selectedProduct?.id ?? null,
            product_name: selectedProduct?.name ?? 'Air Isi Ulang',
            quantity,
            unit_price: unitPrice,
          },
        ],
        discount,
        payment_method: paymentMethod,
        paid_amount: effectivePaid,
        wallet_id: effectivePaid > 0 ? walletId || null : null,
        due_date: resolvedDueDate,
        reminder_enabled: remainingDebt > 0,
        notes,
        deduct_filled_stock: deductFilled,
        empty_returned_count: emptyReturned,
        allow_negative_stock: allowNegativeStock,
      });

      if (deliveryId) {
        await updateDeliveryStatus(ownerId, deliveryId, 'completed', sale.id);
      }

      showToast(
        remainingDebt > 0
          ? `Transaksi ${sale.invoice_number} tersimpan. Piutang ${formatIDR(remainingDebt)} dicatat.`
          : `Transaksi ${sale.invoice_number} lunas tersimpan!`,
      );
      navigate(`/transactions/${sale.id}`, { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Transaksi Baru" subtitle="Catat penjualan galon cepat" showBack backTo="/transactions">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Jumlah Galon & Produk */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[#5B6B68]">
              Produk & Jumlah
            </span>
            <span className="rounded-full bg-[#DDF2ED] px-2.5 py-0.5 text-xs font-semibold text-[#176B61]">
              Stok Isi: {filledStock} galon
            </span>
          </div>

          {activeProducts.length > 1 && (
            <Select
              label="Pilih Produk"
              value={selectedProduct?.id ?? ''}
              onChange={(e) => {
                const p = activeProducts.find((x) => x.id === e.target.value);
                setSelectedProductId(e.target.value);
                if (p) setUnitPrice(p.price);
              }}
            >
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatIDR(p.price)}/{p.unit})
                </option>
              ))}
            </Select>
          )}

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F4F8F7] p-3">
            <button
              type="button"
              onClick={() => handleQtyChange(quantity - 1)}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#D5E0DD] bg-white text-[#202B29] active:scale-95"
              aria-label="Kurangi galon"
            >
              <Minus className="h-5 w-5" />
            </button>
            <div className="text-center">
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => handleQtyChange(Number(e.target.value) || 1)}
                className="tabular-nums w-24 bg-transparent text-center text-3xl font-extrabold text-[#176B61] focus:outline-none"
                aria-label="Jumlah galon"
              />
              <p className="text-xs font-medium text-[#5B6B68]">
                {selectedProduct?.unit || 'galon'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleQtyChange(quantity + 1)}
              className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#176B61] text-white active:scale-95"
              aria-label="Tambah galon"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {QUICK_QTYS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleQtyChange(q)}
                className={cn(
                  'min-h-[38px] min-w-[52px] shrink-0 rounded-xl border px-3 text-xs font-bold transition-colors',
                  quantity === q
                    ? 'border-[#176B61] bg-[#DDF2ED] text-[#176B61]'
                    : 'border-[#DCE6E3] bg-white text-[#4E5E5B]',
                )}
              >
                {q}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <CurrencyInput label="Harga Satuan" value={unitPrice} onChange={setUnitPrice} />
            <CurrencyInput label="Diskon (Opsional)" value={discount} onChange={setDiscount} />
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#176B61] px-4 py-3 text-white">
            <div>
              <p className="text-[11px] font-medium opacity-85">Total Penjualan (Omzet)</p>
              <p className="text-xs opacity-80">
                Subtotal {formatIDR(subtotal)} {discount > 0 ? `- Diskon ${formatIDR(discount)}` : ''}
              </p>
            </div>
            <p className="tabular-nums text-xl font-extrabold">{formatIDR(totalAmount)}</p>
          </div>
        </Card>

        {/* Pilih Pelanggan */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-[#5B6B68]">
              Pelanggan
            </span>
            <button
              type="button"
              onClick={() => navigate('/customers/new')}
              className="text-xs font-semibold text-[#176B61] hover:underline"
            >
              + Tambah Pelanggan
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8A87]" />
            <input
              type="text"
              value={customerQuery}
              onChange={(e) => setCustomerQuery(e.target.value)}
              placeholder="Cari nama atau nomor WA pelanggan..."
              className="min-h-[42px] w-full rounded-xl border border-[#D5E0DD] bg-white pl-9 pr-3 text-sm focus:border-[#176B61] focus:outline-none"
            />
          </div>

          <Select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            error={remainingDebt > 0 && !customerId ? 'Wajib pilih pelanggan untuk kredit/bayar sebagian' : undefined}
          >
            <option value="">Pelanggan Umum (Tunai Langsung)</option>
            {filteredCustomers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `(${c.phone})` : ''}
              </option>
            ))}
          </Select>

          {customerId && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#176B61]">
              <UserCheck className="h-3.5 w-3.5" />
              Terpilih: {customers.find((c) => c.id === customerId)?.name}
            </p>
          )}
        </Card>

        {/* Metode Pembayaran & Nominal */}
        <Card className="space-y-3.5">
          <span className="block text-xs font-bold uppercase tracking-wide text-[#5B6B68]">
            Pembayaran
          </span>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PAYMENT_OPTIONS.map((m) => {
              const active = paymentMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={cn(
                    'flex min-h-[44px] items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold transition-colors',
                    active
                      ? 'border-[#176B61] bg-[#DDF2ED] text-[#176B61]'
                      : 'border-[#DCE6E3] bg-white text-[#4E5E5B]',
                  )}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {paymentMethod === 'partial' && (
            <CurrencyInput
              label="Nominal Dibayar Sekarang"
              value={paidAmount}
              onChange={setPaidAmount}
              hint={`Sisa menjadi piutang: ${formatIDR(remainingDebt)}`}
            />
          )}

          {effectivePaid > 0 && (
            <Select
              label="Masuk ke Wallet"
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              required
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatIDR(w.current_balance)})
                </option>
              ))}
            </Select>
          )}

          <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F4F8F7] p-3 text-xs">
            <div>
              <p className="text-[#5B6B68]">Uang Diterima</p>
              <p className="tabular-nums text-sm font-extrabold text-[#168A5B]">{formatIDR(effectivePaid)}</p>
            </div>
            <div className="text-right">
              <p className="text-[#5B6B68]">Sisa Utang / Piutang</p>
              <p
                className={cn(
                  'tabular-nums text-sm font-extrabold',
                  remainingDebt > 0 ? 'text-[#C83A3A]' : 'text-[#202B29]',
                )}
              >
                {formatIDR(remainingDebt)}
              </p>
            </div>
          </div>

          {remainingDebt > 0 && (
            <div className="space-y-2.5 border-t border-[#EEF2F1] pt-3">
              <label className="block text-xs font-semibold text-[#3C4B48]">Jatuh Tempo Piutang</label>
              <div className="no-scrollbar flex flex-wrap gap-1.5">
                {DUE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDuePreset(p.id)}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs font-semibold',
                      duePreset === p.id
                        ? 'border-[#176B61] bg-[#176B61] text-white'
                        : 'border-[#DCE6E3] bg-white text-[#4E5E5B]',
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {duePreset === 'custom' && (
                <Input
                  type="date"
                  label="Pilih Tanggal Jatuh Tempo"
                  value={customDueDate}
                  onChange={(e) => setCustomDueDate(e.target.value)}
                />
              )}
            </div>
          )}
        </Card>

        {/* Tanggal, Stok & Catatan */}
        <Card className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Tanggal Transaksi"
              type="date"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
            />
            <Input
              label="Galon Kosong Dikembalikan"
              type="number"
              min={0}
              value={emptyReturned}
              onChange={(e) => setEmptyReturned(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2.5 text-xs font-medium text-[#3C4B48]">
              <input
                type="checkbox"
                checked={deductFilled}
                onChange={(e) => setDeductFilled(e.target.checked)}
                className="h-4 w-4 accent-[#176B61]"
              />
              Kurangi stok galon isi ({quantity} galon) secara otomatis
            </label>
            {deductFilled && filledStock < quantity && (
              <label className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs font-medium text-amber-900">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                  className="h-4 w-4 accent-[#C97A12]"
                />
                Stok galon isi ({filledStock}) kurang dari {quantity}. Izinkan simpan transaksi tanpa batas stok.
              </label>
            )}
          </div>

          <Textarea
            label="Catatan (Opsional)"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan pengantaran atau pembayaran..."
          />
        </Card>

        <Button type="submit" fullWidth size="lg" loading={submitting}>
          <Check className="h-5 w-5" />
          Simpan Transaksi ({formatIDR(totalAmount)})
        </Button>
      </form>
    </AppShell>
  );
};
