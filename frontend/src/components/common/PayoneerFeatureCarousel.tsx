import React, { useState } from 'react';
import { SchoolIcon, BriefcaseIcon, SmartphoneIcon, ShieldIcon } from './Icons';

interface PayoneerFeatureCarouselProps {
  isAmharic?: boolean;
}

export const PayoneerFeatureCarousel: React.FC<PayoneerFeatureCarouselProps> = ({
  isAmharic = false,
}) => {
  const [currentSlide, setCurrentSlide] = useState(1); // Default to "School Directors & Owners" or "Cashiers"

  const slides = [
    // Slide 0: Primary & Secondary Schools
    {
      id: 0,
      title: isAmharic ? 'የመጀመሪያ እና ሁለተኛ ደረጃ ት/ቤቶች' : 'K-12 Private Schools',
      roleSubtitle: isAmharic
        ? 'የተሟላ የትምህርት ክፍያ አሰባሰብ እና የክፍል ደረጃ አስተዳደር'
        : 'Automated termly tuition management and real-time ledger tracking',
      tag: 'K-12 ACADEMIES',
      image: '/images/icp/icp-freelancer.webp',
      icon: <SchoolIcon className="w-5 h-5" />,
      features: isAmharic
        ? [
            'የኢትዮጵያ የ13-ወር የትምህርት ዘመን ካላንደር (ከመስከረም እስከ ሰኔ)',
            'የእውነተኛ ጊዜ የተማሪዎች የክፍያ ሁኔታ እና የገንዘብ ሪፖርት',
            'የኤክሴል (Excel) እና ይፋዊ የፒዲኤፍ (PDF) ሪፖርቶች በአንድ ጠቅታ',
            'ራስ-ሰር የቤተሰብ እና የወንድማማች ቅናሽ (Sibling Discount) ስሌት',
          ]
        : [
            'Native 13-month Ethiopian academic calendar billing (Meskerem–Sene)',
            'Real-time multi-tenant double-entry tuition fee ledger',
            'One-click Excel (Apache POI) and official A4 PDF tax reports',
            'Automated 10% sibling discount and late-fee calculations',
          ],
      badgeLeft: {
        label: isAmharic ? 'የተሰበሰበ ክፍያ' : 'Term Tuition Collected',
        value: 'ETB 3,840,000',
        sub: '↑ 24.6% vs 2016 E.C.',
      },
      badgesRight: [
        { text: isAmharic ? 'የኤስኤምኤስ ደረሰኝ ተልኳል' : 'Instant SMS Dispatched', done: true },
        { text: isAmharic ? '1,240 ንቁ ተማሪዎች' : '1,240 Active Students', done: true },
      ],
    },

    // Slide 1: School Directors & Owners
    {
      id: 1,
      title: isAmharic ? 'የትምህርት ቤት ዳይሬክተሮች እና ባለቤቶች' : 'Directors & School Boards',
      roleSubtitle: isAmharic
        ? 'የተሟላ የፋይናንስ ቁጥጥር፣ የኦዲት መዝገብ እና የገንዘብ ትንበያ'
        : 'Executive financial oversight, multi-campus governance & audit assurance',
      tag: 'EXECUTIVE GOVERNANCE',
      image: '/images/icp/icp-businesses.webp',
      icon: <ShieldIcon className="w-5 h-5" />,
      features: isAmharic
        ? [
            'ማዕከላዊ የባንክ ሂሳቦች እና የገንዘብ ፍሰት ቀጥታ ክትትል',
            '100% የተረጋገጠ የዳታ ደህንነት (PostgreSQL Tenant RLS)',
            'የኢትዮጵያ ብሔራዊ ባንክ የዲጂታል ክፍያ መመሪያዎችን የተከተለ',
            'ያልተከፈሉ ተማሪዎች ዝርዝር እና አውቶማቲክ ማሳሰቢያ',
          ]
        : [
            'Multi-bank settlement overview',
            '100% cryptographic tenant isolation with row-level security',
            'National Bank of Ethiopia digital payment directive compliance',
            'Real-time outstanding balance tracking & automated SMS reminders',
          ],
      badgeLeft: {
        label: isAmharic ? 'የአመቱ አጠቃላይ ገቢ' : 'Platform Balance',
        value: 'ETB 14,820,000',
        sub: '98.4% Collection Efficiency',
      },
      badgesRight: [
        { text: isAmharic ? 'የኦዲት መዝገብ የተጠበቀ' : 'Immutable Audit Log', done: true },
        { text: isAmharic ? 'የብሔራዊ ባንክ ተገዢነት' : 'NBE Directives Compliant', done: true },
      ],
    },

    // Slide 2: Cashiers & Accountants
    {
      id: 2,
      title: isAmharic ? 'የሂሳብ ሹሞች እና ካሸሮች' : 'Cashiers & Accountants',
      roleSubtitle: isAmharic
        ? 'የ10-ሰከንድ የእጅ በእጅ ክፍያ ምዝገባ እና የባንክ ደረሰኝ ማጣሪያ'
        : '10-second walk-in payment recording with duplicate-proof verification',
      tag: 'CASHIER DESK',
      image: '/images/icp/icp-marketplaces.webp',
      icon: <BriefcaseIcon className="w-5 h-5" />,
      features: isAmharic
        ? [
            'የጥሬ ገንዘብ ክፍያዎችን ከ10 ሰከንድ ባነሰ ጊዜ ውስጥ መመዝገብ',
            'በስልክ ቁጥር እና በተማሪ መለያ ድግግሞሽን ወዲያውኑ መከላከል',
            'የባንክ ደረሰኝ ፎቶ ማስገቢያ እና የካሸር ማረጋገጫ መስመር',
            'የዕለቱ የካሸር የስራ ፈረቃ ማጠቃለያ ሪፖርት ማመንጨት',
          ]
        : [
            'Record walk-in cash payments in under 10 seconds',
            'Instant duplicate protection by student phone & roll number',
            'Bank deposit slip upload and cashier review verification queue',
            'Automated daily cashier reconciliation & shift balance summaries',
          ],
      badgeLeft: {
        label: isAmharic ? 'የተመዘገበ ደረሰኝ' : 'Receipt Verified',
        value: 'SP-2017-004814',
        sub: 'Cashier Signed & Sealed',
      },
      badgesRight: [
        { text: isAmharic ? '< 10 ሰከንድ ምዝገባ' : '< 10s Record Latency', done: true },
        { text: isAmharic ? 'ዜሮ የድግግሞሽ ስህተት' : 'Zero Duplicate Errors', done: true },
      ],
    },

    // Slide 3: Parents & Guardians
    {
      id: 3,
      title: isAmharic ? 'ወላጆች እና አሳዳጊዎች' : 'Parents & Guardians',
      roleSubtitle: isAmharic
        ? 'በቴሌብር እና በሲቢኢ ብር በሞባይል ስልክ በአማርኛ እና እንግሊዝኛ መክፈል'
        : 'Frictionless tuition checkout in Amharic & English via Telebirr & CBE',
      tag: 'PARENT MOBILE WALLET',
      image: '/images/icp/icp-ecommerce.webp',
      icon: <SmartphoneIcon className="w-5 h-5" />,
      features: isAmharic
        ? [
            'የቴሌብር እና የሲቢኢ ብር ክፍያዎችን በቀጥታ በስልክ መፈጸም',
            'ሙሉ የአማርኛ (አማ) እና የእንግሊዝኛ ቋንቋ አማራጭ',
            'ያለ ምንም መተግበሪያ ማውረድ በ4-አሃዝ ፒን ኮድ በቀላሉ መግባት',
            'ህጋዊ ዲጂታል የክፍያ ደረሰኞችን በስልክ ማውረድና ማየት',
          ]
        : [
            'Instant 1-tap mobile & bank checkout',
            'Full bilingual support for Amharic (አማርኛ) and English',
            'Secure 4-digit PIN authentication with zero App Store download',
            'Instant downloadable official digital PDF tax receipts',
          ],
      badgeLeft: {
        label: isAmharic ? 'የቴሌብር ክፍያ' : 'Telebirr 1-Tap',
        value: 'ETB 1,200.00',
        sub: 'Cleared in 38ms ✓',
      },
      badgesRight: [
        { text: isAmharic ? 'የኤስኤምኤስ ደረሰኝ ደርሷል' : 'SMS Delivered', done: true },
        { text: isAmharic ? 'ቋንቋ፡ አማርኛ / English' : 'Bilingual PWA Active', done: true },
      ],
    },
  ];

  const handlePrev = () => {
    setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    setCurrentSlide((prev) => (prev + 1) % slides.length);
  };

  const current = slides[currentSlide];
  const prevSlideIdx = (currentSlide - 1 + slides.length) % slides.length;
  const nextSlideIdx = (currentSlide + 1) % slides.length;

  return (
    <section className="py-20 lg:py-28 bg-[#FFFFFF] border-b border-[#E1E7EC] overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header: Title on Left, Circular Arrow Buttons on Right (Exact Payoneer bl-scroll-icp) */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-16">
          <div className="max-w-3xl space-y-3">
            <h2 className="text-[32px] sm:text-[44px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.3] tracking-[-0.02em] text-[#15151B]">
              {isAmharic
                ? 'የኢትዮጵያን ተማሪዎች ለሚቀርጹ ትምህርት ቤቶች የተገነባ'
                : 'Built for every school that shapes tomorrow'}
            </h2>
            <p className="text-[18px] md:text-[16px] sm:text-lg text-[#4B4B53] leading-relaxed">
              {isAmharic
                ? 'ክፍያዎችን በፈጣን መንገድ ለመሰብሰብ፣ የእጅ በእጅ ስህተትን ለማስቀረት እና ግልጽ የሂሳብ አሰራር ለመዘርጋት የተነደፈ ቴክኖሎጂ።'
                : 'The infrastructure to reach more families, collect tuition efficiently, and run transparent finances with less friction.'}
            </p>
          </div>

          {/* Circular Arrow Navigation Controls */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              className="w-12 h-12 rounded-full border border-[#E1E7EC] [@media(hover:hover)]:hover:border-[#15151B] bg-white [@media(hover:hover)]:hover:bg-[#F3F2F9] text-[#15151B] flex items-center justify-center transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out focus:outline-none shadow-xs enabled:active:scale-[0.96] motion-reduce:transform-none"
              aria-label="Previous feature slide"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="w-12 h-12 rounded-full border border-[#E1E7EC] [@media(hover:hover)]:hover:border-[#15151B] bg-white [@media(hover:hover)]:hover:bg-[#F3F2F9] text-[#15151B] flex items-center justify-center transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out focus:outline-none shadow-xs enabled:active:scale-[0.96] motion-reduce:transform-none"
              aria-label="Next feature slide"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </button>
          </div>
        </div>

        {/* The 3-Card Carousel Track (Center Card in Focus with Flanking Peek Cards) */}
        <div className="relative flex items-center justify-center gap-4 lg:gap-6 overflow-hidden sm:overflow-visible">
          {/* Left Flanking Card (Peek) */}
          <div
            onClick={handlePrev}
            className="hidden md:block w-72 lg:w-80 shrink-0 opacity-40 hover:opacity-70 transition-[opacity,transform] duration-300 ease-out cursor-pointer rounded-3xl overflow-hidden border border-[#E1E7EC] shadow-sm select-none motion-reduce:transform-none"
            style={{ transform: 'scale(0.92)' }}
          >
            <div className="relative h-64 bg-[#15151B] overflow-hidden">
              <img
                src={slides[prevSlideIdx].image}
                alt=""
                className="w-full h-full object-cover grayscale opacity-60 outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#15151B] via-[#15151B]/40 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-md text-white flex items-center justify-center text-[18px] md:text-[16px]">
                  {slides[prevSlideIdx].icon}
                </div>
                <p className="text-white font-bold text-[18px] md:text-[16px] leading-tight">
                  {slides[prevSlideIdx].title}
                </p>
              </div>
            </div>
            <div className="bg-[#2A1B66] p-4 text-[18px] md:text-[16px] text-[#F3F2F9]">
              <p className="line-clamp-1">{slides[prevSlideIdx].roleSubtitle}</p>
            </div>
          </div>

          {/* Active Center Card (Full Payoneer Visual Showcase + Violet Banner) */}
          <div className="w-full max-w-3xl shrink-0 rounded-3xl border border-[#E1E7EC] overflow-hidden shadow-[0_24px_64px_rgba(21,21,27,0.14)] transition-[opacity,box-shadow] duration-300 ease-out">
            {/* Top Media Section with High-Resolution Photography & Floating Glass Badges */}
            <div className="relative h-80 sm:h-96 w-full overflow-hidden bg-[#15151B]">
              <img
                src={current.image}
                alt={current.title}
                className="w-full h-full object-cover object-center transition-opacity duration-300 ease-out outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
              />
              {/* Cinematic Vignette Overlay */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#15151B]/90 via-[#15151B]/25 to-transparent pointer-events-none" />

              {/* Top Corner External Link Icon */}
              <div className="absolute top-5 right-5 z-20">
                <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white flex items-center justify-center shadow-lg">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="7" y1="17" x2="17" y2="7" />
                    <polyline points="7 7 17 7 17 17" />
                  </svg>
                </div>
              </div>

              {/* Floating Glassmorphic Metric Badge (Left Side - Payoneer Style) */}
              <div className="absolute top-8 left-6 sm:left-8 z-20 max-w-[280px] bg-[#15151B]/85 backdrop-blur-xl border border-white/20 rounded-2xl p-4 shadow-2xl text-white">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[18px] md:text-[16px] text-white font-bold">
                    {current.badgeLeft.label}
                  </span>
                </div>
                <p className="text-xl sm:text-2xl font-extrabold text-white fintech-num">
                  {current.badgeLeft.value}
                </p>
                <p className="text-[18px] md:text-[16px] text-[#FFF0EB] font-semibold mt-0.5">
                  {current.badgeLeft.sub}
                </p>
              </div>

              {/* Floating Glassmorphic Pills (Right Side - Payoneer Style) */}
              <div className="absolute bottom-6 right-6 z-20 space-y-2 hidden sm:block">
                {current.badgesRight.map((b, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 bg-[#15151B]/85 backdrop-blur-xl border border-white/20 rounded-full px-4 py-2 text-white shadow-xl text-[18px] md:text-[16px] font-semibold"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#FFF0EB] text-[#9A3412] flex items-center justify-center text-[18px] md:text-[16px] font-bold">
                      ✓
                    </span>
                    <span>{b.text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Royal Violet Banner (Exact Payoneer #46319B Container) */}
            <div className="bg-[#46319B] text-white p-6 sm:p-10 lg:p-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left Column: Persona Title & Description */}
                <div className="lg:col-span-5 space-y-2">
                  <h3 className="text-2xl sm:text-3xl font-medium font-['AvenirNextWorld-Medium',sans-serif] tracking-tight text-white leading-tight">
                    {current.title}
                  </h3>
                  <p className="text-[18px] md:text-[16px] text-[#F3F2F9] leading-relaxed">
                    {current.roleSubtitle}
                  </p>
                </div>

                {/* Right Column: 4 Checkmark Features */}
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 lg:border-l lg:border-white/15 lg:pl-8">
                  {current.features.map((feat, fIdx) => (
                    <div
                      key={fIdx}
                      className="flex items-start gap-2.5 text-[18px] md:text-[16px] text-[#F3F2F9] leading-relaxed"
                    >
                      <span className="w-6 h-6 rounded-full bg-white/15 text-[#FFF0EB] flex items-center justify-center shrink-0 mt-0.5 text-[18px] md:text-[16px] font-bold">
                        ✓
                      </span>
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right Flanking Card (Peek) */}
          <div
            onClick={handleNext}
            className="hidden md:block w-72 lg:w-80 shrink-0 opacity-40 hover:opacity-70 transition-all duration-500 cursor-pointer rounded-3xl overflow-hidden border border-[#E1E7EC] shadow-sm select-none"
            style={{ transform: 'scale(0.92)' }}
          >
            <div className="relative h-64 bg-[#15151B] overflow-hidden">
              <img
                src={slides[nextSlideIdx].image}
                alt=""
                className="w-full h-full object-cover grayscale opacity-60"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#15151B] via-[#15151B]/40 to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-md text-white flex items-center justify-center text-[18px] md:text-[16px]">
                  {slides[nextSlideIdx].icon}
                </div>
                <p className="text-white font-bold text-[18px] md:text-[16px] leading-tight">
                  {slides[nextSlideIdx].title}
                </p>
              </div>
            </div>
            <div className="bg-[#2A1B66] p-4 text-[18px] md:text-[16px] text-[#F3F2F9]">
              <p className="line-clamp-1">{slides[nextSlideIdx].roleSubtitle}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
