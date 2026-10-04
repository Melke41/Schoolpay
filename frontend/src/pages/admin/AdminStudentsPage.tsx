import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getStudents, getActiveStudents, createStudent, updateStudent, deactivateStudent, reactivateStudent } from '../../api/students';
import type { Student } from '../../types';
import { useForm } from 'react-hook-form';
import { StudentFeeStatusModal } from '../../components/admin/StudentFeeStatusModal';
import { RecordPaymentModal } from '../../components/admin/RecordPaymentModal';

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

  const { register, handleSubmit, reset } = useForm<Partial<Student>>();

  useEffect(() => {
    if (!showModal) {
      setEditing(null);
      reset();
    }
  }, [showModal, reset]);

  const openCreate = () => {
    setEditing(null);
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
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Students</h1>
        <div className="space-x-2">
          <button onClick={openCreate} className="bg-blue-600 text-white px-3 py-1 rounded">Add Student</button>
        </div>
      </div>

      <div className="mb-4 flex gap-3">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name" className="border p-2 rounded flex-1" />
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={activeOnly} onChange={e => setActiveOnly(e.target.checked)} /> Active only
        </label>
      </div>

      <div className="bg-white shadow rounded">
        <table className="w-full table-auto">
          <thead className="bg-gray-50">
            <tr>
              <th className="p-2 text-left">Name</th>
              <th className="p-2 text-left">Grade</th>
              <th className="p-2 text-left">Parent</th>
              <th className="p-2 text-left">Phone</th>
              <th className="p-2 text-left">Bus</th>
              <th className="p-2 text-left">Active</th>
              <th className="p-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {(filtered || []).map(s => (
              <tr key={s.id} className="border-t">
                <td className="p-2">{s.fullName}</td>
                <td className="p-2">{s.grade}</td>
                <td className="p-2">{s.parentName}</td>
                <td className="p-2">{s.parentPhone}</td>
                <td className="p-2">{s.hasBus ? 'Yes' : 'No'}</td>
                <td className="p-2">{s.isActive ? 'Yes' : 'No'}</td>
                <td className="p-2">
                  <button
                    onClick={() => setSelectedStudentId(s.id)}
                    className="mr-3 text-blue-600 hover:text-blue-800 text-sm font-semibold cursor-pointer"
                  >
                    View Fees
                  </button>
                  <button onClick={() => openEdit(s)} className="mr-2 text-gray-600 hover:text-gray-900 text-sm cursor-pointer">Edit</button>
                  {s.isActive ? (
                    <button onClick={() => deactivateMut.mutate(s.id)} className="text-red-600 hover:text-red-800 text-sm cursor-pointer">Deactivate</button>
                  ) : (
                    <button onClick={() => reactivateMut.mutate(s.id)} className="text-green-600 hover:text-green-800 text-sm cursor-pointer">Reactivate</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center">
          <div className="bg-white p-6 rounded w-96">
            <h2 className="text-lg font-semibold mb-3">{editing ? 'Edit Student' : 'Add Student'}</h2>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-2">
              <input {...register('fullName')} placeholder="Full name" className="w-full border p-2 rounded" defaultValue={editing?.fullName} />
              <input {...register('grade')} placeholder="Grade" className="w-full border p-2 rounded" defaultValue={editing?.grade} />
              <input {...register('parentName')} placeholder="Parent name" className="w-full border p-2 rounded" defaultValue={editing?.parentName} />
              <input {...register('parentPhone')} placeholder="Parent phone" className="w-full border p-2 rounded" defaultValue={editing?.parentPhone} />
              <label className="flex items-center gap-2">
                <input type="checkbox" {...register('hasBus')} defaultChecked={editing?.hasBus} /> Has bus
              </label>
              <div className="flex justify-end gap-2 mt-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-3 py-1 border rounded">Cancel</button>
                <button type="submit" className="px-3 py-1 bg-blue-600 text-white rounded">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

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
