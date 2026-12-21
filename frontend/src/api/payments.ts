import apiClient from './client';
import type { ApiResponse, PaymentResponse, PaymentSummaryResponse, RecordCashPaymentRequest, PagedResponse } from '../types';
import { triggerFileDownload } from '../utils/download';

export type { RecordCashPaymentRequest, PaymentResponse, PaymentSummaryResponse };

export const recordCashPayment = (data: RecordCashPaymentRequest) =>
  apiClient.post<ApiResponse<PaymentResponse>>(
    '/admin/payments/cash', data);

export const previewCashPayment = async (data: RecordCashPaymentRequest) => {
  const resp = await apiClient.post<ApiResponse<{
    studentId: number;
    studentName: string;
    feeTypeId: number;
    feeTypeName: string;
    month: number;
    year: number;
    baseAmount: number;
    discountAmount: number;
    lateFeeAmount: number;
    amountDue: number;
    amountPaid: number;
    balance: number;
    dueDate: string | null;
    principalAmount: number;
    earlyDiscountAmount: number;
    platformFeeAmount: number;
    grossAmount: number;
    earlyDiscountApplied: boolean;
  }>>('/admin/payments/cash/preview', data);
  return resp.data;
};

export const getAdminPayments = (params?: {
  page?: number;
  size?: number;
  month?: number;
  year?: number;
}) => apiClient.get<ApiResponse<PagedResponse<PaymentResponse>>>(
  '/admin/payments', { params: {
    page: params?.page ?? 0,
    size: params?.size ?? 20,
    month: params?.month,
    year: params?.year,
  }});

export const getParentPaymentHistory = (params?: {
  studentId?: number | null;
  month?: number | null;
  year?: number | null;
  page?: number;
  size?: number;
}) => apiClient.get<ApiResponse<PagedResponse<PaymentResponse>>>(
  '/parent/payments/history', { params: {
    studentId: params?.studentId,
    month: params?.month,
    year: params?.year,
    includePending: true,
    page: params?.page ?? 0,
    size: params?.size ?? 20,
  }});

export const getPayments = (params?: {
  month?: number;
  year?: number;
  studentId?: number;
  status?: string;
  page?: number;
  size?: number;
}) => apiClient.get<ApiResponse<PagedResponse<PaymentResponse>>>(
  '/admin/payments', { params: {
    page: params?.page ?? 0,
    size: params?.size ?? 20,
    month: params?.month,
    year: params?.year,
    studentId: params?.studentId,
    status: params?.status,
  }});

export const getPaymentsByStudent = (studentId: number) =>
  apiClient.get<ApiResponse<PaymentResponse[]>>(
    `/admin/payments/student/${studentId}`);

export const getPaymentSummary = (month: number, year: number) =>
  apiClient.get<ApiResponse<PaymentSummaryResponse>>(
    `/admin/payments/summary?month=${month}&year=${year}`);

export const downloadReceipt = async (paymentId: number): Promise<void> => {
  const response = await apiClient.get(
    `/admin/payments/${paymentId}/receipt`,
    { responseType: 'blob' }
  );
  triggerFileDownload(response.data, `SchoolPay-Receipt-${paymentId}.pdf`, 'application/pdf');
};

// Central download helper alias
export const triggerDownload = triggerFileDownload;

export const downloadMonthlyReport = async (
  month: number,
  year: number
): Promise<void> => {
  const response = await apiClient.get(
    `/admin/reports/monthly?month=${month}&year=${year}`,
    { responseType: 'blob' }
  );

  const monthNames = [
    'January', 'February', 'March', 'April',
    'May', 'June', 'July', 'August', 'September',
    'October', 'November', 'December'
  ];
  const monthName = monthNames[month - 1] || `Month-${month}`;

  triggerDownload(
    response.data,
    `SchoolPay-Report-${monthName}-${year}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
};

export const downloadAnnualReport = async (
  year: number, 
  format: 'xlsx' | 'pdf'
): Promise<void> => {
  const response = await apiClient.get(
    `/admin/reports/annual?year=${year}&format=${format}`,
    { responseType: 'blob' }
  );
  const ext = format === 'xlsx' ? 'xlsx' : 'pdf';
  const mime = format === 'xlsx'
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'application/pdf';
  triggerDownload(
    response.data, 
    `SchoolPay-Annual-Report-${year}.${ext}`, 
    mime
  );
};

export const downloadStudentLedger = async (
  studentId: number,
  format: 'xlsx' | 'pdf'
): Promise<void> => {
  const response = await apiClient.get(
    `/admin/reports/student/${studentId}?format=${format}`,
    { responseType: 'blob' }
  );
  const ext = format === 'xlsx' ? 'xlsx' : 'pdf';
  triggerDownload(
    response.data,
    `SchoolPay-Student-Ledger.${ext}`,
    format === 'xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/pdf'
  );
};

export const downloadOutstandingReport = async (
  month: number, 
  year: number,
  format: 'xlsx' | 'pdf'
): Promise<void> => {
  const response = await apiClient.get(
    `/admin/reports/outstanding?month=${month}&year=${year}&format=${format}`,
    { responseType: 'blob' }
  );
  const ext = format === 'xlsx' ? 'xlsx' : 'pdf';
  triggerDownload(
    response.data,
    `SchoolPay-Outstanding-${month}-${year}.${ext}`,
    format === 'xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/pdf'
  );
};

export const downloadFeeSummary = async (
  month: number,
  year: number,
  format: 'xlsx' | 'pdf'
): Promise<void> => {
  const response = await apiClient.get(
    `/admin/reports/fee-summary?month=${month}&year=${year}&format=${format}`,
    { responseType: 'blob' }
  );
  const ext = format === 'xlsx' ? 'xlsx' : 'pdf';
  triggerDownload(
    response.data,
    `SchoolPay-Fee-Summary-${month}-${year}.${ext}`,
    format === 'xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/pdf'
  );
};

export const downloadSystemSummary = async (
  month: number,
  year: number,
  format: 'xlsx' | 'pdf'
): Promise<void> => {
  const response = await apiClient.get(
    `/superadmin/reports/system-summary?month=${month}&year=${year}&format=${format}`,
    { responseType: 'blob' }
  );
  const ext = format;
  const mime = format === 'xlsx'
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'application/pdf';
  triggerDownload(
    response.data,
    `SchoolPay-System-Summary-${month}-${year}.${ext}`,
    mime
  );
};

export const downloadRevenueReport = async (
  year: number,
  format: 'xlsx' | 'pdf'
): Promise<void> => {
  const response = await apiClient.get(
    `/superadmin/reports/revenue?year=${year}&format=${format}`,
    { responseType: 'blob' }
  );
  triggerDownload(
    response.data,
    `SchoolPay-Revenue-${year}.${format}`,
    format === 'xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/pdf'
  );
};

export const downloadSchoolsPerformance = async (
  month: number,
  year: number
): Promise<void> => {
  const response = await apiClient.get(
    `/superadmin/reports/schools-performance?month=${month}&year=${year}&format=xlsx`,
    { responseType: 'blob' }
  );
  triggerDownload(
    response.data,
    `SchoolPay-Schools-Performance-${month}-${year}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
};




export interface DailyCollection {
  method: string;
  receipts: number;
  principal: number;
  fees: number;
  gross: number;
}

export async function getDailyCollections(day: string) {
  const { data } = await apiClient.get<ApiResponse<DailyCollection[]>>(
    '/admin/reports/daily-collections', { params: { day } }
  );
  if (!data.success || !Array.isArray(data.data)) throw new Error('Missing collection summary');
  return data.data;
}
