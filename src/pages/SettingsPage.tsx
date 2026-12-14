import { KeyRound, Lock, LogOut, Palette, Plus, Save, ShieldCheck, Unlock, Wallet as WalletIcon } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CurrencyInput, Input, Select } from '../components/ui/Input';
import { isSupabaseConfigured } from '../data/supabaseClient';
import type { WalletType } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import {
  useAppSettings,
  useExpenseCategories,
  useProducts,
  useProfile,
  useWallets,
} from '../hooks/useDepotData';
import { useTheme, type ThemeMode } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { cn } from '../lib/cn';
import { formatDateTimeWIB } from '../lib/date';
import { formatIDR } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import {
  disableLocalPasswordLock,
  enableLocalPasswordLock,
  updateOwnerPassword,
} from '../services/authService';
import { addExpenseCategory, toggleExpenseCategory } from '../services/expenseService';
import { upsertProduct } from '../services/productService';
import { updateAppSettings, updateBusinessProfile } from '../services/settingsService';
import { createWallet, updateWallet } from '../services/walletService';

export const SettingsPage: React.FC = () => {
  const { session, signOut, refreshAuth } = useAuth();
  const { mode, setMode } = useTheme();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';

  const profile = useProfile(ownerId);
  const settings = useAppSettings(ownerId);
  const wallets = useWallets(ownerId) ?? [];
  const products = useProducts(ownerId) ?? [];
  const categories = useExpenseCategories(ownerId) ?? [];

  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const [defaultPrice, setDefaultPrice] = useState(5000);
  const [cogsPerGallon, setCogsPerGallon] = useState(0);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [reminderFreq, setReminderFreq] = useState<'daily' | 'due_only'>('daily');
  const [reminderScope, setReminderScope] = useState<'all' | 'selected'>('all');
  const [minFilled, setMinFilled] = useState(10);
  const [minEmpty, setMinEmpty] = useState(5);
  const [autoDeductFilled, setAutoDeductFilled] = useState(true);
  const [autoAddEmpty, setAutoAddEmpty] = useState(true);

  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState(5000);
  const [newWalletName, setNewWalletName] = useState('');
  const [newWalletType, setNewWalletType] = useState<WalletType>('cash');
  const [newWalletBalance, setNewWalletBalance] = useState(0);
  const [newCategoryName, setNewCategoryName] = useState('');

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [lockEmail, setLockEmail] = useState('pemilik@depotflow.id');
  const [lockPassword, setLockPassword] = useState('');
  const [disablePw, setDisablePw] = useState('');
  const [saving, setSaving] = useState(false);

  const isPasswordlessLocal = !isSupabaseConfigured && session?.lockEnabled === false;

  useEffect(() => {
    if (profile) {
      setBusinessName(profile.business_name);
      setOwnerName(profile.owner_name);
      setPhone(profile.phone);
      setAddress(profile.address);
    }
  }, [profile]);

  useEffect(() => {
    if (settings) {
      setDefaultPrice(settings.default_price);
      setCogsPerGallon(settings.cogs_per_gallon);
      setReminderEnabled(settings.reminder_enabled);
      setReminderTime(settings.reminder_time);
      setReminderFreq(settings.default_reminder_frequency);
      setReminderScope(settings.reminder_scope);
      setMinFilled(settings.min_filled_stock);
      setMinEmpty(settings.min_empty_stock);
      setAutoDeductFilled(settings.auto_deduct_filled);
      setAutoAddEmpty(settings.auto_add_empty_on_return);
    }
  }, [settings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateBusinessProfile(ownerId, {
        business_name: businessName,
        owner_name: ownerName,
        phone,
        address,
      });
      showToast('Profil usaha berhasil disimpan');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan profil.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAppSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateAppSettings(ownerId, {
        default_price: defaultPrice,
        cogs_per_gallon: cogsPerGallon,
        reminder_enabled: reminderEnabled,
        reminder_time: reminderTime,
        default_reminder_frequency: reminderFreq,
        reminder_scope: reminderScope,
        min_filled_stock: minFilled,
        min_empty_stock: minEmpty,
        auto_deduct_filled: autoDeductFilled,
        auto_add_empty_on_return: autoAddEmpty,
      });
      showToast('Pengaturan harga, stok & pengingat disimpan');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertProduct(ownerId, { name: newProdName, price: newProdPrice });
      setNewProdName('');
      showToast('Produk baru ditambahkan');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menambah produk.', 'error');
    }
  };

  const handleAddWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createWallet(ownerId, {
        name: newWalletName,
        type: newWalletType,
        initial_balance: newWalletBalance,
      });
      setNewWalletName('');
      setNewWalletBalance(0);
      showToast('Wallet baru ditambahkan');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menambah wallet.', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addExpenseCategory(ownerId, newCategoryName, 'operational');
      setNewCategoryName('');
      showToast('Kategori pengeluaran ditambahkan');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menambah kategori.', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateOwnerPassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      showToast('Kata sandi pemilik berhasil diperbarui');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah kata sandi.', 'error');
    }
  };

  const handleEnableLock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await enableLocalPasswordLock(lockEmail, lockPassword);
      setLockPassword('');
      await refreshAuth();
      showToast('Kunci kata sandi lokal diaktifkan');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengaktifkan kunci kata sandi.', 'error');
    }
  };

  const handleDisableLock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await disableLocalPasswordLock(disablePw);
      setDisablePw('');
      await refreshAuth();
      showToast('Kunci login dinonaktifkan. Mode lokal langsung aktif.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menonaktifkan kunci kata sandi.', 'error');
    }
  };

  return (
    <AppShell title="Pengaturan" subtitle="Tampilan, harga, wallet, stok & pengingat" showBack backTo="/more">
      <div className="space-y-4">
        {/* Appearance Theme */}
        <Card className="space-y-3">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-indigo-600 dark:text-indigo-400">
            <Palette className="h-4 w-4" />
            Tema Tampilan (Terang / Gelap)
          </h2>
          <div className="grid grid-cols-3 rounded-[11px] bg-black/[0.06] p-[3px] dark:bg-white/[0.09]">
            {(
              [
                { id: 'system', label: 'Otomatis' },
                { id: 'light', label: 'Terang' },
                { id: 'dark', label: 'Gelap' },
              ] as Array<{ id: ThemeMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={cn(
                  'min-h-[36px] rounded-[8.5px] text-xs font-semibold transition-all',
                  mode === opt.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#3A3A3C] dark:text-white'
                    : 'text-slate-600 dark:text-[#98989D]',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </Card>

        {/* Business Profile */}
        <Card>
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <h2 className="text-sm font-bold text-indigo-600 dark:text-indigo-400">Profil Usaha</h2>
            <Input
              label="Nama Depot"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />
            <Input
              label="Nama Pemilik"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
            />
            <Input
              label="Nomor WhatsApp Depot"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Alamat Depot"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <Button type="submit" fullWidth loading={saving}>
              <Save className="h-4 w-4" />
              Simpan Profil
            </Button>
          </form>
        </Card>

        {/* Pricing, Reminders & Inventory Rules */}
        <Card>
          <form onSubmit={handleSaveAppSettings} className="space-y-4">
            <h2 className="text-sm font-bold text-indigo-600 dark:text-indigo-400">Harga, Pengingat & Stok</h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <CurrencyInput
                label="Harga Default Air Isi Ulang / Galon"
                value={defaultPrice}
                onChange={setDefaultPrice}
              />
              <CurrencyInput
                label="HPP / Biaya Produksi per Galon (Opsional)"
                value={cogsPerGallon}
                onChange={setCogsPerGallon}
                hint="Isi 0 jika belum dihitung agar laporan laba jujur sebagai estimasi."
              />
            </div>

            <div className="space-y-2.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
              <label className="flex items-center gap-2.5 text-xs font-bold text-slate-900 dark:text-[#F5F5F7]">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                Aktifkan Pengingat Tagihan Harian
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  label="Jam Pengingat (WIB)"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
                <Select
                  label="Frekuensi"
                  value={reminderFreq}
                  onChange={(e) => setReminderFreq(e.target.value as 'daily' | 'due_only')}
                >
                  <option value="daily">Setiap hari hingga lunas</option>
                  <option value="due_only">Hanya saat/lewat jatuh tempo</option>
                </Select>
                <Select
                  label="Cakupan Tagihan"
                  value={reminderScope}
                  onChange={(e) => setReminderScope(e.target.value as 'all' | 'selected')}
                >
                  <option value="all">Semua tagihan belum lunas</option>
                  <option value="selected">Hanya tagihan bertanda aktif</option>
                </Select>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-[#F5F5F7]">Pelacakan Stok Galon (Opsional)</p>
                <p className="text-[11.5px] text-slate-500 dark:text-[#98989D]">
                  Biarkan nonaktif jika depot mengisi ulang langsung sesuai pesanan pelanggan (tanpa stok galon).
                </p>
              </div>
              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-900 dark:text-[#F5F5F7]">
                <input
                  type="checkbox"
                  checked={autoDeductFilled}
                  onChange={(e) => setAutoDeductFilled(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                Otomatis kurangi stok galon isi saat penjualan
              </label>
              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-900 dark:text-[#F5F5F7]">
                <input
                  type="checkbox"
                  checked={autoAddEmpty}
                  onChange={(e) => setAutoAddEmpty(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                Otomatis tambah stok galon kosong saat pengembalian
              </label>
              {(autoDeductFilled || autoAddEmpty) && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <Input
                    label="Batas Min. Galon Isi"
                    type="number"
                    min={0}
                    value={minFilled}
                    onChange={(e) => setMinFilled(Math.max(0, Number(e.target.value) || 0))}
                  />
                  <Input
                    label="Batas Min. Galon Kosong"
                    type="number"
                    min={0}
                    value={minEmpty}
                    onChange={(e) => setMinEmpty(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
              )}
            </div>

            <Button type="submit" fullWidth loading={saving}>
              <Save className="h-4 w-4" />
              Simpan Pengaturan Operasional
            </Button>
          </form>
        </Card>

        {/* Products */}
        <Card className="space-y-3">
          <h2 className="text-sm font-bold text-indigo-600 dark:text-indigo-400">Daftar Produk</h2>
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {products.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-[#F5F5F7]">{p.name}</p>
                  <p className="text-slate-500 dark:text-[#98989D]">
                    {formatIDR(p.price)} / {p.unit}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void upsertProduct(ownerId, {
                      id: p.id,
                      name: p.name,
                      price: p.price,
                      is_active: !p.is_active,
                    })
                  }
                >
                  <Badge variant={p.is_active ? 'success' : 'neutral'}>
                    {p.is_active ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </button>
              </div>
            ))}
          </div>
          <form
            onSubmit={handleAddProduct}
            className="grid grid-cols-1 gap-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08] sm:grid-cols-3"
          >
            <Input
              placeholder="Nama produk (mis. Galon RO)"
              value={newProdName}
              onChange={(e) => setNewProdName(e.target.value)}
            />
            <CurrencyInput value={newProdPrice} onChange={setNewProdPrice} />
            <Button type="submit" variant="secondary">
              <Plus className="h-4 w-4" />
              Tambah Produk
            </Button>
          </form>
        </Card>

        {/* Wallets Management */}
        <Card className="space-y-3">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-indigo-600 dark:text-indigo-400">
            <WalletIcon className="h-4 w-4" /> Kelola Wallet
          </h2>
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {wallets.map((w) => (
              <div key={w.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-[#F5F5F7]">{w.name}</p>
                  <p className="text-slate-500 dark:text-[#98989D]">
                    {w.type.toUpperCase()} · Saldo {formatIDR(w.current_balance)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void updateWallet(ownerId, w.id, { is_active: !w.is_active })}
                >
                  <Badge variant={w.is_active ? 'success' : 'neutral'}>
                    {w.is_active ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </button>
              </div>
            ))}
          </div>
          <form
            onSubmit={handleAddWallet}
            className="space-y-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Input
                placeholder="Nama wallet baru"
                value={newWalletName}
                onChange={(e) => setNewWalletName(e.target.value)}
              />
              <Select
                value={newWalletType}
                onChange={(e) => setNewWalletType(e.target.value as WalletType)}
              >
                <option value="cash">Kas Tunai</option>
                <option value="bank">Rekening Bank</option>
                <option value="ewallet">E-Wallet / QRIS</option>
              </Select>
              <CurrencyInput value={newWalletBalance} onChange={setNewWalletBalance} placeholder="Saldo awal" />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              <Plus className="h-4 w-4" />
              Tambah Wallet Baru
            </Button>
          </form>
        </Card>

        {/* Expense Categories */}
        <Card className="space-y-3">
          <h2 className="text-sm font-bold text-indigo-600 dark:text-indigo-400">Kategori Pengeluaran</h2>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void toggleExpenseCategory(c.id, !c.is_active)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                  c.is_active
                    ? 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300'
                    : 'bg-black/[0.05] text-slate-400 line-through dark:bg-white/[0.08] dark:text-[#98989D]',
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <div className="flex-1">
              <Input
                placeholder="Tambah kategori biaya baru..."
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary">
              <Plus className="h-4 w-4" />
              Tambah
            </Button>
          </form>
        </Card>

        {/* Backup Shortcut */}
        <Card className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Backup & Sinkronisasi</p>
            <p className="text-xs text-slate-500 dark:text-[#98989D]">
              Backup terakhir: {settings?.last_backup_at ? formatDateTimeWIB(settings.last_backup_at) : 'Belum pernah'}
            </p>
          </div>
          <Link to="/backup-sync">
            <Button size="sm" variant="outline">
              Buka
            </Button>
          </Link>
        </Card>

        {/* Security / Local Lock */}
        {isPasswordlessLocal ? (
          <Card className="space-y-3">
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                  Mode Lokal Langsung (Tanpa Kunci Login)
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-[#98989D]">
                  Data 100% tersimpan lokal di perangkat ini tanpa perlu login ulang. Anda tetap bisa mengaktifkan kunci kata sandi opsional di bawah ini.
                </p>
              </div>
            </div>
            <form onSubmit={handleEnableLock} className="space-y-3 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
              <Input
                label="Email Pemilik"
                type="email"
                required
                value={lockEmail}
                onChange={(e) => setLockEmail(e.target.value)}
              />
              <Input
                label="Kata Sandi Baru (Min. 8 karakter)"
                type="password"
                required
                minLength={8}
                value={lockPassword}
                onChange={(e) => setLockPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
              />
              <Button type="submit" variant="outline" fullWidth>
                <Lock className="h-4 w-4" />
                Aktifkan Kunci Kata Sandi
              </Button>
            </form>
          </Card>
        ) : (
          <>
            <Card className="space-y-3">
              <form onSubmit={handleChangePassword} className="space-y-3">
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">
                  <KeyRound className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Keamanan Akun Pemilik ({session?.email})
                </h2>
                <Input
                  label="Kata Sandi Saat Ini"
                  type="password"
                  required
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                />
                <Input
                  label="Kata Sandi Baru (Min. 8 karakter)"
                  type="password"
                  required
                  minLength={8}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                />
                <Button type="submit" variant="outline" fullWidth>
                  Perbarui Kata Sandi
                </Button>
              </form>

              {!isSupabaseConfigured && (
                <form
                  onSubmit={handleDisableLock}
                  className="space-y-3 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]"
                >
                  <p className="text-xs font-semibold text-slate-700 dark:text-[#E5E5EA]">
                    Ubah ke Mode Lokal Langsung (Tanpa Login)
                  </p>
                  <Input
                    label="Konfirmasi Kata Sandi Saat Ini"
                    type="password"
                    required
                    value={disablePw}
                    onChange={(e) => setDisablePw(e.target.value)}
                  />
                  <Button type="submit" variant="secondary" fullWidth>
                    <Unlock className="h-4 w-4" />
                    Nonaktifkan Kunci Kata Sandi
                  </Button>
                </form>
              )}
            </Card>

            <div className="space-y-1.5">
              <Button variant="danger" fullWidth onClick={() => void signOut()}>
                {isSupabaseConfigured ? <LogOut className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {isSupabaseConfigured ? 'Keluar dari DepotFlow' : 'Kunci Aplikasi'}
              </Button>
              {!isSupabaseConfigured && (
                <p className="text-center text-[11px] text-slate-500 dark:text-[#98989D]">
                  Mengunci layar saja — tidak menghapus data lokal Anda.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
};
