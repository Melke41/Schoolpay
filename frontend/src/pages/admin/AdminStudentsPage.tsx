import { useAuthStore } from '../../store/authStore';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { 
  getStudents, 
  createStudent, 
  updateStudent, 
  deactivateStudent, 
  reactivateStudent,
  importStudentsCsv,
  downloadImportTemplate,
  getImportJobStatus,
  type ImportJob,
  type CsvRowError
} from '../../api/students';
import { downloadStudentLedger } from '../../api/payments';
import { sendStudentReminder } from '../../api/reminders';
import type { Student } from '../../types';
import { useForm } from 'react-hook-form';
import { StudentFeeStatusModal } from '../../components/admin/StudentFeeStatusModal';
import { RecordPaymentModal } from '../../components/admin/RecordPaymentModal';
import { Button, Badge, Card, Input, Modal, Skeleton, EmptyState, QueryError, validateEthiopianPhone, validateName, Pagination } from '../../components/common';
import { showSuccess, showError, showInfo, toastMessages, getErrorMessage } from '../../utils/toast';

export const AdminStudentsPage = () => {
  const profile = useAuthStore(state => state.user?.staffProfile);
  const director = profile === 'DIRECTOR';
  const canEnroll = director || profile === 'REGISTRAR';
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [showModal, setShowModal] = useState(false);

  // CSV Import State
  const [showImportModal, setShowImportModal] = useState(false);
  const [currentJobId, setCurrentJobId] = useState<number | null>(null);
  const hasNotifiedCompleteRef = useRef(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [quickPayStudent, setQuickPayStudent] = useState<number | null>(null);
  const [quickPayFeeType, setQuickPayFeeType] = useState<number | null>(null);
  const [recordPaymentModalOpen, setRecordPaymentModalOpen] = useState(false);

  const [remindingStudentId, setRemindingStudentId] = useState<number | null>(null);

  // Start import mutation
  const startImportMutation = useMutation({
    mutationFn: importStudentsCsv,
    onSuccess: (response) => {
      const job = response.data.data as ImportJob;
      hasNotifiedCompleteRef.current = false;
      setCurrentJobId(job.id);
      showInfo(`Processing ${job.totalRows} rows...`);
    },
    onError: (error: unknown) => {
      showError(getErrorMessage(error));
    }
  });

  // Poll for progress while job is running
  const { data: jobData } = useQuery({
    queryKey: ['import-job', currentJobId],
    queryFn: () => getImportJobStatus(currentJobId!),
    enabled: !!currentJobId,
    refetchInterval: (query) => {
      const status = query.state.data?.data?.data?.status;
      if (status === 'COMPLETE' || status === 'FAILED') {
        return false;
      }
      return 1000; // poll every second
    },
  });

  const job = jobData?.data?.data as ImportJob | null;

  useEffect(() => {
    if (job?.status === 'COMPLETE' && !hasNotifiedCompleteRef.current) {
      hasNotifiedCompleteRef.current = true;
      queryClient.invalidateQueries({ queryKey: ['students'] });
      showSuccess(`${job.successCount} students imported!`);
    } else if (job?.status === 'FAILED' && !hasNotifiedCompleteRef.current) {
      hasNotifiedCompleteRef.current = true;
      showError('Import failed');
    }
  }, [job?.status, job?.successCount, queryClient]);

  // Progress percentage
  const progress = job?.totalRows 
    ? Math.round((job.processedRows / job.totalRows) * 100)
    : 0;

  const handleRemind = async (studentId: number) => {
    setRemindingStudentId(studentId);
    try {
      const res = await sendStudentReminder(studentId);
      showSuccess(res.data.data || toastMessages.reminderSent);
    } catch (error: unknown) {
      showError(getErrorMessage(error));
    } finally {
      setRemindingStudentId(null);
    }
  };

  const handleFile = (file: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      showError('Please select a .csv file');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showError('CSV file must be under 5MB');
      return;
    }

    startImportMutation.mutate(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file && file.name.toLowerCase().endsWith('.csv')) {
      handleFile(file);
    } else {
      showError('Please drop a .csv file');
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
  };

  const handleQuickPay = (studentId: number, feeTypeId: number) => {
    setSelectedStudentId(null);
    setQuickPayStudent(studentId);
    setQuickPayFeeType(feeTypeId);
    setRecordPaymentModalOpen(true);
  };

  const [page, setPage] = useState(0);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Reset to page 0 when search changes
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(0); // always go back to first page
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const studentsQuery = useQuery({
    queryKey: ['students', page, debouncedSearch],
    queryFn: () => getStudents({ 
      page, 
      size: 20,
      search: debouncedSearch || undefined,
    }),
    placeholderData: keepPreviousData, // v5 syntax
  });

  const pagedData = studentsQuery.data?.data?.data;
  const students = pagedData?.content ?? [];

  const createMut = useMutation({
    mutationFn: (payload: Partial<Student>) => createStudent(payload),
    onSuccess: () => {
      showSuccess(toastMessages.studentCreated);
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (error: unknown) => {
      showError(getErrorMessage(error));
    },
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<Student> }) => updateStudent(id, payload),
    onSuccess: () => {
      showSuccess(toastMessages.studentUpdated);
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (error: unknown) => {
      showError(getErrorMessage(error));
    },
  });

  const deactivateMut = useMutation({
    mutationFn: (id: number) => deactivateStudent(id),
    onSuccess: () => {
      showSuccess(toastMessages.studentDeactivated);
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (error: unknown) => {
      showError(getErrorMessage(error));
    },
  });

  const reactivateMut = useMutation({
    mutationFn: (id: number) => reactivateStudent(id),
    onSuccess: () => {
      showSuccess(toastMessages.studentReactivated);
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (error: unknown) => {
      showError(getErrorMessage(error));
    },
  });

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

  if (studentsQuery.isLoading) {
    return (
      <div className="p-6">
        {/* Header */}
        <div className="flex justify-between items-center mb-6 animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-32" />
          <div className="flex gap-2">
            <div className="h-9 bg-gray-200 rounded-lg w-28" />
            <div className="h-9 bg-gray-200 rounded-lg w-28" />
          </div>
        </div>

        {/* Search bar */}
        <div className="h-10 bg-gray-200 rounded-lg mb-4 animate-pulse" />

        {/* Table */}
        <Skeleton variant="table" rows={10} />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Students Directory</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5">Enrolled students, parent contacts, and fee status</p>
        </div>
        <div className="flex items-center gap-3">
          {(director) && <button
            onClick={() => {
              setCurrentJobId(null);
              setShowImportModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 border border-[#46319B] text-[#46319B] bg-white hover:bg-[#F3F2F9] rounded-lg text-[18px] md:text-[16px] font-medium transition-colors shadow-sm"
          >
            <span>📥</span> Import CSV
          </button>}
          {(canEnroll) && <Button variant="primary" size="md" onClick={openCreate}>
            <span>+</span> Add Student
          </Button>}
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
          <label className="flex items-center gap-2 text-[18px] md:text-[16px] text-gray-700 cursor-pointer select-none shrink-0 self-start sm:self-center px-1">
            <input
              type="checkbox"
              checked={activeOnly}
              onChange={e => setActiveOnly(e.target.checked)}
              className="rounded border-[#E1E7EC] text-[#46319B] focus:ring-[#46319B]"
            />
            <span>Active only</span>
          </label>
        </div>
      </Card>

      {/* Error State */}
      {studentsQuery.error && (
        <QueryError
          message="Failed to load students list. Please check your connection."
          onRetry={() => studentsQuery.refetch()}
        />
      )}

      {/* Count display & subtle loading indicator */}
      {pagedData && (
        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-2">
          {pagedData.totalElements} students total
          {debouncedSearch && ` · filtered by "${debouncedSearch}"`}
        </p>
      )}
      {studentsQuery.isFetching && !studentsQuery.isLoading && (
        <div className="text-[18px] md:text-[16px] text-[#4B4B53] text-right mb-1">
          Updating...
        </div>
      )}

      {/* Table / Empty State */}
      {!studentsQuery.isLoading && !studentsQuery.error && (
        <Card padding="none" className="overflow-hidden border-gray-200">
          {students.length === 0 ? (
            <EmptyState
              icon="👥"
              title="No students yet"
              description={canEnroll ? "Add your first student to get started." : "No matching student records."}
              action={canEnroll ? {
                label: 'Add Student',
                onClick: openCreate,
              } : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[18px] md:text-[16px] text-[#4B4B53] min-w-[700px]">
                <thead className="bg-gray-50 text-gray-800 font-semibold border-b border-gray-200">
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
                  {students.map(s => (
                    <tr key={s.id} className="hover:bg-gray-50/70 transition">
                      <td className="py-3.5 px-4 font-medium text-gray-900">{s.fullName}</td>
                      <td className="py-3.5 px-4">{s.grade}</td>
                      <td className="py-3.5 px-4">{s.parentName}</td>
                      <td className="py-3.5 px-4 font-mono text-[18px] md:text-[16px]">{s.parentPhone}</td>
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
                        {(director || profile === 'ACCOUNTANT') && <button
                          onClick={() => downloadStudentLedger(s.id, 'xlsx')}
                          className="p-1.5 text-[#4B4B53] hover:text-gray-900 text-[18px] md:text-[16px] rounded hover:bg-gray-100 transition-colors"
                          title="Download payment ledger"
                        >
                          📋
                        </button>}
                        {director && s.isActive && (
                          <button
                            title="Send payment reminder SMS"
                            onClick={() => handleRemind(s.id)}
                            disabled={remindingStudentId === s.id}
                            className="p-1.5 text-[#9A3412] hover:text-[#C2410C] hover:bg-[#FFF0EB] rounded text-[18px] md:text-[16px] font-medium disabled:opacity-50 transition-colors"
                          >
                            {remindingStudentId === s.id ? '...' : '📢'}
                          </button>
                        )}
                        {(profile !== 'REGISTRAR') && <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedStudentId(s.id)}
                          className="text-[#46319B] hover:text-[#2A1B66] font-semibold"
                        >
                          View Fees
                        </Button>}
                        {(canEnroll) && <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(s)}
                        >
                          Edit
                        </Button>}
                        {director && (s.isActive ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deactivateMut.mutate(s.id)}
                            className="text-[#9A3412] hover:text-[#C2410C] hover:bg-[#FFF0EB]"
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => reactivateMut.mutate(s.id)}
                            className="text-[#46319B] hover:text-[#2A1B66] hover:bg-[#F3F2F9]"
                          >
                            Reactivate
                          </Button>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination
                page={pagedData?.page ?? 0}
                totalPages={pagedData?.totalPages ?? 0}
                totalElements={pagedData?.totalElements ?? 0}
                size={20}
                onPageChange={setPage}
                isLoading={studentsQuery.isLoading}
              />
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
          <label className="flex items-center gap-2 text-[18px] md:text-[16px] text-gray-700 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              {...register('hasBus')}
              defaultChecked={editing?.hasBus}
              className="rounded border-[#E1E7EC] text-[#46319B] focus:ring-[#46319B]"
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

      {/* CSV Import Modal */}
      <Modal
        isOpen={showImportModal}
        onClose={() => {
          if (!startImportMutation.isPending && (!job || job.status === 'COMPLETE' || job.status === 'FAILED')) {
            setShowImportModal(false);
            setCurrentJobId(null);
          } else {
            setShowImportModal(false);
          }
        }}
        title={job?.status === 'COMPLETE' ? 'Import Complete!' : 'Import Students from CSV'}
        size="lg"
      >
        <div className="space-y-4">
          {!currentJobId ? (
            <>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                Upload a CSV file to import student records in bulk.
              </p>

              {/* Template Download Card */}
              <div className="flex items-center justify-between p-3.5 bg-[#F3F2F9] border border-[#46319B]/20 rounded-lg">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">📄</span>
                  <div>
                    <p className="text-[18px] md:text-[16px] font-semibold text-[#2A1B66]">Download CSV Template</p>
                    <p className="text-[18px] md:text-[16px] text-[#46319B]">Pre-formatted sample rows</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadImportTemplate();
                    } catch {
                      showError('Failed to download template. Please try again.');
                    }
                  }}
                  className="px-3.5 py-2 bg-[#46319B] hover:bg-[#382580] text-white rounded-md text-[18px] md:text-[16px] font-medium transition shadow-sm flex items-center gap-1.5"
                >
                  <span>📥</span> Download Template
                </button>
              </div>

              {/* CSV Format Guide */}
              <div className="p-3 bg-[#F4F6F8] border border-[#E1E7EC] rounded-lg text-[18px] md:text-[16px] space-y-1 text-[#4B4B53]">
                <span className="font-semibold text-[#15151B]">CSV Format Required:</span>
                <p className="font-mono text-[#15151B]">
                  full_name, grade, parent_name, parent_phone, has_bus (optional)
                </p>
                <p className="text-[#4B4B53]">
                  Required: full name, grade, parent name, parent phone (e.g. 09XXXXXXXX).
                </p>
              </div>

              {/* Drag and Drop Zone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => !startImportMutation.isPending && fileInputRef.current?.click()}
                className={`relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                  dragOver
                    ? 'border-[#46319B] bg-[#F3F2F9] scale-[1.01]'
                    : 'border-[#E1E7EC] hover:border-[#4B4B53] bg-[#F4F6F8] hover:bg-white'
                } ${startImportMutation.isPending ? 'pointer-events-none opacity-60' : ''}`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={handleFileInputChange}
                  disabled={startImportMutation.isPending}
                />

                {startImportMutation.isPending ? (
                  <div className="flex flex-col items-center justify-center space-y-2 py-4">
                    <div className="w-8 h-8 border-2 border-[#46319B] border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-[18px] md:text-[16px] font-medium text-[#15151B]">Starting import...</p>
                    <p className="text-[18px] md:text-[16px] text-[#4B4B53]">Queueing file for background processing.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="w-12 h-12 mx-auto rounded-full bg-[#F3F2F9] flex items-center justify-center text-[#46319B] text-2xl">
                      📂
                    </div>
                    <div>
                      <p className="text-[18px] md:text-[16px] font-medium text-[#15151B]">
                        Drop CSV file here or <span className="text-[#46319B] font-semibold underline">Browse Files</span>
                      </p>
                      <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
                        Max 5MB · CSV files only
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => setShowImportModal(false)}
                  disabled={startImportMutation.isPending}
                >
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <>
              {/* Progress and Real-time Job Status */}
              {job && (
                <div className="mt-2">
                  {/* Status */}
                  <div className="flex justify-between items-center text-[18px] md:text-[16px] mb-3">
                    <span className="text-[#4B4B53] font-medium">
                      {job.status === 'QUEUED' && 'Waiting to start...'}
                      {job.status === 'PROCESSING' && 'Processing rows...'}
                      {job.status === 'COMPLETE' && 'Import complete!'}
                      {job.status === 'FAILED' && 'Import failed'}
                    </span>
                    <span className="text-gray-900 font-mono font-bold">
                      {job.processedRows} / {job.totalRows} ({progress}%)
                    </span>
                  </div>

                  {/* Counts */}
                  {(job.status === 'PROCESSING' || job.status === 'COMPLETE' || job.status === 'FAILED') && (
                    <div className="grid grid-cols-3 gap-2 text-center mb-4">
                      <div className="bg-[#F3F2F9] rounded-lg p-2.5 border border-[#46319B]/20">
                        <p className="text-xl font-bold text-[#46319B]">
                          {job.successCount}
                        </p>
                        <p className="text-[18px] md:text-[16px] font-semibold text-[#46319B]">
                          Imported
                        </p>
                      </div>
                      <div className="bg-[#F4F6F8] rounded-lg p-2.5 border border-[#E1E7EC]">
                        <p className="text-xl font-bold text-[#4B4B53]">
                          {job.skippedCount}
                        </p>
                        <p className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53]">
                          Skipped
                        </p>
                      </div>
                      <div className="bg-[#FFF0EB] rounded-lg p-2.5 border border-[#C2410C]/30">
                        <p className="text-xl font-bold text-[#9A3412]">
                          {job.errorCount}
                        </p>
                        <p className="text-[18px] md:text-[16px] font-semibold text-[#9A3412]">
                          Errors
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Error details */}
                  {job.status === 'COMPLETE' && job.errorsJson && (() => {
                    try {
                      const errors = JSON.parse(job.errorsJson) as CsvRowError[];
                      if (!errors || errors.length === 0) return null;
                      return (
                        <div className="mt-3">
                          <p className="text-[18px] md:text-[16px] font-medium text-[#15151B] mb-2">
                            Error Details ({errors.length}):
                          </p>
                          <div className="max-h-36 overflow-y-auto space-y-1.5 border border-[#C2410C]/30 rounded-lg p-2 bg-[#FFF0EB]">
                            {errors.map((err) => (
                              <div
                                key={err.rowNumber}
                                className="text-[18px] md:text-[16px] bg-white border border-[#C2410C]/20 rounded p-2 text-[#9A3412] space-y-0.5"
                              >
                                <span className="font-semibold text-[#9A3412]">
                                  Row {err.rowNumber}:
                                </span>{' '}
                                {err.errorMessage}
                                {err.rowData && (
                                  <p className="text-[18px] md:text-[16px] text-[#4B4B53] font-mono truncate">
                                    {err.rowData}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    } catch {
                      return null;
                    }
                  })()}

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 mt-4">
                    {job.status === 'COMPLETE' || job.status === 'FAILED' ? (
                      <>
                        <Button
                          variant="secondary"
                          size="md"
                          onClick={() => {
                            setCurrentJobId(null);
                          }}
                        >
                          Import Another File
                        </Button>
                        <Button
                          variant="primary"
                          size="md"
                          onClick={() => {
                            setShowImportModal(false);
                            setCurrentJobId(null);
                          }}
                        >
                          Done
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="ghost"
                        size="md"
                        onClick={() => {
                          setShowImportModal(false);
                        }}
                      >
                        Close (Runs in Background)
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default AdminStudentsPage;
