import './login.css';
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { loginAdmin, loginParent, registerParent } from '../../api/auth';
import { Button, Input, SchoolPayLogo, AnimatedCounter, InteractiveTiltCard, FileTextIcon } from '../../components/common';
import { validateEthiopianPhone, validateName } from '../../components/common/validation';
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
      <label className="block text-[18px] md:text-[16px] font-semibold text-[#15151B]">{label}</label>
      <div className="grid grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <input
            key={i}
            aria-label={`${label} ${i + 1}`}
            ref={inputRefs[i]}
            type="password"
            inputMode="numeric"
            maxLength={1}
            value={digits[i]}
            onChange={(e) => handleChange(i, e)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            disabled={disabled}
            className={`w-full min-w-0 h-14 text-center text-2xl font-bold rounded-xl border-[1.5px] ${
              error
                ? 'border-[#C2410C] ring-4 ring-[#C2410C]/10'
                : 'border-[#E1E7EC] focus:border-[#46319B] focus:ring-4 focus:ring-[#46319B]/15'
            } outline-none transition-all duration-200 disabled:bg-[#F4F6F8] disabled:cursor-not-allowed`}
          />
        ))}
      </div>
      {error && <p className="text-[18px] md:text-[16px] text-[#9A3412] text-center mt-1 font-medium">{error}</p>}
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
  const [searchParams, setSearchParams] = useSearchParams();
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
  const [recovering,setRecovering] = useState(false);
  const [backup,setBackup] = useState('');
  const [replacement,setReplacement] = useState('');
  const [factor,setFactor] = useState('');
  const [challenge,setChallenge] = useState<string>();
  const [recovery,setRecovery] = useState<import('../../types').AuthResponse>();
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
    setRecovering(false); setBackup(''); setReplacement(''); setChallenge(undefined); setFactor('');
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

  if (recovery) return (
    <main className="max-w-lg mx-auto my-16 p-6 space-y-5 bg-white rounded-2xl">
      <h1 className="text-2xl font-bold">Save your recovery codes</h1>
      <p>Keep these offline. Each works once with your password. You will only see them here.</p>
      <pre className="text-sm whitespace-pre-wrap break-all">{recovery.recoveryCodes?.join('\n')}</pre>
      <button className="px-5 py-3 rounded-full bg-orange-800 text-white" onClick={()=>{
        login(recovery);
        navigate(recovery.role==='SUPER_ADMIN'?'/superadmin/dashboard':'/admin/dashboard');
      }}>I saved my codes</button>
    </main>
  );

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
      const response = recovering ? await loginAdmin(adminPhone,adminPassword,factor,undefined,backup.trim())
        : challenge || replacement ? await loginAdmin(adminPhone,adminPassword,factor,replacement || undefined)
        : await loginAdmin(adminPhone, adminPassword);
      if (response.success && response.data) {
        if (response.data.mfaStep) {
          setChallenge(response.data.setupKey || response.data.mfaStep);
          setFactor('');
          return;
        }
        if (response.data.recoveryCodes?.length) {
          setRecovery(response.data);
          setAdminPassword('');
          setChallenge(undefined);
          setFactor('');
          return;
        }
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
        ...(recovering ? {recoveryCode:backup.trim()} : {}),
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
    <div className="signin">
      {/* LEFT PANEL: AUTH FORM */}
      <div className="signin-body">
        {/* Top Bar with Logo & Language Toggle */}
        <div className="flex items-center justify-between">
          <Link to="/" className="focus:outline-none">
            <SchoolPayLogo variant="dark" size="sm" />
          </Link>
          <LanguageToggle />
        </div>

        {/* Center: Auth Box */}
        <div className="signin-form">
          <div className="mb-8">
            <h1 className="text-3xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B] tracking-tight">
              {loginType === 'admin'
                ? isAmharic ? 'የትምህርት ቤት አስተዳደር መግቢያ' : 'School admin sign in'
                : parentMode === 'register' ? t('createAccount') : isAmharic ? 'የወላጆች ፖርታል' : 'Parent portal'}
            </h1>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1.5">
              {loginType === 'admin'
                ? isAmharic ? 'የተማሪዎችን ክፍያ፣ ደረሰኞችንና የሂሳብ ሪፖርት ያስተዳድሩ' : 'Manage fees, payments and school records.'
                : isAmharic ? 'የተማሪዎን የትምህርት ክፍያ በቀላሉ ይክፈሉ' : 'View school fees, pay and find receipts.'}
            </p>
          </div>

          {/* Segmented Pill Role Switcher */}
          <div className="role-switch">
            <button
              type="button"
              className={`flex-1 py-2.5 rounded-full text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] transition-[background-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
                loginType === 'admin'
                  ? 'bg-white text-[#15151B] shadow-sm'
                  : 'text-[#4B4B53] [@media(hover:hover)]:hover:text-[#15151B]'
              }`}
              onClick={() => {
                setSearchParams({ tab: 'admin' }, { replace: true });
                setLoginType('admin');
                resetForms();
              }}
              aria-pressed={loginType === 'admin'}
              disabled={isLoading}
            >
              {isAmharic ? 'አስተዳዳሪ (Admin)' : 'School Admin'}
            </button>
            <button
              type="button"
              className={`flex-1 py-2.5 rounded-full text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] transition-[background-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
                loginType === 'parent'
                  ? 'bg-white text-[#15151B] shadow-sm'
                  : 'text-[#4B4B53] [@media(hover:hover)]:hover:text-[#15151B]'
              }`}
              onClick={() => {
                setChallenge(undefined); setFactor(''); setAdminPassword('');
                setSearchParams({ tab: 'parent' }, { replace: true });
                setLoginType('parent');
                setParentMode('login');
                resetForms();
              }}
              aria-pressed={loginType === 'parent'}
              disabled={isLoading}
            >
              {isAmharic ? 'ወላጅ (Parent)' : 'Parent Portal'}
            </button>
          </div>

          {/* Error / Rate-Limit Alert */}
          {error && (
            <div
              className={`mb-6 p-4 rounded-xl text-[18px] md:text-[16px] font-medium animate-in fade-in duration-200 ${
                error.includes('Too many') || error.includes('temporarily locked')
                  ? 'bg-[#FFF0EB] text-[#9A3412] border border-[#C2410C]/30 flex items-center gap-2'
                  : 'bg-[#FFF0EB] text-[#9A3412] border border-[#C2410C]/30'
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
                type="tel" autoComplete="username"
                value={adminPhone}
                onChange={(e) => { setChallenge(undefined); setReplacement(''); setFactor(""); setAdminPhone(e.target.value); }}
                placeholder="09XXXXXXXX or 07XXXXXXXX"
                disabled={isLoading}
                required
              />

              <Input
                id="admin-password"
                label={recovering ? 'New password (12+ characters)' : isAmharic ? 'የይለፍ ቃል' : 'Password'}
                type="password"
                value={adminPassword}
                onChange={(e) => { setChallenge(undefined); setReplacement(''); setFactor(""); setAdminPassword(e.target.value); }}
                placeholder="••••••••"
                disabled={isLoading}
                required
              />

              {(challenge==='PASSWORD' || replacement) && <label className="block">Replace your temporary password (12+ characters)
                <input required minLength={12} autoComplete="new-password" type="password" value={replacement}
                  onChange={e=>setReplacement(e.target.value)} className="w-full border rounded-lg p-3"/></label>}
              {recovering && <>
                <label className="block">Unused recovery code<input type="password" required autoComplete="off" value={backup}
                  onChange={e=>setBackup(e.target.value)} className="w-full border rounded-lg p-3"/></label>
                <label className="block">Authenticator code<input required autoComplete="one-time-code" pattern="[0-9]{6}" value={factor}
                  onChange={e=>setFactor(e.target.value)} className="w-full border rounded-lg p-3"/></label>
                <p>This will replace your password and recovery codes and end your other sessions.</p>
              </>}
              <button type="button" className="recovery-link" onClick={()=>{resetForms();setRecovering(!recovering);}}>
                {recovering ? (isAmharic ? 'ወደ መግቢያ ተመለስ' : 'Back to sign in') : (isAmharic ? 'የይለፍ ቃል ረሱ?' : 'Forgot password?')}</button>
              {challenge && challenge!=='PASSWORD' && <section className="space-y-3 rounded-xl bg-slate-50 p-4">
                {challenge!=='VERIFY' && <p>Add this key to your authenticator app using time-based codes within ten minutes.
                  <code className="block break-all font-bold select-all">{challenge}</code></p>}
                <label>Authenticator code{challenge==='VERIFY' && ' or recovery code'}
                  <input required className="block w-full border rounded-lg p-3" autoComplete="one-time-code"
                    value={factor} onChange={e=>setFactor(e.target.value)} maxLength={40} />
                </label>
                <button type="button" onClick={()=>{setChallenge(undefined); setReplacement(''); setFactor('');}}>Start over</button>
              </section>}
              <div className="pt-2">
                <Button
                  id="admin-submit-btn"
                  type="submit"
                  variant="orange"
                  size="lg"
                  loading={isLoading}
                  className="w-full justify-center bg-[#C2410C] hover:bg-[#9A2B00] text-white text-[18px] md:text-[16px] font-bold shadow-btn-orange rounded-full"
                >
                  {isAmharic ? 'ግባ' : 'Sign In'}
                </Button>
              </div>

              <div className="text-center pt-4 border-t border-slate-100">
                <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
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
                type="tel" autoComplete="username"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                placeholder="09XXXXXXXX or 07XXXXXXXX"
                disabled={isLoading}
                required
              />

              {recovering && <label className="block">Offline recovery code<input required type="password" autoComplete="off" value={backup}
                onChange={e=>setBackup(e.target.value)} className="w-full border rounded-lg p-3"/></label>}
              <PinInput
                label={recovering?'New PIN':t('pin')}
                value={parentPin}
                onChange={setParentPin}
                disabled={isLoading}
              />
              <button type="button" className="recovery-link" onClick={()=>{resetForms();setRecovering(!recovering);}}>
                {recovering ? (isAmharic ? 'ወደ መግቢያ ተመለስ' : 'Back to sign in') : (isAmharic ? 'ፒን ረሱ?' : 'Forgot PIN?')}</button>


              <div className="pt-2">
                <Button
                  type="submit"
                  variant="orange"
                  size="lg"
                  loading={isLoading}
                  className="w-full justify-center bg-[#C2410C] hover:bg-[#9A2B00] text-white text-[18px] md:text-[16px] font-bold shadow-btn-orange rounded-full"
                >
                  {t('login')}
                </Button>
              </div>

              <div className="text-center pt-4 border-t border-slate-100">
                <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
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
                  className="w-full justify-center bg-[#C2410C] hover:bg-[#9A2B00] text-white text-[18px] md:text-[16px] font-bold shadow-btn-orange rounded-full"
                >
                  {t('createAccount')}
                </Button>
              </div>

              <div className="text-center pt-4 border-t border-slate-100">
                <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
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
        <div className="signin-footer">
          <Link to="/" className="hover:text-[#15151B]">
            ← {isAmharic ? 'ወደ መነሻ ገጽ ተመለስ' : 'Back to Home'}
          </Link>

        </div>
      </div>

      <div className="hidden lg:flex bg-gradient-to-br from-[#46319B] via-[#382580] to-[#2A1B66] p-12 lg:p-16 text-white flex-col justify-between relative overflow-hidden">
        {/* Living Drifting Aurora Glow Orbs */}
        <div className="absolute top-1/4 right-1/4 w-[420px] h-[420px] bg-[#C2410C]/20 rounded-full blur-[90px] pointer-events-none animate-blob"></div>
        <div className="absolute bottom-1/4 left-1/4 w-[420px] h-[420px] bg-[#F3F2F9]/15 rounded-full blur-[100px] pointer-events-none animate-blob-delayed"></div>

        {/* Top Header Badge */}
        <div className="flex justify-end relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#2A1B66] border border-white/25 text-[18px] md:text-[16px] font-semibold text-white">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FFF0EB] animate-pulse"></span>
            <span>Sample data</span>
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
                <span className="inline-block px-3.5 py-1 rounded-full bg-[#2A1B66] text-white font-bold text-[18px] md:text-[16px]">
                  ENTERPRISE SCHOOL LEDGER
                </span>
                <h2 className="text-3xl xl:text-4xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-white tracking-tight leading-tight">
                  Real-Time School Collections & Automated Reconciliation.
                </h2>
                <p className="text-[#F3F2F9] text-[18px] md:text-[16px] leading-relaxed">
                  Track tuition and bus payments across every grade, send instant SMS reminders, and export official director reports.
                </p>
              </div>

              {/* Showcase Cards with Interactive Tilt */}
              <div className="space-y-4">
                <InteractiveTiltCard maxTilt={4}>
                  <div className="bg-[#2A1B66] border border-white/25 rounded-2xl p-5 shadow-floating text-white">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[18px] md:text-[16px] font-bold text-white">Monthly Collection Hub</span>
                      <span className="text-[18px] md:text-[16px] font-bold text-[#FFF0EB]">
                        <AnimatedCounter value={94.8} suffix="% Collected" decimals={1} />
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-bold fintech-num text-white">
                        482 Active Students
                      </span>
                      <span className="text-[18px] md:text-[16px] text-white">Automated Ledger</span>
                    </div>
                  </div>
                </InteractiveTiltCard>

                <InteractiveTiltCard maxTilt={4}>
                  <div className="bg-[#2A1B66] border border-white/25 rounded-2xl p-5 shadow-floating text-white flex items-center justify-between">
                    <div>
                      <p className="text-[18px] md:text-[16px] font-bold text-white">Digital Settlement Reconciled</p>
                      <p className="text-[18px] md:text-[16px] text-white">Automated match via webhook</p>
                    </div>
                    <span className="text-[18px] md:text-[16px] font-bold text-[#FFF0EB] fintech-num">
                      Example
                    </span>
                  </div>
                </InteractiveTiltCard>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-4">
                <span className="inline-block px-3.5 py-1 rounded-full bg-[#2A1B66] text-white font-bold text-[18px] md:text-[16px]">
                  FRICTIONLESS PARENT EXPERIENCE
                </span>
                <h2 className="text-3xl xl:text-4xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-white tracking-tight leading-tight">
                  School fees for Ethiopian families.
                </h2>
                <p className="text-[#F3F2F9] text-[18px] md:text-[16px] leading-relaxed">
                  Pay your children's tuition and transport fees directly from your phone and download official digital receipts anytime.
                </p>
              </div>

              {/* Parent Showcase Cards with Interactive Tilt */}
              <div className="space-y-4">
                <InteractiveTiltCard maxTilt={4}>
                  <div className="bg-[#2A1B66] border border-white/25 rounded-2xl p-5 shadow-floating text-white space-y-3">
                    <p className="text-[18px] md:text-[16px] font-bold text-white">Digital fee checkout</p>
                    <div className="bg-[#15151B]/40 p-3.5 rounded-xl border border-white/20 flex items-center justify-between text-[18px] md:text-[16px]">
                      <span className="text-white font-medium">Abebe Kebede • Grade 5</span>
                      <span className="font-bold text-[#FFF0EB] fintech-num">PAID ✓</span>
                    </div>
                  </div>
                </InteractiveTiltCard>

                <InteractiveTiltCard maxTilt={4}>
                  <div className="bg-[#2A1B66] border border-white/25 rounded-2xl p-5 shadow-floating text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#382580] text-white flex items-center justify-center">
                        <FileTextIcon className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <p className="text-[18px] md:text-[16px] font-bold text-white">Digital receipt</p>
                        <p className="text-[18px] md:text-[16px] text-white">Valid proof of payment</p>
                      </div>
                    </div>
                    <span className="text-[18px] md:text-[16px] font-mono bg-black/30 px-3 py-1 rounded-md text-white font-semibold">
                      SP-2017-004291
                    </span>
                  </div>
                </InteractiveTiltCard>
              </div>
            </>
          )}
        </div>

        {/* Bottom Micro Trust Indicators */}
        <div className="relative z-10 pt-8 border-t border-white/20 flex items-center justify-between text-[18px] md:text-[16px] text-white">
          <span>School fees and receipts</span>
          <span>© {new Date().getFullYear()} SchoolPay</span>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
