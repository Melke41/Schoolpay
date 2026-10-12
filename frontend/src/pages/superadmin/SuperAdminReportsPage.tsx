import { useState } from 'react';
import {
  downloadSystemSummary,
  downloadRevenueReport,
  downloadSchoolsPerformance,
} from '../../api/payments';

export const SuperAdminReportsPage = () => {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const [monthlyMonth, setMonthlyMonth] = useState<number>(currentMonth);
  const [monthlyYear, setMonthlyYear] = useState<number>(currentYear);
  const [annualYear, setAnnualYear] = useState<number>(currentYear);

  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const handleDownload = async (key: string, downloadFn: () => Promise<void>) => {
    setLoadingStates((prev) => ({ ...prev, [key]: true }));
    setToastMessage(null);
    try {
      await downloadFn();
      setToastMessage({ text: 'Report downloaded successfully', type: 'success' });
      setTimeout(() => setToastMessage(null), 4000);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } }; message?: string };
      const msg = err?.response?.data?.message || err?.message || 'Failed to download report';
      setToastMessage({ text: msg, type: 'error' });
      setTimeout(() => setToastMessage(null), 5000);
    } finally {
      setLoadingStates((prev) => ({ ...prev, [key]: false }));
    }
  };

  const months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' },
  ];

  const years = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Page Header */}
      <div className="border-b border-gray-200 pb-5">
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">System Reports & Platform Intelligence</h1>
        <p className="text-sm text-gray-500 mt-1">
          Generate platform-wide payment reconciliations, institutional comparisons, and annual subscription revenue reports.
        </p>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between shadow-sm transition-all ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {toastMessage.type === 'success' ? (
              <svg className="w-5 h-5 text-emerald-600 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                  clipRule="evenodd"
                />
              </svg>
            ) : (
              <svg className="w-5 h-5 text-rose-600 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-gray-400 hover:text-gray-600 text-xs uppercase font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SECTION 1: MONTHLY SYSTEM REPORTS */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-blue-900 to-indigo-900 px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-white/10 rounded-lg text-lg">🌐</span>
            <div>
              <h2 className="text-base font-semibold text-white tracking-wide uppercase">Monthly System Reports</h2>
              <p className="text-xs text-blue-200">Combined collections across all registered schools and institutional benchmarking</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <select
              id="sys-month-select"
              value={monthlyMonth}
              onChange={(e) => setMonthlyMonth(Number(e.target.value))}
              className="bg-white/10 text-white border border-white/20 rounded-lg px-3 py-1.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              {months.map((m) => (
                <option key={m.value} value={m.value} className="bg-slate-900 text-white">
                  {m.label}
                </option>
              ))}
            </select>
            <select
              id="sys-year-select"
              value={monthlyYear}
              onChange={(e) => setMonthlyYear(Number(e.target.value))}
              className="bg-white/10 text-white border border-white/20 rounded-lg px-3 py-1.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              {years.map((y) => (
                <option key={y} value={y} className="bg-slate-900 text-white">
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-6 divide-y divide-gray-100 space-y-5">
          {/* Item 1: System Payment Summary */}
          <div className="pt-2 first:pt-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-gray-900">System Payment Summary</h3>
                <span className="px-2 py-0.5 text-xs font-semibold bg-blue-100 text-blue-800 rounded-full">
                  All Schools Combined
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-0.5">
                Complete platform transactions. Excel (All Payments log & School subtotals) or 1-page Executive PDF (KPIs, Top/Bottom schools).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-sys-summary-xlsx"
                disabled={loadingStates['sys-summary-xlsx']}
                onClick={() => handleDownload('sys-summary-xlsx', () => downloadSystemSummary(monthlyMonth, monthlyYear, 'xlsx'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['sys-summary-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📊</span>
                )}
                <span>Excel (.xlsx) ↓</span>
              </button>
              <button
                type="button"
                id="btn-sys-summary-pdf"
                disabled={loadingStates['sys-summary-pdf']}
                onClick={() => handleDownload('sys-summary-pdf', () => downloadSystemSummary(monthlyMonth, monthlyYear, 'pdf'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['sys-summary-pdf'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-rose-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📄</span>
                )}
                <span>PDF ↓</span>
              </button>
            </div>
          </div>

          {/* Item 2: School Performance Report */}
          <div className="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-gray-900">School Performance Report</h3>
                <span className="px-2 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-800 rounded-full">
                  Ranked by Collection Rate
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-0.5">
                Multi-school comparison sorted by collection rate descending. Identifies top performers and schools requiring follow-up.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-schools-perf-xlsx"
                disabled={loadingStates['schools-perf-xlsx']}
                onClick={() => handleDownload('schools-perf-xlsx', () => downloadSchoolsPerformance(monthlyMonth, monthlyYear))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['schools-perf-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📊</span>
                )}
                <span>Excel (.xlsx) ↓</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: ANNUAL REPORTS */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-blue-900 to-indigo-900 px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-white/10 rounded-lg text-lg">💰</span>
            <div>
              <h2 className="text-base font-semibold text-white tracking-wide uppercase">Annual Reports</h2>
              <p className="text-xs text-blue-200">SchoolPay SaaS subscription revenue and recurring income audits</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="rev-year-select" className="text-xs text-blue-200 font-medium">Calendar Year:</label>
            <select
              id="rev-year-select"
              value={annualYear}
              onChange={(e) => setAnnualYear(Number(e.target.value))}
              className="bg-white/10 text-white border border-white/20 rounded-lg px-3 py-1.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              {years.map((y) => (
                <option key={y} value={y} className="bg-slate-900 text-white">
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-6 divide-y divide-gray-100">
          <div className="py-4 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-gray-900">Subscription Revenue Report</h3>
                <span className="px-2 py-0.5 text-xs font-semibold bg-purple-100 text-purple-800 rounded-full">
                  Paid Invoices Only
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-0.5">
                Full 12-month B2B subscription income audit. Excel (Invoice log & Monthly totals) or PDF (Executive breakdown & School averages).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-revenue-xlsx"
                disabled={loadingStates['revenue-xlsx']}
                onClick={() => handleDownload('revenue-xlsx', () => downloadRevenueReport(annualYear, 'xlsx'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['revenue-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📊</span>
                )}
                <span>Excel (.xlsx) ↓</span>
              </button>
              <button
                type="button"
                id="btn-revenue-pdf"
                disabled={loadingStates['revenue-pdf']}
                onClick={() => handleDownload('revenue-pdf', () => downloadRevenueReport(annualYear, 'pdf'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['revenue-pdf'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-rose-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📄</span>
                )}
                <span>PDF ↓</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SuperAdminReportsPage;
