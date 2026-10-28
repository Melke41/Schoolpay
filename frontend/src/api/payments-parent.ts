import apiClient from './client';
import type { ApiResponse, PaymentResponse } from '../types';

export interface InitiatePaymentRequest {
  studentId: number;
  feeTypeId: number;
  month: number;
  year: number;
  paymentMethod: 'TELEBIRR' | 'CBE';
  amount?: number;
}

export interface PaymentInitResponse {
  checkoutUrl: string;
  txRef: string;
  amount: number;
  grossAmount?: number;
  currency: string;
  studentName: string;
  feeTypeName: string;
  status: string;
  sandboxMode: boolean;
  paymentId: number;
}

export const initiatePayment = async (data: InitiatePaymentRequest): Promise<ApiResponse<PaymentInitResponse>> => {
  const resp = await apiClient.post<ApiResponse<PaymentInitResponse>>('/payments/initiate', data);
  return resp.data;
};

export const checkPaymentStatus = async (txRef: string): Promise<ApiResponse<PaymentResponse>> => {
  const resp = await apiClient.get<ApiResponse<PaymentResponse>>(`/payments/status/${txRef}`);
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
