import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n/LanguageContext';
import { SchoolPayLogo } from '../../components/common/SchoolPayLogo';

export const PaymentPlansPage: React.FC = () => {
  const { language, setLanguage, t } = useLanguage();
  const isAmharic = language === 'am';

  const plans = [
    {
      id: 'starter',
      name: isAmharic ? 'የሙከራ ዕቅድ (Starter)' : 'Starter Trial',
      price: isAmharic ? 'ነጻ (90 ቀናት)' : 'ETB 0 / 90 days',
      badge: isAmharic ? '90-ቀን ነጻ ሙከራ' : '90-Day Free Trial',
      summary: isAmharic ? 'እስከ 300 ተማሪዎች ላሏቸው ትምህርት ቤቶች' : 'Up to 300 students',
      features: isAmharic
        ? ['የተማሪዎች እና ወላጆች ፖርታል', 'የአጭር ጽሑፍ (SMS) ደረሰኝ', 'የጥሬ ገንዘብ እና የባንክ ደረሰኝ ምዝገባ']
        : ['Parent & Cashier portals', 'Automated SMS receipts', 'Cash desk & bank slip queue'],
      featured: false,
    },
    {
      id: 'standard',
      name: isAmharic ? 'መደበኛ ዕቅድ (Standard)' : 'Standard School',
      price: isAmharic ? 'ETB 1,500 / በወር' : 'ETB 1,500 / month',
      badge: isAmharic ? 'በብዛት የተመረጠ' : 'Most Popular',
      summary: isAmharic ? 'ያልተገደበ ተማሪዎች እና ቅርንጫፎች' : 'Unlimited students & digital rails',
      features: isAmharic
        ? ['ሁሉም የዲጂታል ክፍያ መንገዶች', 'የኢትዮጵያ 13-ወር ካላንደር', 'ይፋዊ የፒዲኤፍ እና ኤክሴል ሪፖርቶች']
        : ['All digital payment rails included', '13-month Ethiopian calendar billing', 'Official PDF & Excel audit exports'],
      featured: true,
    },
    {
      id: 'enterprise',
      name: isAmharic ? 'ባለብዙ-ቅርንጫፍ (Enterprise)' : 'Multi-Campus',
      price: isAmharic ? 'በስምምነት' : 'Custom Annual',
      badge: isAmharic ? 'ለትላልቅ ተቋማት' : 'Multi-Branch',
      summary: isAmharic ? 'ለብዙ ካምፓሶች እና ትላልቅ ት/ቤቶች' : 'Centralized multi-campus ledger',
      features: isAmharic
        ? ['የተማከለ የቅርንጫፎች ሪፖርት', 'ልዩ የባንክ ማመሳከሪያ ድጋፍ', '24/7 የቴክኒክ ድጋፍ']
        : ['Consolidated branch reporting', 'Dedicated onboarding & SLA', 'Priority 24/7 local support'],
      featured: false,
    },
  ];

  const paymentMethods = [
    {
      name: 'Telebirr',
      desc: isAmharic
        ? 'ከወላጆች ስልክ በቀጥታ ወደ ት/ቤቱ ባንክ በ38 ሚሊሰከንድ የሚገባ ቅጽበታዊ ክፍያ።'
        : 'Instant mobile wallet checkout with cryptographic webhook settlement in 38ms.',
      fee: isAmharic ? 'የትምህርት ቤት ክፍያ፡ 0%' : 'School platform fee: 0%',
    },
    {
      name: 'CBE Birr',
      desc: isAmharic
        ? 'በኢትዮጵያ ንግድ ባንክ ሞባይል ባንኪንግ እና በሲቢኢ ብር ቀጥታ የክፍያ ማረጋገጫ።'
        : 'Direct settlement from Commercial Bank of Ethiopia mobile banking and CBE Birr.',
      fee: isAmharic ? 'ቀጥታ የባንክ ማረጋገጫ' : 'Direct bank verification',
    },
    {
      name: 'Chapa',
      desc: isAmharic
        ? 'በካርድ እና በተለያዩ የሀገር ውስጥ የዲጂታል ባንኮች ክፍያን ለመቀበል የሚያስችል መንገድ።'
        : 'Unified gateway supporting local bank cards and partner mobile wallets.',
      fee: isAmharic ? 'ራስ-ሰር ማመሳከሪያ' : 'Automated reconciliation',
    },
    {
      name: isAmharic ? 'የባንክ ዝውውር (Bank Transfer)' : 'Bank Transfer & Slip',
      desc: isAmharic
        ? 'ወላጆች የባንክ ደረሰኝ ፎቶ ሲጭኑ ካሸሩ በ10 ሰከንድ ውስጥ አጣርቶ ያጸድቃል።'
        : 'Parents upload bank deposit slips for 1-click cashier review and receipt issuance.',
      fee: isAmharic ? 'ምንም ተጨማሪ ክፍያ የለም' : 'Zero gateway surcharge',
    },
    {
      name: isAmharic ? 'የጥሬ ገንዘብ ዴስክ (Cash Desk)' : 'Cash Desk',
      desc: isAmharic
        ? 'በት/ቤት ውስጥ የሚከፈሉ የእጅ በእጅ ክፍያዎችን ከ10 ሰከንድ ባነሰ ጊዜ መመዝገብ።'
        : 'Walk-in cash receipting with duplicate-proof student locks and instant SMS.',
      fee: isAmharic ? 'ፈጣን ኦዲት መዝገብ' : 'Instant audit log',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#15151B]">
      {/* Header */}
      <header className="bg-white border-b border-[#E1E7EC] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          <Link to="/" aria-label="SchoolPay Home">
            <SchoolPayLogo size="md" />
          </Link>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLanguage(isAmharic ? 'en' : 'am')}
              className="px-3.5 py-2 rounded-full border border-[#E1E7EC] bg-white hover:bg-[#F4F6F8] text-[#15151B] font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[18px] md:text-[16px]"
            >
              {isAmharic ? 'EN' : 'አማ'}
            </button>
            <Link
              to="/login"
              className="hidden sm:inline-flex px-4 py-2 rounded-full text-[#15151B] hover:text-[#46319B] font-semibold text-[18px] md:text-[16px]"
            >
              {isAmharic ? 'ግባ' : 'Sign In'}
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center justify-center rounded-full bg-[#C2410C] hover:bg-[#9A2B00] text-white font-bold px-5 py-2.5 text-[18px] md:text-[16px] transition-colors"
            >
              {t('startFreeTrial')}
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-16">
        {/* Hero Header */}
        <section className="max-w-3xl space-y-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-[18px] md:text-[16px] font-semibold text-[#46319B] hover:underline"
          >
            ← {t('backToHome')}
          </Link>
          <h1 className="text-[40px] sm:text-[52px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.19] tracking-[-0.02em] text-[#15151B]">
            {t('paymentPlans')}
          </h1>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
            {t('plansSubtitle')}
          </p>
        </section>

        {/* Subscription Plans Grid */}
        <section aria-labelledby="plans-heading" className="space-y-6">
          <h2 id="plans-heading" className="text-[32px] sm:text-[44px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.3] tracking-[-0.02em] text-[#15151B]">
            {isAmharic ? 'የትምህርት ቤት የደንበኝነት ዕቅዶች' : 'School Subscription Plans'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`rounded-3xl p-7 bg-white border flex flex-col justify-between space-y-6 ${
                  plan.featured
                    ? 'border-[#C2410C] ring-2 ring-[#C2410C]/20 shadow-lg'
                    : 'border-[#E1E7EC] shadow-sm'
                }`}
              >
                <div className="space-y-4">
                  <span
                    className={`inline-block px-3.5 py-1 rounded-full font-bold text-[18px] md:text-[16px] ${
                      plan.featured
                        ? 'bg-[#FFF0EB] text-[#9A3412]'
                        : 'bg-[#F3F2F9] text-[#46319B]'
                    }`}
                  >
                    {plan.badge}
                  </span>
                  <div>
                    <h3 className="text-2xl font-bold text-[#15151B]">{plan.name}</h3>
                    <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
                      {plan.summary}
                    </p>
                  </div>
                  <p className="text-3xl font-extrabold text-[#15151B] fintech-num">
                    {plan.price}
                  </p>
                  <ul className="space-y-2.5 pt-2 border-t border-[#E1E7EC]">
                    {plan.features.map((feat, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 text-[18px] md:text-[16px] text-[#15151B]"
                      >
                        <span className="text-[#46319B] font-bold shrink-0">✓</span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to="/register"
                  className={`w-full inline-flex items-center justify-center rounded-full font-medium font-['AvenirNextWorld-Medium',sans-serif] px-6 py-3.5 text-[18px] md:text-[16px] transition-colors ${
                    plan.featured
                      ? 'bg-[#C2410C] hover:bg-[#9A2B00] text-white'
                      : 'bg-[#46319B] hover:bg-[#382580] text-white'
                  }`}
                >
                  {isAmharic ? 'ትምህርት ቤትዎን ይመዝግቡ →' : 'Register School →'}
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Discounts & Trial Terms (Prominent >= 20px bold discount text) */}
        <section
          aria-labelledby="discounts-heading"
          className="bg-white border border-[#E1E7EC] rounded-3xl p-7 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-8"
        >
          <div className="space-y-3">
            <h2 id="discounts-heading" className="text-2xl font-bold text-[#15151B]">
              {isAmharic ? 'ቅናሾች እና የሙከራ ውሎች' : 'Discounts & Trial Terms'}
            </h2>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
              {isAmharic
                ? '90 ቀናት ሙሉ በሙሉ ነጻ ሙከራ፤ ምንም የክሬዲት ካርድ ወይም የቅድሚያ ክፍያ አያስፈልግም።'
                : '90-day full-feature free trial with zero setup fee or upfront commitment.'}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#FFF0EB] border border-[#C2410C]/30 rounded-2xl p-5">
              <p className="text-[22px] md:text-[20px] font-bold text-[#9A3412]">
                20% Annual Discount
              </p>
              <p className="text-[18px] md:text-[16px] text-[#15151B] mt-1">
                {isAmharic ? 'ለአመታዊ የትምህርት ቤት ክፍያ' : 'On annual school subscriptions'}
              </p>
            </div>
            <div className="bg-[#F3F2F9] border border-[#46319B]/30 rounded-2xl p-5">
              <p className="text-[22px] md:text-[20px] font-bold text-[#46319B]">
                10% Sibling Discount
              </p>
              <p className="text-[18px] md:text-[16px] text-[#15151B] mt-1">
                {isAmharic ? 'ራስ-ሰር የወንድማማች ቅናሽ' : 'Built-in automated tuition rule'}
              </p>
            </div>
          </div>
        </section>

        {/* Payment Methods & Platform Fee Policy */}
        <section aria-labelledby="methods-heading" className="space-y-6">
          <div className="space-y-2">
            <h2 id="methods-heading" className="text-[32px] sm:text-[44px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.3] tracking-[-0.02em] text-[#15151B]">
              {isAmharic ? 'የሚደገፉ የክፍያ መንገዶች እና የክፍያ ፖሊሲ' : 'Supported Payment Methods & Fee Policy'}
            </h2>
            <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
              {isAmharic
                ? '100% የትምህርት ክፍያ በቀጥታ ወደ ት/ቤቱ ባንክ ይገባል፤ ምንም የተደበቀ ክፍያ የለም።'
                : '100% of tuition settles directly into your school account with transparent local rails.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {paymentMethods.map((method) => (
              <div
                key={method.name}
                className="bg-white border border-[#E1E7EC] rounded-2xl p-6 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B]">{method.name}</h3>
                  <span className="text-[18px] md:text-[16px] font-bold text-[#46319B]">
                    {method.fee}
                  </span>
                </div>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                  {method.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};

export default PaymentPlansPage;
