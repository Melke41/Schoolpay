import apiClient from './client';
import type { ApiResponse } from '../types';

export interface Entry {
  id: number; day: string; revision: number; preparedBy: number; preparedAt: string;
  dueOn: string; reason: string; issueCount: number; approvedBy: number | null; approvedAt: string | null;
}
export interface Receipt {
  id: number; student: number; charge: number | null; allocated: boolean;
  method: string; reference: string | null; currency: string; principal: number; gross: number; platformFee: number;
}
export interface Evidence {
  counted: string | number;
  statements: { method: string; reference: string; gross: string | number; deductions: string | number; batch: string }[];
  deposits: { batch: string; bankReference: string; amount: string | number }[];
}
export interface Result {
  cashExpected: number; cashVariance: number; expectedNet: number; deposited: number; issues: string[];
}
export interface CloseView {
  notices: { state: string; total: number }[];
  snapshot: string; actor: number; receipts: Receipt[]; history: Entry[]; changed: boolean;
  saved: { entry: Entry; receipts: Receipt[]; evidence: Evidence; result: Result } | null;
}
const base = '/admin/reports/closes';
function unwrap<T>(response: {data: ApiResponse<T>}) {
  const { success, data } = response.data;
  if (!success || !data) throw new Error('Missing close data');
  return data;
}
export const loadReviews = () => apiClient.get<ApiResponse<Entry[]>>(base).then(unwrap<Entry[]>);
export const loadClose = (day: string, revision?: number) =>
  apiClient.get<ApiResponse<CloseView>>(base + '/' + day, { params: { revision } }).then(unwrap<CloseView>);
export const compareClose = (day: string, snapshot: string, evidence: Evidence) =>
  apiClient.post<ApiResponse<Result>>(base + '/' + day + '/preview', evidence, { params: { snapshot } }).then(unwrap<Result>);
export const saveClose = (day: string, input: {
  snapshot: string; revision: number; dueOn: string; reason: string; evidence: Evidence;
}) => apiClient.post<ApiResponse<CloseView>>(base + '/' + day, input).then(unwrap<CloseView>);
export const approveClose = (day: string, id: number) =>
  apiClient.post<ApiResponse<CloseView>>(base + '/' + day + '/' + id + '/approve').then(unwrap<CloseView>);
