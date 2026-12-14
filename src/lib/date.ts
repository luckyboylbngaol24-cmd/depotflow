/**
 * Utilitas tanggal dan waktu Asia/Jakarta (WIB) dengan format DD/MM/YYYY.
 */

export const APP_TIMEZONE = 'Asia/Jakarta';

const ID_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const ID_DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/** Mengembalikan YYYY-MM-DD pada zona waktu Asia/Jakarta */
export function toWibDateKey(input: Date | string = new Date()): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) {
    return toWibDateKey(new Date());
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/** Mengembalikan HH:mm pada zona waktu Asia/Jakarta */
export function toWibTimeString(input: Date | string = new Date()): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

/** Format DD/MM/YYYY sesuai spesifikasi proyek */
export function formatDateDDMMYYYY(input: string | Date | null | undefined): string {
  if (!input) return '-';
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [y, m, d] = input.split('-');
    return `${d}/${m}/${y}`;
  }
  const key = toWibDateKey(input);
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateTimeWIB(input: string | Date | null | undefined): string {
  if (!input) return '-';
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '-';
  return `${formatDateDDMMYYYY(d)} ${toWibTimeString(d)} WIB`;
}

/** Format panjang Indonesia, mis. "14 Desember 2026" */
export function formatDateLongID(input: string | Date | null | undefined): string {
  if (!input) return 'Tanpa tanggal jatuh tempo';
  const key = typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input) ? input : toWibDateKey(input);
  const [y, m, d] = key.split('-').map(Number);
  return `${d} ${ID_MONTHS[(m || 1) - 1]} ${y}`;
}

export function formatShortDayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d, 12, 0, 0));
  return `${ID_DAYS_SHORT[dt.getUTCDay()]} ${String(d).padStart(2, '0')}`;
}

export function addDaysToWibKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export function endOfMonthWibKey(dateKey: string = toWibDateKey()): string {
  const [y, m] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m, 0, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export function startOfWeekWibKey(dateKey: string = toWibDateKey()): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d, 12, 0, 0));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

export function startOfMonthWibKey(dateKey: string = toWibDateKey()): string {
  return `${dateKey.slice(0, 7)}-01`;
}

export function getPresetDateRange(
  preset: 'today' | 'week' | 'month' | 'custom',
  customStart?: string,
  customEnd?: string,
): { startDate: string; endDate: string } {
  const today = toWibDateKey();
  if (preset === 'today') return { startDate: today, endDate: today };
  if (preset === 'week') return { startDate: startOfWeekWibKey(today), endDate: today };
  if (preset === 'month') return { startDate: startOfMonthWibKey(today), endDate: today };
  return {
    startDate: customStart || today,
    endDate: customEnd || today,
  };
}

/** Mengonversi YYYY-MM-DD + jam sekarang WIB ke ISO string untuk penyimpanan transaksi */
export function wibDateInputToIso(dateKey: string, timeHHmm?: string): string {
  const time = timeHHmm || toWibTimeString();
  return `${dateKey}T${time}:00+07:00`;
}

export function isDateInRange(isoOrKey: string, startDate: string, endDate: string): boolean {
  const key = /^\d{4}-\d{2}-\d{2}$/.test(isoOrKey) ? isoOrKey : toWibDateKey(isoOrKey);
  return key >= startDate && key <= endDate;
}
