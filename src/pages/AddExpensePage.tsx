import { ArrowUpRight, Camera, Info } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CurrencyInput, Input, Select, Textarea } from '../components/ui/Input';
import { useAuth } from '../hooks/useAuth';
import { useExpenseCategories, useWallets } from '../hooks/useDepotData';
import { useToast } from '../hooks/useToast';
import { toWibDateKey, wibDateInputToIso } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { recordExpense } from '../services/expenseService';

export const AddExpensePage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const ownerId = session?.ownerId ?? '';

  const categories = (useExpenseCategories(ownerId) ?? []).filter((c) => c.is_active);
  const wallets = (useWallets(ownerId) ?? []).filter((w) => w.is_active);

  const [categoryId, setCategoryId] = useState('');
  const [walletId, setWalletId] = useState('');
  const [amount, setAmount] = useState(0);
  const [expenseDate, setExpenseDate] = useState(toWibDateKey());
  const [description, setDescription] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (categories.length > 0 && !categoryId) setCategoryId(categories[0].id);
  }, [categories, categoryId]);

  useEffect(() => {
    if (wallets.length > 0 && !walletId) {
      setWalletId((wallets.find((w) => w.type === 'cash') ?? wallets[0]).id);
    }
  }, [wallets, walletId]);

  const selectedCategory = categories.find((c) => c.id === categoryId);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran foto nota maksimal 2 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setReceiptDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await recordExpense(ownerId, {
        category_id: categoryId,
        wallet_id: walletId,
        amount,
        expense_date: wibDateInputToIso(expenseDate),
        description,
        receipt_url: receiptDataUrl,
      });
      showToast(
        selectedCategory?.kind === 'equity'
          ? `Pengambilan prive ${formatIDR(amount)} tercatat.`
          : `Pengeluaran ${formatIDR(amount)} berhasil dicatat.`,
      );
      navigate('/wallets', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Catat Pengeluaran / Prive" subtitle="Mengurangi saldo wallet otomatis" showBack backTo="/wallets">
      <div className="space-y-4">
        {selectedCategory && selectedCategory.kind !== 'operational' && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/25 dark:border-amber-400/25 bg-amber-500/12 dark:bg-amber-400/15 p-3.5 text-xs text-amber-800 dark:text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Kategori <strong>{selectedCategory.name}</strong> dicatat sebagai{' '}
              {selectedCategory.kind === 'equity' ? 'Pengambilan Pribadi / Prive' : 'Pembayaran Pinjaman'} sehingga{' '}
              <strong>tidak dimasukkan sebagai biaya operasional</strong> pada laporan laba usaha.
            </span>
          </div>
        )}

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Select
              label="Kategori"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <optgroup label="Biaya Operasional Depot">
                {categories
                  .filter((c) => c.kind === 'operational')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Modal Pemilik & Pinjaman (Non-Operasional)">
                {categories
                  .filter((c) => c.kind !== 'operational')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
            </Select>

            <CurrencyInput label="Nominal" value={amount} onChange={setAmount} required />

            <Select
              label="Wallet Sumber Dana"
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
              label="Tanggal"
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
            />

            <Textarea
              label="Deskripsi / Catatan"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mis. Bensin motor pengantaran / Beli tutup galon 100 pcs"
            />

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5EA]">Foto Nota (Opsional)</label>
              <label className="flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-black/[0.12] dark:border-white/[0.15] bg-indigo-500/10 dark:bg-indigo-400/12 px-4 py-2.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <Camera className="h-4 w-4" />
                {receiptDataUrl ? 'Ganti Foto Nota' : 'Ambil / Pilih Foto Nota'}
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
              {receiptDataUrl && (
                <img
                  src={receiptDataUrl}
                  alt="Preview nota pengeluaran"
                  className="max-h-48 w-full rounded-xl border border-black/[0.06] dark:border-white/[0.08] object-contain"
                />
              )}
            </div>

            <Button type="submit" fullWidth size="lg" loading={saving}>
              <ArrowUpRight className="h-5 w-5" />
              Simpan Pengeluaran
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
};
