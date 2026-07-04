import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';

export const SuperAdminDashboardPage = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Super Admin Dashboard</h1>
      <div className="bg-white p-4 rounded shadow">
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
    </div>
  );
};
