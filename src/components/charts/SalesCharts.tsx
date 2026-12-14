import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DailySeriesPoint } from '../../domain/finance';
import { useTheme } from '../../hooks/useTheme';
import { formatCompactIDR, formatIDR } from '../../lib/format';

export const Sales7DayChart: React.FC<{ data: DailySeriesPoint[] }> = ({ data }) => {
  const { isDark } = useTheme();
  const accent = isDark ? '#818CF8' : '#4338CA';
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)';
  const tickColor = isDark ? '#98989D' : '#636366';

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="iosIndigoArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={accent} stopOpacity={0.28} />
              <stop offset="95%" stopColor={accent} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickColor }} tickLine={false} axisLine={false} />
          <YAxis
            tickFormatter={(v) => formatCompactIDR(Number(v)).replace('Rp', '')}
            tick={{ fontSize: 11, fill: tickColor }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(val, name) => [
              name === 'omzet' ? formatIDR(Number(val)) : `${val} galon`,
              name === 'omzet' ? 'Omzet' : 'Galon',
            ]}
            contentStyle={{
              backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
              borderRadius: '14px',
              color: isDark ? '#F5F5F7' : '#0F172A',
              fontSize: '12px',
            }}
          />
          <Area
            type="monotone"
            dataKey="omzet"
            stroke={accent}
            strokeWidth={2.5}
            fill="url(#iosIndigoArea)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const IncomeExpenseChart: React.FC<{ data: DailySeriesPoint[] }> = ({ data }) => {
  const { isDark } = useTheme();
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)';
  const tickColor = isDark ? '#98989D' : '#636366';

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickColor }} tickLine={false} axisLine={false} />
          <YAxis
            tickFormatter={(v) => formatCompactIDR(Number(v)).replace('Rp', '')}
            tick={{ fontSize: 11, fill: tickColor }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(val, name) => [
              formatIDR(Number(val)),
              name === 'uangMasuk' ? 'Uang Masuk' : 'Pengeluaran',
            ]}
            contentStyle={{
              backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
              borderRadius: '14px',
              color: isDark ? '#F5F5F7' : '#0F172A',
              fontSize: '12px',
            }}
          />
          <Bar dataKey="uangMasuk" fill={isDark ? '#34D399' : '#059669'} radius={[6, 6, 0, 0]} maxBarSize={20} />
          <Bar dataKey="pengeluaran" fill={isDark ? '#FB7185' : '#E11D48'} radius={[6, 6, 0, 0]} maxBarSize={20} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export interface MonthlyChartPoint {
  monthLabel: string;
  omzet: number;
  pengeluaran: number;
  estimasiLaba: number;
}

export const MonthlySummaryChart: React.FC<{ data: MonthlyChartPoint[] }> = ({ data }) => {
  const { isDark } = useTheme();
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)';
  const tickColor = isDark ? '#98989D' : '#636366';

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
          <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: tickColor }} tickLine={false} axisLine={false} />
          <YAxis
            tickFormatter={(v) => formatCompactIDR(Number(v)).replace('Rp', '')}
            tick={{ fontSize: 11, fill: tickColor }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(val, name) => [
              formatIDR(Number(val)),
              name === 'omzet' ? 'Omzet' : name === 'pengeluaran' ? 'Pengeluaran' : 'Est. Laba',
            ]}
            contentStyle={{
              backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
              borderRadius: '14px',
              color: isDark ? '#F5F5F7' : '#0F172A',
              fontSize: '12px',
            }}
          />
          <Bar dataKey="omzet" fill={isDark ? '#818CF8' : '#4338CA'} radius={[6, 6, 0, 0]} maxBarSize={20} />
          <Bar dataKey="pengeluaran" fill={isDark ? '#FB7185' : '#E11D48'} radius={[6, 6, 0, 0]} maxBarSize={20} />
          <Bar dataKey="estimasiLaba" fill={isDark ? '#38BDF8' : '#0284C7'} radius={[6, 6, 0, 0]} maxBarSize={20} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export interface ExpensePieDatum {
  name: string;
  value: number;
  count?: number;
}

const CHART_PALETTE_LIGHT = ['#4338CA', '#0EA5E9', '#10B981', '#F59E0B', '#F43F5E', '#8B5CF6'];
const CHART_PALETTE_DARK = ['#818CF8', '#38BDF8', '#34D399', '#FBBF24', '#FB7185', '#A78BFA'];

export const ExpenseDonutChart: React.FC<{ data: ExpensePieDatum[] }> = ({ data }) => {
  const { isDark } = useTheme();
  const palette = isDark ? CHART_PALETTE_DARK : CHART_PALETTE_LIGHT;

  const positive = data.filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  if (positive.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-slate-500 dark:text-[#98989D]">
        Belum ada data pengeluaran pada periode ini.
      </p>
    );
  }

  const slices =
    positive.length > 6
      ? [
          ...positive.slice(0, 5),
          {
            name: 'Lainnya',
            value: positive.slice(5).reduce((s, d) => s + d.value, 0),
          },
        ]
      : positive;
  const total = slices.reduce((s, d) => s + d.value, 0);

  return (
    <div className="space-y-3">
      <div className="relative h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={74}
              paddingAngle={3}
              stroke="none"
            >
              {slices.map((entry, idx) => (
                <Cell key={entry.name} fill={palette[idx % palette.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(val) => formatIDR(Number(val))}
              contentStyle={{
                backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
                borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
                borderRadius: '14px',
                color: isDark ? '#F5F5F7' : '#0F172A',
                fontSize: '12px',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#98989D]">
            Total
          </span>
          <span className="tabular-nums text-sm font-extrabold text-slate-900 dark:text-white">
            {formatCompactIDR(total)}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        {slices.map((item, idx) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          return (
            <div key={item.name} className="flex items-center justify-between text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: palette[idx % palette.length] }}
                />
                <span className="truncate font-medium text-slate-700 dark:text-[#E5E5EA]">{item.name}</span>
              </div>
              <div className="shrink-0 tabular-nums font-semibold text-slate-900 dark:text-[#F5F5F7]">
                <span className="mr-2 text-[11px] font-medium text-slate-500 dark:text-[#98989D]">{pct}%</span>
                {formatIDR(item.value)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const WalletShareChart: React.FC<{ data: Array<{ name: string; balance: number }> }> = ({ data }) => {
  const { isDark } = useTheme();
  const palette = isDark ? CHART_PALETTE_DARK : CHART_PALETTE_LIGHT;
  const positive = data.filter((w) => w.balance > 0);
  const total = positive.reduce((s, w) => s + w.balance, 0);

  if (total <= 0) {
    return (
      <p className="py-4 text-center text-xs text-slate-500 dark:text-[#98989D]">
        Total saldo wallet positif masih Rp0.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]">
        {positive.map((w, idx) => {
          const widthPct = Math.max(2, (w.balance / total) * 100);
          return (
            <div
              key={w.name}
              style={{ width: `${widthPct}%`, backgroundColor: palette[idx % palette.length] }}
              className="h-full first:rounded-l-full last:rounded-r-full"
              title={`${w.name}: ${formatIDR(w.balance)}`}
            />
          );
        })}
      </div>
      <div className="space-y-1.5">
        {data.map((w, idx) => {
          const pct = w.balance > 0 ? Math.round((w.balance / total) * 100) : 0;
          return (
            <div key={w.name} className="flex items-center justify-between text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: palette[idx % palette.length] }}
                />
                <span className="truncate font-medium text-slate-700 dark:text-[#E5E5EA]">{w.name}</span>
              </div>
              <div className="shrink-0 tabular-nums font-semibold text-slate-900 dark:text-[#F5F5F7]">
                <span className="mr-2 text-[11px] font-medium text-slate-500 dark:text-[#98989D]">{pct}%</span>
                {formatIDR(w.balance)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const TopCustomersChart: React.FC<{ data: Array<{ name: string; totalPurchases: number }> }> = ({
  data,
}) => {
  const { isDark } = useTheme();
  const accent = isDark ? '#818CF8' : '#4338CA';
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)';
  const tickColor = isDark ? '#98989D' : '#636366';

  const top5 = data
    .filter((c) => c.totalPurchases > 0)
    .sort((a, b) => b.totalPurchases - a.totalPurchases)
    .slice(0, 5)
    .map((c) => ({
      ...c,
      shortName: c.name.length > 14 ? `${c.name.slice(0, 13)}…` : c.name,
    }));

  if (top5.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-slate-500 dark:text-[#98989D]">
        Belum ada transaksi pelanggan tercatat.
      </p>
    );
  }

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={top5} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={(v) => formatCompactIDR(Number(v)).replace('Rp', '')}
            tick={{ fontSize: 11, fill: tickColor }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            type="category"
            dataKey="shortName"
            width={100}
            tick={{ fontSize: 11, fill: tickColor }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(val) => [formatIDR(Number(val)), 'Total Pembelian']}
            contentStyle={{
              backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)',
              borderRadius: '14px',
              color: isDark ? '#F5F5F7' : '#0F172A',
              fontSize: '12px',
            }}
          />
          <Bar dataKey="totalPurchases" fill={accent} radius={[0, 6, 6, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
