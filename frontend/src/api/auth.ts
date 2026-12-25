import apiClient from './client';
import type { ApiResponse, AuthResponse, ParentAuthResponse } from '../types';

export const loginAdmin = async (phone: string, password: string, factorCode?: string, newPassword?: string, recoveryCode?: string): Promise<ApiResponse<AuthResponse>> => {
  const response = await apiClient.post<ApiResponse<AuthResponse>>('/auth/login', {
    phone,
    password,
    factorCode, newPassword, recoveryCode,
  });
  return response.data;
};

export const registerParent = (data: {
  phone: string;
  name: string;
  pin: string;
  confirmPin: string;
}) => apiClient.post<ApiResponse<ParentAuthResponse>>('/auth/parent-register', data);

export const loginParent = (data: {
  phone: string;
  pin: string;
  recoveryCode?: string;
}) => apiClient.post<ApiResponse<ParentAuthResponse>>('/auth/parent-login', data);
