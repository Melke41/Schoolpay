export type StaffProfile = 'DIRECTOR' | 'ACCOUNTANT' | 'CASHIER' | 'AUDITOR' | 'REGISTRAR';

export interface User {
  sessionId?: string;
  staffProfile?: StaffProfile;
  id: number;
  name: string;
  phone: string;
  role: 'SUPER_ADMIN' | 'SCHOOL_ADMIN' | 'PARENT';
  schoolId: number | null;
  parentId?: number;
}

export type CalendarType = 'ETHIOPIAN' | 'GREGORIAN';

export interface School {
  id: number;
  name: string;
  logoUrl: string | null;
  address: string | null;
  phone: string | null;
  city?: string | null;
  region?: string | null;
  calendarType?: CalendarType;
  subscriptionStatus: 'ACTIVE' | 'INACTIVE' | 'TRIAL';
  subscriptionEndDate: string | null;
  settlementMethod?: 'DIRECT_TO_SCHOOL' | 'VIA_SCHOOLPAY' | string;
  merchantAccountRef?: string | null;
}

export interface Student {
  id: number;
  schoolId: number;
  fullName: string;
  grade: string;
  parentName: string;
  parentPhone: string;
  hasBus: boolean;
  isActive: boolean;
  excludeFromSiblingDiscount?: boolean;
}

export type StudentResponse = Student;

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface FeeType {
  id: number;
  schoolId: number;
  name: string;
  amount: number;
  type: 'TUITION' | 'BUS';
  academicYear: string;
  isActive: boolean;
}

export interface Payment {
  id: number;
  studentId: number;
  feeTypeId: number;
  schoolId: number;
  amount: number;
  status: 'PENDING' | 'PAID' | 'FAILED';
  paymentMethod: 'TELEBIRR' | 'CBE' | 'CASH';
  txRef: string | null;
  paidAt: string | null;
  month: number;
  year: number;
}

export interface RecordCashPaymentRequest {
  studentId: number;
  feeTypeId: number;
  month: number;
  year: number;
  notes?: string;
  amount?: number;
}

export interface PaymentResponse {
  id: number;
  studentId: number;
  studentName: string;
  studentGrade: string;
  feeTypeId: number;
  feeTypeName: string;
  schoolId: number;
  schoolName?: string;
  parentName?: string;
  amount: number;
  grossAmount?: number | null;
  earlyDiscountAmount?: number | null;
  platformFeeAmount?: number | null;
  feeModeSnapshot?: string | null;
  status: 'PENDING' | 'PAID' | 'FAILED';
  paymentMethod: 'TELEBIRR' | 'CBE' | 'CASH';
  txRef: string | null;
  paidAt: string | null;
  month: number;
  year: number;
  recordedByName: string | null;
  createdAt: string;
}

export interface PaymentSummaryResponse {
  month: number;
  year: number;
  totalPaidCount: number;
  totalAmountCollected: number;
  schoolId: number;
}

export interface MonthTrend {
  monthName: string;
  month: number;
  year: number;
  totalCollected: number;
}

export interface RecentPayment {
  id: number;
  studentName: string;
  feeTypeName: string;
  amount: number;
  paymentMethod: string;
  paidAt: string | null;
}

export interface DashboardStatsResponse {
  totalStudents: number;
  activeStudents: number;
  collectedThisMonth: number;
  unpaidThisMonth: number;
  tuitionCollected: number;
  busCollected: number;
  last6MonthsTrend: MonthTrend[];
  recentPayments: RecentPayment[];
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

export interface AuthResponse {
  mfaStep?: 'SETUP' | 'VERIFY' | 'PASSWORD';
  setupKey?: string;
  recoveryCodes?: string[];
  sessionId?: string;
  staffProfile?: StaffProfile;
  token: string;
  refreshToken: string;
  role: 'SUPER_ADMIN' | 'SCHOOL_ADMIN' | 'PARENT';
  schoolId: number;
  name: string;
  phone: string;
}

export interface LinkedStudentInfo {
  studentId: number;
  studentName: string;
  grade: string;
  schoolId: number;
  schoolName: string;
  hasBus: boolean;
  isActive: boolean;
}

export interface ParentAuthResponse {
  sessionId?: string;
  staffProfile?: StaffProfile;
  token: string;
  refreshToken: string;
  role: 'PARENT';
  parentId: number;
  name: string;
  phone: string;
  preferredLanguage?: string;
  students: LinkedStudentInfo[];
}

export interface FeeStatusItem {
  feeTypeId: number;
  feeTypeName: string;
  feeTypeCategory: 'TUITION' | 'BUS';
  amount: number;
  status: 'PAID' | 'UNPAID' | 'PARTIAL' | string;
  paidAt: string | null;
  paymentId: number | null;
  academicYear: string;
  baseAmount?: number;
  discountAmount?: number;
  lateFeeAmount?: number;
  amountDue?: number;
  amountPaid?: number;
  balance?: number;
  dueDate?: string | null;
  isOverdue?: boolean;
  isEarlyDiscountEligible?: boolean;
  earlyDiscountAmount?: number;
}

export interface StudentFeeStatusResponse {
  studentId: number;
  studentName: string;
  grade: string;
  parentName: string;
  parentPhone: string;
  hasBus: boolean;
  isActive: boolean;
  excludeFromSiblingDiscount?: boolean;
  currentMonth: number;
  currentYear: number;
  currentMonthName: string;
  currentMonthFees: FeeStatusItem[];
  totalOwedThisMonth: number;
  totalPaidThisMonth: number;
  fullyPaidThisMonth: boolean;
  allowPartialPayments?: boolean;
  minPartialAmount?: number;
  paymentHistory: PaymentResponse[];
  totalPaidAllTime: number;
  totalPaymentsCount: number;
}

export interface ParentProfileResponse {
  id: number;
  name: string;
  phone: string;
  preferredLanguage?: string;
  role: 'PARENT';
  isActive: boolean;
  createdAt: string;
  students: LinkedStudentInfo[];
  totalPaidAllTime: number;
  totalPaymentsCount: number;
}

export interface ChangePinRequest {
  currentPin: string;
  newPin: string;
  confirmPin: string;
}

