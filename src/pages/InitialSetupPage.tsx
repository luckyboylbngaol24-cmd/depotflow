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
  const [initialFilled, setInitialFilled] = useState(30);
  const [initialEmpty, setInitialEmpty] = useState(15);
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
        initialFilled,
        initialEmpty,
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
    <div className="min-h-screen bg-[#F7F9F8] px-4 py-6 safe-top safe-bottom">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#176B61] text-white">
              <Droplets className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#202B29]">Setup Awal DepotFlow</h1>
              <p className="text-xs text-[#5B6B68]">Buat akun pemilik tunggal & konfigurasi awal usaha</p>
            </div>
          </div>
          <Link to="/login" className="text-xs font-semibold text-[#176B61] hover:underline">
            Sudah punya akun? Masuk
          </Link>
        </div>

        <Card className="p-5">
          {!isSupabaseConfigured && (
            <div className="mb-4 rounded-xl border border-[#DCEAE7] bg-[#F2FBF9] p-3 text-xs leading-relaxed text-[#176B61]">
              Mode Lokal aktif (Supabase belum dihubungkan di <code>.env</code>). Anda tetap dapat menggunakan seluruh fitur sekarang secara offline-first.
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-[#C83A3A]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-3">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#176B61]">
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

            <div className="space-y-3 border-t border-[#EEF2F1] pt-4">
              <h2 className="text-sm font-bold text-[#176B61]">2. Profil Usaha Depot</h2>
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

            <div className="space-y-3 border-t border-[#EEF2F1] pt-4">
              <h2 className="text-sm font-bold text-[#176B61]">3. Saldo Awal Wallet & Stok Awal Galon</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <CurrencyInput label="Kas Tunai" value={initialCash} onChange={setInitialCash} />
                <CurrencyInput label="Rekening Bank" value={initialBank} onChange={setInitialBank} />
                <CurrencyInput label="E-Wallet / QRIS" value={initialEwallet} onChange={setInitialEwallet} />
              </div>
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
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#DCEAE7] bg-[#F7FBFA] p-3">
              <input
                type="checkbox"
                checked={loadDemo}
                onChange={(e) => setLoadDemo(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#176B61]"
              />
              <span className="text-xs leading-relaxed text-[#3C4B48]">
                <strong className="inline-flex items-center gap-1 text-[#176B61]">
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
