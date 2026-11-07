export type CalendarType = 'ETHIOPIAN' | 'GREGORIAN';

export interface AcademicMonth {
  id: number;
  enName: string;
  amName: string;
}

export const ETHIOPIAN_MONTHS: AcademicMonth[] = [
  { id: 1, enName: 'Meskerem', amName: 'መስከረም' },
  { id: 2, enName: 'Tikimt', amName: 'ጥቅምት' },
  { id: 3, enName: 'Hidar', amName: 'ኅዳር' },
  { id: 4, enName: 'Tahsas', amName: 'ታኅሣሥ' },
  { id: 5, enName: 'Tir', amName: 'ጥር' },
  { id: 6, enName: 'Yakatit', amName: 'የካቲት' },
  { id: 7, enName: 'Megabit', amName: 'መጋቢት' },
  { id: 8, enName: 'Miazia', amName: 'ሚያዝያ' },
  { id: 9, enName: 'Ginbot', amName: 'ግንቦት' },
  { id: 10, enName: 'Sene', amName: 'ሰኔ' },
  { id: 11, enName: 'Hamle', amName: 'ሐምሌ' },
  { id: 12, enName: 'Nehase', amName: 'ነሐሴ' },
  { id: 13, enName: 'Pagume', amName: 'ጳጉሜ' },
];

export const GREGORIAN_MONTHS: AcademicMonth[] = [
  { id: 1, enName: 'January', amName: 'ጃንዩወሪ' },
  { id: 2, enName: 'February', amName: 'ፌብሩወሪ' },
  { id: 3, enName: 'March', amName: 'ማርች' },
  { id: 4, enName: 'April', amName: 'ኤፕሪል' },
  { id: 5, enName: 'May', amName: 'ሜይ' },
  { id: 6, enName: 'June', amName: 'ጁን' },
  { id: 7, enName: 'July', amName: 'ጁላይ' },
  { id: 8, enName: 'August', amName: 'ኦገስት' },
  { id: 9, enName: 'September', amName: 'ሴፕቴምበር' },
  { id: 10, enName: 'October', amName: 'ኦክቶበር' },
  { id: 11, enName: 'November', amName: 'ኖቬምበር' },
  { id: 12, enName: 'December', amName: 'ዲሴምበር' },
];

/**
 * Converts a Gregorian date into Julian Day Number (JDN).
 */
export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

/**
 * Converts a Julian Day Number (JDN) into an Ethiopian date.
 */
export function jdnToEthiopian(jdn: number): { year: number; month: number; day: number; isPagume: boolean } {
  const jdnOffset = jdn - 1723856;
  let r = jdnOffset % 1461;
  if (r < 0) {
    r += 1461;
  }
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year = 4 * Math.floor(jdnOffset / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day, isPagume: month === 13 };
}

/**
 * Converts a JS Date into Ethiopian date parts.
 */
export function toEthiopianDate(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  isPagume: boolean;
} {
  const jdn = gregorianToJdn(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return jdnToEthiopian(jdn);
}

/**
 * Returns current Ethiopian period information.
 */
export function getCurrentEthiopianPeriod(): {
  year: number;
  month: number;
  billingMonth: number;
  monthNameEn: string;
  monthNameAm: string;
} {
  const eth = toEthiopianDate();
  const billingMonth = Math.min(12, eth.month);
  const monthObj = ETHIOPIAN_MONTHS[eth.month - 1] || ETHIOPIAN_MONTHS[0];
  return {
    year: eth.year,
    month: eth.month,
    billingMonth,
    monthNameEn: monthObj.enName,
    monthNameAm: monthObj.amName,
  };
}

/**
 * Returns current period information based on the school's configured calendar type.
 */
export function getCurrentAcademicPeriod(calendarType: CalendarType = 'ETHIOPIAN') {
  if (calendarType === 'GREGORIAN') {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    const monthObj = GREGORIAN_MONTHS[month - 1] || GREGORIAN_MONTHS[0];
    return {
      year,
      month,
      billingMonth: month,
      monthNameEn: monthObj.enName,
      monthNameAm: monthObj.amName,
      formattedEn: `${monthObj.enName} ${year}`,
      formattedAm: `${monthObj.amName} ${year}`,
    };
  } else {
    const eth = getCurrentEthiopianPeriod();
    return {
      year: eth.year,
      month: eth.month,
      billingMonth: eth.billingMonth,
      monthNameEn: eth.monthNameEn,
      monthNameAm: eth.monthNameAm,
      formattedEn: `${eth.monthNameEn} ${eth.year}`,
      formattedAm: `${eth.monthNameAm} ${eth.year}`,
    };
  }
}

/**
 * Options array for select inputs (months 1-12 or 1-13).
 */
export function getAcademicMonthOptions(
  calendarType: CalendarType = 'ETHIOPIAN',
  lang: 'en' | 'am' = 'en'
): Array<{ value: number; label: string }> {
  const list = calendarType === 'GREGORIAN' ? GREGORIAN_MONTHS : ETHIOPIAN_MONTHS;
  return list.map((m) => ({
    value: m.id,
    label: lang === 'am' ? m.amName : m.enName,
  }));
}

/**
 * Year choices centered on the current academic year.
 */
export function getAcademicYearOptions(calendarType: CalendarType = 'ETHIOPIAN'): number[] {
  const current = getCurrentAcademicPeriod(calendarType).year;
  return [current - 2, current - 1, current, current + 1, current + 2];
}

/**
 * Format a billing period cleanly as "MonthName Year".
 */
export function formatBillingPeriod(
  month?: number | null,
  year?: number | null,
  calendarType: CalendarType = 'ETHIOPIAN',
  lang: 'en' | 'am' = 'en'
): string {
  if (!month || !year) return '-';
  const isAm = lang === 'am';
  if (calendarType === 'GREGORIAN') {
    const m = GREGORIAN_MONTHS[month - 1];
    const mName = m ? (isAm ? m.amName : m.enName) : `Month ${month}`;
    return `${mName} ${year}`;
  } else {
    const m = ETHIOPIAN_MONTHS[month - 1];
    const mName = m ? (isAm ? m.amName : m.enName) : `Month ${month}`;
    return `${mName} ${year}`;
  }
}
