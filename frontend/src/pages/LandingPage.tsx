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

// Simulated Real-Time Transaction Feed for Hero Showcase
const LIVE_TRANSACTIONS = [
  {
    student: 'Abebe Kebede',
    detail: 'Grade 5 Tuition',
    amount: 'ETB 450.00',
    rail: 'Telebirr',
    railBg: 'bg-telebirr-light text-telebirr',
    time: 'Just now',
    code: 'TB-8849201',
  },
  {
    student: 'Sara Tadesse',
    detail: 'School Bus (Zone A)',
    amount: 'ETB 250.00',
    rail: 'CBE Birr',
    railBg: 'bg-cbe-light text-cbe',
    time: '1m ago',
    code: 'CBE-394018',
  },
  {
    student: 'Dawit Haile',
    detail: 'Grade 8 Tuition',
    amount: 'ETB 600.00',
    rail: 'Telebirr',
    railBg: 'bg-telebirr-light text-telebirr',
    time: '2m ago',
    code: 'TB-9912044',
  },
  {
    student: 'Bethlehem Assefa',
    detail: 'Annual Registration',
    amount: 'ETB 500.00',
    rail: 'CBE Birr',
    railBg: 'bg-cbe-light text-cbe',
    time: '3m ago',
    code: 'CBE-771829',
  },
  {
    student: 'Yonas Bekele',
    detail: 'Grade 2 Tuition',
    amount: 'ETB 400.00',
    rail: 'Telebirr',
    railBg: 'bg-telebirr-light text-telebirr',
    time: '4m ago',
    code: 'TB-5541092',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const { language } = useLanguage();
  const isAmharic = language === 'am';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // 1. Live Hero Transaction Ticker
  const [activeTxIndex, setActiveTxIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveTxIndex((prev) => (prev + 1) % LIVE_TRANSACTIONS.length);
    }, 3500);
    return () => clearInterval(timer);
  }, []);

  // 2. Interactive Auto-Advancing "How It Works" Stepper
  const [activeStep, setActiveStep] = useState(0);
  const [stepProgress, setStepProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;

    const interval = 50; // update every 50ms
    const totalDuration = 5000; // 5s per step
    const increment = (interval / totalDuration) * 100;

    const timer = setInterval(() => {
      setStepProgress((prev) => {
        if (prev >= 100) {
          setActiveStep((s) => (s + 1) % 3);
          return 0;
        }
        return prev + increment;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [isPaused]);

  // 3. Bilingual Bento Toggle Animation
  const [bilingualIndex, setBilingualIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setBilingualIndex((prev) => (prev + 1) % 2);
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  // 4. Interactive Branding Color Swatch in Bento 4
  const [selectedBrandColor, setSelectedBrandColor] = useState('#0075E1');

  // Determine dashboard redirect based on role
  const getDashboardRoute = () => {
    if (!user) return '/login';
    if (user.role === 'SUPER_ADMIN') return '/superadmin/dashboard';
    if (user.role === 'SCHOOL_ADMIN') return '/admin/dashboard';
    return '/parent/home';
  };

  const handleDashboardRedirect = () => {
    navigate(getDashboardRoute());
  };

  const activeTx = LIVE_TRANSACTIONS[activeTxIndex];

  return (
    <div className="min-h-screen bg-pearl flex flex-col selection:bg-electric-500 selection:text-white overflow-x-hidden">
      {/* 1. TOP ANNOUNCEMENT BAR */}
      <div className="bg-navy-950 text-slate-300 py-2.5 px-4 text-xs font-medium border-b border-navy-800/80 relative z-30">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <div className="flex items-center gap-2 justify-center">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span>
              {isAmharic
                ? 'ለኢትዮጵያ የግል ትምህርት ቤቶች የተዘጋጀ — በቴሌብር እና በንግድ ባንክ ፈጣን የትምህርት ክፍያ መቀበያ'
                : 'Built for Ethiopian Private Schools — Instant Telebirr & CBE Birr Fee Collection'}
            </span>
          </div>
          <Link
            to="/register"
            className="text-amber-400 hover:text-amber-300 font-semibold transition-colors flex items-center gap-1 shrink-0"
          >
            <span>{isAmharic ? 'የ30-ቀን ነጻ ሙከራ ጀምር →' : 'Start 30-Day Free Trial →'}</span>
          </Link>
        </div>
      </div>

      {/* 2. STICKY GLASS NAVBAR */}
      <header className="sticky top-0 z-50 w-full glass-navbar border-b border-slate-200/80 transition-all duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
          {/* Logo */}
          <Link to="/" className="flex items-center focus:outline-none">
            <SchoolPayLogo variant="dark" size="md" showBadge badgeText="ETHIOPIA" />
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-2">
            <a
              href="#features"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-slate-700 hover:text-electric-500 hover:bg-slate-100/70 transition-colors"
            >
              {isAmharic ? 'ባህሪያት' : 'Features'}
            </a>
            <a
              href="#how-it-works"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-slate-700 hover:text-electric-500 hover:bg-slate-100/70 transition-colors"
            >
              {isAmharic ? 'አሰራር' : 'How It Works'}
            </a>
            <a
              href="#payment-rails"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-slate-700 hover:text-electric-500 hover:bg-slate-100/70 transition-colors"
            >
              {isAmharic ? 'የክፍያ መንገዶች' : 'Payment Rails'}
            </a>
            <a
              href="#pricing"
              className="px-3.5 py-2 rounded-full text-sm font-semibold text-slate-700 hover:text-electric-500 hover:bg-slate-100/70 transition-colors"
            >
              {isAmharic ? 'ዋጋ' : 'Pricing'}
            </a>
          </nav>

          {/* Right Action Cluster */}
          <div className="hidden md:flex items-center gap-3">
            <LanguageToggle />

            {isAuthenticated ? (
              <Button
                variant="primary"
                size="md"
                onClick={handleDashboardRedirect}
                iconArrow
                className="font-semibold shadow-btn-primary"
              >
                {isAmharic ? 'ወደ ዳሽቦርድ ሂድ' : 'Go to Dashboard'}
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="md"
                  onClick={() => navigate('/login')}
                  className="font-semibold text-slate-700 hover:text-navy-900"
                >
                  {isAmharic ? 'ግባ' : 'Sign In'}
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => navigate('/register')}
                  iconArrow
                  className="font-semibold shadow-btn-primary"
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
          <div className="md:hidden bg-white/95 backdrop-blur-xl border-b border-slate-200 px-4 pt-3 pb-6 space-y-3 animate-in slide-in-from-top-2">
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-base font-semibold text-slate-800 hover:bg-slate-50"
            >
              {isAmharic ? 'ባህሪያት' : 'Features'}
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-base font-semibold text-slate-800 hover:bg-slate-50"
            >
              {isAmharic ? 'አሰራር' : 'How It Works'}
            </a>
            <a
              href="#payment-rails"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-base font-semibold text-slate-800 hover:bg-slate-50"
            >
              {isAmharic ? 'የክፍያ መንገዶች' : 'Payment Rails'}
            </a>
            <a
              href="#pricing"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg text-base font-semibold text-slate-800 hover:bg-slate-50"
            >
              {isAmharic ? 'ዋጋ' : 'Pricing'}
            </a>

            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2.5">
              {isAuthenticated ? (
                <Button variant="primary" size="lg" onClick={handleDashboardRedirect} className="w-full justify-center">
                  {isAmharic ? 'ወደ ዳሽቦርድ ሂድ →' : 'Go to Dashboard →'}
                </Button>
              ) : (
                <>
                  <Button variant="secondary" size="lg" onClick={() => navigate('/login')} className="w-full justify-center">
                    {isAmharic ? 'ግባ' : 'Sign In'}
                  </Button>
                  <Button variant="primary" size="lg" onClick={() => navigate('/register')} className="w-full justify-center">
                    {isAmharic ? 'ትምህርት ቤት መዝግብ →' : 'Register School →'}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 3. HERO SECTION (Living FinTech Aurora Mesh + Interactive 3D Showcase) */}
      <section className="relative overflow-hidden bg-hero-aurora text-white py-16 sm:py-24 lg:py-28">
        {/* 3 Drifting Animated Mesh Aurora Orbs */}
        <div className="absolute top-10 left-1/4 w-[500px] h-[500px] bg-electric-500/20 rounded-full blur-[90px] pointer-events-none animate-blob" />
        <div className="absolute top-1/3 right-10 w-[550px] h-[550px] bg-emerald-500/15 rounded-full blur-[100px] pointer-events-none animate-blob-delayed" />
        <div className="absolute -bottom-20 left-1/3 w-[600px] h-[600px] bg-amber-500/10 rounded-full blur-[110px] pointer-events-none animate-blob-slow" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            {/* Left Column: Headlines & CTA */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <RevealOnScroll direction="down" duration={600}>
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-navy-800/90 border border-electric-500/30 text-electric-100 text-xs font-semibold tracking-wide shadow-glow-blue backdrop-blur-md">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>{isAmharic ? 'የኢትዮጵያ #1 ዲጂታል የትምህርት ቤት ክፍያ መድረክ' : "ETHIOPIA'S #1 SCHOOL FEE INFRASTRUCTURE"}</span>
                </div>
              </RevealOnScroll>

              <RevealOnScroll direction="up" delay={100} duration={750}>
                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.14] text-white">
                  {isAmharic ? (
                    <>
                      የትምህርት ቤት ክፍያ አሰባሰብን <br className="hidden sm:block" />
                      <span className="text-gradient-fintech">በዘመናዊ መንገድ</span> ያከናውኑ።
                    </>
                  ) : (
                    <>
                      Modernize School Fee Collection <br className="hidden sm:block" />
                      <span className="text-gradient-fintech">Across Every Grade & Campus.</span>
                    </>
                  )}
                </h1>
              </RevealOnScroll>

              <RevealOnScroll direction="up" delay={200} duration={750}>
                <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
                  {isAmharic
                    ? 'ወላጆች በቴሌብር እና በሲቢኢ ብር በቀጥታ ይከፍላሉ። አውቶማቲክ የአጭር የጽሑፍ መልእክት (SMS) ደረሰኞች ይላካሉ፣ አስተዳዳሪዎች ደግሞ የኢትዮጵያን የትምህርት ዘመን ካላንደር የጠበቀ የሂሳብ ሪፖርት በእውነተኛ ጊዜ ያገኛሉ።'
                    : 'Automate tuition, transport, and registration collections with instant Telebirr & CBE Birr verification. Send instant SMS receipts via Africa’s Talking and track collections across the Ethiopian Academic Calendar in real time.'}
                </p>
              </RevealOnScroll>

              {/* Dual CTA Buttons */}
              <RevealOnScroll direction="up" delay={300} duration={750}>
                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
                  <Button
                    variant="gradient"
                    size="lg"
                    onClick={() => navigate('/register')}
                    iconArrow
                    className="w-full sm:w-auto text-base font-bold shadow-btn-primary hover:shadow-glow-blue"
                  >
                    {isAmharic ? 'የ30-ቀን ነጻ ሙከራ ጀምር' : 'Start 30-Day Free Trial'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => navigate('/login')}
                    className="w-full sm:w-auto text-base font-semibold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:border-white/40"
                  >
                    {isAmharic ? 'የወላጅ ፖርታል ግባ' : 'Parent Portal Login'}
                  </Button>
                </div>
              </RevealOnScroll>

              {/* Trust Micro-Metrics */}
              <RevealOnScroll direction="up" delay={400} duration={750}>
                <div className="pt-6 border-t border-navy-800/80 flex flex-wrap items-center justify-center lg:justify-start gap-y-2 gap-x-6 text-xs text-slate-400 font-medium">
                  <div className="flex items-center gap-1.5">
                    <span className="text-emerald-400 font-bold">✓</span>
                    <span>100% Tenant Isolated</span>
                  </div>
                  <div className="flex items-center gap-1.5 fintech-num">
                    <span className="text-emerald-400 font-bold">✓</span>
                    <span>SP-YYYY-XXXXXX Instant PDF Receipts</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-emerald-400 font-bold">✓</span>
                    <span>13 Ethiopian Regions Supported</span>
                  </div>
                </div>
              </RevealOnScroll>
            </div>

            {/* Right Column: Interactive 3D Tilt Card + Live Cycling Feed */}
            <div className="lg:col-span-5 relative flex justify-center">
              <RevealOnScroll direction="scale" delay={150} duration={800} className="w-full max-w-md">
                <InteractiveTiltCard
                  maxTilt={5}
                  glowColor="rgba(0, 117, 225, 0.25)"
                  className="w-full bg-navy-900/95 backdrop-blur-2xl border border-navy-700/90 rounded-3xl p-6 shadow-2xl relative z-10 space-y-5"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-navy-800 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-electric-500/20 border border-electric-500/40 flex items-center justify-center text-electric-400 font-bold text-sm">
                        SP
                      </div>
                      <div>
                        <p className="text-xs text-slate-400 font-medium">Addis International Academy</p>
                        <h4 className="text-sm font-bold text-white">Executive Collection Hub</h4>
                      </div>
                    </div>
                    <Badge variant="success" size="sm" dot>
                      2017 E.C. Active
                    </Badge>
                  </div>

                  {/* KPI Metrics with Live Animated Counters */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-navy-800/80 rounded-2xl p-3.5 border border-navy-700/60">
                      <p className="text-[11px] text-slate-400 uppercase font-semibold">Total Collected</p>
                      <p className="text-xl font-bold text-white fintech-num mt-1">
                        <AnimatedCounter value={482500} prefix="ETB " decimals={2} />
                      </p>
                      <p className="text-[10px] text-emerald-400 mt-1 flex items-center gap-1 font-medium">
                        <span>↑ 18.4%</span>
                        <span className="text-slate-400">vs last month</span>
                      </p>
                    </div>
                    <div className="bg-navy-800/80 rounded-2xl p-3.5 border border-navy-700/60">
                      <p className="text-[11px] text-slate-400 uppercase font-semibold">On-Time Rate</p>
                      <p className="text-xl font-bold text-emerald-400 fintech-num mt-1">
                        <AnimatedCounter value={94.2} suffix="%" decimals={1} />
                      </p>
                      <div className="w-full bg-navy-950 rounded-full h-1.5 mt-2.5 overflow-hidden">
                        <div className="bg-emerald-500 h-1.5 rounded-full w-[94.2%] transition-all duration-1000 ease-out"></div>
                      </div>
                    </div>
                  </div>

                  {/* LIVE REAL-TIME SETTLEMENT FEED */}
                  <div className="bg-navy-950/90 rounded-2xl p-3.5 border border-navy-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                        Live Settlement Stream
                      </span>
                      <span className="text-electric-400 font-mono text-[10px]">{activeTx.code}</span>
                    </div>

                    <div
                      key={activeTxIndex}
                      className="flex items-center justify-between p-2 rounded-xl bg-navy-900/90 border border-navy-800 text-xs animate-in fade-in slide-in-from-right-4 duration-300"
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-[10px] ${activeTx.railBg}`}>
                          {activeTx.rail === 'Telebirr' ? 'tb' : 'CBE'}
                        </span>
                        <div>
                          <p className="font-bold text-white text-xs leading-none">{activeTx.student}</p>
                          <p className="text-[10px] text-slate-400 leading-none mt-1">{activeTx.detail}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-emerald-400 fintech-num">{activeTx.amount}</p>
                        <p className="text-[9px] text-slate-500">{activeTx.time}</p>
                      </div>
                    </div>
                  </div>

                  {/* Grade Collection Breakdown */}
                  <div className="space-y-2 pt-1">
                    <div className="flex justify-between text-xs font-semibold text-slate-300">
                      <span>Grade 1 – 4 Tuition</span>
                      <span className="fintech-num text-white">98% Paid</span>
                    </div>
                    <div className="w-full bg-navy-950 rounded-full h-2 overflow-hidden">
                      <div className="bg-gradient-to-r from-electric-500 to-emerald-500 h-2 rounded-full w-[98%] transition-all duration-1000 ease-out"></div>
                    </div>

                    <div className="flex justify-between text-xs font-semibold text-slate-300 pt-1">
                      <span>Grade 5 – 8 Tuition</span>
                      <span className="fintech-num text-white">92% Paid</span>
                    </div>
                    <div className="w-full bg-navy-950 rounded-full h-2 overflow-hidden">
                      <div className="bg-gradient-to-r from-electric-500 to-amber-500 h-2 rounded-full w-[92%] transition-all duration-1000 ease-out"></div>
                    </div>
                  </div>

                  {/* Footer Status */}
                  <div className="pt-2 border-t border-navy-800 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                      Reconciliation: Auto-synced
                    </span>
                    <span className="text-electric-400 font-semibold">1,240 Students Linked</span>
                  </div>
                </InteractiveTiltCard>
              </RevealOnScroll>

              {/* Floating Card 1 (Top-Right): Telebirr Settlement */}
              <div className="absolute -top-6 -right-4 sm:-right-8 bg-white text-navy-900 rounded-2xl p-3.5 shadow-floating border border-slate-200 animate-float-slow z-20 w-56 hidden sm:block">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-6 h-6 rounded-lg bg-telebirr-light flex items-center justify-center text-telebirr text-xs font-bold">
                    tb
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-telebirr">Telebirr Instant Settlement</p>
                    <p className="text-[9px] text-slate-500">TX: TB-88349210</p>
                  </div>
                </div>
                <p className="text-xs font-semibold text-slate-800 truncate">Abebe Kebede • Grade 5</p>
                <div className="flex items-center justify-between mt-1 text-xs">
                  <span className="font-bold text-slate-900 fintech-num">ETB 450.00</span>
                  <span className="text-emerald-600 font-bold text-[10px] bg-emerald-50 px-1.5 py-0.5 rounded">
                    PAID ✓
                  </span>
                </div>
              </div>

              {/* Floating Card 2 (Bottom-Left): CBE Birr Webhook Verified */}
              <div className="absolute -bottom-6 -left-4 sm:-left-8 bg-white text-navy-900 rounded-2xl p-3.5 shadow-floating border border-slate-200 animate-float-delayed z-20 w-60 hidden sm:block">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-6 h-6 rounded-lg bg-cbe-light flex items-center justify-center text-cbe text-xs font-bold">
                    CBE
                  </span>
                  <div>
                    <p className="text-[11px] font-bold text-cbe">CBE Birr Webhook Verified</p>
                    <p className="text-[9px] text-slate-500">Auto-Matched in 42ms</p>
                  </div>
                </div>
                <p className="text-xs font-semibold text-slate-800 truncate">Sara Tadesse • Bus Fee</p>
                <div className="flex items-center justify-between mt-1 text-[11px]">
                  <span className="font-bold text-slate-900 fintech-num">ETB 150.00</span>
                  <span className="text-slate-500 text-[10px]">SMS Dispatched ✓</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. DUAL INFINITE MARQUEE TICKER (Continuous Gliding FinTech Rail Strip) */}
      <section id="payment-rails" className="bg-white border-y border-slate-200/80 py-10 space-y-4 overflow-hidden">
        <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
          {isAmharic
            ? 'የሚደገፉ የኢትዮጵያ ዲጂታል የክፍያ መንገዶች እና የደህንነት ደረጃዎች'
            : 'SUPPORTED ETHIOPIAN PAYMENT RAILS & INSTITUTIONAL STANDARDS'}
        </p>

        {/* Row 1: Leftward Gliding Marquee */}
        <InfiniteMarquee direction="left" speed={28}>
          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-telebirr transition-colors">
            <span className="w-6 h-6 rounded-lg bg-telebirr text-white flex items-center justify-center text-xs font-bold">tb</span>
            <span>Telebirr Instant Checkout</span>
          </div>

          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-cbe transition-colors">
            <span className="w-6 h-6 rounded-lg bg-cbe text-white flex items-center justify-center text-xs font-bold">CBE</span>
            <span>CBE Birr Commercial Bank API</span>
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

          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs shrink-0 shadow-xs hover:border-navy-900 transition-colors">
            <span className="w-6 h-6 rounded-lg bg-navy-900 text-white flex items-center justify-center text-xs">🔒</span>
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
            <span>100% Tenant Isolation (school_id Foreign Keys)</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>Julian Day Number (JDN) Leap Year Engine</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>Automatic Sibling Discount Calculations</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>Bank Transfer Slip Review & Verification Queue</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>5% Configurable Monthly Late Fee Calculations</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100/80 text-slate-600 font-medium text-xs shrink-0">
            <span className="text-emerald-500 font-bold">✓</span>
            <span>13 Regional States Supported in Registration</span>
          </div>
        </InfiniteMarquee>
      </section>

      {/* 5. 12-COLUMN BENTO FEATURE GRID (With 3D Hover Tilt & Micro-Kinematics) */}
      <section id="features" className="py-20 lg:py-28 bg-pearl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <RevealOnScroll direction="down">
              <Badge variant="info" size="md">
                {isAmharic ? 'የተሟላ የክፍያ ስነ-ምህዳር' : 'COMPLETE FINTECH ECOSYSTEM'}
              </Badge>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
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
                      <div className="w-12 h-12 rounded-2xl bg-electric-50 border border-electric-100 flex items-center justify-center text-electric-600 text-2xl">
                        📊
                      </div>
                      <h3 className="text-2xl font-bold text-navy-900">
                        {isAmharic ? 'የእውነተኛ ጊዜ የገንዘብ ሪፖርት እና ትንታኔ' : 'Real-Time Multi-Tenant Ledger & Analytics'}
                      </h3>
                      <p className="text-slate-600 text-sm leading-relaxed max-w-xl">
                        {isAmharic
                          ? 'ክፍያዎች በገቡ በሰከንዶች ውስጥ በዳሽቦርድ ላይ ይታያሉ። የዳይሬክተር ሪፖርቶችን በ Excel እና PDF በአንድ ጠቅታ ያውርዱ።'
                          : 'Watch collections update live with zero N+1 database bottlenecks. Instant director-level financial summaries, grade-by-grade fee tracking, and one-click Excel and PDF export.'}
                      </p>
                    </div>

                    {/* Animated Growing Bar Chart */}
                    <div className="mt-8 bg-slate-50 border border-slate-200/70 rounded-2xl p-4 space-y-3">
                      <div className="flex justify-between items-center text-xs font-semibold text-slate-700">
                        <span>Monthly Collection Trend (Meskerem – Ginbot)</span>
                        <span className="text-emerald-600 font-bold fintech-num">ETB 1,840,000 Total</span>
                      </div>
                      <div className="h-20 flex items-end gap-2 pt-2">
                        {[45, 62, 78, 55, 89, 94, 98].map((val, idx) => (
                          <div key={idx} className="flex-1 flex flex-col items-center gap-1 group/bar">
                            <div
                              className="w-full bg-gradient-to-t from-electric-500 to-emerald-400 rounded-t-md transition-all duration-700 group-hover/bar:from-electric-600 group-hover/bar:to-emerald-300"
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
                      <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 text-2xl">
                        📱
                      </div>
                      <h3 className="text-2xl font-bold text-navy-900">
                        {isAmharic ? 'ለሁለት ቋንቋ ዝግጁ የሆነ የወላጅ መተግበሪያ' : 'Bilingual Mobile-First Parent PWA'}
                      </h3>
                      <p className="text-slate-600 text-sm leading-relaxed">
                        {isAmharic
                          ? 'ወላጆች ያለ ምንም መተግበሪያ ማውረድ፣ በስልካቸው ብሮውዘር በ4-አሃዝ ፒን ኮድ ገብተው በቴሌብር ይከፍላሉ።'
                          : 'Instant access via web or installable Progressive Web App (PWA). Full support for Amharic (አማ) and English, 4-digit secure PIN authentication, and 1-tap digital receipt downloads.'}
                      </p>
                    </div>

                    {/* Live Flipping Bilingual Badge */}
                    <div className="mt-8 bg-slate-50 border border-slate-200/70 rounded-2xl p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold text-sm">
                          {bilingualIndex === 0 ? 'EN' : 'አማ'}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">
                            {bilingualIndex === 0 ? 'English Interface' : 'የአማርኛ በይነገጽ'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {bilingualIndex === 0 ? 'Full localization & tabular numbers' : 'በግዕዝ እና በላቲን ፊደላት የተመቻቸ'}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {bilingualIndex === 0 ? 'PAID ✓' : 'ተከፍሏል ✓'}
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
                      <h3 className="text-2xl font-bold text-navy-900">
                        {isAmharic ? 'አውቶማቲክ የአጭር የጽሑፍ ማሳሰቢያዎች' : 'Automated SMS Reminders & Alerts'}
                      </h3>
                      <p className="text-slate-600 text-sm leading-relaxed">
                        {isAmharic
                          ? 'የመክፈያ ቀን ከመድረሱ በፊት እና ክፍያው ሲጠናቀቅ ለወላጆች በራስ-ሰር ኤስኤምኤስ (SMS) ይላካል።'
                          : "Intelligent pre-due and overdue reminder dispatch powered by Africa's Talking. Skips parents who have already paid to avoid duplicate or embarrassing notifications."}
                      </p>
                    </div>

                    {/* Animated SMS Bubble Dispatch */}
                    <div className="mt-8 bg-slate-50 border border-slate-200/70 rounded-2xl p-4 space-y-2 relative overflow-hidden">
                      <div className="flex items-center justify-between">
                        <Badge variant="warning" size="sm">
                          SMS Dispatch Stream
                        </Badge>
                        <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                          Delivered 99.8%
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 font-mono bg-white p-2.5 rounded-xl border border-slate-200/60 shadow-xs">
                        "SchoolPay: Abebe Kebede's Grade 5 fee of ETB 450.00 is due on 20/02/2017 E.C. Pay via Telebirr or CBE."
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
                      <div className="w-12 h-12 rounded-2xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 text-2xl">
                        🎨
                      </div>
                      <h3 className="text-2xl font-bold text-navy-900">
                        {isAmharic ? 'የትምህርት ቤት ብራንዲንግ እና የCSV ተማሪዎች ማስገቢያ' : 'Custom School Branding & Instant CSV Onboarding'}
                      </h3>
                      <p className="text-slate-600 text-sm leading-relaxed max-w-xl">
                        {isAmharic
                          ? 'የትምህርት ቤትዎን አርማ እና የቀለም መለያ በደረሰኞች ላይ ያድርጉ። በሺዎች የሚቆጠሩ ተማሪዎችን በደቂቃዎች ውስጥ በኤክሴል ወይም ሲኤስቪ (CSV) ያስገቡ።'
                          : 'Personalize PDF receipts with your school logo and custom brand hex palette. Onboard 1,000+ students effortlessly with robust chunked CSV upload and auto-phone linking.'}
                      </p>
                    </div>

                    {/* Interactive Brand Color Swatch Preview */}
                    <div className="mt-8 bg-slate-50 border border-slate-200/70 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-slate-800">Dynamic PDF Receipt Accent</p>
                        <p className="text-[11px] text-slate-500">Pick brand color to preview:</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {['#0075E1', '#10B981', '#6C2D82', '#0B132B'].map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setSelectedBrandColor(color)}
                            className={`w-7 h-7 rounded-full transition-transform ${
                              selectedBrandColor === color ? 'scale-125 ring-2 ring-offset-2 ring-slate-400' : 'hover:scale-110'
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                        <span
                          className="text-xs font-mono font-bold px-2 py-0.5 rounded text-white"
                          style={{ backgroundColor: selectedBrandColor }}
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

      {/* 6. HOW IT WORKS (Interactive Auto-Advancing 3-Step Showcase) */}
      <section id="how-it-works" className="py-20 lg:py-28 bg-white border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
            <RevealOnScroll direction="down">
              <Badge variant="neutral" size="md">
                {isAmharic ? 'ቀላል አሰራር' : 'SIMPLE 3-STEP WORKFLOW'}
              </Badge>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
                {isAmharic ? 'በደቂቃዎች ውስጥ ስራ ይጀምሩ' : 'Up and Running in Less Than 10 Minutes.'}
              </h2>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={200}>
              <p className="text-base text-slate-600">
                {isAmharic
                  ? 'ምንም ውስብስብ የመሳሪያ ቅንብር አያስፈልግም። በቀጥታ በኢንተርኔት ይጀምሩ።'
                  : 'No complicated hardware or on-premise servers required. Fully cloud-hosted in minutes.'}
              </p>
            </RevealOnScroll>
          </div>

          <div
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
          >
            {/* Left 3 Steps (Col Span 5) */}
            <div className="lg:col-span-5 space-y-4">
              {/* Step 1 */}
              <div
                onClick={() => {
                  setActiveStep(0);
                  setStepProgress(0);
                }}
                className={`p-6 rounded-3xl border transition-all duration-300 cursor-pointer relative overflow-hidden ${
                  activeStep === 0
                    ? 'bg-pearl border-electric-500 shadow-card-hover scale-[1.02]'
                    : 'bg-white border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                {activeStep === 0 && (
                  <div
                    className="absolute bottom-0 left-0 h-1 bg-electric-500 transition-all duration-75"
                    style={{ width: `${stepProgress}%` }}
                  />
                )}
                <div className="flex items-start gap-4">
                  <div
                    className={`w-10 h-10 rounded-xl font-bold flex items-center justify-center shrink-0 ${
                      activeStep === 0 ? 'bg-electric-500 text-white shadow-btn-primary' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    1
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-navy-900">
                      {isAmharic ? 'ትምህርት ቤትዎን ይመዝግቡ' : 'Register & Brand Your School'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {isAmharic
                        ? 'የ30-ቀን ነጻ ሙከራ ይክፈቱ፣ አርማዎን ይስቀሉ እና የተማሪዎችን ዝርዝር በCSV ያስገቡ።'
                        : 'Self-service registration, activate 30-day trial, upload crest, and bulk import students.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 2 */}
              <div
                onClick={() => {
                  setActiveStep(1);
                  setStepProgress(0);
                }}
                className={`p-6 rounded-3xl border transition-all duration-300 cursor-pointer relative overflow-hidden ${
                  activeStep === 1
                    ? 'bg-pearl border-emerald-500 shadow-card-hover scale-[1.02]'
                    : 'bg-white border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                {activeStep === 1 && (
                  <div
                    className="absolute bottom-0 left-0 h-1 bg-emerald-500 transition-all duration-75"
                    style={{ width: `${stepProgress}%` }}
                  />
                )}
                <div className="flex items-start gap-4">
                  <div
                    className={`w-10 h-10 rounded-xl font-bold flex items-center justify-center shrink-0 ${
                      activeStep === 1 ? 'bg-emerald-500 text-white shadow-btn-primary' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    2
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-navy-900">
                      {isAmharic ? 'ክፍያዎችን ያዋቅሩ' : 'Configure Tuition & Fees'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {isAmharic
                        ? 'የወር ክፍያዎችን በክፍል ደረጃ ያስቀምጡ። ወላጆች በስልክ ቁጥራቸው በቀጥታ ይገናኛሉ።'
                        : 'Set fee schedules per grade for the Ethiopian Academic Year with sibling discounts.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div
                onClick={() => {
                  setActiveStep(2);
                  setStepProgress(0);
                }}
                className={`p-6 rounded-3xl border transition-all duration-300 cursor-pointer relative overflow-hidden ${
                  activeStep === 2
                    ? 'bg-pearl border-amber-500 shadow-card-hover scale-[1.02]'
                    : 'bg-white border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                {activeStep === 2 && (
                  <div
                    className="absolute bottom-0 left-0 h-1 bg-amber-500 transition-all duration-75"
                    style={{ width: `${stepProgress}%` }}
                  />
                )}
                <div className="flex items-start gap-4">
                  <div
                    className={`w-10 h-10 rounded-xl font-bold flex items-center justify-center shrink-0 ${
                      activeStep === 2 ? 'bg-amber-500 text-white shadow-btn-primary' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    3
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-navy-900">
                      {isAmharic ? 'በቀጥታ ይሰብስቡና ያመሳክሩ' : 'Collect & Reconcile Automatically'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {isAmharic
                        ? 'ወላጆች በቴሌብር ወይም በባንክ ይከፍላሉ፤ ይፋዊ ዲጂታል ደረሰኞች በቅጽበት ይላካሉ።'
                        : 'Parents pay with 1 tap via Telebirr or CBE Birr. Webhooks reconcile payments instantly.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Dynamic Morphing Preview Card (Col Span 7) */}
            <div className="lg:col-span-7">
              <InteractiveTiltCard maxTilt={3} className="w-full">
                <div className="bg-navy-950 text-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-navy-800 min-h-[380px] flex flex-col justify-between relative overflow-hidden">
                  {/* Subtle Aurora Blob Inside Card */}
                  <div className="absolute -top-10 -right-10 w-64 h-64 bg-electric-500/20 rounded-full blur-3xl pointer-events-none" />

                  {activeStep === 0 && (
                    <div className="space-y-5 animate-in fade-in duration-300">
                      <div className="flex items-center justify-between border-b border-navy-800 pb-3">
                        <span className="text-xs font-bold text-electric-400">STEP 1 PREVIEW: ONBOARDING</span>
                        <Badge variant="success" size="sm">Self-Service</Badge>
                      </div>
                      <div className="bg-navy-900/90 rounded-2xl p-4 border border-navy-800 space-y-3">
                        <p className="text-xs text-slate-400 uppercase font-semibold">School Information</p>
                        <p className="text-base font-bold text-white">Bole Community High School</p>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <span className="text-slate-400">Region: <strong className="text-white">Addis Ababa</strong></span>
                          <span className="text-slate-400">Calendar: <strong className="text-emerald-400">Ethiopian (E.C.)</strong></span>
                        </div>
                      </div>
                      <div className="bg-navy-900/60 rounded-xl p-3 border border-navy-800 flex items-center justify-between text-xs">
                        <span className="text-slate-300">📁 bulk_students_2017.csv (1,240 rows)</span>
                        <span className="text-emerald-400 font-bold">100% Parsed ✓</span>
                      </div>
                    </div>
                  )}

                  {activeStep === 1 && (
                    <div className="space-y-5 animate-in fade-in duration-300">
                      <div className="flex items-center justify-between border-b border-navy-800 pb-3">
                        <span className="text-xs font-bold text-emerald-400">STEP 2 PREVIEW: FEE SCHEDULES</span>
                        <Badge variant="info" size="sm">Multi-Grade</Badge>
                      </div>
                      <div className="space-y-2.5">
                        <div className="bg-navy-900 p-3 rounded-xl border border-navy-800 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-white">Grade 1 – 4 Tuition</p>
                            <p className="text-[10px] text-slate-400">Monthly • Meskerem – Sene</p>
                          </div>
                          <span className="font-bold text-white fintech-num">ETB 1,200.00 / mo</span>
                        </div>
                        <div className="bg-navy-900 p-3 rounded-xl border border-navy-800 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-white">School Bus (Addis Ketema)</p>
                            <p className="text-[10px] text-slate-400">Optional Transport Fee</p>
                          </div>
                          <span className="font-bold text-white fintech-num">ETB 450.00 / mo</span>
                        </div>
                        <div className="bg-emerald-950/60 border border-emerald-800/80 p-2.5 rounded-xl text-xs text-emerald-300 flex items-center justify-between">
                          <span>Sibling Discount (2nd+ Child)</span>
                          <strong className="font-bold">10% Automated</strong>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeStep === 2 && (
                    <div className="space-y-5 animate-in fade-in duration-300">
                      <div className="flex items-center justify-between border-b border-navy-800 pb-3">
                        <span className="text-xs font-bold text-amber-400">STEP 3 PREVIEW: INSTANT SETTLEMENT</span>
                        <Badge variant="warning" size="sm">Real-Time Webhook</Badge>
                      </div>
                      <div className="bg-navy-900 rounded-2xl p-4 border border-navy-800 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-telebirr">Telebirr Webhook Confirmation</span>
                          <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded font-mono font-bold">200 OK (38ms)</span>
                        </div>
                        <div className="flex items-baseline justify-between text-sm">
                          <span className="text-slate-300">Received from +251 91 100 0003:</span>
                          <span className="text-xl font-bold text-emerald-400 fintech-num">ETB 1,650.00</span>
                        </div>
                      </div>
                      <div className="bg-navy-900/60 p-3 rounded-xl border border-navy-800 flex items-center justify-between text-xs">
                        <span className="text-slate-400">Africa's Talking SMS Dispatch</span>
                        <span className="text-white font-mono text-[11px]">Sent to Parent ✓</span>
                      </div>
                    </div>
                  )}

                  {/* Stepper Footer Controls */}
                  <div className="pt-4 border-t border-navy-800 flex items-center justify-between text-xs text-slate-400">
                    <span>Hover over any step to pause showcase</span>
                    <div className="flex items-center gap-1.5">
                      {[0, 1, 2].map((s) => (
                        <span
                          key={s}
                          onClick={() => {
                            setActiveStep(s);
                            setStepProgress(0);
                          }}
                          className={`w-2.5 h-2.5 rounded-full cursor-pointer transition-all ${
                            activeStep === s ? 'bg-electric-500 scale-125' : 'bg-navy-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </InteractiveTiltCard>
            </div>
          </div>
        </div>
      </section>

      {/* 7. TRANSPARENT SAAS PRICING & METRICS */}
      <section id="pricing" className="py-20 lg:py-28 bg-pearl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Key Metric Counters Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-20 text-center">
            <RevealOnScroll direction="up" delay={0}>
              <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-subtle">
                <p className="text-3xl sm:text-4xl font-extrabold text-navy-900 fintech-num">
                  <AnimatedCounter value={100} suffix="%" />
                </p>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mt-1">Tenant Isolation</p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll direction="up" delay={100}>
              <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-subtle">
                <p className="text-3xl sm:text-4xl font-extrabold text-electric-600 fintech-num">
                  <AnimatedCounter value={13} suffix=" Regions" />
                </p>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mt-1">Ethiopian Coverage</p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll direction="up" delay={200}>
              <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-subtle">
                <p className="text-3xl sm:text-4xl font-extrabold text-emerald-600 fintech-num">
                  <AnimatedCounter value={0.4} prefix="< " suffix="s" decimals={1} />
                </p>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mt-1">Webhook Matching</p>
              </div>
            </RevealOnScroll>

            <RevealOnScroll direction="up" delay={300}>
              <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-subtle">
                <p className="text-3xl sm:text-4xl font-extrabold text-amber-500 fintech-num">
                  <AnimatedCounter value={1500} prefix="ETB " suffix="/mo" />
                </p>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mt-1">Flat SaaS Rate</p>
              </div>
            </RevealOnScroll>
          </div>

          <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
            <RevealOnScroll direction="down">
              <Badge variant="success" size="md">
                {isAmharic ? 'ግልጽ የዋጋ ተመን' : 'TRANSPARENT SAAS PRICING'}
              </Badge>
            </RevealOnScroll>
            <RevealOnScroll direction="up" delay={100}>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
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

          {/* Single Featured Pricing Card with Tilt */}
          <div className="max-w-lg mx-auto">
            <RevealOnScroll direction="scale" delay={150}>
              <InteractiveTiltCard maxTilt={4}>
                <Card
                  variant="bento"
                  padding="lg"
                  className="border-2 border-electric-500 relative overflow-hidden shadow-floating"
                >
                  <div className="absolute top-0 right-0 bg-electric-500 text-white text-[11px] font-bold px-4 py-1 rounded-bl-xl tracking-wider uppercase">
                    30-Day Free Trial
                  </div>

                  <div className="space-y-6">
                    <div>
                      <h3 className="text-xl font-bold text-navy-900">Enterprise School License</h3>
                      <p className="text-slate-500 text-xs mt-1">Everything included. No student caps.</p>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl sm:text-5xl font-extrabold text-navy-900 fintech-num">ETB 1,500</span>
                      <span className="text-slate-500 text-sm font-semibold">/ month</span>
                    </div>

                    <div className="space-y-3 pt-4 border-t border-slate-100 text-sm text-slate-700">
                      <div className="flex items-center gap-2.5">
                        <span className="text-emerald-500 font-bold">✓</span>
                        <span>Direct Telebirr & CBE Birr Payment Rails</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-emerald-500 font-bold">✓</span>
                        <span>Unlimited Student Accounts & Grade Structures</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-emerald-500 font-bold">✓</span>
                        <span>Automated Africa's Talking SMS Reminders</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-emerald-500 font-bold">✓</span>
                        <span>Custom School Logo & Crest on PDF Receipts</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-emerald-500 font-bold">✓</span>
                        <span>Bilingual Amharic (አማ) and English PWA</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-emerald-500 font-bold">✓</span>
                        <span>Bank Transfer Slip Review & Approval Queue</span>
                      </div>
                    </div>

                    <div className="pt-2">
                      <Button
                        variant="gradient"
                        size="lg"
                        onClick={() => navigate('/register')}
                        iconArrow
                        className="w-full justify-center text-base font-bold shadow-btn-primary"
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

      {/* 8. ENTERPRISE FOOTER */}
      <footer className="bg-navy-950 text-slate-400 border-t border-navy-800/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="space-y-4 md:col-span-2">
              <SchoolPayLogo variant="light" size="md" showBadge badgeText="ETHIOPIA" />
              <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                Empowering Ethiopian private schools, colleges, and academies with frictionless digital fee collections, automated reconciliations, and bilingual parent mobile wallets.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">Platform</h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <a href="#features" className="hover:text-white transition-colors">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-white transition-colors">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#payment-rails" className="hover:text-white transition-colors">
                    Payment Rails
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-white transition-colors">
                    Pricing
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">Access Portals</h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <Link to="/login" className="hover:text-white transition-colors">
                    School Admin Login
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-white transition-colors">
                    Parent Portal (PWA)
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-white transition-colors">
                    Register New School
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-navy-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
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
