import { Customer, Transaction } from '../types';
import { isBatchItemPaid, isEntryPaid } from './paidStatus';

export interface ToastAction {
  label: string;
  onClick?: () => void;
  href?: string;
}

export type ShowToastFn = (
  message: string,
  type?: 'success' | 'info' | 'error',
  action?: ToastAction
) => void;

export interface PdfBrandingOptions {
  headerTitle?: string;
  headerSubtitle?: string;
  headerPhones?: string;
  customFooter?: string;
  showSpecs?: boolean;
  showOperator?: boolean;
  showDateTime?: boolean;
  showActiveBanner?: boolean;
}

export interface PdfBillingInfo {
  billNo?: string;
  periodLabel?: string;
  oldBalance?: number;
  currentCharges?: number;
  paymentsReceived?: number;
  totalPayable?: number;
  isDuplicate?: boolean;
}

export interface GenerateLedgerCardPdfParams extends PdfBrandingOptions {
  customer?: Customer | null;
  transactions: Transaction[];
  style?: 'traditional' | 'modern';
  documentKind?: 'ledger' | 'statement';
  billingInfo?: PdfBillingInfo;
}

export interface GenerateSlipPdfParams extends PdfBrandingOptions {
  customer?: Customer | null;
  transactions: Transaction[];
}

export interface DailySummaryClientGroup {
  customerId: string;
  customerName: string;
  totalWeight: number;
  totalRolls: number;
  cuttingAmount: number;
  paymentAmount: number;
  txs: Transaction[];
}

export interface GenerateDailySummaryPdfParams extends PdfBrandingOptions {
  selectedDate: string;
  formattedDate: string;
  totalWeight: number;
  totalRolls: number;
  totalBilled: number;
  totalCash: number;
  activeClients: number;
  clientSummaries: DailySummaryClientGroup[];
}

export interface GeneratedPdfResult {
  blob: Blob;
  fileName: string;
  pageCount: number;
}

export interface GeneratedImageResult {
  blob: Blob;
  fileName: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface SharePdfResult {
  mode: 'shared' | 'downloaded' | 'cancelled';
  whatsappUrl?: string;
}

const PAGE_WIDTH_PX = 794; // A4 portrait at 96 dpi
const MARGIN_MM = 10;
const CONTENT_WIDTH_MM = 190; // 210 - 2*10
const CONTENT_HEIGHT_MM = 277; // 297 - 2*10
const PAGE_HEIGHT_PX = Math.floor((PAGE_WIDTH_PX * CONTENT_HEIGHT_MM) / CONTENT_WIDTH_MM); // ~1157px

// Safe canvas bounds for iOS Safari & Android WebViews (~16.7M px ceiling)
const MAX_IMAGE_CANVAS_PIXELS = 14_000_000;
const MAX_IMAGE_CANVAS_HEIGHT = 12_000;

const PDF_FONT_SERIF = "Georgia, 'Segoe UI', Roboto, 'Noto Sans Tamil', sans-serif";
const PDF_FONT_SANS = "'Segoe UI', Roboto, 'Noto Sans Tamil', sans-serif";
const PDF_FONT_MONO = "'Courier New', Courier, 'Noto Sans Tamil', monospace";

const DEFAULT_HEADER_TITLE = 'KATHIR RIB CUTTING';
const DEFAULT_HEADER_SUBTITLE = '60 Feet Road West, Velliangkadu, Tirupur - 641 604.';
const DEFAULT_HEADER_PHONES = '91719 32090, 89730 61903';
const DEFAULT_FOOTER = 'Thank you for doing business with Kathir!';

export function escapeHtml(value: unknown): string {
  const str = value == null ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getLocalIsoDate(dateInput?: Date | string): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function sanitizeFileNamePart(raw?: string | null, fallback = 'Client'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function sanitizePhoneForWhatsApp(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppChatUrl(phone: string | undefined | null, text: string): string | undefined {
  const cleanPhone = sanitizePhoneForWhatsApp(phone);
  if (!cleanPhone) return undefined;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function shareOrDownloadFile(
  blob: Blob,
  fileName: string,
  mimeType: string,
  options: {
    shareTitle: string;
    shareText: string;
    customerPhone?: string | null;
  }
): Promise<SharePdfResult> {
  const whatsappUrl = buildWhatsAppChatUrl(options.customerPhone, options.shareText);

  if (
    typeof navigator !== 'undefined' &&
    typeof File !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      const file = new File([blob], fileName, { type: mimeType });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: options.shareTitle,
          text: options.shareText,
        });
        return { mode: 'shared', whatsappUrl };
      }
    } catch (err: any) {
      if (err && err.name === 'AbortError') {
        return { mode: 'cancelled', whatsappUrl };
      }
      console.warn(`Web Share (${mimeType}) failed, falling back to download:`, err);
    }
  }

  triggerBlobDownload(blob, fileName);
  return { mode: 'downloaded', whatsappUrl };
}

export async function shareOrDownloadPdf(
  blob: Blob,
  fileName: string,
  options: {
    shareTitle: string;
    shareText: string;
    customerPhone?: string | null;
  }
): Promise<SharePdfResult> {
  return shareOrDownloadFile(blob, fileName, 'application/pdf', options);
}

export async function shareOrDownloadImage(
  blob: Blob,
  fileName: string,
  options: {
    shareTitle: string;
    shareText: string;
    customerPhone?: string | null;
  }
): Promise<SharePdfResult> {
  return shareOrDownloadFile(blob, fileName, blob.type || 'image/jpeg', options);
}

function nextFrame(win?: Window | null): Promise<void> {
  const target = win && typeof win.requestAnimationFrame === 'function' ? win : window;
  return new Promise((resolve) => target.requestAnimationFrame(() => resolve()));
}

async function waitForFontsReady(doc?: Document | null): Promise<void> {
  try {
    const targetDoc = doc || document;
    if (targetDoc && 'fonts' in targetDoc && targetDoc.fonts?.ready) {
      await Promise.race([
        targetDoc.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
    }
  } catch {
    // Ignore offline font check errors
  }
}

interface IsolatedRenderHost {
  iframe: HTMLIFrameElement;
  win: Window;
  doc: Document;
  root: HTMLDivElement;
  resize: (heightPx: number) => void;
  cleanup: () => void;
}

/**
 * Creates a clean, same-origin isolated iframe with ZERO external stylesheets
 * and ZERO Tailwind v4 CSS rules (eliminating html2canvas oklch()/color-mix() crashes
 * and preventing cloning the huge main application DOM on mobile browsers).
 */
function createIsolatedRenderHost(widthPx = PAGE_WIDTH_PX): IsolatedRenderHost {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('data-kathir-export-frame', 'true');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.tabIndex = -1;
  iframe.style.cssText = [
    'position: fixed',
    'left: -12000px',
    'top: 0',
    `width: ${widthPx}px`,
    `height: ${PAGE_HEIGHT_PX + 100}px`,
    'border: 0',
    'margin: 0',
    'padding: 0',
    'pointer-events: none',
    'z-index: -1',
    'background: #ffffff',
  ].join(';');

  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (!win || !doc) {
    iframe.remove();
    throw new Error('Could not initialize isolated export renderer.');
  }

  doc.open();
  doc.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: ${widthPx}px;
    background: #ffffff;
    color: #002a54;
    font-family: ${PDF_FONT_SERIF};
    line-height: 1.35;
    -webkit-font-smoothing: antialiased;
  }
</style>
</head>
<body><div id="kathir-root" style="width:${widthPx}px;background:#ffffff;"></div></body>
</html>`);
  doc.close();

  const root = doc.getElementById('kathir-root') as HTMLDivElement | null;
  if (!root) {
    iframe.remove();
    throw new Error('Could not mount isolated export container.');
  }

  return {
    iframe,
    win,
    doc,
    root,
    resize: (heightPx: number) => {
      const clamped = Math.max(200, Math.ceil(heightPx) + 40);
      iframe.style.height = `${clamped}px`;
    },
    cleanup: () => {
      try {
        iframe.remove();
      } catch {
        // Ignore teardown errors
      }
    },
  };
}

function measureHtmlHeight(host: IsolatedRenderHost, html: string, widthPx: number): number {
  const probe = host.doc.createElement('div');
  probe.style.cssText = `width:${widthPx}px;box-sizing:border-box;font-family:${PDF_FONT_SERIF};`;
  probe.innerHTML = html;
  host.root.appendChild(probe);
  const height = Math.ceil(probe.getBoundingClientRect().height);
  host.root.removeChild(probe);
  return height;
}

function dataUrlToBlob(dataUrl: string, mimeType: string): Blob {
  const parts = dataUrl.split(',');
  const binary = atob(parts[1] || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<{ blob: Blob; dataUrl: string }> {
  const dataUrl = canvas.toDataURL(mimeType, quality);
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      try {
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size > 0) {
              resolve({ blob, dataUrl });
            } else {
              resolve({ blob: dataUrlToBlob(dataUrl, mimeType), dataUrl });
            }
          },
          mimeType,
          quality
        );
        return;
      } catch {
        // Fallback below
      }
    }
    resolve({ blob: dataUrlToBlob(dataUrl, mimeType), dataUrl });
  });
}

function buildLogoEmblemHtml(size: number): string {
  const innerSize = Math.max(24, size - 10);
  const fontSize = Math.round(size * 0.5);
  return `
    <div style="width:${size}px;height:${size}px;border:3px solid #0B5F30;border-radius:50%;display:flex;align-items:center;justify-content:center;background-color:#ffffff;box-sizing:border-box;flex-shrink:0;">
      <div style="width:${innerSize}px;height:${innerSize}px;border:1.5px solid #0B5F30;border-radius:50%;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif;font-weight:900;font-style:italic;font-size:${fontSize}px;line-height:1;color:#0B5F30;box-sizing:border-box;padding-right:2px;">K</div>
    </div>
  `;
}

/**
 * Uses a clean 3-column flex layout with a pure HTML/CSS circular K emblem
 * (no inline SVG, no absolute positioning, no CSS transforms) so html2canvas
 * renders crisply and reliably on every mobile browser and Android WebView.
 */
function buildKathirHeaderHtml(opts: PdfBrandingOptions, compact = false): string {
  const title = escapeHtml(opts.headerTitle || DEFAULT_HEADER_TITLE);
  const subtitle = escapeHtml(opts.headerSubtitle || DEFAULT_HEADER_SUBTITLE);
  const phonesRaw = opts.headerPhones || DEFAULT_HEADER_PHONES;
  const phoneLines = phonesRaw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((ph, idx) => `<div>${idx === 0 ? 'Cell: ' : ''}${escapeHtml(ph)}</div>`)
    .join('');

  const logoSize = compact ? 46 : 54;
  const titleSize = compact ? 21 : 25;
  const padY = compact ? 10 : 13;

  return `
    <div style="border: 3px solid #0B5F30; border-radius: 18px; padding: ${padY}px 14px; color: #0B5F30; background-color: #fcfbf7; box-sizing: border-box; font-family: ${PDF_FONT_SERIF}; display: flex; align-items: center; justify-content: space-between; gap: 12px;">
      ${buildLogoEmblemHtml(logoSize)}
      <div style="flex: 1; min-width: 0; text-align: center;">
        <div style="font-size: ${titleSize}px; font-weight: 900; margin: 0; text-transform: uppercase; letter-spacing: 0.03em; color: #0B5F30; line-height: 1.15;">${title}</div>
        <div style="font-size: 11px; color: #0B5F30; margin-top: 4px; font-weight: 700; font-family: ${PDF_FONT_SANS}; line-height: 1.3;">${subtitle}</div>
      </div>
      <div style="text-align: right; font-size: 10.5px; font-weight: 700; font-family: ${PDF_FONT_SANS}; line-height: 1.45; color: #0B5F30; flex-shrink: 0; min-width: 112px;">
        ${phoneLines}
      </div>
    </div>
  `;
}

function buildClientStripHtml(
  clientName: string,
  phone: string | undefined,
  dateLabel: string,
  subtitleBadge?: string,
  billingInfo?: PdfBillingInfo
): string {
  const duplicateBannerHtml = billingInfo?.isDuplicate
    ? `<div style="margin-top: 8px; padding: 6px 12px; border: 2px dashed #b91c1c; border-radius: 10px; background-color: #fef2f2; color: #991b1b; font-family: ${PDF_FONT_SANS}; font-size: 11px; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase; text-align: center;">DUPLICATE COPY &bull; PREVIOUSLY SENT BILL &bull; FOR REFERENCE ONLY</div>`
    : '';
  const billMetaHtml = billingInfo?.billNo || billingInfo?.periodLabel
    ? `<div style="font-size: 10.5px; font-weight: 800; color: #0f172a; margin-top: 3px; font-family: ${PDF_FONT_MONO};">
        ${billingInfo.billNo ? `Bill No: ${escapeHtml(billingInfo.billNo)}` : ''}${billingInfo.billNo && billingInfo.periodLabel ? ' &bull; ' : ''}${billingInfo.periodLabel ? escapeHtml(billingInfo.periodLabel) : ''}
      </div>`
    : '';

  return `
    ${duplicateBannerHtml}
    <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 4px; margin-top: 10px; margin-bottom: 12px; border-bottom: 1.5px solid #a3c1ad; font-family: ${PDF_FONT_SANS};">
      <div style="min-width: 0; padding-right: 12px;">
        <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #475569; font-weight: 700;">Client</div>
        <div style="font-size: 18px; font-weight: 800; color: #002a54; line-height: 1.25; word-break: break-word;">${escapeHtml(clientName)}</div>
        ${subtitleBadge ? `<div style="font-size: 10px; font-weight: 700; color: #0B5F30; margin-top: 2px;">${escapeHtml(subtitleBadge)}</div>` : ''}
        ${billMetaHtml}
      </div>
      <div style="text-align: right; font-size: 12px; color: #334155; font-weight: 600; flex-shrink: 0; line-height: 1.45;">
        ${billingInfo?.billNo ? `<div style="display: inline-block; padding: 2px 7px; border-radius: 6px; background-color: ${billingInfo.isDuplicate ? '#fee2e2' : '#eef5f0'}; border: 1.5px solid ${billingInfo.isDuplicate ? '#dc2626' : '#0B5F30'}; color: ${billingInfo.isDuplicate ? '#991b1b' : '#0B5F30'}; font-size: 10px; font-weight: 900; font-family: ${PDF_FONT_MONO}; margin-bottom: 3px;">${billingInfo.isDuplicate ? 'DUPLICATE' : escapeHtml(billingInfo.billNo)}</div>` : ''}
        ${phone ? `<div>Ph: ${escapeHtml(phone)}</div>` : ''}
        <div>Date: ${escapeHtml(dateLabel)}</div>
      </div>
    </div>
  `;
}

function buildPageFooterHtml(customFooter: string, pageNum?: number, totalPages?: number): string {
  const pageIndicator =
    typeof pageNum === 'number' && typeof totalPages === 'number'
      ? `<div style="font-weight: 800; color: #002a54; font-family: ${PDF_FONT_MONO}; flex-shrink: 0;">Page ${pageNum} of ${totalPages}</div>`
      : `<div style="font-weight: 700; color: #64748b; font-family: ${PDF_FONT_MONO}; flex-shrink: 0; font-size: 9.5px;">Kathir Billing</div>`;

  return `
    <div style="margin-top: auto; padding-top: 10px; border-top: 1px dashed #a3c1ad; display: flex; justify-content: space-between; align-items: center; gap: 12px; font-family: ${PDF_FONT_SANS}; font-size: 10.5px; color: #475569;">
      <div>
        <span style="font-weight: 700; color: #334155;">${escapeHtml(customFooter)}</span>
        <span style="margin-left: 8px; color: #64748b;">• Kathir Billing Network</span>
      </div>
      ${pageIndicator}
    </div>
  `;
}

function buildPaidChipHtml(compact = false): string {
  return `<span style="display: inline-block; padding: ${compact ? '1px 4px' : '1px 6px'}; border-radius: 4px; border: 1.5px solid #047857; background-color: #d1fae5; color: #065f46; font-family: ${PDF_FONT_SANS}; font-size: ${compact ? '7.5px' : '9px'}; font-weight: 900; letter-spacing: 0.06em; line-height: 1.25; vertical-align: middle;">PAID</span>`;
}

async function captureElementCanvas(
  host: IsolatedRenderHost,
  html: string,
  widthPx: number,
  desiredScale = 2,
  enforceMaxImageBounds = false
): Promise<HTMLCanvasElement> {
  const { default: html2canvas } = await import('html2canvas');

  host.root.innerHTML = html;
  const pageEl = host.root.firstElementChild as HTMLElement | null;
  if (!pageEl) {
    throw new Error('Could not build printable content.');
  }

  await waitForFontsReady(host.doc);
  await nextFrame(host.win);

  const targetHeight = Math.max(100, Math.ceil(pageEl.getBoundingClientRect().height));
  host.resize(targetHeight);
  await nextFrame(host.win);

  let scale = desiredScale;
  if (enforceMaxImageBounds) {
    if (targetHeight * scale > MAX_IMAGE_CANVAS_HEIGHT) {
      scale = MAX_IMAGE_CANVAS_HEIGHT / targetHeight;
    }
    if (widthPx * scale * (targetHeight * scale) > MAX_IMAGE_CANVAS_PIXELS) {
      scale = Math.sqrt(MAX_IMAGE_CANVAS_PIXELS / (widthPx * targetHeight));
    }
    scale = Math.max(1, Math.min(desiredScale, scale));
  }

  const canvas = await html2canvas(pageEl, {
    scale,
    useCORS: true,
    allowTaint: false,
    backgroundColor: '#fcfbf7',
    width: widthPx,
    height: targetHeight,
    windowWidth: widthPx,
    windowHeight: targetHeight,
    scrollX: 0,
    scrollY: 0,
    logging: false,
  });

  if (!canvas || canvas.width <= 0 || canvas.height <= 0) {
    throw new Error('Generated canvas is empty.');
  }

  return canvas;
}

async function renderPagesToPdfBlob(
  host: IsolatedRenderHost,
  pageHtmlList: string[],
  quality = 0.85
): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const canvases: HTMLCanvasElement[] = [];

  for (let i = 0; i < pageHtmlList.length; i++) {
    const canvas = await captureElementCanvas(host, pageHtmlList[i], PAGE_WIDTH_PX, 2, true);
    canvases.push(canvas);
    await nextFrame(host.win);
  }

  const encodePdf = (jpegQuality: number): Blob => {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    canvases.forEach((canvas, idx) => {
      if (idx > 0) pdf.addPage('a4', 'portrait');
      const imgData = canvas.toDataURL('image/jpeg', jpegQuality);
      const renderedHeightMm = Math.min(
        CONTENT_HEIGHT_MM,
        (canvas.height * CONTENT_WIDTH_MM) / canvas.width
      );
      pdf.addImage(
        imgData,
        'JPEG',
        MARGIN_MM,
        MARGIN_MM,
        CONTENT_WIDTH_MM,
        renderedHeightMm,
        undefined,
        'FAST'
      );
    });

    return pdf.output('blob');
  };

  let blob = encodePdf(quality);

  // Keep typical single/two-page ~30-entry ledgers comfortably under 400 KB for fast WhatsApp sharing
  if (canvases.length <= 2 && blob.size > 380 * 1024) {
    blob = encodePdf(0.72);
    if (blob.size > 395 * 1024) {
      blob = encodePdf(0.62);
    }
  }

  return blob;
}

function wrapA4Page(innerHtml: string, fillFullHeight = true): string {
  return `
    <div style="width: ${PAGE_WIDTH_PX}px; ${fillFullHeight ? `height: ${PAGE_HEIGHT_PX}px;` : ''} background-color: #fcfbf7; border: 3px solid #a3c1ad; border-radius: 18px; padding: 18px 20px; display: flex; flex-direction: column; box-sizing: border-box; font-family: ${PDF_FONT_SERIF}; color: #002a54; overflow: hidden;">
      ${innerHtml}
    </div>
  `;
}

function buildLedgerCardCellHtml(cell: {
  index: number;
  dateStr: string;
  rollLabel?: string;
  weightStr: string;
  rateStr: number;
  measurementStr: string;
  isPaid: boolean;
}): string {
  const boxStyle = cell.isPaid
    ? 'border: 2px solid #059669; border-left: 4px solid #059669; border-radius: 10px; background-color: #ecfdf5; padding: 6px 6px 5px; text-align: center; display: flex; flex-direction: column; justify-content: space-between; height: 96px; position: relative; box-sizing: border-box;'
    : 'border: 1.5px solid #a3c1ad; border-radius: 10px; background-color: #ffffff; padding: 6px 6px 5px; text-align: center; display: flex; flex-direction: column; justify-content: space-between; height: 96px; position: relative; box-sizing: border-box;';

  return `
    <div style="${boxStyle}">
      <span style="position: absolute; top: 3px; left: 5px; font-size: 8.5px; color: #64748b; font-family: ${PDF_FONT_MONO}; font-weight: 700;">#${cell.index}</span>
      ${cell.isPaid ? `<span style="position: absolute; top: 3px; right: 4px;">${buildPaidChipHtml(true)}</span>` : ''}
      <div style="font-size: 11px; font-weight: 800; color: #002a54; font-family: ${PDF_FONT_SANS}; margin-top: 2px;">
        ${escapeHtml(cell.dateStr)}${cell.rollLabel ? ` <span style="font-size: 8.5px; color: #475569;">${escapeHtml(cell.rollLabel)}</span>` : ''}
      </div>
      <div style="border-top: 1px dashed #a3c1ad; margin: 2px 0;"></div>
      <div style="font-size: 17px; font-weight: 900; color: #0f172a; font-family: ${PDF_FONT_SANS}; line-height: 1.1;">
        ${escapeHtml(cell.weightStr)}<span style="font-size: 9.5px; font-weight: 600; color: #334155;"> kg</span>
      </div>
      <div style="font-size: 10px; color: #166534; font-weight: 800; font-family: ${PDF_FONT_SANS};">₹${cell.rateStr}/kg</div>
      <div style="border-top: 1px dashed #a3c1ad; margin: 2px 0;"></div>
      <div style="font-size: 10.5px; font-style: italic; color: #3b5a80; font-family: ${PDF_FONT_SANS}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
        ${escapeHtml(cell.measurementStr)}
      </div>
    </div>
  `;
}

function buildLedgerCardParts(params: GenerateLedgerCardPdfParams) {
  const {
    customer,
    transactions,
    style = 'traditional',
    customFooter = DEFAULT_FOOTER,
    billingInfo,
  } = params;

  const clientName = customer?.name || transactions[0]?.customerName || 'Client';
  const todayIso = getLocalIsoDate();
  const dateLabel = new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' });
  const baseSlug = sanitizeFileNamePart(clientName);
  const billSlug = billingInfo?.billNo ? `_${sanitizeFileNamePart(billingInfo.billNo)}` : '';
  const dupSlug = billingInfo?.isDuplicate ? '_DUPLICATE' : '';
  const baseFileName = `Kathir_Ledger_${baseSlug}${billSlug}_${todayIso}${dupSlug}`;

  const cuttingTxs = transactions.filter((t) => t.type === 'cutting');
  const paymentTxs = transactions.filter((t) => t.type === 'payment');

  const totalWeight = cuttingTxs.reduce((sum, t) => sum + (t.weight || 0), 0);
  const totalCuttingCharge = billingInfo?.currentCharges ?? cuttingTxs.reduce((sum, t) => sum + t.amount, 0);
  const totalPayments = billingInfo?.paymentsReceived ?? paymentTxs.reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const rates = Array.from(new Set(cuttingTxs.map((t) => t.rate).filter(Boolean)));
  const rateDisplay = rates.length === 1 ? String(rates[0]) : rates.length > 1 ? 'Var' : '15';

  const grandTotal = billingInfo?.totalPayable ?? customer?.balance ?? totalCuttingCharge - totalPayments;
  const oldBalance = billingInfo?.oldBalance ?? grandTotal - (totalCuttingCharge - totalPayments);

  const headerHtml = buildKathirHeaderHtml(params, false);
  const clientStripHtml = buildClientStripHtml(
    clientName,
    customer?.phone,
    dateLabel,
    style === 'modern' ? 'Account Statement' : undefined,
    billingInfo
  );

  const paymentItemsHtml = paymentTxs
    .map(
      (tx) => `
      <div style="display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; padding: 2px 0; color: #166534; font-family: ${PDF_FONT_SANS};">
        <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">&bull; ${escapeHtml(new Date(tx.createdAt).toLocaleDateString('en-IN'))} (${escapeHtml(tx.note || 'Cash')}):</span>
        <strong style="flex-shrink: 0;">-₹${Math.abs(tx.amount).toLocaleString('en-IN')}</strong>
      </div>
    `
    )
    .join('');

  const paymentsBoxHtml =
    paymentTxs.length > 0
      ? `
      <div style="background-color: #f0f7f4; padding: 10px 12px; border-radius: 12px; border: 1.5px solid #bbf7d0; flex: 1; min-width: 240px; max-width: 390px;">
        <div style="font-weight: 800; color: #146c43; margin-bottom: 5px; font-size: 12.5px; font-family: ${PDF_FONT_SANS};">Payments Received (${paymentTxs.length}):</div>
        <div style="${paymentTxs.length > 6 ? 'display: grid; grid-template-columns: 1fr 1fr; column-gap: 12px;' : ''}">
          ${paymentItemsHtml}
        </div>
      </div>
    `
      : '<div></div>';

  const totalsSectionHtml = `
    <div style="border-top: 2px dashed #a3c1ad; padding-top: 12px; margin-top: 10px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; font-family: ${PDF_FONT_SANS};">
      ${paymentsBoxHtml}
      <div style="min-width: 270px; background-color: #ffffff; border: 2px solid #a3c1ad; border-radius: 14px; padding: 12px 14px; box-sizing: border-box; margin-left: auto;">
        <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px; color: #334155;">
          <span>Total Weight:</span>
          <strong style="font-size: 14.5px; color: #0f172a;">${totalWeight.toFixed(2)} kg</strong>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px; color: #334155;">
          <span>Current Bill (${totalWeight.toFixed(1)} × ₹${escapeHtml(rateDisplay)}):</span>
          <strong style="color: #0f172a;">₹${totalCuttingCharge.toLocaleString('en-IN')}</strong>
        </div>
        ${
          oldBalance !== 0
            ? `
          <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px; color: #334155;">
            <span>Old Balance:</span>
            <strong style="color: ${oldBalance < 0 ? '#166534' : '#0f172a'};">${oldBalance < 0 ? '-₹' : '₹'}${Math.abs(oldBalance).toLocaleString('en-IN')}</strong>
          </div>
        `
            : ''
        }
        ${
          totalPayments > 0
            ? `
          <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px; color: #166534;">
            <span>Less Payments:</span>
            <strong>-₹${totalPayments.toLocaleString('en-IN')}</strong>
          </div>
        `
            : ''
        }
        <div style="border-top: 2px solid #002a54; padding-top: 7px; margin-top: 7px; display: flex; justify-content: space-between; font-size: 16px; font-weight: 900; border-bottom: 4px double #002a54; padding-bottom: 4px; color: #002a54;">
          <span>${billingInfo ? 'TOTAL PAYABLE:' : 'GRAND TOTAL:'}</span>
          <span>${grandTotal < 0 ? '-₹' : '₹'}${Math.abs(grandTotal).toLocaleString('en-IN')}</span>
        </div>
      </div>
    </div>
  `;

  const rowBlocks: string[] = [];

  if (style === 'traditional') {
    let cellCount = 0;
    const cardHtmlItems: string[] = [];

    cuttingTxs.forEach((tx) => {
      const d = new Date(tx.createdAt);
      const dateStr = `${d.getDate()}/${d.getMonth() + 1}`;

      if (tx.batchItems && tx.batchItems.length > 0) {
        tx.batchItems.forEach((item, sidx) => {
          cellCount++;
          const weightStr = item.weight ? item.weight.toFixed(1) : '0.0';
          const measurementStr = item.measurement || tx.specification || '-';
          const rateStr = item.rate || tx.rate || 0;
          const isPaid = isBatchItemPaid(item, tx);
          cardHtmlItems.push(
            buildLedgerCardCellHtml({
              index: cellCount,
              dateStr,
              rollLabel: `(R${sidx + 1})`,
              weightStr,
              rateStr,
              measurementStr,
              isPaid,
            })
          );
        });
      } else {
        cellCount++;
        const weightStr = tx.weight ? tx.weight.toFixed(1) : '0.0';
        const measurementStr = tx.specification || '-';
        const isPaid = isEntryPaid(tx);
        cardHtmlItems.push(
          buildLedgerCardCellHtml({
            index: cellCount,
            dateStr,
            weightStr,
            rateStr: tx.rate || 0,
            measurementStr,
            isPaid,
          })
        );
      }
    });

    if (cardHtmlItems.length === 0) {
      rowBlocks.push(`
        <div style="text-align: center; padding: 28px 12px; border: 1.5px dashed #a3c1ad; border-radius: 12px; color: #64748b; font-family: ${PDF_FONT_SANS}; font-size: 13px; margin-bottom: 10px;">
          No cutting entries in this ledger period.
        </div>
      `);
    } else {
      const COLS = 5;
      for (let i = 0; i < cardHtmlItems.length; i += COLS) {
        const slice = cardHtmlItems.slice(i, i + COLS);
        const fillers = Array.from({ length: COLS - slice.length })
          .map(() => '<div></div>')
          .join('');
        rowBlocks.push(`
          <div style="display: grid; grid-template-columns: repeat(${COLS}, 1fr); gap: 8px; margin-bottom: 8px;">
            ${slice.join('')}
            ${fillers}
          </div>
        `);
      }
    }
  } else {
    rowBlocks.push(`
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 7px 10px; background-color: #eef5f0; border: 1px solid #a3c1ad; border-radius: 8px; font-family: ${PDF_FONT_SANS}; font-size: 10.5px; font-weight: 800; color: #002a54; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px;">
        <span>Date & Description</span>
        <span>Amount</span>
      </div>
    `);

    if (transactions.length === 0) {
      rowBlocks.push(`
        <div style="text-align: center; padding: 24px 12px; color: #64748b; font-family: ${PDF_FONT_SANS}; font-size: 12.5px;">
          No transactions recorded.
        </div>
      `);
    } else {
      transactions.forEach((tx) => {
        const isCutting = tx.type === 'cutting';
        const isTxPaid = isCutting && isEntryPaid(tx);
        const txDate = new Date(tx.createdAt).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        const detailLine = isCutting
          ? `${tx.weight?.toFixed(2) || '0.00'} kg @ ₹${tx.rate || 0}/kg${tx.specification ? ` • Spec: ${tx.specification}` : ''}`
          : tx.note || 'Cash / UPI Payment';
        const rowBoxStyle = isTxPaid
          ? 'background-color: #ecfdf5; border: 1px solid #a7f3d0; border-left: 4px solid #059669; border-radius: 8px;'
          : 'background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px;';

        rowBlocks.push(`
          <div style="${rowBoxStyle} padding: 8px 10px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: center; gap: 12px; font-family: ${PDF_FONT_SANS};">
            <div style="min-width: 0;">
              <div style="font-size: 12.5px; font-weight: 800; color: #0f172a;">
                ${escapeHtml(isCutting ? `${tx.fabricType || 'Fine'} Cutting` : 'Payment Received')}
                <span style="font-weight: 600; color: #64748b; font-size: 11px; margin-left: 6px;">${escapeHtml(txDate)}</span>
              </div>
              <div style="font-size: 11px; color: #475569; margin-top: 2px;">${escapeHtml(detailLine)}</div>
            </div>
            <div style="text-align: right; flex-shrink: 0; font-size: 13.5px; font-weight: 900; color: ${isCutting ? '#0f172a' : '#15803d'};">
              <span>${isCutting ? `₹${tx.amount.toLocaleString('en-IN')}` : `-₹${Math.abs(tx.amount).toLocaleString('en-IN')}`}</span>
              ${isTxPaid ? `<span style="margin-left: 6px;">${buildPaidChipHtml(false)}</span>` : ''}
            </div>
          </div>
        `);
      });
    }
  }

  return {
    baseFileName,
    customFooter,
    headerHtml,
    clientStripHtml,
    totalsSectionHtml,
    rowBlocks,
  };
}

export async function generateLedgerCardPdf(
  params: GenerateLedgerCardPdfParams
): Promise<GeneratedPdfResult> {
  const parts = buildLedgerCardParts(params);
  const fileName = `${parts.baseFileName}.pdf`;

  const host = createIsolatedRenderHost(PAGE_WIDTH_PX);
  try {
    const innerWidth = PAGE_WIDTH_PX - 46; // 20px*2 padding + 3px*2 border
    const sampleFooterHtml = buildPageFooterHtml(parts.customFooter, 1, 1);

    const headerH = measureHtmlHeight(host, parts.headerHtml, innerWidth);
    const clientStripH = measureHtmlHeight(host, parts.clientStripHtml, innerWidth);
    const footerH = measureHtmlHeight(host, sampleFooterHtml, innerWidth);
    const totalsH = measureHtmlHeight(host, parts.totalsSectionHtml, innerWidth);
    const pageInnerTotalH = PAGE_HEIGHT_PX - 42;
    const availableBodyH = Math.max(260, pageInnerTotalH - headerH - clientStripH - footerH - 14);

    const rowHeights = parts.rowBlocks.map((html) => measureHtmlHeight(host, html, innerWidth));

    const pagesContent: { bodyHtml: string; includeTotals: boolean }[] = [];
    let currentRows: string[] = [];
    let currentUsedH = 0;

    for (let i = 0; i < parts.rowBlocks.length; i++) {
      const h = rowHeights[i];
      if (currentRows.length > 0 && currentUsedH + h > availableBodyH) {
        pagesContent.push({ bodyHtml: currentRows.join(''), includeTotals: false });
        currentRows = [];
        currentUsedH = 0;
      }
      currentRows.push(parts.rowBlocks[i]);
      currentUsedH += h;
    }

    if (currentRows.length === 0) {
      pagesContent.push({ bodyHtml: '', includeTotals: true });
    } else if (currentUsedH + totalsH <= availableBodyH) {
      pagesContent.push({ bodyHtml: currentRows.join(''), includeTotals: true });
    } else {
      pagesContent.push({ bodyHtml: currentRows.join(''), includeTotals: false });
      pagesContent.push({ bodyHtml: '', includeTotals: true });
    }

    const totalPages = pagesContent.length;
    const pageHtmlList = pagesContent.map((pg, idx) =>
      wrapA4Page(`
        ${parts.headerHtml}
        ${parts.clientStripHtml}
        <div style="flex: 1; display: flex; flex-direction: column;">
          <div>${pg.bodyHtml}</div>
          ${pg.includeTotals ? parts.totalsSectionHtml : ''}
        </div>
        ${buildPageFooterHtml(parts.customFooter, idx + 1, totalPages)}
      `)
    );

    const blob = await renderPagesToPdfBlob(host, pageHtmlList, 0.85);
    return { blob, fileName, pageCount: totalPages };
  } finally {
    host.cleanup();
  }
}

/**
 * Generates a single continuous high-resolution JPEG image of the ledger card
 * (ideal for customers who prefer viewing bills directly as photos on WhatsApp).
 */
export async function generateLedgerCardImage(
  params: GenerateLedgerCardPdfParams
): Promise<GeneratedImageResult> {
  const parts = buildLedgerCardParts(params);
  const fileName = `${parts.baseFileName}.jpg`;

  const host = createIsolatedRenderHost(PAGE_WIDTH_PX);
  try {
    const cardHtml = wrapA4Page(
      `
      ${parts.headerHtml}
      ${parts.clientStripHtml}
      <div style="display: flex; flex-direction: column;">
        <div>${parts.rowBlocks.join('')}</div>
        ${parts.totalsSectionHtml}
      </div>
      <div style="margin-top: 14px;">
        ${buildPageFooterHtml(parts.customFooter)}
      </div>
    `,
      false
    );

    const canvas = await captureElementCanvas(host, cardHtml, PAGE_WIDTH_PX, 2, true);
    const { blob, dataUrl } = await canvasToBlob(canvas, 'image/jpeg', 0.9);
    return {
      blob,
      fileName,
      dataUrl,
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    host.cleanup();
  }
}

export async function generateSingleSlipPdf(
  params: GenerateSlipPdfParams
): Promise<GeneratedPdfResult> {
  const {
    customer,
    transactions,
    customFooter = DEFAULT_FOOTER,
    showDateTime = true,
    showOperator = true,
    showSpecs = true,
  } = params;

  const firstTx = transactions[0];
  const clientName = customer?.name || firstTx?.customerName || 'Client';
  const slipDateIso = getLocalIsoDate(firstTx?.createdAt);
  const dateLabel = new Date(firstTx?.createdAt || Date.now()).toLocaleDateString('en-IN', {
    dateStyle: 'medium',
  });
  const fileName = `Kathir_Slip_${sanitizeFileNamePart(clientName)}_${slipDateIso}.pdf`;

  const host = createIsolatedRenderHost(PAGE_WIDTH_PX);
  try {
    const innerWidth = PAGE_WIDTH_PX - 46;
    const headerHtml = buildKathirHeaderHtml(params, false);
    const clientStripHtml = buildClientStripHtml(
      clientName,
      customer?.phone,
      dateLabel,
      transactions.length > 1 ? `Transaction Slips (${transactions.length})` : 'Transaction Slip'
    );
    const sampleFooterHtml = buildPageFooterHtml(customFooter, 1, 1);

    const headerH = measureHtmlHeight(host, headerHtml, innerWidth);
    const clientStripH = measureHtmlHeight(host, clientStripHtml, innerWidth);
    const footerH = measureHtmlHeight(host, sampleFooterHtml, innerWidth);
    const availableBodyH = Math.max(260, PAGE_HEIGHT_PX - 42 - headerH - clientStripH - footerH - 14);

    const slipBlocks = transactions.map((tx) => {
      const isCutting = tx.type === 'cutting';
      const isTxPaid = isCutting && isEntryPaid(tx);
      const txDateStr = new Date(tx.createdAt).toLocaleString('en-IN');

      const cardStyle = isTxPaid
        ? 'background-color: #ecfdf5; border: 2px solid #059669; border-left: 5px solid #059669; border-radius: 14px; padding: 14px 16px; margin-bottom: 12px;'
        : 'background-color: #ffffff; border: 1.5px solid #a3c1ad; border-radius: 14px; padding: 14px 16px; margin-bottom: 12px;';

      const rollsHtml =
        isCutting && showSpecs && tx.batchItems && tx.batchItems.length > 0
          ? `
          <div style="margin-top: 10px; padding-top: 8px; border-top: 1px dashed #cbd5e1;">
            <div style="font-size: 11px; font-weight: 800; color: #334155; margin-bottom: 4px;">Roll Breakdown (${tx.batchItems.length}):</div>
            ${tx.batchItems
              .map(
                (item, idx) => `
              <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-family: ${PDF_FONT_MONO}; padding: 2px 0; color: #1e293b;">
                <span>Roll #${idx + 1}: ${item.weight.toFixed(1)} kg${item.measurement ? ` (${escapeHtml(item.measurement)})` : ''}</span>
                <strong>@ ₹${item.rate || tx.rate}/kg</strong>
              </div>
            `
              )
              .join('')}
          </div>
        `
          : '';

      return `
        <div style="${cardStyle} font-family: ${PDF_FONT_SANS};">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px dashed #cbd5e1; padding-bottom: 8px; margin-bottom: 10px;">
            <div>
              <div style="font-size: 10px; font-weight: 800; color: #64748b; letter-spacing: 0.06em; text-transform: uppercase;">Slip No</div>
              <div style="font-size: 13px; font-weight: 800; color: #0f172a; font-family: ${PDF_FONT_MONO};">${escapeHtml(tx.id)}</div>
            </div>
            <div style="text-align: right; font-size: 11px; color: #475569; line-height: 1.45;">
              ${showDateTime ? `<div><strong>Date:</strong> ${escapeHtml(txDateStr)}</div>` : ''}
              ${showOperator && tx.recordedBy ? `<div><strong>Operator:</strong> ${escapeHtml(tx.recordedBy)}</div>` : ''}
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px;">
            <div style="font-size: 16px; font-weight: 900; color: #002a54;">
              ${escapeHtml(isCutting ? `${tx.fabricType || 'Fine'} Rib Cutting` : 'Payment Received')}
            </div>
            <div style="font-size: 20px; font-weight: 900; color: ${isCutting ? '#0f172a' : '#15803d'}; flex-shrink: 0;">
              <span>${isCutting ? `₹${tx.amount.toLocaleString('en-IN')}` : `-₹${Math.abs(tx.amount).toLocaleString('en-IN')}`}</span>
              ${isTxPaid ? `<span style="margin-left: 8px;">${buildPaidChipHtml(false)}</span>` : ''}
            </div>
          </div>

          ${
            isCutting && showSpecs
              ? `
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; font-size: 12.5px; color: #334155;">
              <div style="display: flex; justify-content: space-between; padding: 2px 0;">
                <span>Weight Cut:</span>
                <strong style="color: #0f172a;">${tx.weight ? tx.weight.toFixed(2) : '0.00'} kg</strong>
              </div>
              <div style="display: flex; justify-content: space-between; padding: 2px 0;">
                <span>Rate:</span>
                <strong style="color: #0f172a;">₹${tx.rate || 0}/kg</strong>
              </div>
              ${
                tx.specification
                  ? `
                <div style="display: flex; justify-content: space-between; padding: 2px 0;">
                  <span>Measurement / Spec:</span>
                  <strong style="color: #0f172a;">${escapeHtml(tx.specification)}</strong>
                </div>
              `
                  : ''
              }
              ${
                tx.tag
                  ? `
                <div style="display: flex; justify-content: space-between; padding: 2px 0;">
                  <span>Tag:</span>
                  <strong style="color: #002a54;">${escapeHtml(tx.tag)}</strong>
                </div>
              `
                  : ''
              }
              ${
                tx.note
                  ? `
                <div style="display: flex; justify-content: space-between; padding: 2px 0;">
                  <span>Note:</span>
                  <strong style="color: #0f172a;">${escapeHtml(tx.note)}</strong>
                </div>
              `
                  : ''
              }
              ${rollsHtml}
            </div>
          `
              : !isCutting
              ? `
            <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 10px 12px; font-size: 12.5px; color: #166534;">
              <strong>Method / Note:</strong> ${escapeHtml(tx.note || 'Spot Collection')}
            </div>
          `
              : ''
          }
        </div>
      `;
    });

    const blockHeights = slipBlocks.map((html) => measureHtmlHeight(host, html, innerWidth));

    const balanceBoxHtml = customer
      ? `
      <div style="margin-top: 8px; padding: 12px 16px; background-color: #ffffff; border: 2px solid #002a54; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; font-family: ${PDF_FONT_SANS};">
        <span style="font-size: 13px; font-weight: 800; color: #334155; text-transform: uppercase; letter-spacing: 0.05em;">Current Net Balance Due</span>
        <span style="font-size: 19px; font-weight: 900; color: #002a54;">₹${customer.balance.toLocaleString('en-IN')}</span>
      </div>
    `
      : '';
    const balanceBoxH = balanceBoxHtml ? measureHtmlHeight(host, balanceBoxHtml, innerWidth) : 0;

    const pages: { bodyHtml: string; includeBalance: boolean }[] = [];
    let currentBlocks: string[] = [];
    let usedH = 0;

    for (let i = 0; i < slipBlocks.length; i++) {
      const h = blockHeights[i];
      if (currentBlocks.length > 0 && usedH + h > availableBodyH) {
        pages.push({ bodyHtml: currentBlocks.join(''), includeBalance: false });
        currentBlocks = [];
        usedH = 0;
      }
      currentBlocks.push(slipBlocks[i]);
      usedH += h;
    }

    if (currentBlocks.length === 0) {
      pages.push({ bodyHtml: '', includeBalance: Boolean(balanceBoxHtml) });
    } else if (!balanceBoxHtml || usedH + balanceBoxH <= availableBodyH) {
      pages.push({ bodyHtml: currentBlocks.join(''), includeBalance: Boolean(balanceBoxHtml) });
    } else {
      pages.push({ bodyHtml: currentBlocks.join(''), includeBalance: false });
      pages.push({ bodyHtml: '', includeBalance: true });
    }

    const totalPages = pages.length;
    const pageHtmlList = pages.map((pg, idx) =>
      wrapA4Page(`
        ${headerHtml}
        ${clientStripHtml}
        <div style="flex: 1; display: flex; flex-direction: column;">
          <div>${pg.bodyHtml}</div>
          ${pg.includeBalance ? balanceBoxHtml : ''}
        </div>
        ${buildPageFooterHtml(customFooter, idx + 1, totalPages)}
      `)
    );

    const blob = await renderPagesToPdfBlob(host, pageHtmlList, 0.85);
    return { blob, fileName, pageCount: totalPages };
  } finally {
    host.cleanup();
  }
}

export async function generateDailySummaryPdf(
  params: GenerateDailySummaryPdfParams
): Promise<GeneratedPdfResult> {
  const {
    selectedDate,
    formattedDate,
    totalWeight,
    totalRolls,
    totalBilled,
    totalCash,
    activeClients,
    clientSummaries,
    customFooter = DEFAULT_FOOTER,
  } = params;

  const fileName = `Kathir_Daily_Summary_${sanitizeFileNamePart(selectedDate, getLocalIsoDate())}.pdf`;

  const host = createIsolatedRenderHost(PAGE_WIDTH_PX);
  try {
    const innerWidth = PAGE_WIDTH_PX - 46;
    const headerHtml = buildKathirHeaderHtml(params, true);
    const subBannerHtml = `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 4px; margin-top: 8px; margin-bottom: 10px; border-bottom: 1.5px solid #a3c1ad; font-family: ${PDF_FONT_SANS};">
        <div>
          <div style="font-size: 16px; font-weight: 900; color: #002a54; text-transform: uppercase; letter-spacing: 0.04em;">Daily Journal Summary</div>
          <div style="font-size: 11px; color: #475569; font-weight: 600;">${escapeHtml(formattedDate)}</div>
        </div>
        <div style="text-align: right; font-size: 11px; color: #475569; font-family: ${PDF_FONT_MONO};">
          <div>Date: ${escapeHtml(selectedDate)}</div>
          <div>Clients: ${activeClients}</div>
        </div>
      </div>
    `;
    const sampleFooterHtml = buildPageFooterHtml(customFooter, 1, 1);

    const headerH = measureHtmlHeight(host, headerHtml, innerWidth);
    const subBannerH = measureHtmlHeight(host, subBannerHtml, innerWidth);
    const footerH = measureHtmlHeight(host, sampleFooterHtml, innerWidth);
    const availableBodyH = Math.max(260, PAGE_HEIGHT_PX - 42 - headerH - subBannerH - footerH - 14);

    const kpiStripHtml = `
      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; font-family: ${PDF_FONT_SANS};">
        <div style="background: #ffffff; border: 1.5px solid #a3c1ad; border-radius: 10px; padding: 10px;">
          <div style="font-size: 9.5px; font-weight: 800; color: #64748b; text-transform: uppercase;">Total Weight</div>
          <div style="font-size: 17px; font-weight: 900; color: #002a54; margin-top: 3px;">${totalWeight.toFixed(1)} kg</div>
          <div style="font-size: 10px; color: #475569;">${totalRolls} rolls cut</div>
        </div>
        <div style="background: #ffffff; border: 1.5px solid #a3c1ad; border-radius: 10px; padding: 10px;">
          <div style="font-size: 9.5px; font-weight: 800; color: #64748b; text-transform: uppercase;">Cutting Billed</div>
          <div style="font-size: 17px; font-weight: 900; color: #0f172a; margin-top: 3px;">₹${totalBilled.toLocaleString('en-IN')}</div>
          <div style="font-size: 10px; color: #475569;">Total cutting</div>
        </div>
        <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 10px; padding: 10px;">
          <div style="font-size: 9.5px; font-weight: 800; color: #166534; text-transform: uppercase;">Cash Received</div>
          <div style="font-size: 17px; font-weight: 900; color: #15803d; margin-top: 3px;">₹${totalCash.toLocaleString('en-IN')}</div>
          <div style="font-size: 10px; color: #166534;">Payments in</div>
        </div>
        <div style="background: #ffffff; border: 1.5px solid #a3c1ad; border-radius: 10px; padding: 10px;">
          <div style="font-size: 9.5px; font-weight: 800; color: #64748b; text-transform: uppercase;">Active Clients</div>
          <div style="font-size: 17px; font-weight: 900; color: #002a54; margin-top: 3px;">${activeClients}</div>
          <div style="font-size: 10px; color: #475569;">Accounts today</div>
        </div>
      </div>
    `;

    const blocks: string[] = [kpiStripHtml];

    if (clientSummaries.length === 0) {
      blocks.push(`
        <div style="text-align: center; padding: 32px 16px; border: 1.5px dashed #a3c1ad; border-radius: 12px; color: #64748b; font-family: ${PDF_FONT_SANS}; font-size: 13px;">
          No transactions recorded for ${escapeHtml(formattedDate)}.
        </div>
      `);
    } else {
      clientSummaries.forEach((client) => {
        blocks.push(`
          <div style="margin-top: 6px; margin-bottom: 4px; padding: 7px 10px; background-color: #eef5f0; border: 1.5px solid #a3c1ad; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; font-family: ${PDF_FONT_SANS};">
            <div style="font-size: 13px; font-weight: 900; color: #002a54;">${escapeHtml(client.customerName)}</div>
            <div style="font-size: 11px; font-weight: 700; color: #334155;">
              ${client.totalWeight > 0 ? `<span>${client.totalWeight.toFixed(1)} kg (${client.totalRolls}r)</span>` : ''}
              ${client.cuttingAmount > 0 ? `<span style="margin-left: 10px; color: #0f172a;">Bill: ₹${client.cuttingAmount.toLocaleString('en-IN')}</span>` : ''}
              ${client.paymentAmount > 0 ? `<span style="margin-left: 10px; color: #15803d;">Paid: ₹${client.paymentAmount.toLocaleString('en-IN')}</span>` : ''}
            </div>
          </div>
        `);

        client.txs.forEach((tx) => {
          const isCutting = tx.type === 'cutting';
          const isTxPaid = isCutting && isEntryPaid(tx);
          const timeStr = new Date(tx.createdAt).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          });
          const rowStyle = isTxPaid
            ? 'background-color: #ecfdf5; border: 1px solid #a7f3d0; border-left: 4px solid #059669; border-radius: 7px;'
            : 'background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 7px;';
          const desc = isCutting
            ? `${tx.fabricType || 'Fine'} • ${tx.weight?.toFixed(1) || '0.0'} kg @ ₹${tx.rate || 0}/kg${tx.specification ? ` (${tx.specification})` : ''}`
            : `Payment Received${tx.note ? ` • ${tx.note}` : ''}`;

          blocks.push(`
            <div style="${rowStyle} padding: 6px 10px; margin-bottom: 4px; display: flex; justify-content: space-between; align-items: center; gap: 10px; font-family: ${PDF_FONT_SANS}; font-size: 11.5px;">
              <div style="color: #1e293b; min-width: 0;">
                <span style="color: #64748b; font-family: ${PDF_FONT_MONO}; font-size: 10.5px; margin-right: 6px;">${escapeHtml(timeStr)}</span>
                <span>${escapeHtml(desc)}</span>
              </div>
              <div style="font-weight: 800; color: ${isCutting ? '#0f172a' : '#15803d'}; flex-shrink: 0;">
                <span>${isCutting ? `₹${tx.amount.toLocaleString('en-IN')}` : `-₹${Math.abs(tx.amount).toLocaleString('en-IN')}`}</span>
                ${isTxPaid ? `<span style="margin-left: 6px;">${buildPaidChipHtml(true)}</span>` : ''}
              </div>
            </div>
          `);
        });
      });
    }

    const blockHeights = blocks.map((html) => measureHtmlHeight(host, html, innerWidth));

    const pages: string[] = [];
    let currentBlocks: string[] = [];
    let usedH = 0;

    for (let i = 0; i < blocks.length; i++) {
      const h = blockHeights[i];
      if (currentBlocks.length > 0 && usedH + h > availableBodyH) {
        pages.push(currentBlocks.join(''));
        currentBlocks = [];
        usedH = 0;
      }
      currentBlocks.push(blocks[i]);
      usedH += h;
    }
    if (currentBlocks.length > 0 || pages.length === 0) {
      pages.push(currentBlocks.join(''));
    }

    const totalPages = pages.length;
    const pageHtmlList = pages.map((bodyHtml, idx) =>
      wrapA4Page(`
        ${headerHtml}
        ${subBannerHtml}
        <div style="flex: 1;">${bodyHtml}</div>
        ${buildPageFooterHtml(customFooter, idx + 1, totalPages)}
      `)
    );

    const blob = await renderPagesToPdfBlob(host, pageHtmlList, 0.85);
    return { blob, fileName, pageCount: totalPages };
  } finally {
    host.cleanup();
  }
}

export function buildDailySummaryHtmlDocument(params: GenerateDailySummaryPdfParams): string {
  const {
    selectedDate,
    formattedDate,
    totalWeight,
    totalRolls,
    totalBilled,
    totalCash,
    activeClients,
    clientSummaries,
    customFooter = DEFAULT_FOOTER,
  } = params;

  const clientSections = clientSummaries
    .map((client) => {
      const rows = client.txs
        .map((tx) => {
          const isCutting = tx.type === 'cutting';
          const isTxPaid = isCutting && isEntryPaid(tx);
          const timeStr = new Date(tx.createdAt).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          });
          const rowStyle = isTxPaid
            ? 'background-color: #ecfdf5; border-left: 4px solid #059669; -webkit-print-color-adjust: exact; print-color-adjust: exact;'
            : 'background-color: #ffffff;';
          const desc = isCutting
            ? `${tx.fabricType || 'Fine'} • ${tx.weight?.toFixed(1) || '0.0'} kg @ ₹${tx.rate || 0}/kg${tx.specification ? ` (${tx.specification})` : ''}`
            : `Payment Received${tx.note ? ` • ${tx.note}` : ''}`;

          return `
            <tr style="${rowStyle}">
              <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-family: monospace; font-size: 12px;">${escapeHtml(timeStr)}</td>
              <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 13px;">${escapeHtml(desc)}</td>
              <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: ${isCutting ? '#0f172a' : '#15803d'};">
                ${isCutting ? `₹${tx.amount.toLocaleString('en-IN')}` : `-₹${Math.abs(tx.amount).toLocaleString('en-IN')}`}
                ${isTxPaid ? ` ${buildPaidChipHtml(true)}` : ''}
              </td>
            </tr>
          `;
        })
        .join('');

      return `
        <div style="margin-bottom: 16px; border: 1.5px solid #a3c1ad; border-radius: 10px; overflow: hidden;">
          <div style="background: #eef5f0; padding: 8px 12px; display: flex; justify-content: space-between; font-weight: bold; color: #002a54;">
            <span>${escapeHtml(client.customerName)}</span>
            <span style="font-size: 12px;">${client.totalWeight.toFixed(1)} kg | Bill ₹${client.cuttingAmount.toLocaleString('en-IN')} | Paid ₹${client.paymentAmount.toLocaleString('en-IN')}</span>
          </div>
          <table style="width: 100%; border-collapse: collapse;">
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Daily Summary - ${escapeHtml(selectedDate)}</title>
  <style>
    body { font-family: ${PDF_FONT_SANS}; background: #f5f4ef; color: #002a54; margin: 0; padding: 24px 12px; }
    .card { max-width: 760px; margin: 0 auto; background: #fcfbf7; border: 3px solid #a3c1ad; border-radius: 18px; padding: 20px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 14px 0 18px; }
    .kpi { background: #fff; border: 1.5px solid #a3c1ad; border-radius: 10px; padding: 10px; }
    @media print { body { background: #fff; padding: 0; } .card { border: none; } }
  </style>
</head>
<body>
  <div class="card">
    ${buildKathirHeaderHtml(params, true)}
    <h2 style="margin: 14px 0 4px; color: #002a54;">Daily Journal Summary — ${escapeHtml(formattedDate)}</h2>
    <div class="kpis">
      <div class="kpi"><div style="font-size:10px;color:#64748b;">TOTAL WEIGHT</div><strong>${totalWeight.toFixed(1)} kg (${totalRolls}r)</strong></div>
      <div class="kpi"><div style="font-size:10px;color:#64748b;">CUTTING BILLED</div><strong>₹${totalBilled.toLocaleString('en-IN')}</strong></div>
      <div class="kpi"><div style="font-size:10px;color:#166534;">CASH RECEIVED</div><strong style="color:#15803d;">₹${totalCash.toLocaleString('en-IN')}</strong></div>
      <div class="kpi"><div style="font-size:10px;color:#64748b;">ACTIVE CLIENTS</div><strong>${activeClients}</strong></div>
    </div>
    ${clientSections || '<p style="text-align:center;color:#64748b;">No entries for this day.</p>'}
    <p style="text-align:center;font-size:11px;color:#64748b;margin-top:20px;">${escapeHtml(customFooter)} • Kathir Billing Network</p>
  </div>
</body>
</html>`;
}
