import apiClient from './client';
import type { ApiResponse } from '../types';

export interface SchoolRegistrationRequest {
  schoolName: string;
  schoolAddress?: string;
  schoolPhone: string;
  schoolType?: 'PRIVATE' | 'NGO' | 'GOVERNMENT';
  estimatedStudentCount?: number;
  city: string;
  region?: string;
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
  contactRole?: string;
}

export interface SchoolRegistrationResponse {
  id: number;
  schoolName: string;
  schoolAddress?: string;
  schoolPhone: string;
  schoolType?: string;
  estimatedStudentCount?: number;
  city: string;
  region?: string;
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
  contactRole?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'TRIAL_STARTED';
  rejectionReason?: string;
  approvedAt?: string;
  createdSchoolId?: number;
  createdAt: string;
  timeAgo: string;
  tempPassword?: string;
}

export interface ReviewRegistrationRequest {
  action: 'APPROVE' | 'REJECT';
  rejectionReason?: string;
  subscriptionAmount?: number;
  trialDays?: number;
}

export const submitSchoolRegistration = (
  data: SchoolRegistrationRequest
) => apiClient.post<ApiResponse<SchoolRegistrationResponse>>(
  '/register/school', data);

export const getPendingRegistrations = () =>
  apiClient.get<ApiResponse<SchoolRegistrationResponse[]>>(
    '/superadmin/registrations/pending');

export const getAllRegistrations = () =>
  apiClient.get<ApiResponse<SchoolRegistrationResponse[]>>(
    '/superadmin/registrations');

export const getRegistrationById = (id: number) =>
  apiClient.get<ApiResponse<SchoolRegistrationResponse>>(
    `/superadmin/registrations/${id}`);

export const reviewRegistration = (
  id: number, data: ReviewRegistrationRequest
) => apiClient.put<ApiResponse<SchoolRegistrationResponse>>(
  `/superadmin/registrations/${id}/review`, data);

export const getPendingRegistrationCount = () =>
  apiClient.get<ApiResponse<{ count: number }>>(
    '/superadmin/registrations/pending-count');
