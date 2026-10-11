import apiClient from './client';
import type { ApiResponse } from '../types';

export interface SubscriptionResponse {
  id: number;
  schoolId: number;
  schoolName: string;
  amount: number;
  status: 'PAID' | 'UNPAID' | 'OVERDUE';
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

export const generateSubscriptions = (data: {
  month: number;
  year: number;
  amount: number;
}) => apiClient.post<ApiResponse<number>>(
  '/superadmin/subscriptions/generate', data);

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

