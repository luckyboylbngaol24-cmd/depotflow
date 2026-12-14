import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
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
