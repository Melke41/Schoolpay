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
import { showSuccess, showError, getErrorMessage } from '../../utils/toast';

type StatusTab = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

export const SuperAdminRegistrationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<StatusTab>('PENDING');

  // Selected registration for review or viewing
  const [selectedReg, setSelectedReg] = useState<SchoolRegistrationResponse | null>(null);
  const [modalMode, setModalMode] = useState<'REVIEW' | 'VIEW'>('REVIEW');

  // Approve / Reject Form State
  const [trialDays, setTrialDays] = useState<number>(30);
  const [monthlyFee, setMonthlyFee] = useState('');
  const [isRejecting, setIsRejecting] = useState<boolean>(false);
  const [rejectionReason, setRejectionReason] = useState<string>('');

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

  const allRegistrations = React.useMemo<SchoolRegistrationResponse[]>(() => allResponse ?? [], [allResponse]);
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
      showSuccess('Registration reviewed successfully');
      closeModal();
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const openReviewModal = (reg: SchoolRegistrationResponse) => {
    setSelectedReg(reg);
    setModalMode('REVIEW');
    setTrialDays(30);
    setMonthlyFee('');
    setIsRejecting(false);
    setRejectionReason('');
  };

  const openViewModal = (reg: SchoolRegistrationResponse) => {
    setSelectedReg(reg);
    setModalMode('VIEW');
  };

  const closeModal = () => {
    setSelectedReg(null);
    setIsRejecting(false);
    setRejectionReason('');
  };

  const handleApprove = () => {
    if (!selectedReg) return;
    if (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 365) return showError('Choose 1 to 365 trial days.');
    if (monthlyFee && (!/^\d{1,12}(?:\.\d{1,2})?$/.test(monthlyFee) || Number(monthlyFee) < 1))
      return showError('Enter an agreed monthly rate of at least ETB 1, or leave blank.');
    reviewMutation.mutate({
      id: selectedReg.id,
      data: {
        action: 'APPROVE',
        trialDays,
        subscriptionAmount: monthlyFee ? Number(monthlyFee) : undefined,
      },
    });
  };

  const handleReject = () => {
    if (!selectedReg) return;
    if (!rejectionReason.trim()) {
      showError('Please provide a reason for rejection.');
      return;
    }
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
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">School Registrations</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
            Review and onboard self-registered schools
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E1E7EC] pb-2">
        <button
          type="button"
          onClick={() => setStatusFilter('PENDING')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-[18px] md:text-[16px] font-semibold transition ${
            statusFilter === 'PENDING'
              ? 'bg-[#46319B] text-white shadow-xs'
              : 'text-[#4B4B53] hover:bg-[#F4F6F8] hover:text-[#15151B]'
          }`}
        >
          <span>Pending</span>
          {pendingCount > 0 && (
            <span
              className={`px-2 py-0.5 text-[18px] md:text-[16px] font-bold rounded-full ${
                statusFilter === 'PENDING' ? 'bg-[#C2410C] text-white' : 'bg-[#FFF0EB] text-[#9A3412]'
              }`}
            >
              {pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`px-4 py-2 rounded-lg text-[18px] md:text-[16px] font-medium transition ${
            statusFilter === 'ALL'
              ? 'bg-[#46319B] text-white shadow-xs'
              : 'text-[#4B4B53] hover:bg-[#F4F6F8] hover:text-[#15151B]'
          }`}
        >
          All ({allRegistrations.length})
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('APPROVED')}
          className={`px-4 py-2 rounded-lg text-[18px] md:text-[16px] font-medium transition ${
            statusFilter === 'APPROVED'
              ? 'bg-[#46319B] text-white shadow-xs'
              : 'text-[#4B4B53] hover:bg-[#F4F6F8] hover:text-[#15151B]'
          }`}
        >
          Approved ({allRegistrations.filter((r) => r.status === 'APPROVED').length})
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('REJECTED')}
          className={`px-4 py-2 rounded-lg text-[18px] md:text-[16px] font-medium transition ${
            statusFilter === 'REJECTED'
              ? 'bg-[#46319B] text-white shadow-xs'
              : 'text-[#4B4B53] hover:bg-[#F4F6F8] hover:text-[#15151B]'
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
              className="p-5 hover:border-[#46319B]/40 transition-all shadow-xs border border-[#E1E7EC]"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-xl font-bold text-gray-900">{reg.schoolName}</span>
                    {getStatusBadge(reg.status)}
                    <span className="text-[18px] md:text-[16px] bg-gray-100 text-gray-800 px-2 py-0.5 rounded-sm font-mono">
                      REG-{reg.id}
                    </span>
                  </div>

                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] flex items-center gap-2 flex-wrap">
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

                  <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                    Submitted <span className="font-medium text-gray-800">{reg.timeAgo}</span> by{' '}
                    <span className="font-semibold text-gray-900">{reg.contactName}</span> (
                    {reg.contactRole || 'Director'}, {reg.contactPhone})
                  </p>

                  {reg.status === 'REJECTED' && reg.rejectionReason && (
                    <div className="mt-2 text-[18px] md:text-[16px] bg-[#FFF0EB] text-[#9A3412] p-2.5 rounded-lg border border-[#C2410C]/30">
                      <strong>Rejection reason:</strong> {reg.rejectionReason}
                    </div>
                  )}

                  {reg.status === 'APPROVED' && reg.createdSchoolId && (
                    <p className="text-[18px] md:text-[16px] text-[#46319B] mt-1">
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
            {/* School Details */}
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-2">
              <h3 className="text-[18px] md:text-[16px] font-bold uppercase tracking-wider text-gray-800 mb-2 flex items-center gap-1.5">
                <span>🏫</span> School Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-[18px] md:text-[16px]">
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">School Name</span>
                  <span className="font-semibold text-gray-900">{selectedReg.schoolName}</span>
                </div>
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">Type</span>
                  <span className="text-gray-900">{selectedReg.schoolType || 'PRIVATE'}</span>
                </div>
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">City & Region</span>
                  <span className="text-gray-900">
                    {selectedReg.city}
                    {selectedReg.region ? `, ${selectedReg.region}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">School Phone</span>
                  <span className="font-mono text-gray-900">{selectedReg.schoolPhone}</span>
                </div>
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">Estimated Students</span>
                  <span className="text-gray-900">
                    {selectedReg.estimatedStudentCount ? `~${selectedReg.estimatedStudentCount}` : 'Not specified'}
                  </span>
                </div>
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">Address</span>
                  <span className="text-gray-900">{selectedReg.schoolAddress || 'Not specified'}</span>
                </div>
              </div>
            </div>

            {/* Contact Details */}
            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-2">
              <h3 className="text-[18px] md:text-[16px] font-bold uppercase tracking-wider text-gray-800 mb-2 flex items-center gap-1.5">
                <span>👤</span> Contact Person (School Admin)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-[18px] md:text-[16px]">
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">Full Name</span>
                  <span className="font-semibold text-gray-900">{selectedReg.contactName}</span>
                </div>
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">Role</span>
                  <span className="text-gray-900">{selectedReg.contactRole || 'Director'}</span>
                </div>
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">Phone (Login Username)</span>
                  <span className="font-mono font-medium text-gray-900">{selectedReg.contactPhone}</span>
                </div>
                <div>
                  <span className="text-[18px] md:text-[16px] text-[#4B4B53] block">Email</span>
                  <span className="text-gray-900">{selectedReg.contactEmail || 'Not specified'}</span>
                </div>
              </div>
            </div>

            {/* If Modal is in Review Mode and Not Rejecting */}
            {modalMode === 'REVIEW' && !isRejecting && (
              <div className="space-y-4">
                <div className="border-t border-gray-200 pt-4">
                  <h3 className="text-[18px] md:text-[16px] font-bold uppercase tracking-wider text-gray-800 mb-3 flex items-center gap-1.5">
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
                        hint="Starts upon approval"
                      />
                    </div>
                    <div>
                      <Input
                        label="Agreed fixed monthly rate (optional, ETB)"
                        type="number"
                        min="1"
                        step="0.01"
                        value={monthlyFee}
                        onChange={(e) => setMonthlyFee(e.target.value)}
                        hint="Leave blank for ETB 1,500 through 250 active students, then ETB 5 each. A fixed rate replaces that formula after trial."
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-[#F3F2F9] border border-[#E1E7EC] rounded-xl p-3 text-[18px] md:text-[16px] text-[#2A1B66]">
                  Approving creates the School and Admin account and sends credentials via email and SMS.
                </div>

                <div className="flex justify-between items-center pt-2">
                  <Button
                    variant="primary"
                    type="button"
                    onClick={() => setIsRejecting(true)}
                    disabled={reviewMutation.isPending}
                    className="bg-[#C2410C] hover:bg-[#9A2B00] text-white border-transparent"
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
                      className="bg-[#46319B] hover:bg-[#382580] text-white"
                    >
                      Approve School
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* If in Rejection view */}
            {modalMode === 'REVIEW' && isRejecting && (
              <div className="border-t border-[#C2410C]/30 pt-4 space-y-4">
                <div className="bg-[#FFF0EB] border border-[#C2410C]/30 rounded-xl p-3 text-[18px] md:text-[16px] text-[#9A3412]">
                  Rejecting declines this application and notifies the applicant via SMS.
                </div>

                <div>
                  <label className="block text-[18px] md:text-[16px] font-semibold text-[#15151B] mb-1">
                    Reason for Rejection *
                  </label>
                  <textarea
                    rows={3}
                    className="w-full border border-[#E1E7EC] rounded-lg p-2.5 text-[18px] md:text-[16px] outline-none focus:ring-2 focus:ring-[#C2410C] focus:border-[#C2410C]"
                    placeholder="Reason for rejection..."
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                  />
                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
                    Sent via SMS to {selectedReg.contactPhone}.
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
                      variant="primary"
                      onClick={handleReject}
                      loading={reviewMutation.isPending}
                      className="bg-[#C2410C] hover:bg-[#9A2B00] text-white border-transparent"
                    >
                      Confirm Rejection
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* If Modal is in View Mode */}
            {modalMode === 'VIEW' && (
              <div className="border-t border-[#E1E7EC] pt-4 space-y-3">
                <div className="flex justify-between text-[18px] md:text-[16px] text-[#4B4B53]">
                  <span>Status:</span>
                  <span>{getStatusBadge(selectedReg.status)}</span>
                </div>
                {selectedReg.approvedAt && (
                  <div className="flex justify-between text-[18px] md:text-[16px] text-[#4B4B53]">
                    <span>Reviewed At:</span>
                    <span className="font-medium text-[#15151B]">
                      {new Date(selectedReg.approvedAt).toLocaleString()}
                    </span>
                  </div>
                )}
                {selectedReg.rejectionReason && (
                  <div className="bg-[#FFF0EB] border border-[#C2410C]/30 rounded-xl p-3 text-[18px] md:text-[16px] text-[#9A3412]">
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
