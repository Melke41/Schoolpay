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
  type CsvImportResult
} from '../../api/students';
import { downloadStudentLedger } from '../../api/payments';
import { sendStudentReminder } from '../../api/reminders';
import type { Student } from '../../types';
import { useForm } from 'react-hook-form';
import { StudentFeeStatusModal } from '../../components/admin/StudentFeeStatusModal';
import { RecordPaymentModal } from '../../components/admin/RecordPaymentModal';
import { Button, Badge, Card, Input, Modal, Skeleton, EmptyState, QueryError, validateEthiopianPhone, validateName, Pagination } from '../../components/common';

export const AdminStudentsPage = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [showModal, setShowModal] = useState(false);

  // CSV Import State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importResult, setImportResult] = useState<CsvImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [showErrorsList, setShowErrorsList] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } }; message?: string };
      const msg = err.response?.data?.message || err.message || 'Failed to send reminder';
      setToastMessage({ text: msg, type: 'error' });
    } finally {
      setRemindingStudentId(null);
    }
  };

  const handleFile = async (file: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setImportError('Please select a .csv file');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImportError('CSV file must be under 5MB');
      return;
    }

    setImporting(true);
    setImportError(null);
    setImportResult(null);

    try {
      const response = await importStudentsCsv(file);
      setImportResult(response.data.data);
      queryClient.invalidateQueries({ queryKey: ['students'] });
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } }; message?: string };
      setImportError(
        err.response?.data?.message || err.message || 'Import failed. Please check your CSV file.'
      );
    } finally {
      setImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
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
      setImportError('Please drop a .csv file');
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
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setImportResult(null);
              setImportError(null);
              setShowImportModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 border border-emerald-600 text-emerald-700 bg-white hover:bg-emerald-50 rounded-lg text-sm font-medium transition-colors shadow-sm"
          >
            <span>📥</span> Import CSV
          </button>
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

      {/* Count display & subtle loading indicator */}
      {pagedData && (
        <p className="text-sm text-gray-500 mb-2">
          {pagedData.totalElements} students total
          {debouncedSearch && ` · filtered by "${debouncedSearch}"`}
        </p>
      )}
      {studentsQuery.isFetching && !studentsQuery.isLoading && (
        <div className="text-xs text-gray-400 text-right mb-1">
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
                  {students.map(s => (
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

      {/* CSV Import Modal */}
      <Modal
        isOpen={showImportModal}
        onClose={() => {
          if (!importing) {
            setShowImportModal(false);
            setImportResult(null);
            setImportError(null);
          }
        }}
        title={importResult ? 'Import Complete!' : 'Import Students from CSV'}
        size="lg"
      >
        <div className="space-y-4">
          {!importResult ? (
            <>
              <p className="text-sm text-gray-600">
                Upload a CSV file containing your student records to import them in bulk.
              </p>

              {/* Template Download Card */}
              <div className="flex items-center justify-between p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-lg">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">📄</span>
                  <div>
                    <p className="text-sm font-semibold text-emerald-950">Download CSV Template</p>
                    <p className="text-xs text-emerald-700">Pre-formatted header and sample rows ready to use</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadImportTemplate();
                    } catch (e: unknown) {
                      setImportError('Failed to download template. Please try again.');
                    }
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-medium transition shadow-sm flex items-center gap-1.5"
                >
                  <span>📥</span> Download Template
                </button>
              </div>

              {/* CSV Format Guide */}
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs space-y-1 text-gray-600">
                <span className="font-semibold text-gray-800">CSV Format Required:</span>
                <p className="font-mono text-gray-700">
                  full_name, grade, parent_name, parent_phone, has_bus (optional)
                </p>
                <p className="text-gray-500">
                  Required columns: full name, grade, parent name, parent phone (e.g. 09XXXXXXXX).
                </p>
              </div>

              {/* Error Message */}
              {importError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-start gap-2">
                  <span className="font-bold">⚠️</span>
                  <div className="flex-1">{importError}</div>
                  <button
                    onClick={() => setImportError(null)}
                    className="text-xs text-red-500 hover:text-red-700"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Drag and Drop Zone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => !importing && fileInputRef.current?.click()}
                className={`relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                  dragOver
                    ? 'border-emerald-500 bg-emerald-50/50 scale-[1.01]'
                    : 'border-gray-300 hover:border-gray-400 bg-gray-50/40 hover:bg-gray-50'
                } ${importing ? 'pointer-events-none opacity-60' : ''}`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={handleFileInputChange}
                  disabled={importing}
                />

                {importing ? (
                  <div className="flex flex-col items-center justify-center space-y-2 py-4">
                    <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-sm font-medium text-gray-700">Importing students from CSV...</p>
                    <p className="text-xs text-gray-500">Validating and saving records, please wait.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 text-2xl">
                      📂
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-800">
                        Drop CSV file here or <span className="text-emerald-600 font-semibold underline">Browse Files</span>
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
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
                  disabled={importing}
                >
                  Cancel
                </Button>
              </div>
            </>
          ) : (
            <>
              {/* Import Results View */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-center">
                  <div className="text-2xl font-bold text-emerald-700">{importResult.successCount}</div>
                  <div className="text-xs font-semibold text-emerald-800 mt-0.5">✅ Imported</div>
                </div>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-center">
                  <div className="text-2xl font-bold text-amber-700">{importResult.skippedCount}</div>
                  <div className="text-xs font-semibold text-amber-800 mt-0.5">⏭ Skipped (Duplicates)</div>
                </div>
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-center">
                  <div className="text-2xl font-bold text-red-700">{importResult.errorCount}</div>
                  <div className="text-xs font-semibold text-red-800 mt-0.5">❌ Errors</div>
                </div>
              </div>

              {/* Imported preview */}
              {importResult.importedNames && importResult.importedNames.length > 0 && (
                <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-lg space-y-1">
                  <div className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
                    Imported Students Include:
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    {importResult.importedNames.join(', ')}
                    {importResult.successCount > importResult.importedNames.length && (
                      <span className="font-semibold text-gray-700">
                        {' '}... and {importResult.successCount - importResult.importedNames.length} more
                      </span>
                    )}
                  </p>
                </div>
              )}

              {/* Errors Breakdown */}
              {importResult.errors && importResult.errors.length > 0 && (
                <div className="border border-red-200 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowErrorsList(!showErrorsList)}
                    className="w-full flex items-center justify-between p-3 bg-red-50/70 text-left hover:bg-red-50 transition"
                  >
                    <span className="text-xs font-bold text-red-800 uppercase tracking-wide">
                      Errors ({importResult.errors.length}) — Click to {showErrorsList ? 'hide' : 'view'} details
                    </span>
                    <span className="text-xs text-red-700">{showErrorsList ? '▲' : '▼'}</span>
                  </button>

                  {showErrorsList && (
                    <div className="max-h-48 overflow-y-auto divide-y divide-red-100 bg-white">
                      {importResult.errors.map((err, idx) => (
                        <div key={idx} className="p-2.5 text-xs space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 bg-red-100 text-red-800 font-semibold rounded text-[10px]">
                              Row {err.rowNumber}
                            </span>
                            <span className="text-red-700 font-medium">{err.errorMessage}</span>
                          </div>
                          {err.rowData && (
                            <p className="font-mono text-[11px] text-gray-500 truncate pl-1">
                              {err.rowData}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setImportResult(null);
                    setImportError(null);
                    setShowErrorsList(false);
                  }}
                >
                  Import Another File
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setShowImportModal(false);
                    setImportResult(null);
                    setImportError(null);
                    setShowErrorsList(false);
                  }}
                >
                  Done
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default AdminStudentsPage;
