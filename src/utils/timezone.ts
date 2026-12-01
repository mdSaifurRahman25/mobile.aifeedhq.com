export const COMMON_IANA_TIMEZONES = [
  'Asia/Dhaka',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
] as const;

export function getDeviceTimeZone(): string {
  try {
    if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    }
  } catch {
    // Ignore unsupported Intl environments
  }
  return 'UTC';
}

export function resolveDisplayTimeZone(preferredTimeZone?: string | null): string {
  const candidate = preferredTimeZone?.trim();
  if (candidate && candidate !== 'UTC') {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: candidate });
      return candidate;
    } catch {
      // Fallback to device timezone
    }
  }
  return getDeviceTimeZone();
}

export function formatDateTimeInZone(
  value: string | Date,
  preferredTimeZone?: string | null,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  const tz = resolveDisplayTimeZone(preferredTimeZone);
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: tz,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

const META_SESSION_EXPIRED_RE =
  /Session has expired on [A-Za-z]+,\s*(\d{2})-([A-Za-z]{3})-(\d{2,4})\s+(\d{2}):(\d{2}):(\d{2})\s+(PST|PDT|UTC|GMT)/i;

const MONTH_ABBR: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const META_TZ_OFFSET_MINUTES: Record<string, number> = {
  PST: -8 * 60,
  PDT: -7 * 60,
  UTC: 0,
  GMT: 0,
};

/**
 * Translates Meta's PST/PDT token expiration timestamps into the user's device/profile timezone.
 */
export function explainMetaTokenErrorInZone(
  errorLogs: string,
  preferredTimeZone?: string | null,
): string | null {
  const match = META_SESSION_EXPIRED_RE.exec(errorLogs);
  if (match) {
    const day = Number(match[1]);
    const monthIdx = MONTH_ABBR[match[2].toLowerCase()];
    const rawYear = Number(match[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = Number(match[6]);
    const tzAbbr = match[7].toUpperCase();
    const offsetMin = META_TZ_OFFSET_MINUTES[tzAbbr] ?? 0;

    if (monthIdx !== undefined) {
      const utcMs =
        Date.UTC(year, monthIdx, day, hour, minute, second) - offsetMin * 60 * 1000;
      const tz = resolveDisplayTimeZone(preferredTimeZone);
      const localFormatted = formatDateTimeInZone(new Date(utcMs), tz);
      return `Meta reports errors in ${tzAbbr}, which is ${localFormatted} (${tz}). This Page's short-lived token expired — open Channels and tap "OAuth Facebook" (or paste a non-expiring token) to reconnect.`;
    }
  }

  if (
    errorLogs.includes('Error validating access token') ||
    errorLogs.includes('Session has expired')
  ) {
    return 'This Facebook Page token expired. Open Channels and reconnect via "OAuth Facebook" for a non-expiring token.';
  }

  return null;
}
