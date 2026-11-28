import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { loginAdmin, loginParent, registerParent } from '../../api/auth';
import { Button, Input, SchoolPayLogo, Badge, AnimatedCounter, InteractiveTiltCard, FileTextIcon } from '../../components/common';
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
    <div className="space-y-2">
      <label className="block text-sm font-semibold text-slate-700">{label}</label>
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
            className={`w-14 h-14 text-center text-2xl font-bold rounded-xl border-[1.5px] ${
              error
                ? 'border-red-500 ring-4 ring-red-500/10'
                : 'border-slate-300 focus:border-[#0075E1] focus:ring-4 focus:ring-electric-500/15'
            } outline-none transition-all duration-200 disabled:bg-slate-100 disabled:cursor-not-allowed`}
          />
        ))}
      </div>
      {error && <p className="text-xs text-red-600 text-center mt-1 font-medium">{error}</p>}
    </div>
  );
};

const resolveLoginType = (tabParam: string | null): 'admin' | 'parent' => {
  if (tabParam === 'parent') return 'parent';
  if (tabParam === 'admin') return 'admin';
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 'parent';
  }
  return 'admin';
};

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const login = useAuthStore((state) => state.login);
  const { t, language } = useLanguage();
  const isAmharic = language === 'am';

  const [loginType, setLoginType] = useState<'admin' | 'parent'>(() =>
    resolveLoginType(tabParam)
  );
  const [parentMode, setParentMode] = useState<'login' | 'register'>('login');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoginType(resolveLoginType(tabParam));
    if (tabParam === 'parent') {
      setParentMode('login');
    }
  }, [tabParam]);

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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-pearl">
      {/* LEFT PANEL: AUTH FORM */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white border-r border-slate-200/80">
        {/* Top Bar with Logo & Language Toggle */}
        <div className="flex items-center justify-between pb-8">
          <Link to="/" className="focus:outline-none">
            <SchoolPayLogo variant="dark" size="md" showBadge badgeText="ETHIOPIA" />
          </Link>
          <LanguageToggle />
        </div>

        {/* Center: Auth Box */}
        <div className="w-full max-w-md mx-auto my-auto py-6">
          <div className="mb-8">
            <h1 className="text-3xl font-extrabold text-navy-900 tracking-tight">
              {loginType === 'admin'
                ? isAmharic ? 'የትምህርት ቤት አስተዳደር መግቢያ' : 'School Admin Sign In'
                : isAmharic ? 'የወላጆች ፖርታል' : 'Parent Payment Portal'}
            </h1>
            <p className="text-sm text-slate-500 mt-1.5">
              {loginType === 'admin'
                ? isAmharic ? 'የተማሪዎችን ክፍያ፣ ደረሰኞችንና የሂሳብ ሪፖርት ያስተዳድሩ' : 'Manage student fees, receipts, and institutional reconciliation'
                : isAmharic ? 'የተማሪዎን የትምህርት ክፍያ በቴሌብር ወይም በባንክ ይክፈሉ' : 'Review and pay school fees via Telebirr or CBE Birr'}
            </p>
          </div>

          {/* Segmented Pill Role Switcher */}
          <div className="bg-slate-100 p-1 rounded-full flex gap-1 mb-8">
            <button
              type="button"
              className={`flex-1 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
                loginType === 'admin'
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 [@media(hover:hover)]:hover:text-slate-900'
              }`}
              onClick={() => {
                setLoginType('admin');
                resetForms();
              }}
              disabled={isLoading}
            >
              {isAmharic ? 'አስተዳዳሪ (Admin)' : 'School Admin'}
            </button>
            <button
              type="button"
              className={`flex-1 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
                loginType === 'parent'
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 [@media(hover:hover)]:hover:text-slate-900'
              }`}
              onClick={() => {
                setLoginType('parent');
                setParentMode('login');
                resetForms();
              }}
              disabled={isLoading}
            >
              {isAmharic ? 'ወላጅ (Parent)' : 'Parent Portal'}
            </button>
          </div>

          {/* Error / Rate-Limit Alert */}
          {error && (
            <div
              className={`mb-6 p-4 rounded-xl text-sm font-medium animate-in fade-in duration-200 ${
                error.includes('Too many') || error.includes('temporarily locked')
                  ? 'bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-2'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {(error.includes('Too many') || error.includes('temporarily locked')) && (
                <span className="text-lg shrink-0">⏳</span>
              )}
              <span>{error}</span>
            </div>
          )}

          {/* ADMIN LOGIN FORM */}
          {loginType === 'admin' && (
            <form onSubmit={handleAdminSubmit} className="space-y-5">
              <Input
                id="admin-phone"
                label={isAmharic ? 'የስልክ ቁጥር' : 'Phone Number'}
                type="text"
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                placeholder="09XXXXXXXX or 07XXXXXXXX"
                disabled={isLoading}
                required
              />

              <Input
                id="admin-password"
                label={isAmharic ? 'የይለፍ ቃል' : 'Password'}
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
                  variant="orange"
                  size="lg"
                  loading={isLoading}
                  className="w-full justify-center text-base font-bold shadow-btn-orange rounded-full"
                >
                  {isAmharic ? 'ግባ' : 'Sign In'}
                </Button>
              </div>

              <div className="text-center pt-4 border-t border-slate-100">
                <p className="text-sm text-slate-500">
                  {isAmharic ? 'አዲስ ትምህርት ቤት ነዎት?' : 'New school?'}{' '}
                  <button
                    type="button"
                    onClick={() => navigate('/register')}
                    className="text-[#46319B] hover:text-[#382580] font-bold hover:underline"
                  >
                    {isAmharic ? 'ትምህርት ቤትዎን ይመዝግቡ →' : 'Register your school →'}
                  </button>
                </p>
              </div>
            </form>
          )}

          {/* PARENT LOGIN FORM */}
          {loginType === 'parent' && parentMode === 'login' && (
            <form onSubmit={handleParentLoginSubmit} className="space-y-6">
              <Input
                label={t('phoneNumber')}
                type="text"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                placeholder="09XXXXXXXX or 07XXXXXXXX"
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
                  variant="orange"
                  size="lg"
                  loading={isLoading}
                  className="w-full justify-center text-base font-bold shadow-btn-orange rounded-full"
                >
                  {t('login')}
                </Button>
              </div>

              <div className="text-center pt-4 border-t border-slate-100">
                <p className="text-sm text-slate-500">
                  {isAmharic ? 'መለያ የለዎትም?' : "Don't have an account?"}{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setParentMode('register');
                      setError('');
                    }}
                    className="font-bold text-[#46319B] hover:text-[#382580] hover:underline"
                    disabled={isLoading}
                  >
                    {t('createAccount')}
                  </button>
                </p>
              </div>
            </form>
          )}

          {/* PARENT REGISTER FORM */}
          {loginType === 'parent' && parentMode === 'register' && (
            <form onSubmit={handleParentRegisterSubmit} className="space-y-5">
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
                placeholder="09XXXXXXXX or 07XXXXXXXX"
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
                  variant="orange"
                  size="lg"
                  loading={isLoading}
                  className="w-full justify-center text-base font-bold shadow-btn-orange rounded-full"
                >
                  {t('createAccount')}
                </Button>
              </div>

              <div className="text-center pt-4 border-t border-slate-100">
                <p className="text-sm text-slate-500">
                  {t('alreadyHaveAccount')}{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setParentMode('login');
                      setError('');
                    }}
                    className="font-bold text-[#46319B] hover:text-[#382580] hover:underline"
                    disabled={isLoading}
                  >
                    {t('loginHere')}
                  </button>
                </p>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="pt-8 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
          <Link to="/" className="hover:text-slate-600">
            ← {isAmharic ? 'ወደ መነሻ ገጽ ተመለስ' : 'Back to Home'}
          </Link>
          <span>100% Tenant Isolated</span>
        </div>
      </div>

      {/* RIGHT PANEL: DYNAMIC FINTECH SHOWCASE (DESKTOP) */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 bg-gradient-to-br from-[#715CC6] via-[#5C42B3] to-[#46319B] p-12 lg:p-16 text-white flex-col justify-between relative overflow-hidden">
        {/* Living Drifting Aurora Glow Orbs */}
        <div className="absolute top-1/4 right-1/4 w-[420px] h-[420px] bg-[#FF4800]/20 rounded-full blur-[90px] pointer-events-none animate-blob"></div>
        <div className="absolute bottom-1/4 left-1/4 w-[420px] h-[420px] bg-[#0092F4]/20 rounded-full blur-[100px] pointer-events-none animate-blob-delayed"></div>

        {/* Top Header Badge */}
        <div className="flex justify-end relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 border border-white/25 text-xs font-semibold text-white backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-[#20DC86] animate-pulse"></span>
            <span>256-Bit JWT & HttpOnly Cookie Protection</span>
          </div>
        </div>

        {/* Dynamic Showcase Content */}
        <div
          key={loginType}
          className="max-w-lg mx-auto relative z-10 my-auto space-y-8 animate-in fade-in slide-in-from-right-4 duration-300"
        >
          {loginType === 'admin' ? (
            <>
              <div className="space-y-4">
                <Badge variant="orange" size="md">
                  ENTERPRISE SCHOOL LEDGER
                </Badge>
                <h2 className="text-3xl xl:text-4xl font-extrabold text-white tracking-tight leading-tight">
                  Real-Time School Collections & Automated Reconciliation.
                </h2>
                <p className="text-purple-100/90 text-base leading-relaxed">
                  Track tuition and bus payments across every grade. Send instant SMS reminders via Africa's Talking, manage Ethiopian academic billing periods, and export official director reports.
                </p>
              </div>

              {/* Showcase Cards with Interactive Tilt */}
              <div className="space-y-4">
                <InteractiveTiltCard maxTilt={4}>
                  <div className="glass-card bg-white/20 border border-white/30 rounded-2xl p-4 shadow-floating text-white backdrop-blur-md">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-white">Monthly Collection Hub</span>
                      <span className="text-xs font-bold text-[#20DC86]">
                        <AnimatedCounter value={94.8} suffix="% Collected" decimals={1} />
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-bold fintech-num text-white">
                        <AnimatedCounter value={184200} prefix="ETB " decimals={2} />
                      </span>
                      <span className="text-xs text-white/80">482 Active Students</span>
                    </div>
                    <div className="w-full bg-white/25 rounded-full h-1.5 mt-3 overflow-hidden">
                      <div className="bg-gradient-to-r from-[#FF4800] via-[#DA54D8] to-[#0092F4] h-1.5 rounded-full w-[94.8%] transition-all duration-1000"></div>
                    </div>
                  </div>
                </InteractiveTiltCard>

                <InteractiveTiltCard maxTilt={4}>
                  <div className="glass-card bg-white/20 border border-white/30 rounded-2xl p-4 shadow-floating text-white flex items-center justify-between backdrop-blur-md">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-cbe text-white flex items-center justify-center font-bold text-xs shadow-xs">
                        CBE
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">CBE Birr Influx Reconciled</p>
                        <p className="text-[11px] text-white/80">Automated match via webhook</p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-[#20DC86] fintech-num">
                      <AnimatedCounter value={142500} prefix="+ ETB " decimals={0} />
                    </span>
                  </div>
                </InteractiveTiltCard>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-4">
                <Badge variant="orange" size="md">
                  FRICTIONLESS PARENT EXPERIENCE
                </Badge>
                <h2 className="text-3xl xl:text-4xl font-extrabold text-white tracking-tight leading-tight">
                  Instant School Payments for Ethiopian Parents.
                </h2>
                <p className="text-purple-100/90 text-base leading-relaxed">
                  Pay your children's tuition and transport fees directly from your phone using Telebirr or CBE Birr. Download official digital PDF receipts anytime, anywhere.
                </p>
              </div>

              {/* Parent Showcase Cards with Interactive Tilt */}
              <div className="space-y-4">
                <InteractiveTiltCard maxTilt={4}>
                  <div className="glass-card bg-white/20 border border-white/30 rounded-2xl p-4 shadow-floating text-white backdrop-blur-md">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-telebirr text-white flex items-center justify-center font-bold text-xs shadow-xs">
                        tb
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">Telebirr 1-Tap Pay</p>
                        <p className="text-[11px] text-white/80">Zero standing in bank branch queues</p>
                      </div>
                    </div>
                    <div className="bg-black/25 p-3 rounded-xl border border-white/20 flex items-center justify-between text-xs">
                      <span className="text-white font-medium">Abebe Kebede • Grade 5</span>
                      <span className="font-bold text-[#20DC86] fintech-num">ETB 450.00 PAID ✓</span>
                    </div>
                  </div>
                </InteractiveTiltCard>

                <InteractiveTiltCard maxTilt={4}>
                  <div className="glass-card bg-white/20 border border-white/30 rounded-2xl p-4 shadow-floating text-white flex items-center justify-between backdrop-blur-md">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/25 text-white flex items-center justify-center">
                        <FileTextIcon className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">Instant Official SP- Receipt</p>
                        <p className="text-[11px] text-white/80">Valid proof of school payment</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono bg-black/30 px-2.5 py-1 rounded-md text-white font-semibold">
                      SP-2017-004291
                    </span>
                  </div>
                </InteractiveTiltCard>
              </div>
            </>
          )}
        </div>

        {/* Bottom Micro Trust Indicators */}
        <div className="relative z-10 pt-8 border-t border-white/20 flex items-center justify-between text-xs text-purple-200">
          <span>Supported across all 13 Ethiopian regions</span>
          <span>© {new Date().getFullYear()} SchoolPay</span>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
