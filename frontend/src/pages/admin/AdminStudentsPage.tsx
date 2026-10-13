import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getStudents, getActiveStudents, createStudent, updateStudent, deactivateStudent, reactivateStudent } from '../../api/students';
import { downloadStudentLedger } from '../../api/payments';
import { sendStudentReminder } from '../../api/reminders';
import type { Student } from '../../types';
import { useForm } from 'react-hook-form';
import { StudentFeeStatusModal } from '../../components/admin/StudentFeeStatusModal';
import { RecordPaymentModal } from '../../components/admin/RecordPaymentModal';
import { Button, Badge, Card, Input, Modal, Skeleton, EmptyState, QueryError, validateEthiopianPhone, validateName } from '../../components/common';

export const AdminStudentsPage = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [quickPayStudent, setQuickPayStudent] = useState<number | null>(null);
  const [quickPayFeeType, setQuickPayFeeType] = useState<number | null>(null);
  const [recordPaymentModalOpen, setRecordPaymentModalOpen] = useState(false);

  const [remindingStudentId, setRemindingStudentId] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const handleRemind = async (studentId: number) => {
    setRemindingStudentId(studentId);
    try {
      const res = await sendStudentReminder(studentId);
      setToastMessage({ text: res.data.data || 'Reminder sent to parent', type: 'success' });
    } catch (error: any) {
      const msg = error?.response?.data?.message || error?.message || 'Failed to send reminder';
      setToastMessage({ text: msg, type: 'error' });
    } finally {
      setRemindingStudentId(null);
    }
  };

  const handleQuickPay = (studentId: number, feeTypeId: number) => {
    setSelectedStudentId(null);
    setQuickPayStudent(studentId);
    setQuickPayFeeType(feeTypeId);
    setRecordPaymentModalOpen(true);
  };

  const studentsQuery = useQuery({
    queryKey: ['students', activeOnly],
    queryFn: async () => {
      const res = activeOnly ? await getActiveStudents() : await getStudents();
      return res.data;
    },
  });

  const createMut = useMutation({
    mutationFn: (payload: Partial<Student>) => createStudent(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['students'] }),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<Student> }) => updateStudent(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['students'] }),
  });

  const deactivateMut = useMutation({
    mutationFn: (id: number) => deactivateStudent(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['students'] }),
  });

  const reactivateMut = useMutation({
    mutationFn: (id: number) => reactivateStudent(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['students'] }),
  });

  const filtered = useMemo(() => {
    const list = studentsQuery.data ?? [];
    if (!search) return list;
    return list.filter(s => s.fullName.toLowerCase().includes(search.toLowerCase()));
  }, [studentsQuery.data, search]);

  const { register, handleSubmit, reset, formState: { errors } } = useForm<Partial<Student>>();

  useEffect(() => {
    if (!showModal) {
      setEditing(null);
      reset({});
    }
  }, [showModal, reset]);

  const openCreate = () => {
    setEditing(null);
    reset({});
    setShowModal(true);
  };

  const openEdit = (s: Student) => {
    setEditing(s);
    reset(s);
    setShowModal(true);
  };

  const onSubmit = (data: Partial<Student>) => {
    if (editing) {
      updateMut.mutate({ id: editing.id, payload: data });
    } else {
      createMut.mutate(data);
    }
    setShowModal(false);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Students Directory</h1>
          <p className="text-sm text-gray-500 mt-0.5">Manage enrolled students, parent contacts, and fee status</p>
        </div>
        <div>
          <Button variant="primary" size="md" onClick={openCreate}>
            <span>+</span> Add Student
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card padding="sm" className="border-gray-200">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex-1 w-full">
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search students by name..."
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none shrink-0 self-start sm:self-center px-1">
            <input
              type="checkbox"
              checked={activeOnly}
              onChange={e => setActiveOnly(e.target.checked)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Active only</span>
          </label>
        </div>
      </Card>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`p-4 rounded-lg text-sm flex items-center justify-between border ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="font-semibold">{toastMessage.type === 'success' ? '✓' : '✕'}</span>
            <span>{toastMessage.text}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className={`text-xs font-medium ml-4 ${
              toastMessage.type === 'success'
                ? 'text-emerald-700 hover:text-emerald-900'
                : 'text-red-700 hover:text-red-900'
            }`}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error State */}
      {studentsQuery.error && (
        <QueryError
          message="Failed to load students list. Please check your connection."
          onRetry={() => studentsQuery.refetch()}
        />
      )}

      {/* Loading Skeleton */}
      {studentsQuery.isLoading && (
        <Skeleton variant="table" rows={6} />
      )}

      {/* Table / Empty State */}
      {!studentsQuery.isLoading && !studentsQuery.error && (
        <Card padding="none" className="overflow-hidden border-gray-200">
          {filtered.length === 0 ? (
            <EmptyState
              icon="👥"
              title="No students yet"
              description="Add your first student to get started."
              action={{
                label: 'Add Student',
                onClick: openCreate,
              }}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600 min-w-[700px]">
                <thead className="bg-gray-50 text-gray-700 font-semibold border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Grade</th>
                    <th className="py-3 px-4">Parent Name</th>
                    <th className="py-3 px-4">Parent Phone</th>
                    <th className="py-3 px-4 text-center">Bus</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(s => (
                    <tr key={s.id} className="hover:bg-gray-50/70 transition">
                      <td className="py-3.5 px-4 font-medium text-gray-900">{s.fullName}</td>
                      <td className="py-3.5 px-4">{s.grade}</td>
                      <td className="py-3.5 px-4">{s.parentName}</td>
                      <td className="py-3.5 px-4 font-mono text-xs">{s.parentPhone}</td>
                      <td className="py-3.5 px-4 text-center">
                        <Badge variant={s.hasBus ? 'info' : 'neutral'}>
                          {s.hasBus ? 'Yes' : 'No'}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <Badge variant={s.isActive ? 'success' : 'error'}>
                          {s.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2">
                        <button
                          onClick={() => downloadStudentLedger(s.id, 'xlsx')}
                          className="p-1.5 text-gray-500 hover:text-gray-700 text-xs rounded hover:bg-gray-100 transition-colors"
                          title="Download payment ledger"
                        >
                          📋
                        </button>
                        {s.isActive && (
                          <button
                            title="Send payment reminder SMS"
                            onClick={() => handleRemind(s.id)}
                            disabled={remindingStudentId === s.id}
                            className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded text-sm font-medium disabled:opacity-50 transition-colors"
                          >
                            {remindingStudentId === s.id ? '...' : '📢'}
                          </button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedStudentId(s.id)}
                          className="text-blue-600 hover:text-blue-800 font-semibold"
                        >
                          View Fees
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(s)}
                        >
                          Edit
                        </Button>
                        {s.isActive ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deactivateMut.mutate(s.id)}
                            className="text-red-600 hover:text-red-800 hover:bg-red-50"
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => reactivateMut.mutate(s.id)}
                            className="text-green-600 hover:text-green-800 hover:bg-green-50"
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

      {/* Add / Edit Student Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'Edit Student' : 'Add Student'}
        size="md"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Full Name"
            {...register('fullName', {
              required: 'Full name is required',
              validate: (val) => validateName(val || '') || true,
            })}
            error={errors.fullName?.message}
            placeholder="e.g. Abebe Bikila"
            defaultValue={editing?.fullName}
          />
          <Input
            label="Grade"
            {...register('grade', { required: 'Grade is required' })}
            error={errors.grade?.message}
            placeholder="e.g. Grade 5"
            defaultValue={editing?.grade}
          />
          <Input
            label="Parent Name"
            {...register('parentName', {
              required: 'Parent name is required',
              validate: (val) => validateName(val || '') || true,
            })}
            error={errors.parentName?.message}
            placeholder="e.g. Bikila Kebede"
            defaultValue={editing?.parentName}
          />
          <Input
            label="Parent Phone"
            {...register('parentPhone', {
              required: 'Parent phone is required',
              validate: (val) => validateEthiopianPhone(val || '') || true,
            })}
            error={errors.parentPhone?.message}
            placeholder="e.g. 0911000000"
            defaultValue={editing?.parentPhone}
          />
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              {...register('hasBus')}
              defaultChecked={editing?.hasBus}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Uses School Bus Service</span>
          </label>
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <Button variant="ghost" size="md" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              loading={createMut.isPending || updateMut.isPending}
            >
              Save Student
            </Button>
          </div>
        </form>
      </Modal>

      {/* Student Fee Status Modal */}
      <StudentFeeStatusModal
        studentId={selectedStudentId}
        onClose={() => setSelectedStudentId(null)}
        onQuickPay={handleQuickPay}
      />

      {/* Record Payment Modal for Quick Pay */}
      <RecordPaymentModal
        isOpen={recordPaymentModalOpen}
        onClose={() => {
          setRecordPaymentModalOpen(false);
          setQuickPayStudent(null);
          setQuickPayFeeType(null);
        }}
        defaultStudentId={quickPayStudent}
        defaultFeeTypeId={quickPayFeeType}
      />
    </div>
  );
};

export default AdminStudentsPage;
