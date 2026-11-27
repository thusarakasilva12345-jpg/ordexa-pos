/**
 * Timezone utility for Sri Lankan time (UTC+5:30)
 * Note: This always converts from UTC to Sri Lankan time regardless of server timezone
 */

/**
 * Get current date and time in Sri Lankan timezone
 * @returns Date object adjusted to Sri Lankan timezone
 */
export function getSriLankanTime(): Date {
  const now = new Date();
  // Always work from UTC timestamp
  const utcDate = new Date(now.toISOString());

  // Add Sri Lankan offset (5 hours 30 minutes)
  utcDate.setHours(utcDate.getHours() + 5);
  utcDate.setMinutes(utcDate.getMinutes() + 30);

  return utcDate;
}

/**
 * Get current date in YYYY-MM-DD format (Sri Lankan timezone)
 * @returns Date string in YYYY-MM-DD format
 */
export function getSriLankanDateString(): string {
  const now = new Date();

  // Work with UTC and add Sri Lankan offset
  const utcYear = now.getUTCFullYear();
  const utcMonth = now.getUTCMonth();
  const utcDate = now.getUTCDate();
  const utcHours = now.getUTCHours();
  const utcMinutes = now.getUTCMinutes();

  // Add 5 hours 30 minutes to UTC
  const sriLankanDate = new Date(Date.UTC(utcYear, utcMonth, utcDate, utcHours + 5, utcMinutes + 30));

  const year = sriLankanDate.getUTCFullYear();
  const month = String(sriLankanDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(sriLankanDate.getUTCDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/**
 * Get current time in HH:MM:SS format (Sri Lankan timezone)
 * @returns Time string in HH:MM:SS format
 */
export function getSriLankanTimeString(): string {
  const now = new Date();

  // Work with UTC and add Sri Lankan offset
  const utcYear = now.getUTCFullYear();
  const utcMonth = now.getUTCMonth();
  const utcDate = now.getUTCDate();
  const utcHours = now.getUTCHours();
  const utcMinutes = now.getUTCMinutes();
  const utcSeconds = now.getUTCSeconds();

  // Add 5 hours 30 minutes to UTC
  const sriLankanDate = new Date(Date.UTC(utcYear, utcMonth, utcDate, utcHours + 5, utcMinutes + 30, utcSeconds));

  const hours = String(sriLankanDate.getUTCHours()).padStart(2, '0');
  const minutes = String(sriLankanDate.getUTCMinutes()).padStart(2, '0');
  const seconds = String(sriLankanDate.getUTCSeconds()).padStart(2, '0');

  return `${hours}:${minutes}:${seconds}`;
}

/**
 * Get current date and time in YYYY-MM-DD HH:MM:SS format (Sri Lankan timezone)
 * @returns DateTime string in YYYY-MM-DD HH:MM:SS format
 */
export function getSriLankanDateTimeString(): string {
  // NOTE: Do NOT append +05:30 here - the routes (salesRoutes, purchaseRoutes) add it
  return `${getSriLankanDateString()} ${getSriLankanTimeString()}`;
}

/**
 * Get ISO string for Sri Lankan time
 * @returns ISO format string for Sri Lankan timezone
 */
export function getSriLankanISOString(): string {
  const sriLankanTime = getSriLankanTime();
  return sriLankanTime.toISOString();
}

/**
 * Convert a date to Sri Lankan date string
 * @param date Date object or date string
 * @returns Date string in YYYY-MM-DD format
 */
export function toSriLankanDateString(date: Date | string): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date;

  // Add Sri Lankan offset (5.5 hours) to the date
  const sriLankanTime = new Date(dateObj.getTime() + (5.5 * 60 * 60 * 1000));

  const year = sriLankanTime.getUTCFullYear();
  const month = String(sriLankanTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(sriLankanTime.getUTCDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}
/**
 * Convert a date to Sri Lankan date time string YYYY-MM-DD HH:MM:SS
 * @param date Date object
 * @returns DateTime string
 */
export function toSriLankanDateTimeString(date: Date): string {
  // Work with UTC and add Sri Lankan offset
  const utcYear = date.getUTCFullYear();
  const utcMonth = date.getUTCMonth();
  const utcDate = date.getUTCDate();
  const utcHours = date.getUTCHours();
  const utcMinutes = date.getUTCMinutes();
  const utcSeconds = date.getUTCSeconds();

  // Add 5 hours 30 minutes to UTC
  const sriLankanDate = new Date(Date.UTC(utcYear, utcMonth, utcDate, utcHours + 5, utcMinutes + 30, utcSeconds));

  const year = sriLankanDate.getUTCFullYear();
  const month = String(sriLankanDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(sriLankanDate.getUTCDate()).padStart(2, '0');
  const hours = String(sriLankanDate.getUTCHours()).padStart(2, '0');
  const minutes = String(sriLankanDate.getUTCMinutes()).padStart(2, '0');
  const seconds = String(sriLankanDate.getUTCSeconds()).padStart(2, '0');

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}
