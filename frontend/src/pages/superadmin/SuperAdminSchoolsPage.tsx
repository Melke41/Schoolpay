import React, { useState } from 'react';
import apiClient from '../../api/client';
import { Button, Card, Input } from '../../components/common';

export const SuperAdminSchoolsPage = () => {
  const [schoolForm, setSchoolForm] = useState({ name: '', address: '', phone: '', logoUrl: '' });
  const [adminForm, setAdminForm] = useState({ name: '', phone: '', password: '', schoolId: '' });
  const [schoolLoading, setSchoolLoading] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const createSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSchoolLoading(true);
    setMessage(null);
    try {
      const resp = await apiClient.post('/api/superadmin/schools', schoolForm);
      setMessage({ text: 'School created successfully!', isError: false });
      const created = resp.data?.data;
      if (created?.id) setAdminForm(prev => ({ ...prev, schoolId: String(created.id) }));
      setSchoolForm({ name: '', address: '', phone: '', logoUrl: '' });
    } catch (err: any) {
      setMessage({ text: err?.response?.data?.message || 'Failed to create school', isError: true });
    } finally {
      setSchoolLoading(false);
    }
  };

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoading(true);
    setMessage(null);
    try {
      await apiClient.post('/api/superadmin/admins', { ...adminForm, schoolId: Number(adminForm.schoolId) });
      setMessage({ text: 'Admin created successfully!', isError: false });
      setAdminForm({ name: '', phone: '', password: '', schoolId: '' });
    } catch (err: any) {
      setMessage({ text: err?.response?.data?.message || 'Failed to create admin', isError: true });
    } finally {
      setAdminLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Institutions & School Admins</h1>
        <p className="text-sm text-gray-500 mt-0.5">Register new school entities and assign initial administrator credentials</p>
      </div>

      {message && (
        <div
          className={`p-4 rounded-lg text-sm flex items-center justify-between ${
            message.isError
              ? 'bg-rose-50 border border-rose-200 text-rose-800'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-xs font-semibold ml-4 hover:opacity-75"
          >
            Dismiss
          </button>
        </div>
      )}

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
              onChange={e => setSchoolForm({ ...schoolForm, name: e.target.value })}
              required
            />
            <Input
              label="Address / Location"
              placeholder="e.g. Alaba, SNNPR"
              value={schoolForm.address}
              onChange={e => setSchoolForm({ ...schoolForm, address: e.target.value })}
              required
            />
            <Input
              label="Contact Phone"
              placeholder="e.g. 0911000001"
              value={schoolForm.phone}
              onChange={e => setSchoolForm({ ...schoolForm, phone: e.target.value })}
              required
            />
            <Input
              label="Logo URL (Optional)"
              placeholder="https://..."
              value={schoolForm.logoUrl}
              onChange={e => setSchoolForm({ ...schoolForm, logoUrl: e.target.value })}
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
              onChange={e => setAdminForm({ ...adminForm, name: e.target.value })}
              required
            />
            <Input
              label="Phone Number (Login ID)"
              placeholder="e.g. 0911000002"
              value={adminForm.phone}
              onChange={e => setAdminForm({ ...adminForm, phone: e.target.value })}
              required
            />
            <Input
              label="Initial Password"
              type="password"
              placeholder="Minimum 8 characters"
              value={adminForm.password}
              onChange={e => setAdminForm({ ...adminForm, password: e.target.value })}
              required
            />
            <Input
              label="School ID"
              placeholder="e.g. 1"
              value={adminForm.schoolId}
              onChange={e => setAdminForm({ ...adminForm, schoolId: e.target.value })}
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
