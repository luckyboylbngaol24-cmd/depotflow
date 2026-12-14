import { MessageCircle, ReceiptText, Save } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { CurrencyInput, Input, Select, Textarea } from '../components/ui/Input';
import { db } from '../data/dexieDb';
import type { DeliveryStatus } from '../domain/types';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatDateTimeWIB, toWibDateKey, toWibTimeString, wibDateInputToIso } from '../lib/date';
import { formatIDR, normalizeWhatsAppPhone } from '../lib/format';
import { AppShell } from '../layouts/AppShell';
import { updateDeliveryOrder, updateDeliveryStatus } from '../services/deliveryService';

const STATUS_OPTIONS: Array<{ id: DeliveryStatus; label: string }> = [
  { id: 'pending', label: 'Menunggu (Pending)' },
  { id: 'processing', label: 'Sedang Diisi (Processing)' },
  { id: 'on_delivery', label: 'Dalam Pengantaran (On Delivery)' },
  { id: 'completed', label: 'Selesai (Completed)' },
  { id: 'cancelled', label: 'Dibatalkan (Cancelled)' },
];

export const DeliveryDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const { showToast } = useToast();
  const ownerId = session?.ownerId ?? '';

  const order = useLiveQuery(async () => (id ? await db.delivery_orders.get(id) : undefined), [id]);

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [deliveryDate, setDeliveryDate] = useState(toWibDateKey());
  const [deliveryTime, setDeliveryTime] = useState('09:00');
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!order) return;
    setCustomerName(order.customer_name);
    setPhone(order.phone);
    setAddress(order.address);
    setQuantity(order.quantity);
    setDeliveryDate(toWibDateKey(order.delivery_date));
    setDeliveryTime(toWibTimeString(order.delivery_date));
    setDeliveryFee(order.delivery_fee);
    setNotes(order.notes);
  }, [order]);

  if (!order) {
    return (
      <AppShell title="Detail Pengantaran" showBack backTo="/deliveries">
        <Card>
          <p className="text-sm text-slate-500 dark:text-[#98989D]">Pesanan tidak ditemukan...</p>
        </Card>
      </AppShell>
    );
  }

  const handleStatusChange = async (status: DeliveryStatus) => {
    await updateDeliveryStatus(ownerId, order.id, status);
    showToast(`Status pengantaran diubah menjadi ${status}`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDeliveryOrder(ownerId, order.id, {
        customer_name: customerName,
        phone,
        address,
        quantity,
        delivery_date: wibDateInputToIso(deliveryDate, deliveryTime),
        delivery_fee: deliveryFee,
        notes,
      });
      showToast('Detail pengantaran disimpan');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan detail.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const waHref = order.phone ? `https://wa.me/${normalizeWhatsAppPhone(order.phone)}` : '';

  return (
    <AppShell
      title={order.customer_name}
      subtitle={`Jadwal: ${formatDateTimeWIB(order.delivery_date)}`}
      showBack
      backTo="/deliveries"
    >
      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500 dark:text-[#98989D]">Status Pengantaran</span>
            <Badge variant={order.status === 'completed' ? 'success' : order.status === 'cancelled' ? 'danger' : 'teal'}>
              {STATUS_OPTIONS.find((s) => s.id === order.status)?.label ?? order.status}
            </Badge>
          </div>

          <Select
            label="Ubah Status"
            value={order.status}
            onChange={(e) => void handleStatusChange(e.target.value as DeliveryStatus)}
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-2 gap-2 pt-1">
            {waHref && (
              <a href={waHref} target="_blank" rel="noopener noreferrer">
                <Button variant="secondary" fullWidth size="sm">
                  <MessageCircle className="h-4 w-4" />
                  Chat Pelanggan
                </Button>
              </a>
            )}
            {!order.sale_id && order.status !== 'cancelled' ? (
              <Link to={`/transactions/new?deliveryId=${order.id}`} className={waHref ? '' : 'col-span-2'}>
                <Button fullWidth size="sm">
                  <ReceiptText className="h-4 w-4" />
                  Proses ke Transaksi
                </Button>
              </Link>
            ) : order.sale_id ? (
              <Link to={`/transactions/${order.sale_id}`} className={waHref ? '' : 'col-span-2'}>
                <Button variant="outline" fullWidth size="sm">
                  Lihat Invoice
                </Button>
              </Link>
            ) : null}
          </div>
        </Card>

        <Card>
          <form onSubmit={handleSave} className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F5F7]">Edit Informasi Pesanan</h2>
            <Input
              label="Nama Pelanggan"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
            <Input
              label="Nomor Telepon"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Textarea
              label="Alamat"
              required
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Jumlah Galon"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
              />
              <CurrencyInput
                label={`Biaya Antar (${formatIDR(deliveryFee)})`}
                value={deliveryFee}
                onChange={setDeliveryFee}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Tanggal"
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
              />
              <Input
                label="Jam"
                type="time"
                value={deliveryTime}
                onChange={(e) => setDeliveryTime(e.target.value)}
              />
            </div>
            <Textarea
              label="Catatan"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <Button type="submit" fullWidth loading={saving}>
              <Save className="h-4 w-4" />
              Simpan Perubahan
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
};
