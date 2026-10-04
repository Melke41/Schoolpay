import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAuthStore } from '../../store/authStore';
import { loginAdmin, loginParent } from '../../api/auth';
import { Button, Card, Input } from '../../components/common';

export const LoginPage = () => {
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const [loginType, setLoginType] = useState<'admin' | 'parent'>('admin');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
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
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <Card className="w-full max-w-md border-gray-200 shadow-md" padding="lg">
        {/* App Logo / Title */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-blue-600 rounded-xl mx-auto flex items-center justify-center text-white font-bold text-xl mb-3 shadow-sm">
            SP
          </div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">SchoolPay</h1>
          <p className="text-xs text-gray-500 mt-1">Ethiopian School Fee Management Platform</p>
        </div>

        {/* Tab Toggle */}
        <div className="flex mb-6 border-b border-gray-200">
          <button
            type="button"
            className={`flex-1 pb-3 text-sm font-semibold transition border-b-2 cursor-pointer ${
              loginType === 'admin'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
            onClick={() => {
              setLoginType('admin');
              setError('');
              reset();
            }}
            disabled={isLoading}
          >
            Admin Portal
          </button>
          <button
            type="button"
            className={`flex-1 pb-3 text-sm font-semibold transition border-b-2 cursor-pointer ${
              loginType === 'parent'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
            onClick={() => {
              setLoginType('parent');
              setError('');
              reset();
            }}
            disabled={isLoading}
          >
            Parent Portal
          </button>
        </div>

        {error && (
          <div className="mb-5 p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200 text-center font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Phone Number"
            type="text"
            {...register('phone', { required: 'Phone number is required' })}
            placeholder={loginType === 'admin' ? 'e.g. 0911000002' : 'e.g. 0911223344'}
            error={errors.phone?.message}
            disabled={isLoading}
          />

          <Input
            label={loginType === 'admin' ? 'Password' : 'PIN / Password'}
            type={loginType === 'admin' ? 'password' : 'text'}
            {...register('password', {
              required: loginType === 'admin' ? 'Password is required' : 'PIN is required',
            })}
            placeholder={loginType === 'admin' ? '••••••••' : '4-digit PIN or password'}
            error={errors.password?.message}
            disabled={isLoading}
          />

          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isLoading}
              className="w-full justify-center"
            >
              Sign In
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default LoginPage;
