import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useLanguage } from '../../i18n/LanguageContext';
import { SchoolPayLogo } from '../../components/common/SchoolPayLogo';

export function PublicHeader() {
  const { isAmharic: am, setLanguage } = useLanguage();
  const user = useAuthStore(state => state.user);
  const [open, setOpen] = useState(false);
  const dashboard = user?.role === 'SUPER_ADMIN' ? '/superadmin/dashboard'
    : user?.role === 'SCHOOL_ADMIN' ? '/admin/dashboard' : '/parent/home';
  return (
    <header className="bg-white border-b border-slate-200" onKeyDown={event => {
      if (event.key === 'Escape') {
        setOpen(false);
        document.getElementById('menu-trigger')?.focus();
      }
    }}>
      <div className="mx-auto max-w-6xl flex flex-wrap items-center gap-2 px-4 md:px-8 py-4">
        <Link to="/" className="mr-auto inline-flex"><SchoolPayLogo size="sm" /></Link>
        <button type="button" lang={am ? 'en' : 'am'} onClick={() => setLanguage(am ? 'en' : 'am')}
          className="rounded-xl min-h-11 px-3 font-semibold text-[#46319B] bg-[#F3F2F9]">
          {am ? 'EN' : 'አማ'}
        </button>
        <button type="button" id="menu-trigger" aria-label={am ? 'ምናሌ' : 'Toggle menu'}
          aria-expanded={open} aria-controls="public-menu" onClick={() => setOpen(!open)}
          className="lg:hidden rounded-xl h-11 w-11 border border-slate-200 text-xl">
          {open ? '×' : '☰'}
        </button>
        <nav id="public-menu" className={`${open ? 'flex' : 'hidden'} lg:flex items-stretch lg:items-center gap-1 basis-full lg:basis-auto flex-col lg:flex-row font-semibold`}>
          <a className="px-3 py-3 hover:underline" href="/#demo" onClick={()=>setOpen(false)}>{am ? "ማሳያ" : "Demo school"}</a>
          <Link className="px-3 py-3 hover:underline" to="/trust">{am ? "ደህንነት" : "Trust"}</Link>
          <Link className="px-4 py-3 hover:underline" to="/plans">{am ? 'ዋጋ' : 'Pricing'}</Link>
          <Link className="px-4 py-3 hover:underline" to="/register">{am ? 'ትምህርት ቤት ይመዝግቡ' : 'Register school'}</Link>
          <Link className="rounded-xl px-4 py-3 bg-[#30236C] text-white" to={user ? dashboard : '/login?tab=admin'}>
            {user ? (am ? 'ዳሽቦርድ' : 'Dashboard') : (am ? 'የትምህርት ቤት መግቢያ' : 'School sign in')}
          </Link>
        </nav>
      </div>
    </header>
  );
}
