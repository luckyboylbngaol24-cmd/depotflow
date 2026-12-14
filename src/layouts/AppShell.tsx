import {
  ArrowLeft,
  BarChart3,
  Bell,
  CloudUpload,
  Droplets,
  Home,
  LayoutGrid,
  Moon,
  Package,
  Plus,
  ReceiptText,
  Settings,
  Sun,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SyncStatusPill } from '../components/SyncStatusPill';
import { useAuth } from '../hooks/useAuth';
import { useAppSettings, useNotifications, useProfile } from '../hooks/useDepotData';
import { useTheme } from '../hooks/useTheme';
import { cn } from '../lib/cn';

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
  const { isDark, toggleTheme } = useTheme();
  const profile = useProfile(session?.ownerId);
  const settings = useAppSettings(session?.ownerId);
  const notifications = useNotifications(session?.ownerId);
  const location = useLocation();
  const navigate = useNavigate();

  const unreadCount = (notifications ?? []).filter((n) => n.status !== 'read').length;
  const showFab = location.pathname === '/' || location.pathname === '/transactions';

  return (
    <div className="min-h-dvh bg-[#F2F2F7] text-slate-900 dark:bg-black dark:text-[#F5F5F7] md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-black/[0.06] md:bg-white dark:md:border-white/[0.08] dark:md:bg-[#1C1C1E]">
        <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] px-5 py-4 dark:border-white/[0.08]">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#4338CA] text-white shadow-xs dark:bg-indigo-500 dark:text-white">
              <Droplets className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {profile?.business_name || 'DepotFlow'}
              </p>
              <p className="truncate text-[11.5px] text-slate-500 dark:text-[#98989D]">
                {profile?.owner_name || 'Pemilik Depot'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-slate-600 hover:bg-black/[0.09] dark:bg-white/[0.09] dark:text-[#AEAEB2]"
            aria-label="Ubah tema"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <div className="p-3">
          <Link
            to="/transactions/new"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#4338CA] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgba(67,56,202,0.5)] hover:bg-[#3730A3] dark:bg-indigo-500 dark:text-white"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            Transaksi Baru
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          <p className="px-2.5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-400 dark:text-[#8E8E93]">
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
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition-colors',
                  active
                    ? 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-black/[0.04] dark:text-[#AEAEB2] dark:hover:bg-white/[0.06]',
                )}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {item.label}
              </Link>
            );
          })}

          <p className="px-2.5 pb-1 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-400 dark:text-[#8E8E93]">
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
                  'flex items-center justify-between rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition-colors',
                  active
                    ? 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-black/[0.04] dark:text-[#AEAEB2] dark:hover:bg-white/[0.06]',
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  {item.label}
                </span>
                {item.to === '/reminders' && unreadCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10.5px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-black/[0.06] p-3 dark:border-white/[0.08]">
          <SyncStatusPill />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-dvh flex-1 flex-col">
        <header className="safe-top sticky top-0 z-30 border-b border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#1C1C1E]">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 pb-3 pt-1.5 md:max-w-4xl">
            <div className="flex min-w-0 items-center gap-2.5">
              {showBack ? (
                <button
                  type="button"
                  onClick={() => (backTo ? navigate(backTo) : navigate(-1))}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.05] text-slate-800 hover:bg-black/[0.09] dark:bg-white/[0.1] dark:text-white"
                  aria-label="Kembali"
                >
                  <ArrowLeft className="h-4.5 w-4.5" />
                </button>
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#4338CA] text-white shadow-xs dark:bg-indigo-500 dark:text-white md:hidden">
                  <Droplets className="h-4.5 w-4.5" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="truncate text-[16px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white md:text-lg">
                  {title}
                </h1>
                {subtitle && (
                  <p className="truncate text-[11.5px] text-slate-500 dark:text-[#98989D]">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {rightSlot}
              <button
                type="button"
                onClick={toggleTheme}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.05] text-slate-700 hover:bg-black/[0.09] dark:bg-white/[0.1] dark:text-[#AEAEB2] md:hidden"
                aria-label="Ganti tema terang/gelap"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <Link
                to="/reminders"
                className="relative flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.05] text-slate-700 hover:bg-black/[0.09] dark:bg-white/[0.1] dark:text-[#AEAEB2]"
                aria-label="Pengingat tagihan"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>
              <Link
                to="/more"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.05] text-slate-700 hover:bg-black/[0.09] dark:bg-white/[0.1] dark:text-[#AEAEB2] md:hidden"
                aria-label="Menu lainnya"
              >
                <LayoutGrid className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {settings?.is_demo_data && (
            <div className="border-t border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-center text-[11.5px] font-semibold text-amber-800 dark:text-amber-300">
              Data Contoh (Demo) Aktif — Reset kapan saja di Backup & Sync.
            </div>
          )}
        </header>

        <main
          className={cn(
            'mx-auto w-full max-w-2xl flex-1 px-4 py-4 md:max-w-4xl md:px-6 md:pb-10',
            showFab ? 'pb-36' : 'safe-pb-nav',
          )}
        >
          {children}
        </main>
      </div>

      {/* Floating Thumb-Reachable iOS Capsule CTA */}
      {showFab && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(70px+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 md:hidden">
          <div className="flex w-full max-w-2xl justify-end">
            <Link
              to="/transactions/new"
              className="pointer-events-auto inline-flex h-[50px] items-center gap-2 rounded-full bg-[#4338CA] px-5 text-[14.5px] font-semibold text-white shadow-[0_10px_28px_-6px_rgba(67,56,202,0.55),0_2px_6px_rgba(0,0,0,0.12)] transition-transform duration-150 active:scale-[0.96] dark:bg-indigo-500 dark:text-white dark:shadow-[0_12px_30px_-6px_rgba(99,102,241,0.45)]"
            >
              <Plus className="h-5 w-5" strokeWidth={2.6} />
              <span>Jual Galon</span>
            </Link>
          </div>
        </div>
      )}

      {/* iOS Frosted Glass Bottom Tab Bar (5 Menu Utama) */}
      <nav
        aria-label="Navigasi Utama"
        className="ios-glass safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.08] dark:border-white/[0.1] md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 px-1 pt-1.5">
          {BOTTOM_NAV.map((item) => {
            const active = item.match(location.pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'group flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 transition-colors select-none',
                  active
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-[#8E8E93] dark:hover:text-white',
                )}
              >
                <Icon
                  className="h-[21px] w-[21px] transition-transform duration-150 group-active:scale-90"
                  strokeWidth={active ? 2.3 : 1.85}
                />
                <span
                  className={cn(
                    'truncate text-[10.5px] leading-tight tracking-[0.01em]',
                    active ? 'font-semibold' : 'font-medium',
                  )}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
