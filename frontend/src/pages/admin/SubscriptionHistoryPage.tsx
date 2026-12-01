import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getSubscriptionHistory, downloadSubscriptionInvoice } from '../../api/subscription-payment';
import type { SubscriptionResponse } from '../../api/subscriptions';
import { Card, Badge, Button, Skeleton } from '../../components/common';
import { showError, getErrorMessage } from '../../utils/toast';

export const SubscriptionHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const { data: historyResponse, isLoading, error } = useQuery({
    queryKey: ['subscription-history'],
    queryFn: getSubscriptionHistory,
  });

  const subscriptions: SubscriptionResponse[] = historyResponse?.data?.data || [];

  const handleDownloadInvoice = async (subscriptionId: number) => {
    try {
      setDownloadingId(subscriptionId);
      await downloadSubscriptionInvoice(subscriptionId, false);
    } catch (err: unknown) {
      showError(getErrorMessage(err) || 'Failed to download invoice. Please try again.');
    } finally {
      setDownloadingId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status?.toUpperCase()) {
      case 'PAID':
        return <Badge variant="success">✓ PAID</Badge>;
      case 'OVERDUE':
        return <Badge variant="error">⚠ OVERDUE</Badge>;
      case 'UNPAID':
      default:
        return <Badge variant="warning">UNPAID</Badge>;
    }
  };

  const formatAmount = (amount?: number) => {
    if (amount == null) return '0.00';
    return amount.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Subscription History & Billing
          </h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
            Monthly subscriptions and invoices.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate('/admin/profile')}
        >
          ← Back to Profile
        </Button>
      </div>


      {/* Main Table Card */}
      <Card padding="none" className="border-gray-200 overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="p-6 space-y-4">
            <Skeleton variant="line" height="h-6" className="w-1/4" />
            <div className="space-y-3">
              <Skeleton variant="line" height="h-10" />
              <Skeleton variant="line" height="h-10" />
              <Skeleton variant="line" height="h-10" />
              <Skeleton variant="line" height="h-10" />
            </div>
          </div>
        ) : error ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-[#9A3412] font-medium text-[18px] md:text-[16px]">Failed to load subscription history.</p>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53]">Please try refreshing the page.</p>
          </div>
        ) : subscriptions.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#F3F2F9] text-[#46319B] flex items-center justify-center mx-auto text-xl">
              📄
            </div>
            <h3 className="text-lg font-semibold text-gray-900">No subscription history yet</h3>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] max-w-sm mx-auto">
              Subscriptions will appear here each billing cycle.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[18px] md:text-[16px] text-gray-700">
              <thead className="bg-gray-50/80 border-b border-gray-200 text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-6 py-4">Billing Period</th>
                  <th scope="col" className="px-6 py-4">Amount</th>
                  <th scope="col" className="px-6 py-4">Due Date</th>
                  <th scope="col" className="px-6 py-4">Status</th>
                  <th scope="col" className="px-6 py-4 text-right">Invoice & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {subscriptions.map((sub) => {
                  const isPaid = sub.status === 'PAID';
                  const isDownloading = downloadingId === sub.id;

                  return (
                    <tr key={sub.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-[#46319B]" />
                          <span>{sub.billingPeriod || `${sub.billingMonth}/${sub.billingYear}`}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap font-medium text-gray-900">
                        ETB {formatAmount(sub.amount)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-[#4B4B53]">
                        {formatDate(sub.dueDate)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(sub.status)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isPaid ? (
                            <button
                              type="button"
                              onClick={() => handleDownloadInvoice(sub.id)}
                              disabled={isDownloading}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F2F9] text-[#46319B] hover:bg-[#E1E7EC] border border-[#46319B]/20 rounded-lg text-[18px] md:text-[16px] font-medium transition cursor-pointer disabled:opacity-50"
                              title="Download PDF Tax Invoice"
                            >
                              {isDownloading ? (
                                <>
                                  <svg className="animate-spin h-4 w-4 text-[#46319B]" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                  </svg>
                                  <span>Downloading...</span>
                                </>
                              ) : (
                                <>
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                  </svg>
                                  <span>Invoice ↓</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/subscription/pay?subscriptionId=${sub.id}`)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#46319B] text-white hover:bg-[#382580] rounded-lg text-[18px] md:text-[16px] font-medium transition shadow-xs cursor-pointer"
                            >
                              <span>Pay Now</span>
                              <span>→</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
