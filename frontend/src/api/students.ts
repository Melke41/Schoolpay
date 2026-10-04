import apiClient from './client';
import type { ApiResponse, Student, FeeStatusItem, StudentFeeStatusResponse } from '../types';

export type { FeeStatusItem, StudentFeeStatusResponse };

export const getStudents = async (): Promise<ApiResponse<Student[]>> => {
  const resp = await apiClient.get<ApiResponse<Student[]>>('/admin/students');
  return resp.data;
};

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

