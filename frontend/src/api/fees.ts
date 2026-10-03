import apiClient from './client';
import type { ApiResponse, FeeType } from '../types';

export const createFeeType = async (payload: Partial<FeeType>): Promise<ApiResponse<FeeType>> => {
  const resp = await apiClient.post<ApiResponse<FeeType>>('/admin/fees', payload);
  return resp.data;
};

export const getAllFees = async (): Promise<ApiResponse<FeeType[]>> => {
  const resp = await apiClient.get<ApiResponse<FeeType[]>>('/admin/fees');
  return resp.data;
};

export const getActiveFees = async (): Promise<ApiResponse<FeeType[]>> => {
  const resp = await apiClient.get<ApiResponse<FeeType[]>>('/admin/fees/active');
  return resp.data;
};

export const deactivateFeeType = async (id: number): Promise<ApiResponse<FeeType>> => {
  const resp = await apiClient.put<ApiResponse<FeeType>>(`/admin/fees/${id}/deactivate`);
  return resp.data;
};

export const reactivateFeeType = async (id: number): Promise<ApiResponse<FeeType>> => {
  const resp = await apiClient.put<ApiResponse<FeeType>>(`/admin/fees/${id}/reactivate`);
  return resp.data;
};
