import { useState } from 'react';
import { useLanguage } from '../../i18n/LanguageContext';
import { money } from './pricing';

type Action = 'full' | 'part' | 'cash' | 'pending' | 'failed' | 'sibling';
type Entry = { action: Action; status: 'pending' | 'failed' | 'confirmed' };
const groups = [['Abebe','Hana','Kaleb'],['Saron','Elias','Liya']];
const localNames = [['አበበ','ሐና','ካሌብ'],['ሳሮን','ኤልያስ','ሊያ']];
const csv = (rows: (number|string)[][]) => 'data:text/csv;charset=utf-8,' +
  encodeURIComponent('\uFEFF' + rows.map(row => row.join(',')).join('\r\n'));

export function SchoolDemo() {
  const { isAmharic: am } = useLanguage();
  const [grade, setGrade] = useState(0);
  const [month, setMonth] = useState(0);
  const [filter, setFilter] = useState(0);
  const [entries, setEntries] = useState<Record<string,Entry | undefined>>({});
  const key = grade + '-' + month;
  const current = entries[key];
  const action = current?.action;
  const confirmed = current?.status === 'confirmed';
  const pending = current?.status === 'pending';
  const failed = current?.status === 'failed';
  const names = (am ? localNames : groups)[grade];
  const periods = am ? ['መስከረም 2018','ጥቅምት 2018'] : ['Meskerem 2018','Tikimt 2018'];
  const tuition = 2000 + grade * 500;
  const discount = action === 'sibling' ? tuition / 10 : 0;
  const amount = tuition + 500 - discount;
  const payment = action === 'part' ? 800 : amount;
  const paid = confirmed ? payment : 0;
  const dues = [amount,tuition,tuition + 500];
  const payments = [paid,tuition,month ? 0 : 600];
  const method = action === 'cash' ? (am?'ጥሬ ገንዘብ':'Cash') : (am?'ዲጂታል':'Digital');
  const total = payments.reduce((a,b)=>a+b,0);
  const balance = dues.reduce((a,b)=>a+b,0)-total;
  const states = am ? ['ሁሉም','የተከፈለ','በከፊል','ያልተከፈለ','በመጠባበቅ ላይ'] : ['All','Paid','Partial','Unpaid','Pending'];
  const rows = names.map((name,i) => ({
    name, due:dues[i], paid:payments[i], method:payments[i] ? (i===0 ? method : i===1 ? (am?'ጥሬ ገንዘብ':'Cash') : (am?'ዲጂታል':'Digital')) : '—',
    state: i===0 && pending ? 4 : payments[i] === dues[i] ? 1 : payments[i] ? 2 : 3,
  }));
  const ref = 'DEMO-G' + (grade+5) + '-M' + (month+1);
  const scenarios: [Action,string][] = [
    ['full',am?'ሙሉ ክፍያ':'Pay in full'],['part',am?'ETB 800 ክፈል':'Pay ETB 800'],
    ['cash',am?'ጥሬ ገንዘብ':'Record cash'],['sibling',am?'የወንድምና እህት ቅናሽ 10%':'10% sibling discount'],
    ['pending',am?'የዘገየ ማረጋገጫ':'Delay confirmation'],['failed',am?'ያልተሳካ ክፍያ':'Simulate failure'],
  ];
  function post(entry?: Entry) {
    setEntries(previous => ({...previous,[key]:entry}));
    setFilter(0);
  }
  const receipt = (am?'የምሳሌ ደረሰኝ':'Sample receipt') + ' · ' + ref + '\n' + names[0] + ' · ' + periods[month] +
    '\n' + method + ' · ' + money(paid) + '\n' + (am?'ቀሪ ':'Balance ') + money(amount-paid);
  return <section id="demo" className="sp-section">
    <p className="sp-kicker">{am?'የሙከራ ትምህርት ቤት':'Interactive demo school'}</p>
    <h2 className="sp-title">{am?'አንድ ክፍያ፣ ሁለት እይታዎች።':'Follow a payment from phone to ledger.'}</h2>
    <p className="mt-3 max-w-2xl text-slate-600">{am?'ክፍልና ወር ይምረጡ። መረጃው ለምሳሌ ብቻ ነው። ገንዘብ አይተላለፍም።':
      'Pick a class and month, then try a scenario for the first student. All names and payments are fictional. No money moves.'}</p>
    <div className="sp-board mt-7">
      <div className="flex gap-3 flex-wrap justify-between items-center mb-5">
        <div className="flex flex-wrap gap-2">
          <select aria-label={am?'ክፍል':'Grade'} value={grade} onChange={e=>{setGrade(+e.target.value);setFilter(0);}}>
            {[5,6].map((n,i)=><option key={n} value={i}>{am?n+'ኛ ክፍል':'Grade '+n}</option>)}
          </select>
          <select aria-label={am?'ወር':'Billing month'} value={month} onChange={e=>{setMonth(+e.target.value);setFilter(0);}}>
            {periods.map((v,i)=><option key={i} value={i}>{v}</option>)}
          </select>
        </div>
        <span>{month?'11 Oct – 9 Nov 2025':'11 Sep – 10 Oct 2025'}</span>
      </div>
      <div className="grid lg:grid-cols-[0.9fr_1.3fr] gap-5">
        <div className="bg-white p-4 sm:p-7 rounded-3xl min-w-0">
          <p className="sp-kicker">{am?'የወላጅ እይታ':'Family view'}</p>
          <h3 className="my-4 text-2xl font-bold">{names[0]}</h3>
          <p className="sp-row">{am?'ትምህርት':'Tuition'} <b>{money(tuition)}</b></p>
          <p className="sp-row">{am?'ትራንስፖርት':'Transport'} <b>ETB 500</b></p>
          {discount>0 && <p className="sp-row">{am?'ቅናሽ':'Sibling discount'} <b>−{money(discount)}</b></p>}
          <p className="sp-row font-bold text-[#44328A]">{am?'ቀሪ':'Balance'} <b>{money(amount-paid)}</b></p>
          <div aria-live="polite" className="mt-4">
            {confirmed && <div className="rounded-xl bg-emerald-50 p-4 text-emerald-900">
              <strong>✓ {method} · {money(paid)}</strong>
              <a className="block underline mt-2" download={ref+'-receipt.txt'} href={'data:text/plain;charset=utf-8,'+encodeURIComponent(receipt)}>
                {am?'የምሳሌ ደረሰኝ ያውርዱ':'Download sample receipt'}</a>
            </div>}
            {pending && <><p>{am?'በመጠባበቅ ላይ። ድጋሚ አይክፈሉ።':'Awaiting confirmation. Do not pay again.'}</p>
              <button className="sp-action mt-3" onClick={()=>post({action:'full',status:'confirmed'})}>{am?'ማረጋገጫ አሳይ':'Simulate confirmation'}</button></>}
            {failed && <p className="mb-3 text-red-800">{am?'አልተሳካም። ቀሪው አልተለወጠም።':'Payment failed. The balance is unchanged. Try again.'}</p>}
          </div>
          {!confirmed && !pending && <div className="grid sm:grid-cols-2 gap-2 mt-4">
            {scenarios.map(([id,label])=><button key={id} className={id==='full'?'sp-action':'sp-outline'}
              onClick={()=>post({action:id,status:id==='pending'||id==='failed'?id:'confirmed'})}>{label}</button>)}
          </div>}
          {current && <button className="underline mt-4 py-2" onClick={()=>post()}>{am?'ምሳሌውን እንደገና ይጀምሩ':'Reset this class and month'}</button>}
        </div>
        <div className="min-w-0 bg-white p-4 sm:p-7 rounded-3xl">
          <div className="sp-row"><p className="sp-kicker">{am?'የትምህርት ቤት እይታ':'School ledger'}</p>
            <select aria-label={am?'ሁኔታ':'Payment status'} value={filter} onChange={e=>setFilter(+e.target.value)}>
              {states.map((s,i)=><option key={i} value={i}>{s}</option>)}
            </select></div>
          <div aria-live="polite" className="flex flex-wrap gap-5 my-5">
            <div>{am?'የተሰበሰበ':'Class total'}<strong className="block text-2xl text-[#176044]">{money(total)}</strong></div>
            <div>{am?'ቀሪ':'Outstanding'}<strong className="block text-2xl">{money(balance)}</strong></div>
          </div>
          <ul className="divide-y border-y border-slate-200">
            {rows.filter(r=>!filter||r.state===filter).map(r=><li className="sp-row" key={r.name}>
              <div><b>{r.name}</b><p className="text-slate-600">{states[r.state]} · {r.method}</p></div>
              <div className="text-right"><b>{money(r.paid)}</b><p className="text-slate-600">{am?'ቀሪ':'Due'} {money(r.due-r.paid)}</p></div>
            </li>)}
          </ul>
          {filter!==0 && rows.every(r=>r.state!==filter) && <p className="py-4">{am?'ምንም የለም':'No matching students.'}</p>}
          <a className="inline-block mt-5 underline text-[#392781] font-bold" download={ref+'.csv'}
            href={csv([['DEMO','Grade','Month','Student','Billed ETB','Paid ETB','Balance ETB','Status','Method'],
              ...rows.map(r=>[ref,grade+5,periods[month],r.name,r.due,r.paid,r.due-r.paid,states[r.state],r.method])])}>
            {am?'የክፍል ሪፖርት ያውርዱ':'Download whole class report'} ↓ CSV</a>
        </div>
      </div>
    </div>
  </section>;
}
