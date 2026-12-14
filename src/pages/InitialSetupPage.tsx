import { Droplets, ShieldCheck, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CurrencyInput, Input } from '../components/ui/Input';
import { isSupabaseConfigured } from '../data/supabaseClient';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { runInitialSetup, seedExplicitDemoData } from '../services/setupService';

export const InitialSetupPage: React.FC = () => {
  const { refreshAuth } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('pemilik@depotflow.id');
  const [password, setPassword] = useState('');
  const [businessName, setBusinessName] = useState('Depot Air Tirta Sehat');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [defaultPrice, setDefaultPrice] = useState(5000);
  const [initialCash, setInitialCash] = useState(0);
  const [initialBank, setInitialBank] = useState(0);
  const [initialEwallet, setInitialEwallet] = useState(0);
  const [trackStock, setTrackStock] = useState(false);
  const [initialFilled, setInitialFilled] = useState(0);
  const [initialEmpty, setInitialEmpty] = useState(0);
  const [loadDemo, setLoadDemo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const session = await runInitialSetup({
        email,
        password,
        businessName,
        ownerName,
        phone,
        address,
        defaultPrice,
        initialCash,
        initialBank,
        initialEwallet,
        trackStock,
        initialFilled: trackStock ? initialFilled : 0,
        initialEmpty: trackStock ? initialEmpty : 0,
      });

      if (loadDemo) {
        await seedExplicitDemoData(session.ownerId);
      }

      await refreshAuth();
      showToast('Setup awal depot selesai! Selamat menggunakan DepotFlow.');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyelesaikan setup.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F2F2F7] px-4 py-6 safe-top safe-bottom dark:bg-black">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#4338CA] text-white shadow-sm dark:bg-indigo-500 dark:text-white">
              <Droplets className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Setup Awal DepotFlow
              </h1>
              <p className="text-xs text-slate-500 dark:text-[#98989D]">
                Buat akun pemilik tunggal & konfigurasi awal usaha
              </p>
            </div>
          </div>
          <Link to="/login" className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
            Sudah punya akun? Masuk
          </Link>
        </div>

        <Card className="p-5">
          {!isSupabaseConfigured && (
            <div className="mb-4 rounded-2xl bg-indigo-500/10 p-3 text-xs leading-relaxed text-indigo-800 dark:bg-indigo-400/12 dark:text-indigo-300">
              Mode Lokal aktif (Supabase belum dihubungkan di <code>.env</code>). Anda tetap dapat menggunakan seluruh fitur sekarang secara offline-first.
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-2xl bg-rose-500/12 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-3">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-indigo-600 dark:text-indigo-400">
                <ShieldCheck className="h-4 w-4" />
                1. Akun Pemilik (Single User)
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Email Pemilik"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Input
                  label="Kata Sandi"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                />
              </div>
            </div>

            <div className="space-y-3 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
              <h2 className="text-sm font-bold text-indigo-600 dark:text-indigo-400">2. Profil Usaha Depot</h2>
              <div className="grid gap-3 sm:grid-cols-2">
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
                  placeholder="Mis. Pak Hendra"
                />
                <Input
                  label="Nomor WhatsApp Depot"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812..."
                />
                <CurrencyInput
                  label="Harga Air Isi Ulang / Galon"
                  value={defaultPrice}
                  onChange={setDefaultPrice}
                  required
                />
              </div>
              <Input
                label="Alamat Depot"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Merdeka No. 10"
              />
            </div>

            <div className="space-y-3 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
              <h2 className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                3. Saldo Awal Wallet
              </h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <CurrencyInput label="Kas Tunai" value={initialCash} onChange={setInitialCash} />
                <CurrencyInput label="Rekening Bank" value={initialBank} onChange={setInitialBank} />
                <CurrencyInput label="E-Wallet / QRIS" value={initialEwallet} onChange={setInitialEwallet} />
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs font-medium text-slate-700 dark:text-[#E5E5EA]">
                <input
                  type="checkbox"
                  checked={trackStock}
                  onChange={(e) => setTrackStock(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                Aktifkan pelacakan stok galon (opsional — lewati jika isi ulang langsung sesuai pesanan)
              </label>
              {trackStock && (
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Stok Galon Isi Awal"
                    type="number"
                    min={0}
                    value={initialFilled}
                    onChange={(e) => setInitialFilled(Math.max(0, Number(e.target.value) || 0))}
                  />
                  <Input
                    label="Stok Galon Kosong Awal"
                    type="number"
                    min={0}
                    value={initialEmpty}
                    onChange={(e) => setInitialEmpty(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
              )}
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-indigo-500/10 p-3.5 dark:bg-indigo-400/12">
              <input
                type="checkbox"
                checked={loadDemo}
                onChange={(e) => setLoadDemo(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-indigo-600"
              />
              <span className="text-xs leading-relaxed text-slate-700 dark:text-[#E5E5EA]">
                <strong className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300">
                  <Sparkles className="h-3.5 w-3.5" /> Sertakan Data Contoh (Demo)
                </strong>
                <br />
                Opsional: tambahkan 3 pelanggan, contoh penjualan, piutang, pengeluaran, dan pesanan pengantaran berlabel Demo untuk eksplorasi cepat.
              </span>
            </label>

            <Button type="submit" fullWidth size="lg" loading={loading}>
              Mulai Gunakan DepotFlow
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};
