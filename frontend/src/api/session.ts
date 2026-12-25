import axios from 'axios';
import type {AuthResponse,ParentAuthResponse} from '../types';

export const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';
type Identity = AuthResponse | ParentAuthResponse;
let pending: Promise<Identity> | undefined;
let token: string | undefined;
let sid: string | undefined;
let generation = 0;
let action = Date.now();
for (const event of ['pointerdown','keydown','touchstart','wheel']) {
  window.addEventListener(event, () => { action = Date.now(); }, {passive:true});
}
export const interactive = () => Date.now()-action < 30000;
export const access = () => token;
export const currentSession = () => sid;
export function purgeLegacy() {
  for (const name of ['token','refresh_token','user','students']) localStorage.removeItem('schoolpay_'+name);
}
export function remember(value?: Pick<Identity,'token'|'sessionId'>) {
  purgeLegacy();
  generation++;
  pending=undefined;
  token=value?.token;
  sid=value?.sessionId;
  if (sid) sessionStorage.setItem('schoolpay_session',sid);
  else sessionStorage.removeItem('schoolpay_session');
}
export function renew() {
  if (pending) return pending;
  const expected = sid || sessionStorage.getItem('schoolpay_session');
  const start = generation;
  const rotate = async () => {
    if (!expected || start!==generation) throw new Error('Session ended');
    const result = await axios.post(base+'/auth/refresh',{sessionId:expected},{withCredentials:true,timeout:15000});
    const identity: Identity = result.data.data;
    if (start!==generation || !identity?.token || identity.sessionId!==expected) throw new Error('Session changed');
    remember(identity);
    return identity;
  };
  const operation = (navigator.locks ? navigator.locks.request('schoolpay-refresh',rotate) : rotate())
    .finally(()=>{ if (pending===operation) pending=undefined; });
  pending=operation;
  return operation;
}

// A timeout, outage or rate limit does not establish that the session ended.
export function transientRefreshFailure(error: unknown) {
  if (!axios.isAxiosError(error)) return false;
  const status=error.response?.status;
  return !status || status===408 || status===429 || status>=500;
}

export const logoutKey='schoolpay_logout';
export function endSession() {
  const ended=sid;
  remember();
  if (ended) {
    localStorage.setItem(logoutKey,ended);
    localStorage.removeItem(logoutKey);
  }
}
