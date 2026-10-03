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
