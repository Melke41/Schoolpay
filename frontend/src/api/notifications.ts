import apiClient from './client';
import type { ApiResponse } from '../types';

export interface NotificationItem {
  id: number;
  type: 'PAYMENT_RECEIVED' | 'REMINDER_SENT' | 
        'STUDENT_ADDED' | 'FEE_CONFIGURED' | 
        'SUBSCRIPTION_EXPIRING';
  title: string;
  message: string;
  isRead: boolean;
  referenceId: number | null;
  referenceType: string | null;
  createdAt: string;
  timeAgo: string;
}

export const getNotifications = () =>
  apiClient.get<ApiResponse<NotificationItem[]>>(
    '/admin/notifications');

export const getUnreadCount = () =>
  apiClient.get<ApiResponse<number>>(
    '/admin/notifications/unread-count');

export const markAllAsRead = () =>
  apiClient.put<ApiResponse<null>>(
    '/admin/notifications/mark-all-read');

export const markAsRead = (id: number) =>
  apiClient.put<ApiResponse<null>>(
    `/admin/notifications/${id}/read`);

export interface NotificationPreferenceResponse {
  notifyPaymentReceived?: boolean;
  notifyStudentAdded?: boolean;
  notifyReminderSent?: boolean;
  notifySubscriptionExpiring?: boolean;
  smsPaymentConfirmation?: boolean;
  smsPaymentReminder?: boolean;
  smsGeneralUpdates?: boolean;
}

export const getNotificationPreferences = () =>
  apiClient.get<ApiResponse<NotificationPreferenceResponse>>(
    '/profile/notification-preferences');

export const updateNotificationPreferences = (
  data: Partial<NotificationPreferenceResponse>
) => apiClient.put<ApiResponse<NotificationPreferenceResponse>>(
  '/profile/notification-preferences', data);

