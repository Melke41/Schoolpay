import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n/LanguageContext';
import { PublicHeader } from './public/PublicHeader';

import { SchoolDemo } from './public/SchoolDemo';
import './public/public.css';

function CollectionExample() {
  const { isAmharic: am } = useLanguage();
  const [posted, setPosted] = useState(false);
  const receipts = [
    [am ? 'አስቴር' : 'Aster', 1400, am ? 'ዲጂታል' : 'Digital'],
    [am ? 'ቢኒያም' : 'Biniam', 600, am ? 'ጥሬ ገንዘብ' : 'Cash'],
    [am ? 'ጫልቱ' : 'Chaltu', posted ? 800 : 0, am ? 'ዲጂታል' : 'Digital'],
  ] as const;
  const total = receipts.reduce((sum, [, amount]) => sum + amount, 0);
  const money = (amount: number) => amount.toLocaleString('en-US');
  return (
    <section id="example" className="sp-sample">
      <div className="flex justify-between gap-2 items-center flex-wrap">
        <h2 className="text-xl font-bold">{am ? 'የክፍያ ማጠቃለያ' : 'Class collections'}</h2>
        <span className="rounded-full px-3 py-1 text-[#46319B] bg-[#F3F2F9] font-semibold">{am ? 'ምሳሌ' : 'Sample data'}</span>
      </div>
      <p className="text-slate-600 mt-2">{am ? '3 ተማሪዎች  •  ለእያንዳንዱ 1,400 ብር' : '3 students  ·  ETB 1,400 each'}</p>
      <div aria-live="polite" aria-atomic="true" className="mt-5 bg-[#30236C] text-white rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-2 flex-wrap">
        <div>
        <p>{am ? 'የተሰበሰበ' : 'Collected'}</p>
        <p className="text-3xl sm:text-4xl font-bold tabular-nums mt-1">ETB {money(total)}</p>
        <p className="mt-2 text-[#C9F9EB]">ETB {money(4200 - total)} {am ? 'ይቀራል' : 'still due'}</p>
        </div>
        <svg aria-hidden="true" className="w-20 sm:w-28" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="41" fill="none" stroke="#655598" strokeWidth="10"/>
          <circle className="sp-ring" cx="50" cy="50" r="41" fill="none" stroke="#83E5CB" strokeLinecap="round"
            strokeWidth="10" pathLength="100" strokeDasharray={total/42+' 100'} transform="rotate(-90 50 50)"/>
          <text x="50" y="57" textAnchor="middle" fontWeight="bold" fontSize="20" fill="white">{Math.round(total/42)}%</text>
        </svg>
      </div>
      <ul className="my-2 divide-y divide-slate-100">
        {receipts.map(([name, amount, method]) => (
          <li key={name} className="flex items-center flex-wrap justify-between gap-1 py-3">
            <span className="font-semibold flex items-center gap-2"><span aria-hidden="true" className="hidden sm:inline-grid place-items-center bg-[#F3F2F9] w-8 h-8 rounded-full text-[#46319B]">{name[0]}</span>{name}</span>
            <span className="text-slate-600">{amount ? method : (am ? 'አልተከፈለም' : 'Unpaid')}</span>
            <strong className="tabular-nums">ETB {money(amount)}</strong>
          </li>
        ))}
      </ul>
      <button type="button" className="w-full bg-[#F3F2F9] hover:bg-[#E8E4FA] text-[#382580] rounded-xl font-bold py-3 px-2" onClick={() => setPosted(!posted)}>
        {posted ? (am ? 'ምሳሌውን እንደገና ይጀምሩ' : 'Reset example')
          : (am ? 'የ800 ብር ከፊል ክፍያ ይሞክሩ' : 'Try an ETB 800 partial payment')}
      </button>
    </section>
  );
}

export function LandingPage() {
  const { isAmharic: am } = useLanguage();
  const [step,setStep] = useState(0);
  useEffect(() => {
    if (window.location.hash === '#demo') document.getElementById('demo')?.scrollIntoView();
  },[]);
  const steps = am ? [
    ['ተማሪዎችን ያስገቡ','የተማሪ ዝርዝር ያስገቡ። ክፍልና የወላጅ ስልክ ያረጋግጡ።'],
    ['ክፍያ ያዘጋጁ','የትምህርት፣ የትራንስፖርት፣ ቅናሽና የጊዜ ገደብ ያስተካክሉ።'],
    ['ሂሳብ ያመሳክሩ','የጥሬ ገንዘብና የዲጂታል ክፍያ ሪፖርቶችን ከባንክ መረጃ ጋር ያነጻጽሩ።']
  ] : [
    ['Bring your roster','Import your student list. Check grades and guardian phone numbers before linking family accounts.'],
    ['Set the fees','Choose tuition and transport charges, sibling discounts and due dates. Decide whether families can pay in installments.'],
    ['Close the day','Compare the cash drawer with recorded receipts. Export collections by method and verify deposits against your bank statement.']
  ];
  return (
    <div className="sp-public bg-white" lang={am?'am':'en'}>
      <PublicHeader />
      <main>
        <div className="sp-hero">
          <div className="sp-section relative isolate grid lg:grid-cols-[1fr_0.95fr] items-center gap-12">
            <section>
              <p className="sp-kicker mb-5 flex gap-3 items-center"><span aria-hidden="true" className="inline-block w-8 h-1 bg-[#DB673C] rounded-full"/>
                {am?'ለኢትዮጵያ ትምህርት ቤቶች':'School finance for Ethiopia'}</p>
              <h1>{am?'የተከፈለውን ይወቁ።':'See who paid.'}<br/><span className="text-[#5334AD]">{am?'ቀሪውን ይከታተሉ።':"Know what’s due."}</span></h1>
              <p className="mt-6 text-xl leading-relaxed text-slate-700 max-w-lg">
                {am?'የጥሬ ገንዘብና የዲጂታል ክፍያዎችን በአንድ መዝገብ ይከታተሉ። ወላጆች ቀሪ ክፍያና ደረሰኝ በስልክ ማየት ይችላሉ።':
                  'Track cash and digital payments in one school ledger. Give families a clear balance and a receipt they can find on their phone.'}
              </p>
              <div className="flex flex-col sm:flex-row flex-wrap mt-8 gap-3">
                <a href="#demo" className="sp-action">{am?'ማሳያውን ይሞክሩ':'Try the demo school'} ↓</a>
                <Link to="/login?tab=parent" className="sp-outline">{am?'የትምህርት ክፍያ ይክፈሉ':'Pay school fees'} →</Link>
              </div>
              <Link className="inline-flex items-center mt-4 underline underline-offset-4 text-[#46319B] font-bold" to="/register">{am?'ትምህርት ቤት ይመዝግቡ':'Register your school'}</Link>
            </section>
            <CollectionExample />
          </div>
        </div>
        <SchoolDemo />
        <section className="bg-[#241A54] text-white">
          <div className="sp-section grid md:grid-cols-2 gap-8 items-center">
            <div>
              <p className="sp-kicker !text-[#9DECCC]">{am?'የሥራ ሂደት':'A day in the finance office'}</p>
              <h2 className="sp-title !text-white">{am?'የተማሪ ዝርዝር እስከ ዕለታዊ ሪፖርት።':'From class list to daily report.'}</h2>
              <p className="mt-4">{am?'በአማርኛና በእንግሊዝኛ፣ በኢትዮጵያ የቀን አቆጣጠር።':'English and Amharic family flows with Ethiopian billing periods.'}</p>
            </div>
            <div>{steps.map(([label,body],i)=><div className="border-b border-white/25" key={i}>
              <button onClick={()=>setStep(i)} aria-expanded={step===i} className="text-left w-full flex items-center gap-4 py-4 font-bold text-xl">
                <span className="text-[#9DECCC]">0{i+1}</span>{label}<span className="ml-auto">{step===i?'−':'+'}</span></button>
              {step===i && <p className="pb-5 text-[#EEEAFD]">{body}</p>}
            </div>)}</div>
          </div>
        </section>
        <div className="sp-section grid sm:grid-cols-2 gap-5">
          <section className="p-6 sm:p-9 rounded-3xl bg-[#F3F0FC]">
            <h2 className="text-2xl font-bold">{am?'የትምህርት ቤት ዋጋ':'What would your school pay?'}</h2>
            <p className="mt-3 mb-5">{am?'የወር ወጪዎንና የሠራተኞችን ጊዜ እንደ ተማሪ ብዛት ይገምቱ።':
              'Use your enrollment, staff hours and costs to calculate the monthly price and time needed to break even.'}</p>
            <Link className="sp-action" to="/plans">{am?'ዋጋ ያስሉ':'Calculate school pricing'} →</Link>
          </section>
          <section className="p-6 sm:p-9 rounded-3xl bg-[#E2F6EE]">
            <h2 className="text-2xl font-bold">{am?'የክፍያ ደህንነት':'What if a payment is delayed?'}</h2>
            <p className="mt-3 mb-5">{am?'ማረጋገጫ ያልደረሰውን ክፍያ በታሪክ ይከታተሉ።':'Find the original reference in History and check again. Only confirmed payments appear in collections.'}</p>
            <Link className="sp-outline" to="/trust">{am?'ደህንነትና ለውጦች':'Safety and product updates'} →</Link>
          </section>
        </div>
        <section className="mx-auto max-w-4xl px-5 pb-14">
          <h2 className="text-3xl font-bold mb-6">{am ? 'ተደጋጋሚ ጥያቄዎች' : 'Common questions'}</h2>
          {[
            [am ? 'ክፍያዬ ካልተረጋገጠስ?' : 'What if my payment is still pending?',
              am ? 'ድጋሚ አይክፈሉ። የክፍያ ታሪክዎን ይመልከቱ። በማጣቀሻ ቁጥሩ ትምህርት ቤቱን ያነጋግሩ።' : 'Do not pay again. Check payment history and give your school the transaction reference if the status is still unclear.'],
            [am ? 'በከፊል መክፈል እችላለሁ?' : 'Can I pay in installments?',
              am ? 'ትምህርት ቤቱ ከፈቀደ የሚከፍሉትን መጠን ይምረጡ።' : 'If your school allows partial payments, choose the amount and review the total before continuing.'],
            [am ? 'ምሳሌው እውነተኛ ክፍያ ነው?' : 'Does the example move money?',
              am ? 'አይ። ለማሳያ ብቻ ነው።' : 'No. These are fictional students. The example changes only the numbers on this page.'],
          ].map(([q,a]) => <details key={q} className="border-b border-slate-200 py-4">
            <summary className="font-semibold cursor-pointer py-1 text-lg">{q}</summary>
            <p className="pt-3 leading-relaxed text-slate-600">{a}</p>
          </details>)}
        </section>
        <div className="bg-[#F6F5FC] text-center py-14 px-5">
          <h2 className="text-3xl font-bold mb-6">{am?'ትምህርት ቤትዎን ያስመዝግቡ':'Ready to try your own class list?'}</h2>
          <Link className="sp-action" to="/register">{am?'ማመልከቻ ያስገቡ':'Apply for a trial'} →</Link>
        </div>
      </main>
    </div>
  );
}
