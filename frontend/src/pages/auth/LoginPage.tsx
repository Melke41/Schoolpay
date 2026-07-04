import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAuthStore } from '../../store/authStore';
import { loginAdmin, loginParent } from '../../api/auth';

export const LoginPage = () => {
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const [loginType, setLoginType] = useState<'admin' | 'parent'>('admin');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const { register, handleSubmit, reset } = useForm({
    defaultValues: {
      phone: '',
      password: '',
    },
  });

  const onSubmit = async (data: { phone: string; password: string }) => {
    setIsLoading(true);
    setError('');

    try {
      let response;
      if (loginType === 'admin') {
        response = await loginAdmin(data.phone, data.password);
      } else {
        response = await loginParent(data.phone, data.password);
      }

      if (response.success && response.data) {
        login(response.data);

        // Role-based redirect
        switch (response.data.role) {
          case 'SUPER_ADMIN':
            navigate('/superadmin/dashboard');
            break;
          case 'SCHOOL_ADMIN':
            navigate('/admin/dashboard');
            break;
          case 'PARENT':
            navigate('/parent/home');
            break;
          default:
            navigate('/login');
        }
      } else {
        setError(response.message || 'Login failed');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid phone or password');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="bg-white p-8 rounded-lg shadow-md w-full max-w-md">
        <h1 className="text-2xl font-bold text-center mb-6 text-blue-600">SchoolPay</h1>
        
        <div className="flex mb-6 border-b">
          <button
            type="button"
            className={`flex-1 pb-2 ${loginType === 'admin' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500'}`}
            onClick={() => {
              setLoginType('admin');
              setError('');
              reset();
            }}
            disabled={isLoading}
          >
            Admin Login
          </button>
          <button
            type="button"
            className={`flex-1 pb-2 ${loginType === 'parent' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500'}`}
            onClick={() => {
              setLoginType('parent');
              setError('');
              reset();
            }}
            disabled={isLoading}
          >
            Parent Login
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="mb-4">
            <label className="block text-gray-700 mb-2">Phone Number</label>
            <input
              type="text"
              {...register('phone', { required: 'Phone is required' })}
              className="w-full border rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
              placeholder="Enter phone number"
              disabled={isLoading}
            />
          </div>
          
          <div className="mb-6">
            <label className="block text-gray-700 mb-2">
              {loginType === 'admin' ? 'Password' : 'PIN'}
            </label>
            <input
              type={loginType === 'admin' ? 'password' : 'text'}
              {...register('password', { required: loginType === 'admin' ? 'Password is required' : 'PIN is required' })}
              className="w-full border rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
              placeholder={loginType === 'admin' ? 'Enter password' : 'Enter PIN'}
              disabled={isLoading}
            />
          </div>

          {error && (
            <div className="mb-4 text-red-600 text-sm text-center">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed flex items-center justify-center"
          >
            {isLoading ? (
              <svg className="animate-spin h-5 w-5 mr-2" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            ) : (
              'Login'
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
