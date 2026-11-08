import React, { useState } from 'react';
import {
  ZapIcon,
  ShieldIcon,
  FileTextIcon,
  LockIcon,
  ScaleIcon,
  BarChartIcon,
  SmartphoneIcon,
  MessageSquareIcon,
  BanknotesIcon,
  SchoolIcon,
  BriefcaseIcon,
  CalendarIcon,
  CheckCircleIcon,
} from './Icons';

interface MegaMenuProps {
  isAmharic?: boolean;
  onNavigate?: (anchorId: string) => void;
}

export const PayoneerMegaMenu: React.FC<MegaMenuProps> = ({
  isAmharic = false,
  onNavigate,
}) => {
  const [activeMenu, setActiveMenu] = useState<'products' | 'solutions' | 'resources' | null>(null);

  const handleItemClick = (e: React.MouseEvent, anchorId: string) => {
    e.preventDefault();
    setActiveMenu(null);
    if (onNavigate) {
      onNavigate(anchorId);
    } else {
      const el = document.getElementById(anchorId.replace('#', ''));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  // Products Menu Data (3 Columns)
  const productsColumns = [
    {
      category: isAmharic ? 'የኢትዮጵያ ዲጂታል የክፍያ መንገዶች' : 'Ethiopian Payment Rails',
      items: [
        {
          title: isAmharic ? 'የቴሌብር ቅጽበታዊ ክፍያ' : 'Telebirr Instant Checkout API',
          desc: isAmharic ? 'በ38 ሚሊሰከንድ ውስጥ ክሪፕቶግራፊክ ማመሳከሪያ' : 'Instant cryptographic webhook clearance in 38ms',
          target: 'demo',
          badge: '38ms',
          icon: <span className="font-bold text-xs text-[#0072BC]">tb</span>,
          iconBg: 'bg-[#0072BC]/10',
        },
        {
          title: isAmharic ? 'የኢትዮጵያ ንግድ ባንክ (CBE Birr)' : 'CBE Birr & Mobile Banking',
          desc: isAmharic ? 'ከንግድ ባንክ ቀጥታ የክፍያ ማረጋገጫ' : 'Direct settlement from Commercial Bank of Ethiopia',
          target: 'demo',
          badge: 'DIRECT',
          icon: <span className="font-bold text-xs text-[#6C2D82]">CBE</span>,
          iconBg: 'bg-[#6C2D82]/10',
        },
        {
          title: isAmharic ? 'የተማሪ ክፍያ ቼክአውት' : 'Student Tuition Checkout',
          desc: isAmharic ? 'የወር የትምህርት እና የሰርቪስ ክፍያ' : 'Seamless fee collection across all grades',
          target: 'platform',
          icon: <BanknotesIcon className="w-4 h-4 text-[#059669]" />,
          iconBg: 'bg-[#059669]/10',
        },
        {
          title: isAmharic ? 'የአጭር ጽሑፍ ደረሰኝ (SMS)' : "Africa's Talking SMS Gateway",
          desc: isAmharic ? 'ክፍያው እንደተጠናቀቀ ለወላጅ የሚላክ መልእክት' : 'Automated SMS receipts dispatched directly to parents',
          target: 'features',
          icon: <MessageSquareIcon className="w-4 h-4 text-[#F59E0B]" />,
          iconBg: 'bg-[#F59E0B]/10',
        },
      ],
    },
    {
      category: isAmharic ? 'የትምህርት ቤት ስራዎች እና ካሸር ዴስክ' : 'School Operations & Teller Desk',
      items: [
        {
          title: isAmharic ? 'የ10-ሰከንድ የጥሬ ገንዘብ ምዝገባ' : '10-Second Cash Recording Desk',
          desc: isAmharic ? 'በስልክ ቁጥር ድግግሞሽን ወዲያውኑ መከላከል' : 'Walk-in cash receipting with duplicate-proof locks',
          target: 'platform',
          badge: 'FAST',
          icon: <BriefcaseIcon className="w-4 h-4 text-[#46319B]" />,
          iconBg: 'bg-[#46319B]/10',
        },
        {
          title: isAmharic ? 'የባንክ ደረሰኝ ማጣሪያ መስመር' : 'Bank Deposit Slip Queue',
          desc: isAmharic ? 'ወላጆች የጫኑትን የባንክ ደረሰኝ ማረጋገጥ' : 'Cashier verification and slip approval queue',
          target: 'platform',
          icon: <FileTextIcon className="w-4 h-4 text-[#0284C7]" />,
          iconBg: 'bg-[#0284C7]/10',
        },
        {
          title: isAmharic ? 'የ13ቱ ወራት የኢትዮጵያ ካላንደር' : 'Julian Day Academic Calendar',
          desc: isAmharic ? 'ከመስከረም እስከ ሰኔ ወርሀዊ ክፍያ' : 'Native 13-month billing engine (Meskerem–Sene)',
          target: 'features',
          badge: '2017 E.C.',
          icon: <CalendarIcon className="w-4 h-4 text-[#059669]" />,
          iconBg: 'bg-[#059669]/10',
        },
        {
          title: isAmharic ? 'ራስ-ሰር የወንድማማች ቅናሽ' : 'Automated Sibling Discounts',
          desc: isAmharic ? 'ለ2ኛ ልጅ 10% የክፍያ ቅናሽ ስሌት' : 'Configurable 10% second-child tuition calculations',
          target: 'features',
          icon: <ScaleIcon className="w-4 h-4 text-[#E11D48]" />,
          iconBg: 'bg-[#E11D48]/10',
        },
      ],
    },
    {
      category: isAmharic ? 'የአስተዳደር እና ቁጥጥር ስብስብ' : 'Institutional Suite & Security',
      items: [
        {
          title: isAmharic ? 'ማዕከላዊ የገንዘብ ቁጥጥር' : 'Executive Collection Intelligence',
          desc: isAmharic ? 'የ12 ወራት የትምህርት ዘመን የሂሳብ ሪፖርት' : 'Real-time analytics and collection pacing',
          target: 'platform',
          icon: <BarChartIcon className="w-4 h-4 text-[#46319B]" />,
          iconBg: 'bg-[#46319B]/10',
        },
        {
          title: isAmharic ? 'የኦዲት መዝገብ እና ደህንነት' : 'Audit Vault & PostgreSQL RLS',
          desc: isAmharic ? '100% የተረጋገጠ የትምህርት ቤት ዳታ ደህንነት' : 'Cryptographic tenant isolation with zero data leaks',
          target: 'security-vault',
          badge: 'OWASP-10',
          icon: <LockIcon className="w-4 h-4 text-[#0B132B]" />,
          iconBg: 'bg-[#0B132B]/10',
        },
        {
          title: isAmharic ? 'ይፋዊ የፒዲኤፍ እና ኤክሴል ደረሰኝ' : 'OpenPDF Official Tax Receipts',
          desc: isAmharic ? 'ህጋዊ A4 ደረሰኝ በአንድ ጠቅታ ማመንጨት' : 'Standard Ministry-compliant printable receipts',
          target: 'features',
          icon: <FileTextIcon className="w-4 h-4 text-[#46319B]" />,
          iconBg: 'bg-[#46319B]/10',
        },
        {
          title: isAmharic ? 'ባለብዙ-ቅርንጫፍ ት/ቤቶች' : 'Multi-Campus Academy Suite',
          desc: isAmharic ? 'የተለያዩ ቅርንጫፎችን በአንድ ላይ መቆጣጠር' : 'Consolidated multi-branch financial governance',
          target: 'platform',
          icon: <SchoolIcon className="w-4 h-4 text-[#059669]" />,
          iconBg: 'bg-[#059669]/10',
        },
      ],
    },
  ];

  // Solutions Menu Data (2 Columns)
  const solutionsColumns = [
    {
      category: isAmharic ? 'በተጠቃሚ ሚና' : 'By Stakeholder Role',
      items: [
        {
          title: isAmharic ? 'የትምህርት ቤት ዳይሬክተሮች እና ባለቤቶች' : 'For School Directors & Owners',
          desc: isAmharic ? 'የተሟላ የፋይናንስ ቁጥጥር እና የካላንደር አስተዳደር' : 'Executive financial oversight, forecasts & collections',
          target: 'platform',
          icon: <SchoolIcon className="w-4 h-4 text-[#46319B]" />,
          iconBg: 'bg-[#46319B]/10',
        },
        {
          title: isAmharic ? 'የሂሳብ ሹሞች እና ካሸሮች' : 'For Cashiers & Accountants',
          desc: isAmharic ? 'የ10-ሰከንድ የጥሬ ገንዘብ ምዝገባ እና የባንክ ማጣሪያ' : 'Fast teller desk with zero double-entry errors',
          target: 'platform',
          icon: <BriefcaseIcon className="w-4 h-4 text-[#059669]" />,
          iconBg: 'bg-[#059669]/10',
        },
        {
          title: isAmharic ? 'ወላጆች እና አሳዳጊዎች' : 'For Parents & Guardians',
          desc: isAmharic ? 'ያለ መተግበሪያ ማውረድ በቴሌብር እና ሲቢኢ መክፈል' : 'Bilingual Amharic/English mobile PWA wallet',
          target: 'platform',
          icon: <SmartphoneIcon className="w-4 h-4 text-[#0072BC]" />,
          iconBg: 'bg-[#0072BC]/10',
        },
      ],
    },
    {
      category: isAmharic ? 'በትምህርት ተቋም ደረጃ' : 'By Institution Type',
      items: [
        {
          title: isAmharic ? 'መዋዕለ ህጻናት እና መጀመሪያ ደረጃ (KG–8)' : 'Kindergartens & Primary Schools',
          desc: isAmharic ? 'የወርሀዊ ክፍያ፣ የሰርቪስ እና የወንድማማች ቅናሽ' : 'Termly tuition, transport zones & sibling rules',
          target: 'roi-calculator',
          icon: <ZapIcon className="w-4 h-4 text-[#F59E0B]" />,
          iconBg: 'bg-[#F59E0B]/10',
        },
        {
          title: isAmharic ? 'ሁለተኛ ደረጃ እና አጠቃላይ ት/ቤቶች (9–12)' : 'Secondary & Preparatory Academies',
          desc: isAmharic ? 'የትምህርት እና የፈተና ምዝገባ ክፍያዎች' : 'Automated termly billing & national exam fees',
          target: 'roi-calculator',
          icon: <CheckCircleIcon className="w-4 h-4 text-[#059669]" />,
          iconBg: 'bg-[#059669]/10',
        },
        {
          title: isAmharic ? 'ባለብዙ-ካምፓስ የትምህርት አውታሮች' : 'Multi-Campus Educational Chains',
          desc: isAmharic ? 'የተማከለ የቅርንጫፎች የሂሳብ ሪፖርት' : 'Centralized financial ledgers across regional branches',
          target: 'roi-calculator',
          icon: <ShieldIcon className="w-4 h-4 text-[#46319B]" />,
          iconBg: 'bg-[#46319B]/10',
        },
      ],
    },
  ];

  // Resources Menu Data (2 Columns)
  const resourcesColumns = [
    {
      category: isAmharic ? 'በይነተገናኝ መሳሪያዎች' : 'Interactive Tools',
      items: [
        {
          title: isAmharic ? 'የቀጥታ ክፍያ እና ዌብሁክ ሞካሪ' : 'Live Payment & Webhook Simulator',
          desc: isAmharic ? 'የቴሌብር እና ሲቢኢ የክፍያ ሂደት በ1.2 ሰከንድ ሞክር' : 'Simulate a live tuition transaction state machine',
          target: 'demo',
          badge: '1.2s',
          icon: <ZapIcon className="w-4 h-4 text-[#0072BC]" />,
          iconBg: 'bg-[#0072BC]/10',
        },
        {
          title: isAmharic ? 'የትምህርት ቤት የትርፍ ማስያ (ROI)' : 'School ROI & Time-Savings Calculator',
          desc: isAmharic ? 'በተማሪዎች ብዛት የሚቆጠበውን ገንዘብ እና ጊዜ አስላ' : 'Estimate monthly cash flow boost & hours saved',
          target: 'roi-calculator',
          icon: <BarChartIcon className="w-4 h-4 text-[#059669]" />,
          iconBg: 'bg-[#059669]/10',
        },
      ],
    },
    {
      category: isAmharic ? 'መመሪያዎች እና ድጋፍ' : 'Guidance & Compliance',
      items: [
        {
          title: isAmharic ? 'የብሔራዊ ባንክ መመሪያዎች ተገዢነት' : 'National Bank of Ethiopia Compliance',
          desc: isAmharic ? 'የዲጂታል ክፍያ መመሪያዎችን ያሟላ አሰራር' : 'Strict alignment with NBE digital payment directives',
          target: 'security-vault',
          badge: 'NBE',
          icon: <ShieldIcon className="w-4 h-4 text-[#0B132B]" />,
          iconBg: 'bg-[#0B132B]/10',
        },
        {
          title: isAmharic ? 'ተደጋግመው የሚጠየቁ ጥያቄዎች' : 'Frequently Asked Questions (FAQ)',
          desc: isAmharic ? 'የካላንደር፣ የክፍያ እና የመረጃ ደህንነት ጥያቄዎች' : 'Answers on Ethiopian calendar, onboarding & security',
          target: 'faq',
          icon: <CheckCircleIcon className="w-4 h-4 text-[#46319B]" />,
          iconBg: 'bg-[#46319B]/10',
        },
      ],
    },
  ];

  return (
    <nav className="hidden lg:flex items-center gap-1 xl:gap-2">
      {/* 1. Products Dropdown */}
      <div
        className="relative group"
        onMouseEnter={() => setActiveMenu('products')}
        onMouseLeave={() => setActiveMenu(null)}
      >
        <button
          type="button"
          onClick={() => setActiveMenu(activeMenu === 'products' ? null : 'products')}
          className={`px-3.5 py-2 rounded-full text-sm font-semibold flex items-center gap-1.5 transition-colors focus:outline-none ${
            activeMenu === 'products'
              ? 'text-[#46319B] bg-[#F3F2F9]'
              : 'text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9]'
          }`}
        >
          <span>{isAmharic ? 'ምርቶች' : 'Products'}</span>
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              activeMenu === 'products' ? 'rotate-180 text-[#46319B]' : 'text-[#606067]'
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {/* Mega Menu Dropdown Container (Payoneer Architecture) */}
        {activeMenu === 'products' && (
          <div className="absolute top-full left-1/2 -translate-x-1/3 pt-3 z-50 w-[840px] animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#E1E7EC] shadow-[0_24px_64px_rgba(21,21,27,0.14)] grid grid-cols-3 gap-6">
              {productsColumns.map((col, idx) => (
                <div key={idx} className="space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#46319B] px-2">
                    {col.category}
                  </p>
                  <div className="space-y-1">
                    {col.items.map((item, iIdx) => (
                      <a
                        key={iIdx}
                        href={`#${item.target}`}
                        onClick={(e) => handleItemClick(e, item.target)}
                        className="group/item flex items-start gap-3 p-2.5 rounded-2xl hover:bg-[#F8FAFC] transition-colors"
                      >
                        <div
                          className={`w-8 h-8 rounded-xl ${item.iconBg} flex items-center justify-center shrink-0 mt-0.5 group-hover/item:scale-105 transition-transform`}
                        >
                          {item.icon}
                        </div>
                        <div className="space-y-0.5 flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[#15151B] group-hover/item:text-[#46319B] transition-colors line-clamp-1">
                              {item.title}
                            </span>
                            {item.badge && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-[#E8FBF2] text-[#059669] shrink-0">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#606067] leading-tight line-clamp-2">
                            {item.desc}
                          </p>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. Solutions Dropdown */}
      <div
        className="relative group"
        onMouseEnter={() => setActiveMenu('solutions')}
        onMouseLeave={() => setActiveMenu(null)}
      >
        <button
          type="button"
          onClick={() => setActiveMenu(activeMenu === 'solutions' ? null : 'solutions')}
          className={`px-3.5 py-2 rounded-full text-sm font-semibold flex items-center gap-1.5 transition-colors focus:outline-none ${
            activeMenu === 'solutions'
              ? 'text-[#46319B] bg-[#F3F2F9]'
              : 'text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9]'
          }`}
        >
          <span>{isAmharic ? 'መፍትሄዎች' : 'Solutions'}</span>
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              activeMenu === 'solutions' ? 'rotate-180 text-[#46319B]' : 'text-[#606067]'
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {/* Mega Menu Dropdown Container */}
        {activeMenu === 'solutions' && (
          <div className="absolute top-full left-1/2 -translate-x-1/2 pt-3 z-50 w-[640px] animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#E1E7EC] shadow-[0_24px_64px_rgba(21,21,27,0.14)] grid grid-cols-2 gap-6">
              {solutionsColumns.map((col, idx) => (
                <div key={idx} className="space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#46319B] px-2">
                    {col.category}
                  </p>
                  <div className="space-y-1">
                    {col.items.map((item, iIdx) => (
                      <a
                        key={iIdx}
                        href={`#${item.target}`}
                        onClick={(e) => handleItemClick(e, item.target)}
                        className="group/item flex items-start gap-3 p-2.5 rounded-2xl hover:bg-[#F8FAFC] transition-colors"
                      >
                        <div
                          className={`w-8 h-8 rounded-xl ${item.iconBg} flex items-center justify-center shrink-0 mt-0.5 group-hover/item:scale-105 transition-transform`}
                        >
                          {item.icon}
                        </div>
                        <div className="space-y-0.5 flex-1 min-w-0">
                          <span className="text-xs font-bold text-[#15151B] group-hover/item:text-[#46319B] transition-colors block">
                            {item.title}
                          </span>
                          <p className="text-[11px] text-[#606067] leading-tight line-clamp-2">
                            {item.desc}
                          </p>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Direct Pricing Link (Matching Payoneer's direct Pricing nav item) */}
      <a
        href="#pricing"
        onClick={(e) => handleItemClick(e, 'pricing')}
        className="px-3.5 py-2 rounded-full text-sm font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-colors"
      >
        {isAmharic ? 'ዋጋ' : 'Pricing'}
      </a>

      {/* 4. Resources Dropdown */}
      <div
        className="relative group"
        onMouseEnter={() => setActiveMenu('resources')}
        onMouseLeave={() => setActiveMenu(null)}
      >
        <button
          type="button"
          onClick={() => setActiveMenu(activeMenu === 'resources' ? null : 'resources')}
          className={`px-3.5 py-2 rounded-full text-sm font-semibold flex items-center gap-1.5 transition-colors focus:outline-none ${
            activeMenu === 'resources'
              ? 'text-[#46319B] bg-[#F3F2F9]'
              : 'text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9]'
          }`}
        >
          <span>{isAmharic ? 'ግብዓቶች' : 'Resources'}</span>
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              activeMenu === 'resources' ? 'rotate-180 text-[#46319B]' : 'text-[#606067]'
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {/* Mega Menu Dropdown Container */}
        {activeMenu === 'resources' && (
          <div className="absolute top-full left-1/2 -translate-x-2/3 pt-3 z-50 w-[620px] animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#E1E7EC] shadow-[0_24px_64px_rgba(21,21,27,0.14)] grid grid-cols-2 gap-6">
              {resourcesColumns.map((col, idx) => (
                <div key={idx} className="space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#46319B] px-2">
                    {col.category}
                  </p>
                  <div className="space-y-1">
                    {col.items.map((item, iIdx) => (
                      <a
                        key={iIdx}
                        href={`#${item.target}`}
                        onClick={(e) => handleItemClick(e, item.target)}
                        className="group/item flex items-start gap-3 p-2.5 rounded-2xl hover:bg-[#F8FAFC] transition-colors"
                      >
                        <div
                          className={`w-8 h-8 rounded-xl ${item.iconBg} flex items-center justify-center shrink-0 mt-0.5 group-hover/item:scale-105 transition-transform`}
                        >
                          {item.icon}
                        </div>
                        <div className="space-y-0.5 flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[#15151B] group-hover/item:text-[#46319B] transition-colors block">
                              {item.title}
                            </span>
                            {item.badge && (
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-[#E8FBF2] text-[#059669] shrink-0">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#606067] leading-tight line-clamp-2">
                            {item.desc}
                          </p>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5. Security Direct Link */}
      <a
        href="#security-vault"
        onClick={(e) => handleItemClick(e, 'security-vault')}
        className="px-3.5 py-2 rounded-full text-sm font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-colors"
      >
        {isAmharic ? 'ደህንነት' : 'Security'}
      </a>
    </nav>
  );
};
