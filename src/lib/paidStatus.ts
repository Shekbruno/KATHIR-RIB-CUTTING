/**
 * Shared Paid-entry detection & consistent visual styling across the entire app
 * (Ledger, Daily Journal, Customer Statement, Advanced page, Voice screen, Print/PDF/WhatsApp).
 *
 * About 95% of cutting entries are credit, so credit entries look plain with no tag.
 * Only entries explicitly marked `paid === true` get the soft green highlight + PAID chip.
 * Legacy entries without the `paid` field are treated as credit (plain).
 */

export function isEntryPaid(
  entry?: { paid?: boolean } | null
): boolean {
  return entry?.paid === true;
}

export function isBatchItemPaid(
  item?: { paid?: boolean } | null,
  parentTx?: { paid?: boolean } | null
): boolean {
  if (item && typeof item.paid === 'boolean') {
    return item.paid === true;
  }
  return parentTx?.paid === true;
}

/** Soft green tint + green left border for light/dark surfaces */
export const PAID_SURFACE_CLASS =
  'bg-emerald-50/85 dark:bg-emerald-950/30 border-l-4 border-l-emerald-600 dark:border-l-emerald-500';

/** Soft green tint + green left border for dark-only surfaces (Advanced page) */
export const PAID_DARK_CARD_CLASS =
  'bg-emerald-950/35 border-emerald-500/40 border-l-4 border-l-emerald-500';

/** Small green PAID chip next to the amount — bordered text chip so it stays clear in print/B&W */
export const PAID_CHIP_CLASS =
  'inline-flex items-center px-1.5 py-0.5 rounded border border-emerald-600/60 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-sans text-[9px] font-black uppercase tracking-wider leading-none print:bg-emerald-50 print:text-emerald-900 print:border-emerald-800';

/** Print-safe inline HTML chip for downloaded HTML / PDF receipts */
export const PAID_PRINT_CHIP_HTML =
  '<span style="display:inline-block;margin-left:5px;padding:1px 5px;border-radius:4px;border:1.5px solid #047857;background-color:#d1fae5;color:#065f46;font-family:sans-serif;font-size:8px;font-weight:900;letter-spacing:0.06em;text-transform:uppercase;vertical-align:middle;line-height:1.2;-webkit-print-color-adjust:exact;print-color-adjust:exact;">PAID</span>';
