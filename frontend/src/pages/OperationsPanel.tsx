import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { useAuthStore } from '../store/authStore';

const signals = {
  FAILED_LOGINS: 'Failed sign-ins in 15 minutes (10 or more)',
  RECEIPT_FAILURES: 'Failed or uncertain receipt deliveries',
  PAYMENT_REVIEWS: 'Open payment reviews',
  RECONCILIATION_FAILURE: 'Failed reconciliations in 24 hours',
  JOURNAL_MISMATCH: 'Journal mismatches at last reconciliation',
};
type Incident = {
  id: number; signal: keyof typeof signals; severity: 'HIGH' | 'CRITICAL'; affected: number;
  opened_at: string; last_seen: string; resolved_at?: string; case_reference?: string; resolved_by?: number;
};
const path = '/security/incidents';
const button = 'rounded-lg bg-slate-900 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50';
const stamp = (iso: string) => new Date(iso).toLocaleString();

export default function OperationsPanel() {
  const user = useAuthStore(state => state.user);
  const enabled = user?.role === 'SUPER_ADMIN';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const incidents = useQuery({
    queryKey: ['incidents', user?.sessionId], enabled, refetchInterval: 60000,
    queryFn: async () => (await api.get<Incident[]>(path)).data,
  });
  if (!enabled) return null;

  async function update(endpoint: string, reference?: string) {
    setBusy(true);
    setError(false);
    try {
      await api.post(path + endpoint, reference ? { reference } : {});
    } catch {
      setError(true);
    } finally {
      await incidents.refetch();
      setBusy(false);
    }
  }

  return <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-sm">
    <div className="flex flex-wrap justify-between gap-3">
      <h2 className="font-bold text-lg text-slate-900">Platform incidents</h2>
      <button className={button} disabled={busy} onClick={() => update('/scan')}>Scan now</button>
    </div>
    <p className="text-sm">Checks run every minute. Escalate critical incidents manually. Resolving an incident only records your review.</p>
    {incidents.isPending && <p>Loading incidents…</p>}
    {(error || incidents.isError) && <p role="alert">Could not confirm incident status. Refresh before retrying.</p>}
    {incidents.data?.length === 0 && <p>No incidents recorded.</p>}
    {incidents.data?.map(i => <article key={i.id} className="border-t pt-3 space-y-2 text-sm">
      <strong className={i.resolved_at ? 'text-slate-600' : i.severity === 'CRITICAL' ? 'text-red-800' : 'text-amber-800'}>
        #{i.id} · {i.severity} · {signals[i.signal]} ({i.affected})
      </strong>
      <p>Opened {stamp(i.opened_at)} · Last seen {stamp(i.last_seen)}</p>
      {i.resolved_at ? <p>Resolved {stamp(i.resolved_at)} by #{i.resolved_by} · {i.case_reference}</p> :
        <form className="flex flex-wrap gap-2" onSubmit={e => {
          e.preventDefault();
          void update('/' + i.id + '/resolve', String(new FormData(e.currentTarget).get('reference')));
        }}>
          <input name="reference" aria-label={'Case reference for incident ' + i.id} required
            pattern="[A-Za-z0-9_.\/\-]{4,64}" maxLength={64} placeholder="Case ID only, no personal data"
            className="rounded-lg px-3 py-2 flex-1 border border-slate-300 min-w-0" />
          <button disabled={busy} className={button}>Resolve</button>
        </form>}
    </article>)}
  </section>;
}
