import React from 'react';
import type { DateRangeFilterState } from '../../domain/types';
import { cn } from '../../lib/cn';
import { getPresetDateRange } from '../../lib/date';

const PRESETS: Array<{ id: DateRangeFilterState['preset']; label: string }> = [
  { id: 'today', label: 'Hari Ini' },
  { id: 'week', label: 'Minggu Ini' },
  { id: 'month', label: 'Bulan Ini' },
  { id: 'custom', label: 'Custom' },
];

export const DateRangeFilter: React.FC<{
  value: DateRangeFilterState;
  onChange: (next: DateRangeFilterState) => void;
}> = ({ value, onChange }) => {
  return (
    <div className="space-y-2.5">
      <div
        role="tablist"
        aria-label="Filter periode tanggal"
        className="grid grid-cols-4 rounded-[11px] bg-black/[0.06] p-[3px] dark:bg-white/[0.09]"
      >
        {PRESETS.map((p) => {
          const active = value.preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                const range = getPresetDateRange(p.id, value.startDate, value.endDate);
                onChange({ preset: p.id, ...range });
              }}
              className={cn(
                'min-h-[34px] rounded-[8.5px] px-2 py-1.5 text-[12px] font-medium transition-all duration-150 select-none',
                active
                  ? 'bg-white font-semibold text-slate-900 shadow-[0_1px_3px_rgba(0,0,0,0.10),0_1px_1px_rgba(0,0,0,0.04)] dark:bg-[#3A3A3C] dark:text-white dark:shadow-[0_1px_3px_rgba(0,0,0,0.4)]'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#98989D] dark:hover:text-white',
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {value.preset === 'custom' && (
        <div className="ios-card grid grid-cols-2 gap-2.5 rounded-2xl p-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-[#98989D]">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={value.startDate}
              onChange={(e) => onChange({ ...value, startDate: e.target.value })}
              className="w-full rounded-xl border border-black/[0.08] bg-[#F2F2F7] px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-white/[0.1] dark:bg-[#2C2C2E] dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-[#98989D]">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={value.endDate}
              onChange={(e) => onChange({ ...value, endDate: e.target.value })}
              className="w-full rounded-xl border border-black/[0.08] bg-[#F2F2F7] px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-white/[0.1] dark:bg-[#2C2C2E] dark:text-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};
