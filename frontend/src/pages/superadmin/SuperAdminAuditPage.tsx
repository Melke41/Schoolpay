import { useState, useEffect } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { getSuperAdminAuditLogs, type AuditLogEntry } from '../../api/audit';
import { Pagination } from '../../components/common';

export const SuperAdminAuditPage = () => {
  const [filter, setFilter] = useState<string>('ALL');
  const [searchPhone, setSearchPhone] = useState<string>('');
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [filter, searchPhone]);

  const { data: response, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['superadmin-audit-logs', page],
    queryFn: () => getSuperAdminAuditLogs({ page, size: 50 }),
    placeholderData: keepPreviousData,
    staleTime: 30000,
    refetchInterval: 30000,
  });

  const pagedData = response?.data?.data;
  const logs: AuditLogEntry[] = pagedData?.content ?? [];

  const filteredLogs = logs.filter((log) => {
    const matchesFilter = filter === 'ALL' || log.resourceType === filter;
    const matchesSearch =
      !searchPhone ||
      (log.actorPhone && log.actorPhone.toLowerCase().includes(searchPhone.toLowerCase())) ||
      (log.description && log.description.toLowerCase().includes(searchPhone.toLowerCase())) ||
      (log.action && log.action.toLowerCase().includes(searchPhone.toLowerCase())) ||
      (log.schoolId && String(log.schoolId).includes(searchPhone));
    return matchesFilter && matchesSearch;
  });

  const getBadgeStyle = (action: string, resourceType: string | null, success: boolean) => {
    if (!success) {
      return 'bg-[#FFF0EB] text-[#9A3412] border-[#C2410C]/30';
    }
    if (resourceType === 'PAYMENT' || action.startsWith('PAYMENT')) {
      return 'bg-[#F3F2F9] text-[#46319B] border-[#E1E7EC]';
    }
    if (resourceType === 'STUDENT' || action.startsWith('STUDENT')) {
      return 'bg-[#F3F2F9] text-[#2A1B66] border-[#E1E7EC]';
    }
    if (resourceType === 'ADMIN' || resourceType === 'SCHOOL' || action.startsWith('ADMIN') || action.startsWith('SCHOOL')) {
      return 'bg-[#FFF0EB] text-[#9A3412] border-[#C2410C]/30';
    }
    if (resourceType === 'AUTH' || action.startsWith('LOGIN') || action.startsWith('LOGOUT')) {
      return 'bg-[#F4F6F8] text-[#15151B] border-[#E1E7EC]';
    }
    return 'bg-[#F4F6F8] text-[#4B4B53] border-[#E1E7EC]';
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">System Audit Log</h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">Global audit trail across all schools</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 px-4 py-2 text-[18px] md:text-[16px] font-medium text-[#15151B] bg-white border border-[#E1E7EC] rounded-lg shadow-2xs hover:bg-[#F4F6F8] focus:outline-none focus:ring-2 focus:ring-[#46319B] disabled:opacity-50"
          >
            <svg
              className={`w-4 h-4 text-[#4B4B53] ${isFetching ? 'animate-spin' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>{isFetching ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="superadmin-resource-filter" className="text-[18px] md:text-[16px] font-semibold text-[#4B4B53] uppercase tracking-wider">
            Resource:
          </label>
          <select
            id="superadmin-resource-filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="bg-[#F4F6F8] border border-[#E1E7EC] text-[#15151B] text-[18px] md:text-[16px] rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-[#46319B] focus:outline-none font-medium"
          >
            <option value="ALL">All Resources</option>
            <option value="PAYMENT">Payments</option>
            <option value="STUDENT">Students</option>
            <option value="SCHOOL">Schools</option>
            <option value="ADMIN">Admins</option>
            <option value="AUTH">Authentication</option>
            <option value="REPORT">Reports</option>
          </select>
        </div>

        <div className="relative w-full md:w-80">
          <input
            type="text"
            placeholder="Search action, phone, school ID..."
            value={searchPhone}
            onChange={(e) => setSearchPhone(e.target.value)}
            className="w-full bg-[#F4F6F8] border border-[#E1E7EC] text-[#15151B] text-[18px] md:text-[16px] rounded-lg pl-9 pr-3 py-1.5 focus:ring-2 focus:ring-[#46319B] focus:outline-none"
          />
          <svg
            className="w-4 h-4 text-[#4B4B53] absolute left-3 top-3"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
      </div>

      {/* Count & isFetching display */}
      {pagedData && (
        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mb-2">
          {pagedData.totalElements} system audit logs total
        </p>
      )}
      {isFetching && !isLoading && (
        <div className="text-[18px] md:text-[16px] text-[#4B4B53] text-right mb-1">
          Updating...
        </div>
      )}

      {/* Logs List Container */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#46319B] border-t-transparent" />
            <p className="mt-2 text-[18px] md:text-[16px] text-[#4B4B53]">Loading system audit records...</p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-[#4B4B53]">
            <svg className="w-12 h-12 mx-auto text-[#4B4B53] mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-xl font-medium text-gray-800">No system audit logs found</p>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">Actions across all schools and admins will appear here</p>
          </div>
        ) : (
          <div>
            <ul className="divide-y divide-gray-100">
              {filteredLogs.map((log) => {
                const badgeClass = getBadgeStyle(log.action, log.resourceType, log.success);
                return (
                  <li key={log.id} className="p-4 sm:px-6 hover:bg-gray-50 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      {/* Left: Status indicator & Action details */}
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 shrink-0">
                          {log.success ? (
                            <span
                              className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#F3F2F9] text-[#46319B] font-bold text-[18px] md:text-[16px]"
                              title="Success"
                            >
                              ✓
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#FFF0EB] text-[#C2410C] font-bold text-[18px] md:text-[16px]"
                              title="Failed"
                            >
                              ✕
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[18px] md:text-[16px] text-[#15151B] tracking-tight">
                              {log.action}
                            </span>
                            <span className={`text-[18px] md:text-[16px] font-semibold px-2.5 py-0.5 rounded-full border ${badgeClass}`}>
                              {log.resourceType || 'SYSTEM'}
                            </span>
                            {log.schoolId ? (
                              <span className="text-[18px] md:text-[16px] font-medium px-2.5 py-0.5 rounded-full bg-[#F3F2F9] text-[#46319B] border border-[#E1E7EC]">
                                School #{log.schoolId}
                              </span>
                            ) : (
                              <span className="text-[18px] md:text-[16px] font-medium px-2.5 py-0.5 rounded-full bg-[#F4F6F8] text-[#15151B] border border-[#E1E7EC]">
                                Global / Platform
                              </span>
                            )}
                            {!log.success && (
                              <span className="text-[18px] md:text-[16px] font-bold px-2 py-0.5 rounded bg-[#C2410C] text-white uppercase tracking-wider">
                                Failed
                              </span>
                            )}
                          </div>

                          {log.description && (
                            <p className="text-[18px] md:text-[16px] text-[#15151B]">{log.description}</p>
                          )}

                          {log.errorMessage && (
                            <p className="text-[18px] md:text-[16px] text-[#9A3412] font-medium">Error: {log.errorMessage}</p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[18px] md:text-[16px] text-[#4B4B53] font-mono">
                            <span>
                              Actor: <strong className="text-gray-800 font-normal">{log.actorPhone || 'System'}</strong>
                            </span>
                            {log.actorRole && (
                              <span>
                                Role: <strong className="text-gray-800 font-normal">{log.actorRole}</strong>
                              </span>
                            )}
                            <span>
                              IP: <strong className="text-gray-800 font-normal">{log.ipAddress || 'unknown'}</strong>
                            </span>
                            {log.resourceId && (
                              <span>
                                Resource ID: <strong className="text-gray-800 font-normal">#{log.resourceId}</strong>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Timestamp */}
                      <div className="text-right shrink-0">
                        <span className="text-[18px] md:text-[16px] font-semibold text-gray-800 block">
                          {log.timeAgo}
                        </span>
                        <span className="text-[18px] md:text-[16px] text-[#4B4B53] block mt-0.5">
                          {log.loggedAt ? new Date(log.loggedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination
              page={pagedData?.page ?? 0}
              totalPages={pagedData?.totalPages ?? 0}
              totalElements={pagedData?.totalElements ?? 0}
              size={50}
              onPageChange={setPage}
              isLoading={isLoading}
            />
          </div>
        )}
      </div>
    </div>
  );
};
