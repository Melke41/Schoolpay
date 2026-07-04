import apiClient from './client';
import type { ApiResponse, User } from '../types';

interface LoginResponse {
  token: string;
  user: User;
}

export const loginAdmin = async (phone: string, password: string): Promise<ApiResponse<LoginResponse>> => {
  const response = await apiClient.post<ApiResponse<LoginResponse>>('/auth/login', {
    phone,
    password,
  });
  return response.data;
};

export const loginParent = async (phone: string, pin: string): Promise<ApiResponse<LoginResponse>> => {
  const response = await apiClient.post<ApiResponse<LoginResponse>>('/auth/parent-login', {
    phone,
    pin,
  });
  return response.data;
};
