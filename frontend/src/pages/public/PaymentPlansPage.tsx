import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n/LanguageContext';
import { PublicHeader } from './PublicHeader';
import { SchoolEstimator } from './SchoolEstimator';
import './public.css';

export function PaymentPlansPage() {
  const { isAmharic: am } = useLanguage();
  return <div className="sp-public bg-[#F6F5FC]">
    <PublicHeader />
    <main className="sp-section">
      <p className="sp-kicker">{am?'ዋጋ':'School pricing'}</p>
      <h1 className="sp-title">{am?'እንደ ተማሪ ብዛት የሚስተካከል ዋጋ።':'One plan, sized to your school.'}</h1>
      <p className="mt-4 mb-8 max-w-3xl text-slate-600">{am?'የተማሪ መዝገብ፣ የወላጅ መግቢያ፣ ደረሰኝ፣ የጥሬ ገንዘብ መዝገብና ሪፖርት ያካትታል።':
        'Every school gets student records, family access, receipts, cash recording, installment tracking, discounts and reports.'}</p>
      <SchoolEstimator />
      <section className="mt-10 space-y-4 max-w-3xl">
        <h2 className="font-bold text-2xl">{am?'ለወላጆች':'For families'}</h2>
        <p>{am?'የወላጅ መግቢያና ደረሰኝ ነጻ ናቸው። የሚገኙ ዘዴዎችና የክፍያ ወጪዎች በትምህርት ቤቱና በአቅራቢው ይወሰናሉ።':
          'Family accounts, payment history and receipts are free. Your school and provider determine which methods are available. Check any processing fee and the total before checkout.'}</p>
        <Link className="inline-block underline text-[#46319B] font-bold" to="/login?tab=parent">{am?'የወላጅ መግቢያ':'Parent sign in'} →</Link>
        <h2 className="font-bold text-2xl pt-4">{am?'ተጨማሪ አገልግሎቶች':'Optional services'}</h2>
        <p>{am?'የምዝገባ ድጋፍ፣ የድሮ መረጃ ማስገባትና የመልእክት ወጪ በተለየ ስምምነት ይወሰናል።':
          'Discuss assisted setup, historical data imports and SMS usage at approval. Agree on any separate costs before starting.'}</p>
      </section>
    </main>
  </div>;
}
