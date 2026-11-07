import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getActiveStudents } from '../../api/students';
import { getSchoolBranding } from '../../api/branding';
import { getAcademicMonthOptions, getAcademicYearOptions, getCurrentAcademicPeriod } from '../../utils/calendar';
import {
  downloadAnnualReport,
  downloadStudentLedger,
  downloadOutstandingReport,
  downloadFeeSummary,
  downloadMonthlyReport,
} from '../../api/payments';
import type { Student } from '../../types';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';

export const AdminReportsPage = () => {
  const { data: brandingData } = useQuery({
    queryKey: ['school-branding'],
    queryFn: getSchoolBranding,
  });
  const calendarType = brandingData?.data?.data?.calendarType || 'ETHIOPIAN';

  const initialPeriod = getCurrentAcademicPeriod(calendarType);
  const [annualYear, setAnnualYear] = useState<number>(initialPeriod.year);
  const [monthlyMonth, setMonthlyMonth] = useState<number>(initialPeriod.billingMonth);
  const [monthlyYear, setMonthlyYear] = useState<number>(initialPeriod.year);
  const [selectedStudentId, setSelectedStudentId] = useState<number | ''>('');

  useEffect(() => {
    if (brandingData?.data?.data?.calendarType) {
      const p = getCurrentAcademicPeriod(brandingData.data.data.calendarType);
      setAnnualYear(p.year);
      setMonthlyMonth(p.billingMonth);
      setMonthlyYear(p.year);
    }
  }, [brandingData?.data?.data?.calendarType]);

  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});

  // Fetch students for ledger report selector
  const { data: studentsResponse, isLoading: isLoadingStudents } = useQuery({
    queryKey: ['students-active'],
    queryFn: () => getActiveStudents(),
  });

  const students: Student[] = studentsResponse?.data ?? [];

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

  const months = getAcademicMonthOptions(calendarType);
  const years = getAcademicYearOptions(calendarType);

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Page Header */}
      <div className="border-b border-gray-200 pb-5">
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Reports & Data Exports</h1>
        <p className="text-sm text-gray-500 mt-1">
          Export financial audits, full-year reconciliations, and student ledgers in Excel (.xlsx) and PDF formats.
        </p>
      </div>


      {/* SECTION 1: ANNUAL REPORTS */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-blue-900 to-indigo-900 px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-white/10 rounded-lg text-lg">📅</span>
            <div>
              <h2 className="text-base font-semibold text-white tracking-wide uppercase">Annual Reports</h2>
              <p className="text-xs text-blue-200">Full-year payment totals, subtotals by month, and fee category analytics</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="annual-year-select" className="text-xs text-blue-200 font-medium">Academic Year:</label>
            <select
              id="annual-year-select"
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
              <h3 className="text-base font-semibold text-gray-900">Annual Payment Report</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                Full 12-month summary: Sheet 1 (Payment Details), Sheet 2 (Monthly Subtotals), Sheet 3 (Fee Breakdown).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-annual-xlsx"
                disabled={loadingStates['annual-xlsx']}
                onClick={() => handleDownload('annual-xlsx', () => downloadAnnualReport(annualYear, 'xlsx'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['annual-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📊</span>
                )}
                <span>Excel (.xlsx) ↓</span>
              </button>
              <button
                type="button"
                id="btn-annual-pdf"
                disabled={loadingStates['annual-pdf']}
                onClick={() => handleDownload('annual-pdf', () => downloadAnnualReport(annualYear, 'pdf'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['annual-pdf'] ? (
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

      {/* SECTION 2: MONTHLY REPORTS */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-blue-900 to-indigo-900 px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-white/10 rounded-lg text-lg">🗓️</span>
            <div>
              <h2 className="text-base font-semibold text-white tracking-wide uppercase">Monthly Reports</h2>
              <p className="text-xs text-blue-200">Reconciliations, outstanding debt lists with contact phones, and director summaries</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <select
              id="monthly-month-select"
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
              id="monthly-year-select"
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
          {/* Item 1: Monthly Payment Report */}
          <div className="pt-2 first:pt-0 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-gray-900">Monthly Payment Report</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                Standard monthly reconciliation file with payment records and fee summaries.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-monthly-xlsx"
                disabled={loadingStates['monthly-xlsx']}
                onClick={() => handleDownload('monthly-xlsx', () => downloadMonthlyReport(monthlyMonth, monthlyYear))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['monthly-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📊</span>
                )}
                <span>Excel (.xlsx) ↓</span>
              </button>
            </div>
          </div>

          {/* Item 2: Outstanding Fees Report */}
          <div className="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-gray-900">Outstanding Fees Report</h3>
                <span className="px-2 py-0.5 text-xs font-semibold bg-amber-100 text-amber-800 rounded-full">
                  Includes Parent Phone
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-0.5">
                All students with unpaid fees for this period. Formatted for phone call follow-ups and payment recovery.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-outstanding-xlsx"
                disabled={loadingStates['outstanding-xlsx']}
                onClick={() => handleDownload('outstanding-xlsx', () => downloadOutstandingReport(monthlyMonth, monthlyYear, 'xlsx'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['outstanding-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📊</span>
                )}
                <span>Excel (.xlsx) ↓</span>
              </button>
              <button
                type="button"
                id="btn-outstanding-pdf"
                disabled={loadingStates['outstanding-pdf']}
                onClick={() => handleDownload('outstanding-pdf', () => downloadOutstandingReport(monthlyMonth, monthlyYear, 'pdf'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['outstanding-pdf'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-rose-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📄</span>
                )}
                <span>PDF ↓</span>
              </button>
            </div>
          </div>

          {/* Item 3: Fee Collection Summary */}
          <div className="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-gray-900">Fee Collection Summary</h3>
                <span className="px-2 py-0.5 text-xs font-semibold bg-blue-100 text-blue-800 rounded-full">
                  Executive 1-Pager
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-0.5">
                High-level management report for school directors. KPI boxes, collection rate %, fee breakdown & class performance.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-feesummary-xlsx"
                disabled={loadingStates['feesummary-xlsx']}
                onClick={() => handleDownload('feesummary-xlsx', () => downloadFeeSummary(monthlyMonth, monthlyYear, 'xlsx'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['feesummary-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📊</span>
                )}
                <span>Excel (.xlsx) ↓</span>
              </button>
              <button
                type="button"
                id="btn-feesummary-pdf"
                disabled={loadingStates['feesummary-pdf']}
                onClick={() => handleDownload('feesummary-pdf', () => downloadFeeSummary(monthlyMonth, monthlyYear, 'pdf'))}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
              >
                {loadingStates['feesummary-pdf'] ? (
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

      {/* SECTION 3: STUDENT REPORTS */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-blue-900 to-indigo-900 px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-white/10 rounded-lg text-lg">🎓</span>
            <div>
              <h2 className="text-base font-semibold text-white tracking-wide uppercase">Student Reports</h2>
              <p className="text-xs text-blue-200">Per-student lifetime ledger, fee audit trails, and official statement</p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Student Selector */}
          <div className="bg-gray-50 border border-gray-200 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center gap-4">
            <label htmlFor="student-select" className="text-sm font-semibold text-gray-700 shrink-0">
              Select Student:
            </label>
            <select
              id="student-select"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value ? Number(e.target.value) : '')}
              className="flex-1 bg-white border border-gray-300 text-gray-900 text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              disabled={isLoadingStudents}
            >
              <option value="">
                {isLoadingStudents ? 'Loading students...' : '-- Select a student from list --'}
              </option>
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName} (Grade {st.grade}) — Parent: {st.parentName || 'N/A'} ({st.parentPhone || 'N/A'})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-gray-900">Student Payment Ledger</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                Complete all-time payment records for the student, subtotaled by fee type with total paid balance statement.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-ledger-xlsx"
                disabled={!selectedStudentId || loadingStates['ledger-xlsx']}
                onClick={() => {
                  if (typeof selectedStudentId === 'number') {
                    handleDownload('ledger-xlsx', () => downloadStudentLedger(selectedStudentId, 'xlsx'));
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
                title={!selectedStudentId ? 'Please select a student first' : 'Download Excel Ledger'}
              >
                {loadingStates['ledger-xlsx'] ? (
                  <span className="inline-block animate-spin w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full" />
                ) : (
                  <span>📊</span>
                )}
                <span>Excel (.xlsx) ↓</span>
              </button>
              <button
                type="button"
                id="btn-ledger-pdf"
                disabled={!selectedStudentId || loadingStates['ledger-pdf']}
                onClick={() => {
                  if (typeof selectedStudentId === 'number') {
                    handleDownload('ledger-pdf', () => downloadStudentLedger(selectedStudentId, 'pdf'));
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
                title={!selectedStudentId ? 'Please select a student first' : 'Download PDF Ledger'}
              >
                {loadingStates['ledger-pdf'] ? (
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

export default AdminReportsPage;
