import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import { startOfDay as startOfDayFn, differenceInDays } from 'date-fns';

const TIMEZONE = 'Asia/Colombo';

export function startOfDay(date: Date | string, timezone: string = TIMEZONE): Date {
  const zonedDate = typeof date === 'string' ? new Date(date) : date;
  const zonedTime = toZonedTime(zonedDate, timezone);
  return startOfDayFn(zonedTime);
}

export function diffInDays(date1: Date | string, date2: Date | string, timezone: string = TIMEZONE): number {
  const d1 = startOfDay(date1, timezone);
  const d2 = startOfDay(date2, timezone);
  return differenceInDays(d1, d2);
}

export function getTodayInTimezone(timezone: string = TIMEZONE): Date {
  return startOfDay(new Date(), timezone);
}

/**
 * Get today's date formatted as YYYY-MM-DD in local timezone
 * This avoids timezone conversion issues with Date.toISOString()
 */
export function getTodayFormatted(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format a Date object as YYYY-MM-DD in local timezone
 */
export function formatDateLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface ExpiryStatus {
  isExpired: boolean;
  isExpiringSoon: boolean;
  daysLeft: number;
}

export function getExpiryStatus(expireDate: string | null | undefined, currentStock: number): ExpiryStatus | null {
  if (!expireDate || currentStock <= 0) {
    return null;
  }

  const today = getTodayInTimezone();
  const daysLeft = diffInDays(expireDate, today);

  return {
    isExpired: daysLeft < 0,
    isExpiringSoon: daysLeft >= 0 && daysLeft <= 5,
    daysLeft
  };
}
