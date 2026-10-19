import apiClient from './client';
import type { ApiResponse } from '../types';

export interface AdminProfileResponse {
  id: number;
  name: string;
  phone: string;
  role: 'SUPER_ADMIN' | 'SCHOOL_ADMIN';
  isActive: boolean;
  createdAt: string;
  schoolId: number | null;
  schoolName: string | null;
  schoolAddress: string | null;
  schoolPhone: string | null;
  subscriptionStatus: string | null;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface UpdateProfileRequest {
  name: string;
}

export const getProfile = () =>
  apiClient.get<ApiResponse<AdminProfileResponse>>('/profile');

export const updateName = (data: UpdateProfileRequest) =>
  apiClient.put<ApiResponse<AdminProfileResponse>>('/profile/name', data);

export const changePassword = (data: ChangePasswordRequest) =>
  apiClient.put<ApiResponse<null>>('/profile/password', data);

export const updateLanguagePreference = (language: 'en' | 'am') =>
  apiClient.put<ApiResponse<string>>('/profile/language', { language });

