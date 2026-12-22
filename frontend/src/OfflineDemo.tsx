import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { LanguageContext } from './i18n/useLanguage';
import { SchoolPayLogo } from './components/common/SchoolPayLogo';
import { SchoolDemo } from './pages/public/SchoolDemo';
import { SchoolEstimator } from './pages/public/SchoolEstimator';
import './index.css';
import './pages/public/public.css';

export function OfflineDemo() {
  const [am, setAm] = useState(false);
  const [cash, setCash] = useState(600);
  const [deposit, setDeposit] = useState(2200);
  const [confirmed, setConfirmed] = useState(true);
  const net = confirmed ? 2200 : 1400;
  const labels = am ? ['ክፍያ','የቀን ሂሳብ','ዋጋ'] : ['Family payment','Day close','School pricing'];
  const [tab, setTab] = useState(0);
  return <LanguageContext.Provider value={{ language:am?'am':'en', isAmharic:am, setLanguage:l=>setAm(l==='am'), t:key=>key }}>
    <div className="sp-public bg-[#F6F5FC]" lang={am?'am':'en'}>
      <header className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center gap-4">
          <SchoolPayLogo size="sm"/>
          <span className="text-sm mr-auto">{am?'የሙከራ መረጃ ብቻ':'Offline demo · Fictional records only'}</span>
          <button className="sp-outline" onClick={()=>setAm(!am)}>{am?'English':'አማርኛ'}</button>
          <nav className="basis-full flex gap-2 flex-wrap">{labels.map((label,i)=>
            <button key={i} aria-pressed={tab===i} className={tab===i?'sp-action':'sp-outline'} onClick={()=>setTab(i)}>{label}</button>)}</nav>
        </div>
      </header>
      <main>
        <div hidden={tab!==0}><SchoolDemo/></div>
        <section hidden={tab!==1} className="sp-section">
          <p className="sp-kicker">{am?'የተለየ ምሳሌ':'Separate training example · ETB'}</p>
          <h1 className="sp-title">{am?'የቀን ሂሳብ ያረጋግጡ':'Can you balance the day?'}</h1>
          <p className="my-5">{am?'የእያንዳንዱ ተማሪ ክፍያ 1,400 ብር ነው።':'Each student owes ETB 1,400. This example assumes the provider retains the entire family fee.'}</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {['Aster','Biniam','Chaltu'].map((name,i)=><div key={name} className="p-5 bg-white rounded-xl">
              <h2 className="font-bold">{name}</h2>
              <p>{i===1?(am?'ጥሬ ገንዘብ':'Cash'):(am?'ዲጂታል':'Digital')} · {[1400,600,confirmed?800:0][i]}</p>
              <p>{am?'የአገልግሎት ክፍያ':'Family fee'} · {[35,0,confirmed?20:0][i]}</p>
            </div>)}
          </div>
          <label className="flex items-center gap-3 py-5"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
            {am?'የቻልቱ ክፍያ ተረጋግጧል':'Chaltu’s digital payment is confirmed'}</label>
          <div className="grid sm:grid-cols-2 gap-5">
            {([ [am?'የተቆጠረ ጥሬ ገንዘብ':'Counted cash',cash,setCash,600],
              [am?'የባንክ ገቢ':'Bank deposit',deposit,setDeposit,net] ] as const).map(([label,value,change,expected]) =>
              <label key={expected} className="bg-white rounded-xl p-5">{label} · {value}
                <input className="w-full block my-3" type="range" value={value} max={expected===600?1000:3000} step="5" onChange={e=>change(+e.target.value)}/>
                <strong aria-live="polite">{am?'ልዩነት':'Difference'} · {value-expected}</strong>
              </label>)}
          </div>
          <div className="mt-5 rounded-2xl bg-[#281E60] text-white p-6 space-y-2" role="status">
            <p>{am?'የተከፈለ':'Applied to tuition'} · ETB {net+600} &nbsp; {am?'ቀሪ':'Still due'} · ETB {3600-net}</p>
            <p>{am?'ጠቅላላ ክፍያ':'Families paid including fees'} · ETB {net+600+(confirmed?55:35)}</p>
            <strong>{cash===600 && deposit===net ? (am?'ሂሳቡ ተመሳስሏል':'Cash and deposit match') :
              (am?'ልዩነቱን ያረጋግጡ':'Review each difference before approval')}</strong>
          </div>
        </section>
        <section hidden={tab!==2} className="sp-section"><h1 className="sp-title mb-6">{labels[2]}</h1><SchoolEstimator offline/></section>
      </main>
    </div>
  </LanguageContext.Provider>;
}
createRoot(document.getElementById('root')!).render(<OfflineDemo/>);
