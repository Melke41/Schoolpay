import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { getParentProfile, updateParentName, changeParentPin } from '../../api/parent';
import type { ChangePinRequest, LinkedStudentInfo } from '../../types';
import { Card, Button, Badge, Skeleton, Toggle } from '../../components/common';
import { getNotificationPreferences, updateNotificationPreferences } from '../../api/notifications';
import type { NotificationPreferenceResponse } from '../../api/notifications';
import { useLanguage } from '../../i18n/LanguageContext';

interface PinBoxProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
}

const PinBoxes: React.FC<PinBoxProps> = ({ label, value, onChange, disabled }) => {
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

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-gray-700">{label}</label>
      <div className="flex gap-2.5">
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
            disabled={disabled}
            className="w-12 h-12 text-center text-xl font-bold rounded-lg border border-gray-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition disabled:bg-gray-100"
          />
        ))}
      </div>
    </div>
  );
};

export const ParentProfilePage = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, setUser, logout } = useAuthStore();
  const { t } = useLanguage();

  // Queries using TanStack Query v5 object syntax
  const { data: profileResponse, isLoading, isError, refetch } = useQuery({
    queryKey: ['parent-profile'],
    queryFn: getParentProfile,
  });

  const profile = profileResponse?.data;

  // Inline Name Edit State
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.name) {
      setNameInput(profile.name);
    }
  }, [profile?.name]);

  const changeNameMutation = useMutation({
    mutationFn: (name: string) => updateParentName(name),
    onSuccess: (response) => {
      queryClient.invalidateQueries({
        queryKey: ['parent-profile'],
      });
      setIsEditingName(false);
      setNameError(null);
      if (user && response.data?.name) {
        setUser({
          ...user,
          name: response.data.name,
        });
      }
    },
    onError: (err: unknown) => {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setNameError(errorObj.response?.data?.message || 'Failed to update name');
      if (profile?.name) {
        setNameInput(profile.name);
      }
    },
  });

  const handleSaveName = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameError('Name cannot be empty');
      if (profile?.name) setNameInput(profile.name);
      setIsEditingName(false);
      return;
    }
    if (trimmed === profile?.name) {
      setIsEditingName(false);
      setNameError(null);
      return;
    }
    changeNameMutation.mutate(trimmed);
  };

  const handleKeyDownName = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveName();
    } else if (e.key === 'Escape') {
      setIsEditingName(false);
      setNameError(null);
      if (profile?.name) setNameInput(profile.name);
    }
  };

  // Change PIN State
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinSuccessMessage, setPinSuccessMessage] = useState<string | null>(null);
  const [pinErrorMessage, setPinErrorMessage] = useState<string | null>(null);

  const changePinMutation = useMutation({
    mutationFn: (data: ChangePinRequest) => changeParentPin(data),
    onSuccess: () => {
      setPinSuccessMessage('PIN changed successfully!');
      setPinErrorMessage(null);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setTimeout(() => setPinSuccessMessage(null), 4000);
    },
    onError: (err: unknown) => {
      const errorObj = err as { response?: { data?: { message?: string } } };
      setPinErrorMessage(errorObj.response?.data?.message || 'Failed to change PIN');
      setPinSuccessMessage(null);
    },
  });

  const handleChangePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPinSuccessMessage(null);
    setPinErrorMessage(null);

    if (currentPin.length !== 4) {
      setPinErrorMessage('Current PIN must be 4 digits');
      return;
    }
    if (newPin.length !== 4) {
      setPinErrorMessage('New PIN must be 4 digits');
      return;
    }
    if (confirmPin.length !== 4) {
      setPinErrorMessage('Confirm PIN must be 4 digits');
      return;
    }
    if (newPin === currentPin) {
      setPinErrorMessage('New PIN must be different from current PIN');
      return;
    }
    if (newPin !== confirmPin) {
      setPinErrorMessage('New PIN and confirm PIN do not match');
      return;
    }

    changePinMutation.mutate({
      currentPin,
      newPin,
      confirmPin,
    });
  };

  // SMS Notification Preferences
  const { data: prefResponse } = useQuery({
    queryKey: ['parent-notification-preferences'],
    queryFn: getNotificationPreferences,
  });

  const [prefs, setPrefs] = useState<NotificationPreferenceResponse>({
    smsPaymentConfirmation: true,
    smsPaymentReminder: true,
    smsGeneralUpdates: true,
  });

  const [prefSaveSuccess, setPrefSaveSuccess] = useState(false);

  useEffect(() => {
    if (prefResponse?.data?.data) {
      setPrefs({
        smsPaymentConfirmation: prefResponse.data.data.smsPaymentConfirmation ?? true,
        smsPaymentReminder: prefResponse.data.data.smsPaymentReminder ?? true,
        smsGeneralUpdates: prefResponse.data.data.smsGeneralUpdates ?? true,
      });
    }
  }, [prefResponse?.data?.data]);

  const updatePrefMutation = useMutation({
    mutationFn: (newPrefs: NotificationPreferenceResponse) =>
      updateNotificationPreferences(newPrefs),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['parent-notification-preferences'] });
      setPrefSaveSuccess(true);
      setTimeout(() => setPrefSaveSuccess(false), 3000);
    },
  });

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const formatCurrency = (val: number | undefined | null) => {
    return Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-lg mx-auto py-2">
        <Skeleton variant="card" height="h-28" />
        <Skeleton variant="card" height="h-20" />
        <Skeleton variant="card" height="h-48" />
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <div className="max-w-lg mx-auto py-8 text-center space-y-4">
        <p className="text-xs text-red-600 font-medium">Could not load profile details</p>
        <Button variant="primary" size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-lg mx-auto pb-6">
      {/* Page Title */}
      <div className="pt-1">
        <h1 className="text-lg font-bold text-gray-900 tracking-tight">{t('myProfile')}</h1>
        <p className="text-xs text-gray-500">Manage your account and security settings</p>
      </div>

      {/* Profile Card */}
      <Card className="border-gray-200" padding="md">
        <div className="space-y-3">
          {/* Name with Inline Edit */}
          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-gray-400 block mb-1">
              Full Name
            </label>
            {isEditingName ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onBlur={handleSaveName}
                  onKeyDown={handleKeyDownName}
                  autoFocus
                  disabled={changeNameMutation.isPending}
                  className="w-full text-sm font-semibold text-gray-900 px-2.5 py-1.5 border border-blue-500 rounded-lg outline-none focus:ring-2 focus:ring-blue-100"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSaveName}
                  loading={changeNameMutation.isPending}
                >
                  {t('save')}
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-gray-900">{profile.name}</p>
                <button
                  type="button"
                  onClick={() => setIsEditingName(true)}
                  className="text-gray-400 hover:text-blue-600 transition p-1 cursor-pointer"
                  title="Edit name"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                    />
                  </svg>
                </button>
              </div>
            )}
            {nameError && <p className="text-[11px] text-red-600 mt-1">{nameError}</p>}
          </div>

          {/* Phone (Read-Only) */}
          <div className="pt-2 border-t border-gray-100">
            <label className="text-[11px] font-medium uppercase tracking-wider text-gray-400 block mb-0.5">
              Phone Number (Login ID)
            </label>
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-semibold text-gray-800">{profile.phone}</span>
              <Badge variant="neutral">Verified</Badge>
            </div>
            <p className="text-[10px] text-gray-400 mt-0.5">Phone number cannot be changed.</p>
          </div>
        </div>
      </Card>

      {/* Summary Stats */}
      <Card className="border-gray-200" padding="md">
        <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
          Payment Overview
        </h2>
        <div className="grid grid-cols-2 gap-3 divide-x divide-gray-100 text-center">
          <div>
            <p className="text-[11px] text-gray-400 uppercase">Total Paid All Time</p>
            <p className="text-base font-extrabold text-emerald-700 mt-0.5">
              ETB {formatCurrency(profile.totalPaidAllTime)}
            </p>
          </div>
          <div className="pl-3">
            <p className="text-[11px] text-gray-400 uppercase">Total Payments</p>
            <p className="text-base font-extrabold text-gray-900 mt-0.5">
              {profile.totalPaymentsCount}
            </p>
          </div>
        </div>
      </Card>

      {/* Linked Children List */}
      <Card className="border-gray-200" padding="md">
        <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2.5">
          Linked Children ({profile.students?.length || 0})
        </h2>
        {profile.students && profile.students.length > 0 ? (
          <div className="space-y-2">
            {profile.students.map((student: LinkedStudentInfo) => (
              <div
                key={student.studentId}
                className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex justify-between items-center"
              >
                <div>
                  <p className="font-semibold text-gray-900 text-xs">{student.studentName}</p>
                  <p className="text-[11px] text-gray-500">
                    {student.grade} · {student.schoolName || 'School'}
                  </p>
                </div>
                {student.hasBus && <Badge variant="info">Bus</Badge>}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-400 italic">No linked children found.</p>
        )}
      </Card>

      {/* Change PIN Card */}
      <Card className="border-gray-200" padding="md">
        <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
          {t('changePin')}
        </h2>
        <p className="text-xs text-gray-500 mb-4">
          Update your login PIN for securing your parent account
        </p>

        {pinSuccessMessage && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg font-medium flex items-center gap-2">
            <span>✓</span>
            <span>{pinSuccessMessage}</span>
          </div>
        )}

        {pinErrorMessage && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium">
            {pinErrorMessage}
          </div>
        )}

        <form onSubmit={handleChangePinSubmit} className="space-y-4">
          <PinBoxes
            label={t('currentPin')}
            value={currentPin}
            onChange={setCurrentPin}
            disabled={changePinMutation.isPending}
          />

          <PinBoxes
            label={t('newPin')}
            value={newPin}
            onChange={setNewPin}
            disabled={changePinMutation.isPending}
          />

          <PinBoxes
            label={t('confirmNewPin')}
            value={confirmPin}
            onChange={setConfirmPin}
            disabled={changePinMutation.isPending}
          />

          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full justify-center"
              loading={changePinMutation.isPending}
            >
              {t('save')}
            </Button>
          </div>
        </form>
      </Card>

      {/* SMS Preferences Card */}
      <Card className="border-gray-200" padding="md">
        <h2 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
          {t('smsPreferences')}
        </h2>
        <p className="text-xs text-gray-500 mb-4">
          Choose which SMS notifications you receive on your phone
        </p>

        {prefSaveSuccess && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg font-medium flex items-center gap-2">
            <span>✓</span>
            <span>SMS preferences saved successfully.</span>
          </div>
        )}

        <div className="space-y-3">
          <div className="divide-y divide-gray-100">
            <Toggle
              label={t('paymentConfirmations')}
              description="Receive SMS when your fee payment is recorded"
              checked={prefs.smsPaymentConfirmation ?? true}
              onChange={(checked) =>
                setPrefs((prev) => ({ ...prev, smsPaymentConfirmation: checked }))
              }
            />
            <Toggle
              label={t('paymentReminders')}
              description="Receive SMS reminders before or after fee due dates"
              checked={prefs.smsPaymentReminder ?? true}
              onChange={(checked) =>
                setPrefs((prev) => ({ ...prev, smsPaymentReminder: checked }))
              }
            />
            <Toggle
              label={t('generalUpdates')}
              description="Receive announcements and school update messages"
              checked={prefs.smsGeneralUpdates ?? true}
              onChange={(checked) =>
                setPrefs((prev) => ({ ...prev, smsGeneralUpdates: checked }))
              }
            />
          </div>

          <div className="pt-2">
            <Button
              type="button"
              variant="primary"
              size="md"
              className="w-full justify-center"
              loading={updatePrefMutation.isPending}
              onClick={() => updatePrefMutation.mutate(prefs)}
            >
              {t('save')}
            </Button>
          </div>
        </div>
      </Card>

      {/* Logout Card */}
      <Card className="border-gray-200" padding="md">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-gray-900">Sign Out</p>
            <p className="text-[11px] text-gray-500">Log out of this device</p>
          </div>
          <Button variant="danger" size="sm" onClick={handleLogout}>
            {t('logout')}
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default ParentProfilePage;
