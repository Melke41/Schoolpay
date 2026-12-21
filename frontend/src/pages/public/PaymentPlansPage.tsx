import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n/LanguageContext';
import { PublicHeader } from './PublicHeader';

export function PaymentPlansPage() {
  const { isAmharic: am } = useLanguage();
  const [students, setStudents] = useState(650);
  const monthlyPrice = 1500;
  return (
    <div className="min-h-screen text-lg md:text-base bg-[#F6F5FC] text-[#191833]">
      <PublicHeader />
      <main className="max-w-4xl mx-auto px-5 py-12 md:py-20">
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">{am ? 'የትምህርት ቤት ዋጋ' : 'School pricing'}</h1>
        <p className="text-lg text-slate-600 mt-4 mb-8">
          {am ? 'የትምህርት ቤቱ የደንበኝነት ዋጋ ከወላጆች ክፍያ የተለየ ነው።' :
            'The school pays the subscription. Family payments and any processing fees are separate.'}
        </p>
        <div className="grid md:grid-cols-2 gap-5">
          <section className="rounded-3xl bg-[#30236C] text-white p-6 md:p-8 space-y-5">
            <h2 className="font-semibold text-xl text-white">{am ? 'መደበኛ የደንበኝነት ዋጋ' : 'Standard subscription'}</h2>
            <p><strong className="text-3xl">ETB {monthlyPrice.toLocaleString('en-US')}</strong> / {am ? 'በወር' : 'month'}</p>
            <p>{am ? 'የ30 ቀናት ነጻ ሙከራ። የመጨረሻ ዋጋውና የሙከራ ቀናት በምዝገባ ወቅት ይረጋገጣሉ።' :
              'The standard trial is 30 days. Confirm the exact terms and start date with your school at approval.'}</p>
            <Link to="/register" className="inline-block rounded-xl px-5 py-3 bg-white text-[#30236C] font-bold">
              {am ? 'ትምህርት ቤት ይመዝግቡ' : 'Register your school'} →
            </Link>
          </section>
          <section className="rounded-3xl p-6 md:p-8 bg-white border border-[#DDD9F0] space-y-5">
            <h2 className="text-xl font-bold">{am ? 'የወር ወጪ ግምት' : 'Estimate your monthly cost'}</h2>
            <label htmlFor="enrollment" className="block">{am ? 'የተማሪዎች ብዛት' : 'Students'} <strong>{students.toLocaleString('en-US')}</strong></label>
            <input id="enrollment" className="w-full accent-[#46319B]" type="range" min="50" max="3000" step="50"
              value={students} onChange={event => setStudents(Number(event.target.value))} />
            <output htmlFor="enrollment" className="block font-bold text-2xl text-[#46319B]">ETB {(monthlyPrice / students).toFixed(2)} {am ? 'ለአንድ ተማሪ' : 'per student'}</output>
            <p className="text-slate-600">{am ? 'ይህ ለማሳያ ብቻ ነው።' : 'The monthly subscription divided by enrollment. This is a planning estimate for the school.'}</p>
          </section>
        </div>
        <section className="mt-9 space-y-3">
          <h2 className="font-bold text-2xl">{am ? 'ለወላጆች' : 'For families'}</h2>
          <p>{am ? 'የክፍያ አማራጮች በትምህርት ቤቱ ይወሰናሉ። ከመክፈልዎ በፊት ጠቅላላ ክፍያውን ያረጋግጡ።' :
            'Available payment methods depend on the school and provider. Check the tuition amount, any processing fee and total before continuing to checkout.'}</p>
          <Link className="inline-block underline underline-offset-4 text-[#46319B] font-bold" to="/login?tab=parent">{am ? 'የወላጅ መግቢያ' : 'Parent sign in'} →</Link>
        </section>
      </main>
    </div>
  );
}
