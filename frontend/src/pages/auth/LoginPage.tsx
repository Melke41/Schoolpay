import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { loginAdmin, loginParent, registerParent } from '../../api/auth';
import { Button, Card, Input } from '../../components/common';
import { validateEthiopianPhone, validateName } from '../../components/common/Input';
import { useLanguage } from '../../i18n/LanguageContext';
import { LanguageToggle } from '../../components/parent/LanguageToggle';

interface ApiErrorResponse {
  isRateLimited?: boolean;
  message?: string;
  response?: {
    status?: number;
    data?: {
      message?: string;
    };
  };
}

interface PinInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
}

const PinInput = ({ label, value, onChange, disabled, error }: PinInputProps) => {
  const inputRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  const digits = [
    value[0] || '',
    value[1] || '',
    value[2] || '',
    value[3] || '',
  ];

  const handleChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, '');
    if (!rawVal) {
      const newDigits = [...digits];
      newDigits[index] = '';
      onChange(newDigits.join(''));
      return;
    }

    if (rawVal.length > 1) {
      const pasted = rawVal.slice(0, 4);
      onChange(pasted);
      const nextIdx = Math.min(pasted.length, 3);
      inputRefs[nextIdx]?.current?.focus();
      return;
    }

    const digit = rawVal[rawVal.length - 1];
    const newDigits = [...digits];
    newDigits[index] = digit;
    const newPin = newDigits.join('');
    onChange(newPin);

    if (index < 3) {
      inputRefs[index + 1]?.current?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs[index - 1]?.current?.focus();
      } else if (digits[index]) {
        const newDigits = [...digits];
        newDigits[index] = '';
        onChange(newDigits.join(''));
        e.preventDefault();
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (pastedData) {
      onChange(pastedData);
      const targetIdx = Math.min(pastedData.length, 3);
      inputRefs[targetIdx]?.current?.focus();
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-gray-700">{label}</label>
      <div className="flex justify-center gap-3">
        {[0, 1, 2, 3].map((i) => (
          <input
            key={i}
            ref={inputRefs[i]}
            type="password"
            inputMode="numeric"
            maxLength={1}
            value={digits[i]}
            onChange={(e) => handleChange(i, e)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            disabled={disabled}
            className={`w-14 h-14 text-center text-2xl font-bold rounded-lg border ${
              error ? 'border-red-500 ring-1 ring-red-500' : 'border-gray-300'
            } focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition disabled:bg-gray-100 disabled:cursor-not-allowed`}
          />
        ))}
      </div>
      {error && <p className="text-xs text-red-600 text-center mt-1">{error}</p>}
    </div>
  );
};

export const LoginPage = () => {
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const { t } = useLanguage();
  const [loginType, setLoginType] = useState<'admin' | 'parent'>('admin');
  const [parentMode, setParentMode] = useState<'login' | 'register'>('login');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Admin form state
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Parent login form state
  const [parentPhone, setParentPhone] = useState('');
  const [parentPin, setParentPin] = useState('');

  // Parent register form state
  const [registerName, setRegisterName] = useState('');
  const [registerPhone, setRegisterPhone] = useState('');
  const [registerPin, setRegisterPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const resetForms = () => {
    setError('');
    setAdminPhone('');
    setAdminPassword('');
    setParentPhone('');
    setParentPin('');
    setRegisterName('');
    setRegisterPhone('');
    setRegisterPin('');
    setConfirmPin('');
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPhone.trim() || !adminPassword.trim()) {
      setError('Phone number and password are required');
      return;
    }

    const phoneErr = validateEthiopianPhone(adminPhone);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await loginAdmin(adminPhone, adminPassword);
      if (response.success && response.data) {
        login(response.data);
        if (response.data.role === 'SUPER_ADMIN') {
          navigate('/superadmin/dashboard');
        } else if (response.data.role === 'SCHOOL_ADMIN') {
          navigate('/admin/dashboard');
        } else {
          navigate('/parent/home');
        }
      } else {
        setError(response.message || 'Login failed');
      }
    } catch (err: unknown) {
      const errObj = err as ApiErrorResponse;
      if (errObj.isRateLimited || errObj.response?.status === 429) {
        setError(
          'Too many login attempts. Please wait 15 minutes before trying again.'
        );
      } else {
        setError(errObj.response?.data?.message || errObj.message || 'Invalid phone or password');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleParentLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentPhone.trim()) {
      setError('Phone number is required');
      return;
    }

    const phoneErr = validateEthiopianPhone(parentPhone);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }

    if (parentPin.length !== 4) {
      setError('PIN must be exactly 4 digits');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await loginParent({
        phone: parentPhone,
        pin: parentPin,
      });

      if (response.data && response.data.success) {
        login(response.data.data);
        navigate('/parent/home');
      } else {
        setError(response.data?.message || 'Login failed');
      }
    } catch (err: unknown) {
      const errObj = err as ApiErrorResponse;
      if (errObj.isRateLimited || errObj.response?.status === 429) {
        setError(
          'Too many login attempts. Please wait 15 minutes before trying again.'
        );
      } else {
        setError(errObj.response?.data?.message || errObj.message || 'Invalid phone or PIN');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleParentRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateName(registerName);
    if (nameErr) {
      setError(nameErr);
      return;
    }

    const phoneErr = validateEthiopianPhone(registerPhone);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }

    if (registerPin.length !== 4) {
      setError('PIN must be exactly 4 digits');
      return;
    }
    if (confirmPin.length !== 4) {
      setError('Confirm PIN must be exactly 4 digits');
      return;
    }
    if (registerPin !== confirmPin) {
      setError('PIN and confirm PIN do not match');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await registerParent({
        name: registerName,
        phone: registerPhone,
        pin: registerPin,
        confirmPin: confirmPin,
      });

      if (response.data && response.data.success) {
        login(response.data.data);
        navigate('/parent/home');
      } else {
        setError(response.data?.message || 'Registration failed');
      }
    } catch (err: unknown) {
      const errObj = err as ApiErrorResponse;
      if (errObj.isRateLimited || errObj.response?.status === 429) {
        setError(
          'Too many login attempts. Please wait 15 minutes before trying again.'
        );
      } else {
        setError(errObj.response?.data?.message || errObj.message || 'Registration failed');
      }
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
              resetForms();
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
              setParentMode('login');
              resetForms();
            }}
            disabled={isLoading}
          >
            Parent Portal
          </button>
        </div>

        {/* Language toggle — shown only when parent tab is active */}
        {loginType === 'parent' && (
          <div className="flex justify-end mb-4">
            <LanguageToggle />
          </div>
        )}

        {error && (
          <div
            className={`mb-5 p-3 rounded-lg text-sm text-center font-medium ${
              error.includes('Too many') || error.includes('temporarily locked')
                ? 'bg-orange-50 text-orange-700 border border-orange-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {(error.includes('Too many') || error.includes('temporarily locked')) && '⏳ '}
            {error}
          </div>
        )}

        {/* Admin Form */}
        {loginType === 'admin' && (
          <form onSubmit={handleAdminSubmit} className="space-y-4">
            <Input
              id="admin-phone"
              label="Phone Number"
              type="text"
              value={adminPhone}
              onChange={(e) => setAdminPhone(e.target.value)}
              placeholder="e.g. 0911000002"
              disabled={isLoading}
              required
            />

            <Input
              id="admin-password"
              label="Password"
              type="password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="••••••••"
              disabled={isLoading}
              required
            />

            <div className="pt-2">
              <Button
                id="admin-submit-btn"
                type="submit"
                variant="primary"
                size="lg"
                loading={isLoading}
                className="w-full justify-center"
              >
                Sign In
              </Button>
            </div>

            <div className="text-center mt-4">
              <p className="text-sm text-gray-500">
                New school?{' '}
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="text-blue-600 hover:text-blue-800 font-medium"
                >
                  Register your school →
                </button>
              </p>
            </div>
          </form>
        )}

        {/* Parent Portal: Login Form */}
        {loginType === 'parent' && parentMode === 'login' && (
          <form onSubmit={handleParentLoginSubmit} className="space-y-5">
            <Input
              label={t('phoneNumber')}
              type="text"
              value={parentPhone}
              onChange={(e) => setParentPhone(e.target.value)}
              placeholder="e.g. 0911111111"
              disabled={isLoading}
              required
            />

            <PinInput
              label={t('pin')}
              value={parentPin}
              onChange={setParentPin}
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
                {t('login')}
              </Button>
            </div>

            <div className="text-center pt-2">
              <p className="text-sm text-gray-600">
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setParentMode('register');
                    setError('');
                  }}
                  className="font-medium text-blue-600 hover:text-blue-500 underline"
                  disabled={isLoading}
                >
                  {t('createAccount')}
                </button>
              </p>
            </div>
          </form>
        )}

        {/* Parent Portal: Register Form */}
        {loginType === 'parent' && parentMode === 'register' && (
          <form onSubmit={handleParentRegisterSubmit} className="space-y-4">
            <Input
              label={t('parentName')}
              type="text"
              value={registerName}
              onChange={(e) => setRegisterName(e.target.value)}
              placeholder="e.g. Kebede Alemu"
              disabled={isLoading}
              required
            />

            <Input
              label={t('phoneNumber')}
              type="text"
              value={registerPhone}
              onChange={(e) => setRegisterPhone(e.target.value)}
              placeholder="e.g. 0911111111"
              disabled={isLoading}
              required
            />

            <PinInput
              label={t('pin')}
              value={registerPin}
              onChange={setRegisterPin}
              disabled={isLoading}
            />

            <PinInput
              label={t('confirmPin')}
              value={confirmPin}
              onChange={setConfirmPin}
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
                {t('createAccount')}
              </Button>
            </div>

            <div className="text-center pt-2">
              <p className="text-sm text-gray-600">
                {t('alreadyHaveAccount')}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setParentMode('login');
                    setError('');
                  }}
                  className="font-medium text-blue-600 hover:text-blue-500 underline"
                  disabled={isLoading}
                >
                  {t('loginHere')}
                </button>
              </p>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
};

export default LoginPage;
