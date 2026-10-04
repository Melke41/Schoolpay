import apiClient from './client';
import type { ApiResponse, PaymentResponse, PaymentSummaryResponse, RecordCashPaymentRequest } from '../types';

export type { RecordCashPaymentRequest, PaymentResponse, PaymentSummaryResponse };

export const recordCashPayment = (data: RecordCashPaymentRequest) =>
  apiClient.post<ApiResponse<PaymentResponse>>(
    '/admin/payments/cash', data);

export const getPayments = (params?: {
  month?: number;
  year?: number;
  studentId?: number;
  status?: string;
}) => apiClient.get<ApiResponse<PaymentResponse[]>>(
  '/admin/payments', { params });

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

  const url = window.URL.createObjectURL(
    new Blob([response.data], { type: 'application/pdf' })
  );

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `SchoolPay-Receipt-${paymentId}.pdf`);
  document.body.appendChild(link);
  link.click();

  link.parentNode?.removeChild(link);
  window.URL.revokeObjectURL(url);
};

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

  const url = window.URL.createObjectURL(
    new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
  );

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `SchoolPay-Report-${monthName}-${year}.xlsx`);
  document.body.appendChild(link);
  link.click();
  link.parentNode?.removeChild(link);
  window.URL.revokeObjectURL(url);
};


