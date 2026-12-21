import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../i18n/LanguageContext';
import { PublicHeader } from './public/PublicHeader';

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
    <section id="example" className="rounded-[2rem] p-4 sm:p-7 bg-white shadow-xl shadow-indigo-900/10 border border-[#DDD9F0]">
      <div className="flex justify-between gap-2 items-center flex-wrap">
        <h2 className="text-xl font-bold">{am ? 'የክፍያ ማጠቃለያ' : 'Class collections'}</h2>
        <span className="rounded-full px-3 py-1 text-[#46319B] bg-[#F3F2F9] font-semibold">{am ? 'ምሳሌ' : 'Sample data'}</span>
      </div>
      <p className="text-slate-600 mt-2">{am ? '3 ተማሪዎች  •  ለእያንዳንዱ 1,400 ብር' : '3 students  ·  ETB 1,400 each'}</p>
      <div aria-live="polite" aria-atomic="true" className="mt-5 bg-[#30236C] text-white rounded-2xl p-5">
        <p>{am ? 'የተሰበሰበ' : 'Collected'}</p>
        <p className="text-3xl sm:text-4xl font-bold tabular-nums mt-1">ETB {money(total)}</p>
        <div aria-hidden="true" className="bg-white/20 rounded-full h-2 my-4">
          <div className="bg-[#83E5CB] h-full rounded-full motion-safe:transition-all" style={{width: total / 4200 * 100 + '%'}} />
        </div>
        <p>ETB {money(4200 - total)} {am ? 'ይቀራል' : 'still due'}</p>
      </div>
      <ul className="my-3 divide-y divide-slate-100">
        {receipts.map(([name, amount, method]) => (
          <li key={name} className="flex items-center flex-wrap justify-between gap-1 py-3">
            <span className="font-semibold">{name}</span>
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
  return (
    <div className="min-h-screen text-lg md:text-base text-[#191833] bg-white">
      <PublicHeader />
      <main>
        <div className="bg-gradient-to-br from-white via-[#F6F4FF] to-[#E3F5F0]">
          <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.15fr_1fr] items-center gap-9 lg:gap-16 py-10 md:py-16 px-5 md:px-8">
            <section>
              <p className="text-[#46319B] font-bold mb-5">{am ? 'ለኢትዮጵያ ትምህርት ቤቶች' : 'For Ethiopian schools and families'}</p>
              <h1 className="text-[2.45rem] sm:text-6xl font-bold tracking-tight leading-[1.14]">
                {am ? 'የተከፈለውን እና የቀረውን በአንድ ቦታ ይመልከቱ' :
                  <>See who paid.<br /><span className="text-[#5037AA]">Know what’s due.</span></>}
              </h1>
              <p className="mt-5 text-lg leading-relaxed text-slate-600 max-w-md">
                {am ? 'የትምህርትና የትራንስፖርት ክፍያዎችን ይከታተሉ። ወላጆች ቀሪ ክፍያንና ደረሰኞችን በስልክ ማየት ይችላሉ።' :
                  'Track tuition, transport and partial payments in one place. Families can check balances and find receipts on their phones.'}
              </p>
              <div className="flex flex-col sm:flex-row flex-wrap mt-7 gap-3 text-center font-bold">
                <Link to="/login?tab=parent" className="bg-[#46319B] hover:bg-[#30236C] text-white rounded-xl px-5 py-4">{am ? 'የትምህርት ክፍያ ይክፈሉ' : 'Pay school fees'} →</Link>
                <Link to="/register" className="bg-white border border-[#CBC4E9] text-[#382580] hover:bg-[#F3F2F9] rounded-xl px-5 py-4">{am ? 'ትምህርት ቤት ይመዝግቡ' : 'Register your school'}</Link>
              </div>
              <Link className="inline-block pt-5 text-[#46319B] underline underline-offset-4" to="/plans">{am ? 'የትምህርት ቤት ዋጋ' : 'See school pricing'}</Link>
            </section>
            <CollectionExample />
          </div>
        </div>
        <section className="mx-auto max-w-4xl px-5 py-14">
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
      </main>
    </div>
  );
}
