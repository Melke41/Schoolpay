import apiClient from './client';
import type { ApiResponse } from '../types';

export interface ClientConfigResponse {
  telebirrEnabled: boolean;
  cbeEnabled: boolean;
  bankTransferEnabled: boolean;
  maintenanceBanner: string;
}

export const DEFAULT_CLIENT_CONFIG: ClientConfigResponse = {
  telebirrEnabled: true,
  cbeEnabled: true,
  bankTransferEnabled: true,
  maintenanceBanner: '',
};

export const getClientConfig = async (): Promise<ApiResponse<ClientConfigResponse>> => {
  const resp = await apiClient.get<ApiResponse<ClientConfigResponse>>('/reference/client-config');
  return resp.data;
};
