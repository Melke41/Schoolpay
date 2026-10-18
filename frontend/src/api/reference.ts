import apiClient from './client';
import type { ApiResponse, School } from '../types';

export interface RegionalSummary {
  region: string;
  totalSchools: number;
  activeSchools: number;
  trialSchools: number;
  inactiveSchools: number;
  totalStudents: number;
  cities: CityBreakdown[];
}

export interface CityBreakdown {
  city: string;
  schoolCount: number;
  studentCount?: number;
}

export const getEthiopianRegions = () =>
  apiClient.get<ApiResponse<Record<string, string[]>>>(
    '/reference/regions');

export const getCitiesForRegion = (region: string) =>
  apiClient.get<ApiResponse<string[]>>(
    `/reference/regions/${encodeURIComponent(region)}/cities`);

export const getRegionalSummary = () =>
  apiClient.get<ApiResponse<RegionalSummary[]>>(
    '/superadmin/schools/regional-summary');

export const getSchoolsFiltered = (params: {
  region?: string;
  city?: string;
  status?: string;
  search?: string;
}) => apiClient.get<ApiResponse<School[]>>(
  '/superadmin/schools', { params });
