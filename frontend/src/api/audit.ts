import apiClient from './client';
import type { ApiResponse, PagedResponse } from '../types';

export interface AuditLogEntry {
  id: number;
  actorPhone: string;
  actorRole: string;
  schoolId: number | null;
  action: string;
  resourceType: string | null;
  resourceId: number | null;
  description: string | null;
  ipAddress: string | null;
  success: boolean;
  errorMessage: string | null;
  loggedAt: string;
  timeAgo: string;
}

export const getAuditLogs = (params?: {
  page?: number;
  size?: number;
}) => apiClient.get<ApiResponse<PagedResponse<AuditLogEntry>>>(
  '/admin/audit-logs', { params: {
    page: params?.page ?? 0,
    size: params?.size ?? 20,
  }});

export const getSuperAdminAuditLogs = (params?: {
  page?: number;
  size?: number;
}) => apiClient.get<ApiResponse<PagedResponse<AuditLogEntry>>>(
  '/superadmin/audit-logs', { params: {
    page: params?.page ?? 0,
    size: params?.size ?? 50,
  }});

export const getPaymentAuditLogs = (paymentId: number) =>
  apiClient.get<ApiResponse<AuditLogEntry[]>>(`/admin/audit-logs/payment/${paymentId}`);
