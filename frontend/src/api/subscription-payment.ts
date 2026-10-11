import apiClient from './client';
import type { ApiResponse } from '../types';
import type { SubscriptionResponse } from './subscriptions';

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
  paymentMethod: 'TELEBIRR' | 'CBE';
}) =>
  apiClient.post<ApiResponse<SubscriptionPaymentInitResponse>>(
    '/admin/subscription/pay',
    data
  );

export const getSubscriptionPaymentStatus = (txRef: string) =>
  apiClient.get<ApiResponse<SubscriptionResponse>>(
    `/admin/subscription/payment/status/${txRef}`
  );

export const sandboxConfirmSubscription = (txRef: string) =>
  apiClient.post<string>(
    `/admin/subscription/payment/sandbox/confirm/${txRef}`
  );
