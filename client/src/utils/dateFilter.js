/**
 * Shared local Year / 12-Month / Before-Months filtering utilities
 * for Citizen, EO/SI, Sanitation Worker, District Admin, and State Super Admin.
 */

export const TWELVE_MONTHS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export function toLocalYmd(val) {
  if (!val) return '';
  const str = String(val).trim();
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)
    ? `${str.replace(' ', 'T')}Z`
    : str;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getCurrentMonthNum() {
  return String(new Date().getMonth() + 1).padStart(2, '0');
}

export function getCurrentYearKey() {
  return String(new Date().getFullYear());
}

export function getMonthNameByNum(num) {
  const found = TWELVE_MONTHS.find((m) => m.value === String(num).padStart(2, '0'));
  return found ? found.label : String(num || '');
}

export function formatPeriodSummaryLabel(year = 'All', month = 'All') {
  if (month === '__before_unfinished__') return 'Before Months Unfinished';
  if (month === '__before_all__') return 'Before Months All Work';
  if (month && month !== 'All') {
    const mName = getMonthNameByNum(month);
    return year && year !== 'All' ? `${mName} ${year}` : mName;
  }
  if (year && year !== 'All') return `Year ${year}`;
  return 'All Months';
}

export function buildPeriodOptions(reports = []) {
  const currentYear = getCurrentYearKey();
  const yearSet = new Set([currentYear]);

  for (const r of reports) {
    const ymd = toLocalYmd(r?.createdAt);
    if (!ymd) continue;
    yearSet.add(ymd.slice(0, 4));
  }

  return {
    years: Array.from(yearSet).sort((a, b) => b.localeCompare(a)),
  };
}

export function filterReportsByPeriod(reports = [], { year = 'All', month = 'All' } = {}) {
  if (month === '__before_unfinished__') {
    return getBeforeMonthsUnfinished(reports);
  }
  if (month === '__before_all__') {
    return getBeforeMonthsReports(reports);
  }
  if (month && month !== 'All') {
    if (year && year !== 'All') {
      const prefix = `${year}-${month}`;
      return reports.filter((r) => toLocalYmd(r.createdAt).startsWith(prefix));
    }
    return reports.filter((r) => toLocalYmd(r.createdAt).slice(5, 7) === month);
  }
  if (year && year !== 'All') {
    return reports.filter((r) => toLocalYmd(r.createdAt).startsWith(`${year}-`));
  }
  return reports;
}

export function getBeforeMonthsReports(reports = [], refMonth = getCurrentMonthKey()) {
  return reports.filter((r) => {
    const ymd = toLocalYmd(r.createdAt);
    if (!ymd) return false;
    return ymd.slice(0, 7) < refMonth;
  });
}

export function getBeforeMonthsUnfinished(reports = [], refMonth = getCurrentMonthKey()) {
  return getBeforeMonthsReports(reports, refMonth).filter((r) => r.status !== 'Resolved');
}
