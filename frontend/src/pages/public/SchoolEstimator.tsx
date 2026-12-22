import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n/LanguageContext';
import { estimate, money, base, additional, included } from './pricing';

export function SchoolEstimator({ offline = false }: { offline?: boolean } = {}) {
  const { isAmharic: am } = useLanguage();
  const [count, setCount] = useState(800);
  const [tuition, setTuition] = useState(2500);
  const [hours, setHours] = useState(80);
  const [wage, setWage] = useState(150);
  const [percent, setPercent] = useState(40);
  const [payment,setPayment] = useState(2500);
  const [fee, setFee] = useState(0);
  const [family, setFamily] = useState(false);
  const result = estimate(count, tuition, hours, wage, percent);
  const processing = Math.round(payment * fee) / 100;
  const slider = (id: string, label: string, value: number, update: (value: number) => void,
    max: number, step: number, unit = '', min = 0) => (
    <div>
      <label htmlFor={id} className="flex justify-between gap-2 flex-wrap font-semibold">
        {label}<strong className="text-[#46319B]">{value.toLocaleString('en-US')}{unit}</strong>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={e => update(Number(e.target.value))} className="block w-full h-9 accent-[#5236BC] cursor-pointer"/>
    </div>
  );
  const item = (key: string, value: string) => <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2">
    <span>{key}</span><strong className="tabular-nums">{value}</strong>
  </div>;
  return <div id="pricing" className="space-y-6">
    <div className="grid lg:grid-cols-2 gap-6">
      <section className="bg-white rounded-3xl border border-[#DDD9F0] p-5 sm:p-8 space-y-4">
        <h2 className="text-2xl font-bold">{am ? 'የትምህርት ቤቱ ወጪ' : 'Estimate your monthly cost'}</h2>
        <p>{am ? 'እስከ 250 ንቁ ተማሪዎች በወር ETB 1,500። ለእያንዳንዱ ተጨማሪ ተማሪ ETB 5።' :
          'ETB 1,500 covers the first 250 active students. Each additional student adds ETB 5 per month.'}</p>
        {slider('enrollment',am ? 'ንቁ ተማሪዎች' : 'Active students',count,setCount,10000,1,'',1)}
        <div className="flex flex-wrap gap-2">{[150,250,800,1500,3000].map(n =>
          <button key={n} onClick={() => setCount(n)} aria-pressed={count===n}
            className={count === n ? 'px-3 py-2 rounded-xl text-white bg-[#392781]' : 'px-3 py-2 rounded-xl text-[#392781] bg-[#F3F2F9]'}>{n}</button>)}</div>
        <p>{am ? 'መደበኛ የሙከራ ጊዜ 30 ቀናት ነው። ከሙከራ በኋላ ለቀሩት የወሩ ቀናት ብቻ ይከፈላል።' :
          'The standard trial lasts 30 days from approval. Your first bill covers only the remaining days of that calendar month after the trial.'}</p>
        <p>{am ? 'ቁጥሩ የሚወሰነው የክፍያ ጥያቄው ሲዘጋጅ ነው።' :
          'We count active students when issuing the bill. A separately agreed fixed price replaces this formula.'}</p>
      </section>
      <section className="rounded-3xl bg-[#281E60] text-white p-5 sm:p-8 flex flex-col justify-between gap-5">
        <div aria-live="polite">
          <h2 className="text-xl font-bold text-[#B8F3DA]">{am ? 'ወርሃዊ የትምህርት ቤት ክፍያ' : 'Monthly school subscription'}</h2>
          <p className="text-3xl sm:text-5xl font-bold mt-3 tabular-nums">{money(result.monthly)}</p>
          <output htmlFor="enrollment" className="block mt-3">ETB {(result.monthly / count).toFixed(2)} {am ? 'ለአንድ ተማሪ' : 'per student on average'}</output>
        </div>
        <div className="divide-y divide-white/20">
          {item(am ? 'መሠረታዊ ዋጋ' : 'Base price',money(base))}
          {item(Math.max(0, count - included) + ' × ETB ' + additional, money(result.monthly - base))}
          {item(am ? 'ለ12 ሙሉ ወራት' : '12 full months at this size', money(result.monthly*12))}
        </div>
        {!offline && <Link className="block bg-[#BAF4DB] text-[#231C4D] p-4 rounded-xl text-center font-bold hover:bg-white" to="/register">
          {am ? 'ትምህርት ቤት ይመዝግቡ' : 'Apply for a school trial'} →</Link>}
      </section>
    </div>
    <details className="bg-white border border-[#DDD9F0] rounded-2xl p-5 sm:p-7">
      <summary className="font-bold cursor-pointer text-[#392781]">{am ? 'የሚቆጠብ ጊዜን ይገምቱ' : 'How much staff time would cover the price?'}</summary>
      <div className="grid md:grid-cols-2 gap-6 mt-6">
        <div className="space-y-3">
          {slider('tuition',am ? 'ወርሃዊ ክፍያ (ETB)' : 'Tuition per student (ETB)',tuition,setTuition,30000,50)}
          {slider('hours',am ? 'ወርሃዊ የሂሳብ ሥራ ሰዓት' : 'Monthly reconciliation hours',hours,setHours,500,1)}
          {slider('wage',am ? 'የሰዓት ወጪ (ETB)' : 'Staff cost per hour (ETB)',wage,setWage,1000,5)}
          {slider('savings',am ? 'የሚቆጠብ የሰዓት ግምት' : 'Your estimate of time saved',percent,setPercent,100,1,'%')}
        </div>
        <div aria-live="polite">
          {item(am?'ጠቅላላ የትምህርት ክፍያ':'Tuition billed',money(result.volume))}
          {item(am?'የአሁኑ ወጪ':'Current staff time cost',money(result.labor))}
          {item(am?'የሚቆጠብ ጊዜ ዋጋ':'Value of time saved',money(result.saved))}
          {item(am?'ከደንበኝነት ወጪ በኋላ':'After subscription',money(result.net))}
          {item(am?'ወጪውን ለመሸፈን የሚያስፈልጉ ሰዓታት':'Hours to save to break even', result.breakEvenHours === null ? '—' : String(result.breakEvenHours))}
          <p className="mt-4 text-slate-600">{am?'የጊዜ ዋጋ ግምት ብቻ ነው። የመልእክትና የክፍያ አገልግሎት ወጪ አልተካተተም።':
            'Time saved can free staff for other work. Actual cash savings depend on staffing. Excludes messaging, setup and processing costs.'}</p>
        </div>
      </div>
    </details>
    <details className="bg-white border border-[#DDD9F0] rounded-2xl p-5 sm:p-7">
      <summary className="font-bold cursor-pointer text-[#392781]">{am?'የክፍያ አገልግሎት ወጪ ማወዳደሪያ':'Compare processing costs for one payment'}</summary>
      <div className="grid md:grid-cols-2 gap-6 mt-6">
        <div>
          {slider('fee-base',am?'መጠን (ETB)':'Payment amount (ETB)',payment,setPayment,30000,50)}
          {slider('provider',am?'የምሳሌ መጠን':'Illustrative provider rate',fee,setFee,5,0.1,'%')}
          <label className="flex items-center gap-3"><input type="checkbox" checked={family} onChange={e=>setFamily(e.target.checked)} className="w-5 h-5"/>
            {am?'ወላጅ ይክፈል (ከተፈቀደ)':'Family pays the fee where permitted'}</label>
        </div>
        <div aria-live="polite">
          {item(am?'የአገልግሎት ወጪ':'Processing fee',money(processing))}
          {item(am?'ወላጅ የሚከፍለው':'Family pays',money(payment+(family?processing:0)))}
          {item(am?'ለትምህርት ቤቱ የሚቀር':'School retains',money(payment-(family?0:processing)))}
          <p className="mt-3 text-slate-600">{am?'ይህ ምሳሌ ብቻ ነው። ትክክለኛውን ዋጋ ከመክፈልዎ በፊት ይመልከቱ።':
            'Illustration only. Provider terms determine actual charges. Review the total before paying.'}</p>
        </div>
      </div>
    </details>
  </div>;
}
