import apiClient from './client';
import type {
  ApiResponse,
  StudentFeeStatusResponse,
  PaymentResponse,
  ParentProfileResponse,
  ChangePinRequest,
} from '../types';

export interface StudentSummaryCard {
  studentId: number;
  studentName: string;
  grade: string;
  schoolName: string;
  hasBus: boolean;
  isActive: boolean;
  totalOwed: number;
  totalPaid: number;
  totalOutstanding: number;
  fullyPaid: boolean;
  unpaidFeesCount: number;
  statusLabel: string;
  statusColor: 'green' | 'amber' | 'red';
}

export interface ParentDashboardResponse {
  parentId: number;
  parentName: string;
  phone: string;
  currentMonth: number;
  currentYear: number;
  currentMonthName: string;
  students: StudentSummaryCard[];
  totalOutstandingAllStudents: number;
  totalPaidThisMonthAllStudents: number;
}

export const getParentDashboard = async (): Promise<ApiResponse<ParentDashboardResponse>> => {
  const resp = await apiClient.get<ApiResponse<ParentDashboardResponse>>('/parent/dashboard');
  return resp.data;
};

export const getParentStudentFeeStatus = async (studentId: number): Promise<ApiResponse<StudentFeeStatusResponse>> => {
  const resp = await apiClient.get<ApiResponse<StudentFeeStatusResponse>>(`/parent/students/${studentId}/fee-status`);
  return resp.data;
};

export const getParentStudentPayments = async (studentId: number): Promise<ApiResponse<PaymentResponse[]>> => {
  const resp = await apiClient.get<ApiResponse<PaymentResponse[]>>(`/parent/students/${studentId}/payments`);
  return resp.data;
};

export const getParentProfile = async (): Promise<ApiResponse<ParentProfileResponse>> => {
  const resp = await apiClient.get<ApiResponse<ParentProfileResponse>>('/parent/profile');
  return resp.data;
};

export const updateParentName = async (name: string): Promise<ApiResponse<ParentProfileResponse>> => {
  const resp = await apiClient.put<ApiResponse<ParentProfileResponse>>('/parent/profile/name', { name });
  return resp.data;
};

export const changeParentPin = async (data: ChangePinRequest): Promise<ApiResponse<void>> => {
  const resp = await apiClient.put<ApiResponse<void>>('/parent/profile/pin', data);
  return resp.data;
};

export const getParentPayments = async (studentId?: number): Promise<ApiResponse<PaymentResponse[]>> => {
  const resp = await apiClient.get<ApiResponse<PaymentResponse[]>>('/parent/payments', {
    params: studentId ? { studentId } : undefined,
  });
  return resp.data;
};

export const downloadParentReceipt = async (paymentId: number): Promise<void> => {
  const response = await apiClient.get(`/parent/payments/${paymentId}/receipt`, {
    responseType: 'blob',
  });

  const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `SchoolPay-Receipt-${paymentId}.pdf`);
  document.body.appendChild(link);
  link.click();
  link.parentNode?.removeChild(link);
  window.URL.revokeObjectURL(url);
};

export const getPaymentDetails = async (paymentId: number): Promise<ApiResponse<PaymentResponse>> => {
  const resp = await apiClient.get<ApiResponse<PaymentResponse>>(`/parent/payments/${paymentId}/details`);
  return resp.data;
};

export interface MonthlyTrendItem {
  month: number;
  year: number;
  monthName: string;
  totalCollected: number;
  paymentCount: number;
}

export interface PaymentHistoryParams {
  studentId?: number | null;
  month?: number | null;
  year?: number | null;
}

export const getYearlySummary = (year: number) =>
  apiClient.get<ApiResponse<MonthlyTrendItem[]>>(
    `/parent/payments/yearly-summary?year=${year}`);

export const searchParentPayments = (query: string) =>
  apiClient.get<ApiResponse<PaymentResponse[]>>(
    `/parent/payments/search?query=${encodeURIComponent(query)}`);

export const getParentPaymentHistory = (params?: PaymentHistoryParams) =>
  apiClient.get<ApiResponse<PaymentResponse[]>>('/parent/payments', {
    params: {
      ...(params?.studentId ? { studentId: params.studentId } : {}),
    },
  });

