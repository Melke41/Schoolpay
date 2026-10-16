import apiClient from './client';
import type { ApiResponse } from '../types';

export interface AppMetrics {
  totalPaymentsProcessed: number;
  totalLoginSuccesses: number;
  totalLoginFailures: number;
  totalSmsSent: number;
  timestamp: string;
}

export interface DetailedHealth {
  status: 'UP' | 'DEGRADED' | 'DOWN';
  timestamp: string;
  database: string;
  connectionPool: string;
  schoolCount: number;
  paymentsToday: number;
}

export const getAppMetrics = () =>
  apiClient.get<ApiResponse<AppMetrics>>(
    '/superadmin/metrics');

export const getDetailedHealth = () =>
  apiClient.get<ApiResponse<DetailedHealth>>(
    '/api/health/detailed');
