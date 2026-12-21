import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n/LanguageContext';
import { PublicHeader } from './PublicHeader';
import './public.css';

export function TrustPage(){
  const { isAmharic: am } = useLanguage();
  const sections = am ? [
    ['ክፍያን ማረጋገጥ','ከመክፈልዎ በፊት የተማሪውን ስም፣ ጊዜ፣ ወጪና ድምር ያረጋግጡ። ዋጋው ከተቀየረ ድምሩን እንደገና ይመልከቱ።'],
    ['የዘገየ ክፍያ','ድጋሚ አይክፈሉ። የክፍያ ታሪክዎን ይመልከቱ። ካልተረጋገጠ ትምህርት ቤቱን በማጣቀሻ ቁጥር ያነጋግሩ።'],
    ['የግል መረጃ','ወላጆች ከመለያቸው ጋር የተገናኙ ተማሪዎችን ያያሉ። የጋራ መሣሪያ ላይ ሲጨርሱ ከመለያዎ ይውጡ። ፒንዎን አያጋሩ።'],
    ['የሙከራ ሁኔታ','Chapa፣ Telebirr እና CBE ለሙከራ ብቻ ናቸው። ትክክለኛ ገንዘብና የግል መረጃ አይጠቀሙ።'],
    ['አዲስ ለውጦች','የዘገዩ ክፍያዎችን መከታተል፣ የዕለት ስብስብ ሪፖርትና በተማሪ ብዛት የሚሰላ ዋጋ።']
  ] : [
    ['Before paying','Check the child, billing period, fee and total. If the amount changes, review a fresh quote. Only a confirmed payment unlocks the receipt.'],
    ['If confirmation is delayed','Avoid paying again. Open History and choose Check payment. If it stays pending, share the reference with your school through its usual support channel. Never share a PIN or password.'],
    ['On a shared device','Parent history is limited to linked students. Private API responses are excluded from the offline app cache. Sign out after use and remove downloaded receipts from shared devices.'],
    ['Provider availability','This preview uses simulated payments. Chapa, Telebirr and CBE require separate approvals and testing before live use. Daily collections describe confirmed records. Verify deposits against bank statements separately.'],
    ['Product updates','This preview adds pending payment recovery, daily collections by payment method, enrollment pricing and a bilingual demo school. Use fictional records only.']
  ];
  return <div className="sp-public"><PublicHeader/><main className="sp-section">
    <p className="sp-kicker">SchoolPay · {am?'ማሳያ':'Preview'}</p>
    <h1 className="sp-title">{am?'ደህንነትና ክፍያዎች':'Payment safety and privacy'}</h1>
    <div className="grid md:grid-cols-2 gap-5 my-8">{sections.map(([title,body])=>
      <section key={title} className="p-6 rounded-2xl bg-[#F6F5FC]"><h2 className="font-bold text-xl mb-3">{title}</h2><p>{body}</p></section>)}</div>
    <Link to="/" className="sp-action">{am?'ወደ መነሻ ገጽ':'Back to home'}</Link>
  </main></div>;
}
