import type { StaffProfile } from './types';

const sections: Record<Exclude<StaffProfile, 'DIRECTOR'>, readonly string[]> = {
  CASHIER: ['dashboard', 'students', 'payments'],
  ACCOUNTANT: ['dashboard', 'students', 'payments', 'fees', 'analytics', 'reports'],
  REGISTRAR: ['students'],
  AUDITOR: ['audit-logs', 'analytics'],
};

export function canVisit(profile: StaffProfile | undefined, section: string) {
  return profile === 'DIRECTOR' || ['security', 'profile'].includes(section)
    || Boolean(profile && sections[profile]?.includes(section));
}

export function landingPage(profile?: StaffProfile) {
  return '/admin/' + (profile === 'DIRECTOR' ? 'dashboard' : (profile && sections[profile]?.[0]) || 'security');
}
