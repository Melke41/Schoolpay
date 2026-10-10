import apiClient from './client';
import type { ApiResponse } from '../types';

export interface ReminderDetail {
  studentId: number;
  studentName: string;
  grade: string;
  parentPhone: string | null;
  hasParentAccount: boolean;
  unpaidFeeNames: string[];
  totalOutstanding: number;
  reminderStatus: 'SENT' | 'SKIPPED' | 'PAID';
}

export interface ReminderResult {
  month: number;
  year: number;
  monthName: string;
  schoolId: number;
  schoolName: string;
  totalStudentsChecked: number;
  totalWithUnpaidFees: number;
  totalReminded: number;
  totalSkipped: number;
  totalAlreadyPaid: number;
  details: ReminderDetail[];
  sentAt: string;
}

export const sendBulkReminders = (
  month: number, 
  year: number
) => apiClient.post<ApiResponse<ReminderResult>>(
  `/admin/reminders/bulk?month=${month}&year=${year}`);

export const sendStudentReminder = (studentId: number) =>
  apiClient.post<ApiResponse<string>>(
    `/admin/reminders/student/${studentId}`);
