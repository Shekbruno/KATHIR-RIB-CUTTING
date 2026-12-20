import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Printer, DownloadCloud, FileText, Settings, Eye, ArrowRight, MessageSquare, Share2, Loader2, MoreVertical, AlertCircle, RotateCcw, Image as ImageIcon } from 'lucide-react';
import { Customer, Transaction } from '../types';
import WhatsAppShareModal from './WhatsAppShareModal';
import ImageSharePreviewModal from './ImageSharePreviewModal';
import { isBatchItemPaid, isEntryPaid, PAID_CHIP_CLASS, PAID_PRINT_CHIP_HTML, PAID_SURFACE_CLASS } from '../lib/paidStatus';
import {
  generateLedgerCardImage,
  generateLedgerCardPdf,
  GeneratedImageResult,
  generateSingleSlipPdf,
  shareOrDownloadPdf,
  triggerBlobDownload,
  ShowToastFn,
} from '../lib/pdfGenerator';

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'slip' | 'statement' | 'bulk-slips';
  customer?: Customer | null;
  transactions: Transaction[];
  onMarkAsPrinted?: (txId: string) => void;
  showToast?: ShowToastFn;
}

export default function PrintPreviewModal({
  isOpen,
  onClose,
  type,
  customer,
  transactions,
  onMarkAsPrinted,
  showToast
}: PrintPreviewModalProps) {
  // --- CUSTOMIZATION OPTIONS ---
  const [headerTitle, setHeaderTitle] = useState('KATHIR RIB CUTTING');
  const [headerSubtitle, setHeaderSubtitle] = useState('60 Feet Road West, Velliangkadu, Tirupur - 641 604.');
  const [headerPhones, setHeaderPhones] = useState('91719 32090, 89730 61903');
  const [customFooter, setCustomFooter] = useState('Thank you for doing business with Kathir!');
  const [showSpecs, setShowSpecs] = useState(true);
  const [showOperator, setShowOperator] = useState(true);
  const [showDateTime, setShowDateTime] = useState(true);
  const [showActiveBanner, setShowActiveBanner] = useState(true);
  const [printStyle, setPrintStyle] = useState<'modern' | 'traditional'>('traditional');

  const [activeTab, setActiveTab] = useState<'preview' | 'options'>('preview');
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState<null | 'download' | 'share' | 'image'>(null);
  const [pdfError, setPdfError] = useState<{ action: 'download' | 'share' | 'image'; message: string } | null>(null);
  const [imagePreviewState, setImagePreviewState] = useState<null | {
    image: GeneratedImageResult;
    shareText: string;
  }>(null);
  const [showAdvancedMenu, setShowAdvancedMenu] = useState(false);

  // Pre-calculate totals for statements
  const stats = useMemo(() => {
    let totalKgs = 0;
    let totalBilled = 0;
    let totalPaid = 0;

    transactions.forEach(tx => {
      if (tx.type === 'cutting') {
        totalKgs += tx.weight || 0;
        totalBilled += tx.amount;
      } else {
        totalPaid += Math.abs(tx.amount);
      }
    });

    return { totalKgs, totalBilled, totalPaid };
  }, [transactions]);

  const ledgerData = useMemo(() => {
    const cuttings = transactions.filter(t => t.type === 'cutting');
    const payments = transactions.filter(t => t.type === 'payment');
    
    const weight = cuttings.reduce((sum, t) => sum + (t.weight || 0), 0);
    const charge = cuttings.reduce((sum, t) => sum + t.amount, 0);
    const paid = payments.reduce((sum, t) => sum + Math.abs(t.amount), 0);
    
    const rates = Array.from(new Set(cuttings.map(t => t.rate).filter(Boolean)));
    const rateDisp = rates.length === 1 ? rates[0].toString() : (rates.length > 1 ? 'Var' : '15');
    
    const totalDue = customer?.balance ?? 0;
    const prevBal = totalDue - (charge - paid);

    return {
      cuttingTxs: cuttings,
      paymentTxs: payments,
      totalWeight: weight,
      totalCuttingCharge: charge,
      totalPayments: paid,
      previousBalance: prevBal,
      grandTotal: totalDue,
      rateDisplay: rateDisp
    };
  }, [transactions, customer]);

  if (!isOpen || transactions.length === 0) return null;

  // Render a single transaction's printable content
  const renderSingleTxHtml = (tx: Transaction, index: number) => {
    const txDateStr = new Date(tx.createdAt).toLocaleString('en-IN');
    const isCutting = tx.type === 'cutting';

    const isTxPaid = isCutting && isEntryPaid(tx);

    return (
      <div
        key={tx.id}
        className={`py-4 ${index > 0 ? 'border-t border-dashed border-slate-300 mt-4' : ''} ${
          isTxPaid ? `${PAID_SURFACE_CLASS} rounded-r-xl px-2.5` : ''
        }`}
      >
        <div className="flex justify-between text-xs font-mono mb-2">
          <span className="text-slate-500">SLIP NO :</span>
          <span className="font-bold text-slate-900">{tx.id}</span>
        </div>
        
        {showDateTime && (
          <div className="flex justify-between text-xs font-mono mb-1">
            <span className="text-slate-500">DATE    :</span>
            <span className="text-slate-900">{txDateStr}</span>
          </div>
        )}

        {showOperator && (
          <div className="flex justify-between text-xs font-mono mb-3 border-b border-dashed border-slate-200 pb-2">
            <span className="text-slate-500">OPERATOR:</span>
            <span className="text-slate-900">{tx.recordedBy}</span>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex justify-between items-start gap-2">
            <span className="font-bold text-slate-900 text-sm">
              {isCutting ? `${tx.fabricType} Cutting` : 'Ledger Payment Received'}
            </span>
            <span className={`font-bold text-sm inline-flex items-center gap-1.5 shrink-0 ${isCutting ? 'text-slate-950' : 'text-emerald-700'}`}>
              <span>{isCutting ? `₹${tx.amount.toLocaleString('en-IN')}` : `-₹${Math.abs(tx.amount).toLocaleString('en-IN')}`}</span>
              {isTxPaid && <span className={PAID_CHIP_CLASS}>PAID</span>}
            </span>
          </div>

          {isCutting && showSpecs && (
            <div className="bg-slate-50 dark:bg-slate-900/40 p-2 rounded-lg text-[11px] font-mono space-y-1 text-slate-600 border border-slate-100">
              <div className="flex justify-between">
                <span>• Weight cut:</span>
                <span className="font-bold text-slate-900">{tx.weight?.toFixed(2)} kg</span>
              </div>
              <div className="flex justify-between">
                <span>• Price rate:</span>
                <span className="font-bold text-slate-900">₹{tx.rate}/kg</span>
              </div>
              {tx.tag && (
                <div className="flex justify-between">
                  <span>• Priority:</span>
                  <span className="font-bold text-indigo-600">{tx.tag}</span>
                </div>
              )}
              {tx.specification && (
                <div className="flex justify-between">
                  <span>• Spec/Lot:</span>
                  <span className="font-bold text-slate-800">{tx.specification}</span>
                </div>
              )}
              {tx.batchItems && tx.batchItems.length > 0 ? (
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-2 pt-2 border-t border-slate-200/50 space-y-1">
                  <div className="font-bold text-slate-700 dark:text-slate-300">Roll Breakdown:</div>
                  {tx.batchItems.map((item, sidx) => (
                    <div key={item.id || sidx} className="flex justify-between font-mono">
                      <span>Roll #{sidx + 1}: {item.weight.toFixed(1)} kg {item.measurement ? `(${item.measurement})` : ''}</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">@ ₹{item.rate || tx.rate}/kg</span>
                    </div>
                  ))}
                </div>
              ) : tx.batchWeights ? (
                <div className="text-[10px] text-slate-400 mt-1 pt-1 border-t border-slate-200/50">
                  Roll List: {tx.batchWeights}
                </div>
              ) : null}
            </div>
          )}

          {!isCutting && (
            <div className="bg-slate-50 dark:bg-slate-900/40 p-2 rounded-lg text-[11px] font-mono text-slate-600 border border-slate-100">
              <div>• Method / Note: {tx.note || 'Spot Collection'}</div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const handlePrintAction = () => {
    // Mark transactions as printed
    transactions.forEach(tx => {
      if (onMarkAsPrinted) onMarkAsPrinted(tx.id);
    });

    // Trigger printing
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const buildCurrentPdf = async () => {
    const branding = {
      headerTitle,
      headerSubtitle,
      headerPhones,
      customFooter,
      showSpecs,
      showOperator,
      showDateTime,
      showActiveBanner,
    };

    if (type === 'statement') {
      return generateLedgerCardPdf({
        ...branding,
        customer,
        transactions,
        style: printStyle,
        documentKind: 'ledger',
      });
    }

    return generateSingleSlipPdf({
      ...branding,
      customer,
      transactions,
    });
  };

  const handleDownloadPdf = async () => {
    if (pdfBusy) return;
    setPdfError(null);
    setPdfBusy('download');
    try {
      const { blob, fileName } = await buildCurrentPdf();
      triggerBlobDownload(blob, fileName);
      transactions.forEach(tx => {
        if (onMarkAsPrinted) onMarkAsPrinted(tx.id);
      });
      showToast?.(`PDF downloaded: ${fileName}`, 'success');
    } catch (err: any) {
      console.error('PrintPreview PDF download error:', err);
      const msg = err?.message || 'Could not generate PDF.';
      setPdfError({ action: 'download', message: msg });
      showToast?.(`Failed to generate PDF: ${msg}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void handleDownloadPdf();
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const handleSharePdf = async () => {
    if (pdfBusy) return;
    setPdfError(null);
    setPdfBusy('share');
    try {
      const { blob, fileName } = await buildCurrentPdf();
      const clientName = customer?.name || transactions[0]?.customerName || 'Client';
      const shareText =
        type === 'statement'
          ? `Ledger statement from Kathir Rib Cutting - ${clientName}`
          : `Cutting slip from Kathir Rib Cutting - ${clientName}`;
      const result = await shareOrDownloadPdf(blob, fileName, {
        shareTitle: fileName,
        shareText,
        customerPhone: customer?.phone,
      });
      transactions.forEach(tx => {
        if (onMarkAsPrinted) onMarkAsPrinted(tx.id);
      });

      if (result.mode === 'shared') {
        showToast?.('PDF ready to share!', 'success');
      } else if (result.mode === 'downloaded') {
        showToast?.(
          'PDF saved. Attach it in WhatsApp.',
          'info',
          result.whatsappUrl
            ? { label: 'Open WhatsApp chat', href: result.whatsappUrl }
            : undefined
        );
      }
    } catch (err: any) {
      console.error('PrintPreview PDF share error:', err);
      const msg = err?.message || 'Could not prepare PDF for sharing.';
      setPdfError({ action: 'share', message: msg });
      showToast?.(`Failed to share PDF: ${msg}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void handleSharePdf();
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const handleShareImage = async () => {
    if (pdfBusy || type !== 'statement') return;
    setPdfError(null);
    setPdfBusy('image');
    try {
      const image = await generateLedgerCardImage({
        headerTitle,
        headerSubtitle,
        headerPhones,
        customFooter,
        showSpecs,
        showOperator,
        showDateTime,
        showActiveBanner,
        customer,
        transactions,
        style: printStyle,
        documentKind: 'ledger',
      });
      const clientName = customer?.name || transactions[0]?.customerName || 'Client';
      setImagePreviewState({
        image,
        shareText: `Ledger statement from Kathir Rib Cutting - ${clientName}`,
      });
    } catch (err: any) {
      console.error('PrintPreview image share error:', err);
      const msg = err?.message || 'Could not prepare bill image.';
      setPdfError({ action: 'image', message: msg });
      showToast?.(`Failed to prepare bill image: ${msg}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void handleShareImage();
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const handleDownloadHTMLFile = () => {
    setShowAdvancedMenu(false);
    let htmlContent = '';

    if (printStyle === 'traditional') {
      let cellCount = 0;
      const cuttingGridCells = ledgerData.cuttingTxs.flatMap((tx) => {
        const d = new Date(tx.createdAt);
        const dateStr = `${d.getDate()}/${d.getMonth() + 1}`;
        
        if (tx.batchItems && tx.batchItems.length > 0) {
          return tx.batchItems.map((item, sidx) => {
            cellCount++;
            const weightStr = item.weight ? item.weight.toFixed(1) : '0.0';
            const measurementStr = item.measurement || tx.specification || '-';
            const rateStr = item.rate || tx.rate || 0;
            const isItemPaid = isBatchItemPaid(item, tx);
            const cellStyle = isItemPaid
              ? 'border: 2px solid #059669; border-left: 4px solid #059669; border-radius: 10px; background-color: #ecfdf5; padding: 6px; text-align: center; display: flex; flex-direction: column; justify-content: space-between; height: 95px; box-shadow: 0 1px 2px rgba(0,0,0,0.02); position: relative; box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact;'
              : 'border: 2px solid #a3c1ad; border-radius: 10px; background-color: #ffffff; padding: 6px; text-align: center; display: flex; flex-direction: column; justify-content: space-between; height: 95px; box-shadow: 0 1px 2px rgba(0,0,0,0.02); position: relative; box-sizing: border-box;';
            return `
              <div style="${cellStyle}">
                <span style="position: absolute; top: 2px; left: 4px; font-size: 8px; color: #a3c1ad; font-family: monospace;">#${cellCount}</span>
                ${isItemPaid ? '<span style="position: absolute; top: 2px; right: 3px; padding: 0 4px; border-radius: 3px; border: 1px solid #047857; background-color: #d1fae5; color: #065f46; font-family: sans-serif; font-size: 7px; font-weight: 900; letter-spacing: 0.05em; line-height: 1.3; -webkit-print-color-adjust: exact; print-color-adjust: exact;">PAID</span>' : ''}
                <div style="font-size: 11px; font-weight: bold; color: #002a54;">${dateStr} <span style="font-size: 8px; opacity: 0.7;">(R${sidx + 1})</span></div>
                <div style="border-top: 1px dashed #a3c1ad; margin: 2px 0;"></div>
                <div style="font-size: 16px; font-weight: 950; color: #0f172a;">${weightStr}<span style="font-size: 9px; font-weight: 500;">kg</span></div>
                <div style="font-size: 9px; color: #166534; font-weight: bold; margin-top: -2px;">₹${rateStr}</div>
                <div style="border-top: 1px dashed #a3c1ad; margin: 2px 0;"></div>
                <div style="font-size: 11px; font-style: italic; color: #3b5a80; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${measurementStr}">${measurementStr}</div>
              </div>
            `;
          });
        } else {
          cellCount++;
          const weightStr = tx.weight ? tx.weight.toFixed(1) : '0.0';
          const measurementStr = tx.specification || '-';
          const isTxPaid = isEntryPaid(tx);
          const cellStyle = isTxPaid
            ? 'border: 2px solid #059669; border-left: 4px solid #059669; border-radius: 10px; background-color: #ecfdf5; padding: 6px; text-align: center; display: flex; flex-direction: column; justify-content: space-between; height: 95px; box-shadow: 0 1px 2px rgba(0,0,0,0.02); position: relative; box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact;'
            : 'border: 2px solid #a3c1ad; border-radius: 10px; background-color: #ffffff; padding: 6px; text-align: center; display: flex; flex-direction: column; justify-content: space-between; height: 95px; box-shadow: 0 1px 2px rgba(0,0,0,0.02); position: relative; box-sizing: border-box;';
          return `
            <div style="${cellStyle}">
              <span style="position: absolute; top: 2px; left: 4px; font-size: 8px; color: #a3c1ad; font-family: monospace;">#${cellCount}</span>
              ${isTxPaid ? '<span style="position: absolute; top: 2px; right: 3px; padding: 0 4px; border-radius: 3px; border: 1px solid #047857; background-color: #d1fae5; color: #065f46; font-family: sans-serif; font-size: 7px; font-weight: 900; letter-spacing: 0.05em; line-height: 1.3; -webkit-print-color-adjust: exact; print-color-adjust: exact;">PAID</span>' : ''}
              <div style="font-size: 11px; font-weight: bold; color: #002a54;">${dateStr}</div>
              <div style="border-top: 1px dashed #a3c1ad; margin: 2px 0;"></div>
              <div style="font-size: 16px; font-weight: 950; color: #0f172a;">${weightStr}<span style="font-size: 9px; font-weight: 500;">kg</span></div>
              <div style="font-size: 9px; color: #166534; font-weight: bold; margin-top: -2px;">₹${tx.rate || 0}</div>
              <div style="border-top: 1px dashed #a3c1ad; margin: 2px 0;"></div>
              <div style="font-size: 11px; font-style: italic; color: #3b5a80; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${measurementStr}">${measurementStr}</div>
            </div>
          `;
        }
      }).join('');

      const paymentRows = ledgerData.paymentTxs.map(tx => `
        <div style="display: flex; justify-content: space-between; font-size: 13px; padding: 3px 0; color: #166534;">
          <span>&bull; ${new Date(tx.createdAt).toLocaleDateString('en-IN')} (${tx.note || 'Cash'}):</span>
          <strong>-₹${Math.abs(tx.amount).toLocaleString('en-IN')}</strong>
        </div>
      `).join('');

      htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <title>Ledger Card - ${customer?.name || 'Kathir'}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;700&family=Playpen+Sans:wght@400;600;800&display=swap');
            body {
              font-family: 'Caveat', 'Playpen Sans', cursive, sans-serif;
              font-size: 16px;
              color: #002a54;
              background-color: #f5f4ef;
              padding: 40px 15px;
              display: flex;
              justify-content: center;
            }
            .ledger-card {
              background-color: #fcfbf7;
              border: 3px solid #a3c1ad;
              border-radius: 24px;
              box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05);
              padding: 30px;
              max-width: 650px;
              width: 100%;
              box-sizing: border-box;
            }
            .text-center { text-align: center; }
            .mb-6 { margin-bottom: 24px; }
            .border-b { border-bottom: 2px dashed #a3c1ad; }
            .pb-4 { padding-bottom: 16px; }
            .grid {
              display: grid;
              grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
              gap: 8px;
              margin-bottom: 24px;
            }
            .print-btn {
              display: block;
              width: 100%;
              text-align: center;
              background: #002a54;
              color: white;
              border: none;
              padding: 12px;
              border-radius: 12px;
              font-weight: bold;
              cursor: pointer;
              margin-top: 24px;
              font-size: 15px;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              font-family: sans-serif;
            }
            .print-btn:hover {
              background: #1e3a8a;
            }
            @media print {
              body {
                background: white;
                padding: 0;
              }
              .ledger-card {
                border: none;
                box-shadow: none;
                padding: 0;
                max-width: 100%;
              }
              .print-btn {
                display: none !important;
              }
            }
          </style>
        </head>
        <body>
          <div class="ledger-card">
            <div style="border: 3px solid #0B5F30; border-radius: 1.5rem; padding: 16px; text-align: center; position: relative; margin-bottom: 24px; color: #0B5F30; background-color: #fcfbf7; box-sizing: border-box; font-family: Georgia, serif;">
              <!-- Logo / Badge on the Left -->
              <div style="position: absolute; left: 16px; top: 16px; display: flex; align-items: center; justify-content: center;">
                <svg width="56" height="56" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" style="color: #0B5F30;">
                  <circle cx="50" cy="50" r="42" stroke="#0B5F30" stroke-width="3" fill="none" />
                  <path d="M22 45 C25 25, 45 15, 65 20 C75 22, 82 32, 78 45 C75 52, 65 55, 55 58 C45 61, 32 68, 40 80 C44 86, 52 88, 62 82 C65 80, 68 76, 68 72" stroke="#0B5F30" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
                  <circle cx="78" cy="45" r="3" fill="#0B5F30" />
                  <circle cx="68" cy="72" r="3" fill="#0B5F30" />
                  <text x="50" y="65" font-family="Georgia, serif" font-size="48" font-weight="bold" font-style="italic" text-anchor="middle" fill="#0B5F30">K</text>
                </svg>
              </div>

              <!-- Cell Phone info on the Right -->
              <div style="position: absolute; right: 16px; top: 16px; text-align: right; font-size: 11px; font-weight: bold; font-family: sans-serif; line-height: 1.3;">
                ${headerPhones.split(',').map((ph, pi) => `<div>${pi === 0 ? 'Cell : ' + ph.trim() : ph.trim()}</div>`).join('')}
              </div>

              <div style="height: 24px;"></div>

              <!-- Business Title -->
              <h2 style="font-size: 28px; font-weight: 900; margin: 4px 0; text-transform: uppercase; tracking-wider: 0.05em; color: #0B5F30;">${headerTitle}</h2>
              
              <!-- Address -->
              <p style="font-size: 12px; color: #0B5F30; margin: 4px 0 0 0; font-weight: bold; font-family: monospace;">${headerSubtitle}</p>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; padding-bottom: 12px; border-bottom: 1px solid #a3c1ad;">
              <div>
                <span style="opacity: 0.8;">Client:</span>
                <strong style="font-size: 20px; text-transform: uppercase;">${customer?.name || transactions[0]?.customerName || 'N/A'}</strong>
              </div>
              <div style="text-align: right; font-size: 14px; opacity: 0.8;">
                ${customer?.phone ? `<div>Ph: ${customer.phone}</div>` : ''}
                <div>Date: ${new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}</div>
              </div>
            </div>

            <div class="grid">
              ${cuttingGridCells}
            </div>

            <div style="border-top: 2px dashed #a3c1ad; padding-top: 16px; display: flex; justify-content: space-between; align-items: flex-start; gap: 20px;">
              <div>
                ${ledgerData.paymentTxs.length > 0 ? `
                  <div style="background-color: #f0f7f4; padding: 12px; border-radius: 12px; border: 1px solid #d1e7dd; max-width: 250px;">
                    <div style="font-weight: bold; color: #146c43; margin-bottom: 6px; font-size: 14px;">Payments Received:</div>
                    ${paymentRows}
                  </div>
                ` : ''}
              </div>
              
              <div style="min-width: 240px; background-color: #ffffff; border: 2px solid #a3c1ad; border-radius: 16px; padding: 15px; box-sizing: border-box;">
                <div style="display: flex; justify-content: space-between; font-size: 15px; margin-bottom: 6px;">
                  <span style="opacity: 0.8;">Total Weight:</span>
                  <strong style="font-size: 17px;">${ledgerData.totalWeight.toFixed(2)} kg</strong>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 15px; margin-bottom: 6px;">
                  <span style="opacity: 0.8;">Charges (${ledgerData.totalWeight.toFixed(1)} * ₹${ledgerData.rateDisplay}):</span>
                  <strong>₹${ledgerData.totalCuttingCharge.toLocaleString('en-IN')}</strong>
                </div>
                ${ledgerData.previousBalance !== 0 ? `
                  <div style="display: flex; justify-content: space-between; font-size: 15px; margin-bottom: 6px;">
                    <span style="opacity: 0.8;">Previous Balance:</span>
                    <strong>₹${ledgerData.previousBalance.toLocaleString('en-IN')}</strong>
                  </div>
                ` : ''}
                ${ledgerData.totalPayments > 0 ? `
                  <div style="display: flex; justify-content: space-between; font-size: 15px; margin-bottom: 6px; color: #166534;">
                    <span style="opacity: 0.8;">Payments:</span>
                    <strong>-₹${ledgerData.totalPayments.toLocaleString('en-IN')}</strong>
                  </div>
                ` : ''}
                <div style="border-top: 2px solid #002a54; padding-top: 8px; margin-top: 8px; display: flex; justify-content: space-between; font-size: 18px; font-weight: 900; border-bottom: 4px double #002a54; padding-bottom: 4px;">
                  <span>GRAND TOTAL:</span>
                  <span>₹${ledgerData.grandTotal.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            <div style="text-align: center; margin-top: 24px; padding-top: 16px; border-top: 1px dashed #a3c1ad; font-size: 12px; opacity: 0.7;">
              <p>${customFooter}</p>
              <p style="margin-top: 4px; font-size: 11px;">Kathir Billing Network</p>
            </div>

            <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
          </div>
        </body>
        </html>
      `;
    } else {
      const isStatement = type === 'statement';
      const txRows = transactions.map(tx => {
        const isTxPaid = tx.type === 'cutting' && isEntryPaid(tx);
        const rowStyle = isTxPaid
          ? 'border-bottom: 1px dashed #cbd5e1; background-color: #ecfdf5; border-left: 4px solid #059669; -webkit-print-color-adjust: exact; print-color-adjust: exact;'
          : 'border-bottom: 1px dashed #cbd5e1;';
        return `
        <tr style="${rowStyle}">
          <td style="padding: 8px ${isTxPaid ? '6px' : '0'}; font-size: 11px; text-align: left;">
            <strong>${tx.type === 'cutting' ? `${tx.fabricType} Cutting` : 'Payment Recv.'}</strong>
            <div style="font-size: 9px; color: #64748b; margin-top: 2px;">
              ${tx.type === 'cutting' ? `${tx.weight?.toFixed(2)} kg @ ₹${tx.rate}/kg` : (tx.note || 'Cash/UPI')}
              &bull; ${new Date(tx.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
            </div>
          </td>
          <td style="text-align: right; font-weight: bold; font-size: 11px; padding: 8px ${isTxPaid ? '6px' : '0'}; white-space: nowrap; color: ${tx.type === 'cutting' ? '#0f172a' : '#15803d'}">
            ${tx.type === 'cutting' ? `₹${tx.amount.toLocaleString('en-IN')}${isTxPaid ? PAID_PRINT_CHIP_HTML : ''}` : `-₹${Math.abs(tx.amount).toLocaleString('en-IN')}`}
          </td>
        </tr>
      `;
      }).join('');

      htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <title>Receipt - ${customer?.name || 'Kathir'}</title>
          <style>
            body {
              font-family: monospace;
              font-size: 13px;
              line-height: 1.4;
              color: #1e293b;
              background-color: #f1f5f9;
              padding: 40px 10px;
              display: flex;
              justify-content: center;
            }
            .receipt-card {
              background: white;
              border: 1px solid #cbd5e1;
              border-radius: 16px;
              box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);
              padding: 24px;
              max-width: 420px;
              width: 100%;
              box-sizing: border-box;
            }
            .text-center { text-align: center; }
            .mb-4 { margin-bottom: 16px; }
            .mb-6 { margin-bottom: 24px; }
            .border-b { border-bottom: 1px solid #cbd5e1; }
            .border-dashed { border-style: dashed; }
            .pb-4 { padding-bottom: 16px; }
            .font-bold { font-weight: bold; }
            .font-black { font-weight: 900; }
            .uppercase { text-transform: uppercase; }
            .flex { display: flex; }
            .justify-between { justify-content: space-between; }
            .text-slate-400 { color: #94a3b8; }
            .text-slate-500 { color: #64748b; }
            .text-slate-900 { color: #0f172a; }
            .text-indigo-600 { color: #4f46e5; }
            .text-green-700 { color: #15803d; }
            .mt-1 { margin-top: 4px; }
            .mt-4 { margin-top: 16px; }
            .pt-4 { padding-top: 16px; }
            @media print {
              body {
                background: white;
                padding: 0;
              }
              .receipt-card {
                border: none;
                box-shadow: none;
                padding: 0;
                max-width: 100%;
              }
              .print-btn {
                display: none !important;
              }
            }
            .print-btn {
              display: block;
              width: 100%;
              text-align: center;
              background: #0f172a;
              color: white;
              border: none;
              padding: 12px;
              border-radius: 12px;
              font-weight: bold;
              cursor: pointer;
              margin-top: 24px;
              font-size: 13px;
              text-transform: uppercase;
              letter-spacing: 0.05em;
            }
            .print-btn:hover {
              background: #1e293b;
            }
          </style>
        </head>
        <body>
          <div class="receipt-card">
            <div class="text-center mb-6 border-b border-dashed border-slate-300 pb-4">
              <!-- Simplified Logo -->
              <div style="display: flex; justify-content: center; margin-bottom: 6px;">
                <div style="border: 1px solid #000; border-radius: 50%; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; font-family: Georgia, serif; font-weight: 900; font-style: italic; font-size: 14px;">
                  K
                </div>
              </div>
              <h4 style="font-size: 18px; font-weight: 900; margin: 0; text-transform: uppercase;">${headerTitle}</h4>
              <p style="font-size: 11px; color: #64748b; margin: 4px 0 0 0;">${headerSubtitle}</p>
              <p style="font-size: 11px; color: #334155; margin: 2px 0 0 0; font-weight: bold;">Cell: ${headerPhones}</p>
              <p style="font-size: 9px; color: #94a3b8; margin: 6px 0 0 0; text-transform: uppercase; tracking-spacing: 0.05em;">${isStatement ? 'Continuous Ledger Statement' : 'Continuous Ledger Slip'}</p>
            </div>

            <div style="font-size: 11px; margin-bottom: 16px;" class="border-b border-dashed border-slate-300 pb-4">
              <div class="flex justify-between">
                <span class="text-slate-500">CLIENT:</span>
                <strong class="uppercase text-slate-900">${customer?.name || transactions[0]?.customerName || 'N/A'}</strong>
              </div>
              ${customer?.phone ? `
              <div class="flex justify-between" style="margin-top: 4px;">
                <span class="text-slate-500">PHONE:</span>
                <span class="text-slate-900">${customer.phone}</span>
              </div>` : ''}
              <div class="flex justify-between" style="margin-top: 4px;">
                <span class="text-slate-500">DATE GENERATED:</span>
                <span>${new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
              </div>
            </div>

            ${isStatement ? `
            <div class="mb-4">
              <table style="width: 100%; border-collapse: collapse;">
                <thead>
                  <tr style="border-bottom: 2px solid #0f172a;">
                    <th style="text-align: left; font-size: 10px; font-weight: bold; padding-bottom: 6px;">DESCRIPTION</th>
                    <th style="text-align: right; font-size: 10px; font-weight: bold; padding-bottom: 6px;">AMOUNT (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  ${txRows}
                </tbody>
              </table>
            </div>

            <div class="pt-4 border-t border-dashed border-slate-300 space-y-2 text-xs">
              <div class="flex justify-between">
                <span class="text-slate-500">Total Fabric Weight:</span>
                <span class="font-bold text-slate-900">${stats.totalKgs.toFixed(2)} kg</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-500">Total Bill Amount:</span>
                <span class="font-bold text-slate-900">₹${stats.totalBilled.toLocaleString('en-IN')}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-500">Total Received Paid:</span>
                <span class="font-bold text-green-700">₹${stats.totalPaid.toLocaleString('en-IN')}</span>
              </div>
              <div class="flex justify-between" style="border-top: 1.5px solid #0f172a; padding-top: 8px; font-size: 13px; font-weight: 900;">
                <span>OUTSTANDING DUE:</span>
                <span class="text-indigo-600">₹${(customer?.balance ?? 0).toLocaleString('en-IN')}</span>
              </div>
            </div>
            ` : `
            <div class="space-y-4">
              ${transactions.map((t, idx) => `
                <div style="${idx > 0 ? 'border-top: 1px dashed #cbd5e1; padding-top: 16px; margin-top: 16px;' : ''}">
                  <div class="flex justify-between text-xs">
                    <span class="text-slate-500">SLIP NO :</span>
                    <strong>${t.id}</strong>
                  </div>
                  <div class="flex justify-between text-xs" style="margin-top: 2px;">
                    <span class="text-slate-500">OPERATOR:</span>
                    <span>${t.recordedBy}</span>
                  </div>
                  <div class="flex justify-between text-xs" style="margin-top: 2px;">
                    <span class="text-slate-500">DATE:</span>
                    <span>${new Date(t.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                  <div class="flex justify-between font-bold" style="font-size: 14px; margin-top: 8px; color: ${t.type === 'cutting' ? '#0f172a' : '#15803d'}">
                    <span>${t.type === 'cutting' ? `${t.fabricType} Cutting` : 'Payment Received'}</span>
                    <span>${t.type === 'cutting' ? `₹${t.amount.toLocaleString()}` : `-₹${Math.abs(t.amount).toLocaleString()}`}</span>
                  </div>
                  ${t.type === 'cutting' ? `
                  <div style="font-size: 11px; margin-top: 6px; background-color: #f8fafc; padding: 6px 10px; border-radius: 8px; color: #475569;">
                    <div>&bull; Weight: ${t.weight?.toFixed(2)} kg</div>
                    <div>&bull; Rate: ₹${t.rate}/kg</div>
                    ${t.specification ? `<div>&bull; Lot Spec: ${t.specification}</div>` : ''}
                    ${t.batchWeights ? `<div>&bull; Roll Weights: ${t.batchWeights}</div>` : ''}
                  </div>` : ''}
                </div>
              `).join('')}
            </div>
            `}

            <div class="text-center mt-6 border-t border-dashed border-slate-300 pt-4" style="font-size: 10px; color: #94a3b8;">
              <p>${customFooter}</p>
              <p style="margin-top: 4px; font-size: 9px;">Kathir Billing Network</p>
            </div>

            <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
          </div>
        </body>
        </html>
      `;
    }

    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Kathir_Ledger_${customer?.name || 'Slip'}_${new Date().toISOString().split('T')[0]}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {/* Dynamic style tag that triggers ONLY when window.print() is executed while this modal is open */}
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;700&family=Playpen+Sans:wght@400;600;800&display=swap');
        
        .font-handwritten {
          font-family: 'Caveat', 'Playpen Sans', cursive, sans-serif !important;
        }

        @media print {
          body {
            background: ${printStyle === 'traditional' ? '#FCFBF7 !important' : 'white !important'};
          }
          body * {
            visibility: hidden !important;
          }
          #print-preview-element, #print-preview-element * {
            visibility: visible !important;
          }
          #print-preview-element {
            position: ${printStyle === 'traditional' ? 'relative !important' : 'absolute !important'};
            left: ${printStyle === 'traditional' ? 'auto !important' : '0 !important'};
            top: ${printStyle === 'traditional' ? 'auto !important' : '0 !important'};
            margin: ${printStyle === 'traditional' ? '15mm auto !important' : '0 !important'};
            width: ${printStyle === 'traditional' ? '100% !important; max-width: 210mm !important' : '80mm !important'};
            background: ${printStyle === 'traditional' ? '#FCFBF7 !important' : 'white !important'};
            color: ${printStyle === 'traditional' ? '#002A54 !important' : 'black !important'};
            padding: ${printStyle === 'traditional' ? '15mm !important' : '4mm !important'};
            box-shadow: none !important;
            border: none !important;
            font-family: ${printStyle === 'traditional' ? "'Caveat', 'Playpen Sans', cursive, sans-serif !important" : 'monospace !important'};
          }
          /* Hide non-print elements in print mode */
          .no-print-preview {
            display: none !important;
          }
        }
      `}} />

      <AnimatePresence>
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto no-print-preview">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl border border-slate-200/10 max-w-4xl w-full flex flex-col md:flex-row overflow-hidden max-h-[90vh]"
          >
            {/* Left Hand: Controls & Customization */}
            <div className="flex-1 p-6 md:p-8 border-b md:border-b-0 md:border-r border-slate-200/10 flex flex-col justify-between overflow-y-auto">
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                      <Eye size={10} /> Active Print Preview
                    </span>
                    <h2 className="text-xl font-black text-slate-900 dark:text-white mt-2 uppercase tracking-tight">
                      Ledger PDF & Thermal Engine
                    </h2>
                  </div>
                  <button
                    onClick={onClose}
                    className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full bg-slate-50 dark:bg-slate-800 transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>

                 {/* Print Template Switcher */}
                 <div className="space-y-3 p-3 bg-indigo-50/30 dark:bg-indigo-950/10 rounded-2xl border border-indigo-100/5">
                   <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">Print Template Style</span>
                   <div className="flex gap-2 p-1 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/5 shadow-inner">
                     <button
                       type="button"
                       onClick={() => setPrintStyle('traditional')}
                       className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                         printStyle === 'traditional'
                           ? 'bg-indigo-600 text-white shadow-sm font-bold'
                           : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                       }`}
                     >
                       <FileText size={12} /> Traditional Card
                     </button>
                     <button
                       type="button"
                       onClick={() => setPrintStyle('modern')}
                       className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                         printStyle === 'modern'
                           ? 'bg-indigo-600 text-white shadow-sm font-bold'
                           : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                       }`}
                     >
                       <Printer size={12} /> Modern POS Slip
                     </button>
                   </div>
                   
                   {/* Quick PDF Download, Share & Image right under Template Switcher */}
                   <div className="flex flex-wrap gap-2">
                     <button
                       type="button"
                       disabled={pdfBusy !== null}
                       onClick={() => void handleDownloadPdf()}
                       className="flex-1 py-2.5 px-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                     >
                       {pdfBusy === 'download' ? <Loader2 size={12} className="animate-spin" /> : <DownloadCloud size={12} />}
                       <span>{pdfBusy === 'download' ? 'Preparing...' : 'Download PDF'}</span>
                     </button>
                     <button
                       type="button"
                       disabled={pdfBusy !== null}
                       onClick={() => void handleSharePdf()}
                       className="flex-1 py-2.5 px-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                     >
                       {pdfBusy === 'share' ? <Loader2 size={12} className="animate-spin" /> : <Share2 size={12} />}
                       <span>{pdfBusy === 'share' ? 'Preparing...' : 'Share PDF'}</span>
                     </button>
                     {type === 'statement' && (
                       <button
                         type="button"
                         disabled={pdfBusy !== null}
                         onClick={() => void handleShareImage()}
                         className="w-full py-2 px-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                         title="Easy-to-open bill image for WhatsApp"
                       >
                         {pdfBusy === 'image' ? <Loader2 size={12} className="animate-spin" /> : <ImageIcon size={12} />}
                         <span>{pdfBusy === 'image' ? 'Preparing Image...' : 'Share Image (WhatsApp Photo)'}</span>
                       </button>
                     )}
                   </div>
                 </div>

                {/* Tab select for controls */}
                <div className="flex gap-2 p-1 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/5">
                  <button
                    onClick={() => setActiveTab('preview')}
                    className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all ${
                      activeTab === 'preview'
                        ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    PDF Quick Guide
                  </button>
                  <button
                    onClick={() => setActiveTab('options')}
                    className={`flex-1 py-2 text-[11px] font-black uppercase tracking-wider rounded-lg transition-all ${
                      activeTab === 'options'
                        ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    <Settings size={11} className="inline mr-1" /> Header Options
                  </button>
                </div>

                {activeTab === 'preview' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-950/50 p-4 rounded-2xl">
                      <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950 dark:text-emerald-300 flex items-center gap-1.5">
                        <FileText size={13} /> Automatic Offline PDF Ready
                      </h4>
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-400 mt-1.5 leading-relaxed font-sans font-medium">
                        Generates an A4 portrait PDF offline that opens cleanly on every phone, computer, and WhatsApp preview.
                      </p>
                      <div className="text-[11px] font-sans font-bold text-emerald-950 dark:text-emerald-200 mt-2 space-y-1">
                        <div className="flex items-center gap-2">
                          <ArrowRight size={10} className="text-emerald-500" />
                          <span>Tap <strong>"Download PDF"</strong> to save the ledger card automatically.</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <ArrowRight size={10} className="text-emerald-500" />
                          <span>Tap <strong>"Share PDF"</strong> to send directly to WhatsApp.</span>
                        </div>
                      </div>
                    </div>

                    <div className="border border-slate-200/10 p-4 rounded-2xl space-y-3">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Include details in PDF</h4>
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showSpecs}
                            onChange={(e) => setShowSpecs(e.target.checked)}
                            className="rounded text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>Fabric Weights & Specs</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showDateTime}
                            onChange={(e) => setShowDateTime(e.target.checked)}
                            className="rounded text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>Date & Time Stamp</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showOperator}
                            onChange={(e) => setShowOperator(e.target.checked)}
                            className="rounded text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>Operator ID</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showActiveBanner}
                            onChange={(e) => setShowActiveBanner(e.target.checked)}
                            className="rounded text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>Show Header Banner</span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'options' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Header Title</label>
                      <input
                        type="text"
                        value={headerTitle}
                        onChange={(e) => setHeaderTitle(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-bold border border-slate-200/10 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Header Subtitle (Address)</label>
                      <input
                        type="text"
                        value={headerSubtitle}
                        onChange={(e) => setHeaderSubtitle(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-bold border border-slate-200/10 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Header Contact Numbers</label>
                      <input
                        type="text"
                        value={headerPhones}
                        onChange={(e) => setHeaderPhones(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-bold border border-slate-200/10 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Footer Text</label>
                      <input
                        type="text"
                        value={customFooter}
                        onChange={(e) => setCustomFooter(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-bold border border-slate-200/10 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* PDF, Share & Secondary Action Buttons */}
              <div className="space-y-2.5 mt-6">
                {pdfError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle size={15} className="shrink-0" />
                      <span className="font-semibold truncate">{pdfError.message}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void (pdfError.action === 'share'
                          ? handleSharePdf()
                          : pdfError.action === 'image'
                            ? handleShareImage()
                            : handleDownloadPdf())
                      }
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <RotateCcw size={11} /> Retry
                    </button>
                  </div>
                )}

                <div className={`grid gap-2.5 ${type === 'statement' ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  <button
                    type="button"
                    disabled={pdfBusy !== null}
                    onClick={() => void handleDownloadPdf()}
                    className="py-3.5 px-2 text-white text-[11px] font-black uppercase tracking-wider rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-indigo-600/20 border-b-4 border-indigo-800"
                  >
                    {pdfBusy === 'download' ? <Loader2 size={14} className="animate-spin shrink-0" /> : <DownloadCloud size={14} className="shrink-0" />}
                    <span className="truncate">{pdfBusy === 'download' ? 'Preparing...' : 'Download PDF'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={pdfBusy !== null}
                    onClick={() => void handleSharePdf()}
                    className="py-3.5 px-2 text-white text-[11px] font-black uppercase tracking-wider rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-600/20 border-b-4 border-emerald-800"
                  >
                    {pdfBusy === 'share' ? <Loader2 size={14} className="animate-spin shrink-0" /> : <Share2 size={14} className="shrink-0" />}
                    <span className="truncate">{pdfBusy === 'share' ? 'Preparing...' : 'Share PDF'}</span>
                  </button>

                  {type === 'statement' && (
                    <button
                      type="button"
                      disabled={pdfBusy !== null}
                      onClick={() => void handleShareImage()}
                      className="py-3.5 px-2 text-white text-[11px] font-black uppercase tracking-wider rounded-2xl bg-teal-600 hover:bg-teal-500 disabled:opacity-60 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-teal-600/20 border-b-4 border-teal-800"
                      title="Easy-to-open bill image for WhatsApp"
                    >
                      {pdfBusy === 'image' ? <Loader2 size={14} className="animate-spin shrink-0" /> : <ImageIcon size={14} className="shrink-0" />}
                      <span className="truncate">{pdfBusy === 'image' ? 'Preparing...' : 'Share Image'}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 relative">
                  <button
                    type="button"
                    onClick={() => setIsWhatsAppOpen(true)}
                    className="flex-1 py-2.5 px-3 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer border border-emerald-200/70 dark:border-emerald-800/60"
                  >
                    <MessageSquare size={13} /> WhatsApp Text
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintAction}
                    className="flex-1 py-2.5 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer border border-slate-200 dark:border-slate-700"
                  >
                    <Printer size={13} /> Print
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedMenu((v) => !v)}
                      className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition-all cursor-pointer border border-slate-200 dark:border-slate-700"
                      title="More export options"
                      aria-label="More export options"
                    >
                      <MoreVertical size={15} />
                    </button>
                    {showAdvancedMenu && (
                      <div className="absolute right-0 bottom-12 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-20">
                        <button
                          type="button"
                          onClick={handleDownloadHTMLFile}
                          className="w-full px-3.5 py-2 text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                        >
                          <FileText size={13} className="text-slate-400" />
                          <span>HTML (advanced)</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

             {/* Right Hand: POS Slip Visualizer Rollup */}
             <div className="flex-1 bg-slate-100 dark:bg-slate-950 p-6 flex items-center justify-center overflow-y-auto max-h-[90vh] md:max-h-none">
               <div className="relative w-full max-w-sm">
                 {/* Paper Top Jagged Cutout Effect */}
                 {printStyle === 'modern' && (
                   <div className="absolute top-0 left-0 right-0 h-2 bg-[linear-gradient(135deg,#e1e8f0_25%,transparent_25%),linear-gradient(225deg,#e1e8f0_25%,transparent_25%)] dark:bg-[linear-gradient(135deg,#020617_25%,transparent_25%),linear-gradient(225deg,#020617_25%,transparent_25%)] bg-[size:10px_10px] z-10"></div>
                 )}
                 
                 {/* Simulated Thermal Paper Card */}
                 <div
                   id="print-preview-element"
                   className={printStyle === 'traditional' 
                     ? "bg-[#FCFBF7] text-[#002A54] p-6 md:p-8 relative border border-slate-300/60 pb-12 rounded-2xl shadow-2xl transition-all font-handwritten"
                     : "bg-white text-slate-950 p-6 md:p-8 font-mono shadow-2xl relative border-x border-slate-300/50 pb-12 rounded-b-md"
                   }
                   style={printStyle === 'traditional' ? { fontFamily: "'Caveat', 'Playpen Sans', cursive, sans-serif" } : {}}
                 >
                  {printStyle === 'traditional' ? (
                    // Traditional Handwriting Ledger Card layout
                    <>
                      {showActiveBanner && (
                        <div className="border-[3px] border-[#0B5F30] rounded-[1.5rem] p-4 text-center relative mb-6 text-[#0B5F30] bg-[#fcfbf7] select-none font-serif">
                          {/* Logo / Badge on the Left */}
                          <div className="absolute left-3 top-3 hidden sm:flex items-center justify-center">
                            <svg width="56" height="56" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-[#0B5F30]">
                              <circle cx="50" cy="50" r="42" stroke="#0B5F30" strokeWidth="3" fill="none" />
                              <path d="M22 45 C25 25, 45 15, 65 20 C75 22, 82 32, 78 45 C75 52, 65 55, 55 58 C45 61, 32 68, 40 80 C44 86, 52 88, 62 82 C65 80, 68 76, 68 72" stroke="#0B5F30" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                              <circle cx="78" cy="45" r="3" fill="#0B5F30" />
                              <circle cx="68" cy="72" r="3" fill="#0B5F30" />
                              <text x="50" y="65" fontFamily="Georgia, serif" fontSize="48" fontWeight="bold" fontStyle="italic" textAnchor="middle" fill="#0B5F30">K</text>
                            </svg>
                          </div>

                          {/* Cell Phone info on the Right */}
                          <div className="sm:absolute sm:right-4 sm:top-3 text-center sm:text-right text-[10px] sm:text-xs font-sans font-black text-[#0B5F30] leading-tight mb-2 sm:mb-0">
                            {headerPhones.split(',').map((ph, pi) => (
                              <div key={pi}>{pi === 0 ? `Cell : ${ph.trim()}` : ph.trim()}</div>
                            ))}
                          </div>

                          {/* Spacing to clear absolute badge on desktop */}
                          <div className="hidden sm:block h-6"></div>

                          {/* Business Title */}
                          <h4 className="text-xl sm:text-3xl font-black tracking-wider text-[#0B5F30] uppercase my-1 font-serif">
                            {headerTitle}
                          </h4>

                          {/* Address */}
                          <p className="text-[10px] sm:text-xs text-[#0B5F30] font-bold tracking-wide font-mono">
                            {headerSubtitle}
                          </p>
                        </div>
                      )}

                      {/* Client Info Block */}
                      <div className="flex justify-between items-center pb-3 mb-4 border-b border-[#A3C1AD] text-base">
                        <div>
                          <span className="opacity-75">Client: </span>
                          <strong className="text-xl font-bold uppercase">{customer?.name || transactions[0]?.customerName || 'N/A'}</strong>
                        </div>
                        <div className="text-right text-sm">
                          {customer?.phone && <div className="opacity-75">Ph: {customer.phone}</div>}
                          <div className="opacity-75">Date: {new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}</div>
                        </div>
                      </div>

                      {/* Gridded Boxes of Cutting Transactions */}
                      <div className="grid grid-cols-3 gap-2 mb-6">
                        {(() => {
                          let visualIndex = 0;
                          return ledgerData.cuttingTxs.flatMap((tx) => {
                            const d = new Date(tx.createdAt);
                            const dateStr = `${d.getDate()}/${d.getMonth() + 1}`;
                            
                            if (tx.batchItems && tx.batchItems.length > 0) {
                              return tx.batchItems.map((item, sidx) => {
                                visualIndex++;
                                const itemIndex = visualIndex;
                                const weightStr = item.weight ? item.weight.toFixed(1) : '0.0';
                                const measurementStr = item.measurement || tx.specification || '-';
                                const isItemPaid = isBatchItemPaid(item, tx);
                                return (
                                  <div 
                                    key={`${tx.id}-${item.id || sidx}`} 
                                    className={`border-2 rounded-xl p-2 text-center flex flex-col justify-between h-24 shadow-sm relative overflow-hidden ${
                                      isItemPaid
                                        ? 'border-emerald-600 border-l-4 border-l-emerald-600 bg-emerald-50/90'
                                        : 'border-[#A3C1AD] bg-white'
                                    }`}
                                  >
                                    <span className="absolute top-0.5 left-1 text-[8px] opacity-45 font-mono">#{itemIndex}</span>
                                    {isItemPaid && (
                                      <span className="absolute top-0.5 right-1 px-1 py-0.2 rounded border border-emerald-700 bg-emerald-100 text-emerald-900 font-sans text-[7px] font-black uppercase tracking-wider leading-tight">
                                        PAID
                                      </span>
                                    )}
                                    <div className="text-xs font-bold tracking-wide">{dateStr} <span className="text-[8px] opacity-65">(R{sidx + 1})</span></div>
                                    <div className="border-t border-dashed border-[#A3C1AD] my-0.5"></div>
                                    <div className="text-lg font-black text-blue-900 tracking-tight leading-none">{weightStr}<span className="text-[10px] font-medium">kg</span></div>
                                    <div className="text-[9px] text-emerald-700 font-bold -mt-1 leading-none">₹{item.rate || tx.rate}/kg</div>
                                    <div className="border-t border-dashed border-[#A3C1AD] my-0.5"></div>
                                    <div className="text-[10px] font-semibold italic opacity-95 truncate" title={measurementStr}>{measurementStr}</div>
                                  </div>
                                );
                              });
                            }

                            visualIndex++;
                            const itemIndex = visualIndex;
                            const weightStr = tx.weight ? tx.weight.toFixed(1) : '0.0';
                            const measurementStr = tx.specification || '-';
                            const isTxPaid = isEntryPaid(tx);
                            return (
                              <div 
                                key={tx.id} 
                                className={`border-2 rounded-xl p-2 text-center flex flex-col justify-between h-24 shadow-sm relative overflow-hidden ${
                                  isTxPaid
                                    ? 'border-emerald-600 border-l-4 border-l-emerald-600 bg-emerald-50/90'
                                    : 'border-[#A3C1AD] bg-white'
                                }`}
                              >
                                <span className="absolute top-0.5 left-1 text-[8px] opacity-45 font-mono">#{itemIndex}</span>
                                {isTxPaid && (
                                  <span className="absolute top-0.5 right-1 px-1 py-0.2 rounded border border-emerald-700 bg-emerald-100 text-emerald-900 font-sans text-[7px] font-black uppercase tracking-wider leading-tight">
                                    PAID
                                  </span>
                                )}
                                <div className="text-xs font-bold tracking-wide">{dateStr}</div>
                                <div className="border-t border-dashed border-[#A3C1AD] my-1"></div>
                                <div className="text-lg font-black text-blue-900 tracking-tight leading-none">{weightStr}<span className="text-[10px] font-medium">kg</span></div>
                                <div className="text-[9px] text-emerald-700 font-bold -mt-1 leading-none">₹{tx.rate}/kg</div>
                                <div className="border-t border-dashed border-[#A3C1AD] my-1"></div>
                                <div className="text-[10px] font-semibold italic opacity-95 truncate" title={tx.specification}>{measurementStr}</div>
                              </div>
                            );
                          });
                        })()}
                      </div>

                      {/* Calculations & Formula Block */}
                      <div className="border-t-2 border-dashed border-[#A3C1AD] pt-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        {ledgerData.paymentTxs.length > 0 && (
                          <div className="text-sm space-y-1 w-full md:max-w-xs bg-[#F0F7F4] p-3 rounded-xl border border-emerald-100">
                            <div className="font-bold text-emerald-800">Payments Received:</div>
                            {ledgerData.paymentTxs.map(tx => (
                              <div key={tx.id} className="flex justify-between gap-4 text-xs">
                                <span>{new Date(tx.createdAt).toLocaleDateString('en-IN')} ({tx.note || 'Cash'}):</span>
                                <span className="font-bold text-emerald-700">-₹{Math.abs(tx.amount).toLocaleString('en-IN')}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        
                        <div className="ml-auto w-full md:w-auto min-w-[240px] space-y-2 bg-white p-4 rounded-2xl border-2 border-[#A3C1AD] shadow-sm">
                          <div className="flex justify-between items-center text-sm">
                            <span className="opacity-80">Total Weight:</span>
                            <span className="font-bold text-lg">{ledgerData.totalWeight.toFixed(2)} kg</span>
                          </div>
                          
                          <div className="flex justify-between items-center text-sm">
                            <span className="opacity-80">
                              Charges ({ledgerData.totalWeight.toFixed(1)} * ₹{ledgerData.rateDisplay}/kg):
                            </span>
                            <span className="font-bold">₹{ledgerData.totalCuttingCharge.toLocaleString('en-IN')}</span>
                          </div>

                          {ledgerData.previousBalance !== 0 && (
                            <div className="flex justify-between items-center text-sm">
                              <span className="opacity-80">Previous Balance:</span>
                              <span className="font-bold">₹{ledgerData.previousBalance.toLocaleString('en-IN')}</span>
                            </div>
                          )}

                          {ledgerData.totalPayments > 0 && (
                            <div className="flex justify-between items-center text-sm text-emerald-700">
                              <span className="opacity-80">Payments:</span>
                              <span className="font-bold">-₹{ledgerData.totalPayments.toLocaleString('en-IN')}</span>
                            </div>
                          )}

                          <div className="border-t-2 border-[#002a54] pt-2 flex justify-between items-center text-base font-bold border-b-4 border-double border-[#002a54] pb-1">
                            <span>GRAND TOTAL:</span>
                            <span className="text-lg font-black text-blue-900">₹{ledgerData.grandTotal.toLocaleString('en-IN')}</span>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    // Modern POS Slip layout
                    <>
                      {showActiveBanner && (
                        <div className="text-center space-y-1 border-b border-dashed border-slate-300 pb-4 mb-4 text-slate-950">
                          {/* Simplified Logo/Icon for Thermal print */}
                          <div className="flex justify-center mb-1">
                            <div className="border border-slate-950 rounded-full w-8 h-8 flex items-center justify-center font-serif font-black italic text-sm">
                              K
                            </div>
                          </div>
                          <h4 className="text-base font-black tracking-tight uppercase leading-none">{headerTitle}</h4>
                          <p className="text-[9px] text-slate-800 font-mono font-medium max-w-[240px] mx-auto leading-tight">{headerSubtitle}</p>
                          <div className="text-[9px] text-slate-700 font-mono font-bold mt-1">
                            Cell: {headerPhones}
                          </div>
                          <p className="text-[8px] text-slate-500 font-sans mt-2 uppercase tracking-widest border-t border-dotted border-slate-200 pt-1.5">
                            {type === 'statement' ? 'Ledger Statement' : 'Ledger Slip'}
                          </p>
                        </div>
                      )}

                      {/* Client Info Block */}
                      <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-4 mb-4 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-400">CLIENT:</span>
                          <strong className="uppercase text-slate-950 font-bold">{customer?.name || transactions[0]?.customerName || 'N/A'}</strong>
                        </div>
                        {customer?.phone && (
                          <div className="flex justify-between">
                            <span className="text-slate-400">PHONE:</span>
                            <span className="text-slate-950">{customer.phone}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-slate-400">DATE PRINTED:</span>
                          <span>{new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                        </div>
                      </div>

                      {/* Content based on print type */}
                      {type === 'statement' ? (
                        <div className="space-y-4">
                          <div className="border-b border-slate-200 pb-1 text-[10px] font-black text-slate-400 flex justify-between">
                            <span>DESCRIPTION</span>
                            <span>AMOUNT</span>
                          </div>

                          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                            {transactions.map(tx => {
                              const date = new Date(tx.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
                              const isTxPaid = tx.type === 'cutting' && isEntryPaid(tx);
                              return (
                                <div
                                  key={tx.id}
                                  className={`flex justify-between items-start gap-2 text-xs border-b border-dotted border-slate-100 pb-1.5 ${
                                    isTxPaid ? `${PAID_SURFACE_CLASS} rounded-r-lg px-2 py-1` : ''
                                  }`}
                                >
                                  <div>
                                    <span className="font-bold text-slate-900 block">
                                      {tx.type === 'cutting' ? `${tx.fabricType} Cutting` : 'Payment Received'}
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      {tx.type === 'cutting' ? `${tx.weight?.toFixed(2)} kg @ ₹${tx.rate}` : (tx.note || 'Cash/UPI')}
                                      {' '}• {date}
                                    </span>
                                  </div>
                                  <span className={`font-bold inline-flex items-center gap-1.5 shrink-0 ${tx.type === 'cutting' ? 'text-slate-900' : 'text-emerald-700'}`}>
                                    <span>{tx.type === 'cutting' ? `₹${tx.amount.toLocaleString()}` : `-₹${Math.abs(tx.amount).toLocaleString()}`}</span>
                                    {isTxPaid && <span className={PAID_CHIP_CLASS}>PAID</span>}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          <div className="border-t border-dashed border-slate-300 pt-4 space-y-2 text-xs">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Total Fabric Weight:</span>
                              <span className="font-bold text-slate-900">{stats.totalKgs.toFixed(2)} kg</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Total Bill Amount:</span>
                              <span className="font-bold text-slate-900">₹{stats.totalBilled.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Total Received Paid:</span>
                              <span className="font-bold text-green-700">₹{stats.totalPaid.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="flex justify-between border-t border-slate-950 pt-2 text-[13px] font-black text-slate-950">
                              <span>OUTSTANDING DUE:</span>
                              <span className="text-indigo-600 font-bold">₹{(customer?.balance ?? 0).toLocaleString('en-IN')}</span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
                          {transactions.map((tx, idx) => renderSingleTxHtml(tx, idx))}
                        </div>
                      )}
                    </>
                  )}

                  {/* Receipt Footer */}
                  <div className="border-t border-dashed border-slate-300 pt-4 mt-6 text-center text-[10px] text-slate-400">
                    <p>{customFooter}</p>
                    <p className="mt-1 font-sans text-[8px] tracking-widest text-slate-300 uppercase">Kathir Billing Network</p>
                  </div>
                </div>

                {/* Paper Roll Bottom Torn Curled Border Effect */}
                <div className="absolute bottom-[-10px] left-0 right-0 h-3 bg-[linear-gradient(45deg,transparent_33.333%,#cbd5e1_33.333%,#cbd5e1_66.667%,transparent_66.667%),linear-gradient(-45deg,transparent_33.333%,#cbd5e1_33.333%,#cbd5e1_66.667%,transparent_66.667%)] dark:bg-[linear-gradient(45deg,transparent_33.333%,#020617_33.333%,#020617_66.667%,transparent_66.667%),linear-gradient(-45deg,transparent_33.333%,#020617_33.333%,#020617_66.667%,transparent_66.667%)] bg-[size:12px_12px] opacity-20"></div>
              </div>
            </div>
          </motion.div>
        </div>
      </AnimatePresence>

      <WhatsAppShareModal
        isOpen={isWhatsAppOpen}
        onClose={() => setIsWhatsAppOpen(false)}
        customer={customer}
        customerName={customer?.name || transactions[0]?.customerName}
        phone={customer?.phone}
        type={type}
        transactions={transactions}
        singleTransaction={transactions.length === 1 ? transactions[0] : null}
        customHeader={headerTitle}
        customFooter={customFooter}
      />

      <ImageSharePreviewModal
        isOpen={imagePreviewState !== null}
        onClose={() => setImagePreviewState(null)}
        image={imagePreviewState?.image ?? null}
        shareTitle={imagePreviewState?.image.fileName}
        shareText={imagePreviewState?.shareText || ''}
        customerPhone={customer?.phone}
        customerName={customer?.name || transactions[0]?.customerName}
        onAfterShare={() => {
          transactions.forEach(tx => {
            if (onMarkAsPrinted) onMarkAsPrinted(tx.id);
          });
        }}
        showToast={showToast}
      />
    </>
  );
}
