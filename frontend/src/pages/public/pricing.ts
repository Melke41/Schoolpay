export const base = 1500;
export const included = 250;
export const additional = 5;
export const money = (n: number) => 'ETB ' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function monthlyRate(count: number) {
  if (!Number.isSafeInteger(count) || count < 0) throw new RangeError('Invalid enrollment');
  return base + Math.max(count - included, 0) * additional;
}

export function estimate(count: number, tuition: number, hours: number, wage: number, percent: number) {
  const monthly = monthlyRate(count);
  const labor = hours * wage;
  const saved = labor * percent / 100;
  return { monthly, volume: count * tuition, labor, saved, net: saved - monthly,
    breakEvenHours: wage > 0 ? Math.ceil(monthly * 100 / wage) / 100 : null };
}
