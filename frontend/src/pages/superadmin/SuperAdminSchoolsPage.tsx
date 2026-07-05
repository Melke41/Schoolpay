import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useState } from 'react';
import apiClient from '../../api/client';

export const SuperAdminSchoolsPage = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const [schoolForm, setSchoolForm] = useState({ name: '', address: '', phone: '', logoUrl: '' });
  const [adminForm, setAdminForm] = useState({ name: '', phone: '', password: '', schoolId: '' });
  const [message, setMessage] = useState<string | null>(null);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const createSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const resp = await apiClient.post('/api/superadmin/schools', schoolForm);
      setMessage('School created successfully');
      const created = resp.data?.data;
      if (created?.id) setAdminForm(prev => ({ ...prev, schoolId: String(created.id) }));
    } catch (err: any) {
      setMessage(err?.response?.data?.message || 'Failed to create school');
    }
  };

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/api/superadmin/admins', { ...adminForm, schoolId: Number(adminForm.schoolId) });
      setMessage('Admin created successfully');
    } catch (err: any) {
      setMessage(err?.response?.data?.message || 'Failed to create admin');
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Super Admin Schools</h1>
      <div className="bg-white p-4 rounded shadow mb-6">
        <p className="mb-2"><strong>Name:</strong> {user?.name}</p>
        <p className="mb-2"><strong>Role:</strong> {user?.role}</p>
        <p className="mb-4"><strong>Phone:</strong> {user?.phone}</p>
        <button
          onClick={handleLogout}
          className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700"
        >
          Logout
        </button>
      </div>

      {message && <div className="mb-4 text-green-600">{message}</div>}

      <div className="grid grid-cols-2 gap-6">
        <form onSubmit={createSchool} className="bg-white p-4 rounded shadow">
          <h2 className="font-semibold mb-3">Create School</h2>
          <input className="w-full mb-2 p-2 border" placeholder="Name" value={schoolForm.name} onChange={e => setSchoolForm({ ...schoolForm, name: e.target.value })} />
          <input className="w-full mb-2 p-2 border" placeholder="Address" value={schoolForm.address} onChange={e => setSchoolForm({ ...schoolForm, address: e.target.value })} />
          <input className="w-full mb-2 p-2 border" placeholder="Phone" value={schoolForm.phone} onChange={e => setSchoolForm({ ...schoolForm, phone: e.target.value })} />
          <input className="w-full mb-2 p-2 border" placeholder="Logo URL" value={schoolForm.logoUrl} onChange={e => setSchoolForm({ ...schoolForm, logoUrl: e.target.value })} />
          <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded">Create School</button>
        </form>

        <form onSubmit={createAdmin} className="bg-white p-4 rounded shadow">
          <h2 className="font-semibold mb-3">Create Admin</h2>
          <input className="w-full mb-2 p-2 border" placeholder="Name" value={adminForm.name} onChange={e => setAdminForm({ ...adminForm, name: e.target.value })} />
          <input className="w-full mb-2 p-2 border" placeholder="Phone" value={adminForm.phone} onChange={e => setAdminForm({ ...adminForm, phone: e.target.value })} />
          <input className="w-full mb-2 p-2 border" placeholder="Password" type="password" value={adminForm.password} onChange={e => setAdminForm({ ...adminForm, password: e.target.value })} />
          <input className="w-full mb-2 p-2 border" placeholder="School ID" value={adminForm.schoolId} onChange={e => setAdminForm({ ...adminForm, schoolId: e.target.value })} />
          <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded">Create Admin</button>
        </form>
      </div>
    </div>
  );
};
