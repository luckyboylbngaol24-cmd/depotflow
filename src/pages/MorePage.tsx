import {
  Bell,
  CheckSquare,
  ChevronRight,
  CloudUpload,
  LogOut,
  Package,
  ReceiptText,
  Settings,
  Truck,
  Wallet,
} from 'lucide-react';
import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../hooks/useAuth';
import { useNotifications, useProfile } from '../hooks/useDepotData';
import { AppShell } from '../layouts/AppShell';

export const MorePage: React.FC = () => {
  const { session, signOut } = useAuth();
  const profile = useProfile(session?.ownerId);
  const notifications = useNotifications(session?.ownerId) ?? [];
  const unread = notifications.filter((n) => n.status !== 'read').length;

  const items = [
    {
      to: '/receivables',
      title: 'Utang Piutang',
      desc: 'Daftar tagihan belum lunas & penagihan',
      icon: ReceiptText,
    },
    {
      to: '/reminders',
      title: 'Pengingat Tagihan',
      desc: 'Jadwal pengingat harian, Push & WhatsApp',
      icon: Bell,
      badge: unread > 0 ? `${unread} baru` : undefined,
    },
    {
      to: '/inventory',
      title: 'Stok Galon',
      desc: 'Kelola stok galon isi dan galon kosong',
      icon: Package,
    },
    {
      to: '/deliveries',
      title: 'Pesanan Pengantaran',
      desc: 'Jadwal antar galon ke pelanggan hari ini',
      icon: Truck,
    },
    {
      to: '/wallets/reconcile',
      title: 'Tutup Kas (Rekonsiliasi)',
      desc: 'Cocokkan saldo aplikasi dengan kas fisik',
      icon: CheckSquare,
    },
    {
      to: '/payments/collect',
      title: 'Catat Pembayaran Piutang',
      desc: 'Lunasi satu atau beberapa tagihan pelanggan',
      icon: Wallet,
    },
    {
      to: '/settings',
      title: 'Pengaturan Depot',
      desc: 'Harga galon, profil, wallet, stok & pengingat',
      icon: Settings,
    },
    {
      to: '/backup-sync',
      title: 'Backup & Sinkronisasi',
      desc: 'Status antrean offline, export JSON & log audit',
      icon: CloudUpload,
    },
  ];

  return (
    <AppShell title="Menu Lainnya" subtitle={profile?.business_name || 'DepotFlow'}>
      <div className="space-y-4">
        <Card className="divide-y divide-[#EEF2F1] p-0">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F7FAF9]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DDF2ED] text-[#176B61]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#202B29]">{item.title}</span>
                      {item.badge && (
                        <span className="rounded-full bg-[#C83A3A] px-2 py-0.5 text-[10px] font-bold text-white">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5B6B68]">{item.desc}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#8E9E9B]" />
              </Link>
            );
          })}
        </Card>

        <Button variant="outline" fullWidth onClick={() => void signOut()}>
          <LogOut className="h-4 w-4" />
          Keluar Akun ({session?.email})
        </Button>
      </div>
    </AppShell>
  );
};
