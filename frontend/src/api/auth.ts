import apiClient from './client';
import type { ApiResponse, AuthResponse } from '../types';

export const loginAdmin = async (phone: string, password: string): Promise<ApiResponse<AuthResponse>> => {
  const response = await apiClient.post<ApiResponse<AuthResponse>>('/auth/login', {
    phone,
    password,
  });
  return response.data;
};

export const loginParent = async (phone: string, pin: string): Promise<ApiResponse<AuthResponse>> => {
  const response = await apiClient.post<ApiResponse<AuthResponse>>('/auth/parent-login', {
    phone,
    pin,
  });
  return response.data;
};
