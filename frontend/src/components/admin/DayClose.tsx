import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { approveClose, compareClose, loadClose, loadReviews, saveClose } from '../../api/closes';
import type { CloseView, Evidence, Result } from '../../api/closes';
import { exportArchive, exportReceipts, readEvidence } from './closeFiles';
import { getErrorMessage } from '../../utils/toast';

const primary = 'rounded-xl bg-[#46319B] px-4 py-3 text-white disabled:opacity-50';
const field = 'block mt-1 w-full border border-slate-300 p-3 rounded-lg bg-white';
const money = (n: number) => 'ETB ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const time = (stamp: string) => new Date(stamp).toLocaleString('en-GB', { timeZone: 'Africa/Addis_Ababa' });

function Comparison({ result }: { result: Result }) {
  return <div role="status" className="space-y-2">
    <div className="grid sm:grid-cols-2 gap-2">
      {([['Expected cash', result.cashExpected], ['Cash difference', result.cashVariance],
        ['Net per statement', result.expectedNet], ['Bank deposits', result.deposited]] as const).map(([label, value]) =>
        <div key={label} className="bg-white rounded-lg p-3"><p>{label}</p><strong>{money(value)}</strong></div>)}
    </div>
    {result.issues.length ? <div className="rounded-xl p-3 bg-amber-50 text-amber-950">
      <strong>{result.issues.length} open {result.issues.length === 1 ? "difference" : "differences"} · Approval blocked</strong>
      <ul className="list-disc pl-5 max-h-48 overflow-auto break-all">{result.issues.map((text,i) => <li key={i}>{text}</li>)}</ul>
    </div> : <p className="text-emerald-900">Figures agree with the evidence entered. Verify against the original statement.</p>}
  </div>;
}

function Saved({ view, approve, busy }: { view: CloseView; approve: () => void; busy: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const saved = view.saved;
  if (!saved) return null;
  const { entry, evidence, result } = saved;
  const current = entry.id === view.history[0].id;
  const eligible = current && !view.changed && !entry.approvedBy && !entry.issueCount && !result.issues.length;
  return <section className="rounded-xl bg-slate-100 p-4 space-y-3 break-words">
    <h4 className="font-bold">Revision {entry.revision} · {entry.approvedBy ? 'Approved' : current ? 'Awaiting review' : 'Superseded'}</h4>
    <p>Prepared by staff #{entry.preparedBy} · {time(entry.preparedAt)} Addis time · Due {entry.dueOn}</p>
    <p>{entry.reason}</p>
    {entry.approvedBy && entry.approvedAt && <p>Approved by staff #{entry.approvedBy} · {time(entry.approvedAt)}</p>}
    {view.changed && <p role="alert" className="text-red-800">The ledger has changed since this revision. Prepare a new comparison.</p>}
    <p>Cash counted · {money(Number(evidence.counted))}</p>
    <Comparison result={result}/>
    <details>
      <summary className="cursor-pointer py-2 font-semibold">Inspect saved evidence and receipts</summary>
      <div className="max-h-72 overflow-auto bg-white p-2 text-sm space-y-2">
        {saved.receipts.map(r => <p key={r.id}>Receipt #{r.id} · {r.method} {r.reference} · {money(r.gross)} · Charge #{r.charge ?? 'missing'}</p>)}
        {evidence.statements.map(r => <p key={r.reference}>{r.batch} · {r.method} {r.reference} · Gross {money(+r.gross)} · Deductions {money(+r.deductions)}</p>)}
        {evidence.deposits.map(r => <p key={r.batch}>{r.batch} · Bank {r.bankReference} · {money(+r.amount)}</p>)}
      </div>
    </details>
    <button type="button" className="underline py-2" onClick={() => exportArchive(saved)}>Download revision with evidence (JSON)</button>
    {eligible && (entry.preparedBy === view.actor ? <p>A different school administrator must review this revision.</p> :
      <div className="space-y-3">
        <label className="flex gap-3 items-center"><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)}/>
          I checked the count, receipts and bank evidence against the originals.</label>
        <button type="button" className={primary} disabled={!confirm || busy} onClick={approve}>Approve revision {entry.revision}</button>
      </div>)}
  </section>;
}

type Props = { day: string; today: string; counted: string; chooseDay: (day:string) => void };

export function DayClose({open,setOpen,...props}: Props & { open: boolean; setOpen: (value:boolean) => void }) {
  const [visited, setVisited] = useState(open);
  return <div className="border-t pt-4">
    <button type="button" className="font-semibold text-[#382580] py-2" aria-expanded={open}
      onClick={() => {setVisited(true); setOpen(!open);}}>{open ? '−' : '+'} Reconcile deposits and close the day</button>
    <div hidden={!open}>{visited && <Workspace {...props}/>}</div>
  </div>;
}

function Workspace({ day, today, counted, chooseDay }: Props) {
  const client = useQueryClient();
  const [revision, setRevision] = useState<number>();
  const [statements, setStatements] = useState('');
  const [deposits, setDeposits] = useState('');
  const [reason, setReason] = useState('');
  const [dueOn, setDueOn] = useState(today);
  const [preview, setPreview] = useState<{ key: string; evidence: Evidence; result: Result }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const reviews = useQuery({ queryKey: ['open-closes'], queryFn: loadReviews, staleTime: 0, gcTime: 0 });
  const query = useQuery({ queryKey: ['close',day,revision], queryFn: () => loadClose(day,revision),
    gcTime: 0, staleTime: 0, refetchOnWindowFocus: false });
  const view = query.data;
  const version = view?.history[0]?.revision ?? 0;
  const key = JSON.stringify([day,view?.snapshot,version,counted,statements,deposits]);
  const checked = preview?.key === key ? preview : null;

  async function run(action: 'check'|'save'|'approve') {
    if (!view || busy) return;
    setBusy(true);
    setError('');
    setSaved('');
    try {
      if (action === 'check') {
        setPreview(undefined);
        const evidence = readEvidence(counted, statements, deposits);
        const result = await compareClose(day, view.snapshot, evidence);
        setPreview({ key, evidence, result });
        return;
      }
      const next = action === 'approve' && view.saved
        ? await approveClose(day, view.saved.entry.id)
        : action === 'save' && checked ? await saveClose(day, {
          revision: version, snapshot: view.snapshot, evidence: checked.evidence, reason: reason.trim(), dueOn,
        }) : null;
      if (next) {
        client.setQueryData(['close', day, undefined], next);
        setSaved(action === 'save' ? 'Revision saved for review.' : 'Revision approved.');
        setPreview(undefined);
        setRevision(undefined);
        setReason('');
        void client.invalidateQueries({queryKey:['open-closes']});
        void client.invalidateQueries({queryKey:['daily-collections',day]});
      }
    } catch (e) {
      setError(getErrorMessage(e));
    } finally { setBusy(false); }
  }

  return <div className="space-y-4 pt-3">
    <div className="bg-[#F3F2F9] rounded-xl p-4">
      <h3 className="font-bold">Open reviews {reviews.data && '· ' + reviews.data.length}</h3>
      {reviews.isError && <p role="alert">Could not load reviews. <button className="underline" onClick={() => void reviews.refetch()}>Retry</button></p>}
      <div className="max-h-48 overflow-auto">
        {reviews.data?.map(item => <button key={item.id} type="button" disabled={busy}
          className="text-left block underline py-2" onClick={() => {setRevision(undefined); if(item.day !== day) chooseDay(item.day);}}>
          {item.day} · Staff #{item.preparedBy} · {item.issueCount} {item.issueCount === 1 ? "difference" : "differences"} · {item.dueOn < today ? 'Overdue' : 'Due'} {item.dueOn}
        </button>)}
      </div>
    </div>
    <div className="flex justify-between flex-wrap gap-3 items-center">
      <h3 className="font-bold">Day close · {day}</h3>
      <button type="button" disabled={busy || query.isFetching} className="underline" onClick={() => {
        setPreview(undefined); setRevision(undefined); void query.refetch(); void reviews.refetch();
        void client.invalidateQueries({queryKey:['daily-collections',day]});
      }}>Reload ledger</button>
    </div>
    {error && <p role="alert" className="text-red-800 break-words">{error} Reload the ledger before retrying a save.</p>}
    {saved && <p role="status" className="text-emerald-900">{saved}</p>}
    {query.isError ? <p role="alert">Day close unavailable. Reload the ledger to try again.</p> : !view ? <p>Loading receipts…</p> :
    <>
      {view.notices.length > 0 && <details className="text-slate-700">
        <summary className="font-semibold cursor-pointer">Receipt SMS status across all dates</summary>
        <p>Check uncertain attempts with the provider before resending. Payment status is independent of SMS.</p>
        <ul>{view.notices.map(n => <li key={n.state}>{n.state} · {n.total}</li>)}</ul>
      </details>}
      {view.history.length > 1 && <label>Revision history
        <select className={field} disabled={busy} value={revision ?? ''} onChange={e => setRevision(Number(e.target.value) || undefined)}>
          <option value="">Latest revision</option>
          {view.history.slice(1).map(v => <option key={v.id} value={v.revision}>Revision {v.revision} · {time(v.preparedAt)}</option>)}
        </select>
      </label>}
      <Saved key={view.saved?.entry.id} view={view} busy={busy} approve={() => void run('approve')}/>
      {!revision && <fieldset className="min-w-0 space-y-4" disabled={busy || query.isFetching}>
        <legend className="font-bold">{version ? 'Prepare a correction' : 'Prepare a close'}</legend>
        <p>Enter the cash count above, including zero. Use only payments from this day. Each batch must settle in one deposit. Keep names and account numbers out of these fields.</p>
        <button type="button" className="underline" disabled={!view.receipts.length}
          onClick={() => exportReceipts(day, view.receipts)}>Download current receipt ledger ({view.receipts.length} rows)</button>
        <p className="text-slate-600">Paste comma-separated rows without headers. Use the SchoolPay transaction reference. Include all deductions once. Leave both lists empty for cash only.</p>
        {view.saved && <button type="button" className="underline" disabled={!!statements || !!deposits} onClick={() => {
          if (!view.saved) return;
          const data = view.saved.evidence;
          setStatements(data.statements.map(s => [s.method,s.reference,s.gross,s.deductions,s.batch].join(',')).join('\n'));
          setDeposits(data.deposits.map(d => [d.batch,d.bankReference,d.amount].join(',')).join('\n'));
        }}>Copy previous statement and deposits into empty fields</button>}
        <label className="block">Statement rows · method, reference, gross, deductions, batch
          <textarea rows={3} className={field} placeholder="CHAPA,REF-10,100.00,1.25,B1" spellCheck={false}
            value={statements} onChange={e => setStatements(e.target.value)}/>
        </label>
        <label className="block">Bank rows · batch, bank reference, deposited amount
          <textarea rows={2} className={field} placeholder="B1,BANK-1,98.75" spellCheck={false}
            value={deposits} onChange={e => setDeposits(e.target.value)}/>
        </label>
        <button type="button" className={primary} disabled={!/^\d{1,12}(\.\d{1,2})?$/.test(counted)}
          onClick={() => void run('check')}>Compare before saving</button>
        {checked && <>
          <Comparison result={checked.result}/>
          <label className="block">Reason or next action · You own the follow-up
            <input className={field} maxLength={300} value={reason} onChange={e => setReason(e.target.value)}/>
          </label>
          <label className="block">Review due
            <input className={field} type="date" min={today} value={dueOn} onChange={e => setDueOn(e.target.value)}/>
          </label>
          <p>Saving creates a permanent revision. It does not change payments or move money.</p>
          <button type="button" className={primary} disabled={reason.trim().length < 3 || dueOn < today}
            onClick={() => void run('save')}>Save revision {version+1} for review</button>
        </>}
      </fieldset>}
    </>}
  </div>;
}
