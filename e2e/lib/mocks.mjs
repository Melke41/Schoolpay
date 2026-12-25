export function getAuthStorage(role,extra={}) {
  return {schoolpay_language:extra.language || 'en',schoolpay_session:role==='ANON'?null:'fixture-'+role};
}

function fixtureIdentity(role, extra = {}) {
  const lang = extra.language || 'en';
  if (role === 'ANON') {
    return lang !== 'en' ? { schoolpay_language: lang } : {};
  }
  if (role === 'PARENT') {
    const students = extra.students || [
      {
        studentId: 101,
        studentName: 'Abebe Kebede',
        grade: 'Grade 8',
        schoolId: 1,
        schoolName: 'Bole Community School',
        hasBus: true,
        isActive: true,
      },
      {
        studentId: 102,
        studentName: 'Kebede Abebe Jr.',
        grade: 'Grade 5',
        schoolId: 1,
        schoolName: 'Bole Community School',
        hasBus: false,
        isActive: true,
      },
    ];
    return {
      schoolpay_token: 'e2e-parent-jwt-token',
      schoolpay_user: JSON.stringify({
        id: 501,
        parentId: 501,
        name: extra.name || 'Sara Tadesse',
        phone: '0911111111',
        role: 'PARENT',
        schoolId: null,
      }),
      schoolpay_students: JSON.stringify(students),
      schoolpay_language: lang,
    };
  }
  if (role === 'SCHOOL_ADMIN') {
    return {
      schoolpay_token: 'e2e-admin-jwt-token',
      schoolpay_user: JSON.stringify({
        id: 1,
        name: extra.name || 'Dawit Bekele',
        phone: '0911000002',
        role: 'SCHOOL_ADMIN',
        schoolId: 1,
      }),
      schoolpay_language: lang,
    };
  }
  if (role === 'SUPER_ADMIN') {
    return {
      schoolpay_token: 'e2e-superadmin-jwt-token',
      schoolpay_user: JSON.stringify({
        id: 0,
        name: extra.name || 'Hanna Mekonnen',
        phone: '0900000000',
        role: 'SUPER_ADMIN',
        schoolId: null,
      }),
      schoolpay_language: lang,
    };
  }
  throw new Error(`Unknown role: ${role}`);
}

const ok = (data, message = 'OK') => ({
  status: 200,
  body: {
    success: true,
    message,
    data,
    timestamp: '2026-11-30T08:00:00Z',
  },
});

export function createMockApiRouter(options = {}) {
  const state = {
    emptyMode: Boolean(options.emptyMode),
    adversarialStrings: Boolean(options.adversarialStrings),
    calendarType: options.calendarType || 'ETHIOPIAN',
    forceErrorPaths: new Set(options.forceErrorPaths || []),
    force401Once: Boolean(options.force401Once),
    force401All: Boolean(options.force401All),
    force429Paths: new Set(options.force429Paths || []),
    trialDaysRemaining: options.trialDaysRemaining ?? 14,
    trialExpired: Boolean(options.trialExpired),
    allowPartialPayments: options.allowPartialPayments ?? true,
    earlyDiscountAmount: options.earlyDiscountAmount ?? 150,
    siblingDiscountAmount: options.siblingDiscountAmount ?? 200,
    chapaEnabled: options.chapaEnabled ?? true,
    telebirrEnabled: options.telebirrEnabled ?? true,
    cbeEnabled: options.cbeEnabled ?? true,
    requestsLog: [],
    paymentStatuses: new Map(),
    registrations: [
      {
        id: 301,
        schoolName: options.adversarialStrings
          ? '<script>alert("xss")</script> & Abyssinia Academy'
          : 'Abyssinia Horizon School',
        schoolAddress: 'Bole Subcity, Woreda 03',
        schoolPhone: '0911223344',
        schoolType: 'PRIVATE',
        estimatedStudentCount: 450,
        city: 'Addis Ababa',
        region: 'Addis Ababa',
        contactName: 'Meron Alemu',
        contactPhone: '0911556677',
        contactEmail: 'director@abyssinia.et',
        contactRole: 'Director',
        status: 'PENDING',
        createdAt: '2026-11-28T10:00:00Z',
        timeAgo: '2 days ago',
      },
    ],
    paymentReviews: [
      {
        id: 801,
        paymentId: 901,
        txRef: 'SP-TX-9901',
        studentName: 'Abebe Kebede',
        schoolName: 'Bole Community School',
        amount: 1200,
        reason: 'AMOUNT_MISMATCH',
        details: 'Gateway confirmed 1200.00 ETB vs expected 1250.00 ETB',
        status: 'OPEN',
        createdAt: '2026-11-29T12:00:00Z',
      },
    ],
    paymentSettings: {
      allowPartialPayments: options.allowPartialPayments ?? true,
      minPartialAmount: 200,
      siblingDiscountEnabled: true,
      sibling2ndPercent: 10,
      sibling3rdPlusPercent: 20,
      sibling4thPlusPercent: 25,
      siblingFeeCategories: 'TUITION',
      siblingOrdering: 'OLDEST_FIRST',
      staffChildDefaultPercent: 50,
      allowDiscountStacking: true,
      dueDatesEnabled: true,
      defaultDueDay: 10,
      gracePeriodDays: 5,
      lateFeeEnabled: true,
      lateFeeType: 'FLAT',
      lateFeeAmount: 100,
      lateFeePercent: 5,
      lateFeeMaxAmount: 300,
      lateFeeCategories: 'TUITION',
      earlyDiscountEnabled: true,
      earlyDiscountPercent: 10,
      earlyDiscountDaysBeforeDue: 7,
      preDueReminderDays: 3,
    },
  };

  const xssName = state.adversarialStrings
    ? `<img src=x onerror=alert(1)> Abebe "K." & Son's`
    : 'Abebe Kebede';

  const handler = async ({ method, pathname, searchParams, postData }) => {
    const cleanPath = pathname.replace(/^\/api/, '');
    state.requestsLog.push({ method, pathname: cleanPath, search: searchParams.toString() });

    if (state.force401All && !cleanPath.startsWith('/auth/')) {
      return { status: 401, body: { success: false, message: 'Unauthorized', data: null } };
    }
    if (state.force401Once && !cleanPath.startsWith('/auth/')) {
      state.force401Once = false;
      return { status: 401, body: { success: false, message: 'Token expired', data: null } };
    }
    if (state.force429Paths.has(cleanPath)) {
      return {
        status: 429,
        body: { success: false, message: 'Too many requests. Please wait before trying again.', data: null },
      };
    }
    if (state.forceErrorPaths.has(cleanPath)) {
      return {
        status: 500,
        body: { success: false, message: 'Simulated backend failure for resilience test', data: null },
      };
    }

    let bodyJson = {};
    if (postData) {
      try {
        bodyJson = JSON.parse(postData);
      } catch {
        bodyJson = {};
      }
    }

    // ── Reference & Auth ───────────────────────────────────────────
    if (cleanPath === '/admin/reports/daily-collections') {
      return ok([
        { method: 'CASH', receipts: 1, principal: 600, fees: 0, gross: 600 },
        { method: 'CHAPA', receipts: 2, principal: 2200, fees: 55, gross: 2255 },
      ]);
    }
    if (cleanPath === '/reference/client-config') {
      return ok({
        telebirrEnabled: state.telebirrEnabled,
        cbeEnabled: state.cbeEnabled,
        bankTransferEnabled: true,
        maintenanceBanner: '',
      });
    }
    if (cleanPath === '/reference/regions') {
      return ok({
        'Addis Ababa': ['Addis Ababa'],
        Oromia: ['Adama', 'Bishoftu', 'Jimma'],
        Amhara: ['Bahir Dar', 'Gondar', 'Hawassa'],
      });
    }
    if (cleanPath.startsWith('/reference/regions/') && cleanPath.endsWith('/cities')) {
      const region = decodeURIComponent(cleanPath.split('/')[3] || '');
      if (region === 'Oromia') return ok(['Adama', 'Bishoftu', 'Jimma']);
      if (region === 'Amhara') return ok(['Bahir Dar', 'Gondar']);
      return ok(['Addis Ababa']);
    }
    if (cleanPath === '/register/school' && method === 'POST') {
      const created = {
        id: 777,
        ...bodyJson,
        status: 'PENDING',
        createdAt: '2026-11-30T08:00:00Z',
        timeAgo: 'Just now',
      };
      state.registrations.unshift(created);
      return ok(created, 'School registration submitted');
    }
    if (cleanPath === '/auth/login' && method === 'POST') {
      if (bodyJson.phone === '0900000000') {
        return ok({
          token: 'e2e-superadmin-jwt-token',
          sessionId: 'fixture-SUPER_ADMIN',
          role: 'SUPER_ADMIN',
          schoolId: 0,
          name: 'Hanna Mekonnen',
          phone: '0900000000',
        });
      }
      if (bodyJson.password === 'WrongPass!') {
        return { status: 401, body: { success: false, message: 'Invalid phone or password', data: null } };
      }
      return ok({
        token: 'e2e-admin-jwt-token',
        sessionId: 'fixture-SCHOOL_ADMIN',
        role: 'SCHOOL_ADMIN',
        schoolId: 1,
        name: 'Dawit Bekele',
        phone: bodyJson.phone || '0911000002',
      });
    }
    if (cleanPath === '/auth/parent-login' && method === 'POST') {
      if (bodyJson.pin === '0000') {
        return { status: 401, body: { success: false, message: 'Invalid phone or PIN', data: null } };
      }
      return ok({
        token: 'e2e-parent-jwt-token',
        sessionId: 'fixture-PARENT',
        role: 'PARENT',
        parentId: 501,
        name: 'Sara Tadesse',
        phone: bodyJson.phone || '0911111111',
        preferredLanguage: 'en',
        students: [
          {
            studentId: 101,
            studentName: xssName,
            grade: 'Grade 8',
            schoolId: 1,
            schoolName: 'Bole Community School',
            hasBus: true,
            isActive: true,
          },
        ],
      });
    }
    if (cleanPath === '/auth/refresh') {
      const role=String(bodyJson.sessionId).replace(/^fixture-/,'');
      if (!state.force401All && ['PARENT','SUPER_ADMIN','SCHOOL_ADMIN'].includes(role)) {
        const fixture=fixtureIdentity(role,options);
        return ok({...JSON.parse(fixture.schoolpay_user), token:fixture.schoolpay_token, sessionId:bodyJson.sessionId,
          staffProfile:role==='SCHOOL_ADMIN'?'DIRECTOR':undefined, students:JSON.parse(fixture.schoolpay_students || '[]')});
      }
      return { status: 401, body: { success: false, message: 'Refresh expired', data: null } };
    }
    if (cleanPath === '/security/sessions') {
      return {status:200,body:[{id:'fixture-SCHOOL_ADMIN',device:'Linux',last_activity:'2026-01-02T03:00:00Z',factor_verified:true}]};
    }
    if (cleanPath === '/security/identity' && method === 'GET') return {status:200,body:{enrolled:true,recent:[]}};
    if (cleanPath === '/security/overview') {
      return {status:200,body:{mfaRequired:true,issues:1,failedDay:2,members:[
        {id:1,name:'Director',staff_profile:'DIRECTOR',mine:true,enrolled:true},
        {id:2,name:'Reviewer',staff_profile:'ACCOUNTANT',mine:false,enrolled:true}
      ],reviews:[{id:12,payment_id:5,principal:1200,kind:'REFUND',evidence:'CASE-099',mine:false}],events:[]}};
    }
    if (cleanPath === '/auth/logout') {
      return ok(null);
    }

    // ── Parent Portal ──────────────────────────────────────────────
    if (cleanPath === '/parent/dashboard') {
      if (state.emptyMode) {
        return ok({
          parentId: 501,
          parentName: 'Sara Tadesse',
          phone: '0911111111',
          currentMonth: 3,
          currentYear: 2019,
          currentMonthName: 'Hidar',
          students: [],
          totalOutstandingAllStudents: 0,
          totalPaidThisMonthAllStudents: 0,
        });
      }
      return ok({
        parentId: 501,
        parentName: 'Sara Tadesse',
        phone: '0911111111',
        currentMonth: 3,
        currentYear: 2019,
        currentMonthName: 'Hidar',
        students: [
          {
            studentId: 101,
            studentName: xssName,
            grade: 'Grade 8',
            schoolName: 'Bole Community School',
            hasBus: true,
            isActive: true,
            totalOwed: 1500,
            totalPaid: 0,
            totalOutstanding: 1150,
            fullyPaid: false,
            unpaidFeesCount: 2,
            statusLabel: 'Due Soon',
            statusColor: 'amber',
          },
          {
            studentId: 102,
            studentName: 'Kebede Abebe Jr.',
            grade: 'Grade 5',
            schoolName: 'Bole Community School',
            hasBus: false,
            isActive: true,
            totalOwed: 1200,
            totalPaid: 1200,
            totalOutstanding: 0,
            fullyPaid: true,
            unpaidFeesCount: 0,
            statusLabel: 'Paid',
            statusColor: 'green',
          },
        ],
        totalOutstandingAllStudents: 1150,
        totalPaidThisMonthAllStudents: 1200,
      });
    }

    if (/^\/parent\/students\/\d+\/fee-status$/.test(cleanPath)) {
      const studentId = Number(cleanPath.split('/')[3]);
      if (studentId === 102) {
        return ok({
          studentId: 102,
          studentName: 'Kebede Abebe Jr.',
          grade: 'Grade 5',
          parentName: 'Sara Tadesse',
          parentPhone: '0911111111',
          hasBus: false,
          isActive: true,
          currentMonth: 3,
          currentYear: 2019,
          currentMonthName: 'Hidar',
          currentMonthFees: [
            {
              feeTypeId: 11,
              feeTypeName: 'Grade 5 Tuition',
              feeTypeCategory: 'TUITION',
              amount: 1200,
              baseAmount: 1200,
              discountAmount: 0,
              amountDue: 1200,
              amountPaid: 1200,
              balance: 0,
              status: 'PAID',
              paidAt: '2026-11-15T09:00:00Z',
              paymentId: 700,
              academicYear: '2019',
            },
          ],
          totalOwedThisMonth: 1200,
          totalPaidThisMonth: 1200,
          fullyPaidThisMonth: true,
          allowPartialPayments: state.allowPartialPayments,
          minPartialAmount: 200,
          paymentHistory: [],
          totalPaidAllTime: 4800,
          totalPaymentsCount: 4,
        });
      }
      return ok({
        studentId,
        studentName: xssName,
        grade: 'Grade 8',
        parentName: 'Sara Tadesse',
        parentPhone: '0911111111',
        hasBus: true,
        isActive: true,
        currentMonth: 3,
        currentYear: 2019,
        currentMonthName: 'Hidar',
        currentMonthFees: state.emptyMode
          ? []
          : [
              {
                feeTypeId: 1,
                feeTypeName: 'Grade 8 Tuition',
                feeTypeCategory: 'TUITION',
                amount: 1500,
                baseAmount: 1500,
                discountAmount: state.siblingDiscountAmount,
                lateFeeAmount: 0,
                amountDue: 1500 - state.siblingDiscountAmount,
                amountPaid: 0,
                balance: 1500 - state.siblingDiscountAmount,
                dueDate: '2026-12-05',
                isOverdue: false,
                isEarlyDiscountEligible: state.earlyDiscountAmount > 0,
                earlyDiscountAmount: state.earlyDiscountAmount,
                status: 'UNPAID',
                paidAt: null,
                paymentId: null,
                academicYear: '2019',
              },
              {
                feeTypeId: 2,
                feeTypeName: 'School Bus (Zone A)',
                feeTypeCategory: 'BUS',
                amount: 600,
                baseAmount: 600,
                discountAmount: 0,
                lateFeeAmount: 50,
                amountDue: 650,
                amountPaid: 200,
                balance: 450,
                dueDate: '2026-11-10',
                isOverdue: true,
                isEarlyDiscountEligible: false,
                earlyDiscountAmount: 0,
                status: 'PARTIAL',
                paidAt: null,
                paymentId: null,
                academicYear: '2019',
              },
            ],
        totalOwedThisMonth: 1500 - state.siblingDiscountAmount + 450,
        totalPaidThisMonth: 200,
        fullyPaidThisMonth: false,
        allowPartialPayments: state.allowPartialPayments,
        minPartialAmount: 200,
        paymentHistory: [],
        totalPaidAllTime: 6200,
        totalPaymentsCount: 5,
      });
    }

    if (cleanPath === '/payments/rails') {
      return ok({
        chapaEnabled: state.chapaEnabled,
        telebirrEnabled: state.telebirrEnabled,
        cbeEnabled: state.cbeEnabled,
        chapaSandboxMode: true,
        chapaDefaultFeePercent: 2.5,
        chapaDefaultFeeFlat: 0,
      });
    }
    if (cleanPath === '/payments/quote') {
      const feeTypeId = Number(searchParams.get('feeTypeId') || 1);
      const method = searchParams.get('paymentMethod') || 'CHAPA';
      const basePrincipal = feeTypeId === 2 ? 450 : 1500 - state.siblingDiscountAmount;
      const customAmt = searchParams.get('amount') ? Number(searchParams.get('amount')) : basePrincipal;
      const earlyDisc = feeTypeId === 1 ? state.earlyDiscountAmount : 0;
      const principalAfterDisc = Math.max(0, customAmt - earlyDisc);
      const platformFee = method === 'CHAPA' ? Math.round(principalAfterDisc * 0.025 * 100) / 100 : 0;
      return ok({
        principalAmount: principalAfterDisc,
        earlyDiscountAmount: earlyDisc,
        platformFeeAmount: platformFee,
        grossAmount: principalAfterDisc + platformFee,
        feeMode: 'ADDED_TO_PARENT',
        feePercent: method === 'CHAPA' ? 2.5 : 0,
        feeFlat: 0,
        currency: 'ETB',
        paymentMethod: method,
      });
    }
    if (cleanPath === '/payments/initiate' && method === 'POST') {
      const txRef = `SP-E2E-${Date.now()}`;
      const amt = Number(bodyJson.amount || 1150);
      const earlyDisc = bodyJson.feeTypeId === 1 ? state.earlyDiscountAmount : 0;
      const platformFee = bodyJson.paymentMethod === 'CHAPA' ? Math.round(amt * 0.025 * 100) / 100 : 0;
      state.paymentStatuses.set(txRef, {
        id: 888,
        studentId: bodyJson.studentId || 101,
        studentName: xssName,
        studentGrade: 'Grade 8',
        feeTypeId: bodyJson.feeTypeId || 1,
        feeTypeName: bodyJson.feeTypeId === 2 ? 'School Bus (Zone A)' : 'Grade 8 Tuition',
        schoolId: 1,
        schoolName: 'Bole Community School',
        parentName: 'Sara Tadesse',
        amount: amt,
        grossAmount: amt + platformFee,
        earlyDiscountAmount: earlyDisc,
        platformFeeAmount: platformFee,
        feeModeSnapshot: 'ADDED_TO_PARENT',
        status: 'PENDING',
        paymentMethod: bodyJson.paymentMethod || 'CHAPA',
        txRef,
        paidAt: null,
        month: bodyJson.month || 3,
        year: bodyJson.year || 2019,
        recordedByName: null,
        createdAt: '2026-11-30T08:00:00Z',
      });
      return ok({
        checkoutUrl: `/parent/payment/result?txRef=${txRef}&status=success`,
        txRef,
        amount: amt,
        grossAmount: amt + platformFee,
        earlyDiscountAmount: earlyDisc,
        platformFeeAmount: platformFee,
        currency: 'ETB',
        studentName: xssName,
        feeTypeName: 'Grade 8 Tuition',
        status: 'PENDING',
        paymentMethod: bodyJson.paymentMethod || 'CHAPA',
        sandboxMode: true,
        paymentId: 888,
      });
    }
    if (cleanPath.startsWith('/payments/sandbox/confirm')) {
      const txRef = cleanPath.split('/').pop();
      const existing = state.paymentStatuses.get(txRef);
      if (existing) {
        existing.status = 'PAID';
        existing.paidAt = '2026-11-30T08:05:00Z';
      }
      return { status: 200, body: 'Confirmed' };
    }
    if (cleanPath.startsWith('/payments/status/')) {
      const txRef = cleanPath.split('/').pop();
      const found = state.paymentStatuses.get(txRef) || {
        id: 888,
        studentId: 101,
        studentName: xssName,
        studentGrade: 'Grade 8',
        feeTypeId: 1,
        feeTypeName: 'Grade 8 Tuition',
        schoolId: 1,
        schoolName: 'Bole Community School',
        parentName: 'Sara Tadesse',
        amount: 1150,
        grossAmount: 1178.75,
        earlyDiscountAmount: state.earlyDiscountAmount,
        platformFeeAmount: 28.75,
        feeModeSnapshot: 'ADDED_TO_PARENT',
        status: 'PAID',
        paymentMethod: 'CHAPA',
        txRef,
        paidAt: '2026-11-30T08:05:00Z',
        month: 3,
        year: 2019,
        recordedByName: null,
        createdAt: '2026-11-30T08:00:00Z',
      };
      return ok(found);
    }

    if (cleanPath === '/parent/payments/history') {
      const rows = state.emptyMode
        ? []
        : [
            {
              id: 700,
              studentId: 101,
              studentName: xssName,
              studentGrade: 'Grade 8',
              feeTypeId: 1,
              feeTypeName: 'Grade 8 Tuition',
              schoolId: 1,
              schoolName: 'Bole Community School',
              parentName: 'Sara Tadesse',
              amount: 1150,
              grossAmount: 1178.75,
              earlyDiscountAmount: 150,
              platformFeeAmount: 28.75,
              status: 'PAID',
              paymentMethod: 'TELEBIRR',
              txRef: 'SP-HIST-700',
              paidAt: '2026-11-12T10:15:00Z',
              month: 2,
              year: 2019,
              recordedByName: null,
              createdAt: '2026-11-12T10:15:00Z',
            },
          ];
      return ok({ content: rows, page: 0, size: 20, totalElements: rows.length, totalPages: 1, first: true, last: true, empty: rows.length === 0 });
    }
    if (cleanPath === '/parent/payments' || cleanPath === '/parent/payments/search' || /^\/parent\/students\/\d+\/payments$/.test(cleanPath)) {
      if (state.emptyMode) return ok([]);
      return ok([
        {
          id: 700,
          studentId: 101,
          studentName: xssName,
          studentGrade: 'Grade 8',
          feeTypeId: 1,
          feeTypeName: 'Grade 8 Tuition',
          schoolId: 1,
          schoolName: 'Bole Community School',
          parentName: 'Sara Tadesse',
          amount: 1150,
          grossAmount: 1178.75,
          earlyDiscountAmount: 150,
          platformFeeAmount: 28.75,
          status: 'PAID',
          paymentMethod: 'TELEBIRR',
          txRef: 'SP-HIST-700',
          paidAt: '2026-11-12T10:15:00Z',
          month: 2,
          year: 2019,
          recordedByName: null,
          createdAt: '2026-11-12T10:15:00Z',
        },
      ]);
    }
    if (cleanPath === '/parent/payments/yearly-summary') {
      return ok([
        { month: 1, year: 2019, monthName: 'Meskerem', totalCollected: 1200, paymentCount: 1 },
        { month: 2, year: 2019, monthName: 'Tikimt', totalCollected: 1150, paymentCount: 1 },
      ]);
    }
    if (cleanPath === '/parent/profile') {
      return ok({
        id: 501,
        name: 'Sara Tadesse',
        phone: '0911111111',
        preferredLanguage: 'en',
        role: 'PARENT',
        isActive: true,
        createdAt: '2026-09-01T08:00:00Z',
        students: [
          { studentId: 101, studentName: xssName, grade: 'Grade 8', schoolId: 1, schoolName: 'Bole Community School', hasBus: true, isActive: true },
        ],
        totalPaidAllTime: 6200,
        totalPaymentsCount: 5,
      });
    }
    if (/^\/parent\/payments\/\d+\/receipt$/.test(cleanPath)) {
      return { status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n%Mock Receipt\n' };
    }

    // ── Admin Portal ───────────────────────────────────────────────
    if (cleanPath === '/admin/dashboard/stats') {
      return ok(
        state.emptyMode
          ? {
              totalStudents: 0,
              activeStudents: 0,
              collectedThisMonth: 0,
              unpaidThisMonth: 0,
              tuitionCollected: 0,
              busCollected: 0,
              last6MonthsTrend: [],
              recentPayments: [],
            }
          : {
              totalStudents: 420,
              activeStudents: 410,
              collectedThisMonth: 485200,
              unpaidThisMonth: 38,
              tuitionCollected: 410000,
              busCollected: 75200,
              last6MonthsTrend: [
                { monthName: 'Hamle', month: 11, year: 2018, totalCollected: 390000 },
                { monthName: 'Nehase', month: 12, year: 2018, totalCollected: 410000 },
                { monthName: 'Meskerem', month: 1, year: 2019, totalCollected: 455000 },
                { monthName: 'Tikimt', month: 2, year: 2019, totalCollected: 472000 },
                { monthName: 'Hidar', month: 3, year: 2019, totalCollected: 485200 },
              ],
              recentPayments: [
                {
                  id: 700,
                  studentName: xssName,
                  feeTypeName: 'Grade 8 Tuition',
                  amount: 1150,
                  paymentMethod: 'TELEBIRR',
                  paidAt: '2026-11-29T11:20:00Z',
                },
              ],
            }
      );
    }
    if (cleanPath === '/admin/branding') {
      return ok({
        schoolId: 1,
        name: 'Bole Community School',
        address: 'Bole Subcity, Addis Ababa',
        phone: '0911000002',
        logoUrl: null,
        tagline: 'Excellence in Education',
        primaryColor: '#46319B',
        calendarType: state.calendarType,
        subscriptionStatus: 'TRIAL',
        subscriptionEndDate: '2026-12-20',
      });
    }
    if (cleanPath === '/admin/trial/status') {
      return ok({
        schoolId: 1,
        schoolName: 'Bole Community School',
        trialEndDate: '2026-12-14',
        daysRemaining: state.trialExpired ? 0 : state.trialDaysRemaining,
        isExpired: state.trialExpired,
        message: state.trialExpired ? 'Your 30-day free trial has ended.' : `${state.trialDaysRemaining} days remaining in your free trial.`,
      });
    }
    if (cleanPath === '/admin/notifications') {
      return ok([
        {
          id: 1,
          type: 'PAYMENT_RECEIVED',
          title: 'Payment Received',
          message: 'ETB 1,150.00 received from Abebe Kebede',
          isRead: false,
          referenceId: 700,
          referenceType: 'PAYMENT',
          createdAt: '2026-11-30T07:30:00Z',
          timeAgo: '30m ago',
        },
      ]);
    }
    if (cleanPath === '/admin/notifications/unread-count') {
      return ok(1);
    }
    if (cleanPath === '/admin/students') {
      const list = state.emptyMode
        ? []
        : [
            {
              id: 101,
              schoolId: 1,
              fullName: xssName,
              grade: 'Grade 8',
              parentName: 'Sara Tadesse',
              parentPhone: '0911111111',
              hasBus: true,
              isActive: true,
              excludeFromSiblingDiscount: false,
            },
            {
              id: 102,
              schoolId: 1,
              fullName: 'Kebede Abebe Jr.',
              grade: 'Grade 5',
              parentName: 'Sara Tadesse',
              parentPhone: '0911111111',
              hasBus: false,
              isActive: true,
              excludeFromSiblingDiscount: false,
            },
          ];
      return ok({ content: list, page: 0, size: 20, totalElements: list.length, totalPages: 1, first: true, last: true, empty: list.length === 0 });
    }
    if (cleanPath === '/admin/students/active') {
      return ok(
        state.emptyMode
          ? []
          : [
              { id: 101, schoolId: 1, fullName: xssName, grade: 'Grade 8', parentName: 'Sara Tadesse', parentPhone: '0911111111', hasBus: true, isActive: true },
            ]
      );
    }
    if (/^\/admin\/students\/\d+\/fee-status$/.test(cleanPath)) {
      return ok({
        studentId: 101,
        studentName: xssName,
        grade: 'Grade 8',
        parentName: 'Sara Tadesse',
        parentPhone: '0911111111',
        hasBus: true,
        isActive: true,
        currentMonth: 3,
        currentYear: 2019,
        currentMonthName: 'Hidar',
        currentMonthFees: [
          {
            feeTypeId: 1,
            feeTypeName: 'Grade 8 Tuition',
            feeTypeCategory: 'TUITION',
            amount: 1500,
            baseAmount: 1500,
            discountAmount: 200,
            amountDue: 1300,
            amountPaid: 0,
            balance: 1300,
            status: 'UNPAID',
            paidAt: null,
            paymentId: null,
            academicYear: '2019',
          },
        ],
        totalOwedThisMonth: 1300,
        totalPaidThisMonth: 0,
        fullyPaidThisMonth: false,
        paymentHistory: [],
        totalPaidAllTime: 3000,
        totalPaymentsCount: 2,
      });
    }
    if (/^\/admin\/students\/\d+\/discounts$/.test(cleanPath)) {
      return ok([
        {
          id: 41,
          studentId: 101,
          feeTypeId: 1,
          feeTypeName: 'Grade 8 Tuition',
          discountType: 'PERCENT',
          value: 15,
          reasonCode: 'SCHOLARSHIP',
          note: 'Academic Merit',
          startMonth: 1,
          startYear: 2019,
          active: true,
          createdAt: '2026-09-12T08:00:00Z',
        },
      ]);
    }
    if (cleanPath === '/admin/fees' || cleanPath === '/admin/fees/active') {
      return ok(
        state.emptyMode
          ? []
          : [
              { id: 1, schoolId: 1, name: 'Grade 8 Tuition', amount: 1500, type: 'TUITION', academicYear: '2019', isActive: true },
              { id: 2, schoolId: 1, name: 'School Bus (Zone A)', amount: 600, type: 'BUS', academicYear: '2019', isActive: true },
            ]
      );
    }
    if (cleanPath === '/admin/payments') {
      const rows = state.emptyMode
        ? []
        : [
            {
              id: 700,
              studentId: 101,
              studentName: xssName,
              studentGrade: 'Grade 8',
              feeTypeId: 1,
              feeTypeName: 'Grade 8 Tuition',
              schoolId: 1,
              amount: 1150,
              grossAmount: 1150,
              earlyDiscountAmount: 150,
              status: 'PAID',
              paymentMethod: 'CASH',
              txRef: 'CASH-700',
              paidAt: '2026-11-28T10:00:00Z',
              month: 3,
              year: 2019,
              recordedByName: 'Dawit Bekele',
              createdAt: '2026-11-28T10:00:00Z',
            },
          ];
      return ok({ content: rows, page: 0, size: 20, totalElements: rows.length, totalPages: 1, first: true, last: true, empty: rows.length === 0 });
    }
    if (cleanPath === '/admin/payments/summary') {
      return ok({ month: 3, year: 2019, totalPaidCount: 372, totalAmountCollected: 485200, schoolId: 1 });
    }
    if (cleanPath === '/admin/payments/cash/preview' && method === 'POST') {
      return ok({
        studentId: bodyJson.studentId || 101,
        studentName: xssName,
        feeTypeId: bodyJson.feeTypeId || 1,
        feeTypeName: 'Grade 8 Tuition',
        month: bodyJson.month || 3,
        year: bodyJson.year || 2019,
        baseAmount: 1500,
        discountAmount: 200,
        lateFeeAmount: 0,
        amountDue: 1300,
        amountPaid: 0,
        balance: 1300,
        dueDate: '2026-12-05',
        principalAmount: 1150,
        earlyDiscountAmount: 150,
        platformFeeAmount: 0,
        grossAmount: 1150,
        earlyDiscountApplied: true,
      });
    }
    if (cleanPath === '/admin/analytics') {
      return ok({
        schoolId: 1,
        schoolName: 'Bole Community School',
        year: 2019,
        currentMonthName: 'Hidar',
        totalActiveStudents: 410,
        totalStudentsPaidThisMonth: 372,
        collectionRateThisMonth: 90.7,
        totalCollectedThisMonth: 485200,
        totalCollectedThisYear: 2212200,
        totalPaymentsThisYear: 1840,
        monthlyTrend: [
          { month: 1, monthName: 'Meskerem', totalCollected: 455000, paymentCount: 380, studentsPaid: 365, collectionRate: 89.0 },
          { month: 2, monthName: 'Tikimt', totalCollected: 472000, paymentCount: 392, studentsPaid: 370, collectionRate: 90.2 },
          { month: 3, monthName: 'Hidar', totalCollected: 485200, paymentCount: 405, studentsPaid: 372, collectionRate: 90.7 },
        ],
        feeTypeBreakdown: [
          { feeTypeName: 'Grade 8 Tuition', feeTypeCategory: 'TUITION', totalCollected: 410000, paymentCount: 310, percentage: 84.5 },
          { feeTypeName: 'School Bus (Zone A)', feeTypeCategory: 'BUS', totalCollected: 75200, paymentCount: 95, percentage: 15.5 },
        ],
        methodBreakdown: [
          { method: 'TELEBIRR', count: 220, totalAmount: 295000, percentage: 60.8 },
          { method: 'CBE', count: 110, totalAmount: 135000, percentage: 27.8 },
          { method: 'CASH', count: 75, totalAmount: 55200, percentage: 11.4 },
        ],
        topUnpaidStudents: [
          { studentId: 101, studentName: xssName, grade: 'Grade 8', totalOutstanding: 1300, unpaidFeesCount: 1 },
        ],
        peakPaymentDays: [{ dayOfMonth: 5, paymentCount: 92, totalAmount: 118000 }],
      });
    }
    if (cleanPath === '/admin/settings/payments') {
      if (method === 'PUT') {
        state.paymentSettings = { ...state.paymentSettings, ...bodyJson };
      }
      return ok(state.paymentSettings);
    }
    if (cleanPath === '/admin/fee-settings') {
      return ok({
        schoolId: 1,
        schoolName: 'Bole Community School',
        feeMode: 'ADDED_TO_PARENT',
        feePercent: 2.5,
        feeFlat: 0,
      });
    }
    if (cleanPath === '/admin/charges/recalculate/preview' && method === 'POST') {
      return ok({
        month: 3,
        year: 2019,
        affectedCount: 1,
        totalChange: -200,
        familyGroups: [
          {
            parentPhone: '0911111111',
            parentName: 'Sara Tadesse',
            students: [
              { studentId: 101, fullName: xssName, grade: 'Grade 8', siblingOrder: 1, siblingDiscountPercent: 0, excludedFromSiblingDiscount: false },
              { studentId: 102, fullName: 'Kebede Abebe Jr.', grade: 'Grade 5', siblingOrder: 2, siblingDiscountPercent: 10, excludedFromSiblingDiscount: false },
            ],
          },
        ],
        diffs: [
          {
            chargeId: 55,
            studentId: 102,
            studentName: 'Kebede Abebe Jr.',
            feeTypeName: 'Grade 5 Tuition',
            currentDiscount: 0,
            currentDue: 1200,
            newDiscount: 120,
            newDue: 1080,
            delta: -120,
            currentStatus: 'UNPAID',
            newStatus: 'UNPAID',
          },
        ],
      });
    }
    if (cleanPath === '/admin/subscription/current') {
      return ok({
        id: 201,
        schoolId: 1,
        schoolName: 'Bole Community School',
        amount: 1500,
        status: 'UNPAID',
        billingMonth: 11,
        billingYear: 2026,
        billingPeriod: 'November 2026',
        paidAt: null,
        dueDate: '2026-12-05',
        notes: null,
        createdAt: '2026-11-01T00:00:00Z',
      });
    }
    if (cleanPath === '/admin/subscription/history') {
      return ok([
        {
          id: 200,
          schoolId: 1,
          schoolName: 'Bole Community School',
          amount: 1500,
          status: 'PAID',
          billingMonth: 10,
          billingYear: 2026,
          billingPeriod: 'October 2026',
          paidAt: '2026-10-05T10:00:00Z',
          dueDate: '2026-10-10',
          notes: 'Paid via Telebirr',
          createdAt: '2026-10-01T00:00:00Z',
        },
      ]);
    }
    if (cleanPath === '/admin/subscription/pay' && method === 'POST') {
      return ok({
        txRef: 'SUB-E2E-201',
        checkoutUrl: '/admin/subscription/payment/result?txRef=SUB-E2E-201&status=success',
        amount: 1500,
        currency: 'ETB',
        period: 'November 2026',
        schoolName: 'Bole Community School',
        paymentMethod: bodyJson.paymentMethod || 'CHAPA',
        status: 'PENDING',
        sandboxMode: true,
        subscriptionId: 201,
      });
    }
    if (cleanPath.startsWith('/admin/subscription/payment/status/')) {
      return ok({
        id: 201,
        schoolId: 1,
        schoolName: 'Bole Community School',
        amount: 1500,
        status: 'PAID',
        billingMonth: 11,
        billingYear: 2026,
        billingPeriod: 'November 2026',
        paidAt: '2026-11-30T08:10:00Z',
        dueDate: '2026-12-05',
        notes: 'Confirmed in sandbox',
        createdAt: '2026-11-01T00:00:00Z',
      });
    }
    if (cleanPath.startsWith('/admin/subscription/payment/sandbox/confirm/')) {
      return { status: 200, body: 'Confirmed' };
    }
    if (cleanPath === '/admin/audit-logs' || cleanPath === '/superadmin/audit-logs') {
      const logs = state.emptyMode
        ? []
        : [
            {
              id: 1,
              actorPhone: '0911000002',
              actorRole: 'SCHOOL_ADMIN',
              schoolId: 1,
              action: 'PAYMENT_RECORDED',
              resourceType: 'PAYMENT',
              resourceId: 700,
              description: 'Recorded cash payment for Abebe Kebede',
              ipAddress: '127.0.0.1',
              success: true,
              errorMessage: null,
              loggedAt: '2026-11-29T10:00:00Z',
              timeAgo: '1 day ago',
            },
          ];
      return ok({ content: logs, page: 0, size: 20, totalElements: logs.length, totalPages: 1, first: true, last: true, empty: logs.length === 0 });
    }
    if (cleanPath === '/profile') {
      return ok({
        id: 1,
        name: 'Dawit Bekele',
        phone: '0911000002',
        role: 'SCHOOL_ADMIN',
        isActive: true,
        createdAt: '2026-01-10T08:00:00Z',
        schoolId: 1,
        schoolName: 'Bole Community School',
        schoolAddress: 'Bole Subcity',
        schoolPhone: '0911000002',
        subscriptionStatus: 'ACTIVE',
      });
    }
    if (cleanPath === '/profile/notification-preferences') {
      return ok({
        notifyPaymentReceived: true,
        notifyStudentAdded: true,
        notifyReminderSent: true,
        notifySubscriptionExpiring: true,
        smsPaymentConfirmation: true,
        smsPaymentReminder: true,
        smsGeneralUpdates: false,
      });
    }

    // ── Super Admin Portal ─────────────────────────────────────────
    if (cleanPath === '/superadmin/schools') {
      return ok(
        state.emptyMode
          ? []
          : [
              { id: 1, name: 'Bole Community School', logoUrl: null, address: 'Bole', phone: '0911000002', city: 'Addis Ababa', region: 'Addis Ababa', calendarType: 'ETHIOPIAN', subscriptionStatus: 'ACTIVE', subscriptionEndDate: '2026-12-30' },
              { id: 2, name: 'Hawassa Unity Academy', logoUrl: null, address: 'Tabor', phone: '0911000003', city: 'Hawassa', region: 'Sidama', calendarType: 'ETHIOPIAN', subscriptionStatus: 'TRIAL', subscriptionEndDate: '2026-12-15' },
            ]
      );
    }
    if (cleanPath === '/superadmin/schools/regional-summary') {
      return ok([
        { region: 'Addis Ababa', totalSchools: 8, activeSchools: 6, trialSchools: 2, inactiveSchools: 0, totalStudents: 3200, cities: [{ city: 'Addis Ababa', schoolCount: 8, studentCount: 3200 }] },
      ]);
    }
    if (cleanPath === '/superadmin/registrations' || cleanPath === '/superadmin/registrations/pending') {
      return ok(state.emptyMode ? [] : state.registrations);
    }
    if (cleanPath === '/superadmin/registrations/pending-count') {
      return ok({ count: state.registrations.filter((r) => r.status === 'PENDING').length });
    }
    if (/^\/superadmin\/registrations\/\d+\/review$/.test(cleanPath) && method === 'PUT') {
      const id = Number(cleanPath.split('/')[3]);
      const reg = state.registrations.find((r) => r.id === id);
      if (reg) reg.status = bodyJson.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      return ok(reg || state.registrations[0]);
    }
    if (cleanPath === '/superadmin/payment-reviews') {
      const rows = state.emptyMode ? [] : state.paymentReviews;
      return ok({ content: rows, totalElements: rows.length, totalPages: 1, pageNumber: 0, pageSize: 20, last: true });
    }
    if (cleanPath === '/superadmin/payment-reviews/pending-count') {
      return ok(state.paymentReviews.filter((r) => r.status === 'OPEN').length);
    }
    if (/^\/superadmin\/payment-reviews\/\d+\/resolve$/.test(cleanPath) && method === 'PUT') {
      const id = Number(cleanPath.split('/')[3]);
      const rev = state.paymentReviews.find((r) => r.id === id);
      if (rev) rev.status = 'RESOLVED';
      return ok(rev || state.paymentReviews[0]);
    }
    if (cleanPath === '/superadmin/reconciliation/runs') {
      return ok([{ id: 1, startedAt: '2026-11-30T06:00:00Z', finishedAt: '2026-11-30T06:00:04Z', checkedCount: 142, matchedCount: 141, fixedCount: 0, flaggedCount: 1, status: 'COMPLETED' }]);
    }
    if (cleanPath === '/superadmin/subscriptions/summary') {
      return ok({
        totalSchools: 10,
        activeSchools: 7,
        trialSchools: 2,
        inactiveSchools: 1,
        paidThisMonth: 7,
        unpaidThisMonth: 2,
        overdueCount: 1,
        totalRevenueThisMonth: 10500,
        totalRevenueAllTime: 126000,
        currentMonth: 11,
        currentYear: 2026,
        currentMonthName: 'November',
      });
    }
    if (cleanPath === '/superadmin/subscriptions') {
      return ok(
        state.emptyMode
          ? []
          : [
              { id: 201, schoolId: 1, schoolName: 'Bole Community School', amount: 1500, status: 'PAID', billingMonth: 11, billingYear: 2026, billingPeriod: 'November 2026', paidAt: '2026-11-05T09:00:00Z', dueDate: '2026-11-10', notes: 'Paid', createdAt: '2026-11-01T00:00:00Z' },
              { id: 202, schoolId: 2, schoolName: 'Hawassa Unity Academy', amount: 1500, status: 'UNPAID', billingMonth: 11, billingYear: 2026, billingPeriod: 'November 2026', paidAt: null, dueDate: '2026-11-10', notes: null, createdAt: '2026-11-01T00:00:00Z' },
            ]
      );
    }
    if (cleanPath === '/superadmin/subscriptions/analytics/revenue') {
      return ok([
        { month: 9, year: 2026, monthName: 'September', totalRevenue: 9000, paidSchools: 6, unpaidSchools: 3, overdueSchools: 1 },
        { month: 10, year: 2026, monthName: 'October', totalRevenue: 10500, paidSchools: 7, unpaidSchools: 2, overdueSchools: 1 },
        { month: 11, year: 2026, monthName: 'November', totalRevenue: 10500, paidSchools: 7, unpaidSchools: 2, overdueSchools: 1 },
      ]);
    }
    if (cleanPath === '/superadmin/analytics') {
      return ok({
        year: 2026,
        totalSchools: 10,
        totalStudents: 4200,
        totalPaymentsThisYear: 18400,
        totalVolumeThisYear: 24500000,
        totalRevenueThisYear: 126000,
        systemMonthlyTrend: [
          { month: 9, monthName: 'September', totalCollected: 2100000, paymentCount: 1650, studentsPaid: 1580, collectionRate: 91.5 },
          { month: 10, monthName: 'October', totalCollected: 2250000, paymentCount: 1740, studentsPaid: 1690, collectionRate: 93.2 },
        ],
        topSchools: [
          { schoolId: 1, schoolName: 'Bole Community School', totalStudents: 420, totalCollectedThisYear: 2212200, collectionRate: 94.2, subscriptionStatus: 'ACTIVE' },
          { schoolId: 2, schoolName: 'Hawassa Unity Academy', totalStudents: 380, totalCollectedThisYear: 1890000, collectionRate: 88.5, subscriptionStatus: 'TRIAL' },
        ],
        activeSchoolsCount: 7,
        trialSchoolsCount: 2,
      });
    }
    if (cleanPath === '/superadmin/metrics') {
      return ok({ totalPaymentsProcessed: 18400, totalLoginSuccesses: 1240, totalLoginFailures: 8, totalSmsSent: 15200, timestamp: '2026-11-30T08:00:00Z' });
    }
    if (cleanPath === '/health/detailed' || cleanPath === '/api/health/detailed') {
      return ok({ status: 'UP', timestamp: '2026-11-30T08:00:00Z', database: 'UP', connectionPool: '10/20', schoolCount: 10, paymentsToday: 64 });
    }
    if (cleanPath === '/superadmin/platform-fees/summary') {
      return ok([
        { schoolId: 1, schoolName: 'Bole Community School', feeMode: 'ADDED_TO_PARENT', transactionCount: 372, totalFee: 12130 },
      ]);
    }
    if (/^\/superadmin\/schools\/\d+\/fee-settings$/.test(cleanPath)) {
      return ok({ schoolId: 1, schoolName: 'Bole Community School', feeMode: 'ADDED_TO_PARENT', feePercent: 2.5, feeFlat: 0 });
    }

    // Generic fallback for any other API endpoint
    return ok([]);
  };

  return { state, handler };
}
