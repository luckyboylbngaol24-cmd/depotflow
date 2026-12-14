/**
 * Utilitas pemformatan mata uang IDR, angka, dan nomor WhatsApp Indonesia.
 * Seluruh kalkulasi Rupiah dijaga tetap integer (tanpa floating-point drift).
 */

export function toRupiahInt(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value) : 0;
  }
  const cleaned = String(value).replace(/[^\d-]/g, '');
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatIDR(amount: number | null | undefined): string {
  const num = toRupiahInt(amount);
  const absFormatted = Math.abs(num).toLocaleString('id-ID');
  return num < 0 ? `-Rp${absFormatted}` : `Rp${absFormatted}`;
}

export function formatCompactIDR(amount: number | null | undefined): string {
  const num = toRupiahInt(amount);
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    return `${sign}Rp${(abs / 1_000_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${(abs / 1_000_000).toFixed(1).replace('.', ',')}jt`;
  }
  if (abs >= 10_000) {
    return `${sign}Rp${Math.round(abs / 1_000)}rb`;
  }
  return formatIDR(num);
}

export function formatNumber(value: number | null | undefined): string {
  return Math.round(Number(value ?? 0)).toLocaleString('id-ID');
}

export function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return '62' + digits.slice(1);
  }
  if (digits.startsWith('8')) {
    return '62' + digits;
  }
  return digits;
}

export function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '-';
  if (digits.startsWith('62')) {
    return '0' + digits.slice(2);
  }
  return phone;
}

export function generateInvoiceNumber(dateIso?: string): string {
  const d = dateIso ? new Date(dateIso) : new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  })
    .format(d)
    .replace(/-/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `INV-${parts}-${rand}`;
}
