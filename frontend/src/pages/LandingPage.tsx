import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useLanguage } from '../i18n/LanguageContext';
import { SchoolPayLogo, Button, Card, Badge } from '../components/common';
import { LanguageToggle } from '../components/parent/LanguageToggle';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const { language } = useLanguage();
  const isAmharic = language === 'am';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  return (
    <div className="min-h-screen bg-pearl flex flex-col selection:bg-electric-500 selection:text-white">
      {/* 1. TOP ANNOUNCEMENT BAR */}
      <div className="bg-navy-950 text-slate-300 py-2.5 px-4 text-xs font-medium border-b border-navy-800/80">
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

      {/* 3. HERO SECTION (Dark FinTech Aurora Showcase) */}
      <section className="relative overflow-hidden bg-hero-aurora text-white py-16 sm:py-24 lg:py-28">
        {/* Glow ambient blurs */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-electric-500/15 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 right-10 w-[400px] h-[400px] bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            {/* Left Column: Headlines & CTA */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-navy-800/90 border border-electric-500/30 text-electric-100 text-xs font-semibold tracking-wide shadow-glow-blue">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>{isAmharic ? 'የኢትዮጵያ #1 ዲጂታል የትምህርት ቤት ክፍያ መድረክ' : "ETHIOPIA'S #1 SCHOOL FEE INFRASTRUCTURE"}</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.15] text-white">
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

              <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
                {isAmharic
                  ? 'ወላጆች በቴሌብር እና በሲቢኢ ብር በቀጥታ ይከፍላሉ። አውቶማቲክ የአጭር የጽሑፍ መልእክት (SMS) ደረሰኞች ይላካሉ፣ አስተዳዳሪዎች ደግሞ የኢትዮጵያን የትምህርት ዘመን ካላንደር የጠበቀ የሂሳብ ሪፖርት በእውነተኛ ጊዜ ያገኛሉ።'
                  : 'Automate tuition, transport, and registration collections with instant Telebirr & CBE Birr verification. Send instant SMS receipts via Africa’s Talking and track collections across the Ethiopian Academic Calendar in real time.'}
              </p>

              {/* Dual CTA Buttons */}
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

              {/* Trust Micro-Metrics */}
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
            </div>

            {/* Right Column: Interactive Floating UI Mockup Showcase */}
            <div className="lg:col-span-5 relative flex justify-center">
              {/* Main Administrative Showcase Card */}
              <div className="w-full max-w-md bg-navy-900/90 backdrop-blur-xl border border-navy-700/80 rounded-3xl p-6 shadow-2xl relative z-10 space-y-5">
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

                {/* KPI Metrics */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-navy-800/80 rounded-2xl p-3.5 border border-navy-700/60">
                    <p className="text-[11px] text-slate-400 uppercase font-semibold">Total Collected</p>
                    <p className="text-xl font-bold text-white fintech-num mt-1">ETB 482,500.00</p>
                    <p className="text-[10px] text-emerald-400 mt-1 flex items-center gap-1 font-medium">
                      <span>↑ 18.4%</span>
                      <span className="text-slate-400">vs last month</span>
                    </p>
                  </div>
                  <div className="bg-navy-800/80 rounded-2xl p-3.5 border border-navy-700/60">
                    <p className="text-[11px] text-slate-400 uppercase font-semibold">On-Time Rate</p>
                    <p className="text-xl font-bold text-emerald-400 fintech-num mt-1">94.2%</p>
                    <div className="w-full bg-navy-950 rounded-full h-1.5 mt-2.5 overflow-hidden">
                      <div className="bg-emerald-500 h-1.5 rounded-full w-[94.2%]"></div>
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
                    <div className="bg-gradient-to-r from-electric-500 to-emerald-500 h-2 rounded-full w-[98%]"></div>
                  </div>

                  <div className="flex justify-between text-xs font-semibold text-slate-300 pt-1">
                    <span>Grade 5 – 8 Tuition</span>
                    <span className="fintech-num text-white">92% Paid</span>
                  </div>
                  <div className="w-full bg-navy-950 rounded-full h-2 overflow-hidden">
                    <div className="bg-gradient-to-r from-electric-500 to-amber-500 h-2 rounded-full w-[92%]"></div>
                  </div>
                </div>

                {/* Footer Status */}
                <div className="pt-2 border-t border-navy-800 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Reconciliation: Auto-synced</span>
                  <span className="text-electric-400 font-semibold">1,240 Students Linked</span>
                </div>
              </div>

              {/* Floating Card 1 (Top-Right): Telebirr Settlement */}
              <div className="absolute -top-6 -right-4 sm:-right-8 bg-white text-navy-900 rounded-2xl p-3.5 shadow-floating border border-slate-200 animate-float z-20 w-56 hidden sm:block">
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
              <div
                className="absolute -bottom-6 -left-4 sm:-left-8 bg-white text-navy-900 rounded-2xl p-3.5 shadow-floating border border-slate-200 animate-float z-20 w-60 hidden sm:block"
                style={{ animationDelay: '2.5s' }}
              >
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

      {/* 4. PAYMENT RAILS & INSTITUTIONAL TRUST STRIP */}
      <section id="payment-rails" className="bg-white border-y border-slate-200/80 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-400 mb-8">
            {isAmharic
              ? 'የሚደገፉ የኢትዮጵያ ዲጂታል የክፍያ መንገዶች እና የደህንነት ደረጃዎች'
              : 'SUPPORTED ETHIOPIAN PAYMENT RAILS & INSTITUTIONAL STANDARDS'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 items-center justify-center text-center">
            {/* Rail 1: Telebirr */}
            <div className="p-4 rounded-2xl bg-slate-50 hover:bg-telebirr-light/50 transition-colors border border-slate-100 flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-telebirr text-white font-bold flex items-center justify-center text-sm shadow-xs">
                tb
              </div>
              <span className="text-sm font-bold text-slate-800">Telebirr</span>
              <span className="text-[11px] text-slate-500">SuperApp & USSD</span>
            </div>

            {/* Rail 2: CBE Birr */}
            <div className="p-4 rounded-2xl bg-slate-50 hover:bg-cbe-light/50 transition-colors border border-slate-100 flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-cbe text-white font-bold flex items-center justify-center text-sm shadow-xs">
                CBE
              </div>
              <span className="text-sm font-bold text-slate-800">CBE Birr</span>
              <span className="text-[11px] text-slate-500">Commercial Bank API</span>
            </div>

            {/* Rail 3: Cash Desk */}
            <div className="p-4 rounded-2xl bg-slate-50 hover:bg-emerald-50 transition-colors border border-slate-100 flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center text-base shadow-xs">
                💵
              </div>
              <span className="text-sm font-bold text-slate-800">Cash Desk</span>
              <span className="text-[11px] text-slate-500">Walk-In Instant Reconcile</span>
            </div>

            {/* Rail 4: Africa's Talking */}
            <div className="p-4 rounded-2xl bg-slate-50 hover:bg-amber-50 transition-colors border border-slate-100 flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white font-bold flex items-center justify-center text-base shadow-xs">
                💬
              </div>
              <span className="text-sm font-bold text-slate-800">Africa's Talking</span>
              <span className="text-[11px] text-slate-500">Automated SMS Receipts</span>
            </div>

            {/* Rail 5: OpenPDF Invoices */}
            <div className="p-4 rounded-2xl bg-slate-50 hover:bg-blue-50 transition-colors border border-slate-100 flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-electric-500 text-white font-bold flex items-center justify-center text-base shadow-xs">
                📄
              </div>
              <span className="text-sm font-bold text-slate-800">OpenPDF Receipts</span>
              <span className="text-[11px] text-slate-500">Official A4 & PWA Digital</span>
            </div>

            {/* Rail 6: OWASP Top-10 Security */}
            <div className="p-4 rounded-2xl bg-slate-50 hover:bg-navy-50 transition-colors border border-slate-100 flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-navy-900 text-white font-bold flex items-center justify-center text-base shadow-xs">
                🛡️
              </div>
              <span className="text-sm font-bold text-slate-800">OWASP Hardened</span>
              <span className="text-[11px] text-slate-500">PostgreSQL RLS Protected</span>
            </div>
          </div>
        </div>
      </section>

      {/* 5. 12-COLUMN BENTO FEATURE GRID */}
      <section id="features" className="py-20 lg:py-28 bg-pearl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <Badge variant="info" size="md">
              {isAmharic ? 'የተሟላ የክፍያ ስነ-ምህዳር' : 'COMPLETE FINTECH ECOSYSTEM'}
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
              {isAmharic
                ? 'ለትምህርት ቤቶች እና ለወላጆች የተነደፉ ኃያላን መሳሪያዎች'
                : 'Engineered for School Directors, Treasurers, and Parents.'}
            </h2>
            <p className="text-base text-slate-600 leading-relaxed">
              {isAmharic
                ? 'ከክፍያ መርሃ ግብር እስከ ደረሰኝ ማመንጨት፣ እያንዳንዱ ተግባር በዘመናዊ FinTech ቴክኖሎጂ የታገዘ ነው።'
                : 'Eliminate cash mishandling, physical bank queues, and tedious Excel reconciliations with a modern automated platform.'}
            </p>
          </div>

          {/* Bento Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Bento Card 1: Real-Time Multi-Tenant Ledger (Col Span 7) */}
            <Card
              variant="bento"
              hoverable
              padding="lg"
              className="lg:col-span-7 flex flex-col justify-between border-slate-200/90"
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

              {/* Simulated Visual Mini Chart */}
              <div className="mt-8 bg-slate-50 border border-slate-200/70 rounded-2xl p-4 space-y-3">
                <div className="flex justify-between items-center text-xs font-semibold text-slate-700">
                  <span>Monthly Collection Trend (Meskerem – Ginbot)</span>
                  <span className="text-emerald-600 font-bold fintech-num">ETB 1,840,000 Total</span>
                </div>
                <div className="h-16 flex items-end gap-2 pt-2">
                  {[45, 62, 78, 55, 89, 94, 98].map((val, idx) => (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-1">
                      <div
                        className="w-full bg-gradient-to-t from-electric-500 to-emerald-400 rounded-t-md transition-all duration-500"
                        style={{ height: `${val}%` }}
                      ></div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            {/* Bento Card 2: Bilingual Mobile-First Parent PWA (Col Span 5) */}
            <Card
              variant="bento"
              hoverable
              padding="lg"
              className="lg:col-span-5 flex flex-col justify-between border-slate-200/90"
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

              <div className="mt-8 bg-slate-50 border border-slate-200/70 rounded-2xl p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold text-sm">
                  አማ
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">Bilingual Support (EN | አማ)</p>
                  <p className="text-[11px] text-slate-500">Ethiopic typography optimized for all screens</p>
                </div>
              </div>
            </Card>

            {/* Bento Card 3: Automated SMS Reminders (Col Span 5) */}
            <Card
              variant="bento"
              hoverable
              padding="lg"
              className="lg:col-span-5 flex flex-col justify-between border-slate-200/90"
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

              <div className="mt-8 bg-slate-50 border border-slate-200/70 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <Badge variant="warning" size="sm">
                    SMS Preview
                  </Badge>
                  <span className="text-[10px] text-slate-400">122 chars</span>
                </div>
                <p className="text-xs text-slate-700 font-mono bg-white p-2.5 rounded-xl border border-slate-200/60">
                  "SchoolPay: Abebe Kebede's Grade 5 fee of ETB 450.00 is due on 20/02/2017 E.C. Pay via Telebirr or CBE."
                </p>
              </div>
            </Card>

            {/* Bento Card 4: Custom Branding & CSV Onboarding (Col Span 7) */}
            <Card
              variant="bento"
              hoverable
              padding="lg"
              className="lg:col-span-7 flex flex-col justify-between border-slate-200/90"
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

              <div className="mt-8 grid grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70">
                  <span className="text-xs font-bold text-slate-800">✨ School Co-Branding</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">Your crest & colors on official PDF receipts</p>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70">
                  <span className="text-xs font-bold text-slate-800">⚡ Async CSV Ingestion</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">Automatic duplicate detection & student linking</p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* 6. HOW IT WORKS (3-Step Interactive Flow) */}
      <section id="how-it-works" className="py-20 lg:py-28 bg-white border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
            <Badge variant="neutral" size="md">
              {isAmharic ? 'ቀላል አሰራር' : 'SIMPLE 3-STEP WORKFLOW'}
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
              {isAmharic ? 'በደቂቃዎች ውስጥ ስራ ይጀምሩ' : 'Up and Running in Less Than 10 Minutes.'}
            </h2>
            <p className="text-base text-slate-600">
              {isAmharic
                ? 'ምንም ውስብስብ የመሳሪያ ቅንብር አያስፈልግም። በቀጥታ በኢንተርኔት ይጀምሩ።'
                : 'No complicated hardware or on-premise servers required. Fully cloud-hosted in minutes.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Step 1 */}
            <div className="relative p-8 rounded-3xl bg-pearl border border-slate-200/80 hover:shadow-card-hover transition-all duration-300">
              <div className="w-12 h-12 rounded-2xl bg-electric-500 text-white font-extrabold text-xl flex items-center justify-center mb-6 shadow-btn-primary">
                1
              </div>
              <h3 className="text-xl font-bold text-navy-900 mb-2">
                {isAmharic ? 'ትምህርት ቤትዎን ይመዝግቡ' : 'Register & Brand Your School'}
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                {isAmharic
                  ? 'የራስዎን የ30-ቀን ነጻ ሙከራ ይክፈቱ፣ አርማዎን ይስቀሉ እና የተማሪዎችን ዝርዝር በCSV ያስገቡ።'
                  : 'Complete the self-service registration form, activate your 30-day free trial, upload your school crest, and bulk import students.'}
              </p>
            </div>

            {/* Step 2 */}
            <div className="relative p-8 rounded-3xl bg-pearl border border-slate-200/80 hover:shadow-card-hover transition-all duration-300">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white font-extrabold text-xl flex items-center justify-center mb-6 shadow-xs">
                2
              </div>
              <h3 className="text-xl font-bold text-navy-900 mb-2">
                {isAmharic ? 'ክፍያዎችን ያዋቅሩ' : 'Configure Tuition & Fees'}
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                {isAmharic
                  ? 'የወር ክፍያዎችን፣ የትራንስፖርት እና የምዝገባ ክፍያዎችን በክፍል ደረጃ ያስቀምጡ። ወላጆች በስልክ ቁጥራቸው በቀጥታ ይገናኛሉ።'
                  : 'Set fee schedules per grade for the Ethiopian Academic Year. Parents automatically link to their student charges via their registered phone number.'}
              </p>
            </div>

            {/* Step 3 */}
            <div className="relative p-8 rounded-3xl bg-pearl border border-slate-200/80 hover:shadow-card-hover transition-all duration-300">
              <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white font-extrabold text-xl flex items-center justify-center mb-6 shadow-xs">
                3
              </div>
              <h3 className="text-xl font-bold text-navy-900 mb-2">
                {isAmharic ? 'በቀጥታ ይሰብስቡና ያመሳክሩ' : 'Collect & Reconcile Automatically'}
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">
                {isAmharic
                  ? 'ወላጆች በቴሌብር ወይም በባንክ ይከፍላሉ፤ ይፋዊ ዲጂታል ደረሰኞችና ኤስኤምኤስ በቅጽበት ይላካሉ።'
                  : 'Parents pay with 1 tap via Telebirr or CBE Birr. Webhooks reconcile payments instantly, issue official SP- receipts, and dispatch SMS alerts.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. TRANSPARENT SAAS PRICING SECTION */}
      <section id="pricing" className="py-20 lg:py-28 bg-pearl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
            <Badge variant="success" size="md">
              {isAmharic ? 'ግልጽ የዋጋ ተመን' : 'TRANSPARENT SAAS PRICING'}
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
              {isAmharic ? 'ቀላል፣ የወር ተመን ለሙሉ ትምህርት ቤት' : 'One Flat Rate for Your Entire School.'}
            </h2>
            <p className="text-base text-slate-600">
              {isAmharic
                ? 'የተማሪ ገደብ የለም። ምንም የተደበቀ ክፍያ የለም። 30-ቀን ነጻ ይሞክሩ።'
                : 'Unlimited students. Unlimited fee types. Zero hidden per-student commissions.'}
            </p>
          </div>

          {/* Single Featured Pricing Card */}
          <div className="max-w-lg mx-auto">
            <Card
              variant="bento"
              padding="lg"
              className="border-2 border-electric-500 relative overflow-hidden shadow-floating"
            >
              <div className="absolute top-0 right-0 bg-electric-500 text-white text-[11px] font-bold px-4 py-1 rounded-bl-xl tracking-wider uppercase">
                30-Day Free Trial
              </div>

              <div className="space-y-4 text-center sm:text-left">
                <span className="text-xs font-bold text-electric-600 uppercase tracking-widest">Institutional License</span>
                <div className="flex items-baseline justify-center sm:justify-start gap-2">
                  <span className="text-4xl sm:text-5xl font-extrabold text-navy-900 fintech-num">ETB 1,500</span>
                  <span className="text-slate-500 text-sm font-semibold">/ month</span>
                </div>
                <p className="text-xs text-slate-500">
                  {isAmharic
                    ? 'ከ30 ቀናት ነጻ ሙከራ በኋላ የሚከፈል ጠፍጣፋ የወር ክፍያ።'
                    : 'Billed monthly. Starts only after your 30-day free trial ends.'}
                </p>
              </div>

              <div className="my-8 border-t border-slate-100 pt-6 space-y-3.5">
                {[
                  'Unlimited student & parent accounts',
                  'Instant Telebirr & CBE Birr verification webhooks',
                  'Automated Africa’s Talking SMS alerts & receipts',
                  'Dual Ethiopian & Gregorian Calendar billing periods',
                  'Official OpenPDF receipts with school logo & branding',
                  'Executive 1-click Excel export & audit trail logging',
                  'Full mobile PWA parent portal in English & Amharic',
                ].map((feature, i) => (
                  <div key={i} className="flex items-center gap-3 text-sm text-slate-700">
                    <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-xs font-bold shrink-0">
                      ✓
                    </span>
                    <span>{feature}</span>
                  </div>
                ))}
              </div>

              <Button
                variant="primary"
                size="lg"
                onClick={() => navigate('/register')}
                iconArrow
                className="w-full justify-center text-base font-bold shadow-btn-primary hover:shadow-btn-primary-hover"
              >
                {isAmharic ? 'የ30-ቀን ነጻ ሙከራ ጀምር' : 'Start 30-Day Free Trial Now'}
              </Button>

              <p className="text-center text-[11px] text-slate-400 mt-3">
                No credit card required. Cancel anytime.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* 8. ENTERPRISE FOOTER */}
      <footer className="bg-navy-950 text-slate-400 py-16 border-t border-navy-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
            {/* Col 1: Brand & Identity */}
            <div className="md:col-span-2 space-y-4">
              <SchoolPayLogo variant="light" size="md" showBadge badgeText="ETHIOPIA" />
              <p className="text-sm text-slate-400 max-w-md leading-relaxed">
                The enterprise school payment platform engineered specifically for Ethiopian schools, parents, and administrative directors. Supporting digital fee collections across Addis Ababa and all 12 regional states.
              </p>
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span>📍 Bole Subcity, Addis Ababa, Ethiopia</span>
                <span>•</span>
                <span>📧 support@schoolpay.et</span>
              </div>
            </div>

            {/* Col 2: Quick Links */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">Navigation</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a href="#features" className="hover:text-white transition-colors">
                    {isAmharic ? 'ባህሪያት' : 'Features'}
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-white transition-colors">
                    {isAmharic ? 'አሰራር' : 'How It Works'}
                  </a>
                </li>
                <li>
                  <a href="#payment-rails" className="hover:text-white transition-colors">
                    {isAmharic ? 'የክፍያ መንገዶች' : 'Payment Rails'}
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-white transition-colors">
                    {isAmharic ? 'የዋጋ ተመን' : 'Pricing'}
                  </a>
                </li>
              </ul>
            </div>

            {/* Col 3: Portals */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">Portals</h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link to="/login" className="hover:text-white transition-colors">
                    {isAmharic ? 'የወላጅ ፖርታል' : 'Parent Portal'}
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-white transition-colors">
                    {isAmharic ? 'የትምህርት ቤት አስተዳደር' : 'School Admin Login'}
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="text-electric-400 hover:text-electric-300 font-semibold transition-colors">
                    {isAmharic ? 'አዲስ ትምህርት ቤት መዝግብ →' : 'Register New School →'}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-navy-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} SchoolPay Ethiopia. All rights reserved.</p>
            <div className="flex items-center gap-6">
              <span>PostgreSQL Multi-Tenant RLS</span>
              <span>•</span>
              <span>256-Bit SSL Encrypted</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
