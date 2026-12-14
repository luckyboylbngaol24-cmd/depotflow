import {
  ArrowLeft,
  BarChart3,
  Bell,
  CloudUpload,
  Droplets,
  Home,
  LayoutGrid,
  Package,
  Plus,
  ReceiptText,
  Settings,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useAppSettings, useNotifications, useProfile } from '../hooks/useDepotData';
import { cn } from '../lib/cn';
import { SyncStatusPill } from '../components/SyncStatusPill';

const BOTTOM_NAV = [
  { to: '/', label: 'Dashboard', icon: Home, match: (p: string) => p === '/' },
  {
    to: '/transactions',
    label: 'Transaksi',
    icon: ReceiptText,
    match: (p: string) => p.startsWith('/transactions'),
  },
  {
    to: '/customers',
    label: 'Pelanggan',
    icon: Users,
    match: (p: string) => p.startsWith('/customers') || p.startsWith('/receivables') || p.startsWith('/payments'),
  },
  {
    to: '/wallets',
    label: 'Wallet',
    icon: Wallet,
    match: (p: string) => p.startsWith('/wallets') || p.startsWith('/expenses'),
  },
  { to: '/reports', label: 'Laporan', icon: BarChart3, match: (p: string) => p.startsWith('/reports') },
];

const EXTRA_NAV = [
  { to: '/receivables', label: 'Utang Piutang', icon: ReceiptText },
  { to: '/reminders', label: 'Pengingat Tagihan', icon: Bell },
  { to: '/inventory', label: 'Stok Galon', icon: Package },
  { to: '/deliveries', label: 'Pengantaran', icon: Truck },
  { to: '/settings', label: 'Pengaturan', icon: Settings },
  { to: '/backup-sync', label: 'Backup & Sync', icon: CloudUpload },
];

export const AppShell: React.FC<{
  title: string;
  subtitle?: string;
  showBack?: boolean;
  backTo?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, showBack = false, backTo, rightSlot, children }) => {
  const { session } = useAuth();
  const profile = useProfile(session?.ownerId);
  const settings = useAppSettings(session?.ownerId);
  const notifications = useNotifications(session?.ownerId);
  const location = useLocation();
  const navigate = useNavigate();

  const unreadCount = (notifications ?? []).filter((n) => n.status !== 'read').length;

  return (
    <div className="min-h-screen bg-[#F7F9F8] text-[#202B29] md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-[#E3EAE8] md:bg-white">
        <div className="flex items-center gap-2.5 border-b border-[#EEF2F1] px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#176B61] text-white">
            <Droplets className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-[#202B29]">
              {profile?.business_name || 'DepotFlow'}
            </p>
            <p className="truncate text-[11px] text-[#5B6B68]">{profile?.owner_name || 'Pemilik Depot'}</p>
          </div>
        </div>

        <div className="p-3">
          <Link
            to="/transactions/new"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#176B61] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#12564E]"
          >
            <Plus className="h-4 w-4" />
            Transaksi Baru
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          <p className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-[#7A8A87]">
            Menu Utama
          </p>
          {BOTTOM_NAV.map((item) => {
            const active = item.match(location.pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
                  active
                    ? 'bg-[#DDF2ED] text-[#176B61]'
                    : 'text-[#4E5E5B] hover:bg-[#F3F7F6]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}

          <p className="px-2.5 pb-1 pt-4 text-[10px] font-bold uppercase tracking-wider text-[#7A8A87]">
            Operasional & Pengaturan
          </p>
          {EXTRA_NAV.map((item) => {
            const active = location.pathname.startsWith(item.to);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
                  active
                    ? 'bg-[#DDF2ED] text-[#176B61]'
                    : 'text-[#4E5E5B] hover:bg-[#F3F7F6]',
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {item.to === '/reminders' && unreadCount > 0 && (
                  <span className="rounded-full bg-[#C83A3A] px-2 py-0.5 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#EEF2F1] p-3">
          <SyncStatusPill />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[#E3EAE8] bg-white/95 backdrop-blur-md safe-top">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {showBack ? (
                <button
                  type="button"
                  onClick={() => (backTo ? navigate(backTo) : navigate(-1))}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E3EAE8] bg-white text-[#202B29] hover:bg-[#F2F6F5]"
                  aria-label="Kembali"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#176B61] text-white md:hidden">
                  <Droplets className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="truncate text-base font-extrabold tracking-tight text-[#202B29] md:text-lg">
                  {title}
                </h1>
                {subtitle && <p className="truncate text-xs text-[#5B6B68]">{subtitle}</p>}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {rightSlot}
              <div className="md:hidden">
                <SyncStatusPill compact />
              </div>
              <Link
                to="/reminders"
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#E3EAE8] bg-white text-[#202B29] hover:bg-[#F2F6F5]"
                aria-label="Pengingat tagihan"
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C83A3A] px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>
              <Link
                to="/more"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E3EAE8] bg-white text-[#202B29] hover:bg-[#F2F6F5] md:hidden"
                aria-label="Menu lainnya"
              >
                <LayoutGrid className="h-4.5 w-4.5" />
              </Link>
            </div>
          </div>

          {settings?.is_demo_data && (
            <div className="border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-[11px] font-semibold text-amber-900">
              Data Contoh (Demo) Aktif — Angka berikut adalah data simulasi. Anda dapat mereset melalui Menu Backup & Sync.
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-4 safe-pb-nav md:px-6 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (5 Menu Utama) */}
      <nav
        aria-label="Navigasi Utama"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E3EAE8] bg-white/95 backdrop-blur-md safe-bottom md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {BOTTOM_NAV.map((item) => {
            const active = item.match(location.pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold transition-colors',
                  active ? 'text-[#176B61]' : 'text-[#6A7B78]',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-11 items-center justify-center rounded-full transition-colors',
                    active && 'bg-[#DDF2ED]',
                  )}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
