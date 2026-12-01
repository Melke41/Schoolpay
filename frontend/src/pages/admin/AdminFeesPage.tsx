import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getAllFees, createFeeType, deactivateFeeType, reactivateFeeType } from '../../api/fees';
import type { FeeType } from '../../types';
import { useForm } from 'react-hook-form';
import { Button, Badge, Card, Input, Modal, Skeleton, EmptyState, QueryError, validateAmount } from '../../components/common';
import { showSuccess, showError, toastMessages, getErrorMessage } from '../../utils/toast';

export const AdminFeesPage = () => {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);

  const feesQuery = useQuery({
    queryKey: ['fees'],
    queryFn: async () => {
      const res = await getAllFees();
      return res.data;
    },
  });

  const createMut = useMutation({
    mutationFn: (payload: Partial<FeeType>) => createFeeType(payload),
    onSuccess: () => {
      showSuccess(toastMessages.feeCreated);
      queryClient.invalidateQueries({ queryKey: ['fees'] });
      setShowModal(false);
      reset();
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const deactivateMut = useMutation({
    mutationFn: (id: number) => deactivateFeeType(id),
    onSuccess: () => {
      showSuccess(toastMessages.feeDeactivated);
      queryClient.invalidateQueries({ queryKey: ['fees'] });
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const reactivateMut = useMutation({
    mutationFn: (id: number) => reactivateFeeType(id),
    onSuccess: () => {
      showSuccess('Fee type reactivated');
      queryClient.invalidateQueries({ queryKey: ['fees'] });
    },
    onError: (err: unknown) => {
      showError(getErrorMessage(err));
    },
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<Partial<FeeType>>();

  const onSubmit = (data: Partial<FeeType>) => {
    createMut.mutate({
      ...data,
      amount: Number(data.amount),
    });
  };

  const openCreate = () => {
    reset({
      type: 'TUITION',
    });
    setShowModal(true);
  };

  const feesList = feesQuery.data || [];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Fee Structure</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">Configure tuition, bus, and activity fees</p>
        </div>
        <div>
          <Button variant="primary" size="md" onClick={openCreate}>
            <span>+</span> Add Fee Type
          </Button>
        </div>
      </div>

      {/* Error State */}
      {feesQuery.error && (
        <QueryError
          message="Failed to load fee types. Please check your network connection."
          onRetry={() => feesQuery.refetch()}
        />
      )}

      {/* Loading Skeleton */}
      {feesQuery.isLoading && (
        <Skeleton variant="table" rows={4} />
      )}

      {/* Table / Empty State */}
      {!feesQuery.isLoading && !feesQuery.error && (
        <Card padding="none" className="border-gray-200 overflow-hidden">
          {feesList.length === 0 ? (
            <EmptyState
              icon="💰"
              title="No fee types configured"
              description="Set up your school's fee structure to start recording payments."
              action={{
                label: 'Add Fee Type',
                onClick: openCreate,
              }}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[18px] md:text-[16px] text-[#4B4B53] min-w-[650px]">
                <thead className="bg-gray-50 text-gray-800 font-semibold border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Academic Year</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {feesList.map((f) => (
                    <tr key={f.id} className="hover:bg-gray-50/80 transition">
                      <td className="py-3.5 px-4 font-medium text-gray-900">{f.name}</td>
                      <td className="py-3.5 px-4 font-semibold text-gray-900">
                        ETB {Number(f.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={f.type === 'TUITION' ? 'info' : 'success'}>
                          {f.type}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">{f.academicYear}</td>
                      <td className="py-3.5 px-4 text-center">
                        <Badge variant={f.isActive ? 'success' : 'error'}>
                          {f.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {f.isActive ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deactivateMut.mutate(f.id)}
                            disabled={deactivateMut.isPending}
                            className="text-[#9A3412] hover:text-[#C2410C] hover:bg-[#FFF0EB]"
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => reactivateMut.mutate(f.id)}
                            disabled={reactivateMut.isPending}
                            className="text-[#46319B] hover:text-[#2A1B66] hover:bg-[#F3F2F9]"
                          >
                            Reactivate
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Add Fee Type Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Add Fee Type"
        size="md"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Fee Name"
            {...register('name', { required: true })}
            placeholder="e.g. Grade 1-4 Tuition"
            required
          />

          <Input
            label="Amount (ETB)"
            {...register('amount', {
              required: 'Amount is required',
              validate: (val) => validateAmount(val ?? '') || true,
            })}
            error={errors.amount?.message}
            placeholder="e.g. 1500.00"
            type="number"
            step="0.01"
            required
          />

          <div>
            <label className="block text-[18px] md:text-[16px] font-medium text-gray-700 mb-1">Fee Category</label>
            <select
              {...register('type', { required: true })}
              className="w-full border border-[#E1E7EC] rounded-lg px-3 py-2 text-[18px] md:text-[16px] focus:ring-2 focus:ring-[#46319B] focus:border-[#46319B] outline-none transition-colors"
              defaultValue="TUITION"
            >
              <option value="TUITION">TUITION</option>
              <option value="BUS">BUS</option>
            </select>
          </div>

          <Input
            label="Academic Year"
            {...register('academicYear', { required: true })}
            placeholder="e.g. 2024/2025"
            required
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <Button
              variant="ghost"
              size="md"
              type="button"
              onClick={() => setShowModal(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              loading={createMut.isPending}
            >
              Save Fee Type
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AdminFeesPage;
