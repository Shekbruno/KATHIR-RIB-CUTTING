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
