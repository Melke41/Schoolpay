import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { Card, Button } from '../../components/common';

export const ParentHistoryPage = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900 tracking-tight">Payment History</h1>
      <Card className="border-gray-200" padding="md">
        <p className="text-sm mb-1.5"><strong className="text-gray-900">Name:</strong> <span className="text-gray-700">{user?.name}</span></p>
        <p className="text-sm mb-1.5"><strong className="text-gray-900">Role:</strong> <span className="text-gray-700">{user?.role}</span></p>
        <p className="text-sm mb-4"><strong className="text-gray-900">Phone:</strong> <span className="font-mono text-gray-700">{user?.phone}</span></p>
        <Button
          variant="danger"
          size="sm"
          onClick={handleLogout}
        >
          Logout
        </Button>
      </Card>
    </div>
  );
};

export default ParentHistoryPage;
