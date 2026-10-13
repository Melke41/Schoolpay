import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';
import { getAllSchools } from '../../api/schools';
import { startSchoolTrial } from '../../api/subscriptions';
import type { School } from '../../types';
import { Button, Card, Input, Badge, Skeleton, validateEthiopianPhone, validateName } from '../../components/common';

export const SuperAdminSchoolsPage: React.FC = () => {
  const queryClient = useQueryClient();

  const [schoolForm, setSchoolForm] = useState({ name: '', address: '', phone: '', logoUrl: '' });
  const [adminForm, setAdminForm] = useState({ name: '', phone: '', password: '', schoolId: '' });
  const [schoolLoading, setSchoolLoading] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // Tabs: All | Active | Trial | Inactive
  const [activeTab, setActiveTab] = useState<'ALL' | 'ACTIVE' | 'TRIAL' | 'INACTIVE'>('ALL');
  const [restartingSchoolId, setRestartingSchoolId] = useState<number | null>(null);

  // Fetch all schools
  const { data: schoolsData, isLoading: isSchoolsLoading } = useQuery({
    queryKey: ['schools'],
    queryFn: getAllSchools,
  });

  const schools: School[] = schoolsData?.data || [];

  const trialSchools = schools.filter((s) => s.subscriptionStatus === 'TRIAL');
  const activeSchools = schools.filter((s) => s.subscriptionStatus === 'ACTIVE');
  const inactiveSchools = schools.filter((s) => s.subscriptionStatus === 'INACTIVE');

  const displayedSchools =
    activeTab === 'ACTIVE'
      ? activeSchools
      : activeTab === 'TRIAL'
        ? trialSchools
        : activeTab === 'INACTIVE'
          ? inactiveSchools
          : schools;

  const createSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateName(schoolForm.name);
    if (nameErr) {
      setMessage({ text: nameErr, isError: true });
      return;
    }
    if (schoolForm.phone) {
      const phoneErr = validateEthiopianPhone(schoolForm.phone);
      if (phoneErr) {
        setMessage({ text: phoneErr, isError: true });
        return;
      }
    }

    setSchoolLoading(true);
    setMessage(null);
    try {
      const resp = await apiClient.post('/api/superadmin/schools', schoolForm);
      setMessage({ text: 'School created successfully!', isError: false });
      const created = resp.data?.data;
      if (created?.id) setAdminForm((prev) => ({ ...prev, schoolId: String(created.id) }));
      setSchoolForm({ name: '', address: '', phone: '', logoUrl: '' });
      queryClient.invalidateQueries({ queryKey: ['schools'] });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setMessage({ text: errorObj?.response?.data?.message || 'Failed to create school', isError: true });
    } finally {
      setSchoolLoading(false);
    }
  };

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateName(adminForm.name);
    if (nameErr) {
      setMessage({ text: nameErr, isError: true });
      return;
    }
    const phoneErr = validateEthiopianPhone(adminForm.phone);
    if (phoneErr) {
      setMessage({ text: phoneErr, isError: true });
      return;
    }

    setAdminLoading(true);
    setMessage(null);
    try {
      await apiClient.post('/api/superadmin/admins', { ...adminForm, schoolId: Number(adminForm.schoolId) });
      setMessage({ text: 'Admin created successfully!', isError: false });
      setAdminForm({ name: '', phone: '', password: '', schoolId: '' });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setMessage({ text: errorObj?.response?.data?.message || 'Failed to create admin', isError: true });
    } finally {
      setAdminLoading(false);
    }
  };

  const handleStartTrial = async (schoolId: number) => {
    try {
      setRestartingSchoolId(schoolId);
      await startSchoolTrial(schoolId);
      queryClient.invalidateQueries({ queryKey: ['schools'] });
      setMessage({ text: 'Trial started successfully!', isError: false });
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setMessage({ text: errorObj?.response?.data?.message || 'Failed to start trial', isError: true });
    } finally {
      setRestartingSchoolId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Institutions & School Admins</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          Register new school entities, manage trials, and assign administrator credentials
        </p>
      </div>

      {message && (
        <div
          className={`p-4 rounded-xl text-sm flex items-center justify-between ${
            message.isError
              ? 'bg-rose-50 border border-rose-200 text-rose-800'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-xs font-semibold ml-4 hover:opacity-75 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Schools Directory & Trial Management Section */}
      <Card className="border-gray-200 overflow-hidden shadow-xs" padding="none">
        <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Schools Directory</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Overview of all registered schools and trial periods
            </p>
          </div>

          {/* Tabs: All | Active | Trial | Inactive */}
          <div className="flex bg-gray-100 p-1 rounded-xl text-xs font-medium text-gray-600">
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                activeTab === 'ALL' ? 'bg-white text-gray-900 shadow-xs font-semibold' : 'hover:text-gray-900'
              }`}
            >
              All ({schools.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ACTIVE')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                activeTab === 'ACTIVE' ? 'bg-white text-emerald-700 shadow-xs font-semibold' : 'hover:text-gray-900'
              }`}
            >
              Active ({activeSchools.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('TRIAL')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                activeTab === 'TRIAL' ? 'bg-white text-blue-700 shadow-xs font-semibold' : 'hover:text-gray-900'
              }`}
            >
              Trial ({trialSchools.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('INACTIVE')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                activeTab === 'INACTIVE' ? 'bg-white text-rose-700 shadow-xs font-semibold' : 'hover:text-gray-900'
              }`}
            >
              Inactive ({inactiveSchools.length})
            </button>
          </div>
        </div>

        {isSchoolsLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton variant="line" height="h-8" />
            <Skeleton variant="line" height="h-8" />
            <Skeleton variant="line" height="h-8" />
          </div>
        ) : displayedSchools.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-500">
            No schools found in this category.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-700">
              <thead className="bg-gray-50/80 border-b border-gray-200 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-6 py-3.5">School</th>
                  <th scope="col" className="px-6 py-3.5">Contact & Location</th>
                  <th scope="col" className="px-6 py-3.5">Status</th>
                  <th scope="col" className="px-6 py-3.5">Trial / Period</th>
                  <th scope="col" className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {displayedSchools.map((school) => {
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
                    <tr key={school.id} className="hover:bg-gray-50/60 transition">
                      <td className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                            {school.name.charAt(0)}
                          </div>
                          <div>
                            <span className="font-semibold block">{school.name}</span>
                            <span className="text-xs text-gray-400">ID: #{school.id}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                        <div>{school.phone || 'No phone'}</div>
                        <div className="text-gray-400">{school.address || 'Ethiopia'}</div>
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
                      <td className="px-6 py-4 whitespace-nowrap text-xs">
                        {school.subscriptionStatus === 'TRIAL' ? (
                          isExpired || daysLeft === 0 ? (
                            <Badge variant="error">Expired</Badge>
                          ) : (
                            <Badge variant={daysLeft <= 7 ? 'warning' : 'info'}>
                              {daysLeft} days left
                            </Badge>
                          )
                        ) : school.subscriptionEndDate ? (
                          <span className="text-gray-500">
                            Until {new Date(school.subscriptionEndDate).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-xs">
                        {school.subscriptionStatus === 'INACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleStartTrial(school.id)}
                            disabled={restartingSchoolId === school.id}
                            className="text-blue-600 hover:text-blue-800 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                          >
                            {restartingSchoolId === school.id ? 'Starting...' : 'Restart Trial'}
                          </button>
                        )}
                        {school.subscriptionStatus === 'TRIAL' && (
                          <button
                            type="button"
                            onClick={() => handleStartTrial(school.id)}
                            disabled={restartingSchoolId === school.id}
                            className="text-gray-500 hover:text-gray-700 font-medium hover:underline cursor-pointer disabled:opacity-50"
                          >
                            Reset 30 Days
                          </button>
                        )}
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
          <h2 className="text-lg font-bold text-gray-900 mb-1">Create School</h2>
          <p className="text-xs text-gray-500 mb-4">Register a new educational institution on the platform.</p>

          <form onSubmit={createSchool} className="space-y-4">
            <Input
              label="School Name"
              placeholder="e.g. Rift Valley Academy"
              value={schoolForm.name}
              onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })}
              required
            />
            <Input
              label="Address / Location"
              placeholder="e.g. Alaba, SNNPR"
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
          <h2 className="text-lg font-bold text-gray-900 mb-1">Create School Admin</h2>
          <p className="text-xs text-gray-500 mb-4">Assign initial login credentials for the school administrator.</p>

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
              placeholder="Minimum 8 characters"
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
    </div>
  );
};

export default SuperAdminSchoolsPage;
