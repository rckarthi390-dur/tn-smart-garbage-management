/**
 * Shared local date / month / year / month-end backlog filtering utilities
 * for Citizen, EO/SI, Sanitation Worker, District Admin, and State Super Admin.
 */

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

export function getCurrentYearKey() {
  return String(new Date().getFullYear());
}

export function getPreviousMonthKey(monthKey = getCurrentMonthKey()) {
  const [yStr, mStr] = String(monthKey).split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return '';
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(ym) {
  if (!ym || ym === 'All') return 'All Months';
  const [yStr, mStr] = String(ym).split('-');
  const mIdx = Number(mStr) - 1;
  if (mIdx >= 0 && mIdx < 12) {
    return `${MONTH_NAMES[mIdx]} ${yStr}`;
  }
  return ym;
}

export function formatYmdLabel(ymd) {
  if (!ymd) return '';
  const [yStr, mStr, dStr] = String(ymd).split('-');
  const mIdx = Number(mStr) - 1;
  if (mIdx >= 0 && mIdx < 12 && dStr) {
    return `${Number(dStr)} ${MONTH_NAMES[mIdx]} ${yStr}`;
  }
  return ymd;
}

export function buildPeriodOptions(reports = []) {
  const currentMonth = getCurrentMonthKey();
  const currentYear = getCurrentYearKey();
  const prevMonth = getPreviousMonthKey(currentMonth);

  const monthSet = new Set([currentMonth]);
  if (prevMonth) monthSet.add(prevMonth);
  const yearSet = new Set([currentYear]);

  for (const r of reports) {
    const ymd = toLocalYmd(r?.createdAt);
    if (!ymd) continue;
    yearSet.add(ymd.slice(0, 4));
    monthSet.add(ymd.slice(0, 7));
  }

  return {
    years: Array.from(yearSet).sort((a, b) => b.localeCompare(a)),
    months: Array.from(monthSet).sort((a, b) => b.localeCompare(a)),
  };
}

export function filterReportsByPeriod(reports = [], { year = 'All', month = 'All', date = '' } = {}) {
  if (date) {
    return reports.filter((r) => toLocalYmd(r.createdAt) === date);
  }
  if (month === '__before_unfinished__') {
    return getBeforeMonthsUnfinished(reports);
  }
  if (month === '__before_all__') {
    return getBeforeMonthsReports(reports);
  }
  if (month && month !== 'All') {
    return reports.filter((r) => toLocalYmd(r.createdAt).startsWith(month));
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
