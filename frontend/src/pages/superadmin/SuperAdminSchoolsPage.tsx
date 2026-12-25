import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { startSchoolTrial } from '../../api/subscriptions';
import { getEthiopianRegions, getCitiesForRegion, getRegionalSummary, getSchoolsFiltered } from '../../api/reference';
import type { School } from '../../types';
import { Button, Card, Input, Badge, Skeleton, Modal, validateEthiopianPhone, validateName } from '../../components/common';
import { updateSchool } from '../../api/schools';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';
import { SchoolFeeSettingsModal } from '../../components/superadmin/SchoolFeeSettingsModal';

export const SuperAdminSchoolsPage: React.FC = () => {
  const queryClient = useQueryClient();

  const [schoolForm, setSchoolForm] = useState({ 
    name: '', address: '', phone: '', logoUrl: '', region: '', city: '',
    settlementMethod: 'VIA_SCHOOLPAY', merchantAccountRef: ''
  });
  const [adminForm, setAdminForm] = useState({ name: '', phone: '', password: '', schoolId: '' });
  const [schoolLoading, setSchoolLoading] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);

  // Settlement Edit State
  const [editingSchool, setEditingSchool] = useState<School | null>(null);
  const [editSettlementMethod, setEditSettlementMethod] = useState<string>('VIA_SCHOOLPAY');
  const [editMerchantAccountRef, setEditMerchantAccountRef] = useState<string>('');
  const [editLoading, setEditLoading] = useState<boolean>(false);

  // Platform Fee Settings State
  const [selectedFeeSchool, setSelectedFeeSchool] = useState<{ id: number; name: string } | null>(null);
  const [feeSettingsModalOpen, setFeeSettingsModalOpen] = useState(false);

  // Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [restartingSchoolId, setRestartingSchoolId] = useState<number | null>(null);

  // Debounce search by 400ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // When region changes, reset city filter
  useEffect(() => {
    setCityFilter('');
  }, [regionFilter]);

  // Fetch filtered schools (server-side filtering)
  const { data: schoolsData, isLoading: isSchoolsLoading } = useQuery({
    queryKey: ['schools', debouncedSearch, regionFilter, cityFilter, statusFilter],
    queryFn: () => getSchoolsFiltered({
      search: debouncedSearch || undefined,
      region: regionFilter || undefined,
      city: cityFilter || undefined,
      status: statusFilter || undefined,
    }),
    staleTime: 30000,
  });

  const schools: School[] = schoolsData?.data?.data || [];

  // Reference regions
  const { data: regionsData } = useQuery({
    queryKey: ['ethiopian-regions'],
    queryFn: getEthiopianRegions,
    staleTime: Infinity,
  });

  const regions = Object.keys(regionsData?.data?.data ?? {});

  // Cities based on selected region
  const { data: citiesData } = useQuery({
    queryKey: ['cities', regionFilter],
    queryFn: () => getCitiesForRegion(regionFilter),
    enabled: !!regionFilter,
  });

  const cities = citiesData?.data?.data ?? [];

  // Regional summary
  const { data: regionalData } = useQuery({
    queryKey: ['regional-summary'],
    queryFn: getRegionalSummary,
    staleTime: 5 * 60 * 1000,
  });

  const regional = regionalData?.data?.data ?? [];

  // Cities for create school form
  const { data: formCitiesData } = useQuery({
    queryKey: ['form-cities', schoolForm.region],
    queryFn: () => getCitiesForRegion(schoolForm.region),
    enabled: !!schoolForm.region,
  });
  const formCities = formCitiesData?.data?.data ?? [];

  const createSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateName(schoolForm.name);
    if (nameErr) {
      showError(nameErr);
      return;
    }
    if (schoolForm.phone) {
      const phoneErr = validateEthiopianPhone(schoolForm.phone);
      if (phoneErr) {
        showError(phoneErr);
        return;
      }
    }

    setSchoolLoading(true);
    try {
      const resp = await apiClient.post('/api/superadmin/schools', schoolForm);
      showSuccess('School created successfully!');
      const created = resp.data?.data;
      if (created?.id) setAdminForm((prev) => ({ ...prev, schoolId: String(created.id) }));
      setSchoolForm({
        name: '', address: '', phone: '', logoUrl: '', region: '', city: '',
        settlementMethod: 'VIA_SCHOOLPAY', merchantAccountRef: ''
      });
      queryClient.invalidateQueries({ queryKey: ['schools'] });
      queryClient.invalidateQueries({ queryKey: ['regional-summary'] });
    } catch (err: unknown) {
      showError(getErrorMessage(err));
    } finally {
      setSchoolLoading(false);
    }
  };

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateName(adminForm.name);
    if (nameErr) {
      showError(nameErr);
      return;
    }
    const phoneErr = validateEthiopianPhone(adminForm.phone);
    if (phoneErr) {
      showError(phoneErr);
      return;
    }

    setAdminLoading(true);
    try {
      await apiClient.post('/api/superadmin/admins', { ...adminForm, schoolId: Number(adminForm.schoolId) });
      showSuccess('Admin created successfully!');
      setAdminForm({ name: '', phone: '', password: '', schoolId: '' });
    } catch (err: unknown) {
      showError(getErrorMessage(err));
    } finally {
      setAdminLoading(false);
    }
  };

  const handleStartTrial = async (schoolId: number) => {
    try {
      setRestartingSchoolId(schoolId);
      await startSchoolTrial(schoolId);
      queryClient.invalidateQueries({ queryKey: ['schools'] });
      queryClient.invalidateQueries({ queryKey: ['regional-summary'] });
      showSuccess('Trial started successfully!');
    } catch (err: unknown) {
      showError(getErrorMessage(err));
    } finally {
      setRestartingSchoolId(null);
    }
  };

  const handleOpenSettlementModal = (school: School) => {
    setEditingSchool(school);
    setEditSettlementMethod(school.settlementMethod || 'VIA_SCHOOLPAY');
    setEditMerchantAccountRef(school.merchantAccountRef || '');
  };

  const handleSaveSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchool) return;

    setEditLoading(true);
    try {
      await updateSchool(editingSchool.id, {
        settlementMethod: editSettlementMethod,
        merchantAccountRef: editMerchantAccountRef.trim() || undefined,
      });
      showSuccess(`Settlement configuration updated for ${editingSchool.name}`);
      queryClient.invalidateQueries({ queryKey: ['schools'] });
      setEditingSchool(null);
    } catch (err: unknown) {
      showError(getErrorMessage(err));
    } finally {
      setEditLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Institutions & School Admins</h1>
        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">
          Manage schools, trials, and administrator credentials
        </p>
      </div>

      {/* Regional Summary Cards */}
      {regional.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[18px] md:text-[16px] font-semibold text-gray-900 flex items-center gap-2">
              <span>📍</span> Schools by Region
            </h3>
            {regionFilter && (
              <button
                type="button"
                onClick={() => setRegionFilter('')}
                className="text-[18px] md:text-[16px] text-[#46319B] hover:text-[#2A1B66] font-medium hover:underline cursor-pointer"
              >
                ✕ Clear region filter ({regionFilter})
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {regional.map((r) => (
              <button
                key={r.region}
                type="button"
                onClick={() => setRegionFilter(regionFilter === r.region ? '' : r.region)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  regionFilter === r.region
                    ? 'border-[#46319B] bg-[#F3F2F9] ring-2 ring-[#46319B]/20 shadow-xs'
                    : 'border-[#E1E7EC] bg-white hover:border-[#46319B]/40 hover:bg-[#F4F6F8]'
                }`}
              >
                <p className="font-semibold text-[#15151B] text-[18px] md:text-[16px] truncate">{r.region}</p>
                <p className="text-2xl font-bold text-[#46319B] mt-1">{r.totalSchools}</p>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5 truncate">
                  {r.activeSchools} active · {r.trialSchools} trial
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Schools Directory & Trial Management Section */}
      <Card className="border-gray-200 overflow-hidden shadow-xs" padding="none">
        {/* Card Header & Filter Bar */}
        <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Schools Directory</h2>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            {/* Search school name */}
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#4B4B53] text-[18px] md:text-[16px]">
                🔍
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search school name..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-[#E1E7EC] rounded-lg text-[18px] md:text-[16px] placeholder-[#4B4B53] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
              />
            </div>

            {/* Region Dropdown */}
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="bg-white border border-[#E1E7EC] rounded-lg px-2.5 py-1.5 text-[18px] md:text-[16px] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
            >
              <option value="">All Regions</option>
              {regions.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>

            {/* City Dropdown (only when region selected) */}
            {regionFilter && (
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="bg-white border border-[#E1E7EC] rounded-lg px-2.5 py-1.5 text-[18px] md:text-[16px] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
              >
                <option value="">All Cities in {regionFilter}</option>
                {cities.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            )}

            {/* Status Dropdown */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-white border border-[#E1E7EC] rounded-lg px-2.5 py-1.5 text-[18px] md:text-[16px] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="TRIAL">Trial</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            {(regionFilter || cityFilter || statusFilter || debouncedSearch) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDebouncedSearch('');
                  setRegionFilter('');
                  setCityFilter('');
                  setStatusFilter('');
                }}
                className="text-[18px] md:text-[16px] text-[#46319B] hover:text-[#2A1B66] font-medium underline ml-1 cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Result count */}
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] whitespace-nowrap">
            Showing {schools.length} school{schools.length !== 1 ? 's' : ''}
            {regionFilter || cityFilter || statusFilter || debouncedSearch ? ' (filtered)' : ''}
          </p>
        </div>

        {isSchoolsLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton variant="line" height="h-8" />
            <Skeleton variant="line" height="h-8" />
            <Skeleton variant="line" height="h-8" />
          </div>
        ) : schools.length === 0 ? (
          <div className="p-12 text-center text-[18px] md:text-[16px] text-[#4B4B53]">
            No schools found matching your search and filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[18px] md:text-[16px] text-gray-800">
              <thead className="bg-gray-50 border-b border-gray-200 text-[18px] md:text-[16px] font-semibold text-gray-800 uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-6 py-3.5">School</th>
                  <th scope="col" className="px-6 py-3.5">Region</th>
                  <th scope="col" className="px-6 py-3.5">City</th>
                  <th scope="col" className="px-6 py-3.5">Contact</th>
                  <th scope="col" className="px-6 py-3.5">Status</th>
                  <th scope="col" className="px-6 py-3.5">Trial / Period</th>
                  <th scope="col" className="px-6 py-3.5">Settlement</th>
                  <th scope="col" className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {schools.map((school) => {
                  const daysLeft = school.subscriptionEndDate
                    ? Math.max(
                        0,
                        Math.ceil(
                          (new Date(school.subscriptionEndDate).getTime() - Date.now()) /
                            (1000 * 60 * 60 * 24)
                        )
                      )
                    : 0;

                  const isExpired = school.subscriptionEndDate
                    ? new Date(school.subscriptionEndDate).getTime() < Date.now()
                    : false;

                  return (
                    <tr key={school.id} className="hover:bg-gray-50 transition">
                      <td className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-[#F3F2F9] text-[#46319B] flex items-center justify-center font-bold text-[18px] md:text-[16px]">
                            {school.name.charAt(0)}
                          </div>
                          <div>
                            <span className="font-semibold block">{school.name}</span>
                            <span className="text-[18px] md:text-[16px] text-[#4B4B53]">ID: #{school.id}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-[18px] md:text-[16px]">
                        {school.region ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[18px] md:text-[16px] font-medium bg-[#F3F2F9] text-[#46319B] border border-[#E1E7EC]">
                            {school.region}
                          </span>
                        ) : (
                          <span className="text-[#4B4B53]">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-[18px] md:text-[16px] text-gray-800 font-medium">
                        {school.city || '—'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-[18px] md:text-[16px] text-[#4B4B53]">
                        <div>{school.phone || 'No phone'}</div>
                        <div className="text-[#4B4B53] truncate max-w-[150px]">{school.address || '—'}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {school.subscriptionStatus === 'ACTIVE' && (
                          <Badge variant="success">ACTIVE</Badge>
                        )}
                        {school.subscriptionStatus === 'TRIAL' && (
                          <Badge variant="info">TRIAL</Badge>
                        )}
                        {school.subscriptionStatus === 'INACTIVE' && (
                          <Badge variant="neutral">INACTIVE</Badge>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-[18px] md:text-[16px]">
                        {school.subscriptionStatus === 'TRIAL' ? (
                          isExpired || daysLeft === 0 ? (
                            <Badge variant="error">Expired</Badge>
                          ) : (
                            <Badge variant={daysLeft <= 7 ? 'warning' : 'info'}>
                              {daysLeft} days left
                            </Badge>
                          )
                        ) : school.subscriptionEndDate ? (
                          <span className="text-[#4B4B53]">
                            Until {new Date(school.subscriptionEndDate).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        ) : (
                          <span className="text-[#4B4B53]">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-[18px] md:text-[16px]">
                        <Badge variant={school.settlementMethod === 'DIRECT_TO_SCHOOL' ? 'info' : 'neutral'}>
                          {school.settlementMethod === 'DIRECT_TO_SCHOOL' ? 'Direct Merchant' : 'Via SchoolPay'}
                        </Badge>
                        {school.merchantAccountRef && (
                          <span className="text-[18px] md:text-[16px] font-mono text-[#4B4B53] block mt-0.5">
                            Ref: {school.merchantAccountRef}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-[18px] md:text-[16px] space-x-3">
                        {school.subscriptionStatus === 'INACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleStartTrial(school.id)}
                            disabled={restartingSchoolId === school.id}
                            className="text-[#46319B] hover:text-[#2A1B66] font-semibold hover:underline cursor-pointer disabled:opacity-50"
                          >
                            {restartingSchoolId === school.id ? 'Starting...' : 'Restart Trial'}
                          </button>
                        )}
                        {school.subscriptionStatus === 'TRIAL' && (
                          <button
                            type="button"
                            onClick={() => handleStartTrial(school.id)}
                            disabled={restartingSchoolId === school.id}
                            className="text-[#4B4B53] hover:text-[#15151B] font-medium hover:underline cursor-pointer disabled:opacity-50"
                          >
                            Reset 30 Days
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenSettlementModal(school)}
                          className="text-[#46319B] hover:text-[#2A1B66] font-medium hover:underline cursor-pointer"
                        >
                          Settlement
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFeeSchool({ id: school.id, name: school.name });
                            setFeeSettingsModalOpen(true);
                          }}
                          className="text-[#9A3412] hover:text-[#C2410C] font-medium hover:underline cursor-pointer"
                        >
                          Platform Fee
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Create School Form */}
        <Card className="border-gray-200" padding="md">
          <h2 className="text-xl font-bold text-gray-900 mb-1">Create School</h2>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-4">Register a new institution.</p>

          <form onSubmit={createSchool} className="space-y-4">
            <Input
              label="School Name"
              placeholder="e.g. Rift Valley Academy"
              value={schoolForm.name}
              onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })}
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[18px] md:text-[16px] font-medium text-gray-800 mb-1">
                  Region
                </label>
                <select
                  value={schoolForm.region}
                  onChange={(e) => setSchoolForm({ ...schoolForm, region: e.target.value, city: '' })}
                  className="w-full bg-white border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
                >
                  <option value="">Select Region</option>
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[18px] md:text-[16px] font-medium text-[#15151B] mb-1">
                  City
                </label>
                {schoolForm.region && formCities.length > 0 ? (
                  <select
                    value={schoolForm.city}
                    onChange={(e) => setSchoolForm({ ...schoolForm, city: e.target.value })}
                    className="w-full bg-white border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
                  >
                    <option value="">Select City</option>
                    {formCities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder="e.g. Hawassa"
                    value={schoolForm.city}
                    onChange={(e) => setSchoolForm({ ...schoolForm, city: e.target.value })}
                    className="w-full bg-white border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
                  />
                )}
              </div>
            </div>
            <Input
              label="Address / Street Location"
              placeholder="e.g. Alaba, Main Street"
              value={schoolForm.address}
              onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })}
              required
            />
            <Input
              label="Contact Phone"
              placeholder="e.g. 0911000001"
              value={schoolForm.phone}
              onChange={(e) => setSchoolForm({ ...schoolForm, phone: e.target.value })}
              required
            />
            <Input
              label="Logo URL (Optional)"
              placeholder="https://..."
              value={schoolForm.logoUrl}
              onChange={(e) => setSchoolForm({ ...schoolForm, logoUrl: e.target.value })}
            />
            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={schoolLoading}
                className="w-full sm:w-auto"
              >
                Create School
              </Button>
            </div>
          </form>
        </Card>

        {/* Create Admin Form */}
        <Card className="border-gray-200" padding="md">
          <h2 className="text-xl font-bold text-gray-900 mb-1">Create School Admin</h2>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-4">Assign initial admin credentials.</p>

          <form onSubmit={createAdmin} className="space-y-4">
            <Input
              label="Admin Full Name"
              placeholder="e.g. Abebe Balcha"
              value={adminForm.name}
              onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })}
              required
            />
            <Input
              label="Phone Number (Login ID)"
              placeholder="e.g. 0911000002"
              value={adminForm.phone}
              onChange={(e) => setAdminForm({ ...adminForm, phone: e.target.value })}
              required
            />
            <Input
              label="Initial Password"
              type="password"
              placeholder="Minimum 12 characters. Expires in 24 hours."
              value={adminForm.password}
              onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
              required
            />
            <Input
              label="School ID"
              placeholder="e.g. 1"
              value={adminForm.schoolId}
              onChange={(e) => setAdminForm({ ...adminForm, schoolId: e.target.value })}
              required
            />
            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={adminLoading}
                className="w-full sm:w-auto"
              >
                Create Admin
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Settlement Edit Modal */}
      {editingSchool && (
        <Modal
          isOpen={!!editingSchool}
          onClose={() => setEditingSchool(null)}
          title={`Configure Settlement: ${editingSchool.name}`}
        >
          <form onSubmit={handleSaveSettlement} className="space-y-4">
            <div className="bg-[#F3F2F9] border border-[#E1E7EC] rounded-lg p-3 text-[18px] md:text-[16px] text-[#2A1B66]">
              <p className="font-semibold mb-1">Settlement Method</p>
              <p>
                <strong>VIA_SCHOOLPAY:</strong> Platform collects and reconciles funds.
              </p>
              <p className="mt-1">
                <strong>DIRECT_TO_SCHOOL:</strong> Settles directly into the school's merchant account.
              </p>
            </div>

            <div>
              <label className="block text-[18px] md:text-[16px] font-semibold text-[#15151B] mb-1">Settlement Method</label>
              <select
                value={editSettlementMethod}
                onChange={(e) => setEditSettlementMethod(e.target.value)}
                className="w-full bg-white border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] text-[#15151B] focus:outline-none focus:ring-2 focus:ring-[#46319B]"
              >
                <option value="VIA_SCHOOLPAY">VIA_SCHOOLPAY (Platform Aggregator)</option>
                <option value="DIRECT_TO_SCHOOL">DIRECT_TO_SCHOOL (Direct Merchant Account)</option>
              </select>
            </div>

            <Input
              label="Merchant Account Reference"
              placeholder="e.g. CBE Shortcode 1000... or Telebirr Merchant ID"
              value={editMerchantAccountRef}
              onChange={(e) => setEditMerchantAccountRef(e.target.value)}
            />

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-200">
              <Button type="button" variant="secondary" onClick={() => setEditingSchool(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={editLoading}>
                Save Settlement Configuration
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Platform Fee Settings Modal */}
      {feeSettingsModalOpen && selectedFeeSchool && (
        <SchoolFeeSettingsModal
          isOpen={feeSettingsModalOpen}
          onClose={() => {
            setFeeSettingsModalOpen(false);
            setSelectedFeeSchool(null);
          }}
          schoolId={selectedFeeSchool.id}
          schoolName={selectedFeeSchool.name}
        />
      )}
    </div>
  );
};

export default SuperAdminSchoolsPage;
