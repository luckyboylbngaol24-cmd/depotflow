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
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
        {PRESETS.map((p) => {
          const active = value.preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                const range = getPresetDateRange(p.id, value.startDate, value.endDate);
                onChange({ preset: p.id, ...range });
              }}
              className={cn(
                'min-h-[38px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                active
                  ? 'bg-[#176B61] text-white'
                  : 'border border-[#DCE6E3] bg-white text-[#4E5E5B] hover:bg-[#F0F5F3]',
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {value.preset === 'custom' && (
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E3EAE8] bg-white p-2.5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#5B6B68]">Dari Tanggal</label>
            <input
              type="date"
              value={value.startDate}
              onChange={(e) => onChange({ ...value, startDate: e.target.value })}
              className="w-full rounded-lg border border-[#D5E0DD] px-2.5 py-1.5 text-xs font-medium text-[#202B29]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#5B6B68]">Sampai Tanggal</label>
            <input
              type="date"
              value={value.endDate}
              onChange={(e) => onChange({ ...value, endDate: e.target.value })}
              className="w-full rounded-lg border border-[#D5E0DD] px-2.5 py-1.5 text-xs font-medium text-[#202B29]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
