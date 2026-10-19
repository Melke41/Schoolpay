import apiClient from './client';
import type { ApiResponse, Student, FeeStatusItem, StudentFeeStatusResponse, PagedResponse, StudentResponse } from '../types';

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

export const importStudentsCsv = (file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  return apiClient.post<ApiResponse<CsvImportResult>>(
    '/admin/students/import',
    formData,
    { 
      headers: { 
        'Content-Type': 'multipart/form-data' 
      },
      timeout: 60000 // 60s for large files
    }
  );
};

export const downloadImportTemplate = async () => {
  const response = await apiClient.get(
    '/admin/students/import/template',
    { responseType: 'blob' }
  );
  const url = window.URL.createObjectURL(
    new Blob([response.data], { type: 'text/csv' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 
    'schoolpay-student-import-template.csv');
  document.body.appendChild(link);
  link.click();
  link.parentNode?.removeChild(link);
  window.URL.revokeObjectURL(url);
};

