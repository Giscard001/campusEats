export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeMatricule(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

/** Retourne YYYY-MM-DD en UTC+0 */
export function toApiDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Parse YYYY-MM-DD en Date UTC à 00:00:00.000Z */
export function parseApiDate(raw: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) {
    throw new Error(`Date invalide: ${raw}`);
  }
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  return new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
}

/**
 * RM-05 : Commande et annulation possibles jusqu'à `cutoffTime` (défaut 10:00 UTC)
 * le jour du repas.
 */
export function isPastCutoff(mealDateStr: string, cutoffTime = '10:00', now = new Date()): boolean {
  const todayStr = toApiDate(now);
  if (mealDateStr < todayStr) return true;
  if (mealDateStr > todayStr) return false;

  const [hStr, mStr] = cutoffTime.split(':');
  const parsedH = Number(hStr);
  const parsedM = Number(mStr);
  const cutoffHour = Number.isInteger(parsedH) ? parsedH : 10;
  const cutoffMin = Number.isInteger(parsedM) ? parsedM : 0;
  const cutoffUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), cutoffHour, cutoffMin, 0, 0);
  return now.getTime() > cutoffUtc;
}

/**
 * RM-10 / CA-6 : Ajoute N mois calendaires en ajustant la fin de mois
 * (ex: 31/12 + 2 mois -> 28 ou 29/02).
 */
export function addCalendarMonths(baseDate: Date, months: number): Date {
  const year = baseDate.getUTCFullYear();
  const month = baseDate.getUTCMonth();
  const day = baseDate.getUTCDate();

  const targetMonth = month + months;
  const targetYear = year + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;

  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  return new Date(
    Date.UTC(
      targetYear,
      normalizedMonth,
      clampedDay,
      baseDate.getUTCHours(),
      baseDate.getUTCMinutes(),
      baseDate.getUTCSeconds(),
      baseDate.getUTCMilliseconds(),
    ),
  );
}
