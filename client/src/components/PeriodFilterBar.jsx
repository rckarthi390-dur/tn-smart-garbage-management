import React from 'react';
import { Calendar } from 'lucide-react';
import { TWELVE_MONTHS, formatPeriodSummaryLabel } from '../utils/dateFilter';

export default function PeriodFilterBar({
  years = [],
  selectedYear,
  selectedMonth,
  onChangeYear,
  onChangeMonth,
  beforeUnfinishedCount = 0,
  beforeAllCount = 0,
  summary = null,
}) {
  const activePeriodLabel = formatPeriodSummaryLabel(selectedYear, selectedMonth);

  return (
    <div className="bg-white rounded-2xl border border-[#e6dfd3] px-3.5 py-2.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
      <div className="grid grid-cols-[auto_88px_minmax(0,1fr)] sm:flex sm:flex-wrap sm:items-center gap-2 w-full lg:w-auto items-center">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4b3425] pr-0.5 shrink-0">
          <Calendar className="w-3.5 h-3.5 text-[#c85a32] shrink-0" />
          <span>Year:</span>
        </span>

        <select
          aria-label="Filter by Year"
          value={selectedYear}
          onChange={(e) => onChangeYear(e.target.value)}
          className="w-full sm:w-auto px-2.5 py-1.5 rounded-xl border border-[#d9d1c3] bg-[#faf7f2] text-xs font-semibold text-[#1a1917] focus:outline-none focus:ring-2 focus:ring-[#4b3425]/30"
        >
          <option value="All">All Years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by Month"
          value={selectedMonth}
          onChange={(e) => onChangeMonth(e.target.value)}
          className="w-full min-w-0 sm:w-auto px-2.5 py-1.5 rounded-xl border border-[#d9d1c3] bg-[#faf7f2] text-xs font-semibold text-[#1a1917] truncate focus:outline-none focus:ring-2 focus:ring-[#4b3425]/30"
        >
          <option value="All">All Months</option>
          {TWELVE_MONTHS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
          <option value="__before_unfinished__">
            Before Months Unfinished ({beforeUnfinishedCount})
          </option>
          <option value="__before_all__">
            Before Months All Work ({beforeAllCount})
          </option>
        </select>
      </div>

      {summary && (
        <div className="pt-2 border-t border-[#f0eae0] lg:pt-0 lg:border-t-0 flex flex-col sm:flex-row sm:items-center gap-1.5 text-[11px] w-full lg:w-auto">
          <span className="font-bold text-[#4b3425] shrink-0">{activePeriodLabel}:</span>
          <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1 sm:gap-1.5 w-full sm:w-auto">
            <span className="text-center px-1.5 sm:px-2 py-0.5 rounded-full bg-[#faf7f2] border border-[#e6dfd3] font-bold text-[#1a1917] text-[10px] sm:text-[11px] whitespace-nowrap">
              {summary.total} Total
            </span>
            <span className="text-center px-1.5 sm:px-2 py-0.5 rounded-full bg-red-50 border border-red-200 font-semibold text-red-700 text-[10px] sm:text-[11px] whitespace-nowrap">
              Pending {summary.pending}
            </span>
            <span className="text-center px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-semibold text-amber-800 text-[10px] sm:text-[11px] whitespace-nowrap">
              Assigned {summary.assigned}
            </span>
            <span className="text-center px-1.5 sm:px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800 text-[10px] sm:text-[11px] whitespace-nowrap">
              Solved {summary.resolved}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
