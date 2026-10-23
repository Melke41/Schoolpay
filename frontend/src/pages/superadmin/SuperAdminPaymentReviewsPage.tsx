import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getPaymentReviews,
  resolvePaymentReview,
  getReconciliationRuns,
  triggerReconciliation,
  type PaymentReviewDto,
  type ResolvePaymentReviewRequest,
  type ReconciliationRun,
} from '../../api/payment-reviews';
import { Card, Button, Badge, Modal, Skeleton, Pagination } from '../../components/common';
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';

type TabType = 'REVIEWS' | 'RECONCILIATION';
type StatusFilter = 'ALL' | 'OPEN' | 'RESOLVED';

export const SuperAdminPaymentReviewsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabType>('REVIEWS');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('OPEN');
  const [page, setPage] = useState<number>(0);
  const pageSize = 15;

  // Selected review for resolution modal
  const [selectedReview, setSelectedReview] = useState<PaymentReviewDto | null>(null);
  const [action, setAction] = useState<'ACCEPT_PAYMENT' | 'REJECT_PAYMENT'>('ACCEPT_PAYMENT');
  const [resolutionNote, setResolutionNote] = useState<string>('');

  // Reviews query
  const {
    data: reviewsResponse,
    isLoading: isReviewsLoading,
  } = useQuery({
    queryKey: ['payment-reviews', statusFilter, page],
    queryFn: () => getPaymentReviews(statusFilter, page, pageSize).then((res) => res.data.data),
    refetchInterval: 20000,
  });

  // Reconciliation runs query
  const {
    data: reconciliationResponse,
    isLoading: isReconciliationLoading,
    refetch: refetchReconciliation,
  } = useQuery({
    queryKey: ['reconciliation-runs'],
    queryFn: () => getReconciliationRuns().then((res) => res.data.data),
    enabled: activeTab === 'RECONCILIATION',
    refetchInterval: 30000,
  });

  const reviews = reviewsResponse?.content || [];
  const totalElements = reviewsResponse?.totalElements || 0;
  const totalPages = reviewsResponse?.totalPages || 0;
  const reconciliationRuns: ReconciliationRun[] = reconciliationResponse || [];

  // Resolve Mutation
  const resolveMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: ResolvePaymentReviewRequest }) =>
      resolvePaymentReview(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['payment-reviews'] });
      showSuccess('Payment review resolved successfully');
      closeModal();
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  // Trigger Reconciliation Mutation
  const triggerReconMutation = useMutation({
    mutationFn: () => triggerReconciliation(),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['reconciliation-runs'] });
      queryClient.invalidateQueries({ queryKey: ['payment-reviews'] });
      const run = res.data?.data;
      showSuccess(`Reconciliation triggered! Status: ${run?.status || 'COMPLETED'}`);
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const handleOpenResolve = (review: PaymentReviewDto) => {
    setSelectedReview(review);
    setAction(review.reason === 'LATE_PAYMENT' ? 'ACCEPT_PAYMENT' : 'REJECT_PAYMENT');
    setResolutionNote('');
  };

  const closeModal = () => {
    setSelectedReview(null);
    setResolutionNote('');
  };

  const handleResolveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReview) return;
    if (!resolutionNote.trim()) {
      showError('Resolution note is required');
      return;
    }

    resolveMutation.mutate({
      id: selectedReview.id,
      data: {
        action,
        resolutionNote: resolutionNote.trim(),
      },
    });
  };

  const getReasonBadge = (reason: string) => {
    switch (reason) {
      case 'LATE_PAYMENT':
        return <Badge variant="warning">Late Payment</Badge>;
      case 'AMOUNT_MISMATCH':
        return <Badge variant="error">Amount Mismatch</Badge>;
      case 'UNKNOWN_TXREF':
        return <Badge variant="neutral">Unknown TxRef</Badge>;
      case 'STATUS_CONFLICT':
        return <Badge variant="error">Status Conflict</Badge>;
      default:
        return <Badge variant="info">{reason}</Badge>;
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Payment Safety & Review Queue</h1>
          <p className="text-sm text-gray-500 mt-1">
            Manual review queue for suspicious or mismatched transactions and automated gateway reconciliation.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              if (activeTab === 'REVIEWS') {
                queryClient.invalidateQueries({ queryKey: ['payment-reviews'] });
              } else {
                refetchReconciliation();
              }
              showSuccess('Refreshed data');
            }}
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </Button>
          <Button
            variant="primary"
            disabled={triggerReconMutation.isPending}
            onClick={() => triggerReconMutation.mutate()}
          >
            {triggerReconMutation.isPending ? 'Running...' : 'Run Reconciliation Now'}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex space-x-8" aria-label="Tabs">
          <button
            type="button"
            onClick={() => setActiveTab('REVIEWS')}
            className={`py-4 px-1 inline-flex items-center gap-2 border-b-2 font-medium text-sm transition ${
              activeTab === 'REVIEWS'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Review Queue
            {totalElements > 0 && statusFilter === 'OPEN' && (
              <span className="bg-red-100 text-red-700 text-xs px-2 py-0.5 rounded-full font-bold">
                {totalElements}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('RECONCILIATION')}
            className={`py-4 px-1 inline-flex items-center gap-2 border-b-2 font-medium text-sm transition ${
              activeTab === 'RECONCILIATION'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Reconciliation Runs
          </button>
        </nav>
      </div>

      {activeTab === 'REVIEWS' ? (
        <Card className="border-gray-200" padding="none">
          {/* Filter Bar */}
          <div className="p-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-4 bg-gray-50/50">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Status:</span>
              <div className="inline-flex rounded-lg border border-gray-300 bg-white p-0.5 shadow-xs">
                {(['OPEN', 'RESOLVED', 'ALL'] as StatusFilter[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab);
                      setPage(0);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
                      statusFilter === tab
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {tab === 'OPEN' ? 'Pending Action' : tab}
                  </button>
                ))}
              </div>
            </div>
            <div className="text-xs text-gray-500">
              Showing {reviews.length} of {totalElements} items
            </div>
          </div>

          {/* Table / Loading */}
          {isReviewsLoading ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : reviews.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 bg-green-50 text-green-600 rounded-full flex items-center justify-center mx-auto mb-3">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="text-sm font-semibold text-gray-900">No payment reviews found</h3>
              <p className="text-xs text-gray-500 mt-1">All incoming webhooks and transactions are clean and reconciled.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
                <thead className="bg-gray-50 font-medium text-gray-500">
                  <tr>
                    <th className="px-6 py-3">Transaction</th>
                    <th className="px-6 py-3">Student / School</th>
                    <th className="px-6 py-3">Reason</th>
                    <th className="px-6 py-3">Details</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Created</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {reviews.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50/70 transition">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-blue-600 block">
                          {item.txRef || '—'}
                        </span>
                        {item.amount && (
                          <span className="text-xs text-gray-500">
                            ETB {item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="font-medium text-gray-900 block">{item.studentName || '—'}</span>
                        <span className="text-xs text-gray-500">{item.schoolName || 'Unknown School'}</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getReasonBadge(item.reason)}
                      </td>
                      <td className="px-6 py-4 max-w-xs truncate text-xs text-gray-600" title={item.details}>
                        {item.details || '—'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {item.status === 'OPEN' ? (
                          <Badge variant="warning">OPEN</Badge>
                        ) : (
                          <Badge variant="success">RESOLVED</Badge>
                        )}
                        {item.resolvedBy && (
                          <span className="text-2xs text-gray-400 block mt-0.5">by {item.resolvedBy}</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                        {new Date(item.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-xs">
                        {item.status === 'OPEN' ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleOpenResolve(item)}
                          >
                            Resolve
                          </Button>
                        ) : (
                          <span className="text-xs text-gray-400" title={item.resolutionNote || ''}>
                            {item.resolutionNote ? 'Viewed' : 'Closed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-4 border-t border-gray-200">
              <Pagination
                page={page}
                totalPages={totalPages}
                totalElements={totalElements}
                size={pageSize}
                onPageChange={setPage}
                isLoading={isReviewsLoading}
              />
            </div>
          )}
        </Card>
      ) : (
        /* Reconciliation Runs Tab */
        <Card className="border-gray-200" padding="none">
          <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gray-50/50">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Automated Daily Reconciliation History</h3>
              <p className="text-xs text-gray-500">
                Job runs every night at 02:30 Africa/Addis_Ababa, auditing payments from the last 3 days against gateway APIs.
              </p>
            </div>
          </div>

          {isReconciliationLoading ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : reconciliationRuns.length === 0 ? (
            <div className="p-12 text-center text-gray-500 text-sm">
              No reconciliation runs recorded yet. Click "Run Reconciliation Now" above to trigger an audit.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
                <thead className="bg-gray-50 font-medium text-gray-500">
                  <tr>
                    <th className="px-6 py-3">Run ID</th>
                    <th className="px-6 py-3">Started At</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Checked</th>
                    <th className="px-6 py-3">Matched</th>
                    <th className="px-6 py-3">Auto-Fixed</th>
                    <th className="px-6 py-3">Flagged for Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {reconciliationRuns.map((run) => (
                    <tr key={run.id} className="hover:bg-gray-50/70 transition">
                      <td className="px-6 py-4 whitespace-nowrap font-mono text-xs text-gray-700">
                        #{run.id}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-600">
                        {new Date(run.startedAt).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {run.status === 'COMPLETED' ? (
                          <Badge variant="success">COMPLETED</Badge>
                        ) : run.status === 'RUNNING' ? (
                          <Badge variant="info">RUNNING</Badge>
                        ) : (
                          <Badge variant="error">FAILED</Badge>
                        )}
                        {run.errorMessage && (
                          <span className="text-2xs text-red-500 block truncate max-w-xs">{run.errorMessage}</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold text-gray-900">
                        {run.checkedCount}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-green-600 font-semibold">
                        {run.matchedCount}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-blue-600 font-semibold">
                        {run.fixedCount}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-amber-600 font-bold">
                        {run.flaggedCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Resolve Modal */}
      {selectedReview && (
        <Modal
          isOpen={!!selectedReview}
          onClose={closeModal}
          title={`Resolve Review: ${selectedReview.reason}`}
        >
          <form onSubmit={handleResolveSubmit} className="space-y-4">
            <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 text-xs space-y-1">
              <div><strong className="text-gray-700">TxRef:</strong> <span className="font-mono text-blue-600">{selectedReview.txRef || '—'}</span></div>
              {selectedReview.studentName && <div><strong className="text-gray-700">Student:</strong> {selectedReview.studentName} ({selectedReview.schoolName})</div>}
              <div><strong className="text-gray-700">Issue:</strong> {selectedReview.details || selectedReview.reason}</div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Select Action</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAction('ACCEPT_PAYMENT')}
                  className={`p-3 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1 transition ${
                    action === 'ACCEPT_PAYMENT'
                      ? 'border-green-600 bg-green-50 text-green-700 shadow-xs'
                      : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Approve as PAID
                  <span className="text-2xs font-normal text-gray-500">Record in state machine as PAID</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAction('REJECT_PAYMENT')}
                  className={`p-3 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1 transition ${
                    action === 'REJECT_PAYMENT'
                      ? 'border-red-600 bg-red-50 text-red-700 shadow-xs'
                      : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  Reject & Mark FAILED
                  <span className="text-2xs font-normal text-gray-500">Reject payment and close queue</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Resolution Note <span className="text-red-500">*</span>
              </label>
              <textarea
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="Explain why this decision was made (e.g., 'Bank statement verified for late Telebirr SMS'). Required for audit trail."
                required
                rows={3}
                className="w-full text-xs rounded-lg border border-gray-300 p-2.5 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-hidden"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-200">
              <Button type="button" variant="secondary" onClick={closeModal}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={action === 'ACCEPT_PAYMENT' ? 'primary' : 'danger'}
                disabled={resolveMutation.isPending}
              >
                {resolveMutation.isPending ? 'Resolving...' : 'Confirm Resolution'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
export default SuperAdminPaymentReviewsPage;
