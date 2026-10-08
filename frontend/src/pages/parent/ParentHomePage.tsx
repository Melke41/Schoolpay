import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { Card, Button, Badge } from '../../components/common';

export const ParentHomePage = () => {
  const navigate = useNavigate();
  const { user, logout, linkedStudents } = useAuthStore();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="space-y-4 max-w-lg mx-auto">
      <h1 className="text-xl font-bold text-gray-900 tracking-tight">Parent Dashboard</h1>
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

      {linkedStudents && linkedStudents.length > 0 && (
        <Card className="border-gray-200" padding="md">
          <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Linked Children</h2>
          <div className="space-y-2">
            {linkedStudents.map((student) => (
              <div key={student.studentId} className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex justify-between items-center">
                <div>
                  <p className="font-semibold text-gray-900 text-sm">{student.studentName}</p>
                  <p className="text-xs text-gray-500">{student.grade} • {student.schoolName || 'School'}</p>
                </div>
                {student.hasBus && (
                  <Badge variant="info">Bus</Badge>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};

export default ParentHomePage;
