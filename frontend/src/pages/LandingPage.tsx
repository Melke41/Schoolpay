import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useLanguage } from '../i18n/LanguageContext';
import {
  SchoolPayLogo,
  Button,
  Card,
  RevealOnScroll,
  AnimatedCounter,
  InteractiveTiltCard,
  InfiniteMarquee,
  ShieldIcon,
  FileTextIcon,
  LockIcon,
  ScaleIcon,
  ZapIcon,
  CheckCircleIcon,
  BarChartIcon,
  SmartphoneIcon,
  MessageSquareIcon,
  PaletteIcon,
  BanknotesIcon,
  PayoneerHeroCarousel,
  PayoneerFeatureCarousel,
  PayoneerMegaMenu,
} from '../components/common';
import { LanguageToggle } from '../components/parent/LanguageToggle';

// ============================================================================
// FAQS AND STATIC DATA
// ============================================================================
const FAQS = [
  {
    q_en: 'Does SchoolPay support the Ethiopian Academic Calendar (Meskerem to Sene)?',
    q_am: 'ስኩልፔይ የኢትዮጵያን የትምህርት ዘመን ካላንደር (ከመስከረም እስከ ሰኔ) ይደግፋል?',
    a_en: 'Yes, natively. SchoolPay features a dedicated Julian Day Number (JDN) mathematical engine that handles the 13-month Ethiopian calendar (including Pagume rules and 4-year leap year offsets). Billing periods, parent payment schedules, and financial reports default to Ethiopian months with optional Gregorian toggle.',
    a_am: 'አዎ፣ ሙሉ በሙሉ ይደግፋል። ስኩልፔይ 13ቱን የኢትዮጵያ ወራት (ጳጉሜን ጨምሮ) እና የዘመን መለወጫዎችን በትክክል የሚያሰላ የካላንደር ሞተር አለው። የክፍያ መርሃ ግብሮችና ሪፖርቶች በኢትዮጵያ ወራት ይዘጋጃሉ።',
  },
  {
    q_en: 'How does SchoolPay reconcile school fee collections automatically?',
    q_am: 'ስኩልፔይ የትምህርት ቤት ክፍያዎችን እንዴት በራስ-ሰር ያመሳክራል?',
    a_en: 'Every fee payment flows into a unified, tenant-isolated double-entry ledger with instant webhook verification and full audit trails. See our Payment Plans page for full channel details.',
    a_am: 'ሁሉም ክፍያዎች ወደ አንድ የተማከለ የትምህርት ቤት የሂሳብ መዝገብ በራስ-ሰር ይገባሉ። ሙሉ የክፍያ ዝርዝሮችን በክፍያ ዕቅዶች ገጽ ላይ ይመልከቱ።',
  },
  {
    q_en: 'How fast can our school onboard students via CSV?',
    q_am: 'የተማሪዎችን ዝርዝር በCSV ወይም Excel ለማስገባት ምን ያህል ጊዜ ይወስዳል?',
    a_en: 'You can onboard your entire student body in under 5 minutes. Simply export your student roster from Excel or your SIS, drop the CSV file into SchoolPay, and our asynchronous processor auto-validates phone numbers, detects duplicates, and maps students to grade fee schedules.',
    a_am: 'ሙሉ የተማሪዎችዎን ዝርዝር ከ5 ደቂቃ ባነሰ ጊዜ ውስጥ ማስገባት ይችላሉ። የነበረዎትን የኤክሴል (Excel) ፋይል በቀጥታ በመስቀል ስርዓቱ ስልኮችን አጣርቶ ተማሪዎችን በክፍል ይመድባል።',
  },
  {
    q_en: 'Can parents use the portal in Amharic (አማርኛ) on basic smartphones?',
    q_am: 'ወላጆች በስልካቸው በአማርኛ ቋንቋ መጠቀም ይችላሉ?',
    a_en: 'Yes! SchoolPay is built as a lightweight, mobile-first Progressive Web App (PWA). Parents do not need to download an app from Google Play—they simply open the link, choose between Amharic (አማ) and English, enter their 4-digit PIN, and pay via Telebirr or CBE Birr.',
    a_am: 'አዎ! ስኩልፔይ በስልክ ላይ በቀላሉ የሚሰራ ድረ-ገጽ (PWA) ነው። ወላጆች ምንም መተግበሪያ ሳያወርዱ በአማርኛ ወይም በእንግሊዝኛ በ4-አሃዝ ፒን ኮዳቸው ገብተው በቴሌብር ይከፍላሉ።',
  },
  {
    q_en: 'How is our school’s financial data protected from other schools or staff?',
    q_am: 'የትምህርት ቤታችን የገንዘብ እና የተማሪዎች መረጃ ከሌሎች እንዴት ይጠበቃል?',
    a_en: 'SchoolPay enforces enterprise-grade multi-tenancy. Every database query enforces school_id isolation at the ThreadLocal layer. In addition, all sensitive actions produce immutable audit logs with before/after state diffs, and sessions are secured with 256-bit JWTs and HttpOnly cookies.',
    a_am: 'ስኩልፔይ እያንዳንዱን ትምህርት ቤት በከፍተኛ የደህንነት ግንብ (Tenant Isolation) ይለያል። ማንም ሰው የሌላ ትምህርት ቤት መረጃ ማየት አይችልም። ሁሉም ክፍያዎችና ቅነሳዎች በዝርዝር የኦዲት መዝገብ ይመዘገባሉ።',
  },
  {
    q_en: 'Where can I view SchoolPay subscription plans and supported payment methods?',
    q_am: 'የስኩልፔይን የክፍያ ዕቅዶች እና የሚደገፉ የክፍያ መንገዶችን የት ማየት እችላለሁ?',
    a_en: 'All subscription plans, annual and sibling discounts, trial terms, and supported payment methods are available on our dedicated Payment Plans page (/plans).',
    a_am: 'ሁሉም የደንበኝነት ዕቅዶች፣ ቅናሾች እና የሚደገፉ የክፍያ መንገዶች በክፍያ ዕቅዶች ገጻችን (/plans) ላይ በዝርዝር ይገኛሉ።',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const { language } = useLanguage();
  const isAmharic = language === 'am';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroInput, setHeroInput] = useState('');

  // 1. Live Payment & Webhook Simulator
  const [simRail, setSimRail] = useState<'telebirr' | 'cbe' | 'cash'>('telebirr');
  const [simStep, setSimStep] = useState<number>(0);
  const [isSimulating, setIsSimulating] = useState(false);

  const runSimulation = () => {
    if (isSimulating) return;
    setIsSimulating(true);
    setSimStep(1);

    setTimeout(() => setSimStep(2), 450);
    setTimeout(() => setSimStep(3), 850);
    setTimeout(() => {
      setSimStep(4);
      setIsSimulating(false);
    }, 1250);
  };

  const resetSimulation = () => {
    setSimStep(0);
    setIsSimulating(false);
  };

  // 4. Interactive ROI Calculator Sliders
  const [calcStudents, setCalcStudents] = useState<number>(650);
  const [calcTuition, setCalcTuition] = useState<number>(1400);

  const monthlyVolume = calcStudents * calcTuition;
  const cashBoost = Math.round(monthlyVolume * 0.18);
  const hoursSaved = Math.round(calcStudents * 0.14);
  const platformCost = 1500;
  const costRatio = ((platformCost / Math.max(monthlyVolume, 1)) * 100).toFixed(2);

  // 5. Interactive Receipt Color Swatch in Bento 4
  const [receiptBrandColor, setReceiptBrandColor] = useState('#46319B');

  // 6. Interactive FAQ Accordion
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // 7. Bilingual Badge Ticker in Bento 2
  const [bilingualFlip, setBilingualFlip] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setBilingualFlip((prev) => (prev + 1) % 2);
    }, 2800);
    return () => clearInterval(timer);
  }, []);

  const handleDashboardRedirect = () => {
    if (!user) return navigate('/login');
    if (user.role === 'SUPER_ADMIN') return navigate('/superadmin/dashboard');
    if (user.role === 'SCHOOL_ADMIN') return navigate('/admin/dashboard');
    return navigate('/parent/home');
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex flex-col selection:bg-[#46319B] selection:text-white overflow-x-hidden">
      {/* ==================================================================== */}
      {/* 1. STICKY GLASS MEGA-HEADER                                         */}
      {/* ==================================================================== */}
      <header className="sticky top-0 z-50 w-full glass-navbar border-b border-[#E1E7EC] transition-all duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
          <Link to="/" className="flex items-center focus:outline-none">
            <SchoolPayLogo variant="dark" size="md" showBadge badgeText="ETHIOPIA" />
          </Link>

          {/* Desktop Nav Mega-Menu (Payoneer Architecture) */}
          <PayoneerMegaMenu
            isAmharic={isAmharic}
            onNavigate={(anchor) => {
              const el = document.getElementById(anchor.replace('#', ''));
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
          />

          {/* Right Action Cluster */}
          <div className="hidden md:flex items-center gap-3">
            <LanguageToggle />

            {isAuthenticated ? (
              <Button
                variant="payo"
                size="md"
                onClick={handleDashboardRedirect}
                iconArrow
                className="font-semibold rounded-full shadow-md"
              >
                {isAmharic ? 'ወደ ዳሽቦርድ ሂድ' : 'Go to Dashboard'}
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => navigate('/login')}
                  className="font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] rounded-full"
                >
                  {isAmharic ? 'ግባ' : 'Sign In'}
                </Button>
                <Button
                  variant="payo"
                  size="md"
                  onClick={() => navigate('/register')}
                  iconArrow
                  className="font-bold rounded-full shadow-md"
                >
                  {isAmharic ? 'ትምህርት ቤት መዝግብ' : 'Register School'}
                </Button>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex md:hidden items-center gap-2">
            <LanguageToggle />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-xl text-slate-700 hover:bg-slate-100 focus:outline-none"
              aria-label="Toggle menu"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {mobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div
            className="md:hidden bg-white/95 backdrop-blur-xl border-b border-[#E1E7EC] px-4 pt-3 pb-6 space-y-2 overscroll-contain origin-top motion-reduce:transform-none"
            style={{ animation: 'modal-scale-in 200ms cubic-bezier(0.23, 1, 0.32, 1)', transformOrigin: 'top center' }}
          >
            <a href="#platform" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-semibold text-[#15151B]">
              {isAmharic ? 'መድረክ' : 'Platform'}
            </a>
            <a href="#demo" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-semibold text-[#15151B]">
              {isAmharic ? 'የቀጥታ ሙከራ' : 'Live Demo'}
            </a>
            <a href="#roi-calculator" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-semibold text-[#15151B]">
              {isAmharic ? 'የገንዘብ ማስያ' : 'ROI Calculator'}
            </a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-semibold text-[#15151B]">
              {isAmharic ? 'ባህሪያት' : 'Features'}
            </a>
            <a href="#security-vault" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-semibold text-[#15151B]">
              {isAmharic ? 'ደህንነት' : 'Security'}
            </a>
            <Link to="/plans" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-semibold text-[#15151B]">
              {isAmharic ? 'ዋጋ' : 'Pricing'}
            </Link>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-[18px] md:text-[16px] font-semibold text-[#15151B]">
              {isAmharic ? 'ጥያቄዎች' : 'FAQ'}
            </a>

            <div className="pt-3 border-t border-[#E1E7EC] flex flex-col gap-2">
              <Button variant="secondary" size="lg" onClick={() => navigate('/login')} className="w-full justify-center rounded-full">
                {isAmharic ? 'ግባ' : 'Sign In'}
              </Button>
              <Button variant="payo" size="lg" onClick={() => navigate('/register')} className="w-full justify-center rounded-full">
                {isAmharic ? 'ትምህርት ቤት መዝግብ →' : 'Register School →'}
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* ==================================================================== */}
      {/* 2. KINETIC HERO SECTION WITH PAYONEER GEOMETRY                       */}
      {/* ==================================================================== */}
      <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#F4F6F8] to-[#F3F2F9] text-[#15151B] py-16 sm:py-24 lg:py-28 border-b border-[#E1E7EC]">
        {/* Soft Ambient Floating Glow Orbs in Payoneer Lavender & Peach */}
        <div className="absolute top-10 left-1/4 w-[500px] h-[500px] bg-[#EDE9FE]/50 rounded-full blur-[100px] pointer-events-none animate-blob" />
        <div className="absolute top-1/3 right-10 w-[550px] h-[550px] bg-[#FFF0EB]/60 rounded-full blur-[110px] pointer-events-none animate-blob-delayed" />
        <div className="absolute -bottom-20 left-1/3 w-[600px] h-[600px] bg-[#F3F2F9]/60 rounded-full blur-[120px] pointer-events-none animate-blob-slow" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            {/* Left Column: Headlines & CTA */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div>
                <h1 className="text-[40px] sm:text-[52px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.19] tracking-[-0.02em] text-[#15151B]">
                  {isAmharic ? (
                    <>
                      የትምህርት ቤት ክፍያ አሰባሰብን <br className="hidden sm:block" />
                      <span className="text-[#46319B]">በዘመናዊ መንገድ</span> ያከናውኑ
                    </>
                  ) : (
                    <>
                      The financial platform <br className="hidden sm:block" />
                      that powers school fee collection
                    </>
                  )}
                </h1>
              </div>

              <div>
                <p className="text-[18px] md:text-[16px] sm:text-lg text-[#4B4B53] max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
                  {isAmharic
                    ? 'የትምህርት ቤት ክፍያዎችን፣ የአጭር መልእክት ደረሰኞችን እና የኢትዮጵያ የትምህርት ዘመን ካላንደር የሂሳብ ሪፖርቶችን በአንድ መድረክ ያስተዳድሩ።'
                    : 'Manage tuition, transport, and student registration across Ethiopia with instant verification, automated SMS receipts, and immutable financial audit trails.'}
                </p>
              </div>

              {/* Payoneer-Style Inline Form Container */}
              <div className="max-w-xl mx-auto lg:mx-0 pt-2 space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    navigate(heroInput ? `/register?contact=${encodeURIComponent(heroInput)}` : '/register');
                  }}
                  className="flex flex-col sm:flex-row items-stretch gap-2 p-1.5 rounded-2xl sm:rounded-full bg-white border border-[#E1E7EC] shadow-[0_4px_24px_rgba(70,49,155,0.08)] focus-within:border-[#46319B] focus-within:ring-2 focus-within:ring-[#46319B]/20 transition-all"
                >
                  <input
                    type="text"
                    value={heroInput}
                    onChange={(e) => setHeroInput(e.target.value)}
                    placeholder={isAmharic ? 'የትምህርት ቤት ስልክ ወይም ኢሜይል ያስገቡ...' : 'Enter your school phone or email'}
                    className="flex-1 px-5 py-3.5 text-[18px] md:text-[16px] text-[#15151B] placeholder-[#4B4B53] bg-transparent focus:outline-none rounded-full"
                  />
                  <Button
                    type="submit"
                    variant="payo"
                    size="md"
                    className="text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] rounded-full px-6 py-3.5 shadow-md shrink-0"
                  >
                    {isAmharic ? 'በነጻ ጀምር' : 'Get started'}
                  </Button>
                </form>
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-[18px] md:text-[16px] text-[#4B4B53] px-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#46319B]"></span>
                    <span>{isAmharic ? '30-ቀን ነጻ ሙከራ' : 'No setup fee or card required'}</span>
                  </div>
                  <Link to="/plans" className="text-[#46319B] hover:underline font-semibold">
                    {isAmharic ? 'የክፍያ ዕቅዶችን ይመልከቱ →' : 'View payment plans →'}
                  </Link>
                </div>
              </div>

              {/* Brightwheel-Inspired Parent Fast-Link */}
              <div className="max-w-xl mx-auto lg:mx-0 flex justify-center lg:justify-start">
                <Link
                  to="/login?tab=parent"
                  className="group inline-flex items-center gap-2 rounded-full border border-[#E1E7EC] bg-white/90 px-4 py-2 text-[18px] md:text-[16px] font-medium text-[#4B4B53] shadow-xs transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out [@media(hover:hover)]:hover:border-[#46319B]/35 [@media(hover:hover)]:hover:bg-[#F3F2F9]/70 [@media(hover:hover)]:hover:text-[#15151B] [&:not(:disabled)]:active:scale-[0.96] motion-reduce:transform-none focus:outline-none focus:ring-2 focus:ring-[#46319B]/30 focus:ring-offset-2"
                >
                  <span className="w-2 h-2 rounded-full bg-[#46319B] shrink-0" aria-hidden="true" />
                  {isAmharic ? (
                    <span>
                      ወላጅ ነዎት?{' '}
                      <span className="font-bold text-[#46319B] [@media(hover:hover)]:group-hover:text-[#382580]">
                        የትምህርት ቤት ክፍያ ለመክፈል ወደ ወላጅ መግቢያ ይሂዱ →
                      </span>
                    </span>
                  ) : (
                    <span>
                      Parent paying school fees?{' '}
                      <span className="font-bold text-[#46319B] [@media(hover:hover)]:group-hover:text-[#382580]">
                        Go to Parent Portal →
                      </span>
                    </span>
                  )}
                </Link>
              </div>

              {/* Trust Micro-Metrics with Live Animated Counters */}
              <div className="pt-6 border-t border-[#E1E7EC] flex flex-wrap items-center justify-center lg:justify-start gap-y-2 gap-x-6 text-[18px] md:text-[16px] text-[#4B4B53] font-medium">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#46319B] font-bold">✓</span>
                  <span>
                    <AnimatedCounter value={100} suffix="%" /> Tenant Isolated
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#46319B] font-bold">✓</span>
                  <span>
                    <AnimatedCounter value={13} suffix=" Ethiopian Regions" />
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#46319B] font-bold">✓</span>
                  <span>
                    <AnimatedCounter value={0.4} prefix="< " suffix="s" decimals={1} /> Webhook Verification
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: 3D Circling Card Carousel (Exact Payoneer Hero Halo Track) */}
            <div className="lg:col-span-5 relative flex justify-center">
              <PayoneerHeroCarousel
                isAmharic={isAmharic}
                onSimulateClick={() => {
                  const el = document.getElementById('demo');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 4. PAYONEER SINGLE-LINE BRAND LOGO GLIDER (bl-logo-ticker)          */}
      {/* ==================================================================== */}
      <section className="bg-white border-y border-[#E1E7EC] py-6 overflow-hidden">
        <InfiniteMarquee direction="left" speed={28}>
          {[
            { code: 'tb', name: 'telebirr', bg: 'bg-[#46319B] text-white' },
            { code: 'CBE', name: 'Commercial Bank of Ethiopia', bg: 'bg-[#C2410C] text-white' },
            { code: 'BOA', name: 'Bank of Abyssinia', bg: 'bg-[#15151B] text-white' },
            { code: 'AB', name: 'Awash Bank', bg: 'bg-[#46319B] text-white' },
            { code: 'DB', name: 'Dashen Bank', bg: 'bg-[#2A1B66] text-white' },
            { code: 'AT', name: "Africa's Talking SMS", bg: 'bg-[#C2410C] text-white' },
            { code: 'NBE', name: 'National Bank Compliant', bg: 'bg-[#15151B] text-white' },
            { code: 'RLS', name: 'Supabase PostgreSQL RLS', bg: 'bg-[#46319B] text-white' },
            { code: 'PDF', name: 'OpenPDF Official Receipts', bg: 'bg-[#2A1B66] text-white' },
          ].map((brand) => (
            <div
              key={brand.name}
              className="flex items-center gap-2.5 px-8 opacity-85 hover:opacity-100 transition-opacity duration-200 ease-out shrink-0"
            >
              <span className={`px-2 py-1 rounded-lg ${brand.bg} flex items-center justify-center font-bold text-[18px] md:text-[16px] tracking-tight shadow-xs`}>
                {brand.code}
              </span>
              <span className="text-[18px] md:text-[16px] font-bold tracking-tight text-[#15151B]">
                {brand.name}
              </span>
            </div>
          ))}
        </InfiniteMarquee>
      </section>

      {/* ==================================================================== */}
      {/* 5. PAYONEER ICP FEATURE SHOWCASE CAROUSEL (bl-scroll-icp)             */}
      {/* ==================================================================== */}
      <div id="platform">
        <PayoneerFeatureCarousel isAmharic={isAmharic} />
      </div>

      {/* ==================================================================== */}
      {/* 6. INTERACTIVE LIVE PAYMENT & WEBHOOK SIMULATOR                      */}
      {/* ==================================================================== */}
      <section id="demo" className="py-20 lg:py-28 bg-[#F4F6F8] border-b border-[#E1E7EC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14 space-y-4">
            <RevealOnScroll direction="up" delay={50}>
              <h2 className="text-[32px] sm:text-[44px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.3] tracking-[-0.02em] text-[#15151B]">
                {isAmharic
                  ? 'የክፍያ ሂደቱን በእውነተኛ ጊዜ ይሞክሩ'
                  : 'Simulate a Live Tuition Payment & Webhook in 1.2 Seconds.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                {isAmharic
                  ? 'ከታች የክፍያ መንገድ ይምረጡና "የቀጥታ ክፍያ ሞክር" የሚለውን ይጫኑ። ሲስተሙ በሰከንዶች ውስጥ ክፍያውን አመሳክሮ ደረሰኝ ሲያወጣ ይመልከቱ።'
                  : 'Pick an Ethiopian payment channel and trigger our real-time state machine to observe how SchoolPay verifies signatures, acquires idempotency locks, updates ledgers, and dispatches SMS alerts.'}
              </p>
            </RevealOnScroll>

            {/* Rail Selection Switcher */}
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSimRail('telebirr');
                  resetSimulation();
                }}
                className={`px-4 py-2 rounded-full text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] flex items-center gap-2 border transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
                  simRail === 'telebirr'
                    ? 'bg-[#46319B] text-white border-[#46319B] shadow-md'
                    : 'bg-white text-[#15151B] border-[#E1E7EC] hover:border-[#46319B]'
                }`}
              >
                Telebirr Checkout
              </button>

              <button
                type="button"
                onClick={() => {
                  setSimRail('cbe');
                  resetSimulation();
                }}
                className={`px-4 py-2 rounded-full text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] flex items-center gap-2 border transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
                  simRail === 'cbe'
                    ? 'bg-[#46319B] text-white border-[#46319B] shadow-md'
                    : 'bg-white text-[#15151B] border-[#E1E7EC] hover:border-[#46319B]'
                }`}
              >
                CBE Birr
              </button>

              <button
                type="button"
                onClick={() => {
                  setSimRail('cash');
                  resetSimulation();
                }}
                className={`px-4 py-2 rounded-full text-[18px] md:text-[16px] font-medium font-['AvenirNextWorld-Medium',sans-serif] flex items-center gap-2 border transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
                  simRail === 'cash'
                    ? 'bg-[#46319B] text-white border-[#46319B] shadow-md'
                    : 'bg-white text-[#15151B] border-[#E1E7EC] hover:border-[#46319B]'
                }`}
              >
                <BanknotesIcon className="w-4 h-4" />
                <span>Walk-In Receipt</span>
              </button>
            </div>
          </div>

          {/* Simulator Interactive Board (Daylight Payoneer FinTech Card) */}
          <div className="max-w-4xl mx-auto">
            <InteractiveTiltCard maxTilt={3}>
              <div className="bg-white text-[#15151B] rounded-3xl p-6 sm:p-10 shadow-[0_12px_40px_rgba(21,21,27,0.08)] border border-[#E1E7EC] space-y-8">
                {/* Simulator Action Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E1E7EC] pb-4">
                  <div>
                    <span className="text-[18px] md:text-[16px] font-bold text-[#46319B] uppercase tracking-wider">Real-Time State Machine</span>
                    <h3 className="text-lg font-bold text-[#15151B] mt-0.5">
                      Target: Abebe Kebede • Grade 8 Tuition (ETB 1,200.00)
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={runSimulation}
                      disabled={isSimulating}
                      className="inline-flex items-center justify-center px-6 py-3 bg-[#C2410C] hover:bg-[#9A2B00] text-white text-[18px] md:text-[16px] font-bold shadow-btn-orange rounded-full transition-colors cursor-pointer"
                    >
                      {simStep === 0 ? '▶ Run Live Simulation' : isSimulating ? 'Processing...' : '↻ Re-Run Simulation'}
                    </button>
                    {simStep > 0 && (
                      <button
                        type="button"
                        onClick={resetSimulation}
                        className="px-4 py-3 rounded-full bg-[#F3F2F9] text-[#15151B] hover:bg-[#E1E7EC] text-[18px] md:text-[16px] font-semibold transition-colors cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* 4-Step Animated Pipeline Wave */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  {/* Step 1 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all duration-300 ${
                      simStep >= 1
                        ? 'bg-[#F3F2F9] border-[#46319B] ring-2 ring-[#46319B]/20 shadow-md'
                        : 'bg-[#F4F6F8] border-[#E1E7EC] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[18px] md:text-[16px] mb-2">
                      <span className="font-mono text-[#4B4B53]">0.0s</span>
                      {simStep >= 1 && <span className="text-[#46319B] font-bold">✓ Initiated</span>}
                    </div>
                    <p className="font-bold text-[#15151B] text-[18px] md:text-[16px]">Parent Checkout</p>
                  </div>

                  {/* Step 2 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all duration-300 ${
                      simStep >= 2
                        ? 'bg-[#F3F2F9] border-[#46319B] ring-2 ring-[#46319B]/20 shadow-md'
                        : 'bg-[#F4F6F8] border-[#E1E7EC] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[18px] md:text-[16px] mb-2">
                      <span className="font-mono text-[#4B4B53]">0.4s</span>
                      {simStep >= 2 && <span className="text-[#46319B] font-bold">✓ Verified</span>}
                    </div>
                    <p className="font-bold text-[#15151B] text-[18px] md:text-[16px]">Webhook Signature</p>
                  </div>

                  {/* Step 3 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all duration-300 ${
                      simStep >= 3
                        ? 'bg-[#F3F2F9] border-[#46319B] ring-2 ring-[#46319B]/20 shadow-md'
                        : 'bg-[#F4F6F8] border-[#E1E7EC] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[18px] md:text-[16px] mb-2">
                      <span className="font-mono text-[#4B4B53]">0.7s</span>
                      {simStep >= 3 && <span className="text-[#46319B] font-bold">✓ Generated</span>}
                    </div>
                    <p className="font-bold text-[#15151B] text-[18px] md:text-[16px]">PDF Tax Receipt</p>
                  </div>

                  {/* Step 4 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all duration-300 ${
                      simStep >= 4
                        ? 'bg-[#F3F2F9] border-[#46319B] ring-2 ring-[#46319B]/20 shadow-md'
                        : 'bg-[#F4F6F8] border-[#E1E7EC] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[18px] md:text-[16px] mb-2">
                      <span className="font-mono text-[#4B4B53]">1.1s</span>
                      {simStep >= 4 && <span className="text-[#46319B] font-bold">✓ Delivered</span>}
                    </div>
                    <p className="font-bold text-[#15151B] text-[18px] md:text-[16px]">SMS Dispatch</p>
                  </div>
                </div>

                {/* Simulated Digital Receipt Output (Reveals on Step 4) */}
                {simStep === 4 && (
                  <div
                    className="bg-[#F3F2F9] text-[#15151B] rounded-2xl p-5 shadow-lg border border-[#E1E7EC] space-y-4"
                    style={{ animation: 'fade-in-up 250ms cubic-bezier(0.23, 1, 0.32, 1)' }}
                  >
                    <div className="flex items-center justify-between border-b border-[#E1E7EC] pb-3">
                      <div className="flex items-center gap-2">
                        <SchoolPayLogo variant="dark" size="sm" />
                        <span className="text-[18px] md:text-[16px] font-bold text-[#4B4B53]">Official Digital Tax Receipt</span>
                      </div>
                      <span className="text-[18px] md:text-[16px] font-bold px-3 py-1 rounded-full bg-white text-[#46319B] border border-[#46319B]/20">
                        SETTLED & CLEARED
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[18px] md:text-[16px]">
                      <div>
                        <p className="text-[#4B4B53]">Student</p>
                        <p className="font-bold text-[#15151B]">Abebe Kebede</p>
                      </div>
                      <div>
                        <p className="text-[#4B4B53]">Billing Month</p>
                        <p className="font-bold text-[#15151B]">መስከረም 2017 E.C.</p>
                      </div>
                      <div>
                        <p className="text-[#4B4B53]">Method</p>
                        <p className="font-bold text-[#15151B] capitalize">{simRail}</p>
                      </div>
                      <div>
                        <p className="text-[#4B4B53]">Total Paid</p>
                        <p className="font-bold text-[#46319B] fintech-num">ETB 1,200.00</p>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-[#E1E7EC] text-[18px] md:text-[16px] font-mono text-[#4B4B53] flex flex-wrap items-center justify-between gap-2">
                      <span>Ref: SP-2017-004812</span>
                      <span className="text-[#46319B] font-bold">SHA-256 Verified</span>
                    </div>
                  </div>
                )}
              </div>
            </InteractiveTiltCard>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 7. INTERACTIVE SCHOOL FEE & ROI SAVINGS CALCULATOR                   */}
      {/* ==================================================================== */}
      <section id="roi-calculator" className="py-20 lg:py-28 bg-white border-b border-[#E1E7EC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14 space-y-4">
            <RevealOnScroll direction="up" delay={50}>
              <h2 className="text-[32px] sm:text-[44px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.3] tracking-[-0.02em] text-[#15151B]">
                {isAmharic
                  ? 'ስኩልፔይን በመጠቀም ምን ያህል ጊዜ እና ገንዘብ እንደሚቆጥቡ ያሰሉ'
                  : 'Calculate How Much Revenue & Time Your School Recovers.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                {isAmharic
                  ? 'የተማሪዎችን ቁጥር እና አማካይ የወር ክፍያ በማንቀሳቀስ የሚቆጠበውን ገቢ እና ጊዜ ይመልከቱ።'
                  : 'Adjust your student enrollment and average monthly tuition below to calculate monthly cash flow acceleration and cashier hours saved.'}
              </p>
            </RevealOnScroll>
          </div>

          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Sliders Column (Col Span 6) */}
            <div className="lg:col-span-6 space-y-8 bg-[#F4F6F8] p-6 sm:p-8 rounded-3xl border border-[#E1E7EC]">
              {/* Slider 1: Enrolled Students */}
              <div className="space-y-3">
                <div className="flex justify-between items-baseline">
                  <label className="text-[18px] md:text-[16px] font-bold text-[#15151B]">Enrolled Students</label>
                  <span className="text-lg font-bold text-[#46319B] fintech-num">{calcStudents} Students</span>
                </div>
                <input
                  type="range"
                  min="100"
                  max="2500"
                  step="25"
                  value={calcStudents}
                  onChange={(e) => setCalcStudents(Number(e.target.value))}
                  className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#46319B]"
                />
                <div className="flex justify-between text-[18px] md:text-[16px] text-[#4B4B53]">
                  <span>100</span>
                  <span>1,200</span>
                  <span>2,500</span>
                </div>
              </div>

              {/* Slider 2: Average Monthly Tuition */}
              <div className="space-y-3">
                <div className="flex justify-between items-baseline">
                  <label className="text-[18px] md:text-[16px] font-bold text-[#15151B]">Average Monthly Tuition</label>
                  <span className="text-lg font-bold text-[#9A3412] fintech-num">ETB {calcTuition.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min="500"
                  max="5000"
                  step="100"
                  value={calcTuition}
                  onChange={(e) => setCalcTuition(Number(e.target.value))}
                  className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#C2410C]"
                />
                <div className="flex justify-between text-[18px] md:text-[16px] text-[#4B4B53]">
                  <span>ETB 500</span>
                  <span>ETB 2,500</span>
                  <span>ETB 5,000</span>
                </div>
              </div>
            </div>

            {/* Calculated Output Cards (Col Span 6) - High-Contrast Energetic Orange (R4) */}
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-gradient-to-br from-[#C83B00] to-[#B02E00] text-white p-6 rounded-3xl border border-[#962600] shadow-xl space-y-4">
                <div className="flex justify-between items-center border-b border-white/25 pb-3">
                  <span className="text-[18px] md:text-[16px] text-white uppercase font-semibold">Monthly Managed Fee Volume</span>
                  <span className="text-[18px] md:text-[16px] text-white font-bold">100% Retained</span>
                </div>
                <p className="text-3xl sm:text-4xl font-extrabold text-white fintech-num">
                  ETB {monthlyVolume.toLocaleString()}.00
                </p>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="bg-[#962600] p-4 rounded-2xl border border-[#7C1F00]">
                    <p className="text-[18px] md:text-[16px] text-white font-semibold">+18% Cash Boost</p>
                    <p className="text-xl font-bold text-white fintech-num mt-1">+ ETB {cashBoost.toLocaleString()}</p>
                  </div>

                  <div className="bg-[#962600] p-4 rounded-2xl border border-[#7C1F00]">
                    <p className="text-[18px] md:text-[16px] text-white font-semibold">Admin Hours Saved</p>
                    <p className="text-xl font-bold text-white fintech-num mt-1">~{hoursSaved} hrs / mo</p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#962600] border border-[#7C1F00] flex items-center justify-between text-[18px] md:text-[16px] text-white">
                  <span className="font-semibold">Cost Ratio:</span>
                  <span className="font-bold font-mono text-white">
                    Only {costRatio}% of monthly volume
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 8. PROPORTIONAL 2-COLUMN BENTO FEATURE GRID                          */}
      {/* ==================================================================== */}
      <section id="features" className="py-20 lg:py-28 bg-[#F4F6F8] border-b border-[#E1E7EC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <RevealOnScroll direction="up" delay={50}>
              <h2 className="text-[32px] sm:text-[44px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.3] tracking-[-0.02em] text-[#15151B]">
                {isAmharic
                  ? 'ለትምህርት ቤቶች እና ለወላጆች የተነደፉ ኃያላን መሳሪያዎች'
                  : 'Engineered for School Directors, Treasurers, and Parents.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={150}>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                {isAmharic
                  ? 'ከክፍያ መርሃ ግብር እስከ ደረሰኝ ማመንጨት፣ እያንዳንዱ ተግባር በዘመናዊ FinTech ቴክኖሎጂ የታገዘ ነው።'
                  : 'Eliminate cash mishandling, physical bank queues, and tedious Excel reconciliations with a modern automated platform.'}
              </p>
            </RevealOnScroll>
          </div>

          {/* Proportional 2-Column Bento Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* Bento Card 1: Real-Time Multi-Tenant Ledger */}
            <RevealOnScroll direction="up" delay={0} className="h-full">
              <InteractiveTiltCard maxTilt={4} className="h-full">
                <Card
                  variant="bento"
                  padding="lg"
                  className="h-full flex flex-col justify-between border-[#E1E7EC] shadow-subtle hover:shadow-card-hover transition-all"
                >
                  <div className="space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#F3F2F9] border border-[#E1E7EC] flex items-center justify-center text-[#46319B]">
                      <BarChartIcon className="w-6 h-6 text-[#46319B]" />
                    </div>
                    <h3 className="text-2xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B]">
                      {isAmharic ? 'የእውነተኛ ጊዜ የገንዘብ ሪፖርት እና ትንታኔ' : 'Real-Time Multi-Tenant Ledger & Analytics'}
                    </h3>
                    <p className="text-[#4B4B53] text-[18px] md:text-[16px] leading-relaxed">
                      {isAmharic
                        ? 'ክፍያዎች በገቡ በሰከንዶች ውስጥ በዳሽቦርድ ላይ ይታያሉ። የዳይሬክተር ሪፖርቶችን በ Excel እና PDF በአንድ ጠቅታ ያውርዱ።'
                        : 'Watch collections update live with instant director summaries, grade-by-grade fee tracking, and one-click Excel and PDF export.'}
                    </p>
                  </div>

                  {/* Animated Growing Bar Chart */}
                  <div className="mt-8 bg-[#F4F6F8] border border-[#E1E7EC] rounded-2xl p-4 space-y-3">
                    <div className="flex justify-between items-center text-[18px] md:text-[16px] font-semibold text-[#15151B]">
                      <span>Monthly Collection Trend</span>
                      <span className="text-[#46319B] font-bold fintech-num">ETB 1,840,000</span>
                    </div>
                    <div className="h-20 flex items-end gap-2 pt-2">
                      {[45, 62, 78, 55, 89, 94, 98].map((val, idx) => (
                        <div key={idx} className="flex-1 flex flex-col items-center gap-1 group/bar">
                          <div
                            className="w-full bg-gradient-to-t from-[#46319B] to-[#382580] rounded-t-md transition-all duration-700"
                            style={{ height: `${val}%` }}
                          ></div>
                          <span className="text-[18px] md:text-[16px] text-[#4B4B53] font-mono">M{idx + 1}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>
              </InteractiveTiltCard>
            </RevealOnScroll>

            {/* Bento Card 2: Bilingual Mobile-First Parent PWA */}
            <RevealOnScroll direction="up" delay={120} className="h-full">
              <InteractiveTiltCard maxTilt={4} className="h-full">
                <Card
                  variant="bento"
                  padding="lg"
                  className="h-full flex flex-col justify-between border-[#E1E7EC] shadow-subtle hover:shadow-card-hover transition-all"
                >
                  <div className="space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#FFF0EB] border border-[#C2410C]/20 flex items-center justify-center text-[#9A3412]">
                      <SmartphoneIcon className="w-6 h-6 text-[#9A3412]" />
                    </div>
                    <h3 className="text-2xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B]">
                      {isAmharic ? 'ለሁለት ቋንቋ ዝግጁ የሆነ የወላጅ መተግበሪያ' : 'Bilingual Mobile-First Parent PWA'}
                    </h3>
                    <p className="text-[#4B4B53] text-[18px] md:text-[16px] leading-relaxed">
                      {isAmharic
                        ? 'ወላጆች ያለ ምንም መተግበሪያ ማውረድ፣ በስልካቸው ብሮውዘር በ4-አሃዝ ፒን ኮድ ገብተው ይከፍላሉ።'
                        : 'Instant access via web or installable PWA with Amharic (አማ) and English support and 4-digit PIN authentication.'}
                    </p>
                  </div>

                  {/* Live Flipping Bilingual Badge */}
                  <div className="mt-8 bg-[#F4F6F8] border border-[#E1E7EC] rounded-2xl p-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#FFF0EB] flex items-center justify-center text-[#9A3412] font-bold text-[18px] md:text-[16px]">
                        {bilingualFlip === 0 ? 'EN' : 'አማ'}
                      </div>
                      <div>
                        <p className="text-[18px] md:text-[16px] font-bold text-[#15151B]">
                          {bilingualFlip === 0 ? 'English' : 'አማርኛ'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[18px] md:text-[16px] font-bold px-3 py-1 rounded-full bg-[#F3F2F9] text-[#46319B] border border-[#46319B]/20">
                      {bilingualFlip === 0 ? 'PAID ✓' : 'ተከፍሏል ✓'}
                    </span>
                  </div>
                </Card>
              </InteractiveTiltCard>
            </RevealOnScroll>

            {/* Bento Card 3: Automated SMS Reminders */}
            <RevealOnScroll direction="up" delay={200} className="h-full">
              <InteractiveTiltCard maxTilt={4} className="h-full">
                <Card
                  variant="bento"
                  padding="lg"
                  className="h-full flex flex-col justify-between border-[#E1E7EC] shadow-subtle hover:shadow-card-hover transition-all"
                >
                  <div className="space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#FFF0EB] border border-[#C2410C]/20 flex items-center justify-center text-[#9A3412]">
                      <MessageSquareIcon className="w-6 h-6 text-[#9A3412]" />
                    </div>
                    <h3 className="text-2xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B]">
                      {isAmharic ? 'አውቶማቲክ የአጭር የጽሑፍ ማሳሰቢያዎች' : 'Automated SMS Reminders & Alerts'}
                    </h3>
                    <p className="text-[#4B4B53] text-[18px] md:text-[16px] leading-relaxed">
                      {isAmharic
                        ? 'የመክፈያ ቀን ከመድረሱ በፊት እና ክፍያው ሲጠናቀቅ ለወላጆች በራስ-ሰር ኤስኤምኤስ (SMS) ይላካል።'
                        : "Intelligent pre-due and overdue SMS dispatch powered by Africa's Talking."}
                    </p>
                  </div>

                  {/* Animated SMS Bubble Dispatch */}
                  <div className="mt-8 bg-[#F4F6F8] border border-[#E1E7EC] rounded-2xl p-4 space-y-2 relative overflow-hidden">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[18px] md:text-[16px] font-bold bg-[#FFF0EB] text-[#9A3412] px-2.5 py-0.5 rounded-full">
                        SMS Dispatch
                      </span>
                      <span className="text-[18px] md:text-[16px] text-[#46319B] font-bold">
                        99.8%
                      </span>
                    </div>
                    <p className="text-[18px] md:text-[16px] text-[#15151B] font-mono bg-white p-3 rounded-xl border border-[#E1E7EC] shadow-xs">
                      "SchoolPay: Abebe Kebede's fee of ETB 1,200.00 is due on 20/02/2017 E.C."
                    </p>
                  </div>
                </Card>
              </InteractiveTiltCard>
            </RevealOnScroll>

            {/* Bento Card 4: Custom School Branding & Instant CSV Onboarding */}
            <RevealOnScroll direction="up" delay={280} className="h-full">
              <InteractiveTiltCard maxTilt={4} className="h-full">
                <Card
                  variant="bento"
                  padding="lg"
                  className="h-full flex flex-col justify-between border-[#E1E7EC] shadow-subtle hover:shadow-card-hover transition-all"
                >
                  <div className="space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#F3F2F9] border border-[#E1E7EC] flex items-center justify-center text-[#46319B]">
                      <PaletteIcon className="w-6 h-6 text-[#46319B]" />
                    </div>
                    <h3 className="text-2xl font-medium font-['AvenirNextWorld-Medium',sans-serif] text-[#15151B]">
                      {isAmharic ? 'የትምህርት ቤት ብራንዲንግ እና የCSV ተማሪዎች ማስገቢያ' : 'Custom School Branding & Instant CSV Onboarding'}
                    </h3>
                    <p className="text-[#4B4B53] text-[18px] md:text-[16px] leading-relaxed">
                      {isAmharic
                        ? 'የትምህርት ቤትዎን አርማ እና የቀለም መለያ በደረሰኞች ላይ ያድርጉ። በሺዎች የሚቆጠሩ ተማሪዎችን በደቂቃዎች ውስጥ በCSV ያስገቡ።'
                        : 'Personalize PDF receipts with your school logo and brand palette. Onboard 1,000+ students via chunked CSV upload.'}
                    </p>
                  </div>

                  {/* Interactive Brand Color Swatch Preview (Strictly 3-Color Palette) */}
                  <div className="mt-8 bg-[#F4F6F8] border border-[#E1E7EC] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-[18px] md:text-[16px] font-bold text-[#15151B]">Dynamic PDF Receipt Accent</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {['#46319B', '#C2410C', '#15151B'].map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setReceiptBrandColor(color)}
                          aria-label={`Select color ${color}`}
                          className={`w-7 h-7 rounded-full transition-transform duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer ${
                            receiptBrandColor === color ? 'scale-125 ring-2 ring-offset-2 ring-[#4B4B53]' : 'hover:scale-110'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                      <span
                        className="text-[18px] md:text-[16px] font-mono font-bold px-3 py-1 rounded bg-[#46319B] text-white"
                        style={{ backgroundColor: receiptBrandColor }}
                      >
                        #SP-2017
                      </span>
                    </div>
                  </div>
                </Card>
              </InteractiveTiltCard>
            </RevealOnScroll>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 9. ENTERPRISE SECURITY & MULTI-TENANT ARCHITECTURE VAULT            */}
      {/* ==================================================================== */}
      <section id="security-vault" className="py-20 lg:py-28 bg-white text-[#15151B] border-b border-[#E1E7EC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <RevealOnScroll direction="up" delay={50}>
              <h2 className="text-[32px] sm:text-[44px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.3] tracking-[-0.02em] text-[#15151B]">
                {isAmharic
                  ? 'የኢትዮጵያ ባንኮችን ደረጃ የጠበቀ አስተማማኝ የደህንነት መዋቅር'
                  : 'Engineered with Bank-Grade Security & Strict Multi-Tenancy.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={150}>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                {isAmharic
                  ? 'እያንዳንዱ የትምህርት ቤት መረጃ በልዩ የደህንነት ኮድ (Tenant Boundary) ተለይቶ ይጠበቃል።'
                  : 'Zero cross-school data leakage guaranteed by automated architecture tests and PostgreSQL row-level boundaries.'}
              </p>
            </RevealOnScroll>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Sec 1 */}
            <InteractiveTiltCard maxTilt={3}>
              <div className="p-6 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC] h-full space-y-3 hover:border-[#CBBEFF] hover:shadow-md transition-all">
                <div className="w-10 h-10 rounded-full bg-[#F3F2F9] text-[#46319B] flex items-center justify-center">
                  <ShieldIcon className="w-5 h-5 text-[#46319B]" />
                </div>
                <h3 className="text-lg font-bold text-[#15151B]">Strict JWT Tenant Isolation</h3>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                  Every API request binds `school_id` from signed JWT tokens into a request-scoped ThreadLocal.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 2 */}
            <InteractiveTiltCard maxTilt={3}>
              <div className="p-6 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC] h-full space-y-3 hover:border-[#CBBEFF] hover:shadow-md transition-all">
                <div className="w-10 h-10 rounded-full bg-[#F3F2F9] text-[#46319B] flex items-center justify-center">
                  <FileTextIcon className="w-5 h-5 text-[#46319B]" />
                </div>
                <h3 className="text-lg font-bold text-[#15151B]">Immutable Audit Logging</h3>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                  Every tuition waiver or adjustment writes a cryptographic before/after JSON state diff.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 3 */}
            <InteractiveTiltCard maxTilt={3}>
              <div className="p-6 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC] h-full space-y-3 hover:border-[#CBBEFF] hover:shadow-md transition-all">
                <div className="w-10 h-10 rounded-full bg-[#FFF0EB] text-[#9A3412] flex items-center justify-center">
                  <LockIcon className="w-5 h-5 text-[#9A3412]" />
                </div>
                <h3 className="text-lg font-bold text-[#15151B]">OWASP Top-10 Hardened</h3>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                  HttpOnly refresh cookies, token-bucket rate limiting, and strict HTML sanitization.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 4 */}
            <InteractiveTiltCard maxTilt={3}>
              <div className="p-6 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC] h-full space-y-3 hover:border-[#46319B]/40 hover:shadow-md transition-all">
                <div className="w-10 h-10 rounded-full bg-[#F3F2F9] text-[#46319B] flex items-center justify-center">
                  <ScaleIcon className="w-5 h-5 text-[#46319B]" />
                </div>
                <h3 className="text-lg font-bold text-[#15151B]">BigDecimal Financial Precision</h3>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                  Database-enforced constraints guarantee exact cent-level tuition and discount arithmetic.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 5 */}
            <InteractiveTiltCard maxTilt={3}>
              <div className="p-6 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC] h-full space-y-3 hover:border-[#46319B]/40 hover:shadow-md transition-all">
                <div className="w-10 h-10 rounded-full bg-[#F3F2F9] text-[#46319B] flex items-center justify-center">
                  <ZapIcon className="w-5 h-5 text-[#46319B]" />
                </div>
                <h3 className="text-lg font-bold text-[#15151B]">Idempotent Webhook Locks</h3>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                  SHA-256 payload fingerprinting and unique constraints prevent duplicate webhook credits.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 6 */}
            <InteractiveTiltCard maxTilt={3}>
              <div className="p-6 rounded-2xl bg-[#F4F6F8] border border-[#E1E7EC] h-full space-y-3 hover:border-[#46319B]/40 hover:shadow-md transition-all">
                <div className="w-10 h-10 rounded-full bg-[#F3F2F9] text-[#46319B] flex items-center justify-center">
                  <CheckCircleIcon className="w-5 h-5 text-[#46319B]" />
                </div>
                <h3 className="text-lg font-bold text-[#15151B]">National Bank Compliant</h3>
                <p className="text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed">
                  Aligned with National Bank of Ethiopia digital payment directives and academic calendars.
                </p>
              </div>
            </InteractiveTiltCard>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 10. INTERACTIVE FAQ ACCORDION                                        */}
      {/* ==================================================================== */}
      <section id="faq" className="py-20 lg:py-28 bg-[#F4F6F8] border-b border-[#E1E7EC]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14 space-y-4">
            <RevealOnScroll direction="up" delay={50}>
              <h2 className="text-[32px] sm:text-[44px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.3] tracking-[-0.02em] text-[#15151B]">
                {isAmharic ? 'የዳይሬክተሮች እና የሂሳብ ሹሞች ጥያቄዎች' : 'Questions from School Leaders & Treasurers.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={150}>
              <p className="text-[18px] md:text-[16px] text-[#4B4B53]">
                {isAmharic
                  ? 'ስለ ስኩልፔይ አሰራር፣ ክፍያዎች እና ደህንነት ማወቅ የሚፈልጉትን እዚህ ያገኛሉ።'
                  : 'Everything you need to know about setting up SchoolPay at your private school or academy.'}
              </p>
            </RevealOnScroll>
          </div>

          <div className="space-y-3">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200/80 bg-pearl transition-colors duration-200 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full p-5 text-left flex items-center justify-between gap-4 font-bold text-[18px] md:text-[16px] text-[#15151B] focus:outline-none"
                  >
                    <span>{isAmharic ? faq.q_am : faq.q_en}</span>
                    <span
                      className={`w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center shrink-0 transition-transform duration-200 ease-out ${
                        isOpen ? 'rotate-180 bg-[#F3F2F9] text-[#46319B]' : ''
                      }`}
                    >
                      ↓
                    </span>
                  </button>

                  {isOpen && (
                    <div
                      className="px-5 pb-5 text-[18px] md:text-[16px] text-[#4B4B53] leading-relaxed border-t border-slate-200/50 pt-3"
                      style={{ animation: 'fade-in-up 200ms cubic-bezier(0.23, 1, 0.32, 1)' }}
                    >
                      {isAmharic ? faq.a_am : faq.a_en}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 11. PAYMENT PLANS CTA (Links to dedicated /plans page)               */}
      {/* ==================================================================== */}
      <section id="plans-cta" className="py-20 lg:py-24 bg-[#F4F6F8]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <h2 className="text-[32px] sm:text-[44px] font-medium font-['AvenirNextWorld-Medium',sans-serif] leading-[1.3] tracking-[-0.02em] text-[#15151B]">
            {isAmharic ? 'ግልጽ የትምህርት ቤት የክፍያ ዕቅዶች' : 'Transparent Plans Built for Ethiopian Schools.'}
          </h2>
          <p className="text-[18px] md:text-[16px] text-[#4B4B53] max-w-2xl mx-auto">
            {isAmharic
              ? 'ሁሉንም የደንበኝነት ዕቅዶች፣ ቅናሾች እና የሚደገፉ የክፍያ መንገዶችን በዝርዝር ይመልከቱ።'
              : 'Compare subscription tiers, annual and sibling discounts, trial terms, and supported payment methods on our dedicated Payment Plans page.'}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
            <Link
              to="/plans"
              className="inline-flex items-center justify-center rounded-full bg-[#46319B] hover:bg-[#382580] text-white font-medium font-['AvenirNextWorld-Medium',sans-serif] px-8 py-4 text-[18px] md:text-[16px] shadow-md transition-colors"
            >
              {isAmharic ? 'የክፍያ ዕቅዶችን ይመልከቱ →' : 'View Payment Plans →'}
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center justify-center rounded-full bg-[#C2410C] hover:bg-[#9A2B00] text-white font-bold px-8 py-4 text-[18px] md:text-[16px] shadow-btn-orange transition-colors"
            >
              {isAmharic ? 'ትምህርት ቤትዎን ይመዝግቡ →' : 'Register Your School →'}
            </Link>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 12. ENTERPRISE FOOTER (Payoneer Obsidian #15151B)                   */}
      {/* ==================================================================== */}
      <footer className="bg-[#15151B] text-[#CBD5E1] border-t border-[#252526] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="space-y-4 md:col-span-2">
              <SchoolPayLogo variant="light" size="md" showBadge badgeText="ETHIOPIA" />
              <p className="text-[18px] md:text-[16px] text-[#CBD5E1] max-w-sm leading-relaxed">
                Empowering Ethiopian schools with digital fee collections, automated reconciliations, and bilingual parent portals.
              </p>
            </div>

            <div>
              <h4 className="text-[18px] md:text-[16px] font-bold text-white uppercase tracking-wider mb-3">Navigation</h4>
              <ul className="space-y-2 text-[18px] md:text-[16px]">
                <li><a href="#platform" className="hover:text-white transition-colors">Platform</a></li>
                <li><a href="#demo" className="hover:text-white transition-colors">Live Demo</a></li>
                <li><a href="#roi-calculator" className="hover:text-white transition-colors">ROI Calculator</a></li>
                <li><a href="#features" className="hover:text-white transition-colors">Features</a></li>
                <li><a href="#security-vault" className="hover:text-white transition-colors">Security Vault</a></li>
                <li><Link to="/plans" className="hover:text-white transition-colors">Payment Plans</Link></li>
                <li><a href="#faq" className="hover:text-white transition-colors">FAQ</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-[18px] md:text-[16px] font-bold text-white uppercase tracking-wider mb-3">Access Portals</h4>
              <ul className="space-y-2 text-[18px] md:text-[16px]">
                <li><Link to="/login" className="hover:text-white transition-colors">School Admin Login</Link></li>
                <li><Link to="/login?tab=parent" className="hover:text-white transition-colors">Parent Portal (PWA)</Link></li>
                <li><Link to="/register" className="hover:text-white transition-colors">Register New School</Link></li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-[#252526] flex flex-col sm:flex-row items-center justify-between gap-4 text-[18px] md:text-[16px] text-[#CBD5E1]">
            <p>© {new Date().getFullYear()} SchoolPay Ethiopia. All rights reserved.</p>
            <div className="flex items-center gap-4">
              <span>National Bank of Ethiopia Compliant</span>
              <span>•</span>
              <span>256-Bit SSL Enforced</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
