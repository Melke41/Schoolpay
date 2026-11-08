import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useLanguage } from '../i18n/LanguageContext';
import {
  SchoolPayLogo,
  Button,
  Card,
  Badge,
  RevealOnScroll,
  AnimatedCounter,
  InteractiveTiltCard,
  InfiniteMarquee,
} from '../components/common';
import { LanguageToggle } from '../components/parent/LanguageToggle';

// ============================================================================
// SIMULATED DATA FOR ENTERPRISE COMPONENTS
// ============================================================================
const HERO_TRANSACTIONS = [
  {
    student: 'Abebe Kebede',
    grade: 'Grade 8 Tuition',
    amount: 'ETB 1,200.00',
    rail: 'Telebirr',
    railColor: 'text-telebirr',
    railBg: 'bg-telebirr-light text-telebirr',
    receipt: 'SP-2017-004812',
    status: 'VERIFIED & RECONCILED',
    time: 'Just now',
    icon: 'tb',
  },
  {
    student: 'Sara Tadesse',
    grade: 'School Bus (Zone A)',
    amount: 'ETB 450.00',
    rail: 'CBE Birr',
    railColor: 'text-cbe',
    railBg: 'bg-cbe-light text-cbe',
    receipt: 'SP-2017-004813',
    status: 'SMS DISPATCHED ✓',
    time: '1m ago',
    icon: 'CBE',
  },
  {
    student: 'Dawit Haile',
    grade: 'Grade 4 Tuition',
    amount: 'ETB 950.00',
    rail: 'Cash Desk',
    railColor: 'text-emerald-600',
    railBg: 'bg-emerald-50 text-emerald-700',
    receipt: 'SP-2017-004814',
    status: 'CASHIER SIGNED',
    time: '2m ago',
    icon: '💵',
  },
  {
    student: 'Bethlehem Assefa',
    grade: 'Annual Registration',
    amount: 'ETB 1,500.00',
    rail: 'Telebirr',
    railColor: 'text-telebirr',
    railBg: 'bg-telebirr-light text-telebirr',
    receipt: 'SP-2017-004815',
    status: 'VERIFIED & RECONCILED',
    time: '3m ago',
    icon: 'tb',
  },
  {
    student: 'Yonas Bekele',
    grade: 'Grade 2 Tuition',
    amount: 'ETB 800.00',
    rail: 'CBE Birr',
    railColor: 'text-cbe',
    railBg: 'bg-cbe-light text-cbe',
    receipt: 'SP-2017-004816',
    status: 'SMS DISPATCHED ✓',
    time: '4m ago',
    icon: 'CBE',
  },
];

const FAQS = [
  {
    q_en: 'Does SchoolPay support the Ethiopian Academic Calendar (Meskerem to Sene)?',
    q_am: 'ስኩልፔይ የኢትዮጵያን የትምህርት ዘመን ካላንደር (ከመስከረም እስከ ሰኔ) ይደግፋል?',
    a_en: 'Yes, natively. SchoolPay features a dedicated Julian Day Number (JDN) mathematical engine that handles the 13-month Ethiopian calendar (including Pagume rules and 4-year leap year offsets). Billing periods, parent payment schedules, and financial reports default to Ethiopian months with optional Gregorian toggle.',
    a_am: 'አዎ፣ ሙሉ በሙሉ ይደግፋል። ስኩልፔይ 13ቱን የኢትዮጵያ ወራት (ጳጉሜን ጨምሮ) እና የዘመን መለወጫዎችን በትክክል የሚያሰላ የካላንደር ሞተር አለው። የክፍያ መርሃ ግብሮችና ሪፖርቶች በኢትዮጵያ ወራት ይዘጋጃሉ።',
  },
  {
    q_en: 'How do Telebirr, CBE Birr, and Cash Desk payments reconcile together?',
    q_am: 'የቴሌብር፣ የንግድ ባንክ (CBE Birr) እና የእጅ በእጅ (Cash) ክፍያዎች እንዴት በአንድነት ይተነተናሉ?',
    a_en: 'Every payment channel flows into a unified, tenant-isolated double-entry fee ledger. Telebirr and CBE Birr payments trigger instant cryptographic webhooks that auto-reconcile in ~40ms, while walk-in cash payments are recorded by cashiers in 10 seconds with duplicate prevention.',
    a_am: 'ሁሉም የክፍያ መንገዶች ወደ አንድ የተማከለ የትምህርት ቤት የሂሳብ መዝገብ ይገባሉ። የቴሌብር እና ሲቢኢ ክፍያዎች በሰከንዶች ውስጥ በራስ-ሰር ሲመሳከሩ፣ በጥሬ ገንዘብ የተከፈሉት ደግሞ በካሸሩ ወዲያው ይመዘገባሉ።',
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
    q_en: 'What is included in the 30-day free trial and flat ETB 1,500/month plan?',
    q_am: 'በ30-ቀን ነጻ ሙከራ እና በወር 1,500 ብር እቅድ ውስጥ ምን ምን ይካተታል?',
    a_en: 'Everything is included with zero student caps: unlimited students, unlimited fee structures, direct Telebirr & CBE Birr APIs, Africa’s Talking SMS alerts, custom school logo on PDF receipts, and bank transfer slip verification queue. No setup fees and no per-transaction platform deductions.',
    a_am: 'ያለ ምንም የተማሪ ገደብ ሁሉም አገልግሎቶች ይካተታሉ: ያልተገደበ የተማሪ ቁጥር፣ የቴሌብርና ሲቢኢ ክፍያዎች፣ የኤስኤምኤስ ማሳሰቢያዎች፣ ይፋዊ የፒዲኤፍ ደረሰኞችና የባንክ ደረሰኝ ማጣሪያ። ምንም የተደበቀ ክፍያ የለም።',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const { language } = useLanguage();
  const isAmharic = language === 'am';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // 1. Hero Live Ticking Stream
  const [heroTxIndex, setHeroTxIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setHeroTxIndex((prev) => (prev + 1) % HERO_TRANSACTIONS.length);
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  // 2. Multi-Persona Sandbox
  const [activePersona, setActivePersona] = useState<'director' | 'cashier' | 'parent'>('director');

  // 3. Live Payment & Webhook Simulator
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
  const [receiptBrandColor, setReceiptBrandColor] = useState('#0075E1');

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

  const currentHeroTx = HERO_TRANSACTIONS[heroTxIndex];

  return (
    <div className="min-h-screen bg-pearl flex flex-col selection:bg-electric-500 selection:text-white overflow-x-hidden">
      {/* ==================================================================== */}
      {/* 1. TOP INSTITUTIONAL STATUS BAR                                     */}
      {/* ==================================================================== */}
      <div className="bg-[#F3F2F9] text-[#15151B] py-2.5 px-4 text-xs font-medium border-b border-[#E1E7EC] relative z-30">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <div className="flex items-center gap-2 justify-center">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#20DC86] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#15C474]"></span>
            </span>
            <span className="font-semibold text-[#15151B]">
              {isAmharic
                ? 'የክፍያ መስመሮች በሙሉ አገልግሎት ላይ ናቸው • የቴሌብር እና ሲቢኢ ብር ጌትዌይ ክፍት ነው'
                : 'All Payment Systems Operational • Telebirr & CBE Gateways Online'}
            </span>
            <span className="hidden md:inline-block text-slate-300">•</span>
            <span className="hidden md:inline-block text-[#059669] font-mono font-bold">2017/2018 E.C. Active</span>
          </div>
          <Link
            to="/register"
            className="text-[#FF4800] hover:text-[#E03F00] font-bold transition-colors flex items-center gap-1 shrink-0"
          >
            <span>{isAmharic ? 'የ30-ቀን ነጻ ሙከራ ጀምር →' : 'Start 30-Day Free Trial →'}</span>
          </Link>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 2. STICKY GLASS MEGA-HEADER                                         */}
      {/* ==================================================================== */}
      <header className="sticky top-0 z-50 w-full glass-navbar border-b border-[#E1E7EC] transition-all duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
          <Link to="/" className="flex items-center focus:outline-none">
            <SchoolPayLogo variant="dark" size="md" showBadge badgeText="ETHIOPIA" />
          </Link>

          {/* Desktop Nav Anchor Links */}
          <nav className="hidden lg:flex items-center gap-1 xl:gap-2">
            <a
              href="#platform"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-colors"
            >
              {isAmharic ? 'መድረክ' : 'Platform'}
            </a>
            <a
              href="#demo"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-colors"
            >
              {isAmharic ? 'የቀጥታ ሙከራ' : 'Live Demo'}
            </a>
            <a
              href="#roi-calculator"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-colors"
            >
              {isAmharic ? 'የገንዘብ ማስያ' : 'ROI Calculator'}
            </a>
            <a
              href="#features"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-colors"
            >
              {isAmharic ? 'ባህሪያት' : 'Features'}
            </a>
            <a
              href="#security-vault"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-colors"
            >
              {isAmharic ? 'ደህንነት' : 'Security'}
            </a>
            <a
              href="#pricing"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-colors"
            >
              {isAmharic ? 'ዋጋ' : 'Pricing'}
            </a>
            <a
              href="#faq"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-[#15151B] hover:text-[#46319B] hover:bg-[#F3F2F9] transition-colors"
            >
              {isAmharic ? 'ጥያቄዎች' : 'FAQ'}
            </a>
          </nav>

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
                  variant="orange"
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
          <div className="md:hidden bg-white/95 backdrop-blur-xl border-b border-[#E1E7EC] px-4 pt-3 pb-6 space-y-2 animate-in slide-in-from-top-2">
            <a href="#platform" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-semibold text-[#15151B]">
              {isAmharic ? 'መድረክ' : 'Platform'}
            </a>
            <a href="#demo" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-semibold text-[#15151B]">
              {isAmharic ? 'የቀጥታ ሙከራ' : 'Live Demo'}
            </a>
            <a href="#roi-calculator" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-semibold text-[#15151B]">
              {isAmharic ? 'የገንዘብ ማስያ' : 'ROI Calculator'}
            </a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-semibold text-[#15151B]">
              {isAmharic ? 'ባህሪያት' : 'Features'}
            </a>
            <a href="#security-vault" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-semibold text-[#15151B]">
              {isAmharic ? 'ደህንነት' : 'Security'}
            </a>
            <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-semibold text-[#15151B]">
              {isAmharic ? 'ዋጋ' : 'Pricing'}
            </a>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 rounded-lg text-sm font-semibold text-[#15151B]">
              {isAmharic ? 'ጥያቄዎች' : 'FAQ'}
            </a>

            <div className="pt-3 border-t border-[#E1E7EC] flex flex-col gap-2">
              <Button variant="secondary" size="lg" onClick={() => navigate('/login')} className="w-full justify-center rounded-full">
                {isAmharic ? 'ግባ' : 'Sign In'}
              </Button>
              <Button variant="orange" size="lg" onClick={() => navigate('/register')} className="w-full justify-center rounded-full">
                {isAmharic ? 'ትምህርት ቤት መዝግብ →' : 'Register School →'}
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* ==================================================================== */}
      {/* 3. KINETIC HERO SECTION WITH LIVE SETTLEMENT STREAM                 */}
      {/* ==================================================================== */}
      <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#F8FAFC] to-[#F3F2F9] text-[#15151B] py-16 sm:py-24 lg:py-28 border-b border-[#E1E7EC]">
        {/* Soft Ambient Floating Glow Orbs in Payoneer Lavender & Peach */}
        <div className="absolute top-10 left-1/4 w-[500px] h-[500px] bg-[#CBBEFF]/20 rounded-full blur-[100px] pointer-events-none animate-blob" />
        <div className="absolute top-1/3 right-10 w-[550px] h-[550px] bg-[#FFD0C0]/25 rounded-full blur-[110px] pointer-events-none animate-blob-delayed" />
        <div className="absolute -bottom-20 left-1/3 w-[600px] h-[600px] bg-[#A7F3D0]/20 rounded-full blur-[120px] pointer-events-none animate-blob-slow" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            {/* Left Column: Headlines & CTA */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <RevealOnScroll direction="down" duration={600}>
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#F3F2F9] border border-[#CBBEFF] text-[#46319B] text-xs font-bold tracking-wide shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-[#20DC86] animate-pulse"></span>
                  <span>{isAmharic ? 'የኢትዮጵያ #1 ዲጂታል የትምህርት ቤት ክፍያ መድረክ' : "ETHIOPIA'S #1 SCHOOL FINTECH PLATFORM"}</span>
                </div>
              </RevealOnScroll>

              <RevealOnScroll direction="up" delay={100} duration={750}>
                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12] text-[#15151B]">
                  {isAmharic ? (
                    <>
                      የትምህርት ቤት ክፍያ አሰባሰብን <br className="hidden sm:block" />
                      <span className="text-gradient-payo">በዘመናዊ መንገድ</span> ያከናውኑ።
                    </>
                  ) : (
                    <>
                      Modernize School Fee Collection <br className="hidden sm:block" />
                      <span className="text-gradient-payo">Across Every Grade & Campus.</span>
                    </>
                  )}
                </h1>
              </RevealOnScroll>

              <RevealOnScroll direction="up" delay={200} duration={750}>
                <p className="text-base sm:text-lg text-[#4B4B53] max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
                  {isAmharic
                    ? 'ወላጆች በቴሌብር እና በሲቢኢ ብር በቀጥታ ይከፍላሉ። አውቶማቲክ የአጭር የጽሑፍ መልእክት (SMS) ደረሰኞች ይላካሉ፣ አስተዳዳሪዎች ደግሞ የኢትዮጵያን የትምህርት ዘመን ካላንደር የጠበቀ የሂሳብ ሪፖርት በእውነተኛ ጊዜ ያገኛሉ።'
                    : 'Automate tuition, transport, and registration collections with instant Telebirr & CBE Birr verification. Send instant SMS receipts via Africa’s Talking and track collections across the Ethiopian Academic Calendar in real time.'}
                </p>
              </RevealOnScroll>

              {/* Dual CTA Buttons */}
              <RevealOnScroll direction="up" delay={300} duration={750}>
                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
                  <Button
                    variant="orange"
                    size="lg"
                    onClick={() => navigate('/register')}
                    iconArrow
                    className="w-full sm:w-auto text-base font-bold shadow-lg rounded-full"
                  >
                    {isAmharic ? 'የ30-ቀን ነጻ ሙከራ ጀምር' : 'Start 30-Day Free Trial'}
                  </Button>
                  <a
                    href="#demo"
                    className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-3.5 rounded-full text-base font-semibold bg-white text-[#15151B] border border-[#E1E7EC] hover:bg-[#F3F2F9] shadow-xs transition-all duration-200"
                  >
                    {isAmharic ? 'የቀጥታ ክፍያ ሙከራ ይመልከቱ ↓' : '▶ Simulate Live Payment'}
                  </a>
                </div>
              </RevealOnScroll>

              {/* Trust Micro-Metrics with Live Animated Counters */}
              <RevealOnScroll direction="up" delay={400} duration={750}>
                <div className="pt-6 border-t border-[#E1E7EC] flex flex-wrap items-center justify-center lg:justify-start gap-y-2 gap-x-6 text-xs text-[#5C6F84] font-medium">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#059669] font-bold">✓</span>
                    <span>
                      <AnimatedCounter value={100} suffix="%" /> Tenant Isolated
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#059669] font-bold">✓</span>
                    <span>
                      <AnimatedCounter value={13} suffix=" Ethiopian Regions" />
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#059669] font-bold">✓</span>
                    <span>
                      <AnimatedCounter value={0.4} prefix="< " suffix="s" decimals={1} /> Webhook Verification
                    </span>
                  </div>
                </div>
              </RevealOnScroll>
            </div>

            {/* Right Column: Interactive 3D Tilt Card + Live Cycling Feed */}
            <div className="lg:col-span-5 relative flex justify-center">
              <RevealOnScroll direction="scale" delay={150} duration={800} className="w-full max-w-md">
                <InteractiveTiltCard
                  maxTilt={5}
                  glowColor="rgba(70, 49, 155, 0.15)"
                  className="w-full bg-white border border-[#E1E7EC] rounded-3xl p-6 shadow-[0_12px_40px_rgba(21,21,27,0.08)] relative z-10 space-y-5 text-[#15151B]"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-[#E1E7EC] pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[#F3F2F9] border border-[#CBBEFF] flex items-center justify-center text-[#46319B] font-extrabold text-sm shadow-xs">
                        SP
                      </div>
                      <div>
                        <p className="text-xs text-[#5C6F84] font-medium">Bole Community Academy</p>
                        <h4 className="text-sm font-bold text-[#15151B]">Executive Collection Hub</h4>
                      </div>
                    </div>
                    <Badge variant="success" size="sm" dot>
                      2017 E.C. Active
                    </Badge>
                  </div>

                  {/* KPI Metrics with Live Animated Counters */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-[#F3F2F9] rounded-2xl p-3.5 border border-[#E1E7EC]">
                      <p className="text-[11px] text-[#5C6F84] uppercase font-semibold">Total Collected</p>
                      <p className="text-xl font-bold text-[#15151B] fintech-num mt-1">
                        <AnimatedCounter value={1482500} prefix="ETB " decimals={2} />
                      </p>
                      <p className="text-[10px] text-[#059669] mt-1 flex items-center gap-1 font-medium">
                        <span>↑ 24.6%</span>
                        <span className="text-[#5C6F84]">vs last term</span>
                      </p>
                    </div>
                    <div className="bg-[#F3F2F9] rounded-2xl p-3.5 border border-[#E1E7EC]">
                      <p className="text-[11px] text-[#5C6F84] uppercase font-semibold">On-Time Rate</p>
                      <p className="text-xl font-bold text-[#059669] fintech-num mt-1">
                        <AnimatedCounter value={94.2} suffix="%" decimals={1} />
                      </p>
                      <div className="w-full bg-[#E1E7EC] rounded-full h-1.5 mt-2.5 overflow-hidden">
                        <div className="bg-[#20DC86] h-1.5 rounded-full w-[94.2%] transition-all duration-1000 ease-out"></div>
                      </div>
                    </div>
                  </div>

                  {/* LIVE REAL-TIME SETTLEMENT STREAM */}
                  <div className="bg-[#F3F2F9] rounded-2xl p-3.5 border border-[#E1E7EC] space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#5C6F84] font-semibold uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#20DC86] animate-ping"></span>
                        Live Settlement Stream
                      </span>
                      <span className="text-[#46319B] font-mono text-[10px] font-bold">{currentHeroTx.receipt}</span>
                    </div>

                    <div
                      key={heroTxIndex}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E1E7EC] text-xs shadow-xs animate-in fade-in slide-in-from-right-4 duration-300"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${currentHeroTx.railBg}`}>
                          {currentHeroTx.icon}
                        </span>
                        <div>
                          <p className="font-bold text-[#15151B] text-xs leading-none">{currentHeroTx.student}</p>
                          <p className="text-[10px] text-[#5C6F84] leading-none mt-1">{currentHeroTx.grade}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-[#059669] fintech-num">{currentHeroTx.amount}</p>
                        <p className="text-[9px] text-[#878787]">{currentHeroTx.time}</p>
                      </div>
                    </div>
                  </div>

                  {/* Grade Collection Breakdown */}
                  <div className="space-y-2 pt-1">
                    <div className="flex justify-between text-xs font-semibold text-[#5C6F84]">
                      <span>Grade 1 – 4 Tuition (Primary)</span>
                      <span className="fintech-num text-[#15151B] font-bold">98% Paid</span>
                    </div>
                    <div className="w-full bg-[#E1E7EC] rounded-full h-2 overflow-hidden">
                      <div className="bg-gradient-to-r from-[#46319B] to-[#20DC86] h-2 rounded-full w-[98%] transition-all duration-1000 ease-out"></div>
                    </div>

                    <div className="flex justify-between text-xs font-semibold text-[#5C6F84] pt-1">
                      <span>Grade 5 – 8 Tuition (Middle)</span>
                      <span className="fintech-num text-[#15151B] font-bold">92% Paid</span>
                    </div>
                    <div className="w-full bg-[#E1E7EC] rounded-full h-2 overflow-hidden">
                      <div className="bg-gradient-to-r from-[#46319B] to-[#FF4800] h-2 rounded-full w-[92%] transition-all duration-1000 ease-out"></div>
                    </div>
                  </div>

                  {/* Footer Status */}
                  <div className="pt-2 border-t border-[#E1E7EC] flex items-center justify-between text-[11px] text-[#5C6F84]">
                    <span className="flex items-center gap-1 font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#20DC86]"></span>
                      Reconciliation: Auto-synced
                    </span>
                    <span className="text-[#46319B] font-bold">1,240 Students Linked</span>
                  </div>
                </InteractiveTiltCard>
              </RevealOnScroll>

              {/* Floating Card 1 (Top-Right): Telebirr Settlement */}
              <div className="absolute -top-6 -right-4 sm:-right-8 bg-white text-[#15151B] rounded-2xl p-3.5 shadow-floating border border-slate-200 animate-float-slow z-20 w-56 hidden sm:block">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-6 h-6 rounded-lg bg-telebirr-light flex items-center justify-center text-telebirr text-xs font-bold">
                    tb
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-telebirr">Telebirr Instant Settlement</p>
                    <p className="text-[9px] text-slate-500">TX: TB-88349210</p>
                  </div>
                </div>
                <p className="text-xs font-semibold text-slate-800 truncate">Abebe Kebede • Grade 8</p>
                <div className="flex items-center justify-between mt-1 text-xs">
                  <span className="font-bold text-slate-900 fintech-num">ETB 1,200.00</span>
                  <span className="text-emerald-600 font-bold text-[10px] bg-emerald-50 px-1.5 py-0.5 rounded">
                    PAID ✓
                  </span>
                </div>
              </div>

              {/* Floating Card 2 (Bottom-Left): CBE Birr Webhook Verified */}
              <div className="absolute -bottom-6 -left-4 sm:-left-8 bg-white text-[#15151B] rounded-2xl p-3.5 shadow-floating border border-slate-200 animate-float-delayed z-20 w-60 hidden sm:block">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-6 h-6 rounded-lg bg-cbe-light flex items-center justify-center text-cbe text-xs font-bold">
                    CBE
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-cbe">CBE Birr Webhook Verified</p>
                    <p className="text-[9px] text-slate-500">Auto-Matched in 38ms</p>
                  </div>
                </div>
                <p className="text-xs font-semibold text-slate-800 truncate">Sara Tadesse • Bus Fee</p>
                <div className="flex items-center justify-between mt-1 text-[11px]">
                  <span className="font-bold text-slate-900 fintech-num">ETB 450.00</span>
                  <span className="text-slate-500 text-[10px]">SMS Dispatched ✓</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 4. DUAL INFINITE MARQUEE TICKER                                      */}
      {/* ==================================================================== */}
      <section className="bg-white border-y border-slate-200/80 py-8 space-y-3 overflow-hidden">
        <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
          {isAmharic
            ? 'የሚደገፉ የኢትዮጵያ ዲጂታል የክፍያ መንገዶች እና የደህንነት ደረጃዎች'
            : 'SUPPORTED ETHIOPIAN PAYMENT RAILS & INSTITUTIONAL STANDARDS'}
        </p>

        {/* Row 1: Leftward Gliding Marquee */}
        <InfiniteMarquee direction="left" speed={28}>
          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-telebirr transition-colors">
            <span className="w-6 h-6 rounded-lg bg-telebirr text-white flex items-center justify-center text-xs font-bold">tb</span>
            <span>Telebirr Instant Checkout API</span>
          </div>

          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-cbe transition-colors">
            <span className="w-6 h-6 rounded-lg bg-cbe text-white flex items-center justify-center text-xs font-bold">CBE</span>
            <span>Commercial Bank of Ethiopia (CBE Birr)</span>
          </div>

          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-amber-500 transition-colors">
            <span className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center text-xs">💬</span>
            <span>Africa's Talking SMS Gateway</span>
          </div>

          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-electric-500 transition-colors">
            <span className="w-6 h-6 rounded-lg bg-electric-500 text-white flex items-center justify-center text-xs">📄</span>
            <span>OpenPDF Official A4 & PWA Invoices</span>
          </div>

          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-emerald-500 transition-colors">
            <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-xs">🛡️</span>
            <span>Supabase PostgreSQL Tenant RLS</span>
          </div>

          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-[#15151B] transition-colors">
            <span className="w-6 h-6 rounded-lg bg-[#15151B] text-white flex items-center justify-center text-xs">🔒</span>
            <span>OWASP Top-10 Hardened Architecture</span>
          </div>

          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-electric-500 transition-colors">
            <span className="w-6 h-6 rounded-lg bg-electric-500/10 text-electric-600 flex items-center justify-center text-xs font-bold">አማ</span>
            <span>Bilingual Amharic & English PWA</span>
          </div>

          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-emerald-500 transition-colors">
            <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center text-xs font-bold">📅</span>
            <span>Ethiopian Calendar (2017 E.C.) Native</span>
          </div>
        </InfiniteMarquee>

        {/* Row 2: Rightward Gliding Marquee */}
        <InfiniteMarquee direction="right" speed={34}>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>Addis Ababa • Oromia • Amhara • Sidama • Tigray • Somali</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>100% Tenant Isolation (school_id Foreign Keys)</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>Julian Day Number (JDN) Leap Year Engine</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>Automatic Sibling Discount Calculations (10% 2nd child)</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>Bank Transfer Slip Review & Approval Queue</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>5% Configurable Monthly Late Fee Calculations</span>
          </div>
        </InfiniteMarquee>
      </section>

      {/* ==================================================================== */}
      {/* 5. INTERACTIVE MULTI-PERSONA PRODUCT EXPLORER                       */}
      {/* ==================================================================== */}
      <section id="platform" className="py-20 lg:py-28 bg-[#F4F6F8] border-b border-[#E1E7EC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14 space-y-4">
            <RevealOnScroll direction="down">
              <Badge variant="info" size="md">
                {isAmharic ? 'የስርዓቱ በይነገጽ ዳሰሳ' : 'INTERACTIVE PRODUCT SANDBOX'}
              </Badge>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#15151B] tracking-tight">
                {isAmharic
                  ? 'ለሁሉም የትምህርት ቤት ባለድርሻ አካላት የተዘጋጀ'
                  : 'Tailored for Directors, Cashiers, and Parents.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-base text-[#4B4B53] leading-relaxed">
                {isAmharic
                  ? 'ከታች ያሉትን ሚናዎች በመምረጥ ስርዓቱ ለእያንዳንዱ ተጠቃሚ እንዴት እንደሚሰራ በተግባር ይመልከቱ።'
                  : 'Click between the three personas below to explore the custom workspace engineered for each role in the school financial lifecycle.'}
              </p>
            </RevealOnScroll>

            {/* Persona Switcher Tabs */}
            <div className="pt-4 flex justify-center">
              <div className="inline-flex p-1.5 rounded-full bg-[#ECEBF3] border border-[#E1E7EC] max-w-xl w-full">
                <button
                  type="button"
                  onClick={() => setActivePersona('director')}
                  className={`flex-1 py-2.5 px-3 rounded-full text-xs sm:text-sm font-bold transition-all ${
                    activePersona === 'director'
                      ? 'bg-[#46319B] text-white shadow-md'
                      : 'text-[#4B4B53] hover:text-[#15151B]'
                  }`}
                >
                  🏫 {isAmharic ? 'የትምህርት ቤት ዳይሬክተር' : 'Director & Owner'}
                </button>
                <button
                  type="button"
                  onClick={() => setActivePersona('cashier')}
                  className={`flex-1 py-2.5 px-3 rounded-full text-xs sm:text-sm font-bold transition-all ${
                    activePersona === 'cashier'
                      ? 'bg-[#46319B] text-white shadow-md'
                      : 'text-[#4B4B53] hover:text-[#15151B]'
                  }`}
                >
                  💼 {isAmharic ? 'ሂሳብ ሹም / ካሸር' : 'Cashier & Accountant'}
                </button>
                <button
                  type="button"
                  onClick={() => setActivePersona('parent')}
                  className={`flex-1 py-2.5 px-3 rounded-full text-xs sm:text-sm font-bold transition-all ${
                    activePersona === 'parent'
                      ? 'bg-[#46319B] text-white shadow-md'
                      : 'text-[#4B4B53] hover:text-[#15151B]'
                  }`}
                >
                  📱 {isAmharic ? 'የወላጅ ፖርታል (PWA)' : 'Parent Mobile Wallet'}
                </button>
              </div>
            </div>
          </div>

          {/* Persona Interactive Mockup Card */}
          <div className="max-w-5xl mx-auto">
            <InteractiveTiltCard maxTilt={3}>
              <div className="bg-white text-[#15151B] rounded-3xl p-6 sm:p-10 shadow-[0_12px_40px_rgba(21,21,27,0.06)] border border-[#E1E7EC]">
                {activePersona === 'director' && (
                  <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E1E7EC] pb-4">
                      <div>
                        <span className="text-xs font-bold text-[#46319B] uppercase tracking-wider">Executive Dashboard</span>
                        <h3 className="text-xl font-bold text-[#15151B] mt-1">12-Month Ethiopian Collection Progression</h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <button className="px-3 py-1.5 rounded-lg bg-[#F3F2F9] border border-[#E1E7EC] text-xs font-semibold text-[#15151B] hover:bg-[#E7E4F1]">
                          📊 Export Excel (POI)
                        </button>
                        <button className="px-3 py-1.5 rounded-lg bg-[#46319B] hover:bg-[#382580] text-white text-xs font-bold shadow-xs">
                          📄 Download PDF Report
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div className="bg-[#F3F2F9] p-4 rounded-2xl border border-[#E1E7EC]">
                        <p className="text-[11px] text-[#5C6F84] font-semibold uppercase">YTD Collection</p>
                        <p className="text-xl font-extrabold text-[#15151B] fintech-num mt-1">ETB 3,840,000</p>
                        <span className="text-[10px] text-[#059669] font-bold">↑ 22% vs 2016 E.C.</span>
                      </div>
                      <div className="bg-[#F3F2F9] p-4 rounded-2xl border border-[#E1E7EC]">
                        <p className="text-[11px] text-[#5C6F84] font-semibold uppercase">Outstanding</p>
                        <p className="text-xl font-extrabold text-[#FF4800] fintech-num mt-1">ETB 142,500</p>
                        <span className="text-[10px] text-[#5C6F84]">18 Unpaid Students</span>
                      </div>
                      <div className="bg-[#F3F2F9] p-4 rounded-2xl border border-[#E1E7EC]">
                        <p className="text-[11px] text-[#5C6F84] font-semibold uppercase">Enrolled Capacity</p>
                        <p className="text-xl font-extrabold text-[#46319B] fintech-num mt-1">1,240</p>
                        <span className="text-[10px] text-[#059669]">98% Active Roster</span>
                      </div>
                      <div className="bg-[#F3F2F9] p-4 rounded-2xl border border-[#E1E7EC]">
                        <p className="text-[11px] text-[#5C6F84] font-semibold uppercase">SaaS License</p>
                        <p className="text-xl font-extrabold text-[#059669] fintech-num mt-1">ACTIVE</p>
                        <span className="text-[10px] text-[#5C6F84]">Flat ETB 1,500/mo</span>
                      </div>
                    </div>

                    {/* Simulated 12-Month Bar Chart */}
                    <div className="bg-[#F3F2F9] p-5 rounded-2xl border border-[#E1E7EC] space-y-3">
                      <div className="flex justify-between items-center text-xs font-semibold text-[#15151B]">
                        <span>Academic Year Collections (መስከረም – ጳጉሜን)</span>
                        <span className="text-[#059669] font-mono font-bold">94.8% Average Efficiency</span>
                      </div>
                      <div className="h-28 flex items-end gap-2 sm:gap-3 pt-4">
                        {[55, 68, 79, 82, 88, 92, 94, 95, 96, 98, 92, 85].map((val, idx) => (
                          <div key={idx} className="flex-1 flex flex-col items-center gap-1 group/col">
                            <div
                              className="w-full bg-gradient-to-t from-[#46319B] to-[#20DC86] rounded-t-md transition-all duration-500 group-hover/col:from-[#382580] group-hover/col:to-[#FF4800]"
                              style={{ height: `${val}%` }}
                            />
                            <span className="text-[9px] text-[#5C6F84] font-mono font-bold">M{idx + 1}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activePersona === 'cashier' && (
                  <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E1E7EC] pb-4">
                      <div>
                        <span className="text-xs font-bold text-[#059669] uppercase tracking-wider">Cashier & Teller Desk</span>
                        <h3 className="text-xl font-bold text-[#15151B] mt-1">10-Second Cash Payment Recording & Slip Queue</h3>
                      </div>
                      <Badge variant="success" size="sm">Duplicate-Proof Active</Badge>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2 bg-[#F3F2F9] p-5 rounded-2xl border border-[#E1E7EC] space-y-4">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-[#15151B] uppercase">Quick Record Payment</span>
                          <span className="text-xs text-[#46319B] font-mono font-bold">Search: 0911000003</span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="bg-white p-3 rounded-xl border border-[#E1E7EC] shadow-xs">
                            <p className="text-[#5C6F84] text-[10px]">Student Name</p>
                            <p className="font-bold text-[#15151B] mt-0.5">Abebe Kebede (Grade 8)</p>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-[#E1E7EC] shadow-xs">
                            <p className="text-[#5C6F84] text-[10px]">Sibling Discount</p>
                            <p className="font-bold text-[#059669] mt-0.5">10% Applied (2nd Child)</p>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-[#E1E7EC] shadow-xs">
                            <p className="text-[#5C6F84] text-[10px]">Base Tuition Due</p>
                            <p className="font-bold text-[#15151B] fintech-num mt-0.5">ETB 1,200.00</p>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-[#E1E7EC] shadow-xs">
                            <p className="text-[#5C6F84] text-[10px]">Late Fee Penalty</p>
                            <p className="font-bold text-[#878787] fintech-num mt-0.5">ETB 0.00 (On-Time)</p>
                          </div>
                        </div>
                        <button className="w-full py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold text-xs shadow-md transition-all">
                          ✓ Issue Official SP- Receipt & Dispatch SMS
                        </button>
                      </div>

                      <div className="bg-[#F3F2F9] p-5 rounded-2xl border border-[#E1E7EC] space-y-3">
                        <span className="text-xs font-bold text-[#FF4800] uppercase flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[#FF4800]"></span>
                          Pending Slip Queue
                        </span>
                        <div className="space-y-2 text-xs">
                          <div className="p-2.5 rounded-xl bg-white border border-[#E1E7EC] shadow-xs">
                            <p className="font-bold text-[#15151B]">Bank Transfer #CBE-9842</p>
                            <p className="text-[10px] text-[#5C6F84]">Parent: Kebede T. • ETB 1,200</p>
                            <div className="flex gap-2 mt-2">
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-[#059669] text-[10px] font-bold">Approve</span>
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">Reject</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activePersona === 'parent' && (
                  <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E1E7EC] pb-4">
                      <div>
                        <span className="text-xs font-bold text-[#46319B] uppercase tracking-wider">Parent Mobile Experience</span>
                        <h3 className="text-xl font-bold text-[#15151B] mt-1">Bilingual Mobile-First Progressive Web App (PWA)</h3>
                      </div>
                      <span className="text-xs font-mono bg-[#F3F2F9] border border-[#CBBEFF] px-3 py-1 rounded-full text-[#46319B] font-bold">
                        Language: አማርኛ (Amharic)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                      <div className="space-y-4">
                        <h4 className="text-lg font-bold text-[#15151B]">Zero App Downloads. 1-Tap Telebirr Payment.</h4>
                        <p className="text-[#4B4B53] text-xs sm:text-sm leading-relaxed">
                          Parents receive an automated SMS with a secure link. They log in with their phone number and 4-digit PIN, see their children's exact fee balance, and checkout via Telebirr SuperApp or USSD without ever stepping into a bank branch.
                        </p>
                        <div className="flex flex-wrap gap-2 text-xs">
                          <span className="px-3 py-1 rounded-full bg-[#F3F2F9] text-[#15151B] border border-[#E1E7EC]">✓ 4-Digit Secure PIN</span>
                          <span className="px-3 py-1 rounded-full bg-[#F3F2F9] text-[#15151B] border border-[#E1E7EC]">✓ Instant Official SP- PDF</span>
                          <span className="px-3 py-1 rounded-full bg-[#F3F2F9] text-[#15151B] border border-[#E1E7EC]">✓ English & Amharic</span>
                        </div>
                      </div>

                      {/* Mobile Wallet UI Container */}
                      <div className="bg-white p-5 rounded-3xl border-4 border-[#15151B] max-w-xs mx-auto w-full space-y-3.5 shadow-xl">
                        <div className="flex justify-between items-center text-xs border-b border-[#E1E7EC] pb-2">
                          <span className="font-bold text-[#15151B]">ስኩልፔይ • ወላጅ</span>
                          <span className="text-[10px] text-[#059669] font-mono font-bold">መስከረም 2017</span>
                        </div>
                        <div className="bg-[#F3F2F9] p-3 rounded-2xl border border-[#E1E7EC]">
                          <p className="text-[10px] text-[#5C6F84] uppercase">የሚከፈል ቀሪ ሂሳብ (Total Due)</p>
                          <p className="text-lg font-extrabold text-[#FF4800] fintech-num mt-0.5">ETB 1,200.00</p>
                          <p className="text-[10px] text-[#5C6F84] mt-1">አበበ ከበደ • 8ኛ ክፍል</p>
                        </div>
                        <div className="space-y-2">
                          <button className="w-full py-2.5 rounded-xl bg-telebirr text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs">
                            <span className="font-mono">tb</span> በቴሌብር ይክፈሉ (Pay Telebirr)
                          </button>
                          <button className="w-full py-2.5 rounded-xl bg-cbe text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs">
                            <span>CBE</span> በሲቢኢ ብር ይክፈሉ (Pay CBE)
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </InteractiveTiltCard>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 6. INTERACTIVE LIVE PAYMENT & WEBHOOK SIMULATOR                      */}
      {/* ==================================================================== */}
      <section id="demo" className="py-20 lg:py-28 bg-pearl border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14 space-y-4">
            <RevealOnScroll direction="down">
              <Badge variant="warning" size="md">
                {isAmharic ? 'የቀጥታ ክፍያ አስመሳይ' : 'LIVE SETTLEMENT SIMULATOR'}
              </Badge>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#15151B] tracking-tight">
                {isAmharic
                  ? 'የክፍያ ሂደቱን በእውነተኛ ጊዜ ይሞክሩ'
                  : 'Simulate a Live Tuition Payment & Webhook in 1.2 Seconds.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-base text-slate-600 leading-relaxed">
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
                className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 border transition-all ${
                  simRail === 'telebirr'
                    ? 'bg-telebirr text-white border-telebirr shadow-md scale-105'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                }`}
              >
                <span className="w-5 h-5 rounded bg-white text-telebirr font-bold text-[10px] flex items-center justify-center">tb</span>
                Telebirr Instant Checkout
              </button>

              <button
                type="button"
                onClick={() => {
                  setSimRail('cbe');
                  resetSimulation();
                }}
                className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 border transition-all ${
                  simRail === 'cbe'
                    ? 'bg-cbe text-white border-cbe shadow-md scale-105'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                }`}
              >
                <span className="w-5 h-5 rounded bg-white text-cbe font-bold text-[10px] flex items-center justify-center">CBE</span>
                Commercial Bank of Ethiopia
              </button>

              <button
                type="button"
                onClick={() => {
                  setSimRail('cash');
                  resetSimulation();
                }}
                className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 border transition-all ${
                  simRail === 'cash'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-md scale-105'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                }`}
              >
                <span>💵</span> Walk-In Cash Desk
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
                    <span className="text-xs font-bold text-[#46319B] uppercase tracking-wider">Real-Time State Machine</span>
                    <h3 className="text-lg font-bold text-[#15151B] mt-0.5">
                      Target: Abebe Kebede • Grade 8 Tuition (ETB 1,200.00)
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="orange"
                      size="md"
                      onClick={runSimulation}
                      loading={isSimulating}
                      className="font-bold shadow-btn-orange rounded-full"
                    >
                      {simStep === 0 ? '▶ Run Live Simulation' : isSimulating ? 'Processing...' : '↻ Re-Run Simulation'}
                    </Button>
                    {simStep > 0 && (
                      <button
                        onClick={resetSimulation}
                        className="px-3 py-2 rounded-xl bg-[#F3F2F9] text-slate-700 hover:bg-[#E1E7EC] text-xs font-semibold"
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
                        : 'bg-[#F4F6F8] border-[#E1E7EC] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-mono text-slate-400">0.0s</span>
                      {simStep >= 1 && <span className="text-[#15C474] font-bold">✓ Initiated</span>}
                    </div>
                    <p className="font-bold text-[#15151B] text-xs">Parent Checkout</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {simRail === 'telebirr' ? 'Telebirr H5 URL loaded' : simRail === 'cbe' ? 'CBE Birr API invoke' : 'Cashier enter phone'}
                    </p>
                  </div>

                  {/* Step 2 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all duration-300 ${
                      simStep >= 2
                        ? 'bg-[#F3F2F9] border-[#46319B] ring-2 ring-[#46319B]/20 shadow-md'
                        : 'bg-[#F4F6F8] border-[#E1E7EC] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-mono text-slate-400">0.4s</span>
                      {simStep >= 2 && <span className="text-[#15C474] font-bold">✓ Verified</span>}
                    </div>
                    <p className="font-bold text-[#15151B] text-xs">Webhook Signature</p>
                    <p className="text-[11px] text-slate-500 mt-1">SHA-256 validated & lock acquired</p>
                  </div>

                  {/* Step 3 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all duration-300 ${
                      simStep >= 3
                        ? 'bg-[#F3F2F9] border-[#46319B] ring-2 ring-[#46319B]/20 shadow-md'
                        : 'bg-[#F4F6F8] border-[#E1E7EC] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-mono text-slate-400">0.7s</span>
                      {simStep >= 3 && <span className="text-[#15C474] font-bold">✓ Generated</span>}
                    </div>
                    <p className="font-bold text-[#15151B] text-xs">PDF Tax Receipt</p>
                    <p className="text-[11px] text-slate-500 mt-1">SP-2017-004812 created & ledger applied</p>
                  </div>

                  {/* Step 4 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all duration-300 ${
                      simStep >= 4
                        ? 'bg-[#E8FBF2] border-[#20DC86] ring-2 ring-[#20DC86]/30 shadow-md'
                        : 'bg-[#F4F6F8] border-[#E1E7EC] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-mono text-slate-400">1.1s</span>
                      {simStep >= 4 && <span className="text-[#15C474] font-bold">✓ Delivered</span>}
                    </div>
                    <p className="font-bold text-[#15151B] text-xs">SMS Dispatch</p>
                    <p className="text-[11px] text-slate-500 mt-1">Sent to parent phone +251 911 *** 003</p>
                  </div>
                </div>

                {/* Simulated Digital Receipt Output (Reveals on Step 4) */}
                {simStep === 4 && (
                  <div className="bg-[#F8F7FC] text-[#15151B] rounded-2xl p-5 shadow-lg border border-[#E1E7EC] animate-in fade-in slide-in-from-bottom-3 duration-400 space-y-4">
                    <div className="flex items-center justify-between border-b border-[#E1E7EC] pb-3">
                      <div className="flex items-center gap-2">
                        <SchoolPayLogo variant="dark" size="sm" />
                        <span className="text-xs font-bold text-slate-500">Official Digital Tax Receipt</span>
                      </div>
                      <Badge variant="success" size="sm">
                        SETTLED & CLEARED
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <p className="text-slate-400 text-[10px]">Student</p>
                        <p className="font-bold text-slate-900">Abebe Kebede</p>
                      </div>
                      <div>
                        <p className="text-slate-400 text-[10px]">Billing Month</p>
                        <p className="font-bold text-slate-900">መስከረም 2017 E.C.</p>
                      </div>
                      <div>
                        <p className="text-slate-400 text-[10px]">Payment Method</p>
                        <p className="font-bold text-slate-900 capitalize">{simRail}</p>
                      </div>
                      <div>
                        <p className="text-slate-400 text-[10px]">Total Paid</p>
                        <p className="font-bold text-emerald-600 fintech-num text-sm">ETB 1,200.00</p>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-600 flex items-center justify-between">
                      <span>Ref: SP-2017-004812</span>
                      <span className="text-emerald-600 font-bold">SHA-256 Webhook Hash: e8a4...291f</span>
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
      <section id="roi-calculator" className="py-20 lg:py-28 bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14 space-y-4">
            <RevealOnScroll direction="down">
              <Badge variant="success" size="md">
                {isAmharic ? 'የትምህርት ቤት የገንዘብ ቁጠባ ማስያ' : 'FINANCIAL ROI CALCULATOR'}
              </Badge>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#15151B] tracking-tight">
                {isAmharic
                  ? 'ስኩልፔይን በመጠቀም ምን ያህል ጊዜ እና ገንዘብ እንደሚቆጥቡ ያሰሉ'
                  : 'Calculate How Much Revenue & Time Your School Recovers.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-base text-slate-600 leading-relaxed">
                {isAmharic
                  ? 'የተማሪዎችን ቁጥር እና አማካይ የወር ክፍያ በማንቀሳቀስ፣ አውቶማቲክ የአጭር መልእክት እና የቴሌብር ክፍያ የሚጨምረውን ገቢ ይመልከቱ።'
                  : 'Adjust your student enrollment and average monthly tuition below to calculate monthly cash flow acceleration, cashier hours saved, and your platform cost ratio.'}
              </p>
            </RevealOnScroll>
          </div>

          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Sliders Column (Col Span 6) */}
            <div className="lg:col-span-6 space-y-8 bg-[#F4F6F8] p-6 sm:p-8 rounded-3xl border border-[#E1E7EC]">
              {/* Slider 1: Enrolled Students */}
              <div className="space-y-3">
                <div className="flex justify-between items-baseline">
                  <label className="text-sm font-bold text-[#15151B]">Enrolled Students</label>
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
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>100 Students</span>
                  <span>1,200</span>
                  <span>2,500 Students</span>
                </div>
              </div>

              {/* Slider 2: Average Monthly Tuition */}
              <div className="space-y-3">
                <div className="flex justify-between items-baseline">
                  <label className="text-sm font-bold text-[#15151B]">Average Monthly Tuition</label>
                  <span className="text-lg font-bold text-[#FF4800] fintech-num">ETB {calcTuition.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min="500"
                  max="5000"
                  step="100"
                  value={calcTuition}
                  onChange={(e) => setCalcTuition(Number(e.target.value))}
                  className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#FF4800]"
                />
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>ETB 500 / mo</span>
                  <span>ETB 2,500</span>
                  <span>ETB 5,000 / mo</span>
                </div>
              </div>
            </div>

            {/* Calculated Output Cards (Col Span 6) */}
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-[#15151B] text-white p-6 rounded-3xl border border-[#252526] shadow-xl space-y-4">
                <div className="flex justify-between items-center border-b border-[#252526] pb-3">
                  <span className="text-xs text-slate-400 uppercase font-semibold">Monthly Managed Fee Volume</span>
                  <span className="text-xs text-[#20DC86] font-bold">100% Retained</span>
                </div>
                <p className="text-3xl sm:text-4xl font-extrabold text-white fintech-num">
                  ETB {monthlyVolume.toLocaleString()}.00
                </p>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="bg-[#252526] p-3.5 rounded-2xl border border-[#38383F]">
                    <p className="text-[10px] text-slate-400 uppercase font-semibold">+18% On-Time Cash Boost</p>
                    <p className="text-lg font-bold text-[#20DC86] fintech-num mt-1">+ ETB {cashBoost.toLocaleString()}</p>
                    <p className="text-[9px] text-slate-400 mt-0.5">Recovered from late defaults</p>
                  </div>

                  <div className="bg-[#252526] p-3.5 rounded-2xl border border-[#38383F]">
                    <p className="text-[10px] text-slate-400 uppercase font-semibold">Admin Hours Saved</p>
                    <p className="text-lg font-bold text-[#FF4800] fintech-num mt-1">~{hoursSaved} hrs / mo</p>
                    <p className="text-[9px] text-slate-400 mt-0.5">Eliminates manual paper receipts</p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#111116] border border-[#252526] flex items-center justify-between text-xs">
                  <span>SchoolPay Flat License:</span>
                  <span className="font-bold text-[#20DC86] font-mono">
                    ETB 1,500/mo (Only {costRatio}% of monthly volume)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 8. 12-COLUMN BENTO FEATURE GRID                                      */}
      {/* ==================================================================== */}
      <section id="features" className="py-20 lg:py-28 bg-pearl border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <RevealOnScroll direction="down">
              <Badge variant="info" size="md">
                {isAmharic ? 'የተሟላ የክፍያ ስነ-ምህዳር' : 'COMPLETE FINTECH ECOSYSTEM'}
              </Badge>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#15151B] tracking-tight">
                {isAmharic
                  ? 'ለትምህርት ቤቶች እና ለወላጆች የተነደፉ ኃያላን መሳሪያዎች'
                  : 'Engineered for School Directors, Treasurers, and Parents.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-base text-slate-600 leading-relaxed">
                {isAmharic
                  ? 'ከክፍያ መርሃ ግብር እስከ ደረሰኝ ማመንጨት፣ እያንዳንዱ ተግባር በዘመናዊ FinTech ቴክኖሎጂ የታገዘ ነው።'
                  : 'Eliminate cash mishandling, physical bank queues, and tedious Excel reconciliations with a modern automated platform.'}
              </p>
            </RevealOnScroll>
          </div>

          {/* Bento Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Bento Card 1: Real-Time Multi-Tenant Ledger (Col Span 7) */}
            <div className="lg:col-span-7">
              <RevealOnScroll direction="up" delay={0}>
                <InteractiveTiltCard maxTilt={4} className="h-full">
                  <Card
                    variant="bento"
                    padding="lg"
                    className="h-full flex flex-col justify-between border-slate-200/90 shadow-subtle hover:shadow-card-hover transition-all"
                  >
                    <div className="space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#F3F2F9] border border-[#E1E7EC] flex items-center justify-center text-[#46319B] text-2xl">
                        📊
                      </div>
                      <h3 className="text-2xl font-bold text-[#15151B]">
                        {isAmharic ? 'የእውነተኛ ጊዜ የገንዘብ ሪፖርት እና ትንታኔ' : 'Real-Time Multi-Tenant Ledger & Analytics'}
                      </h3>
                      <p className="text-slate-600 text-sm leading-relaxed max-w-xl">
                        {isAmharic
                          ? 'ክፍያዎች በገቡ በሰከንዶች ውስጥ በዳሽቦርድ ላይ ይታያሉ። የዳይሬክተር ሪፖርቶችን በ Excel እና PDF በአንድ ጠቅታ ያውርዱ።'
                          : 'Watch collections update live with zero N+1 database bottlenecks. Instant director-level financial summaries, grade-by-grade fee tracking, and one-click Excel and PDF export.'}
                      </p>
                    </div>

                    {/* Animated Growing Bar Chart */}
                    <div className="mt-8 bg-[#F4F6F8] border border-[#E1E7EC] rounded-2xl p-4 space-y-3">
                      <div className="flex justify-between items-center text-xs font-semibold text-slate-700">
                        <span>Monthly Collection Trend (Meskerem – Ginbot)</span>
                        <span className="text-[#15C474] font-bold fintech-num">ETB 1,840,000 Total</span>
                      </div>
                      <div className="h-20 flex items-end gap-2 pt-2">
                        {[45, 62, 78, 55, 89, 94, 98].map((val, idx) => (
                          <div key={idx} className="flex-1 flex flex-col items-center gap-1 group/bar">
                            <div
                              className="w-full bg-gradient-to-t from-[#46319B] to-[#715CC6] rounded-t-md transition-all duration-700 group-hover/bar:from-[#382580] group-hover/bar:to-[#5C42B3]"
                              style={{ height: `${val}%` }}
                            ></div>
                            <span className="text-[10px] text-slate-400 font-mono">M{idx + 1}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                </InteractiveTiltCard>
              </RevealOnScroll>
            </div>

            {/* Bento Card 2: Bilingual Mobile-First Parent PWA (Col Span 5) */}
            <div className="lg:col-span-5">
              <RevealOnScroll direction="up" delay={120}>
                <InteractiveTiltCard maxTilt={4} className="h-full">
                  <Card
                    variant="bento"
                    padding="lg"
                    className="h-full flex flex-col justify-between border-slate-200/90 shadow-subtle hover:shadow-card-hover transition-all"
                  >
                    <div className="space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#FFF0EB] border border-[#FFD5C5] flex items-center justify-center text-[#FF4800] text-2xl">
                        📱
                      </div>
                      <h3 className="text-2xl font-bold text-[#15151B]">
                        {isAmharic ? 'ለሁለት ቋንቋ ዝግጁ የሆነ የወላጅ መተግበሪያ' : 'Bilingual Mobile-First Parent PWA'}
                      </h3>
                      <p className="text-slate-600 text-sm leading-relaxed">
                        {isAmharic
                          ? 'ወላጆች ያለ ምንም መተግበሪያ ማውረድ፣ በስልካቸው ብሮውዘር በ4-አሃዝ ፒን ኮድ ገብተው በቴሌብር ይከፍላሉ።'
                          : 'Instant access via web or installable Progressive Web App (PWA). Full support for Amharic (አማ) and English, 4-digit secure PIN authentication, and 1-tap digital receipt downloads.'}
                      </p>
                    </div>

                    {/* Live Flipping Bilingual Badge */}
                    <div className="mt-8 bg-[#F4F6F8] border border-[#E1E7EC] rounded-2xl p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#FFF0EB] flex items-center justify-center text-[#FF4800] font-bold text-sm">
                          {bilingualFlip === 0 ? 'EN' : 'አማ'}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">
                            {bilingualFlip === 0 ? 'English Interface' : 'የአማርኛ በይነገጽ'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {bilingualFlip === 0 ? 'Full localization & tabular numbers' : 'በግዕዝ እና በላቲን ፊደላት የተመቻቸ'}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#E8FBF2] text-[#15C474] border border-[#B9F5D6]">
                        {bilingualFlip === 0 ? 'PAID ✓' : 'ተከፍሏል ✓'}
                      </span>
                    </div>
                  </Card>
                </InteractiveTiltCard>
              </RevealOnScroll>
            </div>

            {/* Bento Card 3: Automated SMS Reminders (Col Span 5) */}
            <div className="lg:col-span-5">
              <RevealOnScroll direction="up" delay={200}>
                <InteractiveTiltCard maxTilt={4} className="h-full">
                  <Card
                    variant="bento"
                    padding="lg"
                    className="h-full flex flex-col justify-between border-slate-200/90 shadow-subtle hover:shadow-card-hover transition-all"
                  >
                    <div className="space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 text-2xl">
                        💬
                      </div>
                      <h3 className="text-2xl font-bold text-[#15151B]">
                        {isAmharic ? 'አውቶማቲክ የአጭር የጽሑፍ ማሳሰቢያዎች' : 'Automated SMS Reminders & Alerts'}
                      </h3>
                      <p className="text-slate-600 text-sm leading-relaxed">
                        {isAmharic
                          ? 'የመክፈያ ቀን ከመድረሱ በፊት እና ክፍያው ሲጠናቀቅ ለወላጆች በራስ-ሰር ኤስኤምኤስ (SMS) ይላካል።'
                          : "Intelligent pre-due and overdue reminder dispatch powered by Africa's Talking. Skips parents who have already paid to avoid duplicate or embarrassing notifications."}
                      </p>
                    </div>

                    {/* Animated SMS Bubble Dispatch */}
                    <div className="mt-8 bg-[#F4F6F8] border border-[#E1E7EC] rounded-2xl p-4 space-y-2 relative overflow-hidden">
                      <div className="flex items-center justify-between">
                        <Badge variant="warning" size="sm">
                          SMS Dispatch Stream
                        </Badge>
                        <span className="text-[10px] text-[#15C474] font-bold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#15C474] animate-ping"></span>
                          Delivered 99.8%
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 font-mono bg-white p-2.5 rounded-xl border border-[#E1E7EC] shadow-xs">
                        "SchoolPay: Abebe Kebede's Grade 8 fee of ETB 1,200.00 is due on 20/02/2017 E.C. Pay via Telebirr or CBE."
                      </p>
                    </div>
                  </Card>
                </InteractiveTiltCard>
              </RevealOnScroll>
            </div>

            {/* Bento Card 4: Custom School Branding & Instant CSV Onboarding (Col Span 7) */}
            <div className="lg:col-span-7">
              <RevealOnScroll direction="up" delay={280}>
                <InteractiveTiltCard maxTilt={4} className="h-full">
                  <Card
                    variant="bento"
                    padding="lg"
                    className="h-full flex flex-col justify-between border-slate-200/90 shadow-subtle hover:shadow-card-hover transition-all"
                  >
                    <div className="space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#F3F2F9] border border-[#E1E7EC] flex items-center justify-center text-[#46319B] text-2xl">
                        🎨
                      </div>
                      <h3 className="text-2xl font-bold text-[#15151B]">
                        {isAmharic ? 'የትምህርት ቤት ብራንዲንግ እና የCSV ተማሪዎች ማስገቢያ' : 'Custom School Branding & Instant CSV Onboarding'}
                      </h3>
                      <p className="text-slate-600 text-sm leading-relaxed max-w-xl">
                        {isAmharic
                          ? 'የትምህርት ቤትዎን አርማ እና የቀለም መለያ በደረሰኞች ላይ ያድርጉ። በሺዎች የሚቆጠሩ ተማሪዎችን በደቂቃዎች ውስጥ በኤክሴል ወይም ሲኤስቪ (CSV) ያስገቡ።'
                          : 'Personalize PDF receipts with your school logo and custom brand hex palette. Onboard 1,000+ students effortlessly with robust chunked CSV upload and auto-phone linking.'}
                      </p>
                    </div>

                    {/* Interactive Brand Color Swatch Preview */}
                    <div className="mt-8 bg-[#F4F6F8] border border-[#E1E7EC] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-slate-800">Dynamic PDF Receipt Accent</p>
                        <p className="text-[11px] text-slate-500">Pick brand color to preview:</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {['#46319B', '#FF4800', '#0092F4', '#15C474', '#6C2D82'].map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setReceiptBrandColor(color)}
                            className={`w-7 h-7 rounded-full transition-transform ${
                              receiptBrandColor === color ? 'scale-125 ring-2 ring-offset-2 ring-slate-400' : 'hover:scale-110'
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                        <span
                          className="text-xs font-mono font-bold px-2.5 py-1 rounded text-white"
                          style={{ backgroundColor: receiptBrandColor }}
                        >
                          RECEIPT #SP-2017
                        </span>
                      </div>
                    </div>
                  </Card>
                </InteractiveTiltCard>
              </RevealOnScroll>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 9. ENTERPRISE SECURITY & MULTI-TENANT ARCHITECTURE VAULT            */}
      {/* ==================================================================== */}
      <section id="security-vault" className="py-20 lg:py-28 bg-[#15151B] text-white border-b border-[#252526]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <RevealOnScroll direction="down">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#20DC86]/10 border border-[#20DC86]/30 text-[#20DC86] text-xs font-semibold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-[#20DC86] animate-pulse"></span>
                INSTITUTIONAL GRADE SECURITY
              </span>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                {isAmharic
                  ? 'የኢትዮጵያ ባንኮችን ደረጃ የጠበቀ አስተማማኝ የደህንነት መዋቅር'
                  : 'Engineered with Bank-Grade Security & Strict Multi-Tenancy.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-base text-slate-400 leading-relaxed">
                {isAmharic
                  ? 'እያንዳንዱ የትምህርት ቤት መረጃ በልዩ የደህንነት ኮድ (Tenant Boundary) ተለይቶ ይጠበቃል። ማንም ያልተፈቀደለት አካል ማየት አይችልም።'
                  : 'Zero cross-school data leakage guaranteed by automated architecture tests and PostgreSQL row-level boundaries.'}
              </p>
            </RevealOnScroll>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Sec 1 */}
            <InteractiveTiltCard maxTilt={4}>
              <div className="p-6 rounded-3xl bg-[#252526] border border-[#38383F] h-full space-y-3 hover:border-[#4B4B53] transition-colors">
                <div className="w-10 h-10 rounded-xl bg-white/10 text-white flex items-center justify-center text-lg">
                  🛡️
                </div>
                <h3 className="text-lg font-bold text-white">Strict JWT Tenant Isolation</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Every API request binds `school_id` from cryptographically signed JWT tokens into a request-scoped ThreadLocal. Verified by automated ArchUnit isolation tests.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 2 */}
            <InteractiveTiltCard maxTilt={4}>
              <div className="p-6 rounded-3xl bg-[#252526] border border-[#38383F] h-full space-y-3 hover:border-[#4B4B53] transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#20DC86]/10 text-[#20DC86] flex items-center justify-center text-lg">
                  📜
                </div>
                <h3 className="text-lg font-bold text-white">Immutable Audit Logging</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Every tuition waiver, cash adjustment, or student modification writes a cryptographic before/after JSON state diff recording IP, timestamp, and admin phone.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 3 */}
            <InteractiveTiltCard maxTilt={4}>
              <div className="p-6 rounded-3xl bg-[#252526] border border-[#38383F] h-full space-y-3 hover:border-[#4B4B53] transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#FF4800]/10 text-[#FF4800] flex items-center justify-center text-lg">
                  🔒
                </div>
                <h3 className="text-lg font-bold text-white">OWASP Top-10 Hardened</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  HttpOnly 7-day refresh token cookies, Bucket4j token bucket rate limiting on authentication routes, and HTML sanitization for student notes.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 4 */}
            <InteractiveTiltCard maxTilt={4}>
              <div className="p-6 rounded-3xl bg-[#252526] border border-[#38383F] h-full space-y-3 hover:border-[#4B4B53] transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#0092F4]/10 text-[#0092F4] flex items-center justify-center text-lg">
                  ⚖️
                </div>
                <h3 className="text-lg font-bold text-white">BigDecimal Financial Precision</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Zero floating-point rounding errors. Database-enforced check constraints guarantee `amount_due = (base - discount) + late_fee` down to the exact cent.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 5 */}
            <InteractiveTiltCard maxTilt={4}>
              <div className="p-6 rounded-3xl bg-[#252526] border border-[#38383F] h-full space-y-3 hover:border-[#4B4B53] transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#46319B]/30 text-[#A896FF] flex items-center justify-center text-lg">
                  ⚡
                </div>
                <h3 className="text-lg font-bold text-white">Idempotent Webhook Locks</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  SHA-256 payload fingerprinting and database unique constraints prevent double-crediting when telebirr or CBE Birr retries identical webhooks.
                </p>
              </div>
            </InteractiveTiltCard>

            {/* Sec 6 */}
            <InteractiveTiltCard maxTilt={4}>
              <div className="p-6 rounded-3xl bg-[#252526] border border-[#38383F] h-full space-y-3 hover:border-[#4B4B53] transition-colors">
                <div className="w-10 h-10 rounded-xl bg-[#20DC86]/10 text-[#20DC86] flex items-center justify-center text-lg">
                  🇪🇹
                </div>
                <h3 className="text-lg font-bold text-white">National Bank Compliant</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Designed specifically around National Bank of Ethiopia digital payment directives and Ethiopian Ministry of Education calendar structures.
                </p>
              </div>
            </InteractiveTiltCard>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 10. INTERACTIVE FAQ ACCORDION                                        */}
      {/* ==================================================================== */}
      <section id="faq" className="py-20 lg:py-28 bg-white border-b border-slate-200/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14 space-y-4">
            <RevealOnScroll direction="down">
              <Badge variant="neutral" size="md">
                {isAmharic ? 'ተደጋግመው የሚጠየቁ ጥያቄዎች' : 'FREQUENTLY ASKED QUESTIONS'}
              </Badge>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#15151B] tracking-tight">
                {isAmharic ? 'የዳይሬክተሮች እና የሂሳብ ሹሞች ጥያቄዎች' : 'Questions from School Leaders & Treasurers.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-base text-slate-600">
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
                    className="w-full p-5 text-left flex items-center justify-between gap-4 font-bold text-sm sm:text-base text-[#15151B] focus:outline-none"
                  >
                    <span>{isAmharic ? faq.q_am : faq.q_en}</span>
                    <span
                      className={`w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 bg-electric-100 text-electric-600' : ''
                      }`}
                    >
                      ↓
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-5 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-200/50 pt-3 animate-in fade-in duration-200">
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
      {/* 11. TRANSPARENT SAAS PRICING & FINAL CTA                             */}
      {/* ==================================================================== */}
      <section id="pricing" className="py-20 lg:py-28 bg-pearl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
            <RevealOnScroll direction="down">
              <Badge variant="success" size="md">
                {isAmharic ? 'ግልጽ የዋጋ ተመን' : 'TRANSPARENT SAAS PRICING'}
              </Badge>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#15151B] tracking-tight">
                {isAmharic ? 'ቀላል፣ የወር ተመን ለሙሉ ትምህርት ቤት' : 'One Flat Rate for Your Entire School.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-base text-slate-600">
                {isAmharic
                  ? 'የተማሪ ገደብ የለም። ምንም የተደበቀ ክፍያ የለም። 30-ቀን ነጻ ይሞክሩ።'
                  : 'Unlimited students. Unlimited fee types. Zero hidden per-student commissions.'}
              </p>
            </RevealOnScroll>
          </div>

          {/* Featured Pricing Card */}
          <div className="max-w-lg mx-auto">
            <RevealOnScroll direction="scale" delay={150}>
              <InteractiveTiltCard maxTilt={4}>
                <Card
                  variant="bento"
                  padding="lg"
                  className="border-2 border-[#46319B] relative overflow-hidden shadow-floating"
                >
                  <div className="absolute top-0 right-0 bg-[#FF4800] text-white text-[11px] font-bold px-4 py-1 rounded-bl-xl tracking-wider uppercase">
                    30-Day Free Trial
                  </div>

                  <div className="space-y-6">
                    <div>
                      <h3 className="text-xl font-bold text-[#15151B]">Enterprise School License</h3>
                      <p className="text-slate-500 text-xs mt-1">Everything included. No student caps.</p>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl sm:text-5xl font-extrabold text-[#15151B] fintech-num">ETB 1,500</span>
                      <span className="text-slate-500 text-sm font-semibold">/ month</span>
                    </div>

                    <div className="space-y-3 pt-4 border-t border-[#E1E7EC] text-sm text-slate-700">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[#15C474] font-bold">✓</span>
                        <span>Direct Telebirr & CBE Birr Payment Rails</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[#15C474] font-bold">✓</span>
                        <span>Unlimited Student Accounts & Grade Structures</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[#15C474] font-bold">✓</span>
                        <span>Automated Africa's Talking SMS Reminders</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[#15C474] font-bold">✓</span>
                        <span>Custom School Logo & Crest on PDF Receipts</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[#15C474] font-bold">✓</span>
                        <span>Bilingual Amharic (አማ) and English PWA</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[#15C474] font-bold">✓</span>
                        <span>Bank Transfer Slip Review & Approval Queue</span>
                      </div>
                    </div>

                    <div className="pt-2">
                      <Button
                        variant="orange"
                        size="lg"
                        onClick={() => navigate('/register')}
                        iconArrow
                        className="w-full justify-center text-base font-bold shadow-btn-orange rounded-full"
                      >
                        {isAmharic ? 'የ30-ቀን ነጻ ሙከራ ጀምር →' : 'Start 30-Day Free Trial →'}
                      </Button>
                      <p className="text-[11px] text-center text-slate-400 mt-2">
                        No credit card required. Cancel anytime.
                      </p>
                    </div>
                  </div>
                </Card>
              </InteractiveTiltCard>
            </RevealOnScroll>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 12. ENTERPRISE FOOTER (Payoneer Obsidian #15151B)                   */}
      {/* ==================================================================== */}
      <footer className="bg-[#15151B] text-slate-400 border-t border-[#252526] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="space-y-4 md:col-span-2">
              <SchoolPayLogo variant="light" size="md" showBadge badgeText="ETHIOPIA" />
              <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                Empowering Ethiopian private schools, colleges, and academies with frictionless digital fee collections, automated reconciliations, and bilingual parent mobile wallets.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">Navigation</h4>
              <ul className="space-y-2 text-xs">
                <li><a href="#platform" className="hover:text-white transition-colors">Platform</a></li>
                <li><a href="#demo" className="hover:text-white transition-colors">Live Demo</a></li>
                <li><a href="#roi-calculator" className="hover:text-white transition-colors">ROI Calculator</a></li>
                <li><a href="#features" className="hover:text-white transition-colors">Features</a></li>
                <li><a href="#security-vault" className="hover:text-white transition-colors">Security Vault</a></li>
                <li><a href="#pricing" className="hover:text-white transition-colors">Pricing</a></li>
                <li><a href="#faq" className="hover:text-white transition-colors">FAQ</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">Access Portals</h4>
              <ul className="space-y-2 text-xs">
                <li><Link to="/login" className="hover:text-white transition-colors">School Admin Login</Link></li>
                <li><Link to="/login" className="hover:text-white transition-colors">Parent Portal (PWA)</Link></li>
                <li><Link to="/register" className="hover:text-white transition-colors">Register New School</Link></li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-[#252526] flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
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
