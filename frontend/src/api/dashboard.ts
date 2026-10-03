import apiClient from './client';
import type { ApiResponse, DashboardStatsResponse } from '../types';

export const getDashboardStats = async (): Promise<ApiResponse<DashboardStatsResponse>> => {
  const resp = await apiClient.get<ApiResponse<DashboardStatsResponse>>('/admin/dashboard/stats');
  return resp.data;
};
