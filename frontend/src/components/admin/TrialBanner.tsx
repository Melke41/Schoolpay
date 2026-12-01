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
      <div className="bg-[#FFF0EB] border-b border-[#C2410C]/30 px-4 py-3 flex items-center justify-between z-20">
        <div className="flex items-center gap-2">
          <span className="text-[18px] md:text-[16px]">⚠️</span>
          <span className="text-[#9A3412] text-[18px] md:text-[16px] font-medium">
            Your free trial has expired. Subscribe to continue using SchoolPay.
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/admin/subscription/pay')}
          className="px-4 py-2 bg-[#C2410C] hover:bg-[#9A2B00] text-white text-[18px] md:text-[16px] rounded-lg font-medium transition-[background-color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer"
        >
          Subscribe Now
        </button>
      </div>
    );
  }

  return (
    <div
      className={`border-b px-4 py-2.5 flex items-center justify-between gap-3 z-20 ${
        isUrgent
          ? 'bg-[#FFF0EB] border-[#C2410C]/30'
          : 'bg-[#F3F2F9] border-[#46319B]/20'
      }`}
    >
      <div className="flex items-center gap-2">
        <span>{isUrgent ? '⏰' : '🎉'}</span>
        <span
          className={`text-[18px] md:text-[16px] ${
            isUrgent ? 'text-[#9A3412]' : 'text-[#2A1B66]'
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
        onClick={() => navigate('/plans')}
        className={`px-4 py-2 text-[18px] md:text-[16px] rounded-lg font-medium transition-[background-color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
          isUrgent
            ? 'bg-[#C2410C] hover:bg-[#9A2B00] text-white'
            : 'bg-[#46319B] hover:bg-[#382580] text-white'
        }`}
      >
        View Plans
      </button>
    </div>
  );
};

export default TrialBanner;
