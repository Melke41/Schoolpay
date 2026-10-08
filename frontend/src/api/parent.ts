import apiClient from './client';
import type { ApiResponse, StudentFeeStatusResponse, PaymentResponse } from '../types';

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
