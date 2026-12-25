import apiClient from './client';
import type { ApiResponse } from '../types';

export interface PaymentReviewDto {
  id: number;
  paymentId?: number;
  txRef?: string;
  studentName?: string;
  schoolName?: string;
  amount?: number;
  reason: 'LATE_PAYMENT' | 'AMOUNT_MISMATCH' | 'UNKNOWN_TXREF' | 'STATUS_CONFLICT';
  details?: string;
  status: 'OPEN' | 'RESOLVED';
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
  createdAt: string;
}

export interface PagedResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  pageNumber: number;
  pageSize: number;
  last: boolean;
}

export interface ResolvePaymentReviewRequest {
  action: 'ACCEPT_PAYMENT' | 'REJECT_PAYMENT';
  resolutionNote: string;
}

export interface ReconciliationRun {
  journalMismatchCount?: number | null;
  id: number;
  startedAt: string;
  finishedAt?: string;
  checkedCount: number;
  matchedCount: number;
  fixedCount: number;
  flaggedCount: number;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  errorMessage?: string;
}

export const getPaymentReviews = (status?: string, page: number = 0, size: number = 20) =>
  apiClient.get<ApiResponse<PagedResponse<PaymentReviewDto>>>('/superadmin/payment-reviews', {
    params: { status: status === 'ALL' ? undefined : status, page, size },
  });

export const getPendingPaymentReviewsCount = () =>
  apiClient.get<ApiResponse<number>>('/superadmin/payment-reviews/pending-count');

export const resolvePaymentReview = (id: number, data: ResolvePaymentReviewRequest) =>
  apiClient.put<ApiResponse<PaymentReviewDto>>(`/superadmin/payment-reviews/${id}/resolve`, data);

export const getReconciliationRuns = () =>
  apiClient.get<ApiResponse<ReconciliationRun[]>>('/superadmin/reconciliation/runs');

export const triggerReconciliation = () =>
  apiClient.post<ApiResponse<ReconciliationRun>>('/superadmin/reconciliation/run');
