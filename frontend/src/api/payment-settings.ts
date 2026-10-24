import apiClient from './client';
import type { ApiResponse } from '../types';

export interface PaymentSettingsDto {
  allowPartialPayments: boolean;
  minPartialAmount?: number | null;
  siblingDiscountEnabled: boolean;
  sibling2ndPercent: number;
  sibling3rdPlusPercent: number;
  sibling4thPlusPercent?: number | null;
  siblingFeeCategories?: string;
  siblingOrdering?: string;
  staffChildDefaultPercent?: number;
  allowDiscountStacking: boolean;
}

export interface StudentDiscountResponse {
  id: number;
  studentId: number;
  feeTypeId?: number | null;
  feeTypeName?: string | null;
  discountType: 'PERCENT' | 'FIXED';
  value: number;
  reasonCode: 'SCHOLARSHIP' | 'STAFF_CHILD' | 'HARDSHIP' | 'OTHER';
  note?: string | null;
  startMonth: number;
  startYear: number;
  endMonth?: number | null;
  endYear?: number | null;
  active: boolean;
  createdAt: string;
  endedAt?: string | null;
}

export interface StudentDiscountRequest {
  feeTypeId?: number | null;
  discountType: 'PERCENT' | 'FIXED';
  value: number;
  reasonCode: 'SCHOLARSHIP' | 'STAFF_CHILD' | 'HARDSHIP' | 'OTHER';
  note?: string;
  startMonth: number;
  startYear: number;
  endMonth?: number | null;
  endYear?: number | null;
}

export interface FamilyGroupStudent {
  studentId: number;
  fullName: string;
  grade: string;
  siblingOrder: number;
  siblingDiscountPercent: number;
  excludedFromSiblingDiscount: boolean;
}

export interface FamilyGroupDto {
  parentPhone: string;
  parentName?: string | null;
  students: FamilyGroupStudent[];
}

export interface ChargeDiffDto {
  chargeId: number;
  studentId: number;
  studentName: string;
  feeTypeName: string;
  currentDiscount: number;
  currentDue: number;
  newDiscount: number;
  newDue: number;
  delta: number;
  currentStatus: string;
  newStatus: string;
}

export interface RecalculatePreviewResponse {
  month: number;
  year: number;
  affectedCount: number;
  totalChange: number;
  familyGroups: FamilyGroupDto[];
  diffs: ChargeDiffDto[];
}

export interface RecalculateApplyRequest {
  month: number;
  year: number;
  expectedAffectedCount: number;
  expectedTotalChange: number;
}

// ── Endpoints ──────────────────────────────────────────────

export const getPaymentSettings = () =>
  apiClient.get<ApiResponse<PaymentSettingsDto>>('/admin/settings/payments');

export const updatePaymentSettings = (settings: PaymentSettingsDto) =>
  apiClient.put<ApiResponse<PaymentSettingsDto>>('/admin/settings/payments', settings);

export const getStudentDiscounts = (studentId: number) =>
  apiClient.get<ApiResponse<StudentDiscountResponse[]>>(`/admin/students/${studentId}/discounts`);

export const addStudentDiscount = (studentId: number, data: StudentDiscountRequest) =>
  apiClient.post<ApiResponse<StudentDiscountResponse>>(`/admin/students/${studentId}/discounts`, data);

export const endStudentDiscount = (studentId: number, discountId: number) =>
  apiClient.put<ApiResponse<StudentDiscountResponse>>(`/admin/students/${studentId}/discounts/${discountId}/end`);

export const updateSiblingExclusion = (studentId: number, exclude: boolean) =>
  apiClient.put<ApiResponse<void>>(`/admin/students/${studentId}/sibling-exclusion`, { excludeFromSiblingDiscount: exclude });

export const addManualAdjustment = (chargeId: number, data: { amount: number; reasonCode: string; note?: string }) =>
  apiClient.post<ApiResponse<any>>(`/admin/charges/${chargeId}/adjustments`, data);

export const previewRecalculateCharges = (month: number, year: number) =>
  apiClient.post<ApiResponse<RecalculatePreviewResponse>>(`/admin/charges/recalculate/preview?month=${month}&year=${year}`);

export const applyRecalculateCharges = (data: RecalculateApplyRequest) =>
  apiClient.post<ApiResponse<RecalculatePreviewResponse>>('/admin/charges/recalculate/apply', data);
