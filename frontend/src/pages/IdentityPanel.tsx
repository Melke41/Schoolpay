import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import api from '../api/client';

const endpoint='/security/identity';
type History={enrolled:boolean;recent:{session_started:string;device:string;factor_verified:boolean}[]};
type Challenge={setup?:string;recovery?:string[]};
const field='border rounded-xl block p-3 w-full mt-1';
const button='bg-slate-900 text-white font-semibold rounded-xl px-4 py-3';

export default function IdentityPanel(){
  const {user,logout}=useAuthStore();
  const parent=user?.role==='PARENT';
  const history=useQuery({queryKey:['identity',user?.sessionId],queryFn:async()=>(await api.get<History>(endpoint)).data});
  const [proof,change]=useState<Challenge>({});
  const [error,report]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=event.currentTarget;
    const body=Object.fromEntries(new FormData(form));
    form.reset();
    setBusy(true); report('');
    try { change((await api.post<Challenge>(endpoint,body)).data); }
    catch {report('Check your credentials and use a fresh code. Too many attempts require a 15-minute wait.');}
    finally {setBusy(false);}
  }
  return <section className="space-y-4 rounded-2xl bg-white p-5 border border-slate-200">
    <h2 className="text-lg font-bold">Sign-in and recovery</h2>
    {history.isError && <p role="alert">Unable to load sign-in history.</p>}
    {proof.recovery ? <div className="space-y-3">
      <p>Save these one-use codes offline. Older codes are invalid. {parent?'Expires in 180 days.':'Sign in again with your new authenticator.'}</p>
      {proof.recovery.map(value=><code key={value} className="block break-all select-all">{value}</code>)}
      <button className={button} onClick={async()=>{
        if(parent)change({});
        else {await logout();window.location.assign('/login?tab=admin');}
      }}>I saved my codes</button>
    </div> : (parent || history.data?.enrolled) && <details>
      <summary className="cursor-pointer font-semibold text-orange-800">{parent?'Create a PIN recovery code':'Replace authenticator'}</summary>
      <form onSubmit={submit} className="space-y-3 mt-3 max-w-lg">
        <p>{parent?'Your new code replaces any prior code. Store it privately.':
          'Your old app remains valid until you confirm the new one. Confirmation signs out every device.'}</p>
        {proof.setup && <p>Add this time-based key to your new app within ten minutes.
          <code className="block break-all select-all">{proof.setup}</code></p>}
        <label className="block">{parent?'Current PIN':'Current password'}
          <input type="password" required name="password" autoComplete="current-password" className={field}/></label>
        {!parent && <label className="block">{proof.setup?'New authenticator code':'Current authenticator or unused recovery code'}
          <input key={proof.setup} required name={proof.setup?'confirmation':'code'} autoComplete="one-time-code" className={field}/></label>}
        <button disabled={busy} className={button}>{parent?'Create code':proof.setup?'Confirm replacement':'Start replacement'}</button>
        {proof.setup && <button type="button" className="ml-3" onClick={()=>{change({});report('');}}>Start over</button>}
        <p role="status">{error}</p>
      </form>
    </details>}
    <details><summary className="cursor-pointer font-semibold">Recent sign-ins</summary>
      {history.data?.recent?.map((entry,i)=><p key={i} className="py-2 border-b">
        {entry.device} · {new Date(entry.session_started).toLocaleString()} {entry.factor_verified?'· MFA':''}</p>)}
    </details>
  </section>;
}
