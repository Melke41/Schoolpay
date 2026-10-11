import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { getProfile, updateName, changePassword } from '../../api/profile';
import type { ChangePasswordRequest } from '../../api/profile';
import { getCurrentSubscription } from '../../api/subscriptions';
import { getNotificationPreferences, updateNotificationPreferences } from '../../api/notifications';
import type { NotificationPreferenceResponse } from '../../api/notifications';
import { useAuthStore } from '../../store/authStore';
import { Button, Badge, Card, Skeleton, QueryError, Toggle } from '../../components/common';

export const AdminProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, setUser } = useAuthStore();

  // Queries
  const { data: profileResponse, isLoading, error: profileError, refetch } = useQuery({
    queryKey: ['admin-profile'],
    queryFn: getProfile,
  });

  const profile = profileResponse?.data?.data;

  const { data: subResponse } = useQuery({
    queryKey: ['current-subscription'],
    queryFn: getCurrentSubscription,
    enabled: !!profile?.schoolName,
  });

  const currentSub = subResponse?.data?.data;

  // Notification Preferences
  const { data: prefResponse } = useQuery({
    queryKey: ['admin-notification-preferences'],
    queryFn: getNotificationPreferences,
  });

  const [prefs, setPrefs] = useState<NotificationPreferenceResponse>({
    notifyPaymentReceived: true,
    notifyStudentAdded: true,
    notifyReminderSent: true,
    notifySubscriptionExpiring: true,
  });

  useEffect(() => {
    if (prefResponse?.data?.data) {
      setPrefs({
        notifyPaymentReceived: prefResponse.data.data.notifyPaymentReceived ?? true,
        notifyStudentAdded: prefResponse.data.data.notifyStudentAdded ?? true,
        notifyReminderSent: prefResponse.data.data.notifyReminderSent ?? true,
        notifySubscriptionExpiring: prefResponse.data.data.notifySubscriptionExpiring ?? true,
      });
    }
  }, [prefResponse?.data?.data]);

  const [prefSaveSuccess, setPrefSaveSuccess] = useState(false);

  const updatePrefMutation = useMutation({
    mutationFn: (newPrefs: NotificationPreferenceResponse) =>
      updateNotificationPreferences(newPrefs),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-notification-preferences'] });
      setPrefSaveSuccess(true);
      setTimeout(() => setPrefSaveSuccess(false), 3000);
    },
  });

  // Inline Name Edit State
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.name) {
      setNameInput(profile.name);
    }
  }, [profile?.name]);

  const updateNameMutation = useMutation({
    mutationFn: updateName,
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['admin-profile'] });
      setIsEditingName(false);
      setNameError(null);
      if (user) {
        setUser({ ...user, name: response.data.data.name });
      }
    },
    onError: (err: any) => {
      setNameError(err.response?.data?.message || 'Failed to update name');
      // Revert name input back to original profile name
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
    updateNameMutation.mutate({ name: trimmed });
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

  // Change Password Form
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [passwordSuccessMessage, setPasswordSuccessMessage] = useState<string | null>(null);
  const [passwordErrorMessage, setPasswordErrorMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordRequest>({
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const watchNewPassword = watch('newPassword') || '';

  // Password strength calculation (client-side only)
  const passwordStrength = useMemo(() => {
    if (!watchNewPassword) return null;
    if (watchNewPassword.length < 8) {
      return { label: 'Weak', color: 'bg-rose-500', textColor: 'text-rose-600', percent: '33%' };
    }
    const hasNumber = /\d/.test(watchNewPassword);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(watchNewPassword);

    if (hasNumber && hasSpecial) {
      return { label: 'Strong', color: 'bg-emerald-500', textColor: 'text-emerald-600', percent: '100%' };
    }
    return { label: 'Medium', color: 'bg-amber-500', textColor: 'text-amber-600', percent: '66%' };
  }, [watchNewPassword]);

  const changePasswordMutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      setPasswordSuccessMessage('Password changed successfully');
      setPasswordErrorMessage(null);
      reset({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
    },
    onError: (err: any) => {
      setPasswordSuccessMessage(null);
      const msg = err.response?.data?.message || 'Failed to change password. Please check your credentials.';
      setPasswordErrorMessage(msg);
    },
  });

  const onSubmitPassword = (data: ChangePasswordRequest) => {
    setPasswordSuccessMessage(null);
    setPasswordErrorMessage(null);
    changePasswordMutation.mutate(data);
  };

  // Avatar Initials
  const avatarInitials = useMemo(() => {
    const displayName = profile?.name || user?.name || '';
    if (!displayName) return 'A';
    const parts = displayName.trim().split(/\s+/);
    if (parts.length === 1) {
      return parts[0].substring(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }, [profile?.name, user?.name]);

  // Formatted date
  const memberSince = useMemo(() => {
    if (!profile?.createdAt) return 'Recent';
    try {
      const d = new Date(profile.createdAt);
      return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    } catch {
      return 'Recent';
    }
  }, [profile?.createdAt]);

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return dateStr || '-';
    }
  };

  if (profileError) {
    return (
      <div className="max-w-4xl mx-auto py-6">
        <QueryError
          message="Failed to load admin profile information. Please check your connection."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Admin Profile & Security</h1>
        <p className="text-sm text-gray-500 mt-1">
          Manage your personal account details, view institution information, and update your password.
        </p>
      </div>

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Skeleton: Avatar circle + 3 gray lines */}
          <Card className="lg:col-span-5 border-gray-200" padding="md">
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-gray-200 animate-pulse" />
              <div className="space-y-2 w-full max-w-xs">
                <Skeleton variant="line" height="h-6" />
                <Skeleton variant="line" height="h-4" />
                <Skeleton variant="line" height="h-4" />
              </div>
            </div>
            <hr className="border-gray-200 my-6" />
            <div className="space-y-3">
              <Skeleton variant="line" height="h-4" />
              <Skeleton variant="line" height="h-4" />
            </div>
          </Card>

          {/* Right Skeleton: 3 input placeholders */}
          <Card className="lg:col-span-7 border-gray-200" padding="md">
            <div className="space-y-5">
              <Skeleton variant="line" height="h-6" className="w-1/3 mb-4" />
              <div>
                <Skeleton variant="line" height="h-4" className="w-24 mb-1" />
                <Skeleton variant="line" height="h-10" />
              </div>
              <div>
                <Skeleton variant="line" height="h-4" className="w-24 mb-1" />
                <Skeleton variant="line" height="h-10" />
              </div>
              <div>
                <Skeleton variant="line" height="h-4" className="w-32 mb-1" />
                <Skeleton variant="line" height="h-10" />
              </div>
              <Skeleton variant="line" height="h-10" className="w-36 mt-4" />
            </div>
          </Card>
        </div>
      ) : profile && (
        /* Main Two-Column Layout */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Section — Profile Info Card */}
          <Card className="lg:col-span-5 border-gray-200 space-y-6" padding="md">
            <div className="flex flex-col items-center text-center">
              {/* Avatar 64px */}
              <div className="w-16 h-16 rounded-full bg-blue-600 text-white font-bold text-xl flex items-center justify-center shadow-xs">
                {avatarInitials}
              </div>

              {/* Admin Name with Inline Edit */}
              <div className="mt-4 flex items-center justify-center gap-2 w-full">
                {isEditingName ? (
                  <div className="flex items-center gap-2 w-full max-w-xs">
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      onBlur={handleSaveName}
                      onKeyDown={handleKeyDownName}
                      disabled={updateNameMutation.isPending}
                      autoFocus
                      className="w-full text-center text-lg font-bold text-gray-900 border border-blue-500 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {updateNameMutation.isPending && (
                      <span className="text-xs text-blue-600 animate-pulse">Saving...</span>
                    )}
                  </div>
                ) : (
                  <div
                    className="group flex items-center gap-2 cursor-pointer hover:bg-gray-50 px-2 py-1 rounded transition"
                    onClick={() => setIsEditingName(true)}
                    title="Click to edit name"
                  >
                    <h2 className="text-xl font-bold text-gray-900">{profile.name}</h2>
                    <button
                      type="button"
                      className="text-gray-400 group-hover:text-blue-600 transition"
                      aria-label="Edit name"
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
              </div>

              {nameError && (
                <p className="text-xs text-rose-600 mt-1">{nameError}</p>
              )}

              {/* Role Badge */}
              <div className="mt-2">
                <Badge variant={profile.role === 'SUPER_ADMIN' ? 'warning' : 'info'}>
                  {profile.role}
                </Badge>
              </div>

              {/* Phone (Uneditable) */}
              <div className="mt-3 text-sm text-gray-600 flex items-center gap-1.5">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                  />
                </svg>
                <span className="font-mono font-medium">{profile.phone}</span>
                <span className="text-xs text-gray-400 font-normal">(Login Identifier)</span>
              </div>
            </div>

            <hr className="border-gray-200" />

            {/* School Section */}
            {profile.schoolName ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    School Information
                  </span>
                  {profile.subscriptionStatus === 'ACTIVE' && (
                    <Badge variant="success">ACTIVE</Badge>
                  )}
                  {profile.subscriptionStatus === 'TRIAL' && (
                    <Badge variant="warning">TRIAL</Badge>
                  )}
                  {profile.subscriptionStatus === 'INACTIVE' && (
                    <Badge variant="error">INACTIVE</Badge>
                  )}
                </div>

                <div>
                  <h3 className="text-base font-semibold text-gray-900">{profile.schoolName}</h3>
                  {profile.schoolAddress && (
                    <p className="text-sm text-gray-500 mt-0.5">{profile.schoolAddress}</p>
                  )}
                  {profile.schoolPhone && (
                    <p className="text-xs text-gray-400 mt-1">Contact: {profile.schoolPhone}</p>
                  )}
                </div>

                {/* Subscription Status Card */}
                {currentSub && (
                  <div className="bg-gradient-to-br from-gray-50 to-blue-50/40 rounded-xl p-3.5 border border-blue-100/70 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-blue-900">
                        Subscription Status
                      </span>
                      {currentSub.status === 'PAID' && (
                        <Badge variant="success">✓ Active</Badge>
                      )}
                      {currentSub.status === 'UNPAID' && profile.subscriptionStatus === 'TRIAL' && (
                        <Badge variant="info">TRIAL</Badge>
                      )}
                      {currentSub.status === 'UNPAID' && profile.subscriptionStatus !== 'TRIAL' && (
                        <Badge variant="warning">UNPAID</Badge>
                      )}
                      {currentSub.status === 'OVERDUE' && (
                        <Badge variant="error">⚠ Overdue</Badge>
                      )}
                    </div>

                    {currentSub.status === 'OVERDUE' ? (
                      <div className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-100">
                        <p className="font-semibold">Subscription Overdue</p>
                        <p className="mt-0.5">Please contact SchoolPay support to renew your subscription.</p>
                      </div>
                    ) : (
                      <div className="text-xs space-y-1.5 text-gray-600">
                        {currentSub.dueDate && (
                          <div className="flex justify-between">
                            <span>Valid until:</span>
                            <span className="font-semibold text-gray-800">
                              {formatDate(currentSub.dueDate)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span>Current Month:</span>
                          <span className="font-semibold text-gray-800">
                            ETB {currentSub.amount?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex justify-between items-center pt-1 border-t border-gray-200/50">
                          <span>Status:</span>
                          <span className={`font-semibold ${currentSub.status === 'PAID' ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {currentSub.status === 'PAID' ? 'PAID ✓' : currentSub.status}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2 mt-3">
                      {(currentSub.status === 'UNPAID' || currentSub.status === 'OVERDUE') && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/admin/subscription/pay?subscriptionId=${currentSub.id}`)
                          }
                          className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition cursor-pointer"
                        >
                          Pay ETB {currentSub.amount?.toLocaleString()} Now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate('/admin/subscription/history')}
                        className="flex-1 py-2 border border-gray-200 text-gray-600 hover:text-gray-800 hover:border-gray-300 rounded-lg text-sm transition cursor-pointer"
                      >
                        View History
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-sm text-gray-500 bg-gray-50 p-3 rounded-lg text-center">
                Super Admin Account (Global System Access)
              </div>
            )}

            <hr className="border-gray-200" />

            {/* Member Since */}
            <div className="text-xs text-gray-500 flex justify-between items-center">
              <span>Member since:</span>
              <span className="font-medium text-gray-700">{memberSince}</span>
            </div>
          </Card>

          {/* Right Section — Forms */}
          <div className="lg:col-span-7 space-y-6">
            <Card className="border-gray-200 space-y-6" padding="md">
              <div className="border-b border-gray-100 pb-4">
                <h2 className="text-lg font-bold text-gray-900">Change Password</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Ensure your account is using a long, random password to stay secure.
                </p>
              </div>

              {/* Success Banner */}
              {passwordSuccessMessage && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-sm flex items-center gap-2">
                  <svg className="w-5 h-5 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span>{passwordSuccessMessage}</span>
                </div>
              )}

              {/* Error Banner */}
              {passwordErrorMessage && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-sm flex items-center gap-2">
                  <svg className="w-5 h-5 text-rose-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  <span>{passwordErrorMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmitPassword)} className="space-y-5">
                {/* Current Password */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Current Password
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      {...register('currentPassword', {
                        required: 'Current password is required',
                      })}
                      placeholder="Enter current password"
                      className="w-full px-3.5 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw(!showCurrentPw)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showCurrentPw ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                  {errors.currentPassword && (
                    <p className="text-xs text-rose-600 mt-1">{errors.currentPassword.message}</p>
                  )}
                </div>

                {/* New Password */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      {...register('newPassword', {
                        required: 'New password is required',
                        minLength: {
                          value: 8,
                          message: 'New password must be at least 8 characters',
                        },
                      })}
                      placeholder="Enter new password (min. 8 characters)"
                      className="w-full px-3.5 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw(!showNewPw)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showNewPw ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">Must be at least 8 characters</p>
                  {errors.newPassword && (
                    <p className="text-xs text-rose-600 mt-1">{errors.newPassword.message}</p>
                  )}

                  {/* Password Strength Indicator */}
                  {passwordStrength && (
                    <div className="mt-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-500">Password strength:</span>
                        <span className={`font-semibold ${passwordStrength.textColor}`}>
                          {passwordStrength.label}
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 h-1.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${passwordStrength.color}`}
                          style={{ width: passwordStrength.percent }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Confirm New Password */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      {...register('confirmPassword', {
                        required: 'Confirm password is required',
                        validate: (val) =>
                          val === watchNewPassword || 'New password and confirm password do not match',
                      })}
                      placeholder="Re-enter new password"
                      className="w-full px-3.5 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw(!showConfirmPw)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showConfirmPw ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="text-xs text-rose-600 mt-1">{errors.confirmPassword.message}</p>
                  )}
                </div>

                {/* Submit Button */}
                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={changePasswordMutation.isPending}
                    className="w-full sm:w-auto"
                  >
                    Change Password
                  </Button>
                </div>
              </form>
            </Card>

            {/* Notification Preferences Card */}
            <Card className="border-gray-200 space-y-6" padding="md">
              <div className="border-b border-gray-100 pb-4">
                <h2 className="text-lg font-bold text-gray-900">Notification Preferences</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Choose which alerts and activities you want to receive in your notification feed.
                </p>
              </div>

              {prefSaveSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-sm flex items-center gap-2">
                  <svg className="w-5 h-5 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span>Notification preferences saved successfully.</span>
                </div>
              )}

              <div className="space-y-4">
                <div className="text-xs font-semibold tracking-wider text-gray-400 uppercase">
                  In-App Notifications
                </div>

                <div className="divide-y divide-gray-100">
                  <Toggle
                    label="Payment received"
                    description="Notify when a parent or cash payment is successfully recorded"
                    checked={prefs.notifyPaymentReceived ?? true}
                    onChange={(checked) =>
                      setPrefs((prev) => ({ ...prev, notifyPaymentReceived: checked }))
                    }
                  />
                  <Toggle
                    label="Student added"
                    description="Notify when a new student is registered to the school"
                    checked={prefs.notifyStudentAdded ?? true}
                    onChange={(checked) =>
                      setPrefs((prev) => ({ ...prev, notifyStudentAdded: checked }))
                    }
                  />
                  <Toggle
                    label="Reminder sent"
                    description="Notify when single or bulk payment reminders are dispatched"
                    checked={prefs.notifyReminderSent ?? true}
                    onChange={(checked) =>
                      setPrefs((prev) => ({ ...prev, notifyReminderSent: checked }))
                    }
                  />
                  <Toggle
                    label="Subscription expiring"
                    description="Receive warning alerts when school platform subscription is nearing expiry"
                    checked={prefs.notifySubscriptionExpiring ?? true}
                    onChange={(checked) =>
                      setPrefs((prev) => ({ ...prev, notifySubscriptionExpiring: checked }))
                    }
                  />
                </div>

                <div className="pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    loading={updatePrefMutation.isPending}
                    onClick={() => updatePrefMutation.mutate(prefs)}
                    className="w-full sm:w-auto"
                  >
                    Save Preferences
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminProfilePage;
