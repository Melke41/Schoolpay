import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';

interface MegaMenuProps {
  isAmharic?: boolean;
  onNavigate?: (anchorId: string) => void;
}

interface MenuItem {
  title: string;
  desc: string;
  target: string;
}

interface MenuColumn {
  category: string;
  items: MenuItem[];
}

export const PayoneerMegaMenu: React.FC<MegaMenuProps> = ({
  isAmharic = false,
  onNavigate,
}) => {
  const [activeMenu, setActiveMenu] = useState<'products' | 'solutions' | 'resources' | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // Close menu on Escape or click outside
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMenu(null);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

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

  // Products Menu Data (3 Columns, 880px container)
  const productsColumns: MenuColumn[] = [
    {
      category: isAmharic ? 'ዲጂታል የክፍያ መንገዶች' : 'Digital Collection Suite',
      items: [
        {
          title: isAmharic ? 'ፈጣን ዲጂታል ክፍያ' : 'Instant Tuition Checkout',
          desc: isAmharic ? 'በ38 ሚሊሰከንድ ውስጥ ቅጽበታዊ ማመሳከሪያ' : 'Instant cryptographic webhook clearance in 38ms',
          target: 'demo',
        },
        {
          title: isAmharic ? 'ቀጥታ የባንክ ማረጋገጫ' : 'Automated Bank Settlement',
          desc: isAmharic ? 'ከባንኮች ጋር ቀጥታ የክፍያ ማረጋገጫ' : 'Direct settlement and reconciliation',
          target: 'demo',
        },
        {
          title: isAmharic ? 'የተማሪ ክፍያ ቼክአውት' : 'Student Tuition Checkout',
          desc: isAmharic ? 'የወር የትምህርት እና የሰርቪስ ክፍያ' : 'Seamless fee collection across all grades',
          target: 'platform',
        },
        {
          title: isAmharic ? 'የአጭር ጽሑፍ ደረሰኝ (SMS)' : "Africa's Talking SMS Gateway",
          desc: isAmharic ? 'ክፍያው እንደተጠናቀቀ ለወላጅ የሚላክ መልእክት' : 'Automated SMS receipts dispatched directly to parents',
          target: 'features',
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
        },
        {
          title: isAmharic ? 'የባንክ ደረሰኝ ማጣሪያ መስመር' : 'Bank Deposit Slip Queue',
          desc: isAmharic ? 'ወላጆች የጫኑትን የባንክ ደረሰኝ ማረጋገጥ' : 'Cashier verification and slip approval queue',
          target: 'platform',
        },
        {
          title: isAmharic ? 'የ13ቱ ወራት የኢትዮጵያ ካላንደር' : 'Julian Day Academic Calendar',
          desc: isAmharic ? 'ከመስከረም እስከ ሰኔ ወርሀዊ ክፍያ' : 'Native 13-month billing engine (Meskerem–Sene)',
          target: 'features',
        },
        {
          title: isAmharic ? 'ራስ-ሰር የወንድማማች ቅናሽ' : 'Automated Sibling Discounts',
          desc: isAmharic ? 'ለ2ኛ ልጅ 10% የክፍያ ቅናሽ ስሌት' : 'Configurable 10% second-child tuition calculations',
          target: 'features',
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
        },
        {
          title: isAmharic ? 'የኦዲት መዝገብ እና ደህንነት' : 'Audit Vault & Row-Level Security',
          desc: isAmharic ? '100% የተረጋገጠ የትምህርት ቤት ዳታ ደህንነት' : 'Cryptographic tenant isolation with zero data leaks',
          target: 'security-vault',
        },
        {
          title: isAmharic ? 'ይፋዊ የፒዲኤፍ እና ኤክሴል ደረሰኝ' : 'OpenPDF Official Tax Receipts',
          desc: isAmharic ? 'ህጋዊ A4 ደረሰኝ በአንድ ጠቅታ ማመንጨት' : 'Standard Ministry-compliant printable receipts',
          target: 'features',
        },
        {
          title: isAmharic ? 'ባለብዙ-ቅርንጫፍ ት/ቤቶች' : 'Multi-Campus Academy Suite',
          desc: isAmharic ? 'የተለያዩ ቅርንጫፎችን በአንድ ላይ መቆጣጠር' : 'Consolidated multi-branch financial governance',
          target: 'platform',
        },
      ],
    },
  ];

  // Solutions Menu Data (2 Columns, 680px container)
  const solutionsColumns: MenuColumn[] = [
    {
      category: isAmharic ? 'በተጠቃሚ ሚና' : 'By Stakeholder Role',
      items: [
        {
          title: isAmharic ? 'የትምህርት ቤት ዳይሬክተሮች እና ባለቤቶች' : 'For School Directors & Owners',
          desc: isAmharic ? 'የተሟላ የፋይናንስ ቁጥጥር እና የካላንደር አስተዳደር' : 'Executive financial oversight, forecasts & collections',
          target: 'platform',
        },
        {
          title: isAmharic ? 'የሂሳብ ሹሞች እና ካሸሮች' : 'For Cashiers & Accountants',
          desc: isAmharic ? 'የ10-ሰከንድ የጥሬ ገንዘብ ምዝገባ እና የባንክ ማጣሪያ' : 'Fast teller desk with zero double-entry errors',
          target: 'platform',
        },
        {
          title: isAmharic ? 'ወላጆች እና አሳዳጊዎች' : 'For Parents & Guardians',
          desc: isAmharic ? 'ያለ መተግበሪያ ማውረድ በቴሌብር እና ሲቢኢ መክፈል' : 'Bilingual Amharic/English mobile PWA wallet',
          target: 'platform',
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
        },
        {
          title: isAmharic ? 'ሁለተኛ ደረጃ እና አጠቃላይ ት/ቤቶች (9–12)' : 'Secondary & Preparatory Academies',
          desc: isAmharic ? 'የትምህርት እና የፈተና ምዝገባ ክፍያዎች' : 'Automated termly billing & national exam fees',
          target: 'roi-calculator',
        },
        {
          title: isAmharic ? 'ባለብዙ-ካምፓስ የትምህርት አውታሮች' : 'Multi-Campus Educational Chains',
          desc: isAmharic ? 'የተማከለ የቅርንጫፎች የሂሳብ ሪፖርት' : 'Centralized financial ledgers across regional branches',
          target: 'roi-calculator',
        },
      ],
    },
  ];

  // Resources Menu Data (2 Columns, 640px container)
  const resourcesColumns: MenuColumn[] = [
    {
      category: isAmharic ? 'በይነተገናኝ መሳሪያዎች' : 'Interactive Tools',
      items: [
        {
          title: isAmharic ? 'የቀጥታ ክፍያ እና ዌብሁክ ሞካሪ' : 'Live Payment & Webhook Simulator',
          desc: isAmharic ? 'የቴሌብር እና ሲቢኢ የክፍያ ሂደት በ1.2 ሰከንድ ሞክር' : 'Simulate a live tuition transaction state machine',
          target: 'demo',
        },
        {
          title: isAmharic ? 'የትምህርት ቤት የትርፍ ማስያ (ROI)' : 'School ROI & Time-Savings Calculator',
          desc: isAmharic ? 'በተማሪዎች ብዛት የሚቆጠበውን ገንዘብ እና ጊዜ አስላ' : 'Estimate monthly cash flow boost & hours saved',
          target: 'roi-calculator',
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
        },
        {
          title: isAmharic ? 'ተደጋግመው የሚጠየቁ ጥያቄዎች' : 'Frequently Asked Questions (FAQ)',
          desc: isAmharic ? 'የካላንደር፣ የክፍያ እና የመረጃ ደህንነት ጥያቄዎች' : 'Answers on Ethiopian calendar, onboarding & security',
          target: 'faq',
        },
      ],
    },
  ];

  return (
    <nav ref={navRef} className="hidden lg:flex items-center gap-1 xl:gap-2" aria-label="Main Navigation">
      {/* 1. Products Dropdown */}
      <div
        className="relative group"
        onMouseEnter={() => setActiveMenu('products')}
        onMouseLeave={() => setActiveMenu(null)}
      >
        <button
          type="button"
          onClick={() => setActiveMenu(activeMenu === 'products' ? null : 'products')}
          aria-expanded={activeMenu === 'products'}
          aria-haspopup="true"
          className={`megamenu-nav-btn px-3.5 py-2 rounded-full text-[18px] md:text-[16px] font-semibold flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#46319B]/40 transition-[color,background-color,transform] duration-150 ${
            activeMenu === 'products'
              ? 'text-[#46319B] bg-[#F3F2F9]'
              : 'text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9]'
          }`}
        >
          <span>{isAmharic ? 'ምርቶች' : 'Products'}</span>
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-200 ease-out ${
              activeMenu === 'products' ? 'rotate-180 text-[#46319B]' : 'text-[#4B4B53]'
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {/* Mega Menu Dropdown Container (Payoneer Architecture: 3-Column Grid + Right Promo Card) */}
        {activeMenu === 'products' && (
          <div
            className="absolute top-full left-1/2 -translate-x-[38%] pt-3.5 z-50 w-[980px] megamenu-panel transition-all duration-200 ease-in-out"
          >
            <div className="bg-white rounded-3xl border border-[#E1E7EC] shadow-[0_20px_48px_rgba(21,21,27,0.10)] p-7 grid grid-cols-12 gap-6">
              <div className="col-span-9 grid grid-cols-3 gap-6">
                {productsColumns.map((col, idx) => (
                  <div key={idx} className="flex flex-col">
                    <h4 className="text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] uppercase tracking-wider text-[#46319B] pb-2 border-b border-[#E1E7EC] mb-3">
                      {col.category}
                    </h4>
                    <div className="space-y-1">
                      {col.items.map((item, itemIdx) => (
                        <a
                          key={itemIdx}
                          href={`#${item.target}`}
                          onClick={(e) => handleItemClick(e, item.target)}
                          className="group/item megamenu-item block p-3 rounded-2xl hover:bg-[#F4F6F8] transition-all duration-200 ease-in-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#46319B]/40"
                        >
                          <div className="text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B] group-hover/item:text-[#46319B] megamenu-title transition-colors duration-200 leading-snug">
                            {item.title}
                          </div>
                          <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed mt-0.5">
                            {item.desc}
                          </p>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Right-Side Soft Violet Promo Card */}
              <div className="col-span-3 bg-gradient-to-br from-[#F3F2F9] to-[#EDE9FE] border border-[#E1E7EC] rounded-2xl p-6 flex flex-col justify-between">
                <div className="space-y-3">
                  <span className="inline-block px-3 py-1 rounded-full bg-white text-[#46319B] font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[18px] md:text-[16px] border border-[#E1E7EC]">
                    {isAmharic ? 'ስኩልፔይ' : 'SchoolPay'}
                  </span>
                  <h4 className="text-xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B] leading-snug">
                    {isAmharic
                      ? 'የትምህርት ቤትዎን ክፍያዎች በአንድ መድረክ ያስተዳድሩ'
                      : 'One platform to run your school collections'}
                  </h4>
                </div>
                <Link
                  to="/register"
                  onClick={() => setActiveMenu(null)}
                  className="mt-6 inline-flex items-center justify-between gap-2 bg-white hover:bg-[#F4F6F8] text-[#46319B] border border-[#E1E7EC] rounded-full px-5 py-2.5 text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] shadow-xs transition-all duration-200 ease-in-out"
                >
                  <span>{isAmharic ? 'የስኩልፔይ መለያ' : 'SchoolPay account'}</span>
                  <span aria-hidden="true">&gt;</span>
                </Link>
              </div>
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
          aria-expanded={activeMenu === 'solutions'}
          aria-haspopup="true"
          className={`megamenu-nav-btn px-3.5 py-2 rounded-full text-[18px] md:text-[16px] font-semibold flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#46319B]/40 transition-[color,background-color,transform] duration-150 ${
            activeMenu === 'solutions'
              ? 'text-[#46319B] bg-[#F3F2F9]'
              : 'text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9]'
          }`}
        >
          <span>{isAmharic ? 'መፍትሄዎች' : 'Solutions'}</span>
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-200 ease-out ${
              activeMenu === 'solutions' ? 'rotate-180 text-[#46319B]' : 'text-[#4B4B53]'
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {/* Mega Menu Dropdown Container (Payoneer Architecture: 2-Column Grid + Right Promo Card) */}
        {activeMenu === 'solutions' && (
          <div
            className="absolute top-full left-1/2 -translate-x-1/2 pt-3.5 z-50 w-[840px] megamenu-panel transition-all duration-200 ease-in-out"
          >
            <div className="bg-white rounded-3xl border border-[#E1E7EC] shadow-[0_20px_48px_rgba(21,21,27,0.10)] p-7 grid grid-cols-12 gap-6">
              <div className="col-span-8 grid grid-cols-2 gap-6">
                {solutionsColumns.map((col, idx) => (
                  <div key={idx} className="flex flex-col">
                    <h4 className="text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] uppercase tracking-wider text-[#46319B] pb-2 border-b border-[#E1E7EC] mb-3">
                      {col.category}
                    </h4>
                    <div className="space-y-1">
                      {col.items.map((item, itemIdx) => (
                        <a
                          key={itemIdx}
                          href={`#${item.target}`}
                          onClick={(e) => handleItemClick(e, item.target)}
                          className="group/item megamenu-item block p-3 rounded-2xl hover:bg-[#F4F6F8] transition-all duration-200 ease-in-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#46319B]/40"
                        >
                          <div className="text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B] group-hover/item:text-[#46319B] megamenu-title transition-colors duration-200 leading-snug">
                            {item.title}
                          </div>
                          <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed mt-0.5">
                            {item.desc}
                          </p>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Right-Side Soft Violet Promo Card */}
              <div className="col-span-4 bg-gradient-to-br from-[#F3F2F9] to-[#EDE9FE] border border-[#E1E7EC] rounded-2xl p-6 flex flex-col justify-between">
                <div className="space-y-3">
                  <span className="inline-block px-3 py-1 rounded-full bg-white text-[#46319B] font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[18px] md:text-[16px] border border-[#E1E7EC]">
                    {isAmharic ? 'ስኩልፔይ' : 'SchoolPay'}
                  </span>
                  <h4 className="text-xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B] leading-snug">
                    {isAmharic
                      ? 'የትምህርት ቤትዎን ክፍያዎች በአንድ መድረክ ያስተዳድሩ'
                      : 'One platform to run your school collections'}
                  </h4>
                </div>
                <Link
                  to="/register"
                  onClick={() => setActiveMenu(null)}
                  className="mt-6 inline-flex items-center justify-between gap-2 bg-white hover:bg-[#F4F6F8] text-[#46319B] border border-[#E1E7EC] rounded-full px-5 py-2.5 text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] shadow-xs transition-all duration-200 ease-in-out"
                >
                  <span>{isAmharic ? 'የስኩልፔይ መለያ' : 'SchoolPay account'}</span>
                  <span aria-hidden="true">&gt;</span>
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Direct Pricing Link */}
      <Link
        to="/plans"
        className="megamenu-nav-btn px-3.5 py-2 rounded-full text-[18px] md:text-[16px] font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-[color,background-color,transform] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#46319B]/40"
      >
        {isAmharic ? 'ዋጋ' : 'Pricing'}
      </Link>

      {/* 4. Resources Dropdown */}
      <div
        className="relative group"
        onMouseEnter={() => setActiveMenu('resources')}
        onMouseLeave={() => setActiveMenu(null)}
      >
        <button
          type="button"
          onClick={() => setActiveMenu(activeMenu === 'resources' ? null : 'resources')}
          aria-expanded={activeMenu === 'resources'}
          aria-haspopup="true"
          className={`megamenu-nav-btn px-3.5 py-2 rounded-full text-[18px] md:text-[16px] font-semibold flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#46319B]/40 transition-[color,background-color,transform] duration-150 ${
            activeMenu === 'resources'
              ? 'text-[#46319B] bg-[#F3F2F9]'
              : 'text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9]'
          }`}
        >
          <span>{isAmharic ? 'ግብዓቶች' : 'Resources'}</span>
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-200 ease-out ${
              activeMenu === 'resources' ? 'rotate-180 text-[#46319B]' : 'text-[#4B4B53]'
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {/* Mega Menu Dropdown Container (Payoneer Architecture: 640px, 2 Columns) */}
        {activeMenu === 'resources' && (
          <div
            className="absolute top-full left-1/2 -translate-x-[68%] pt-3.5 z-50 w-[640px] megamenu-panel transition-all duration-200 ease-in-out"
          >
            <div className="bg-white rounded-3xl border border-[#E1E7EC] shadow-[0_20px_48px_rgba(21,21,27,0.10)] p-8 grid grid-cols-2 gap-8">
              {resourcesColumns.map((col, idx) => (
                <div key={idx} className="flex flex-col">
                  <h4 className="text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] uppercase tracking-wider text-[#46319B] pb-2 border-b border-[#E1E7EC] mb-3">
                    {col.category}
                  </h4>
                  <div className="space-y-1">
                    {col.items.map((item, itemIdx) => (
                      <a
                        key={itemIdx}
                        href={`#${item.target}`}
                        onClick={(e) => handleItemClick(e, item.target)}
                        className="group/item megamenu-item block p-3 rounded-2xl hover:bg-[#F4F6F8] transition-all duration-200 ease-in-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#46319B]/40"
                      >
                        <div className="text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B] group-hover/item:text-[#46319B] megamenu-title transition-colors duration-200 leading-snug">
                          {item.title}
                        </div>
                        <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed mt-0.5">
                          {item.desc}
                        </p>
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
        className="megamenu-nav-btn px-3.5 py-2 rounded-full text-[18px] md:text-[16px] font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-[color,background-color,transform] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#46319B]/40"
      >
        {isAmharic ? 'ደህንነት' : 'Security'}
      </a>
    </nav>
  );
};
