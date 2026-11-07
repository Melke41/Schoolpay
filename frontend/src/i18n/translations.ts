export type Language = 'en' | 'am';

export const translations = {
  en: {
    // Navigation
    home: 'Home',
    pay: 'Pay',
    history: 'History',
    profile: 'Profile',

    // Auth
    loginTitle: 'Parent Login',
    phoneNumber: 'Phone Number',
    pin: 'PIN',
    login: 'Login',
    logout: 'Logout',
    registerTitle: 'Create Account',
    confirmPin: 'Confirm PIN',
    parentName: 'Your Full Name',
    createAccount: 'Create Account',
    alreadyHaveAccount: 'Already have an account?',
    loginHere: 'Login here',

    // Dashboard
    welcomeBack: 'Welcome back',
    myStudents: 'My Students',
    totalDue: 'Total Due',
    allPaid: 'All fees paid',
    viewDetails: 'View Details',
    payNow: 'Pay Now',

    // Fee status
    paid: 'Paid',
    unpaid: 'Unpaid',
    pending: 'Pending',
    failed: 'Failed',
    partial: 'Partial',
    discount: 'Discount',
    remainingBalance: 'Remaining Balance',
    feeStatus: 'Fee Status',
    currentMonth: 'Current Month',

    // Payment
    selectFee: 'Select Fee',
    paymentMethod: 'Payment Method',
    amount: 'Amount',
    payPart: 'Pay Part',
    payFull: 'Pay Full',
    minPartialAmountError: 'Amount is below the minimum allowed partial payment',
    maxPartialAmountError: 'Amount cannot exceed the remaining balance',
    payWith: 'Pay with',
    processingPayment: 'Processing payment...',
    paymentSuccess: 'Payment Successful!',
    paymentFailed: 'Payment Failed',
    reference: 'Reference',
    paidAt: 'Paid at',
    downloadReceipt: 'Download Receipt',
    shareReceipt: 'Share Receipt',
    viewReceipt: 'View Receipt',
    backToHome: 'Back to Home',
    tryAgain: 'Try Again',
    dueDate: 'Due Date',
    lateFee: 'Late Fee',
    earlyDiscount: 'Early-Payment Discount',
    platformFee: 'Platform Processing Fee',
    serviceFee: 'Service Fee',
    baseFee: 'Base Fee',
    principalAmount: 'Principal Amount',
    grossAmount: 'Total Charged',
    totalToPay: 'Total to Pay',
    waivedLateFee: 'Waived Late Fee',
    overdue: 'Overdue',
    paymentBreakdown: 'Payment Breakdown',

    // History
    paymentHistory: 'Payment History',
    noPayments: 'No payments yet',
    searchPayments: 'Search fees or student name...',
    noResults: 'No results found',

    // Profile
    myProfile: 'My Profile',
    changeName: 'Change Name',
    changePin: 'Change PIN',
    currentPin: 'Current PIN',
    newPin: 'New PIN',
    confirmNewPin: 'Confirm New PIN',
    save: 'Save',
    cancel: 'Cancel',
    smsPreferences: 'SMS Preferences',
    paymentConfirmations: 'Payment confirmations',
    paymentReminders: 'Payment reminders',
    generalUpdates: 'General updates',

    // Receipt
    receipt: 'Receipt',
    receiptNumber: 'Receipt No',
    school: 'School',
    student: 'Student',
    grade: 'Grade',
    parent: 'Parent',
    feePeriod: 'Period',
    amountPaid: 'Amount Paid',

    // Errors
    invalidPhone: 'Invalid phone number',
    invalidPin: 'PIN must be 4 digits',
    pinMismatch: 'PINs do not match',
    loginFailed: 'Login failed. Check your credentials.',
    networkError: 'Network error. Please try again.',
    offlineMessage: 'You are offline',
    paymentRequiresInternet: 'Payment requires internet connection',

    // Offline
    offlineBanner:
      'You are offline — showing cached data. Payments require internet connection.',

    // Install prompt
    installApp: 'Install SchoolPay',
    installDescription:
      'Add to your home screen for quick access to pay school fees anytime',
    install: 'Install App',
    notNow: 'Not now',

    // Calendar & Months
    calendarType: 'Academic Calendar',
    ethiopianCalendar: 'Ethiopian Calendar (መስከረም – ነሐሴ / ጳጉሜ)',
    gregorianCalendar: 'Gregorian Calendar (January – December)',
    calendarHelp: 'Controls billing periods, months, and academic year formatting across all dashboards and receipts.',
    month1: 'Meskerem',
    month2: 'Tikimt',
    month3: 'Hidar',
    month4: 'Tahsas',
    month5: 'Tir',
    month6: 'Yakatit',
    month7: 'Megabit',
    month8: 'Miazia',
    month9: 'Ginbot',
    month10: 'Sene',
    month11: 'Hamle',
    month12: 'Nehase',
    month13: 'Pagume',

    // Misc
    loading: 'Loading...',
    retry: 'Retry',
    close: 'Close',
    currency: 'ETB',
    student_singular: 'student',
    student_plural: 'students',
  },

  am: {
    // Navigation
    home: 'ዋና ገጽ',
    pay: 'ክፈል',
    history: 'ታሪክ',
    profile: 'መገለጫ',

    // Auth
    loginTitle: 'የወላጅ መግቢያ',
    phoneNumber: 'ስልክ ቁጥር',
    pin: 'ፒን',
    login: 'ግባ',
    logout: 'ውጣ',
    registerTitle: 'መለያ ፍጠር',
    confirmPin: 'ፒን አረጋግጥ',
    parentName: 'ሙሉ ስምዎ',
    createAccount: 'መለያ ፍጠር',
    alreadyHaveAccount: 'መለያ አለዎት?',
    loginHere: 'እዚህ ይግቡ',

    // Dashboard
    welcomeBack: 'እንኳን ደህና መጡ',
    myStudents: 'ልጆቼ',
    totalDue: 'መክፈያ ጠቅላላ',
    allPaid: 'ሁሉም ክፍያዎች ተፈጽሟል',
    viewDetails: 'ዝርዝር ይመልከቱ',
    payNow: 'አሁን ይክፈሉ',

    // Fee status
    paid: 'ተከፍሏል',
    unpaid: 'አልተከፈለም',
    pending: 'በመጠባበቅ ላይ',
    failed: 'አልተሳካም',
    partial: 'ከፊል',
    discount: 'ቅናሽ',
    remainingBalance: 'የቀረው ቀሪ ሂሳብ',
    feeStatus: 'የክፍያ ሁኔታ',
    currentMonth: 'የዚህ ወር',

    // Payment
    selectFee: 'ክፍያ ይምረጡ',
    paymentMethod: 'የክፍያ ዘዴ',
    amount: 'መጠን',
    payPart: 'ከፊል ክፈል',
    payFull: 'ሙሉ ክፈል',
    minPartialAmountError: 'መጠኑ ከተፈቀደው ዝቅተኛ የከፊል ክፍያ በታች ነው',
    maxPartialAmountError: 'መጠኑ ከቀሪው ሂሳብ መብለጥ አይችልም',
    payWith: 'በ... ይክፈሉ',
    processingPayment: 'ክፍያ እየተሰራ ነው...',
    paymentSuccess: 'ክፍያ ተሳክቷል!',
    paymentFailed: 'ክፍያ አልተሳካም',
    reference: 'ማጣቀሻ',
    paidAt: 'የተከፈለበት ጊዜ',
    downloadReceipt: 'ደረሰኝ ያውርዱ',
    shareReceipt: 'ደረሰኝ ያጋሩ',
    viewReceipt: 'ደረሰኝ ይመልከቱ',
    backToHome: 'ወደ ዋና ገጽ ተመለስ',
    tryAgain: 'እንደገና ሞክር',
    dueDate: 'የመጨረሻ የመክፈያ ቀን',
    lateFee: 'የዘገየ ክፍያ ቅጣት',
    earlyDiscount: 'የቅድመ-ክፍያ ቅናሽ',
    platformFee: 'የፕላትፎርም አገልግሎት ክፍያ',
    serviceFee: 'የአገልግሎት ክፍያ',
    baseFee: 'መሰረታዊ ክፍያ',
    principalAmount: 'ዋና ክፍያ',
    grossAmount: 'አጠቃላይ የተከፈለው',
    totalToPay: 'አጠቃላይ የሚከፈል',
    waivedLateFee: 'የተሰረዘ የዘገየ ክፍያ ቅጣት',
    overdue: 'ቀነ-ገደቡ ያለፈበት',
    paymentBreakdown: 'የክፍያ ዝርዝር',

    // History
    paymentHistory: 'የክፍያ ታሪክ',
    noPayments: 'ምንም ክፍያ የለም',
    searchPayments: 'ክፍያ ወይም ስም ፈልጉ...',
    noResults: 'ምንም ውጤት አልተገኘም',

    // Profile
    myProfile: 'መገለጫዬ',
    changeName: 'ስም ቀይር',
    changePin: 'ፒን ቀይር',
    currentPin: 'አሁን ያለ ፒን',
    newPin: 'አዲስ ፒን',
    confirmNewPin: 'አዲስ ፒን አረጋግጥ',
    save: 'አስቀምጥ',
    cancel: 'ሰርዝ',
    smsPreferences: 'የኤስኤምኤስ ምርጫዎች',
    paymentConfirmations: 'የክፍያ ማረጋገጫዎች',
    paymentReminders: 'የክፍያ አስታዋሾች',
    generalUpdates: 'አጠቃላይ ዜናዎች',

    // Receipt
    receipt: 'ደረሰኝ',
    receiptNumber: 'ደረሰኝ ቁጥር',
    school: 'ትምህርት ቤት',
    student: 'ተማሪ',
    grade: 'ክፍል',
    parent: 'ወላጅ',
    feePeriod: 'ጊዜ',
    amountPaid: 'የተከፈለ መጠን',

    // Errors
    invalidPhone: 'ልክ ያልሆነ ስልክ ቁጥር',
    invalidPin: 'ፒን 4 አሃዞች መሆን አለበት',
    pinMismatch: 'ፒኖቹ አይዛመዱም',
    loginFailed: 'መግቢያ አልተሳካም። ያረጋግጡ።',
    networkError: 'የኔትወርክ ስህተት። እንደገና ይሞክሩ።',
    offlineMessage: 'ከኢንተርኔት ተቋርጠዋል',
    paymentRequiresInternet: 'ክፍያ ኢንተርኔት ያስፈልጋል',

    // Offline
    offlineBanner:
      'ከኢንተርኔት ተቋርጠዋል — የቀደሙ ውሂቦች እየታዩ ነው። ክፍያ ኢንተርኔት ያስፈልጋል።',

    // Install prompt
    installApp: 'SchoolPay ጫን',
    installDescription:
      'ወደ ዋና ማያ ገጽዎ ያክሉ ለፈጣን የትምህርት ቤት ክፍያ',
    install: 'አፕሊኬሽን ጫን',
    notNow: 'አሁን አይደለም',

    // Calendar & Months
    calendarType: 'የትምህርት ዘመን ካላንደር',
    ethiopianCalendar: 'የኢትዮጵያ ካላንደር (መስከረም – ነሐሴ / ጳጉሜ)',
    gregorianCalendar: 'የጎርጎሪዮስ ካላንደር (ጃንዩወሪ – ዲሴምበር)',
    calendarHelp: 'የክፍያ ጊዜዎችን፣ ወራትን እና የትምህርት ዓመት አቀራረብን በሁሉም ዳሽቦርዶችና ደረሰኞች ላይ ይቆጣጠራል።',
    month1: 'መስከረም',
    month2: 'ጥቅምት',
    month3: 'ኅዳር',
    month4: 'ታኅሣሥ',
    month5: 'ጥር',
    month6: 'የካቲት',
    month7: 'መጋቢት',
    month8: 'ሚያዝያ',
    month9: 'ግንቦት',
    month10: 'ሰኔ',
    month11: 'ሐምሌ',
    month12: 'ነሐሴ',
    month13: 'ጳጉሜ',

    // Misc
    loading: 'እየጫነ ነው...',
    retry: 'እንደገና ሞክር',
    close: 'ዝጋ',
    currency: 'ብር',
    student_singular: 'ተማሪ',
    student_plural: 'ተማሪዎች',
  },
} as const;

export type TranslationKey = keyof typeof translations.en;
