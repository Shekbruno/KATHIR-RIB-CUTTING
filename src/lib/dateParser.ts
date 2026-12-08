/**
 * Smart local date parsing and formatting utilities for Kathir Rib Cutting Ledger.
 * Supports quick shorthand entries like "27", "27/11", "27-11", "today", "yesterday",
 * "27 nov", and standard "YYYY-MM-DD" strings without UTC timezone shifts.
 */

export function getTodayLocalDateStr(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayLocalDateStr(referenceDate: Date = new Date()): string {
  const yest = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - 1);
  return getTodayLocalDateStr(yest);
}

export function formatDateToDDMMYYYY(isoDateStr: string): string {
  if (!isoDateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDateStr)) {
    const [y, m, d] = isoDateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(isoDateStr);
  if (isNaN(dt.getTime())) return isoDateStr;
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
}

export function formatDateShortLabel(isoDateStr: string): string {
  if (!isoDateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDateStr)) {
    const [y, m, d] = isoDateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  const dt = new Date(isoDateStr);
  if (isNaN(dt.getTime())) return isoDateStr;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function buildValidatedIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2100) {
    return null;
  }
  const test = new Date(year, month - 1, day);
  if (
    test.getFullYear() !== year ||
    test.getMonth() !== month - 1 ||
    test.getDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

/**
 * Parses flexible date inputs:
 * - "today", "yesterday"
 * - "27" -> 27th of current month/year
 * - "27/11" or "27-11" or "27.11" -> 27 Nov of current year
 * - "27/11/26" or "27/11/2026" -> 27 Nov 2026
 * - "2026-11-27" -> 27 Nov 2026
 * - "27 nov" or "nov 27" or "27 nov 2026" -> 27 Nov 2026
 */
export function parseSmartDateInput(
  raw: string,
  referenceDate: Date = new Date()
): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim().toLowerCase();

  if (trimmed === 'today' || trimmed === 'tod') {
    return getTodayLocalDateStr(referenceDate);
  }
  if (trimmed === 'yesterday' || trimmed === 'yest') {
    return getYesterdayLocalDateStr(referenceDate);
  }

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;

  // YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    return buildValidatedIsoDate(
      parseInt(isoMatch[1], 10),
      parseInt(isoMatch[2], 10),
      parseInt(isoMatch[3], 10)
    );
  }

  // DD/MM/YYYY or DD/MM/YY
  const dmyFullMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyFullMatch) {
    let yr = parseInt(dmyFullMatch[3], 10);
    if (yr < 100) yr += 2000;
    return buildValidatedIsoDate(
      yr,
      parseInt(dmyFullMatch[2], 10),
      parseInt(dmyFullMatch[1], 10)
    );
  }

  // DD/MM or DD-MM or DD.MM
  const dmMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})$/);
  if (dmMatch) {
    return buildValidatedIsoDate(
      refYear,
      parseInt(dmMatch[2], 10),
      parseInt(dmMatch[1], 10)
    );
  }

  // Single day number like "27"
  const dayOnlyMatch = trimmed.match(/^(\d{1,2})$/);
  if (dayOnlyMatch) {
    return buildValidatedIsoDate(refYear, refMonth, parseInt(dayOnlyMatch[1], 10));
  }

  // "27 nov" / "27 november 2026"
  const dayMonthWordMatch = trimmed.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:\s+(\d{2,4}))?$/);
  if (dayMonthWordMatch && MONTH_MAP[dayMonthWordMatch[2]]) {
    let yr = dayMonthWordMatch[3] ? parseInt(dayMonthWordMatch[3], 10) : refYear;
    if (yr < 100) yr += 2000;
    return buildValidatedIsoDate(yr, MONTH_MAP[dayMonthWordMatch[2]], parseInt(dayMonthWordMatch[1], 10));
  }

  // "nov 27" / "november 27 2026"
  const monthDayWordMatch = trimmed.match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{2,4}))?$/);
  if (monthDayWordMatch && MONTH_MAP[monthDayWordMatch[1]]) {
    let yr = monthDayWordMatch[3] ? parseInt(monthDayWordMatch[3], 10) : refYear;
    if (yr < 100) yr += 2000;
    return buildValidatedIsoDate(yr, MONTH_MAP[monthDayWordMatch[1]], parseInt(monthDayWordMatch[2], 10));
  }

  return null;
}

/**
 * Extracts a spoken date from a natural voice phrase (e.g. "yesterday", "27/11", "27 nov", "date 27")
 * and returns the matched ISO date along with the text stripped of that date token so it won't confuse weight parsing.
 */
export function extractDateFromSpokenText(
  text: string,
  fallbackDate: string,
  referenceDate: Date = new Date()
): { date: string; matched: boolean; strippedText: string } {
  if (!text || !text.trim()) {
    return { date: fallbackDate, matched: false, strippedText: text };
  }

  // 1. "yesterday"
  if (/\byesterday\b/i.test(text)) {
    return {
      date: getYesterdayLocalDateStr(referenceDate),
      matched: true,
      strippedText: text.replace(/\byesterday\b/gi, ' ').trim(),
    };
  }

  // 2. "today"
  if (/\btoday\b/i.test(text)) {
    return {
      date: getTodayLocalDateStr(referenceDate),
      matched: true,
      strippedText: text.replace(/\btoday\b/gi, ' ').trim(),
    };
  }

  // 3. Explicit DD/MM/YYYY or DD/MM or DD-MM
  const slashMatch = text.match(/\b(\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?)\b/);
  if (slashMatch) {
    const parsed = parseSmartDateInput(slashMatch[1], referenceDate);
    if (parsed) {
      return {
        date: parsed,
        matched: true,
        strippedText: text.replace(slashMatch[0], ' ').trim(),
      };
    }
  }

  // 4. "27 nov" / "nov 27" / "27th november"
  const monthNamesPattern =
    '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const dayMonthRegex = new RegExp(`\\b(\\d{1,2}(?:st|nd|rd|th)?\\s+${monthNamesPattern}(?:\\s+\\d{2,4})?)\\b`, 'i');
  const dmWord = text.match(dayMonthRegex);
  if (dmWord) {
    const parsed = parseSmartDateInput(dmWord[1], referenceDate);
    if (parsed) {
      return {
        date: parsed,
        matched: true,
        strippedText: text.replace(dmWord[0], ' ').trim(),
      };
    }
  }

  const monthDayRegex = new RegExp(`\\b(${monthNamesPattern}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s+\\d{2,4})?)\\b`, 'i');
  const mdWord = text.match(monthDayRegex);
  if (mdWord) {
    const parsed = parseSmartDateInput(mdWord[1], referenceDate);
    if (parsed) {
      return {
        date: parsed,
        matched: true,
        strippedText: text.replace(mdWord[0], ' ').trim(),
      };
    }
  }

  // 5. Explicit "date 27" or "on 27th"
  const explicitDayMatch = text.match(/\b(?:date|on)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i);
  if (explicitDayMatch) {
    const parsed = parseSmartDateInput(explicitDayMatch[1], referenceDate);
    if (parsed) {
      return {
        date: parsed,
        matched: true,
        strippedText: text.replace(explicitDayMatch[0], ' ').trim(),
      };
    }
  }

  return { date: fallbackDate, matched: false, strippedText: text };
}
