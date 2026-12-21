import apiClient from './client';
import type { ApiResponse, PaymentResponse } from '../types';

export type PaymentMethod = 'CHAPA' | 'TELEBIRR' | 'CBE';

export interface InitiatePaymentRequest {
  studentId: number;
  feeTypeId: number;
  month: number;
  year: number;
  paymentMethod: PaymentMethod;
  amount?: number;
  expectedPrincipalAmount: number;
  expectedGrossAmount: number;
}

export interface PaymentInitResponse {
  checkoutUrl: string;
  txRef: string;
  amount: number;
  grossAmount?: number;
  earlyDiscountAmount?: number;
  platformFeeAmount?: number;
  currency: string;
  studentName: string;
  feeTypeName: string;
  status: string;
  paymentMethod?: string;
  sandboxMode: boolean;
  paymentId: number;
}

export interface PaymentRailsResponse {
  chapaEnabled: boolean;
  telebirrEnabled: boolean;
  cbeEnabled: boolean;
  chapaSandboxMode: boolean;
  chapaDefaultFeePercent: number;
  chapaDefaultFeeFlat: number;
}

export interface PaymentQuoteResponse {
  principalAmount: number;
  earlyDiscountAmount: number;
  platformFeeAmount: number;
  grossAmount: number;
  feeMode: string;
  feePercent: number;
  feeFlat: number;
  currency: string;
  paymentMethod: string;
}

export const getPaymentRails = async (): Promise<ApiResponse<PaymentRailsResponse>> => {
  const resp = await apiClient.get<ApiResponse<PaymentRailsResponse>>('/payments/rails');
  return resp.data;
};

export const getPaymentQuote = async (params: {
  studentId: number;
  feeTypeId: number;
  month: number;
  year: number;
  amount?: number;
  paymentMethod: PaymentMethod;
}): Promise<ApiResponse<PaymentQuoteResponse>> => {
  const resp = await apiClient.get<ApiResponse<PaymentQuoteResponse>>('/payments/quote', { params });
  return resp.data;
};

export const initiatePayment = async (data: InitiatePaymentRequest): Promise<ApiResponse<PaymentInitResponse>> => {
  const resp = await apiClient.post<ApiResponse<PaymentInitResponse>>('/payments/initiate', data);
  return resp.data;
};

export const checkPaymentStatus = async (txRef: string): Promise<ApiResponse<PaymentResponse>> => {
  const resp = await apiClient.get<ApiResponse<PaymentResponse>>(`/payments/status/${encodeURIComponent(txRef)}`);
  return resp.data;
};

export const sandboxConfirmChapa = async (txRef: string): Promise<string> => {
  const resp = await apiClient.post<string>(`/payments/sandbox/confirm/chapa/${txRef}`);
  return resp.data;
};

export const sandboxConfirm = async (txRef: string): Promise<string> => {
  const resp = await apiClient.post<string>(`/payments/sandbox/confirm/${txRef}`);
  return resp.data;
};

export const sandboxConfirmCbe = async (txRef: string): Promise<string> => {
  const resp = await apiClient.post<string>(`/payments/sandbox/confirm/cbe/${txRef}`);
  return resp.data;
};
