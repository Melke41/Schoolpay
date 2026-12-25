import OperationsPanel from './OperationsPanel';
import IdentityPanel from './IdentityPanel';
import {useState, type FormEvent} from 'react';
import {useQuery} from '@tanstack/react-query';
import api from '../api/client';
import {useAuthStore} from '../store/authStore';

type Device={id:string; device:string; last_activity:string; factor_verified:boolean};
type Overview={
  failedDay?:number; mfaRequired:boolean; staff?:number; enrolled?:number; privilegedDatabase?:boolean; issues?:number;
  members?:{id:number; name:string; staff_profile:string; access_until?:string; mine:boolean; enrolled:boolean}[];
  rechecks?:{student_id:number}[];
  reviews?:{id:number; payment_id:number; principal:number; original_principal?:number; stale:boolean; recorder?:boolean; kind:string; evidence:string; mine:boolean; decision?:string; decision_reference?:string}[];
  events?:{previous_profile?:string; access_until?:string; action:string; subject:number; actor:number; occurred_at:string; evidence:string}[];
};
const box='rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-sm';
const button='rounded-lg bg-slate-900 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50 hover:bg-slate-700';
const field='border border-slate-300 px-3 py-2 rounded-lg block mt-1 w-full bg-white';
const row='flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3';
const title='font-bold text-lg text-slate-900';
const stamp=(iso:string)=>new Date(iso).toLocaleString();

export default function SecurityPage(){
  const {user,logout}=useAuthStore();
  const school=user?.role==='SCHOOL_ADMIN';
  const director=school && user?.staffProfile==='DIRECTOR';
  const [selection,select]=useState<{action:string;subject:number;label:string}>();
  const [message,report]=useState('');
  const [busy,setBusy]=useState(false);
  const devices=useQuery({queryKey:['sessions',user?.sessionId],queryFn:async()=>
    (await api.get<Device[]>('/security/sessions')).data});
  const overview=useQuery({queryKey:['security',user?.sessionId],enabled:user?.role!=='PARENT',
    queryFn:async()=>(await api.get<Overview>('/security/overview')).data});
  const data=overview.data;
  const members=data?.members;
  function prepare(action:string,subject:number,label:string) {
    report('');
    select({action,subject,label});
  }
  async function revoke(id?:string){
    setBusy(true);
    try{
      if(id!==user?.sessionId || !id) await api.delete('/security/sessions'+(id?'/'+id:''));
      if(!id || id===user?.sessionId){
        await logout();
        window.location.assign('/login');
      }else await devices.refetch();
    }catch{report('Could not confirm sign-out. Refresh the session list and try again.');}
    finally{setBusy(false);}
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!selection || busy) return;
    const form=e.currentTarget;
    const values=Object.fromEntries(new FormData(form));
    if(values.principal==='') delete values.principal;
    form.reset();
    setBusy(true);
    try{
      const result=await api.post<{action:string}>('/security/changes',{...values,subject:selection.subject,action:selection.action});
      select(undefined);
      report(result.data.action==='REQUEST_DIRECTOR'
        ? 'Pending approval. A different director must repeat this assignment with the same reference within 24 hours.'
        : 'Saved in the school activity log.');
      await overview.refetch();
    }catch{report('Change declined. Verify your password, permissions, record and review status.');}
    finally{setBusy(false);}
  }
  return <main className="max-w-4xl mx-auto p-3 md:p-6 space-y-5 text-slate-700 break-words">
    <div className="flex justify-between items-center gap-3">
      <h1 className="text-2xl font-bold text-slate-900">Security</h1>
      <button className={button} onClick={()=>{void devices.refetch();if(user?.role!=='PARENT')void overview.refetch();}}>Refresh</button>
    </div>
    {!selection && <p role="status">{message}</p>}
    {(devices.isError||overview.isError) && <p role="alert">Some security records could not be loaded. Refresh before taking action.</p>}
    {data && <section className="grid sm:grid-cols-3 gap-3">
      <div className={box}><p>Staff MFA</p><strong>{data.mfaRequired?'Required':'Optional'}</strong></div>
      {data.issues!==undefined && <div className={box}><p>Receipt delivery issues</p><strong>{data.issues}</strong></div>}
      <div className={box}>{members || data.staff!==undefined?
        <><p>Staff enrolled</p><strong>{members?.filter(m=>m.enrolled).length??data.enrolled} / {members?.length??data.staff}</strong></>:
        <><p>Access</p><strong>{user?.staffProfile}</strong></>}</div>
      {data.failedDay!==undefined && <p className="sm:col-span-3 font-medium">Failed {school?"staff ":""}sign-ins in the past 24 hours · {data.failedDay}</p>}
      {data.privilegedDatabase && <p className="sm:col-span-3 bg-amber-50 text-amber-900 rounded-lg p-4">The main database connection can bypass school isolation. Review the runtime role before launch.</p>}
    </section>}
    <section className={box}>
      <h2 className={title}>Signed-in devices</h2>
      <p>Sessions expire after 15 minutes without activity or 12 hours from sign-in.</p>
      {devices.data?.map(d=><div key={d.id} className={row}>
        <div><strong>{d.device}{user?.sessionId===d.id?' · This device':''}</strong>
          <p className="text-sm">{stamp(d.last_activity)}{d.factor_verified?' · MFA verified':''}</p></div>
        <button className={button} disabled={busy} onClick={()=>revoke(d.id)}>Sign out</button>
      </div>)}
      <button disabled={busy} className="font-semibold text-orange-800" onClick={()=>revoke()}>Sign out everywhere</button>
    </section>
    <IdentityPanel />
    {user?.role==='SUPER_ADMIN' && <OperationsPanel />}
    {director && members && <>
      <section className={box}>
        <h2 className={title}>Staff access</h2>
        <p>Cashiers record payments. Accountants also review corrections and reports. Directors manage staff and guardians. Registrars manage enrollment. Auditors read analytics and audit records. Changing a role or access period signs that person out.</p>
        <p>With two or more directors, promoting another requires a second director to repeat the assignment with the same reference within 24 hours. Clear any time limit before promoting someone.</p>
        {members.map(m=><div className={row} key={m.id}>
          <div><strong>{m.name} · #{m.id}</strong><p>{m.staff_profile} · {m.enrolled?'Enrolled':'MFA pending'}</p>
            {m.access_until && <p>{Date.parse(m.access_until)<=Date.now()?'Access ended':'Access ends'} {stamp(m.access_until)}</p>}</div>
          {!m.mine && <select aria-label={'Change access for '+m.name} className="border rounded-lg p-2" value="" onChange={e=>prepare(e.target.value,m.id,m.name)}>
            <option disabled value="">Manage access</option>
            {['CASHIER','ACCOUNTANT','REGISTRAR','AUDITOR','DIRECTOR'].filter(a=>a!==m.staff_profile && !(m.access_until && a==='DIRECTOR')).map(a=><option key={a} value={a}>{a}</option>)}
            <option value="REVOKE">Sign out all devices</option>
            {m.staff_profile!=='DIRECTOR' && <>
              <option value="LIMIT_ACCESS">Grant temporary access</option>
              <option value="PAUSE_ACCESS">Pause access now</option>
              {m.access_until && <option value="CLEAR_LIMIT">Restore permanent access</option>}
            </>}
          </select>}
        </div>)}
      </section>
      <section className={box}>
        <h2 className={title}>Guardian verification</h2>
        <p>Check identity and guardianship against the school record in person. The registered phone must match the student record. Removing access signs the guardian out.</p>
        {!!data?.rechecks?.length && <p>Recheck student IDs {data.rechecks.map(g=>g.student_id).join(', ')}</p>}
        <form className="flex gap-3 flex-wrap items-end" onSubmit={e=>{
          e.preventDefault();const form=new FormData(e.currentTarget);const id=Number(form.get('id'));
          prepare(String(form.get('action')),id,'student #'+id);
        }}>
          <label>Student ID<input name="id" required type="number" min="1" className={field}/></label>
          <select aria-label="Guardian action" name="action" className="border rounded-lg p-2"><option value="LINK">Confirm guardian</option><option value="UNLINK">Remove access</option></select>
          <button className={button}>Review</button>
        </form>
      </section>
    </>}
    {school && data?.reviews && <section className={box}>
      <h2 className={title}>Payment corrections</h2>
      <p>Request all or part of the school principal in ETB. Only one request can be pending per payment. Use a new case reference for each additional amount. A reviewer who neither recorded the payment nor requested the correction must decide. Approval records permission only. Funds, balances and receipts stay unchanged.</p>
      {user?.staffProfile!=='AUDITOR' && <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{
        e.preventDefault();const form=new FormData(e.currentTarget);const id=Number(form.get('id'));
        prepare(String(form.get('action')),id,'payment #'+id);
      }}>
        <label>Payment ID<input name="id" required type="number" min="1" className={field}/></label>
        <select aria-label="Correction type" name="action" className="border rounded-lg p-2"><option value="REFUND">Digital refund</option><option value="CASH_REVERSAL">Cash reversal</option></select>
        <button className={button}>Request review</button>
      </form>}
      {data.reviews?.map(r=><div className={row} key={r.id}>
        <div><strong>#{r.id} · {r.kind} · ETB {r.principal}{r.original_principal && ' of '+r.original_principal}</strong><p>Payment #{r.payment_id} · {r.evidence}</p>
          <p>{r.decision==='APPROVE'?'Approved for review only':r.decision==='REJECT'?'Rejected':'Awaiting review'} {r.decision_reference}</p>
          {!r.decision && r.stale && <p className="text-amber-800">Payment changed or original details unavailable. Reject and submit a new request.</p>}</div>
        {!r.mine && !r.recorder && !r.decision && (director||user?.staffProfile==='ACCOUNTANT') &&
          <div className="flex gap-2">{(r.stale?['REJECT']:['APPROVE','REJECT']).map(a=><button key={a} className={button} onClick={()=>prepare(a,r.id,'request #'+r.id+' · ETB '+r.principal)}>{a}</button>)}</div>}
      </div>)}
    </section>}
    {data?.events && <section className={box}><h2 className={title}>Recent school activity</h2>
      {data.events.map((e,i)=><div className={row} key={i}><span>{e.previous_profile && e.previous_profile+' → '}{e.action} #{e.subject} · Staff #{e.actor} · {e.evidence}{e.access_until && ' · Until '+stamp(e.access_until)}</span><small>{stamp(e.occurred_at)}</small></div>)}
    </section>}
    {selection && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 px-4">
      <form role="dialog" aria-modal="true" aria-label="Confirm change" onSubmit={submit} className={box+' max-w-md max-h-[90vh] overflow-auto'}>
        <h2 className={title}>{selection.action} · {selection.label}</h2>
        {['REFUND','CASH_REVERSAL'].includes(selection.action) && <label className="block">
          Requested principal in ETB
          <input name="principal" className={field} type="number" min="0.01" step="0.01" placeholder="Full original amount"/>
          <span className="text-sm">Leave blank for the full original amount. After a partial approval, enter an amount within the remaining principal.</span>
        </label>}
        {selection.action==='LIMIT_ACCESS' && <label className="block">Days of access from now<input name="days" type="number" min="1" max="90" required className={field}/></label>}
        {selection.action==='LINK' && <><label>Registered guardian phone<input className={field} name="phone" required type="tel"/></label>
          <label className="block"><input type="checkbox" required/> I verified identity and guardianship.</label></>}
        <label className="block">School record reference<input className={field} name="evidence" placeholder="CASE-1234" required minLength={4} maxLength={64}/></label>
        <p className="text-sm">Use a case reference only. Omit names, phone numbers and personal documents.</p>
        <label className="block">Your password<input name="password" className={field} type="password" required autoComplete="current-password"/></label>
        <p role="status">{message}</p>
        <div className="flex gap-5"><button className={button} disabled={busy}>Confirm</button><button disabled={busy} type="button" onClick={()=>{select(undefined);report('');}}>Cancel</button></div>
      </form>
    </div>}
  </main>;
}
