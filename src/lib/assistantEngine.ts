import { Customer, Transaction } from '../types';
import { extractDateFromSpokenText } from './dateParser';

export type AssistantField = 'customer' | 'weight' | 'measurement' | 'rate' | 'confirm';

export interface AssistantDraft {
  customerId: string;
  customerName: string;
  weight: number | null;
  measurement: string;
  spokenRateOverride: number | null;
  fabricType: string;
  date: string;
  isCredit: boolean;
}

export interface AssistantTurnResult {
  intent: 'entry_update' | 'confirm_save' | 'cancel' | 'correction' | 'chatter';
  isChatter: boolean;
  matchedCustomerId?: string;
  spokenCustomerText?: string;
  weight?: number;
  measurement?: string;
  rate?: number;
  date?: string;
  isCredit?: boolean;
  fabricType?: string;
}

export interface ResolvedRate {
  rate: number;
  isDefault: boolean;
  sourceLabel: string;
}

const ALIAS_STORAGE_KEY = 'kathir_assistant_customer_aliases_v1';

const STOPWORDS = new Set([
  'hello', 'hi', 'hey', 'how', 'are', 'you', 'good', 'morning', 'evening', 'night', 'afternoon',
  'thanks', 'thank', 'please', 'what', 'when', 'where', 'why', 'who', 'the', 'and', 'for', 'with',
  'from', 'that', 'this', 'have', 'has', 'had', 'was', 'were', 'been', 'will', 'would', 'could',
  'should', 'can', 'may', 'not', 'but', 'yes', 'no', 'ok', 'okay', 'save', 'cancel', 'clear',
  'reset', 'discard', 'change', 'update', 'make', 'set', 'weight', 'kilo', 'kilos', 'kg', 'kgs',
  'size', 'width', 'inch', 'inches', 'cm', 'cms', 'measurement', 'rate', 'price', 'rupees', 'rupee',
  'rs', 'credit', 'paid', 'cash', 'unpaid', 'today', 'yesterday', 'fine', 'polyester', 'fabric',
  'point', 'dot', 'to', 'of', 'in', 'on', 'at', 'is', 'it', 'my', 'me', 'we', 'us', 'all', 'one',
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'twenty', 'thirty'
]);

// --- ALIAS PERSISTENCE ---

export function loadCustomerAliases(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(ALIAS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

export function learnCustomerAlias(
  currentMap: Record<string, string[]>,
  customerId: string,
  spokenText: string,
  canonicalName: string
): Record<string, string[]> {
  const cleaned = spokenText.trim().replace(/[.,!?;:]+$/g, '').trim();
  if (!cleaned || cleaned.length < 2 || cleaned.length > 40) return currentMap;
  if (/^\d+(\.\d+)?$/.test(cleaned)) return currentMap;

  const lower = cleaned.toLowerCase();
  if (STOPWORDS.has(lower)) return currentMap;
  if (lower === canonicalName.trim().toLowerCase()) return currentMap;

  const existing = currentMap[customerId] || [];
  if (existing.some(a => a.toLowerCase() === lower)) return currentMap;

  const updated = {
    ...currentMap,
    [customerId]: [cleaned, ...existing].slice(0, 12)
  };
  try {
    localStorage.setItem(ALIAS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
  return updated;
}

// --- TAMIL TO LATIN PHONETIC TRANSLITERATION (for local customer matching) ---

const TAMIL_VOWELS: Record<string, string> = {
  'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ee', 'உ': 'u', 'ஊ': 'oo',
  'எ': 'e', 'ஏ': 'e', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'o', 'ஔ': 'au'
};

const TAMIL_CONSONANTS: Record<string, string> = {
  'க': 'k', 'ங': 'ng', 'ச': 's', 'ஞ': 'nj', 'ட': 't', 'ண': 'n',
  'த': 'th', 'ந': 'n', 'ன': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y',
  'ர': 'r', 'ற': 'r', 'ல': 'l', 'ள': 'l', 'ழ': 'zh', 'வ': 'v',
  'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h'
};

const TAMIL_VOWEL_SIGNS: Record<string, string> = {
  'ா': 'a', 'ி': 'i', 'ீ': 'ee', 'ு': 'u', 'ூ': 'oo',
  'ெ': 'e', 'ே': 'e', 'ை': 'ai', 'ொ': 'o', 'ோ': 'o', 'ௌ': 'au',
  '்': '' // virama suppresses inherent 'a'
};

export function transliterateTamilToLatin(input: string): string {
  let out = '';
  const chars = Array.from(input);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (TAMIL_VOWELS[ch]) {
      out += TAMIL_VOWELS[ch];
    } else if (TAMIL_CONSONANTS[ch]) {
      const next = chars[i + 1];
      if (next && next in TAMIL_VOWEL_SIGNS) {
        out += TAMIL_CONSONANTS[ch] + TAMIL_VOWEL_SIGNS[next];
        i++;
      } else {
        out += TAMIL_CONSONANTS[ch] + 'a';
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizePhonetic(str: string): string {
  const latin = /[\u0B80-\u0BFF]/.test(str) ? transliterateTamilToLatin(str) : str;
  return latin
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/th/g, 't')
    .replace(/ph/g, 'p')
    .replace(/sh/g, 's')
    .replace(/zh/g, 'l')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/g/g, 'k')
    .replace(/d/g, 't')
    .replace(/b/g, 'p')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

// --- NUMBER WORDS TO DIGITS (ENGLISH + TAMIL) ---

const EN_ONES: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19
};

const EN_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90
};

const TA_NUMBERS: Array<[RegExp, string]> = [
  [/பத்தரை|பத்து\s*அரை/g, '10.5'],
  [/ஒன்றரை|ஒன்னரை/g, '1.5'],
  [/இரண்டரை|ரெண்டரை/g, '2.5'],
  [/மூன்றரை|மூணரை/g, '3.5'],
  [/நான்கரை|நாலரை/g, '4.5'],
  [/ஐந்தரை|அஞ்சரை/g, '5.5'],
  [/இருபத்தைந்து|இருபத்தி\s*அஞ்சு|இருபத்தி\s*ஐந்து/g, '25'],
  [/இருபத்து\s*நான்கு|இருபத்தி\s*நாலு/g, '24'],
  [/இருபத்து\s*மூன்று|இருபத்தி\s*மூணு/g, '23'],
  [/இருபத்து\s*இரண்டு|இருபத்தி\s*ரெண்டு/g, '22'],
  [/இருபத்து\s*ஒன்று|இருபத்தி\s*ஒன்னு/g, '21'],
  [/இருபது/g, '20'],
  [/பத்தொன்பது/g, '19'],
  [/பதினெட்டு/g, '18'],
  [/பதினேழு/g, '17'],
  [/பதினாறு/g, '16'],
  [/பதினைந்து|பதினஞ்சு/g, '15'],
  [/பதினான்கு|பதினாலு/g, '14'],
  [/பதிமூன்று|பதிமூணு/g, '13'],
  [/பன்னிரண்டு|பன்னெண்டு/g, '12'],
  [/பதினொன்று|பதினொன்னு/g, '11'],
  [/பத்து/g, '10'],
  [/ஒன்பது/g, '9'],
  [/எட்டு/g, '8'],
  [/ஏழு/g, '7'],
  [/ஆறு/g, '6'],
  [/ஐந்து|அஞ்சு/g, '5'],
  [/நான்கு|நாலு/g, '4'],
  [/மூன்று|மூணு/g, '3'],
  [/இரண்டு|ரெண்டு/g, '2'],
  [/ஒன்று|ஒன்னு|ஒரு/g, '1'],
  [/முப்பது/g, '30'],
  [/நாற்பது|நாப்பது/g, '40'],
  [/ஐம்பது|அம்பது/g, '50'],
  [/நூறு/g, '100'],
  [/அரை/g, '0.5'],
  [/கால்/g, '0.25'],
  [/முக்கால்/g, '0.75'],
  [/புள்ளி/g, ' point ']
];

export function normalizeSpokenNumbers(input: string): string {
  let text = input;

  // 1. Replace Tamil number words first
  for (const [pattern, replacement] of TA_NUMBERS) {
    text = text.replace(pattern, ` ${replacement} `);
  }

  // 2. Replace English compound tens+ones (e.g., "twenty five" -> "25")
  const tokens = text.split(/\s+/).filter(Boolean);
  const converted: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    const clean = raw.toLowerCase().replace(/[.,!?;:]+$/g, '');
    const nextRaw = tokens[i + 1] || '';
    const nextClean = nextRaw.toLowerCase().replace(/[.,!?;:]+$/g, '');

    if (clean in EN_TENS) {
      if (nextClean in EN_ONES && EN_ONES[nextClean] < 10) {
        converted.push(String(EN_TENS[clean] + EN_ONES[nextClean]));
        i++;
      } else {
        converted.push(String(EN_TENS[clean]));
      }
      continue;
    }

    if (clean in EN_ONES) {
      // Handle "half" after a number e.g. "ten and a half" -> simplified handled below
      converted.push(String(EN_ONES[clean]));
      continue;
    }

    if (clean === 'half') {
      converted.push('0.5');
      continue;
    }

    converted.push(raw);
  }

  let joined = converted.join(' ');

  // 3. Join decimals spoken as "3 point 2" or "3 dot 2" -> "3.2"
  joined = joined.replace(/(\d+)\s+(?:point|dot)\s+(\d+)/gi, '$1.$2');
  // Also join "10 0.5" or "10 and 0.5" -> "10.5"
  joined = joined.replace(/(\d+)\s+(?:and\s+)?0\.5\b/gi, (_, whole) => `${whole}.5`);

  return joined.replace(/\s+/g, ' ').trim();
}

// --- CUSTOMER MATCHING ---

export interface CustomerMatch {
  customer: Customer;
  matchedText: string;
  isAliasOrFuzzy: boolean;
}

export function matchCustomerInText(
  rawText: string,
  customers: Customer[],
  aliases: Record<string, string[]>
): CustomerMatch | null {
  if (!rawText.trim() || customers.length === 0) return null;

  const lowerRaw = rawText.toLowerCase();
  const normalizedRaw = normalizePhonetic(rawText);

  let best: { match: CustomerMatch; score: number } | null = null;

  const consider = (candidate: CustomerMatch, score: number) => {
    if (!best || score > best.score) {
      best = { match: candidate, score };
    }
  };

  for (const cust of customers) {
    const fullName = cust.name.trim();
    if (!fullName) continue;
    const fullLower = fullName.toLowerCase();

    // 1. Exact full-name substring match
    const fullIdx = lowerRaw.indexOf(fullLower);
    if (fullIdx !== -1) {
      consider(
        {
          customer: cust,
          matchedText: rawText.slice(fullIdx, fullIdx + fullName.length),
          isAliasOrFuzzy: false
        },
        100 + fullName.length
      );
      continue;
    }

    // 2. Exact saved alias match
    const custAliases = aliases[cust.id] || [];
    for (const alias of custAliases) {
      const aLower = alias.toLowerCase();
      const idx = lowerRaw.indexOf(aLower);
      if (idx !== -1) {
        consider(
          {
            customer: cust,
            matchedText: rawText.slice(idx, idx + alias.length),
            isAliasOrFuzzy: true
          },
          95 + alias.length
        );
      }
    }

    // 3. First name / distinct word match (length >= 3)
    const nameWords = fullName.split(/\s+/).filter(w => w.length >= 3 && !STOPWORDS.has(w.toLowerCase()));
    const rawTokens = rawText.split(/\s+/).filter(Boolean);

    for (const nWord of nameWords) {
      const nLower = nWord.toLowerCase();
      const nPhon = normalizePhonetic(nWord);

      for (const token of rawTokens) {
        const cleanTok = token.replace(/[.,!?;:'"()]+/g, '');
        if (!cleanTok || /^\d+(\.\d+)?$/.test(cleanTok)) continue;
        const tLower = cleanTok.toLowerCase();
        if (STOPWORDS.has(tLower)) continue;

        // Exact token match
        if (tLower === nLower) {
          consider(
            { customer: cust, matchedText: cleanTok, isAliasOrFuzzy: false },
            90 + nLower.length
          );
          continue;
        }

        // Phonetic / Tamil transliteration match
        const tPhon = normalizePhonetic(cleanTok);
        if (!tPhon || tPhon.length < 3 || !nPhon || nPhon.length < 3) continue;

        if (tPhon === nPhon) {
          consider(
            { customer: cust, matchedText: cleanTok, isAliasOrFuzzy: true },
            85 + nPhon.length
          );
          continue;
        }

        // Fuzzy Levenshtein match on phonetic forms
        const maxDist = Math.max(nPhon.length, tPhon.length) >= 6 ? 2 : 1;
        const dist = levenshtein(tPhon, nPhon);
        const similarity = 1 - dist / Math.max(nPhon.length, tPhon.length);
        if (dist <= maxDist && similarity >= 0.72) {
          consider(
            { customer: cust, matchedText: cleanTok, isAliasOrFuzzy: true },
            70 + similarity * 15
          );
        }
      }
    }

    // 4. Full phonetic name match (for Tamil full names like "அருண் டெக்ஸ்டைல்ஸ்")
    const fullPhon = normalizePhonetic(fullName);
    if (fullPhon.length >= 4 && normalizedRaw.includes(fullPhon)) {
      consider(
        { customer: cust, matchedText: rawText.trim(), isAliasOrFuzzy: true },
        88 + fullPhon.length
      );
    }
  }

  return best ? best.match : null;
}

// --- VOICE DEFAULT RATE SETTING & CUSTOMER USUAL RATE RESOLUTION ---

export const VOICE_DEFAULT_RATE_KEY = 'voice_default_rate';

export function getVoiceDefaultRate(): number {
  try {
    const raw = localStorage.getItem(VOICE_DEFAULT_RATE_KEY);
    if (raw !== null) {
      const parsed = parseFloat(raw);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    } else {
      localStorage.setItem(VOICE_DEFAULT_RATE_KEY, '18');
    }
  } catch {
    // ignore storage errors
  }
  return 18;
}

export function setVoiceDefaultRate(rate: number): number {
  const valid = !isNaN(rate) && rate > 0 ? rate : 18;
  try {
    localStorage.setItem(VOICE_DEFAULT_RATE_KEY, String(valid));
  } catch {
    // ignore storage errors
  }
  return valid;
}

function getTxRecencyMs(tx: Transaction): number {
  if (tx.createdAt) {
    const t = new Date(tx.createdAt).getTime();
    if (!isNaN(t)) return t;
  }
  if (tx.date && /^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
    const t = new Date(tx.date + 'T12:00:00').getTime();
    if (!isNaN(t)) return t;
  }
  if (tx.updatedAt) {
    const t = new Date(tx.updatedAt).getTime();
    if (!isNaN(t)) return t;
  }
  return 0;
}

/**
 * Resolves the active voice entry rate in strict priority order:
 * 0. Explicit spoken rate override for this entry only (from explicit rate word like "rate 20")
 * a. Most frequently used rate in this customer's last 20 cutting entries (ties broken by most recent)
 * b. Customer's own custom rate if set (when no past cutting entries exist)
 * c. Stored voice_default_rate setting (default 18)
 * Fabric default rates are intentionally ignored in voice mode.
 */
export function resolveAssistantRate(
  customer: Customer | null,
  transactions: Transaction[],
  spokenRateOverride: number | null
): ResolvedRate {
  if (spokenRateOverride !== null && spokenRateOverride > 0) {
    return {
      rate: spokenRateOverride,
      isDefault: false,
      sourceLabel: 'custom'
    };
  }

  if (customer) {
    // a. Most frequently used rate in customer's last 20 cutting entries (tie -> most recent)
    const recentCutting = (transactions || [])
      .filter(
        t =>
          t.customerId === customer.id &&
          t.type === 'cutting' &&
          typeof t.rate === 'number' &&
          t.rate > 0
      )
      .sort((a, b) => getTxRecencyMs(b) - getTxRecencyMs(a))
      .slice(0, 20);

    if (recentCutting.length > 0) {
      const freqMap = new Map<number, { count: number; mostRecentMs: number; firstIdx: number }>();

      recentCutting.forEach((tx, idx) => {
        const r = Number(tx.rate);
        const recency = getTxRecencyMs(tx);
        const existing = freqMap.get(r);
        if (!existing) {
          freqMap.set(r, { count: 1, mostRecentMs: recency, firstIdx: idx });
        } else {
          existing.count += 1;
          if (recency > existing.mostRecentMs) {
            existing.mostRecentMs = recency;
          }
        }
      });

      let bestRate = Number(recentCutting[0].rate);
      let bestCount = -1;
      let bestRecent = -1;
      let bestIdx = Number.MAX_SAFE_INTEGER;

      for (const [rateVal, stat] of freqMap.entries()) {
        if (
          stat.count > bestCount ||
          (stat.count === bestCount && stat.mostRecentMs > bestRecent) ||
          (stat.count === bestCount && stat.mostRecentMs === bestRecent && stat.firstIdx < bestIdx)
        ) {
          bestRate = rateVal;
          bestCount = stat.count;
          bestRecent = stat.mostRecentMs;
          bestIdx = stat.firstIdx;
        }
      }

      return {
        rate: bestRate,
        isDefault: true,
        sourceLabel: 'usual'
      };
    }

    // b. If no past cutting entries, use customer's own custom rate if one is set
    if (customer.customRates) {
      const entries = Object.values(customer.customRates).filter(
        (v): v is number => typeof v === 'number' && v > 0
      );
      if (entries.length > 0) {
        return {
          rate: entries[0],
          isDefault: true,
          sourceLabel: 'usual'
        };
      }
    }
  }

  // c. Fallback to voice_default_rate setting (default 18)
  return {
    rate: getVoiceDefaultRate(),
    isDefault: true,
    sourceLabel: 'usual'
  };
}

export function hasExplicitRateWord(text: string): boolean {
  return /(?:₹|\b(?:rate|price|rs\.?|rupees?|rupee|per\s*kg)\b|\/kg|(?:^|\s)(?:ரேட்|விலை|ரூபாய்)(?=$|[\s.,!?;:\d]))/i.test(text);
}

// --- LOCAL DETERMINISTIC VOICE TURN PARSER ---

const WEIGHT_BEFORE_RE = /(?:(?:\b(?:weight|wt)\b)|(?:(?:^|\s)(?:எடை|வெயிட்)))\s*(?:is|to|=|:)?$/i;
const WEIGHT_AFTER_RE = /^(?:(?:kg|kgs|kilo|kilos|kilogram|kilograms)\b|(?:கிலோ)(?=$|[\s.,!?;:]))/i;

const MEAS_BEFORE_RE = /(?:(?:\b(?:size|width|measurement|spec)\b)|(?:(?:^|\s)(?:அளவு|சைஸ்|அகலம்)))\s*(?:is|to|=|:)?$/i;
const MEAS_AFTER_RE = /^(?:(?:inch|inches|in|cm|cms|centimeter|centimeters)\b|(?:இன்ச்|செ\.?மீ)(?=$|[\s.,!?;:]))/i;

const RATE_BEFORE_RE = /(?:₹|(?:\b(?:rate|price|rs\.?|rupees?)\b)|(?:(?:^|\s)(?:ரேட்|விலை|ரூபாய்)))\s*(?:is|to|=|:)?$/i;
const RATE_AFTER_RE = /^(?:(?:rs\.?|rupees?|rupee|\/kg|per\s*kg)\b|(?:ரூபாய்|ரேட்)(?=$|[\s.,!?;:]))/i;

const SAVE_ONLY_RE = /^(?:save|save\s+it|save\s+entry|ok|okay|yes|yeah|yep|yup|confirm|done|correct|right|சேவ்|சேவ்\s*பண்ணு|சேவ்\s*பண்ணுங்க|சரி|ஆமா|ஆமாம்|ஓகே)[.!?,\s]*$/i;
const CANCEL_ONLY_RE = /^(?:cancel|discard|clear|reset|never\s*mind|no|nope|delete|வேண்டாம்|வேணாம்|கேன்சல்|இல்லை)[.!?,\s]*$/i;
const CORRECTION_HINT_RE = /(?:\b(?:change|update|make|set|fix|correct|replace)\b|(?:^|\s)(?:மாத்து|மாற்று)(?=$|[\s.,!?;:]))/i;

function hasExplicitDateMarker(raw: string): boolean {
  return /\b(today|yesterday|day\s+before|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b|நேற்று|இன்று|\d{1,2}[/-]\d{1,2}/i.test(raw);
}

export function parseAssistantTurnLocal(
  rawUtterance: string,
  currentDraft: AssistantDraft,
  askedField: AssistantField | null,
  customers: Customer[],
  aliases: Record<string, string[]>
): AssistantTurnResult {
  const trimmed = rawUtterance.trim();
  if (!trimmed) {
    return { intent: 'chatter', isChatter: true };
  }

  // 1. Direct Cancel / Save commands (only when the whole utterance is a command)
  if (CANCEL_ONLY_RE.test(trimmed)) {
    return { intent: 'cancel', isChatter: false };
  }
  if (SAVE_ONLY_RE.test(trimmed)) {
    return { intent: 'confirm_save', isChatter: false };
  }

  // Normalize spoken Tamil/English number words to digits
  let workingText = normalizeSpokenNumbers(trimmed);

  const result: AssistantTurnResult = {
    intent: CORRECTION_HINT_RE.test(trimmed) ? 'correction' : 'entry_update',
    isChatter: false
  };

  let extractedAnything = false;

  // 2. Credit / Paid status (Default is Credit; only explicit paid/cash/பணம்/காசு switches to Paid)
  if (/(?:\b(?:paid|cash|cash\s*paid|settled)\b|(?:^|\s)(?:பணம்|காசு|கட்டிவிட்டார்)(?=$|[\s.,!?;:]))/i.test(trimmed)) {
    result.isCredit = false;
    extractedAnything = true;
  } else if (/(?:\b(?:credit|unpaid|pending|due|udhaar)\b|(?:^|\s)(?:கடன்|பாக்கி)(?=$|[\s.,!?;:]))/i.test(trimmed)) {
    result.isCredit = true;
    extractedAnything = true;
  }

  // 3. Fabric type (only if explicitly spoken)
  if (/\b(polyester|poly)\b|பாலியஸ்டர்/i.test(trimmed)) {
    result.fabricType = 'Polyester';
    extractedAnything = true;
  } else if (/\b(fine\s+fabric|fine)\b|ஃபைன்/i.test(trimmed)) {
    result.fabricType = 'Fine Fabric';
    extractedAnything = true;
  }

  // 4. Date (only if explicit date marker present so numbers aren't misread as dates)
  if (hasExplicitDateMarker(trimmed)) {
    const extractedDate = extractDateFromSpokenText(trimmed, currentDraft.date);
    if (extractedDate.matched && extractedDate.date) {
      result.date = extractedDate.date;
      extractedAnything = true;
      workingText = normalizeSpokenNumbers(extractedDate.strippedText);
    }
  }

  // 5. Match customer from original text (before number-word normalization mangles names)
  const customerMatch = matchCustomerInText(trimmed, customers, aliases);
  if (customerMatch) {
    result.matchedCustomerId = customerMatch.customer.id;
    result.spokenCustomerText = customerMatch.matchedText;
    extractedAnything = true;
    // Remove matched customer text from workingText so any embedded digits aren't double-counted
    const escaped = customerMatch.matchedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    workingText = workingText.replace(new RegExp(escaped, 'i'), ' ');
  }

  // 6. Extract numbers with adjacent unit/label context
  interface NumberToken {
    value: number;
    rawValue: string;
    taggedField: 'weight' | 'measurement' | 'rate' | null;
    unitSuffix?: string;
  }

  const numberTokens: NumberToken[] = [];
  const numRegex = /\d+(?:\.\d+)?/g;
  let match: RegExpExecArray | null;

  while ((match = numRegex.exec(workingText)) !== null) {
    const rawNum = match[0];
    const numVal = parseFloat(rawNum);
    if (isNaN(numVal) || numVal <= 0) continue;

    const startIdx = match.index;
    const endIdx = startIdx + rawNum.length;

    const beforeChunk = workingText.slice(Math.max(0, startIdx - 24), startIdx).trim();
    const afterChunk = workingText.slice(endIdx, Math.min(workingText.length, endIdx + 20)).trim();

    let taggedField: 'weight' | 'measurement' | 'rate' | null = null;
    let unitSuffix: string | undefined;

    // Check following unit first (strongest signal: "10 kilo", "3.2 inch", "18 rupees")
    const afterWeight = afterChunk.match(WEIGHT_AFTER_RE);
    const afterMeas = afterChunk.match(MEAS_AFTER_RE);
    const afterRate = afterChunk.match(RATE_AFTER_RE);

    if (afterWeight) {
      taggedField = 'weight';
    } else if (afterMeas) {
      taggedField = 'measurement';
      const u = afterMeas[0].toLowerCase();
      if (u.startsWith('in') || u.includes('இன்ச்')) unitSuffix = 'inch';
      else if (u.startsWith('cm') || u.includes('செ')) unitSuffix = 'cm';
    } else if (afterRate) {
      taggedField = 'rate';
    } else if (RATE_BEFORE_RE.test(beforeChunk)) {
      taggedField = 'rate';
    } else if (WEIGHT_BEFORE_RE.test(beforeChunk)) {
      taggedField = 'weight';
    } else if (MEAS_BEFORE_RE.test(beforeChunk)) {
      taggedField = 'measurement';
    }

    numberTokens.push({
      value: numVal,
      rawValue: rawNum,
      taggedField,
      unitSuffix
    });
  }

  // 7. Assign unit-tagged numbers first
  const unitlessTokens: NumberToken[] = [];
  for (const tok of numberTokens) {
    if (tok.taggedField === 'weight') {
      result.weight = tok.value;
      extractedAnything = true;
    } else if (tok.taggedField === 'measurement') {
      result.measurement = tok.unitSuffix ? `${tok.rawValue} ${tok.unitSuffix}` : tok.rawValue;
      extractedAnything = true;
    } else if (tok.taggedField === 'rate') {
      result.rate = tok.value;
      extractedAnything = true;
    } else {
      unitlessTokens.push(tok);
    }
  }

  // 8. Assign unitless (bare) numbers — ONLY to weight and measurement!
  // A bare number MUST NEVER change the rate; rate changes ONLY via explicit rate words ("rate 20", "ரேட் 20", "20 rupees").
  if (unitlessTokens.length > 0) {
    const isSingleNumberAnswer =
      unitlessTokens.length === 1 &&
      numberTokens.length === 1 &&
      !customerMatch &&
      (askedField === 'weight' || askedField === 'measurement');

    if (isSingleNumberAnswer) {
      const tok = unitlessTokens[0];
      if (askedField === 'weight') {
        result.weight = tok.value;
      } else if (askedField === 'measurement') {
        result.measurement = tok.rawValue;
      }
      extractedAnything = true;
    } else {
      const isFreshTuple = Boolean(
        customerMatch ||
        (result.weight !== undefined && unitlessTokens.length >= 1) ||
        unitlessTokens.length >= 2
      );

      const hasWeightNow = result.weight !== undefined || (!isFreshTuple && currentDraft.weight !== null);
      const hasMeasNow = result.measurement !== undefined || (!isFreshTuple && Boolean(currentDraft.measurement));

      const queue: Array<'weight' | 'measurement'> = [];
      if (!hasWeightNow) queue.push('weight');
      if (!hasMeasNow) queue.push('measurement');

      for (let i = 0; i < unitlessTokens.length && i < queue.length; i++) {
        const target = queue[i];
        const tok = unitlessTokens[i];
        if (target === 'weight') {
          result.weight = tok.value;
          extractedAnything = true;
        } else if (target === 'measurement') {
          result.measurement = tok.rawValue;
          extractedAnything = true;
        }
      }
    }
  }

  // If only rate/weight/measurement was updated on an existing complete draft (e.g. "rate 20"), mark intent as correction
  if (
    extractedAnything &&
    !customerMatch &&
    result.intent === 'entry_update' &&
    currentDraft.weight !== null &&
    Boolean(currentDraft.measurement)
  ) {
    result.intent = 'correction';
  }

  // 9. If nothing actionable was extracted -> small talk / chatter (ignore silently!)
  if (!extractedAnything) {
    return { intent: 'chatter', isChatter: true };
  }

  return result;
}

// --- SHORT CONVERSATIONAL REPLY BUILDER ---

export function getNextFieldToFill(draft: AssistantDraft): AssistantField {
  if (!draft.customerId) return 'customer';
  if (draft.weight === null || draft.weight <= 0) return 'weight';
  if (!draft.measurement.trim()) return 'measurement';
  return 'confirm';
}

function formatNumSpeech(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

export function buildShortReply(
  draft: AssistantDraft,
  resolvedRate: ResolvedRate,
  language: 'en-IN' | 'ta-IN'
): { nextField: AssistantField; replyText: string } {
  const nextField = getNextFieldToFill(draft);
  const isTa = language === 'ta-IN';

  const parts: string[] = [];
  if (draft.customerName) {
    parts.push(draft.customerName);
  }
  if (draft.weight !== null && draft.weight > 0) {
    parts.push(isTa ? `${formatNumSpeech(draft.weight)} கிலோ` : `${formatNumSpeech(draft.weight)} kilo`);
  }
  if (draft.measurement.trim()) {
    parts.push(isTa ? `அளவு ${draft.measurement.trim()}` : `size ${draft.measurement.trim()}`);
  }

  if (nextField === 'confirm') {
    const total = Math.round((draft.weight || 0) * resolvedRate.rate);
    const paymentModeWord = draft.isCredit
      ? isTa
        ? 'கடன்'
        : 'credit'
      : isTa
        ? 'பணம்'
        : 'paid';
    const replyText = isTa
      ? `${draft.customerName}, ${formatNumSpeech(draft.weight || 0)} கிலோ, அளவு ${draft.measurement.trim()}, ரேட் ${formatNumSpeech(resolvedRate.rate)}, மொத்தம் ${total} ரூபாய், ${paymentModeWord}. சேவ் பண்ணவா?`
      : `${draft.customerName}, ${formatNumSpeech(draft.weight || 0)} kilo, size ${draft.measurement.trim()}, rate ${formatNumSpeech(resolvedRate.rate)}, total ${total} rupees, ${paymentModeWord}. Save?`;
    return { nextField, replyText };
  }

  const summaryPrefix = parts.length > 0 ? `${parts.join(', ')}. ` : '';

  if (nextField === 'customer') {
    return {
      nextField,
      replyText: `${summaryPrefix}${isTa ? 'எந்த கஸ்டமர்?' : 'Which customer?'}`
    };
  }

  if (nextField === 'weight') {
    return {
      nextField,
      replyText: `${summaryPrefix}${isTa ? 'எடை எவ்வளவு?' : 'Weight?'}`
    };
  }

  // nextField === 'measurement'
  return {
    nextField,
    replyText: `${summaryPrefix}${isTa ? 'அளவு?' : 'Size?'}`
  };
}
