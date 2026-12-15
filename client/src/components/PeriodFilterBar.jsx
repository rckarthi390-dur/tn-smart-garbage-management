import React from 'react';
import { Calendar, RotateCcw } from 'lucide-react';
import {
  formatMonthLabel,
  formatYmdLabel,
  getCurrentMonthKey,
  getCurrentYearKey,
  getPreviousMonthKey,
} from '../utils/dateFilter';

export default function PeriodFilterBar({
  years = [],
  months = [],
  selectedYear,
  selectedMonth,
  selectedDate,
  onChangeYear,
  onChangeMonth,
  onChangeDate,
  onResetCurrentMonth,
  beforeUnfinishedCount = 0,
  beforeAllCount = 0,
  summary = null,
}) {
  const currentMonth = getCurrentMonthKey();
  const prevMonth = getPreviousMonthKey(currentMonth);

  const visibleMonths =
    selectedYear && selectedYear !== 'All'
      ? months.filter((m) => m.startsWith(`${selectedYear}-`))
      : months;

  const isCustomPeriod =
    Boolean(selectedDate) ||
    selectedMonth !== currentMonth ||
    (selectedYear !== getCurrentYearKey() && selectedYear !== 'All');

  const activePeriodLabel = selectedDate
    ? formatYmdLabel(selectedDate)
    : selectedMonth === '__before_unfinished__'
    ? 'Before Months Unfinished'
    : selectedMonth === '__before_all__'
    ? 'All Previous Months Work'
    : selectedMonth === currentMonth
    ? `This Month (${formatMonthLabel(currentMonth)})`
    : selectedMonth === prevMonth
    ? `Last Month (${formatMonthLabel(prevMonth)})`
    : selectedMonth !== 'All'
    ? formatMonthLabel(selectedMonth)
    : selectedYear !== 'All'
    ? `Year ${selectedYear}`
    : 'All Time';

  return (
    <div className="bg-white rounded-2xl border border-[#e6dfd3] px-3.5 py-2.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4b3425] pr-1">
          <Calendar className="w-3.5 h-3.5 text-[#c85a32]" />
          <span>Period:</span>
        </span>

        <select
          aria-label="Filter by Year"
          value={selectedYear}
          onChange={(e) => onChangeYear(e.target.value)}
          className="px-2.5 py-1.5 rounded-xl border border-[#d9d1c3] bg-[#faf7f2] text-xs font-semibold text-[#1a1917] focus:outline-none focus:ring-2 focus:ring-[#4b3425]/30"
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
          className="px-2.5 py-1.5 rounded-xl border border-[#d9d1c3] bg-[#faf7f2] text-xs font-semibold text-[#1a1917] focus:outline-none focus:ring-2 focus:ring-[#4b3425]/30"
        >
          <option value="All">All Months</option>
          <option value="__before_unfinished__">
            Before Months Unfinished ({beforeUnfinishedCount})
          </option>
          <option value="__before_all__">
            Before Months All Work ({beforeAllCount})
          </option>
          {visibleMonths.map((m) => (
            <option key={m} value={m}>
              {m === currentMonth
                ? `This Month (${formatMonthLabel(m)})`
                : m === prevMonth
                ? `Last Month (${formatMonthLabel(m)})`
                : formatMonthLabel(m)}
            </option>
          ))}
        </select>

        <div className="inline-flex items-center gap-1.5">
          <input
            aria-label="Filter by Exact Date"
            type="date"
            value={selectedDate}
            onChange={(e) => onChangeDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-[#d9d1c3] bg-[#faf7f2] text-xs font-semibold text-[#1a1917] focus:outline-none focus:ring-2 focus:ring-[#4b3425]/30"
          />
          {selectedDate && (
            <button
              type="button"
              onClick={() => onChangeDate('')}
              className="text-[11px] font-semibold text-[#4b3425] hover:underline"
            >
              Clear Date
            </button>
          )}
        </div>

        {isCustomPeriod && onResetCurrentMonth && (
          <button
            type="button"
            onClick={onResetCurrentMonth}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f6ece3] hover:bg-[#ede0d3] text-[#4b3425] border border-[#e4ccb9] text-[11px] font-bold transition"
          >
            <RotateCcw className="w-3 h-3" />
            This Month
          </button>
        )}
      </div>

      {summary && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-bold text-[#4b3425]">{activePeriodLabel}:</span>
          <span className="px-2 py-0.5 rounded-full bg-[#faf7f2] border border-[#e6dfd3] font-bold text-[#1a1917]">
            {summary.total} Total
          </span>
          <span className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 font-semibold text-red-700">
            Pending {summary.pending}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-semibold text-amber-800">
            Assigned {summary.assigned}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800">
            Solved {summary.resolved}
          </span>
        </div>
      )}
    </div>
  );
}
