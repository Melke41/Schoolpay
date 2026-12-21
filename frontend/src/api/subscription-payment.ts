import apiClient from './client';
import type { ApiResponse } from '../types';
import type { SubscriptionResponse } from './subscriptions';
import { downloadPdf } from '../utils/download';

export interface SubscriptionPaymentInitResponse {
  txRef: string;
  checkoutUrl: string;
  amount: number;
  currency: string;
  period: string;
  schoolName: string;
  paymentMethod: string;
  status: string;
  sandboxMode: boolean;
  subscriptionId: number;
}

export const initiateSubscriptionPayment = (data: {
  subscriptionId: number;
  paymentMethod: 'CHAPA' | 'TELEBIRR' | 'CBE';
}) =>
  apiClient.post<ApiResponse<SubscriptionPaymentInitResponse>>(
    '/admin/subscription/pay',
    data
  );

export const getSubscriptionPaymentStatus = (txRef: string) =>
  apiClient.get<ApiResponse<SubscriptionResponse>>(
    `/admin/subscription/payment/status/${encodeURIComponent(txRef)}`
  );

export const sandboxConfirmSubscription = (txRef: string) =>
  apiClient.post<string>(
    `/admin/subscription/payment/sandbox/confirm/${encodeURIComponent(txRef)}`
  );

export interface MonthlyRevenueItem {
  month: number;
  year: number;
  monthName: string;
  totalRevenue: number;
  paidSchools: number;
  unpaidSchools: number;
  overdueSchools: number;
}

export const downloadSubscriptionInvoice = async (
  subscriptionId: number,
  isSuperAdmin = false
): Promise<void> => {
  const url = isSuperAdmin
    ? `/superadmin/subscriptions/${subscriptionId}/invoice`
    : `/admin/subscription/invoice/${subscriptionId}`;

  const response = await apiClient.get(url, {
    responseType: 'blob',
  });

  downloadPdf(response.data, `SchoolPay-Invoice-${subscriptionId}.pdf`);
};

export const getSubscriptionHistory = () =>
  apiClient.get<ApiResponse<SubscriptionResponse[]>>(
    '/admin/subscription/history'
  );

export const getRevenueAnalytics = (year: number) =>
  apiClient.get<ApiResponse<MonthlyRevenueItem[]>>(
    `/superadmin/subscriptions/analytics/revenue?year=${year}`
  );

