import { useEffect } from 'react';
import type { Language } from '../i18n/translations';

export interface RouteMeta {
  title: string;
  description: string;
}

export interface RouteDictionary {
  en: RouteMeta;
  am: RouteMeta;
}

const DEFAULT_META: RouteDictionary = {
  en: {
    title: 'SchoolPay — Modern School Payment Platform for Ethiopia',
    description:
      'SchoolPay enables Ethiopian private schools and parents to manage, track, and pay tuition fees effortlessly via Telebirr, CBE Birr, and digital receipts.',
  },
  am: {
    title: 'ስኩልፔይ — ዘመናዊ የትምህርት ቤት ክፍያ መድረክ',
    description:
      'ስኩልፔይ የኢትዮጵያ የግል ትምህርት ቤቶችና ወላጆች የትምህርት ክፍያዎችን በቴሌብር፣ በሲቢኢ ብርና በዲጂታል ደረሰኞች በቀላሉ እንዲያስተዳድሩና እንዲከፍሉ ያስችላል።',
  },
};

export const ROUTE_METADATA_MAP: Record<string, RouteDictionary> = {
  // Public Routes
  '/': {
    en: {
      title: 'SchoolPay — Modern School Payment Platform for Ethiopia',
      description:
        'Automate tuition collection, 13-month Ethiopian calendar reconciliation, and instant Telebirr & CBE Birr settlement for private schools & parents.',
    },
    am: {
      title: 'ስኩልፔይ — ዘመናዊ የትምህርት ቤት ክፍያ መድረክ',
      description:
        'የትምህርት ቤት ክፍያዎችን በቴሌብር እና በሲቢኢ ብር በቅጽበት ይቀበሉ፤ የ13ቱን ወራት የኢትዮጵያ ካላንደር በቀላሉ ያስተዳድሩ።',
    },
  },
  '/login': {
    en: {
      title: 'Sign In — SchoolPay',
      description:
        'Sign in to SchoolPay to manage tuition collections, student billing, or parent tuition payments securely.',
    },
    am: {
      title: 'ግባ — ስኩልፔይ',
      description:
        'የትምህርት ቤት ክፍያዎችን፣ የተማሪዎችን ሂሳብ ወይም የወላጅ ክፍያን ለማስተዳደር ወደ ስኩልፔይ ይግቡ።',
    },
  },
  '/register': {
    en: {
      title: 'School Registration — SchoolPay',
      description:
        'Register your educational institution with SchoolPay Ethiopia for seamless tuition tracking and automated bank reconciliations.',
    },
    am: {
      title: 'የትምህርት ቤት ምዝገባ — ስኩልፔይ',
      description:
        'የትምህርት ክፍያዎችን በዘመናዊ መንገድ ለመሰብሰብ እና ለማስተዳደር ትምህርት ቤትዎን በስኩልፔይ ይመዝግቡ።',
    },
  },
  '/plans': {
    en: {
      title: 'Payment Plans & Pricing — SchoolPay',
      description:
        'Transparent SchoolPay subscription plans, ETB pricing, 30-day free trial terms, and supported Telebirr, CBE Birr, Chapa, and bank payment methods.',
    },
    am: {
      title: 'የክፍያ ዕቅዶችና ዋጋ — ስኩልፔይ',
      description:
        'የስኩልፔይ የትምህርት ቤት የደንበኝነት ዕቅዶችን፣ ግልጽ የብር ዋጋን፣ የ30 ቀን ነጻ ሙከራን እና የሚደገፉ የክፍያ ዘዴዎችን ይመልከቱ።',
    },
  },
  '/pricing': {
    en: {
      title: 'Payment Plans & Pricing — SchoolPay',
      description:
        'Transparent SchoolPay subscription plans, ETB pricing, 30-day free trial terms, and supported Telebirr, CBE Birr, Chapa, and bank payment methods.',
    },
    am: {
      title: 'የክፍያ ዕቅዶችና ዋጋ — ስኩልፔይ',
      description:
        'የስኩልፔይ የትምህርት ቤት የደንበኝነት ዕቅዶችን፣ ግልጽ የብር ዋጋን፣ የ30 ቀን ነጻ ሙከራን እና የሚደገፉ የክፍያ ዘዴዎችን ይመልከቱ።',
    },
  },
  '/unauthorized': {
    en: {
      title: 'Access Denied — SchoolPay',
      description: 'You do not have permission to access the requested SchoolPay resource.',
    },
    am: {
      title: 'ፈቃድ የለዎትም — ስኩልፔይ',
      description: 'የተጠየቀውን የስኩልፔይ ገጽ ለመክፈት የሚያስችል ፈቃድ የለዎትም።',
    },
  },

  // Admin Routes
  '/admin/dashboard': {
    en: {
      title: 'Dashboard — SchoolPay Admin',
      description: 'School admin overview of tuition revenue, student collection rates, and bank reconciliation balances.',
    },
    am: {
      title: 'ዳሽቦርድ — ስኩልፔይ አስተዳዳሪ',
      description: 'የትምህርት ቤት የገቢ አጠቃላይ እይታ፣ የተማሪዎች ክፍያ ሁኔታ እና የባንክ ሂሳብ ማጠቃለያ።',
    },
  },
  '/admin/students': {
    en: {
      title: 'Student Management — SchoolPay Admin',
      description: 'Manage enrolled student records, grade sections, guardian phone contacts, and individual fee ledgers.',
    },
    am: {
      title: 'የተማሪዎች አስተዳደር — ስኩልፔይ አስተዳዳሪ',
      description: 'የተማሪዎች ዝርዝር፣ የክፍል ደረጃዎች፣ የወላጆች ስልክ ቁጥር እና የግል ክፍያ መዝገቦች አስተዳደር።',
    },
  },
  '/admin/fees': {
    en: {
      title: 'Fee Schedules — SchoolPay Admin',
      description: 'Configure academic tuition fees, transport fees, registration charges, and discounts per grade.',
    },
    am: {
      title: 'የክፍያ መርሃ-ግብር — ስኩልፔይ አስተዳዳሪ',
      description: 'የትምህርት ክፍያ፣ የትራንስፖርት፣ የምዝገባ ክፍያዎች እና የቅናሽ መርሃ-ግብሮችን ማስተካከያ።',
    },
  },
  '/admin/payments': {
    en: {
      title: 'Payments & Ledger — SchoolPay Admin',
      description: 'Real-time payment transaction log, Telebirr & CBE Birr webhooks, cash collection entries, and refunds.',
    },
    am: {
      title: 'ክፍያዎችና ሂሳብ መዝገብ — ስኩልፔይ አስተዳዳሪ',
      description: 'የቀጥታ ክፍያዎች መዝገብ፣ የቴሌብርና ሲቢኢ ብር ማረጋገጫዎች፣ የጥሬ ገንዘብ ክፍያዎች እና ተመላሾች።',
    },
  },
  '/admin/analytics': {
    en: {
      title: 'Financial Analytics — SchoolPay Admin',
      description: 'Visual revenue analytics, monthly collection trends across the Ethiopian academic calendar, and debt projections.',
    },
    am: {
      title: 'የፋይናንስ ትንተና — ስኩልፔይ አስተዳዳሪ',
      description: 'የገቢ ሁኔታ ስዕላዊ ትንታኔ፣ በኢትዮጵያ ካላንደር ወራት የክፍያ አዝማሚያ እና ያልተከፈሉ ሂሳቦች ትንበያ።',
    },
  },
  '/admin/reports': {
    en: {
      title: 'Reports — SchoolPay Admin',
      description: 'Export MoE-standard audited financial reports, student payment statements, and Excel/PDF collections.',
    },
    am: {
      title: 'ሪፖርቶች — ስኩልፔይ አስተዳዳሪ',
      description: 'በትምህርት ሚኒስቴር መስፈርት የተዘጋጁ የፋይናንስ ሪፖርቶች፣ የተማሪዎች የክፍያ መግለጫዎች እና የኤክሴል/ፒዲኤፍ ሰነዶች።',
    },
  },
  '/admin/audit-logs': {
    en: {
      title: 'Audit Logs — SchoolPay Admin',
      description: 'Immutable financial security logs and administrative action history for school accounts.',
    },
    am: {
      title: 'የኦዲት መዝገብ — ስኩልፔይ አስተዳዳሪ',
      description: 'የትምህርት ቤት የፋይናንስ ደህንነት መዝገቦች እና የአስተዳዳሪ እርምጃዎች የታሪክ ዝርዝር።',
    },
  },
  '/admin/profile': {
    en: {
      title: 'School Profile — SchoolPay Admin',
      description: 'Manage school institutional profile, contact information, academic calendar setup, and bank accounts.',
    },
    am: {
      title: 'የትምህርት ቤት መገለጫ — ስኩልፔይ አስተዳዳሪ',
      description: 'የትምህርት ቤት ተቋማዊ መረጃ፣ አድራሻ፣ የትምህርት ዘመን ካላንደር እና የባንክ ሂሳብ ቁጥሮች።',
    },
  },
  '/admin/branding': {
    en: {
      title: 'School Branding — SchoolPay Admin',
      description: 'Personalize school branding, receipt logos, custom colors, and parent portal header themes.',
    },
    am: {
      title: 'የትምህርት ቤት ብራንዲንግ — ስኩልፔይ አስተዳዳሪ',
      description: 'የትምህርት ቤት አርማ፣ ቀለሞች እና የወላጅ ገጽ መለያ ዲዛይን ማበጀት።',
    },
  },
  '/admin/settings/payments': {
    en: {
      title: 'Payment Settings — SchoolPay Admin',
      description: 'Configure school Telebirr merchant keys, CBE Birr settlement accounts, and automated payment gateways.',
    },
    am: {
      title: 'የክፍያ ቅንብሮች — ስኩልፔይ አስተዳዳሪ',
      description: 'የትምህርት ቤት የቴሌብር ነጋዴ መለያ፣ የሲቢኢ ብር ሂሳብ እና የክፍያ መቀበያ መንገዶች ማስተካከያ።',
    },
  },
  '/admin/subscription/pay': {
    en: {
      title: 'Subscription Payment — SchoolPay Admin',
      description: 'Renew your school software subscription on SchoolPay via Telebirr or CBE Birr.',
    },
    am: {
      title: 'የደንበኝነት ክፍያ — ስኩልፔይ አስተዳዳሪ',
      description: 'የትምህርት ቤትዎን የስኩልፔይ ደንበኝነት በቴሌብር ወይም በሲቢኢ ብር ያድሱ።',
    },
  },
  '/admin/subscription/history': {
    en: {
      title: 'Subscription History — SchoolPay Admin',
      description: 'View school subscription invoices, billing history, and license validity periods.',
    },
    am: {
      title: 'የደንበኝነት ታሪክ — ስኩልፔይ አስተዳዳሪ',
      description: 'የትምህርት ቤትዎን የደንበኝነት ክፍያ ታሪክ፣ ደረሰኞች እና የፈቃድ ማብቂያ ጊዜ ይመልከቱ።',
    },
  },

  // SuperAdmin Routes
  '/superadmin/dashboard': {
    en: {
      title: 'Dashboard — SchoolPay Super Admin',
      description: 'Platform-level operational dashboard, school onboarding metrics, and national transaction throughput.',
    },
    am: {
      title: 'ዳሽቦርድ — ስኩልፔይ ዋና አስተዳዳሪ',
      description: 'የስኩልፔይ መድረክ አጠቃላይ ቁጥጥር፣ የተመዘገቡ ትምህርት ቤቶች እና የሀገር አቀፍ ክፍያዎች ማጠቃለያ።',
    },
  },
  '/superadmin/schools': {
    en: {
      title: 'School Tenants — SchoolPay Super Admin',
      description: 'Manage registered school tenant organizations, subscriptions, and administrative access.',
    },
    am: {
      title: 'ትምህርት ቤቶች — ስኩልፔይ ዋና አስተዳዳሪ',
      description: 'የተመዘገቡ ትምህርት ቤቶች ድርጅታዊ መረጃ፣ የደንበኝነት ሁኔታ እና የአስተዳዳሪ ፈቃዶች።',
    },
  },
  '/superadmin/registrations': {
    en: {
      title: 'School Registrations — SchoolPay Super Admin',
      description: 'Review and approve pending school registration applications and accreditation documents.',
    },
    am: {
      title: 'የትምህርት ቤት ምዝገባዎች — ስኩልፔይ ዋና አስተዳዳሪ',
      description: 'አዳዲስ የትምህርት ቤት ምዝገባ ጥያቄዎችን እና የህጋዊነት ሰነዶችን መገምገም እና ማጽደቅ።',
    },
  },
  '/superadmin/payment-reviews': {
    en: {
      title: 'Payment Reviews — SchoolPay Super Admin',
      description: 'Inspect flagged payments, disputed transactions, and manual settlement verifications.',
    },
    am: {
      title: 'የክፍያ ክለሳዎች — ስኩልፔይ ዋና አስተዳዳሪ',
      description: 'አጠራጣሪ ክፍያዎችን፣ አቤቱታዎችን እና የክፍያ ማረጋገጫዎችን መመርመር።',
    },
  },
  '/superadmin/subscriptions': {
    en: {
      title: 'School Subscriptions — SchoolPay Super Admin',
      description: 'Monitor school software subscriptions, billing tiers, and recurring platform revenue.',
    },
    am: {
      title: 'የትምህርት ቤቶች ደንበኝነት — ስኩልፔይ ዋና አስተዳዳሪ',
      description: 'የትምህርት ቤቶች የደንበኝነት ክፍያዎች፣ የአገልግሎት ደረጃዎች እና የመድረክ ገቢ ክትትል።',
    },
  },
  '/superadmin/analytics': {
    en: {
      title: 'Global Analytics — SchoolPay Super Admin',
      description: 'High-level financial KPIs, processing volume across Telebirr and CBE Birr, and platform growth.',
    },
    am: {
      title: 'አጠቃላይ ትንተና — ስኩልፔይ ዋና አስተዳዳሪ',
      description: 'አጠቃላይ የፋይናንስ አመልካቾች፣ የቴሌብርና ሲቢኢ ብር የክፍያ መጠን እና የመድረኩ እድገት።',
    },
  },
  '/superadmin/reports': {
    en: {
      title: 'System Reports — SchoolPay Super Admin',
      description: 'Generate platform-wide audit, compliance, and regulatory reports.',
    },
    am: {
      title: 'የሲስተም ሪፖርቶች — ስኩልፔይ ዋና አስተዳዳሪ',
      description: 'የመድረኩን አጠቃላይ የኦዲት፣ የህግ ተገዢነት እና የመንግስት ሪፖርቶችን ማመንጨት።',
    },
  },
  '/superadmin/audit-logs': {
    en: {
      title: 'System Audit Logs — SchoolPay Super Admin',
      description: 'Global system security events, privileged operations, and access audit records.',
    },
    am: {
      title: 'የሲስተም ኦዲት — ስኩልፔይ ዋና አስተዳዳሪ',
      description: 'የሲስተም ደህንነት ሁነቶች፣ የልዩ ፈቃድ እርምጃዎች እና የመግቢያ ኦዲት መዝገቦች።',
    },
  },

  // Parent Routes
  '/parent/home': {
    en: {
      title: 'Parent Portal — SchoolPay',
      description: 'View your children\'s tuition balances, upcoming payment due dates, and verified receipts.',
    },
    am: {
      title: 'የወላጅ መነሻ — ስኩልፔይ',
      description: 'የልጆችዎ የትምህርት ክፍያ ቀሪ ሂሳብ፣ የሚከፈልበት የመጨረሻ ቀንና የተረጋገጡ ደረሰኞችን ይመልከቱ።',
    },
  },
  '/parent/pay': {
    en: {
      title: 'Pay Tuition Fees — SchoolPay',
      description: 'Pay school fees instantly and securely using Telebirr or CBE Birr with immediate digital receipt.',
    },
    am: {
      title: 'ክፍያ ፈጽም — ስኩልፔይ',
      description: 'የትምህርት ክፍያዎችን በቴሌብር ወይም በሲቢኢ ብር በደህንነት ፈጽመው ፈጣን ዲጂታል ደረሰኝ ያግኙ።',
    },
  },
  '/parent/history': {
    en: {
      title: 'Payment History — SchoolPay',
      description: 'Review complete payment history, download official PDF receipts, and verify transaction references.',
    },
    am: {
      title: 'የክፍያ ታሪክ — ስኩልፔይ',
      description: 'ያለፉ ክፍያዎችን ሙሉ ታሪክ ይመልከቱ፣ ኦፊሴላዊ የፒዲኤፍ ደረሰኝ ያውርዱ እና የክፍያ ማረጋገጫ ቁጥሮችን ይፈትሹ።',
    },
  },
  '/parent/profile': {
    en: {
      title: 'Parent Profile — SchoolPay',
      description: 'Manage parent contact phone, language preference (English/Amharic), and security PIN.',
    },
    am: {
      title: 'መገለጫ — ስኩልፔይ',
      description: 'የወላጅ ስልክ ቁጥር፣ የቋንቋ ምርጫ (እንግሊዝኛ/አማርኛ) እና ሚስጥር ቁጥር (ፒን) ያስተዳድሩ።',
    },
  },
  '/parent/payment/result': {
    en: {
      title: 'Payment Confirmation — SchoolPay',
      description: 'Verification of your completed school fee transaction on SchoolPay.',
    },
    am: {
      title: 'የክፍያ ማረጋገጫ — ስኩልፔይ',
      description: 'በስኩልፔይ የተፈጸመው የትምህርት ቤት ክፍያዎ የማረጋገጫ ገጽ።',
    },
  },
  '/parent/payment/sandbox': {
    en: {
      title: 'Test Payment Sandbox — SchoolPay',
      description: 'Simulate tuition fee payments for testing Telebirr and CBE Birr webhook reconciliations.',
    },
    am: {
      title: 'የክፍያ መሞከሪያ — ስኩልፔይ',
      description: 'የቴሌብር እና ሲቢኢ ብር ክፍያዎችን ለመሞከር የተዘጋጀ የሙከራ ገጽ።',
    },
  },
};

/**
 * Resolves metadata for a given pathname and language, falling back to prefix
 * matches and sensible defaults.
 */
export function resolveRouteMetadata(pathname: string, language: Language = 'en'): RouteMeta {
  const langKey = language === 'am' ? 'am' : 'en';

  // 1. Direct exact match
  if (ROUTE_METADATA_MAP[pathname]) {
    return ROUTE_METADATA_MAP[pathname][langKey];
  }

  // 2. Normalized path (remove trailing slash except for root)
  const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (ROUTE_METADATA_MAP[normalized]) {
    return ROUTE_METADATA_MAP[normalized][langKey];
  }

  // 3. Prefix matching for dynamic / nested routes
  if (normalized.startsWith('/superadmin')) {
    return {
      title: langKey === 'am' ? 'ዋና አስተዳዳሪ መድረክ — ስኩልፔይ' : 'Super Admin Portal — SchoolPay',
      description:
        langKey === 'am'
          ? 'የስኩልፔይ መድረክ አጠቃላይ ቁጥጥርና አስተዳደር ገጽ።'
          : 'SchoolPay platform administration and operational oversight.',
    };
  }

  if (normalized.startsWith('/admin')) {
    return {
      title: langKey === 'am' ? 'የአስተዳዳሪ መድረክ — ስኩልፔይ' : 'Admin Portal — SchoolPay',
      description:
        langKey === 'am'
          ? 'የትምህርት ቤት የክፍያ አስተዳደር፣ የተማሪዎች ዝርዝር እና የሂሳብ መዝገብ።'
          : 'School administration, student fee rosters, and financial operations.',
    };
  }

  if (normalized.startsWith('/parent')) {
    return {
      title: langKey === 'am' ? 'የወላጅ መነሻ — ስኩልፔይ' : 'Parent Portal — SchoolPay',
      description:
        langKey === 'am'
          ? 'የልጆችዎ የትምህርት ክፍያ ቀሪ ሂሳብ እና ክፍያ መፈጸሚያ ገጽ።'
          : 'SchoolPay parent portal for tuition fee payments and digital receipts.',
    };
  }

  // 4. Default fallback
  return DEFAULT_META[langKey];
}

/**
 * Utility to safely set or create a <meta> element in document.head.
 */
function setMetaTag(selector: string, content: string): void {
  if (typeof document === 'undefined') return;

  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement('meta');
    // Extract attribute pairs: e.g. meta[name="description"] or meta[property="og:title"]
    const match = selector.match(/meta\[([a-zA-Z0-9_-]+)="([^"]+)"\]/);
    if (match) {
      element.setAttribute(match[1], match[2]);
      document.head.appendChild(element);
    }
  }
  element.setAttribute('content', content);
}

/**
 * Synchronizes document.title and primary SEO / Social meta tags.
 */
export function applyHeadMetadata(title: string, description: string): void {
  if (typeof document === 'undefined') return;

  // Primary title and description
  document.title = title;
  setMetaTag('meta[name="title"]', title);
  setMetaTag('meta[name="description"]', description);

  // OpenGraph
  setMetaTag('meta[property="og:title"]', title);
  setMetaTag('meta[property="og:description"]', description);

  // Twitter Cards
  setMetaTag('meta[name="twitter:title"]', title);
  setMetaTag('meta[name="twitter:description"]', description);
}

/**
 * Custom hook to dynamically manage document head metadata
 * across client-side route transitions and language changes.
 */
export function useDocumentMetadata(pathname: string, language: Language = 'en'): void {
  useEffect(() => {
    const meta = resolveRouteMetadata(pathname, language);
    applyHeadMetadata(meta.title, meta.description);
  }, [pathname, language]);
}
