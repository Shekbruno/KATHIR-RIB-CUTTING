/**
 * Pricing Engine based on Cut Measurement (CM) and Fabric Category for Tiruppur Rib-Cutting.
 * 
 * Rules:
 * - Fine / Regular Fabrics (e.g. Rib 1x1, Rib 2x2, Lycra Rib, Collar, Fine Cotton, etc.):
 *   - Measurement >= 3.0 cm: ₹15 / kg
 *   - 2.5 cm <= Measurement <= 2.9 cm: ₹18 / kg
 *   - 2.0 cm <= Measurement <= 2.4 cm: ₹20 / kg
 *   - Measurement == 1.9 cm: ₹25 / kg
 *   - Measurement < 1.9 cm: ₹25 / kg (Base) + triggers Custom Price Input Bar (< 1.9cm Ultra Fine)
 * 
 * - Polyester Fabrics (e.g. Polyester Rib, Poly-Cotton, etc.):
 *   - Measurement >= 3.0 cm: ₹17 / kg
 *   - 2.5 cm <= Measurement <= 2.9 cm: ₹20 / kg
 *   - 2.0 cm <= Measurement <= 2.4 cm: ₹25 / kg
 *   - Measurement <= 1.9 cm: ₹25 / kg (and if < 1.9 cm, triggers Custom Price Input Bar)
 */

export interface PriceCalculationResult {
  rate: number;
  ruleLabel: string;
  isCustomRequired: boolean; // whether measurement < 1.9 cm requires/opens custom rate input
  parsedCm: number;
  isPolyester: boolean;
}

export function calculateMeasurementRate(
  measurementStr: string,
  fabricType: string
): PriceCalculationResult | null {
  if (!measurementStr || !measurementStr.trim()) return null;

  const cleanStr = measurementStr.trim().toLowerCase();
  
  // Skip if explicitly marked in inch / diameter
  if (cleanStr.includes('inch') || cleanStr.includes('dia') || cleanStr.includes('"')) {
    return null;
  }

  const numberMatch = cleanStr.match(/(\d+(?:\.\d+)?)/);
  if (!numberMatch) return null;

  const num = parseFloat(numberMatch[1]);
  
  // Cut measurements in CM are typically between 0.5 cm and 9.9 cm
  if (isNaN(num) || num <= 0 || num > 10) {
    return null;
  }

  const isPolyester = fabricType.toLowerCase().includes('poly');

  let rate = 0;
  let ruleLabel = '';
  let isCustomRequired = false;

  if (isPolyester) {
    if (num >= 3.0) {
      rate = 17;
      ruleLabel = 'Polyester ≥ 3.0 cm';
    } else if (num >= 2.5) {
      rate = 20;
      ruleLabel = 'Polyester 2.5 – 2.9 cm';
    } else if (num >= 2.0) {
      rate = 25;
      ruleLabel = 'Polyester 2.0 – 2.4 cm';
    } else {
      rate = 25;
      ruleLabel = num < 1.9 ? 'Polyester < 1.9 cm (Ultra Fine - Custom)' : 'Polyester 1.9 cm';
      if (num < 1.9) {
        isCustomRequired = true;
      }
    }
  } else {
    // Fine / Regular Fabric
    if (num >= 3.0) {
      rate = 15;
      ruleLabel = 'Fine Fabric ≥ 3.0 cm';
    } else if (num >= 2.5) {
      rate = 18;
      ruleLabel = 'Fine Fabric 2.5 – 2.9 cm';
    } else if (num >= 2.0) {
      rate = 20;
      ruleLabel = 'Fine Fabric 2.0 – 2.4 cm';
    } else if (Math.abs(num - 1.9) < 0.05) {
      rate = 25;
      ruleLabel = 'Fine Fabric 1.9 cm';
    } else {
      // num < 1.9
      rate = 25;
      ruleLabel = 'Fine Fabric < 1.9 cm (Ultra Fine - Custom)';
      if (num < 1.9) {
        isCustomRequired = true;
      }
    }
  }

  return {
    rate,
    ruleLabel,
    isCustomRequired,
    parsedCm: num,
    isPolyester
  };
}

export interface PastRateOption {
  rate: number;
  count: number;
  lastDate: string; // YYYY-MM-DD or ISO string
  lastTimestamp: number;
  lastFabricType?: string;
}

export interface CustomerMeasurementRateMatch {
  rate: number; // Most recently used rate for this customer + measurement
  lastDate: string; // YYYY-MM-DD or ISO string
  lastTimestamp: number;
  lastMeasurement: string; // Exact stored measurement text from the latest matching entry
  lastFabricType?: string;
  lastWeight?: number;
  count: number; // Total matching past cutting entries for this customer + measurement
  distinctRates: PastRateOption[]; // All distinct rates used for this measurement, newest first
  source: 'exact' | 'numeric';
}

interface ParsedMeasurement {
  normalized: string;
  numericValue: number | null;
  unit: 'cm' | 'inch' | 'none';
}

function parseMeasurement(raw: string): ParsedMeasurement {
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) {
    return { normalized: '', numericValue: null, unit: 'none' };
  }

  // Only parse as a pure numeric measurement when the whole string is "<number> [unit]"
  // so labels like "14x2" or "lot 24" fall back to exact text matching.
  const match = normalized.match(
    /^(\d+(?:\.\d+)?)\s*(cm|cms|centimeter|centimeters|centimetre|centimetres|inch|inches|in|dia|diameter|"|″)?$/i
  );

  if (!match) {
    return { normalized, numericValue: null, unit: 'none' };
  }

  const num = parseFloat(match[1]);
  if (isNaN(num) || num <= 0) {
    return { normalized, numericValue: null, unit: 'none' };
  }

  const unitToken = (match[2] || '').toLowerCase();
  let unit: 'cm' | 'inch' | 'none' = 'none';
  if (unitToken === 'cm' || unitToken === 'cms' || unitToken.startsWith('centimet')) {
    unit = 'cm';
  } else if (unitToken) {
    unit = 'inch';
  }

  return { normalized, numericValue: num, unit };
}

function getMeasurementMatchType(
  query: ParsedMeasurement,
  candidateRaw: string
): 'exact' | 'numeric' | null {
  if (!query.normalized || !candidateRaw || !candidateRaw.trim()) return null;
  const candidate = parseMeasurement(candidateRaw);
  if (!candidate.normalized) return null;

  if (query.normalized === candidate.normalized) {
    return 'exact';
  }

  if (query.numericValue !== null && candidate.numericValue !== null) {
    const sameNumber = Math.abs(query.numericValue - candidate.numericValue) < 0.001;
    const compatibleUnit =
      query.unit === candidate.unit || query.unit === 'none' || candidate.unit === 'none';
    if (sameNumber && compatibleUnit) {
      return 'numeric';
    }
  }

  return null;
}

function getTxSortTimestamp(dateStr: string | undefined, createdAt: string): number {
  const createdTime = Date.parse(createdAt);
  const createdDate = !isNaN(createdTime) ? new Date(createdTime) : null;

  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const hours = createdDate ? createdDate.getHours() : 0;
    const minutes = createdDate ? createdDate.getMinutes() : 0;
    const seconds = createdDate ? createdDate.getSeconds() : 0;
    const ms = createdDate ? createdDate.getMilliseconds() : 0;
    return new Date(y, m - 1, d, hours, minutes, seconds, ms).getTime();
  }

  return !isNaN(createdTime) ? createdTime : 0;
}

interface PastRateTransactionLike {
  id?: string;
  customerId: string;
  type: 'cutting' | 'payment';
  rate?: number;
  weight?: number;
  specification?: string;
  fabricType?: string;
  date?: string;
  createdAt: string;
  batchItems?: Array<{
    measurement?: string;
    rate?: number;
    weight: number;
  }>;
}

/**
 * Finds the past cutting rate(s) used for a specific customer and measurement.
 * Checks both single cutting entries (`specification` + `rate`) and batch items (`batchItems[].measurement` + `rate`).
 * Returns the most recently used rate (respecting backdated `tx.date`) along with any distinct past rates.
 */
export function findCustomerPastRateByMeasurement(
  transactions: PastRateTransactionLike[] | undefined | null,
  customerId: string | undefined | null,
  measurementStr: string | undefined | null,
  excludeTransactionId?: string
): CustomerMeasurementRateMatch | null {
  if (!transactions || !customerId || !measurementStr || !measurementStr.trim()) {
    return null;
  }

  const query = parseMeasurement(measurementStr);
  if (!query.normalized) return null;

  let latestMatch: {
    rate: number;
    lastDate: string;
    lastTimestamp: number;
    lastMeasurement: string;
    lastFabricType?: string;
    lastWeight?: number;
    source: 'exact' | 'numeric';
  } | null = null;

  let totalCount = 0;
  const distinctMap = new Map<number, PastRateOption>();

  const recordMatch = (
    rawMeas: string,
    rateVal: number,
    dateStr: string,
    timestamp: number,
    fabricType: string | undefined,
    weight: number | undefined,
    source: 'exact' | 'numeric'
  ) => {
    totalCount += 1;

    const existing = distinctMap.get(rateVal);
    if (!existing) {
      distinctMap.set(rateVal, {
        rate: rateVal,
        count: 1,
        lastDate: dateStr,
        lastTimestamp: timestamp,
        lastFabricType: fabricType
      });
    } else {
      existing.count += 1;
      if (timestamp > existing.lastTimestamp) {
        existing.lastTimestamp = timestamp;
        existing.lastDate = dateStr;
        existing.lastFabricType = fabricType;
      }
    }

    if (
      !latestMatch ||
      timestamp > latestMatch.lastTimestamp ||
      (timestamp === latestMatch.lastTimestamp && source === 'exact' && latestMatch.source === 'numeric')
    ) {
      latestMatch = {
        rate: rateVal,
        lastDate: dateStr,
        lastTimestamp: timestamp,
        lastMeasurement: rawMeas.trim(),
        lastFabricType: fabricType,
        lastWeight: weight,
        source
      };
    }
  };

  for (const tx of transactions) {
    if (tx.type !== 'cutting' || tx.customerId !== customerId) continue;
    if (excludeTransactionId && tx.id === excludeTransactionId) continue;

    const timestamp = getTxSortTimestamp(tx.date, tx.createdAt);
    const displayDate = tx.date && /^\d{4}-\d{2}-\d{2}$/.test(tx.date) ? tx.date : tx.createdAt;

    if (tx.batchItems && tx.batchItems.length > 0) {
      for (const item of tx.batchItems) {
        const rawMeas = item.measurement || tx.specification || '';
        const itemRate = typeof item.rate === 'number' && item.rate > 0 ? item.rate : tx.rate;
        if (!itemRate || itemRate <= 0) continue;

        const matchType = getMeasurementMatchType(query, rawMeas);
        if (matchType) {
          recordMatch(
            rawMeas,
            itemRate,
            displayDate,
            timestamp,
            tx.fabricType,
            item.weight,
            matchType
          );
        }
      }
    } else {
      if (!tx.rate || tx.rate <= 0 || !tx.specification) continue;
      const matchType = getMeasurementMatchType(query, tx.specification);
      if (matchType) {
        recordMatch(
          tx.specification,
          tx.rate,
          displayDate,
          timestamp,
          tx.fabricType,
          tx.weight,
          matchType
        );
      }
    }
  }

  const finalMatch: {
    rate: number;
    lastDate: string;
    lastTimestamp: number;
    lastMeasurement: string;
    lastFabricType?: string;
    lastWeight?: number;
    source: 'exact' | 'numeric';
  } | null = latestMatch;

  if (!finalMatch) return null;

  const distinctRates = Array.from(distinctMap.values()).sort(
    (a, b) => b.lastTimestamp - a.lastTimestamp
  );

  return {
    rate: finalMatch.rate,
    lastDate: finalMatch.lastDate,
    lastTimestamp: finalMatch.lastTimestamp,
    lastMeasurement: finalMatch.lastMeasurement,
    lastFabricType: finalMatch.lastFabricType,
    lastWeight: finalMatch.lastWeight,
    count: totalCount,
    distinctRates,
    source: finalMatch.source
  };
}

