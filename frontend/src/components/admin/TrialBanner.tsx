import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getTrialStatus } from '../../api/subscriptions';

export const TrialBanner: React.FC = () => {
  const navigate = useNavigate();

  const { data } = useQuery({
    queryKey: ['trial-status'],
    queryFn: getTrialStatus,
    staleTime: 5 * 60 * 1000,
  });

  const trial = data?.data?.data;

  // Don't show if not in trial
  if (!trial) return null;

  const isUrgent = trial.daysRemaining <= 7;
  const isExpired = trial.isExpired;

  const formattedEndDate = trial.trialEndDate
    ? new Date(trial.trialEndDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

  if (isExpired) {
    return (
      <div className="bg-red-50 border-b border-red-200 px-4 py-3 flex items-center justify-between z-20">
        <div className="flex items-center gap-2">
          <span>⚠️</span>
          <span className="text-red-700 text-sm font-medium">
            Your free trial has expired. Subscribe to continue using SchoolPay.
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/admin/subscription/pay')}
          className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white text-xs rounded-lg font-medium transition-[background-color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer"
        >
          Subscribe Now
        </button>
      </div>
    );
  }

  return (
    <div
      className={`border-b px-4 py-2.5 flex items-center justify-between z-20 ${
        isUrgent
          ? 'bg-amber-50 border-amber-200'
          : 'bg-blue-50 border-blue-200'
      }`}
    >
      <div className="flex items-center gap-2">
        <span>{isUrgent ? '⏰' : '🎉'}</span>
        <span
          className={`text-sm ${
            isUrgent ? 'text-amber-700' : 'text-blue-700'
          }`}
        >
          {isUrgent
            ? `Trial ending in ${trial.daysRemaining} days`
            : `Free trial — ${trial.daysRemaining} days remaining`}
          {formattedEndDate ? ` · Trial ends ${formattedEndDate}` : ''}
        </span>
      </div>
      <button
        type="button"
        onClick={() => navigate('/admin/subscription/history')}
        className={`px-3 py-1 text-xs rounded-lg font-medium transition-[background-color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
          isUrgent
            ? 'bg-amber-600 hover:bg-amber-700 text-white'
            : 'bg-[#46319B] hover:bg-[#382580] text-white'
        }`}
      >
        View Plans
      </button>
    </div>
  );
};

export default TrialBanner;
