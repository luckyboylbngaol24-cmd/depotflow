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
import { formatCompactIDR, formatIDR } from '../../lib/format';

export const Sales7DayChart: React.FC<{ data: DailySeriesPoint[] }> = ({ data }) => {
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="depotTealFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#176B61" stopOpacity={0.22} />
              <stop offset="95%" stopColor="#176B61" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E8EFED" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5B6B68' }} tickLine={false} axisLine={false} />
          <YAxis
            tickFormatter={(v) => formatCompactIDR(Number(v)).replace('Rp', '')}
            tick={{ fontSize: 11, fill: '#5B6B68' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(val, name) => [
              name === 'omzet' ? formatIDR(Number(val)) : `${val} galon`,
              name === 'omzet' ? 'Omzet' : 'Galon',
            ]}
            contentStyle={{
              borderRadius: '12px',
              border: '1px solid #E3EAE8',
              fontSize: '12px',
            }}
          />
          <Area
            type="monotone"
            dataKey="omzet"
            stroke="#176B61"
            strokeWidth={2.5}
            fill="url(#depotTealFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const IncomeExpenseChart: React.FC<{ data: DailySeriesPoint[] }> = ({ data }) => {
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E8EFED" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5B6B68' }} tickLine={false} axisLine={false} />
          <YAxis
            tickFormatter={(v) => formatCompactIDR(Number(v)).replace('Rp', '')}
            tick={{ fontSize: 11, fill: '#5B6B68' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(val, name) => [
              formatIDR(Number(val)),
              name === 'uangMasuk' ? 'Uang Masuk' : 'Pengeluaran',
            ]}
            contentStyle={{
              borderRadius: '12px',
              border: '1px solid #E3EAE8',
              fontSize: '12px',
            }}
          />
          <Bar dataKey="uangMasuk" fill="#176B61" radius={[6, 6, 0, 0]} maxBarSize={20} />
          <Bar dataKey="pengeluaran" fill="#D97757" radius={[6, 6, 0, 0]} maxBarSize={20} />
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
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E8EFED" vertical={false} />
          <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#5B6B68' }} tickLine={false} axisLine={false} />
          <YAxis
            tickFormatter={(v) => formatCompactIDR(Number(v)).replace('Rp', '')}
            tick={{ fontSize: 11, fill: '#5B6B68' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(val, name) => [
              formatIDR(Number(val)),
              name === 'omzet' ? 'Omzet' : name === 'pengeluaran' ? 'Pengeluaran' : 'Est. Laba',
            ]}
            contentStyle={{
              borderRadius: '12px',
              border: '1px solid #E3EAE8',
              fontSize: '12px',
            }}
          />
          <Bar dataKey="omzet" fill="#176B61" radius={[6, 6, 0, 0]} maxBarSize={22} />
          <Bar dataKey="pengeluaran" fill="#D97757" radius={[6, 6, 0, 0]} maxBarSize={22} />
          <Bar dataKey="estimasiLaba" fill="#4BA396" radius={[6, 6, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
