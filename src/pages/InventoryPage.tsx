import { AlertTriangle, Package, SlidersHorizontal } from 'lucide-react';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { useAppSettings, useInventory, useInventoryMovements } from '../hooks/useDepotData';
import { formatDateTimeWIB } from '../lib/date';
import { AppShell } from '../layouts/AppShell';

const MOVEMENT_LABEL: Record<string, string> = {
  sale: 'Penjualan',
  return_empty: 'Galon Kosong Kembali',
  add: 'Penambahan Stok',
  reduce: 'Pengurangan Stok',
  damage: 'Kerusakan Galon',
  loss: 'Kehilangan Galon',
  correction: 'Koreksi Stok',
  void_reversal: 'Pembalikan Void',
};

export const InventoryPage: React.FC = () => {
  const { session } = useAuth();
  const ownerId = session?.ownerId;
  const settings = useAppSettings(ownerId);
  const inventory = useInventory(ownerId) ?? [];
  const movements = useInventoryMovements(ownerId) ?? [];

  const summaryRows = useMemo(() => {
    return inventory.map((inv) => {
      const movs = movements.filter((m) => m.inventory_id === inv.id);
      const stockIn = movs.filter((m) => m.quantity > 0).reduce((s, m) => s + m.quantity, 0);
      const stockOut = movs.filter((m) => m.quantity < 0).reduce((s, m) => s + Math.abs(m.quantity), 0);
      const isFilled = inv.item_type === 'filled_gallon';
      const minThreshold = isFilled
        ? settings?.min_filled_stock ?? 10
        : settings?.min_empty_stock ?? 5;
      return {
        inv,
        label: isFilled ? 'Galon Isi' : 'Galon Kosong',
        stockIn,
        stockOut,
        lowStock: inv.current_quantity <= minThreshold,
        minThreshold,
      };
    });
  }, [inventory, movements, settings]);

  const invLabelMap = useMemo(
    () =>
      new Map(
        inventory.map((i) => [i.id, i.item_type === 'filled_gallon' ? 'Galon Isi' : 'Galon Kosong']),
      ),
    [inventory],
  );

  return (
    <AppShell
      title="Stok Galon"
      subtitle="Pelacakan sederhana Galon Isi & Galon Kosong"
      showBack
      backTo="/more"
      rightSlot={
        <Link to="/inventory/adjust">
          <Button size="sm">
            <SlidersHorizontal className="h-4 w-4" />
            Sesuaikan
          </Button>
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {summaryRows.map((row) => (
            <Card key={row.inv.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300">
                    <Package className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">{row.label}</h2>
                    <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Batas min: {row.minThreshold} galon</p>
                  </div>
                </div>
                {row.lowStock ? (
                  <Badge variant="warning">
                    <AlertTriangle className="h-3 w-3" />
                    Stok Menipis
                  </Badge>
                ) : (
                  <Badge variant="success">Aman</Badge>
                )}
              </div>

              <div className="flex items-baseline justify-between rounded-xl bg-[#F2F2F7] dark:bg-[#2C2C2E] px-3.5 py-2.5">
                <span className="text-xs font-medium text-slate-500 dark:text-[#98989D]">Stok Saat Ini</span>
                <span className="tabular-nums text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  {row.inv.current_quantity} <span className="text-xs font-semibold">galon</span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-[#F2F2F7]/70 dark:bg-[#2C2C2E]/70 p-2">
                  <p className="text-[11px] text-slate-500 dark:text-[#98989D]">Awal</p>
                  <p className="tabular-nums font-bold">{row.inv.initial_quantity}</p>
                </div>
                <div className="rounded-lg bg-emerald-500/10 dark:bg-emerald-400/12 p-2">
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">Masuk</p>
                  <p className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">+{row.stockIn}</p>
                </div>
                <div className="rounded-lg bg-rose-500/10 dark:bg-rose-400/12 p-2">
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">Keluar</p>
                  <p className="tabular-nums font-bold text-rose-600 dark:text-rose-400">-{row.stockOut}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <Link to="/inventory/adjust" className="block">
          <Button variant="secondary" fullWidth>
            <SlidersHorizontal className="h-4 w-4" />
            Penyesuaian / Koreksi Stok Galon
          </Button>
        </Link>

        <div className="space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Riwayat Pergerakan Stok ({movements.length})</h2>
          {movements.length === 0 ? (
            <EmptyState
              icon={<Package className="h-6 w-6" />}
              title="Belum ada pergerakan stok"
              description="Penjualan galon, pengembalian galon kosong, dan penyesuaian manual akan tercatat di sini."
            />
          ) : (
            <Card className="divide-y divide-black/[0.06] dark:divide-white/[0.08] p-0">
              {movements.slice(0, 30).map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-[#F5F5F7]">
                      {invLabelMap.get(m.inventory_id) ?? 'Galon'} ·{' '}
                      {MOVEMENT_LABEL[m.movement_type] ?? m.movement_type}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-[#98989D]">{m.notes || '-'}</p>
                    <p className="text-[11px] text-slate-400 dark:text-[#8E8E93]">{formatDateTimeWIB(m.created_at)}</p>
                  </div>
                  <span
                    className={`tabular-nums shrink-0 text-sm font-extrabold ${
                      m.quantity >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                  </span>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
};
