import apiClient from './client';
import type { ApiResponse } from '../types';
import type { CalendarType } from '../utils/calendar';

export interface SchoolBrandingResponse {
  schoolId: number;
  name: string;
  address: string | null;
  phone: string | null;
  logoUrl: string | null;
  tagline: string | null;
  primaryColor: string | null;
  calendarType?: CalendarType;
  subscriptionStatus: string;
  subscriptionEndDate: string | null;
}

export interface SchoolBrandingRequest {
  name?: string;
  address?: string;
  phone?: string;
  tagline?: string;
  primaryColor?: string;
  calendarType?: CalendarType;
}

export const getSchoolBranding = () =>
  apiClient.get<ApiResponse<SchoolBrandingResponse>>('/admin/branding');

export const updateSchoolBranding = (data: SchoolBrandingRequest) =>
  apiClient.put<ApiResponse<SchoolBrandingResponse>>('/admin/branding', data);

export const uploadSchoolLogo = (file: File) => {
  const formData = new FormData();
  formData.append('logo', file);
  return apiClient.post<ApiResponse<SchoolBrandingResponse>>(
    '/admin/branding/logo',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
};

export const deleteSchoolLogo = () =>
  apiClient.delete<ApiResponse<SchoolBrandingResponse>>('/admin/branding/logo');
