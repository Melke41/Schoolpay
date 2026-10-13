import apiClient from './client';
import type { ApiResponse } from '../types';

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

export const getAuditLogs = () =>
  apiClient.get<ApiResponse<AuditLogEntry[]>>('/admin/audit-logs');

export const getSuperAdminAuditLogs = () =>
  apiClient.get<ApiResponse<AuditLogEntry[]>>('/superadmin/audit-logs');

export const getPaymentAuditLogs = (paymentId: number) =>
  apiClient.get<ApiResponse<AuditLogEntry[]>>(`/admin/audit-logs/payment/${paymentId}`);
