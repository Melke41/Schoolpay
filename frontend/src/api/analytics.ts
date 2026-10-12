import apiClient from './client';
import type { ApiResponse } from '../types';

export interface MonthlyCollectionData {
  month: number;
  monthName: string;
  totalCollected: number;
  paymentCount: number;
  studentsPaid: number;
  collectionRate: number;
}

export interface FeeTypeBreakdown {
  feeTypeName: string;
  feeTypeCategory: 'TUITION' | 'BUS';
  totalCollected: number;
  paymentCount: number;
  percentage: number;
}

export interface PaymentMethodBreakdown {
  method: 'CASH' | 'TELEBIRR' | 'CBE';
  count: number;
  totalAmount: number;
  percentage: number;
}

export interface OutstandingStudentSummary {
  studentId: number;
  studentName: string;
  grade: string;
  totalOutstanding: number;
  unpaidFeesCount: number;
}

export interface PeakDayData {
  dayOfMonth: number;
  paymentCount: number;
  totalAmount: number;
}

export interface SchoolAnalyticsResponse {
  schoolId: number;
  schoolName: string;
  year: number;
  currentMonthName: string;
  totalActiveStudents: number;
  totalStudentsPaidThisMonth: number;
  collectionRateThisMonth: number;
  totalCollectedThisMonth: number;
  totalCollectedThisYear: number;
  totalPaymentsThisYear: number;
  monthlyTrend: MonthlyCollectionData[];
  feeTypeBreakdown: FeeTypeBreakdown[];
  methodBreakdown: PaymentMethodBreakdown[];
  topUnpaidStudents: OutstandingStudentSummary[];
  peakPaymentDays: PeakDayData[];
}

export interface SchoolPerformanceData {
  schoolId: number;
  schoolName: string;
  totalStudents: number;
  totalCollectedThisYear: number;
  collectionRate: number;
  subscriptionStatus: string;
}

export interface SystemAnalyticsResponse {
  year: number;
  totalSchools: number;
  totalStudents: number;
  totalPaymentsThisYear: number;
  totalVolumeThisYear: number;
  totalRevenueThisYear: number;
  systemMonthlyTrend: MonthlyCollectionData[];
  topSchools: SchoolPerformanceData[];
  activeSchoolsCount: number;
  trialSchoolsCount: number;
}

export const getSchoolAnalytics = (year: number) =>
  apiClient.get<ApiResponse<SchoolAnalyticsResponse>>(
    `/admin/analytics?year=${year}`
  );

export const getSystemAnalytics = (year: number) =>
  apiClient.get<ApiResponse<SystemAnalyticsResponse>>(
    `/superadmin/analytics?year=${year}`
  );
