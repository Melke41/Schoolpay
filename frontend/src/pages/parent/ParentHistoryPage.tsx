import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useAuthStore } from '../../store/authStore';
import {
  getYearlySummary,
  searchParentPayments,
  downloadParentReceipt,
} from '../../api/parent';
import { getParentPaymentHistory } from '../../api/payments';
import type { PaymentResponse } from '../../types';
import { Button, EmptyState, PaymentMethodBadge, Pagination } from '../../components/common';
import { ReceiptViewer } from '../../components/parent/ReceiptViewer';
import { PaymentStatusBadge } from '../../components/parent/PaymentStatusBadge';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  formatBillingPeriod,
  getAcademicMonthOptions,
  getAcademicYearOptions,
  getCurrentAcademicPeriod,
} from '../../utils/calendar';

export const ParentHistoryPage = () => {
  const navigate = useNavigate();
  const { linkedStudents } = useAuthStore();
  const { t, language } = useLanguage();

  const currentAcademic = getCurrentAcademicPeriod('ETHIOPIAN');
  const [selectedYear, setSelectedYear] = useState<number>(currentAcademic.year);

  // Filters for normal history
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [filterYear, setFilterYear] = useState<number | null>(null);

  // Search state with 400ms debounce
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const isSearching = debouncedQuery.trim().length > 0;

  const [downloadingPaymentId, setDownloadingPaymentId] = useState<number | null>(null);
  const [selectedPaymentForReceipt, setSelectedPaymentForReceipt] = useState<PaymentResponse | null>(null);

  // Yearly Summary query for mini bar chart
  const { data: yearlyData } = useQuery({
    queryKey: ['parent-yearly-summary', selectedYear],
    queryFn: () => getYearlySummary(selectedYear),
  });

  const hasChartData = yearlyData?.data?.data?.some(
    (m) => m.totalCollected > 0
  );

  // Search query (only enabled when searching)
  const {
    data: searchData,
    isLoading: searchLoading,
    isError: searchError,
    refetch: refetchSearch,
  } = useQuery({
    queryKey: ['parent-payment-search', debouncedQuery.trim()],
    queryFn: () => searchParentPayments(debouncedQuery.trim()),
    enabled: isSearching,
  });

  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [selectedStudentId, selectedMonth, filterYear, debouncedQuery]);

  // History query (enabled when not searching)
  const {
    data: historyData,
    isLoading: historyLoading,
    isFetching: historyFetching,
    isError: historyError,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ['parent-history', page],
    queryFn: () => getParentPaymentHistory({ page, size: 20 }),
    enabled: !isSearching,
    placeholderData: keepPreviousData,
  });

  const pagedData = historyData?.data?.data;
  const rawHistoryList: PaymentResponse[] = useMemo(() => pagedData?.content || [], [pagedData]);
  const searchResults: PaymentResponse[] = useMemo(() => searchData?.data?.data || [], [searchData]);

  // Filter history client-side for immediate responsive filtering
  const filteredHistoryList = useMemo(() => {
    return rawHistoryList.filter((p: PaymentResponse) => {
      if (selectedMonth !== null) {
        const pMonth = p.month || (p.paidAt ? new Date(p.paidAt).getMonth() + 1 : null);
        if (pMonth !== selectedMonth) return false;
      }
      if (filterYear !== null) {
        const pYear = p.year || (p.paidAt ? new Date(p.paidAt).getFullYear() : null);
        if (pYear !== filterYear) return false;
      }
      return true;
    });
  }, [rawHistoryList, selectedMonth, filterYear]);

  const payments = isSearching ? searchResults : filteredHistoryList;
  const isLoading = isSearching ? searchLoading : historyLoading;
  const isError = isSearching ? searchError : historyError;

  // Group payments by Month and Year (e.g. "October 2026")
  const groupedPayments = useMemo(() => {
    const groups: { [key: string]: { label: string; year: number; month: number; items: PaymentResponse[] } } = {};

    payments.forEach((p: PaymentResponse) => {
      const year = p.year || new Date(p.createdAt).getFullYear();
      const month = p.month || new Date(p.createdAt).getMonth() + 1;
      const key = `${year}-${String(month).padStart(2, '0')}`;
      const label = formatBillingPeriod(month, year, 'ETHIOPIAN', language);

      if (!groups[key]) {
        groups[key] = { label, year, month, items: [] };
      }
      groups[key].items.push(p);
    });

    // Sort groups descending by year and month
    return Object.values(groups).sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    });
  }, [payments]);

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const handleDownloadReceipt = async (paymentId: number) => {
    setDownloadingPaymentId(paymentId);
    try {
      await downloadParentReceipt(paymentId);
    } catch (err) {
      console.error('Failed to download receipt:', err);
    } finally {
      setDownloadingPaymentId(null);
    }
  };

  const yearOptions = useMemo(() => {
    return getAcademicYearOptions('ETHIOPIAN');
  }, []);

  if (isLoading) {
    return (
      <div className="p-4 space-y-3">
        {/* Search */}
        <div className="h-10 bg-gray-200 rounded-lg animate-pulse" />

        {/* Year chart */}
        <div className="bg-white rounded-xl border border-gray-100 p-4 animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-32 mb-3" />
          <div className="h-24 bg-gray-100 rounded-lg" />
        </div>

        {/* Payment rows */}
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="bg-white rounded-xl border border-gray-100 p-4 animate-pulse"
          >
            <div className="flex justify-between mb-2">
              <div className="h-4 bg-gray-200 rounded w-32" />
              <div className="h-4 bg-gray-200 rounded w-16" />
            </div>
            <div className="h-3 bg-gray-100 rounded w-24" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-lg mx-auto pb-6">
      {/* Page Title */}
      <div className="pt-1">
        <h1 className="text-2xl md:text-xl font-bold text-gray-900 tracking-tight">{t('paymentHistory')}</h1>
        <p className="text-[18px] md:text-[16px] text-[#4B4B53]">Track receipts and payments for your children</p>
      </div>

      {/* Yearly Overview Bar Chart Section (Step 7F) */}
      {hasChartData && (
        <div className="bg-white rounded-xl border border-[#E1E7EC] p-4 mb-4 shadow-xs">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-semibold text-[#15151B] text-[18px] md:text-[16px]">
              {selectedYear} Overview
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedYear((y) => y - 1)}
                className="w-8 h-8 flex items-center justify-center rounded-lg border border-[#E1E7EC] text-[#15151B] hover:bg-[#F4F6F8] transition-[transform,background-color] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer text-[18px] md:text-[16px] font-semibold"
                aria-label="Previous year"
              >
                ←
              </button>
              <span className="text-[18px] md:text-[16px] font-bold text-[#15151B]">{selectedYear}</span>
              <button
                type="button"
                onClick={() => setSelectedYear((y) => y + 1)}
                disabled={selectedYear >= currentAcademic.year}
                className="w-8 h-8 flex items-center justify-center rounded-lg border border-[#E1E7EC] text-[#15151B] hover:bg-[#F4F6F8] disabled:opacity-40 disabled:cursor-not-allowed transition-[transform,background-color] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer text-[18px] md:text-[16px] font-semibold"
                aria-label="Next year"
              >
                →
              </button>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={yearlyData?.data?.data}>
              <XAxis
                dataKey="monthName"
                tick={{ fontSize: 16, fill: '#4B4B53' }}
                tickFormatter={(v: string) => v.substring(0, 3)}
              />
              <YAxis hide />
              <Tooltip
                contentStyle={{ fontSize: 16 }}
                formatter={(v) => [`ETB ${Number(v || 0).toFixed(2)}`, 'Paid']}
              />
              <Bar dataKey="totalCollected" fill="#46319B" radius={4} />
            </BarChart>
          </ResponsiveContainer>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] text-center mt-2">
            Monthly payment totals for {selectedYear}
          </p>
        </div>
      )}

      {/* Search Bar (Step 7E) */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#4B4B53]">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t('searchPayments')}
          className="w-full pl-9 pr-9 py-2.5 bg-white border border-[#E1E7EC] rounded-xl text-[18px] md:text-[16px] text-[#15151B] placeholder-[#4B4B53] focus:outline-none focus:ring-2 focus:ring-[#46319B] focus:border-transparent transition shadow-xs"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#4B4B53] hover:text-[#15151B] cursor-pointer text-[18px] md:text-[16px]"
            aria-label="Clear search"
          >
            ✕
          </button>
        )}
      </div>

      {/* Filters or Search Feedback */}
      {isSearching ? (
        <div className="flex items-center justify-between text-[18px] md:text-[16px] text-[#4B4B53] px-1">
          <span>
            {searchResults.length} {searchResults.length === 1 ? 'result' : 'results'} for &ldquo;{debouncedQuery.trim()}&rdquo;
          </span>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-[#46319B] hover:text-[#382580] font-medium cursor-pointer"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Filter Bar */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Student Filter */}
            {linkedStudents && linkedStudents.length > 1 && (
              <select
                value={selectedStudentId ?? ''}
                onChange={(e) => setSelectedStudentId(e.target.value ? Number(e.target.value) : null)}
                className="px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-medium bg-white border border-[#E1E7EC] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B] cursor-pointer"
              >
                <option value="">All Children</option>
                {linkedStudents.map((child) => (
                  <option key={child.studentId} value={child.studentId}>
                    {child.studentName}
                  </option>
                ))}
              </select>
            )}

            {/* Month Filter */}
            <select
              value={selectedMonth ?? ''}
              onChange={(e) => setSelectedMonth(e.target.value ? Number(e.target.value) : null)}
              className="px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-medium bg-white border border-[#E1E7EC] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B] cursor-pointer"
            >
              <option value="">All Months</option>
              {getAcademicMonthOptions('ETHIOPIAN', language).map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            {/* Year Filter */}
            <select
              value={filterYear ?? ''}
              onChange={(e) => setFilterYear(e.target.value ? Number(e.target.value) : null)}
              className="px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-medium bg-white border border-[#E1E7EC] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B] cursor-pointer"
            >
              <option value="">All Years</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            {(selectedStudentId !== null || selectedMonth !== null || filterYear !== null) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStudentId(null);
                  setSelectedMonth(null);
                  setFilterYear(null);
                }}
                className="text-[18px] md:text-[16px] text-[#46319B] hover:text-[#382580] font-medium ml-auto cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* Count & isFetching display */}
      {!isSearching && pagedData && (
        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-2">
          {pagedData.totalElements} payments total
        </p>
      )}
      {!isSearching && historyFetching && !historyLoading && (
        <div className="text-[18px] md:text-[16px] text-[#4B4B53] text-right mb-1">
          Updating...
        </div>
      )}

      {/* Content */}
      {isError ? (
        <div className="py-8 text-center space-y-3">
          <p className="text-[18px] md:text-[16px] text-[#9A3412] font-medium">Could not load payment history</p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              if (isSearching) {
                refetchSearch();
              } else {
                refetchHistory();
              }
            }}
          >
            {t('retry')}
          </Button>
        </div>
      ) : isSearching && searchResults.length === 0 ? (
        /* Empty State for Search (Step 7H) */
        <EmptyState
          icon="🔍"
          title={t('noResults')}
          description={`No results for "${debouncedQuery.trim()}"`}
        />
      ) : !isSearching && rawHistoryList.length === 0 ? (
        /* Empty State when no payments exist at all (Step 7H) */
        <EmptyState
          icon="📋"
          title={t('noPayments')}
          description="Your payment history will appear here after you make your first payment"
          action={{
            label: t('payNow'),
            onClick: () => navigate('/parent/pay'),
          }}
        />
      ) : !isSearching && filteredHistoryList.length === 0 ? (
        /* Empty State when filter returns no results for period (Step 7H) */
        <EmptyState
          icon="📅"
          title="No payments for this period"
          description="No payments were recorded for the selected month and year"
        />
      ) : (
        <div className="space-y-5">
          {groupedPayments.map((group) => (
            <div key={`${group.year}-${group.month}`} className="space-y-2.5">
              {/* Group Month Heading */}
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[18px] md:text-[16px] font-bold text-gray-800 uppercase tracking-wider">
                  {group.label}
                </h2>
                <span className="text-[18px] md:text-[16px] text-[#4B4B53]">
                  {group.items.length} {group.items.length === 1 ? 'payment' : 'payments'}
                </span>
              </div>

              {/* Payments within Month */}
              <div className="space-y-2">
                {group.items.map((payment) => (
                  <div
                    key={payment.id}
                    className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-xs hover:border-gray-300 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-bold text-gray-900 text-[18px] md:text-[16px]">{payment.studentName}</p>
                          {payment.studentGrade && (
                            <span className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] bg-gray-100 px-2 py-0.5 rounded">
                              {payment.studentGrade}
                            </span>
                          )}
                        </div>
                        <p className="text-[18px] md:text-[16px] font-medium text-gray-800 mt-0.5">
                          {payment.feeTypeName}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="text-[18px] md:text-[16px] text-[#4B4B53]">
                            {payment.paidAt
                              ? new Date(payment.paidAt).toLocaleDateString(undefined, {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : 'Paid'}
                          </span>
                          <span>·</span>
                          <PaymentMethodBadge method={payment.paymentMethod} />
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-[18px] md:text-[16px] font-extrabold text-gray-900">
                          ETB {formatCurrency(payment.amount)}
                        </p>
                        <div className="mt-1 flex justify-end">
                          <PaymentStatusBadge status={payment.status || 'PAID'} size="sm" />
                        </div>
                      </div>
                    </div>

                    {/* Receipt Actions */}
                    <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[18px] md:text-[16px] text-[#4B4B53] font-mono">
                        Ref: SP-{payment.year}-{String(payment.id).padStart(6, '0')}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedPaymentForReceipt(payment)}
                          className="text-[18px] md:text-[16px] text-gray-800 hover:text-gray-900 hover:bg-gray-100 py-1 px-2.5"
                        >
                          <svg className="w-4 h-4 mr-1 text-[#4B4B53]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                          {t('viewReceipt')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDownloadReceipt(payment.id)}
                          disabled={downloadingPaymentId === payment.id}
                          loading={downloadingPaymentId === payment.id}
                          className="text-[18px] md:text-[16px] text-[#46319B] hover:text-[#382580] hover:bg-[#F3F2F9] py-1 px-2.5"
                        >
                          <svg
                            className="w-3.5 h-3.5 mr-1"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                            />
                          </svg>
                          PDF
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {!isSearching && (
            <Pagination
              page={pagedData?.page ?? 0}
              totalPages={pagedData?.totalPages ?? 0}
              totalElements={pagedData?.totalElements ?? 0}
              size={20}
              onPageChange={setPage}
              isLoading={historyLoading}
            />
          )}
        </div>
      )}

      {/* Digital Receipt Modal */}
      {selectedPaymentForReceipt && (
        <ReceiptViewer
          payment={selectedPaymentForReceipt}
          isOpen={selectedPaymentForReceipt !== null}
          onClose={() => setSelectedPaymentForReceipt(null)}
        />
      )}
    </div>
  );
};

export default ParentHistoryPage;
