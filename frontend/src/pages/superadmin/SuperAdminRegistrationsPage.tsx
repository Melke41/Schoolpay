import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getAllRegistrations,
  getPendingRegistrations,
  reviewRegistration,
} from '../../api';
import type {
  SchoolRegistrationResponse,
  ReviewRegistrationRequest,
} from '../../api';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import { Skeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';

type StatusTab = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

export const SuperAdminRegistrationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<StatusTab>('PENDING');

  // Selected registration for review or viewing
  const [selectedReg, setSelectedReg] = useState<SchoolRegistrationResponse | null>(null);
  const [modalMode, setModalMode] = useState<'REVIEW' | 'VIEW'>('REVIEW');

  // Approve / Reject Form State
  const [trialDays, setTrialDays] = useState<number>(30);
  const [monthlyFee, setMonthlyFee] = useState<number>(1500);
  const [isRejecting, setIsRejecting] = useState<boolean>(false);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [actionError, setActionError] = useState<string | null>(null);

  // Queries
  const { data: allResponse, isLoading: isAllLoading } = useQuery({
    queryKey: ['registrations', 'all'],
    queryFn: () => getAllRegistrations().then((res) => res.data.data),
    refetchInterval: 30000,
  });

  const { data: pendingResponse, isLoading: isPendingLoading } = useQuery({
    queryKey: ['registrations', 'pending'],
    queryFn: () => getPendingRegistrations().then((res) => res.data.data),
    refetchInterval: 15000,
  });

  const allRegistrations: SchoolRegistrationResponse[] = allResponse || [];
  const pendingCount = (pendingResponse || []).length;

  const filteredRegistrations = React.useMemo(() => {
    if (statusFilter === 'PENDING') {
      return allRegistrations.filter((r) => r.status === 'PENDING');
    }
    if (statusFilter === 'APPROVED') {
      return allRegistrations.filter((r) => r.status === 'APPROVED');
    }
    if (statusFilter === 'REJECTED') {
      return allRegistrations.filter((r) => r.status === 'REJECTED');
    }
    return allRegistrations;
  }, [allRegistrations, statusFilter]);

  const isLoading = isAllLoading || isPendingLoading;

  // Review mutation
  const reviewMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: ReviewRegistrationRequest }) =>
      reviewRegistration(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['registrations'] });
      queryClient.invalidateQueries({ queryKey: ['schools'] });
      closeModal();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.message || 'Action failed. Please try again.';
      setActionError(msg);
    },
  });

  const openReviewModal = (reg: SchoolRegistrationResponse) => {
    setSelectedReg(reg);
    setModalMode('REVIEW');
    setTrialDays(30);
    setMonthlyFee(1500);
    setIsRejecting(false);
    setRejectionReason('');
    setActionError(null);
  };

  const openViewModal = (reg: SchoolRegistrationResponse) => {
    setSelectedReg(reg);
    setModalMode('VIEW');
    setActionError(null);
  };

  const closeModal = () => {
    setSelectedReg(null);
    setIsRejecting(false);
    setRejectionReason('');
    setActionError(null);
  };

  const handleApprove = () => {
    if (!selectedReg) return;
    setActionError(null);
    reviewMutation.mutate({
      id: selectedReg.id,
      data: {
        action: 'APPROVE',
        trialDays,
        subscriptionAmount: monthlyFee,
      },
    });
  };

  const handleReject = () => {
    if (!selectedReg) return;
    if (!rejectionReason.trim()) {
      setActionError('Please provide a reason for rejection.');
      return;
    }
    setActionError(null);
    reviewMutation.mutate({
      id: selectedReg.id,
      data: {
        action: 'REJECT',
        rejectionReason: rejectionReason.trim(),
      },
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <Badge variant="warning">🔴 Pending Review</Badge>;
      case 'APPROVED':
        return <Badge variant="success">✅ Approved</Badge>;
      case 'REJECTED':
        return <Badge variant="error">❌ Rejected</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">School Registrations</h1>
          <p className="text-sm text-gray-500 mt-1">
            Review and onboard schools that submitted self-service registration
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        <button
          type="button"
          onClick={() => setStatusFilter('PENDING')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
            statusFilter === 'PENDING'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <span>Pending</span>
          {pendingCount > 0 && (
            <span
              className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                statusFilter === 'PENDING' ? 'bg-red-500 text-white' : 'bg-red-100 text-red-700'
              }`}
            >
              {pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
            statusFilter === 'ALL'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          All ({allRegistrations.length})
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('APPROVED')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
            statusFilter === 'APPROVED'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          Approved ({allRegistrations.filter((r) => r.status === 'APPROVED').length})
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('REJECTED')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
            statusFilter === 'REJECTED'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          Rejected ({allRegistrations.filter((r) => r.status === 'REJECTED').length})
        </button>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton variant="card" />
          <Skeleton variant="card" />
          <Skeleton variant="card" />
        </div>
      ) : filteredRegistrations.length === 0 ? (
        <EmptyState
          icon="🏫"
          title="No registrations found"
          description={
            statusFilter === 'PENDING'
              ? 'Great news! There are currently no pending registrations awaiting review.'
              : `No registrations found with status ${statusFilter}.`
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredRegistrations.map((reg) => (
            <Card
              key={reg.id}
              className="p-5 hover:border-blue-200 transition-all shadow-xs border border-gray-200"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-lg font-bold text-gray-900">{reg.schoolName}</span>
                    {getStatusBadge(reg.status)}
                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-sm font-mono">
                      REG-{reg.id}
                    </span>
                  </div>

                  <p className="text-sm text-gray-600 flex items-center gap-2 flex-wrap">
                    <span>
                      📍 {reg.city}
                      {reg.region ? `, ${reg.region}` : ''}
                    </span>
                    <span>•</span>
                    <span>📞 {reg.schoolPhone}</span>
                    <span>•</span>
                    <span className="capitalize">{reg.schoolType?.toLowerCase() || 'Private'}</span>
                    {reg.estimatedStudentCount && (
                      <>
                        <span>•</span>
                        <span>~{reg.estimatedStudentCount} students</span>
                      </>
                    )}
                  </p>

                  <p className="text-xs text-gray-500">
                    Submitted <span className="font-medium text-gray-700">{reg.timeAgo}</span> by{' '}
                    <span className="font-semibold text-gray-800">{reg.contactName}</span> (
                    {reg.contactRole || 'Director'}, {reg.contactPhone})
                  </p>

                  {reg.status === 'REJECTED' && reg.rejectionReason && (
                    <div className="mt-2 text-xs bg-red-50 text-red-700 p-2 rounded-lg border border-red-200">
                      <strong>Rejection reason:</strong> {reg.rejectionReason}
                    </div>
                  )}

                  {reg.status === 'APPROVED' && reg.createdSchoolId && (
                    <p className="text-xs text-emerald-700 mt-1">
                      Created School ID: <strong>#{reg.createdSchoolId}</strong>
                    </p>
                  )}
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {reg.status === 'PENDING' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => openReviewModal(reg)}
                      className="gap-1.5"
                    >
                      Review →
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openViewModal(reg)}
                    >
                      View Details
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Review / Details Modal */}
      {selectedReg && (
        <Modal
          isOpen={!!selectedReg}
          onClose={closeModal}
          title={
            modalMode === 'REVIEW'
              ? `Review Registration: ${selectedReg.schoolName}`
              : `Registration Details: ${selectedReg.schoolName}`
          }
          size="lg"
        >
          <div className="space-y-6">
            {actionError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                ⚠️ {actionError}
              </div>
            )}

            {/* School Details */}
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 mb-2 flex items-center gap-1.5">
                <span>🏫</span> School Information
              </h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div>
                  <span className="text-xs text-gray-500 block">School Name</span>
                  <span className="font-semibold text-gray-900">{selectedReg.schoolName}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Type</span>
                  <span className="text-gray-800">{selectedReg.schoolType || 'PRIVATE'}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">City & Region</span>
                  <span className="text-gray-800">
                    {selectedReg.city}
                    {selectedReg.region ? `, ${selectedReg.region}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">School Phone</span>
                  <span className="font-mono text-gray-900">{selectedReg.schoolPhone}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Estimated Students</span>
                  <span className="text-gray-800">
                    {selectedReg.estimatedStudentCount ? `~${selectedReg.estimatedStudentCount}` : 'Not specified'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Address</span>
                  <span className="text-gray-800">{selectedReg.schoolAddress || 'Not specified'}</span>
                </div>
              </div>
            </div>

            {/* Contact Details */}
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 mb-2 flex items-center gap-1.5">
                <span>👤</span> Contact Person (School Admin)
              </h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div>
                  <span className="text-xs text-gray-500 block">Full Name</span>
                  <span className="font-semibold text-gray-900">{selectedReg.contactName}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Role</span>
                  <span className="text-gray-800">{selectedReg.contactRole || 'Director'}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Phone (Login Username)</span>
                  <span className="font-mono font-medium text-gray-900">{selectedReg.contactPhone}</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block">Email</span>
                  <span className="text-gray-800">{selectedReg.contactEmail || 'Not specified'}</span>
                </div>
              </div>
            </div>

            {/* If Modal is in Review Mode and Not Rejecting */}
            {modalMode === 'REVIEW' && !isRejecting && (
              <div className="space-y-4">
                <div className="border-t border-gray-200 pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 mb-3 flex items-center gap-1.5">
                    <span>⚙️</span> Approval Settings
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Input
                        label="Trial Period (Days)"
                        type="number"
                        min="1"
                        max="365"
                        value={trialDays}
                        onChange={(e) => setTrialDays(parseInt(e.target.value, 10) || 30)}
                        hint="Trial starts immediately upon approval"
                      />
                    </div>
                    <div>
                      <Input
                        label="Monthly Subscription Fee (ETB)"
                        type="number"
                        min="0"
                        step="100"
                        value={monthlyFee}
                        onChange={(e) => setMonthlyFee(parseFloat(e.target.value) || 1500)}
                        hint="Initial billing rate for the school"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-800">
                  ℹ️ Approving will automatically create the School and School Admin account,
                  generate a temporary password (<code className="font-mono">SP######</code>), and send login credentials to the contact person via SMS.
                </div>

                <div className="flex justify-between items-center pt-2">
                  <Button
                    variant="danger"
                    type="button"
                    onClick={() => setIsRejecting(true)}
                    disabled={reviewMutation.isPending}
                  >
                    Reject Registration...
                  </Button>

                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={closeModal} disabled={reviewMutation.isPending}>
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      onClick={handleApprove}
                      loading={reviewMutation.isPending}
                    >
                      Approve School
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* If in Rejection view */}
            {modalMode === 'REVIEW' && isRejecting && (
              <div className="border-t border-red-200 pt-4 space-y-4">
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800">
                  ⚠️ Rejecting will decline this application and send an explanation SMS to the applicant.
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Reason for Rejection *
                  </label>
                  <textarea
                    rows={3}
                    className="w-full border border-gray-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                    placeholder="e.g. Invalid school license, duplicate registration, or contact details could not be reached."
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    This reason will be included in the SMS sent to {selectedReg.contactPhone}.
                  </p>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <Button
                    variant="ghost"
                    onClick={() => setIsRejecting(false)}
                    disabled={reviewMutation.isPending}
                  >
                    ← Back to Approval
                  </Button>

                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={closeModal} disabled={reviewMutation.isPending}>
                      Cancel
                    </Button>
                    <Button
                      variant="danger"
                      onClick={handleReject}
                      loading={reviewMutation.isPending}
                    >
                      Confirm Rejection
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* If Modal is in View Mode */}
            {modalMode === 'VIEW' && (
              <div className="border-t border-gray-200 pt-4 space-y-3">
                <div className="flex justify-between text-xs text-gray-600">
                  <span>Status:</span>
                  <span>{getStatusBadge(selectedReg.status)}</span>
                </div>
                {selectedReg.approvedAt && (
                  <div className="flex justify-between text-xs text-gray-600">
                    <span>Reviewed At:</span>
                    <span className="font-medium text-gray-800">
                      {new Date(selectedReg.approvedAt).toLocaleString()}
                    </span>
                  </div>
                )}
                {selectedReg.rejectionReason && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800">
                    <strong>Rejection Reason:</strong> {selectedReg.rejectionReason}
                  </div>
                )}
                <div className="flex justify-end pt-2">
                  <Button variant="ghost" onClick={closeModal}>
                    Close
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default SuperAdminRegistrationsPage;
