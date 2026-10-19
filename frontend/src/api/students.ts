import apiClient from './client';
import type { ApiResponse, Student, FeeStatusItem, StudentFeeStatusResponse, PagedResponse, StudentResponse } from '../types';
import { downloadCsv } from '../utils/download';

export type { FeeStatusItem, StudentFeeStatusResponse };

export const getStudents = (params?: {
  page?: number;
  size?: number;
  search?: string;
}) => apiClient.get<ApiResponse<PagedResponse<StudentResponse>>>(
  '/admin/students', { params: {
    page: params?.page ?? 0,
    size: params?.size ?? 20,
    search: params?.search,
  }});

export const getActiveStudents = async (): Promise<ApiResponse<Student[]>> => {
  const resp = await apiClient.get<ApiResponse<Student[]>>('/admin/students/active');
  return resp.data;
};

export const createStudent = async (payload: Partial<Student>): Promise<ApiResponse<Student>> => {
  const resp = await apiClient.post<ApiResponse<Student>>('/admin/students', payload);
  return resp.data;
};

export const updateStudent = async (id: number, payload: Partial<Student>): Promise<ApiResponse<Student>> => {
  const resp = await apiClient.put<ApiResponse<Student>>(`/admin/students/${id}`, payload);
  return resp.data;
};

export const deactivateStudent = async (id: number): Promise<ApiResponse<Student>> => {
  const resp = await apiClient.put<ApiResponse<Student>>(`/admin/students/${id}/deactivate`);
  return resp.data;
};

export const reactivateStudent = async (id: number): Promise<ApiResponse<Student>> => {
  const resp = await apiClient.put<ApiResponse<Student>>(`/admin/students/${id}/reactivate`);
  return resp.data;
};

export const getStudentFeeStatus = async (studentId: number): Promise<ApiResponse<StudentFeeStatusResponse>> => {
  const resp = await apiClient.get<ApiResponse<StudentFeeStatusResponse>>(`/admin/students/${studentId}/fee-status`);
  return resp.data;
};


export interface CsvRowError {
  rowNumber: number;
  rowData: string;
  errorMessage: string;
}

export interface CsvImportResult {
  totalRows: number;
  successCount: number;
  errorCount: number;
  skippedCount: number;
  errors: CsvRowError[];
  importedNames: string[];
  importedAt: string;
  importedBy: string;
}

export interface ImportJob {
  id: number;
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETE' | 'FAILED';
  totalRows: number;
  processedRows: number;
  successCount: number;
  errorCount: number;
  skippedCount: number;
  errorsJson?: string;
  startedAt?: string;
  completedAt?: string;
}

export const importStudentsCsv = (file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  return apiClient.post<ApiResponse<ImportJob>>(
    '/admin/students/import',
    formData,
    { 
      headers: { 
        'Content-Type': 'multipart/form-data' 
      }
    }
  );
};

export const getImportJobStatus = (jobId: number) =>
  apiClient.get<ApiResponse<ImportJob>>(
    `/admin/students/import/status/${jobId}`
  );

export const getImportHistory = () =>
  apiClient.get<ApiResponse<ImportJob[]>>(
    '/admin/students/import/history'
  );

export const downloadImportTemplate = async () => {
  const response = await apiClient.get(
    '/admin/students/import/template',
    { responseType: 'blob' }
  );
  downloadCsv(response.data, 'schoolpay-student-import-template.csv');
};

