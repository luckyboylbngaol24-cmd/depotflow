import { Droplets, Lock, Mail } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { isSupabaseConfigured } from '../data/supabaseClient';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { loginOwner, sendPasswordResetEmail } from '../services/authService';

export const LoginPage: React.FC = () => {
  const { refreshAuth, hasAccount } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginOwner(email, password);
      await refreshAuth();
      showToast('Berhasil masuk ke DepotFlow');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await sendPasswordResetEmail(email);
      showToast('Link reset password dikirim ke email Anda', 'info');
      setResetMode(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F7F9F8] px-4 py-8 safe-top safe-bottom">
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#176B61] text-white shadow-sm">
            <Droplets className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#202B29]">DepotFlow</h1>
          <p className="mt-1 text-sm text-[#5B6B68]">Sistem Manajemen Depot Air Isi Ulang</p>
        </div>

        <Card className="p-5">
          {!isSupabaseConfigured && (
            <div className="mb-4 rounded-xl border border-[#DCEAE7] bg-[#F2FBF9] p-3 text-xs leading-relaxed text-[#176B61]">
              <strong>Mode Penyimpanan Lokal:</strong> Variabel koneksi Supabase belum diisi di <code>.env</code>. Data tersimpan aman di perangkat (IndexedDB) dan antrean sinkronisasi siap dikirim begitu cloud terhubung.
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-[#C83A3A]">
              {error}
            </div>
          )}

          {resetMode ? (
            <form onSubmit={handleReset} className="space-y-4">
              <h2 className="text-base font-bold text-[#202B29]">Reset Kata Sandi</h2>
              <Input
                label="Email Pemilik"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pemilik@depotanda.id"
              />
              <Button type="submit" fullWidth loading={loading}>
                <Mail className="h-4 w-4" />
                Kirim Link Reset
              </Button>
              <Button type="button" variant="ghost" fullWidth onClick={() => setResetMode(false)}>
                Kembali ke Login
              </Button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#202B29]">Masuk Pemilik Depot</h2>
                <p className="text-xs text-[#5B6B68]">Satu akun pemilik untuk akses seluruh data usaha.</p>
              </div>
              <Input
                label="Email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pemilik@depot.id"
              />
              <Input
                label="Kata Sandi"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
              />
              <Button type="submit" fullWidth size="lg" loading={loading}>
                <Lock className="h-4 w-4" />
                Masuk
              </Button>
              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => setResetMode(true)}
                  className="font-semibold text-[#176B61] hover:underline"
                >
                  Lupa kata sandi?
                </button>
                {!hasAccount && (
                  <Link to="/setup" className="font-semibold text-[#176B61] hover:underline">
                    Setup Awal Pemilik &rarr;
                  </Link>
                )}
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
};
