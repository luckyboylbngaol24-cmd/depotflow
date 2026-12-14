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
    <div className="flex min-h-dvh flex-col justify-center bg-[#F2F2F7] px-4 py-8 safe-top safe-bottom dark:bg-black">
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-[20px] bg-[#4338CA] text-white shadow-[0_12px_28px_-6px_rgba(67,56,202,0.45)] dark:bg-indigo-500 dark:text-white">
            <Droplets className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-[-0.03em] text-slate-900 dark:text-white">DepotFlow</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#98989D]">Sistem Manajemen Depot Air Isi Ulang</p>
        </div>

        <Card className="p-5">
          {!isSupabaseConfigured && (
            <div className="mb-4 rounded-2xl bg-indigo-500/10 p-3 text-xs leading-relaxed text-indigo-800 dark:bg-indigo-400/12 dark:text-indigo-300">
              <strong>Mode Penyimpanan Lokal:</strong> Variabel koneksi Supabase belum diisi di <code>.env</code>. Data tersimpan aman di perangkat (IndexedDB) dan siap sinkron begitu cloud terhubung.
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-2xl bg-rose-500/12 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {resetMode ? (
            <form onSubmit={handleReset} className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Reset Kata Sandi</h2>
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
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Masuk Pemilik Depot</h2>
                <p className="text-xs text-slate-500 dark:text-[#98989D]">
                  Satu akun pemilik untuk akses seluruh data usaha.
                </p>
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
                  className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Lupa kata sandi?
                </button>
                {!hasAccount && (
                  <Link to="/setup" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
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
