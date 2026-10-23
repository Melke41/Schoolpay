import apiClient from './client';
import type { ApiResponse, School } from '../types';

export const getAllSchools = async (): Promise<ApiResponse<School[]>> => {
  const resp = await apiClient.get<ApiResponse<School[]>>('/superadmin/schools');
  return resp.data;
};

export const updateSchool = async (id: number, data: Partial<School>): Promise<ApiResponse<School>> => {
  const resp = await apiClient.put<ApiResponse<School>>(`/superadmin/schools/${id}`, data);
  return resp.data;
};
