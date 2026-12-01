import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  downloadSystemSummary,
  downloadRevenueReport,
  downloadSchoolsPerformance,
} from '../../api/payments';
import {
  getPlatformFeeSummary,
  exportPlatformFeeSummary,
  type PlatformFeeSummaryDto,
} from '../../api/payment-settings';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';

export const SuperAdminReportsPage = () => {
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const [monthlyMonth, setMonthlyMonth] = useState<number>(currentMonth);
  const [monthlyYear, setMonthlyYear] = useState<number>(currentYear);
  const [annualYear, setAnnualYear] = useState<number>(currentYear);

  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});

  const handleDownload = async (key: string, downloadFn: () => Promise<void>) => {
    setLoadingStates((prev) => ({ ...prev, [key]: true }));
    try {
      await downloadFn();
      showSuccess('Report downloaded successfully');
    } catch (error: unknown) {
      showError(getErrorMessage(error));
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
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">System Reports & Platform Intelligence</h1>
        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
          Platform-wide payment, school performance, and subscription reports.
        </p>
      </div>


      {/* SECTION 1: MONTHLY SYSTEM REPORTS */}
      <div className="bg-white rounded-2xl border border-[#E1E7EC] shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-[#46319B] to-[#2A1B66] px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-white/10 rounded-lg text-lg">🌐</span>
            <div>
              <h2 className="text-xl font-semibold text-white tracking-wide uppercase">Monthly System Reports</h2>
              <p className="text-[18px] md:text-[16px] text-[#F3F2F9]">All schools combined</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <select
              id="sys-month-select"
              value={monthlyMonth}
              onChange={(e) => setMonthlyMonth(Number(e.target.value))}
              className="bg-white/10 text-white border border-white/20 rounded-lg px-3 py-1.5 text-[18px] md:text-[16px] font-semibold focus:outline-none focus:ring-2 focus:ring-white"
            >
              {months.map((m) => (
                <option key={m.value} value={m.value} className="bg-[#15151B] text-white">
                  {m.label}
                </option>
              ))}
            </select>
            <select
              id="sys-year-select"
              value={monthlyYear}
              onChange={(e) => setMonthlyYear(Number(e.target.value))}
              className="bg-white/10 text-white border border-white/20 rounded-lg px-3 py-1.5 text-[18px] md:text-[16px] font-semibold focus:outline-none focus:ring-2 focus:ring-white"
            >
              {years.map((y) => (
                <option key={y} value={y} className="bg-[#15151B] text-white">
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-6 divide-y divide-[#E1E7EC] space-y-5">
          {/* Item 1: System Payment Summary */}
          <div className="pt-2 first:pt-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xl font-semibold text-[#15151B]">System Payment Summary</h3>
                <span className="px-2.5 py-0.5 text-[18px] md:text-[16px] font-semibold bg-[#F3F2F9] text-[#46319B] rounded-full">
                  All Schools Combined
                </span>
              </div>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                Platform transactions log and school subtotals (Excel or Executive PDF).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-sys-summary-xlsx"
                disabled={loadingStates['sys-summary-xlsx']}
                onClick={() => handleDownload('sys-summary-xlsx', () => downloadSystemSummary(monthlyMonth, monthlyYear, 'xlsx'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-[18px] md:text-[16px] font-medium text-[#46319B] bg-[#F3F2F9] hover:bg-[#E1E7EC] border border-[#E1E7EC] rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['sys-summary-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-[#46319B] border-t-transparent rounded-full" />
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
                className="inline-flex items-center gap-2 px-4 py-2 text-[18px] md:text-[16px] font-medium text-[#9A3412] bg-[#FFF0EB] hover:bg-[#C2410C]/15 border border-[#C2410C]/30 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['sys-summary-pdf'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-[#C2410C] border-t-transparent rounded-full" />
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
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xl font-semibold text-[#15151B]">School Performance Report</h3>
                <span className="px-2.5 py-0.5 text-[18px] md:text-[16px] font-semibold bg-[#F3F2F9] text-[#46319B] rounded-full">
                  Ranked by Collection Rate
                </span>
              </div>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                Multi-school comparison sorted by collection rate.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-schools-perf-xlsx"
                disabled={loadingStates['schools-perf-xlsx']}
                onClick={() => handleDownload('schools-perf-xlsx', () => downloadSchoolsPerformance(monthlyMonth, monthlyYear))}
                className="inline-flex items-center gap-2 px-4 py-2 text-[18px] md:text-[16px] font-medium text-[#46319B] bg-[#F3F2F9] hover:bg-[#E1E7EC] border border-[#E1E7EC] rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['schools-perf-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-[#46319B] border-t-transparent rounded-full" />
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
      <div className="bg-white rounded-2xl border border-[#E1E7EC] shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-[#46319B] to-[#2A1B66] px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-white/10 rounded-lg text-lg">💰</span>
            <div>
              <h2 className="text-xl font-semibold text-white tracking-wide uppercase">Annual Reports</h2>
              <p className="text-[18px] md:text-[16px] text-[#F3F2F9]">SaaS subscription revenue audit</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="rev-year-select" className="text-[18px] md:text-[16px] text-[#F3F2F9] font-medium">Calendar Year:</label>
            <select
              id="rev-year-select"
              value={annualYear}
              onChange={(e) => setAnnualYear(Number(e.target.value))}
              className="bg-white/10 text-white border border-white/20 rounded-lg px-3 py-1.5 text-[18px] md:text-[16px] font-semibold focus:outline-none focus:ring-2 focus:ring-white"
            >
              {years.map((y) => (
                <option key={y} value={y} className="bg-[#15151B] text-white">
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-6 divide-y divide-[#E1E7EC]">
          <div className="py-4 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xl font-semibold text-[#15151B]">Subscription Revenue Report</h3>
                <span className="px-2.5 py-0.5 text-[18px] md:text-[16px] font-semibold bg-[#F3F2F9] text-[#46319B] rounded-full">
                  Paid Invoices Only
                </span>
              </div>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
                12-month subscription income audit (Excel or PDF).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-revenue-xlsx"
                disabled={loadingStates['revenue-xlsx']}
                onClick={() => handleDownload('revenue-xlsx', () => downloadRevenueReport(annualYear, 'xlsx'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-[18px] md:text-[16px] font-medium text-[#46319B] bg-[#F3F2F9] hover:bg-[#E1E7EC] border border-[#E1E7EC] rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['revenue-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-[#46319B] border-t-transparent rounded-full" />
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
                className="inline-flex items-center gap-2 px-4 py-2 text-[18px] md:text-[16px] font-medium text-[#9A3412] bg-[#FFF0EB] hover:bg-[#C2410C]/15 border border-[#C2410C]/30 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['revenue-pdf'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-[#C2410C] border-t-transparent rounded-full" />
                ) : (
                  <span>📄</span>
                )}
                <span>PDF ↓</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: PLATFORM TRANSACTION FEES & COMMISSION AUDIT (STEP 6C) */}
      <div className="bg-white rounded-2xl border border-[#E1E7EC] shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-[#46319B] to-[#2A1B66] px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-white/10 rounded-lg text-lg">💳</span>
            <div>
              <h2 className="text-xl font-semibold text-white tracking-wide uppercase">Platform Transaction Fees</h2>
              <p className="text-[18px] md:text-[16px] text-[#F3F2F9]">Digital collection micro-fees across all schools</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              id="btn-platform-fees-xlsx"
              disabled={loadingStates['platform-fees-xlsx']}
              onClick={() =>
                handleDownload('platform-fees-xlsx', async () => {
                  const resp = await exportPlatformFeeSummary(monthlyMonth, monthlyYear);
                  const url = window.URL.createObjectURL(new Blob([resp.data]));
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `Platform_Fees_Summary_${monthlyMonth}_${monthlyYear}.xlsx`;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-[18px] md:text-[16px] font-semibold text-[#46319B] bg-white hover:bg-[#F3F2F9] rounded-lg transition disabled:opacity-50 shadow-sm"
            >
              {loadingStates['platform-fees-xlsx'] ? (
                <span className="inline-block animate-spin w-4 h-4 border-2 border-[#46319B] border-t-transparent rounded-full" />
              ) : (
                <span>📊</span>
              )}
              <span>Export Excel (.xlsx) ↓</span>
            </button>
          </div>
        </div>

        <div className="p-6">
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-4">
            Period: <strong>{months.find((m) => m.value === monthlyMonth)?.label} {monthlyYear}</strong>.
          </p>

          <PlatformFeeSummaryTable month={monthlyMonth} year={monthlyYear} />
        </div>
      </div>
    </div>
  );
};

const PlatformFeeSummaryTable: React.FC<{ month: number; year: number }> = ({ month, year }) => {
  const { data, isLoading } = useQuery({
    queryKey: ['superadmin', 'platform-fee-summary', month, year],
    queryFn: async () => {
      const res = await getPlatformFeeSummary(month, year);
      return res.data?.data || [];
    },
  });

  const formatCurrency = (val: number) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  if (isLoading) {
    return <div className="py-6 text-center text-[18px] md:text-[16px] text-[#4B4B53]">Loading platform fee ledger summary...</div>;
  }

  const items: PlatformFeeSummaryDto[] = data || [];

  if (items.length === 0) {
    return (
      <div className="p-6 text-center text-[18px] md:text-[16px] text-[#4B4B53] bg-gray-50 rounded-xl border border-gray-100">
        No digital transactions or platform fee records found for this period.
      </div>
    );
  }

  const totalGross = items.reduce((acc, i) => acc + (i.grossVolume || 0), 0);
  const totalPrincipal = items.reduce((acc, i) => acc + (i.netPrincipalVolume || 0), 0);
  const totalAccrued = items.reduce((acc, i) => acc + (i.platformFeeAccrued || 0), 0);
  const totalVoided = items.reduce((acc, i) => acc + (i.platformFeeVoided || 0), 0);
  const totalNet = items.reduce((acc, i) => acc + (i.netPlatformFee || 0), 0);

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden overflow-x-auto">
      <table className="w-full text-left text-[18px] md:text-[16px]">
        <thead className="bg-gray-50 text-gray-800 font-bold border-b border-gray-200">
          <tr>
            <th className="px-3.5 py-2.5">School</th>
            <th className="px-3.5 py-2.5">Fee Mode</th>
            <th className="px-3.5 py-2.5 text-center">Tx Count</th>
            <th className="px-3.5 py-2.5 text-right">Gross Volume</th>
            <th className="px-3.5 py-2.5 text-right">Net Principal</th>
            <th className="px-3.5 py-2.5 text-right">Accrued</th>
            <th className="px-3.5 py-2.5 text-right">Voided</th>
            <th className="px-3.5 py-2.5 text-right font-extrabold text-[#46319B]">Net Fee Rev</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E1E7EC] bg-white">
          {items.map((row) => (
            <tr key={row.schoolId} className="hover:bg-[#F4F6F8]">
              <td className="px-3.5 py-2.5 font-medium text-[#15151B]">{row.schoolName}</td>
              <td className="px-3.5 py-2.5">
                <span className={`px-2 py-0.5 rounded text-[18px] md:text-[16px] font-bold ${
                  row.feeMode === 'ADDED_TO_PARENT'
                    ? 'bg-[#F3F2F9] text-[#46319B]'
                    : row.feeMode === 'DEDUCTED_FROM_SCHOOL'
                    ? 'bg-[#FFF0EB] text-[#9A3412]'
                    : 'bg-[#F4F6F8] text-[#15151B]'
                }`}>
                  {row.feeMode}
                </span>
              </td>
              <td className="px-3.5 py-2.5 text-center text-[#4B4B53]">{row.totalPaymentsCount}</td>
              <td className="px-3.5 py-2.5 text-right font-semibold text-[#15151B]">ETB {formatCurrency(row.grossVolume)}</td>
              <td className="px-3.5 py-2.5 text-right text-[#4B4B53]">ETB {formatCurrency(row.netPrincipalVolume)}</td>
              <td className="px-3.5 py-2.5 text-right text-[#46319B] font-medium">ETB {formatCurrency(row.platformFeeAccrued)}</td>
              <td className="px-3.5 py-2.5 text-right text-[#9A3412] font-medium">{row.platformFeeVoided > 0 ? `-ETB ${formatCurrency(row.platformFeeVoided)}` : '0.00'}</td>
              <td className="px-3.5 py-2.5 text-right font-extrabold text-[#46319B]">ETB {formatCurrency(row.netPlatformFee)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-[#F4F6F8] font-bold border-t border-[#E1E7EC] text-[#15151B]">
          <tr>
            <td className="px-3.5 py-2.5">Total Combined</td>
            <td className="px-3.5 py-2.5">—</td>
            <td className="px-3.5 py-2.5 text-center">{items.reduce((acc, i) => acc + i.totalPaymentsCount, 0)}</td>
            <td className="px-3.5 py-2.5 text-right">ETB {formatCurrency(totalGross)}</td>
            <td className="px-3.5 py-2.5 text-right">ETB {formatCurrency(totalPrincipal)}</td>
            <td className="px-3.5 py-2.5 text-right text-[#46319B]">ETB {formatCurrency(totalAccrued)}</td>
            <td className="px-3.5 py-2.5 text-right text-[#9A3412]">{totalVoided > 0 ? `-ETB ${formatCurrency(totalVoided)}` : '0.00'}</td>
            <td className="px-3.5 py-2.5 text-right text-[#46319B] text-xl">ETB {formatCurrency(totalNet)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
};

export default SuperAdminReportsPage;
