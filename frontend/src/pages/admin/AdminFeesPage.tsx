import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getAllFees, createFeeType, deactivateFeeType, reactivateFeeType } from '../../api/fees';
import type { FeeType } from '../../types';
import { useForm } from 'react-hook-form';

export const AdminFeesPage = () => {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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
      queryClient.invalidateQueries({ queryKey: ['fees'] });
      setShowModal(false);
      reset();
      setFormError(null);
    },
    onError: (err: any) => {
      setFormError(err?.response?.data?.message || 'Failed to create fee type');
    },
  });

  const deactivateMut = useMutation({
    mutationFn: (id: number) => deactivateFeeType(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fees'] }),
  });

  const reactivateMut = useMutation({
    mutationFn: (id: number) => reactivateFeeType(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fees'] }),
  });

  const { register, handleSubmit, reset } = useForm<Partial<FeeType>>();

  const onSubmit = (data: Partial<FeeType>) => {
    createMut.mutate({
      ...data,
      amount: Number(data.amount),
    });
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Fee Types</h1>
          <p className="text-sm text-gray-500 mt-1">Configure tuition, bus, and activity fees for your school</p>
        </div>
        <button
          onClick={() => {
            setFormError(null);
            reset();
            setShowModal(true);
          }}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-lg shadow-sm transition"
        >
          + Add Fee Type
        </button>
      </div>

      <div className="bg-white shadow rounded-lg border border-gray-200 overflow-hidden">
        <table className="w-full text-left text-sm text-gray-600">
          <thead className="bg-gray-50 text-gray-700 font-semibold border-b border-gray-200">
            <tr>
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-4">Amount (ETB)</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Academic Year</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {feesQuery.isLoading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-gray-400">
                  Loading fee types...
                </td>
              </tr>
            ) : (feesQuery.data || []).length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-gray-400">
                  No fee types configured yet. Click &quot;Add Fee Type&quot; to create one.
                </td>
              </tr>
            ) : (
              (feesQuery.data || []).map((f) => (
                <tr key={f.id} className="hover:bg-gray-50/80 transition">
                  <td className="py-3 px-4 font-medium text-gray-900">{f.name}</td>
                  <td className="py-3 px-4 font-semibold text-gray-900">
                    ETB {Number(f.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-4">
                    {f.type === 'TUITION' ? (
                      <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-1 rounded">
                        TUITION
                      </span>
                    ) : (
                      <span className="bg-green-100 text-green-800 text-xs font-semibold px-2.5 py-1 rounded">
                        BUS
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4">{f.academicYear}</td>
                  <td className="py-3 px-4">
                    {f.isActive ? (
                      <span className="bg-green-100 text-green-800 text-xs font-medium px-2.5 py-0.5 rounded-full inline-flex items-center">
                        Active
                      </span>
                    ) : (
                      <span className="bg-red-100 text-red-800 text-xs font-medium px-2.5 py-0.5 rounded-full inline-flex items-center">
                        Inactive
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {f.isActive ? (
                      <button
                        onClick={() => deactivateMut.mutate(f.id)}
                        disabled={deactivateMut.isPending}
                        className="text-red-600 hover:text-red-800 font-medium text-xs py-1 px-2.5 rounded border border-red-200 hover:bg-red-50 transition"
                      >
                        Deactivate
                      </button>
                    ) : (
                      <button
                        onClick={() => reactivateMut.mutate(f.id)}
                        disabled={reactivateMut.isPending}
                        className="text-green-600 hover:text-green-800 font-medium text-xs py-1 px-2.5 rounded border border-green-200 hover:bg-green-50 transition"
                      >
                        Reactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-xl shadow-xl w-full max-w-md border border-gray-100">
            <h2 className="text-xl font-bold text-gray-900 mb-1">Add Fee Type</h2>
            <p className="text-xs text-gray-500 mb-4">Set up a fee applicable to your school&apos;s students.</p>

            {formError && (
              <div className="mb-4 p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Fee Name</label>
                <input
                  {...register('name', { required: true })}
                  placeholder="e.g. Grade 1-4 Tuition"
                  className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Amount (ETB)</label>
                <input
                  {...register('amount', { required: true })}
                  placeholder="e.g. 1500.00"
                  type="number"
                  step="0.01"
                  className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Fee Type</label>
                <select
                  {...register('type', { required: true })}
                  className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  defaultValue="TUITION"
                >
                  <option value="TUITION">TUITION</option>
                  <option value="BUS">BUS</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Academic Year</label>
                <input
                  {...register('academicYear', { required: true })}
                  placeholder="e.g. 2024/2025"
                  className="w-full border border-gray-300 p-2.5 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 mt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMut.isPending}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition shadow-sm"
                >
                  {createMut.isPending ? 'Saving...' : 'Save Fee Type'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
