import apiClient from './client';
import type { ApiResponse } from '../types';

export interface SubscriptionResponse {
  id: number;
  schoolId: number;
  schoolName: string;
  amount: number;
  activeStudents?: number | null;
  monthlyRate?: number | null;
  serviceFrom?: string | null;
  status: 'PAID' | 'UNPAID' | 'OVERDUE' | 'TRIAL' | 'NOT_ISSUED';
  billingMonth: number;
  billingYear: number;
  billingPeriod: string;
  paidAt: string | null;
  dueDate: string;
  notes: string | null;
  createdAt: string;
}

export interface SubscriptionSummary {
  totalSchools: number;
  activeSchools: number;
  trialSchools: number;
  inactiveSchools: number;
  paidThisMonth: number;
  unpaidThisMonth: number;
  unpaidAmountThisMonth: number;
  overdueCount: number;
  totalRevenueThisMonth: number;
  totalRevenueAllTime: number;
  currentMonth: number;
  currentYear: number;
  currentMonthName: string;
}

export const getSubscriptionSummary = () =>
  apiClient.get<ApiResponse<SubscriptionSummary>>(
    '/superadmin/subscriptions/summary');

export const getAllSubscriptions = (params?: {
  status?: string;
  month?: number;
  year?: number;
}) => apiClient.get<ApiResponse<SubscriptionResponse[]>>(
  '/superadmin/subscriptions', { params });

export const generateSubscriptions = () => apiClient.post<ApiResponse<number>>(
  '/superadmin/subscriptions/generate', {});

export const markSubscriptionPaid = (
  id: number, 
  notes: string
) => apiClient.put<ApiResponse<SubscriptionResponse>>(
  `/superadmin/subscriptions/${id}/mark-paid`, { notes });

export const markSubscriptionOverdue = (
  id: number
) => apiClient.put<ApiResponse<SubscriptionResponse>>(
  `/superadmin/subscriptions/${id}/mark-overdue`);

export const getCurrentSubscription = () =>
  apiClient.get<ApiResponse<SubscriptionResponse>>(
    '/admin/subscription/current');

export type SchoolResponse = import('../types').School;

export interface TrialStatusResponse {
  schoolId: number;
  schoolName: string;
  trialEndDate: string;
  daysRemaining: number;
  isExpired: boolean;
  message: string;
}

export const getTrialStatus = () =>
  apiClient.get<ApiResponse<TrialStatusResponse | null>>(
    '/admin/trial/status');

export const startSchoolTrial = (schoolId: number) =>
  apiClient.post<ApiResponse<SchoolResponse>>(
    `/superadmin/schools/${schoolId}/start-trial`);

