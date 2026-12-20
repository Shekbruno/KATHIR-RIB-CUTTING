import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Printer, Share2, Copy, Check, FileText, DownloadCloud, AlertTriangle, Loader2, MoreVertical, RotateCcw, Lock, Image as ImageIcon } from 'lucide-react';
import { Customer, SentBill, Transaction } from '../types';
import { isEntryPaid, PAID_CHIP_CLASS, PAID_PRINT_CHIP_HTML, PAID_SURFACE_CLASS } from '../lib/paidStatus';
import {
  generateLedgerCardImage,
  generateLedgerCardPdf,
  GeneratedImageResult,
  shareOrDownloadPdf,
  triggerBlobDownload,
  ShowToastFn,
} from '../lib/pdfGenerator';
import ImageSharePreviewModal from './ImageSharePreviewModal';
import {
  computeCustomerBillingDraft,
  formatBillPeriod,
  generateNextBillNo,
} from '../lib/billing';
import { DuplicateBillWarningModal, MarkBillSentModal, OwnerPinModal } from './BillProtectionModals';

interface StatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer?: Customer | null;
  customers?: Customer[];
  transactions: Transaction[];
  sentBills?: SentBill[];
  isOwner?: boolean;
  ownerPasscode?: string;
  onCreateSentBill?: (draft: Omit<SentBill, 'id' | 'sentAt' | 'sentBy' | 'updatedAt' | 'status'>) => SentBill | void;
  onTriggerPrintPreview?: (type: 'slip' | 'statement' | 'bulk-slips', customer: Customer | null, transactions: Transaction[]) => void;
  showToast?: ShowToastFn;
}

export default function StatementModal({ 
  isOpen, 
  onClose, 
  customer, 
  customers, 
  transactions,
  sentBills = [],
  isOwner = false,
  ownerPasscode = '1234',
  onCreateSentBill,
  onTriggerPrintPreview,
  showToast
}: StatementModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedText, setCopiedText] = useState('Copy Statement');
  const [activeCustomerId, setActiveCustomerId] = useState<string>(customer?.id || (customers && customers[0]?.id) || '');
  const [pdfBusy, setPdfBusy] = useState<null | 'download' | 'share' | 'image'>(null);
  const [pdfError, setPdfError] = useState<{ action: 'download' | 'share' | 'image'; message: string } | null>(null);
  const [imagePreviewState, setImagePreviewState] = useState<null | {
    image: GeneratedImageResult;
    isDuplicate: boolean;
    shareText: string;
  }>(null);
  const [showAdvancedMenu, setShowAdvancedMenu] = useState(false);
  const [unbilledOnly, setUnbilledOnly] = useState(true);
  const [isMarkSentOpen, setIsMarkSentOpen] = useState(false);
  const [duplicateAction, setDuplicateAction] = useState<null | 'download' | 'share' | 'whatsapp' | 'image'>(null);
  const [ownerPinModal, setOwnerPinModal] = useState<{ isOpen: boolean; onVerified: () => void }>({
    isOpen: false,
    onVerified: () => {},
  });

  const activeCustomer = useMemo(() => {
    const targetId = customer?.id || activeCustomerId;
    if (customers && targetId) {
      return customers.find(c => c.id === targetId) || customer || null;
    }
    if (customer) return customer;
    return null;
  }, [customer, customers, activeCustomerId]);

  const billingDraft = useMemo(() => {
    if (!activeCustomer) return null;
    return computeCustomerBillingDraft(activeCustomer, transactions, sentBills, {
      unbilledOnly,
    });
  }, [activeCustomer, transactions, sentBills, unbilledOnly]);

  const nextBillNo = useMemo(() => generateNextBillNo(sentBills), [sentBills]);

  const customerTx = useMemo(() => {
    if (!activeCustomer || !billingDraft) return [];
    return [...billingDraft.draftTransactions]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [activeCustomer, billingDraft]);

  const stats = useMemo(() => {
    let totalKgs = 0;
    let totalBilled = 0;
    let totalPaid = 0;

    customerTx.forEach(tx => {
      if (tx.type === 'cutting') {
        totalKgs += tx.weight || 0;
        totalBilled += tx.amount;
      } else {
        totalPaid += Math.abs(tx.amount);
      }
    });

    return { totalKgs, totalBilled, totalPaid };
  }, [customerTx]);

  if (!isOpen) return null;

  // Formatted string to send to WhatsApp or copy
  const getWhatsAppText = (isDuplicate = false) => {
    if (!activeCustomer || !billingDraft) return '';
    let text = `*KATHIR RIB CUTTING - BILL STATEMENT*\n`;
    if (isDuplicate) {
      text += `*DUPLICATE COPY — FOR REFERENCE ONLY*\n`;
    }
    text += `------------------------------------\n`;
    text += `*Client:* ${activeCustomer.name}\n`;
    text += `*Bill No:* ${isDuplicate && billingDraft.overlappingBills[0] ? billingDraft.overlappingBills[0].billNo : nextBillNo}\n`;
    text += `*Period:* ${formatBillPeriod(billingDraft.effectiveStartDate, billingDraft.effectiveEndDate)}\n`;
    text += `*Phone:* ${activeCustomer.phone}\n`;
    text += `*Date:* ${new Date().toLocaleDateString('en-IN')}\n`;
    text += `------------------------------------\n\n`;
    text += `*CUTTING & PAYMENT ENTRIES:*\n`;

    customerTx.slice(0, 10).forEach(tx => {
      const date = new Date(tx.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      if (tx.type === 'cutting') {
        const paidLabel = isEntryPaid(tx) ? ' [PAID]' : '';
        text += `• ${date} | Cutting (${tx.fabricType})\n  Weight: ${tx.weight} kg @ ₹${tx.rate}/kg\n  *Amount: ₹${tx.amount.toLocaleString()}*${paidLabel}\n`;
      } else {
        text += `• ${date} | Payment Received\n  Method: ${tx.note || 'Cash/UPI'}\n  *Amount: -₹${Math.abs(tx.amount).toLocaleString()}*\n`;
      }
    });

    text += `\n------------------------------------\n`;
    text += `*SUMMARY:*\n`;
    text += `• Total Fabric Cut: ${stats.totalKgs.toFixed(2)} kg\n`;
    if (billingDraft.oldBalance !== 0) {
      text += `• Old Balance: ${billingDraft.oldBalance < 0 ? '-₹' : '₹'}${Math.abs(billingDraft.oldBalance).toLocaleString()}\n`;
    }
    text += `• Current Bill: ₹${stats.totalBilled.toLocaleString()}\n`;
    if (stats.totalPaid > 0) {
      text += `• Less Payments: -₹${stats.totalPaid.toLocaleString()}\n`;
    }
    text += `------------------------------------\n`;
    text += `*TOTAL PAYABLE: ${billingDraft.totalPayable < 0 ? '-₹' : '₹'}${Math.abs(billingDraft.totalPayable).toLocaleString()}*\n`;
    text += `------------------------------------\n`;
    text += `_Please clear outstanding dues early. Thank you!_`;
    return text;
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(getWhatsAppText());
    setCopied(true);
    setCopiedText('Copied!');
    setTimeout(() => {
      setCopied(false);
      setCopiedText('Copy Statement');
    }, 2000);
  };

  const handleWhatsAppShare = (isDuplicate = false) => {
    if (!activeCustomer) return;
    if (!isDuplicate && billingDraft?.hasOverlap) {
      setDuplicateAction('whatsapp');
      return;
    }
    const text = encodeURIComponent(getWhatsAppText(isDuplicate));
    window.open(`https://wa.me/${activeCustomer.phone}?text=${text}`, '_blank');
    if (!isDuplicate && billingDraft && billingDraft.draftCuttingTxs.length > 0 && onCreateSentBill) {
      setIsMarkSentOpen(true);
    }
  };

  const handlePrint = () => {
    if (onTriggerPrintPreview && activeCustomer) {
      onTriggerPrintPreview('statement', activeCustomer, customerTx);
    } else {
      window.print();
    }
  };

  const handleDownloadPdf = async (isDuplicate = false) => {
    if (!activeCustomer || pdfBusy) return;
    if (!isDuplicate && billingDraft?.hasOverlap) {
      setDuplicateAction('download');
      return;
    }
    setPdfError(null);
    setPdfBusy('download');
    try {
      const { blob, fileName } = await generateLedgerCardPdf({
        customer: activeCustomer,
        transactions: customerTx,
        style: 'traditional',
        documentKind: 'statement',
        billingInfo: billingDraft
          ? {
              billNo: isDuplicate ? billingDraft.overlappingBills[0]?.billNo : nextBillNo,
              periodLabel: formatBillPeriod(billingDraft.effectiveStartDate, billingDraft.effectiveEndDate),
              oldBalance: billingDraft.oldBalance,
              currentCharges: billingDraft.currentCharges,
              paymentsReceived: billingDraft.paymentsReceived,
              totalPayable: billingDraft.totalPayable,
              isDuplicate,
            }
          : undefined,
      });
      triggerBlobDownload(blob, fileName);
      showToast?.(isDuplicate ? `Duplicate PDF downloaded: ${fileName}` : `PDF downloaded: ${fileName}`, 'success');
      if (!isDuplicate && billingDraft && billingDraft.draftCuttingTxs.length > 0 && onCreateSentBill) {
        setIsMarkSentOpen(true);
      }
    } catch (err: any) {
      console.error('Statement PDF download error:', err);
      const msg = err?.message || 'Could not generate PDF.';
      setPdfError({ action: 'download', message: msg });
      showToast?.(`Failed to generate statement PDF: ${msg}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void handleDownloadPdf(isDuplicate);
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const handleSharePdf = async (isDuplicate = false) => {
    if (!activeCustomer || pdfBusy) return;
    if (!isDuplicate && billingDraft?.hasOverlap) {
      setDuplicateAction('share');
      return;
    }
    setPdfError(null);
    setPdfBusy('share');
    try {
      const { blob, fileName } = await generateLedgerCardPdf({
        customer: activeCustomer,
        transactions: customerTx,
        style: 'traditional',
        documentKind: 'statement',
        billingInfo: billingDraft
          ? {
              billNo: isDuplicate ? billingDraft.overlappingBills[0]?.billNo : nextBillNo,
              periodLabel: formatBillPeriod(billingDraft.effectiveStartDate, billingDraft.effectiveEndDate),
              oldBalance: billingDraft.oldBalance,
              currentCharges: billingDraft.currentCharges,
              paymentsReceived: billingDraft.paymentsReceived,
              totalPayable: billingDraft.totalPayable,
              isDuplicate,
            }
          : undefined,
      });
      const shareText = isDuplicate
        ? `DUPLICATE COPY - Kathir Rib Cutting - ${activeCustomer.name}`
        : `Bill ${nextBillNo} from Kathir Rib Cutting - ${activeCustomer.name}`;
      const result = await shareOrDownloadPdf(blob, fileName, {
        shareTitle: fileName,
        shareText,
        customerPhone: activeCustomer.phone,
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
      if (!isDuplicate && billingDraft && billingDraft.draftCuttingTxs.length > 0 && onCreateSentBill) {
        setIsMarkSentOpen(true);
      }
    } catch (err: any) {
      console.error('Statement PDF share error:', err);
      const msg = err?.message || 'Could not prepare PDF for sharing.';
      setPdfError({ action: 'share', message: msg });
      showToast?.(`Failed to share statement PDF: ${msg}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void handleSharePdf(isDuplicate);
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const handleShareImage = async (isDuplicate = false) => {
    if (!activeCustomer || pdfBusy) return;
    if (!isDuplicate && billingDraft?.hasOverlap) {
      setDuplicateAction('image');
      return;
    }
    setPdfError(null);
    setPdfBusy('image');
    try {
      const image = await generateLedgerCardImage({
        customer: activeCustomer,
        transactions: customerTx,
        style: 'traditional',
        documentKind: 'statement',
        billingInfo: billingDraft
          ? {
              billNo: isDuplicate ? billingDraft.overlappingBills[0]?.billNo : nextBillNo,
              periodLabel: formatBillPeriod(billingDraft.effectiveStartDate, billingDraft.effectiveEndDate),
              oldBalance: billingDraft.oldBalance,
              currentCharges: billingDraft.currentCharges,
              paymentsReceived: billingDraft.paymentsReceived,
              totalPayable: billingDraft.totalPayable,
              isDuplicate,
            }
          : undefined,
      });
      const shareText = isDuplicate
        ? `DUPLICATE COPY - Kathir Rib Cutting - ${activeCustomer.name}`
        : `Bill ${nextBillNo} from Kathir Rib Cutting - ${activeCustomer.name}`;
      setImagePreviewState({ image, isDuplicate, shareText });
    } catch (err: any) {
      console.error('Statement image error:', err);
      const msg = err?.message || 'Could not prepare bill image.';
      setPdfError({ action: 'image', message: msg });
      showToast?.(`Failed to prepare bill image: ${msg}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void handleShareImage(isDuplicate);
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const handleConfirmMarkSent = (note: string) => {
    if (!activeCustomer || !billingDraft || !onCreateSentBill) return;
    if (billingDraft.draftCuttingTxs.length === 0) {
      setIsMarkSentOpen(false);
      return;
    }
    const created = onCreateSentBill({
      billNo: nextBillNo,
      customerId: activeCustomer.id,
      customerName: activeCustomer.name,
      startDate: billingDraft.effectiveStartDate,
      endDate: billingDraft.effectiveEndDate,
      entryIds: billingDraft.draftCuttingTxs.map(t => t.id),
      paymentIds: billingDraft.draftPaymentTxs.map(t => t.id),
      oldBalance: billingDraft.oldBalance,
      currentCharges: billingDraft.currentCharges,
      paymentsReceived: billingDraft.paymentsReceived,
      totalPayable: billingDraft.totalPayable,
      totalWeight: billingDraft.totalWeight,
      previousBillId: billingDraft.previousBill?.id,
      previousBillNo: billingDraft.previousBill?.billNo,
      note: note || undefined,
    });
    setIsMarkSentOpen(false);
    if (created && created.billNo) {
      showToast?.(`Locked Bill ${created.billNo}. Balance carries forward as Old Balance.`, 'success');
    }
  };

  // Secondary HTML (advanced) download
  const handleDownloadHTML = () => {
    setShowAdvancedMenu(false);
    if (!activeCustomer) return;
    const txRows = customerTx.length === 0 ? `
      <tr>
        <td colspan="2" class="text-center text-slate-400 py-4 italic">No recent transactions.</td>
      </tr>
    ` : customerTx.slice(0, 40).map(tx => {
      const isTxPaid = tx.type === 'cutting' && isEntryPaid(tx);
      const rowStyle = isTxPaid
        ? 'border-bottom: 1px dashed #e2e8f0; background-color: #ecfdf5; border-left: 4px solid #059669; -webkit-print-color-adjust: exact; print-color-adjust: exact;'
        : 'border-bottom: 1px dashed #e2e8f0;';
      return `
      <tr style="${rowStyle}">
        <td style="padding: 6px ${isTxPaid ? '6px' : '0'}; font-size: 11px;">
          <strong>${tx.type === 'cutting' ? `${tx.fabricType} Cutting` : 'Payment Recv.'}</strong>
          <div style="font-size: 9px; color: #64748b;">
            ${tx.type === 'cutting' ? `${tx.weight?.toFixed(2)} kg @ ₹${tx.rate}/kg` : (tx.note || 'Cash/UPI')}
            &bull; ${new Date(tx.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
          </div>
        </td>
        <td style="text-align: right; font-weight: bold; font-size: 11px; padding: 6px ${isTxPaid ? '6px' : '0'}; white-space: nowrap;">
          ${tx.type === 'cutting' ? `₹${tx.amount.toLocaleString()}${isTxPaid ? PAID_PRINT_CHIP_HTML : ''}` : `-₹${Math.abs(tx.amount).toLocaleString()}`}
        </td>
      </tr>
    `;
    }).join('');

    const htmlContent = `
      <div class="text-center space-y-1 mb-6 border-b border-dashed border-slate-300 pb-4">
        <!-- Simplified Logo -->
        <div style="display: flex; justify-content: center; margin-bottom: 6px;">
          <div style="border: 1px solid #000; border-radius: 50%; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; font-family: Georgia, serif; font-weight: 900; font-style: italic; font-size: 14px; margin: 0 auto;">
            K
          </div>
        </div>
        <h4 class="text-lg font-black tracking-tight text-slate-950 uppercase" style="margin: 4px 0 0 0;">KATHIR RIB CUTTING</h4>
        <p class="text-[10px] text-slate-800 font-sans font-semibold">60 Feet Road West, Velliangkadu, Tirupur - 641 604.</p>
        <p class="text-[10px] text-slate-700 font-mono font-bold">Cell: 91719 32090, 89730 61903</p>
        <p class="text-[9px] text-slate-400 font-sans mt-2 uppercase tracking-widest">Continuous Ledger Statement & Receipt</p>
      </div>

      <div class="space-y-2 border-b border-dashed border-slate-300 pb-4 mb-4 text-xs">
        <div class="flex justify-between">
          <span class="text-slate-400">CUSTOMER:</span>
          <span class="font-bold text-slate-950 uppercase">${activeCustomer.name}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-slate-400">PHONE:</span>
          <span class="font-bold">${activeCustomer.phone}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-slate-400">DATE:</span>
          <span>${new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
        </div>
      </div>

      <div class="space-y-3 mb-6">
        <div class="text-xs font-black text-slate-900 border-b pb-1 mb-2">
          <table style="width: 100%;">
            <thead>
              <tr style="border-b: 1px solid #cbd5e1;">
                <th style="text-align: left;">DESCRIPTION</th>
                <th style="text-align: right;">AMOUNT (₹)</th>
              </tr>
            </thead>
            <tbody>
              ${txRows}
            </tbody>
          </table>
        </div>
      </div>

      <div class="border-t border-dashed border-slate-300 pt-4 space-y-2 text-xs">
        <div class="flex justify-between">
          <span class="text-slate-500">Total Weight:</span>
          <span class="font-bold text-slate-900">${stats.totalKgs.toFixed(2)} kg</span>
        </div>
        ${billingDraft && billingDraft.oldBalance !== 0 ? `
        <div class="flex justify-between">
          <span class="text-slate-500">Old Balance:</span>
          <span class="font-bold text-slate-900">${billingDraft.oldBalance < 0 ? '-₹' : '₹'}${Math.abs(billingDraft.oldBalance).toLocaleString()}</span>
        </div>` : ''}
        <div class="flex justify-between">
          <span class="text-slate-500">Current Bill:</span>
          <span class="font-bold text-slate-900">₹${stats.totalBilled.toLocaleString()}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-slate-500">Less Payments:</span>
          <span class="font-bold text-green-700">-₹${stats.totalPaid.toLocaleString()}</span>
        </div>
        <div class="flex justify-between border-t border-slate-300 pt-2 text-sm font-black text-slate-950">
          <span>TOTAL PAYABLE:</span>
          <span class="text-indigo-600">${billingDraft && billingDraft.totalPayable < 0 ? '-₹' : '₹'}${(billingDraft ? Math.abs(billingDraft.totalPayable) : Math.abs(activeCustomer.balance)).toLocaleString()}</span>
        </div>
      </div>

      <div class="text-center mt-6 border-t border-dashed border-slate-300 pt-4 text-[10px] text-slate-400">
        <p>Thank you for doing business with Kathir!</p>
        <p class="mt-1 font-sans text-[9px]">Continuous Ledger Record Sheet</p>
      </div>
    `;

    // Download file
    const fullHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Statement - ${activeCustomer.name}</title>
        <style>
          body {
            font-family: monospace;
            font-size: 14px;
            line-height: 1.5;
            color: #1e293b;
            background-color: #f8fafc;
            padding: 40px 20px;
            display: flex;
            justify-content: center;
          }
          .receipt-card {
            background: white;
            border: 1px solid #e2e8f0;
            border-radius: 24px;
            box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1);
            padding: 30px;
            max-width: 450px;
            width: 100%;
            box-sizing: border-box;
          }
          .text-center { text-align: center; }
          .space-y-1 > * + * { margin-top: 4px; }
          .space-y-2 > * + * { margin-top: 8px; }
          .space-y-3 > * + * { margin-top: 12px; }
          .border-b { border-bottom: 1px solid #cbd5e1; }
          .border-dashed { border-style: dashed; }
          .pb-3 { padding-bottom: 12px; }
          .mb-3 { margin-bottom: 12px; }
          .pb-4 { padding-bottom: 16px; }
          .mb-4 { margin-bottom: 16px; }
          .mb-6 { margin-bottom: 24px; }
          .text-xs { font-size: 12px; }
          .text-sm { font-size: 14px; }
          .text-lg { font-size: 18px; }
          .text-xl { font-size: 20px; }
          .font-bold { font-weight: bold; }
          .font-black { font-weight: 900; }
          .uppercase { text-transform: uppercase; }
          .flex { display: flex; }
          .justify-between { justify-content: space-between; }
          .items-start { align-items: flex-start; }
          .text-slate-400 { color: #94a3b8; }
          .text-slate-500 { color: #64748b; }
          .text-slate-600 { color: #475569; }
          .text-slate-900 { color: #0f172a; }
          .text-slate-950 { color: #020617; }
          .text-green-700 { color: #15803d; }
          .text-indigo-600 { color: #4f46e5; }
          .mt-1 { margin-top: 4px; }
          .mt-6 { margin-top: 24px; }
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
            background: #4f46e5;
            color: white;
            border: none;
            padding: 12px;
            border-radius: 12px;
            font-weight: bold;
            cursor: pointer;
            margin-top: 20px;
            font-family: sans-serif;
            font-size: 14px;
          }
          .print-btn:hover {
            background: #4338ca;
          }
        </style>
      </head>
      <body>
        <div class="receipt-card">
          ${htmlContent}
          <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
        </div>
      </body>
      </html>
    `;
    const blob = new Blob([fullHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeCustomer.name.replace(/\s+/g, '_')}_statement_${Date.now()}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm print:p-0 print:bg-white print:relative">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-lg bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-200 print:shadow-none print:border-none print:w-full print:max-w-none flex flex-col max-h-[90vh] print:max-h-none"
      >
        {/* Header - Hidden on Print */}
        <div className="p-6 bg-slate-900 text-white flex justify-between items-center print:hidden">
          <div className="flex items-center gap-3">
            <FileText className="text-indigo-400" size={24} />
            <div>
              <h3 className="text-xl font-black">Statement & Receipt</h3>
              <p className="text-xs text-indigo-200 mt-1">
                {activeCustomer ? `Generate ledger summaries for ${activeCustomer.name}` : 'Generate client statements'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-slate-400 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Client Selection Dropdown (Only shown if customers list is passed and we can toggle) */}
        {!customer && customers && customers.length > 0 && (
          <div className="p-4 bg-slate-100 border-b border-slate-200 flex flex-col gap-2 print:hidden">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Select Client Ledger:</label>
            <select
              value={activeCustomerId}
              onChange={(e) => setActiveCustomerId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {customers.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} &bull; Bal: ₹{c.balance.toLocaleString()} ({c.phone})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Scrollable Receipt Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 bg-slate-50 print:bg-white print:overflow-visible print:p-4">
          
          {/* Unbilled Only / Full History Toggle */}
          {activeCustomer && billingDraft && (
            <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs print:hidden">
              <div className="font-bold text-slate-700 truncate">
                {unbilledOnly ? (
                  <span>New Bill <strong className="font-mono text-indigo-600">{nextBillNo}</strong> (Unbilled + Old Balance)</span>
                ) : (
                  <span>All entries (includes billed history)</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setUnbilledOnly(v => !v)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider shrink-0 cursor-pointer border ${
                  unbilledOnly
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {unbilledOnly ? 'Show All' : 'Unbilled Only'}
              </button>
            </div>
          )}

          {activeCustomer ? (
            /* Thermal Receipt Style Box */
            <div className="bg-white p-6 border border-slate-200 rounded-[2rem] shadow-xl print:border-none print:shadow-none font-mono text-sm text-slate-800 leading-relaxed max-w-sm mx-auto print:max-w-none">
              <div className="text-center space-y-1 mb-6 border-b border-dashed border-slate-300 pb-4">
                {/* Simplified Logo */}
                <div className="flex justify-center mb-1">
                  <div className="border border-slate-950 rounded-full w-8 h-8 flex items-center justify-center font-serif font-black italic text-sm">
                    K
                  </div>
                </div>
                <h4 className="text-base font-black tracking-tight text-slate-950 uppercase leading-none">KATHIR RIB CUTTING</h4>
                <p className="text-[9px] text-slate-800 font-sans font-semibold leading-tight max-w-[240px] mx-auto">60 Feet Road West, Velliangkadu, Tirupur - 641 604.</p>
                <p className="text-[9px] text-slate-700 font-mono font-bold">Cell: 91719 32090, 89730 61903</p>
                <p className="text-[8px] text-slate-400 font-sans mt-2 uppercase tracking-widest border-t border-dotted border-slate-200 pt-1">Continuous Ledger Statement & Receipt</p>
              </div>

              <div className="space-y-2 border-b border-dashed border-slate-300 pb-4 mb-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">CUSTOMER:</span>
                  <span className="font-bold text-slate-950 uppercase">{activeCustomer.name}</span>
                </div>
                {unbilledOnly && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">BILL NO:</span>
                    <span className="font-bold text-emerald-800">{nextBillNo}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-400">PHONE:</span>
                  <span className="font-bold">{activeCustomer.phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">DATE:</span>
                  <span>{new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                </div>
              </div>

              {/* Transactions List */}
              <div className="space-y-3 mb-6">
                <div className="text-xs font-black text-slate-900 border-b pb-1 mb-2 flex justify-between">
                  <span>DESCRIPTION</span>
                  <span>AMOUNT (₹)</span>
                </div>

                {customerTx.length === 0 ? (
                  <div className="text-center text-xs text-slate-400 py-4 italic">No recent transactions.</div>
                ) : (
                  customerTx.slice(0, 15).map(tx => {
                    const isTxPaid = tx.type === 'cutting' && isEntryPaid(tx);
                    return (
                      <div
                        key={tx.id}
                        className={`text-xs space-y-0.5 ${isTxPaid ? `${PAID_SURFACE_CLASS} rounded-r-lg px-2 py-1.5` : ''}`}
                      >
                        <div className="flex justify-between items-center font-bold text-slate-900 gap-2">
                          <span>{tx.type === 'cutting' ? `${tx.fabricType} Cutting` : 'Payment Recv.'}</span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <span>{tx.type === 'cutting' ? `₹${tx.amount.toLocaleString()}` : `-₹${Math.abs(tx.amount).toLocaleString()}`}</span>
                            {isTxPaid && <span className={PAID_CHIP_CLASS}>PAID</span>}
                          </span>
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-500">
                          <span>
                            {tx.type === 'cutting' 
                              ? `${tx.weight?.toFixed(2)} kg @ ₹${tx.rate}/kg` 
                              : `${tx.note || 'Cash/UPI Collection'}`
                            }
                          </span>
                          <span>{new Date(tx.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Financial Summary */}
              <div className="border-t border-dashed border-slate-300 pt-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Weight:</span>
                  <span className="font-bold text-slate-900">{stats.totalKgs.toFixed(2)} kg</span>
                </div>
                {billingDraft && billingDraft.oldBalance !== 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Old Balance:</span>
                    <span className="font-bold text-slate-900">
                      {billingDraft.oldBalance < 0 ? '-₹' : '₹'}{Math.abs(billingDraft.oldBalance).toLocaleString()}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Current Bill:</span>
                  <span className="font-bold text-slate-900">₹{stats.totalBilled.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Less Payments:</span>
                  <span className="font-bold text-green-700">-₹{stats.totalPaid.toLocaleString()}</span>
                </div>
                <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-black text-slate-950">
                  <span>TOTAL PAYABLE:</span>
                  <span className="text-indigo-600">
                    {activeCustomer.balance < 0 ? '-₹' : '₹'}{Math.abs(activeCustomer.balance).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="text-center mt-6 border-t border-dashed border-slate-300 pt-4 text-[10px] text-slate-400">
                <p>Thank you for your business!</p>
                <p className="mt-1 font-sans text-[9px]">Powered by Rib-Cutting Pro</p>
              </div>
            </div>
          ) : (
            <div className="text-center text-slate-400 py-12 italic">Please select a customer first.</div>
          )}
        </div>

        {/* Actions Footer - Hidden on Print */}
        <div className="p-5 bg-slate-100 border-t flex flex-col gap-2.5 print:hidden">
          {pdfError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs text-rose-700">
              <span className="font-semibold truncate">{pdfError.message}</span>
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

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={!activeCustomer || pdfBusy !== null}
              className="py-3 px-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold flex items-center justify-center gap-1 transition-colors border-b-2 border-indigo-800 disabled:opacity-50 disabled:pointer-events-none text-[11px] cursor-pointer"
            >
              {pdfBusy === 'download' ? <Loader2 size={14} className="animate-spin shrink-0" /> : <DownloadCloud size={14} className="shrink-0" />}
              <span className="truncate">{pdfBusy === 'download' ? 'Preparing...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSharePdf()}
              disabled={!activeCustomer || pdfBusy !== null}
              className="py-3 px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold flex items-center justify-center gap-1 transition-colors border-b-2 border-emerald-800 disabled:opacity-50 disabled:pointer-events-none text-[11px] cursor-pointer"
            >
              {pdfBusy === 'share' ? <Loader2 size={14} className="animate-spin shrink-0" /> : <Share2 size={14} className="shrink-0" />}
              <span className="truncate">{pdfBusy === 'share' ? 'Preparing...' : 'Share PDF'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareImage()}
              disabled={!activeCustomer || pdfBusy !== null}
              className="py-3 px-2 bg-teal-600 hover:bg-teal-700 text-white rounded-2xl font-bold flex items-center justify-center gap-1 transition-colors border-b-2 border-teal-800 disabled:opacity-50 disabled:pointer-events-none text-[11px] cursor-pointer"
              title="Easy-to-open bill photo for WhatsApp"
            >
              {pdfBusy === 'image' ? <Loader2 size={14} className="animate-spin shrink-0" /> : <ImageIcon size={14} className="shrink-0" />}
              <span className="truncate">{pdfBusy === 'image' ? 'Preparing...' : 'Share Image'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!activeCustomer}
              className="flex-1 py-2.5 px-3 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:pointer-events-none text-[11px] cursor-pointer"
            >
              {copied ? <Check size={14} className="text-green-500" /> : <Copy size={14} />}
              <span>{copiedText}</span>
            </button>

            <button
              type="button"
              onClick={() => handleWhatsAppShare(false)}
              disabled={!activeCustomer}
              className="flex-1 py-2.5 px-3 bg-green-50 hover:bg-green-100 border border-green-200 text-green-700 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:pointer-events-none text-[11px] cursor-pointer"
            >
              <Share2 size={14} />
              <span>WhatsApp Text</span>
            </button>

            {onCreateSentBill && billingDraft && billingDraft.draftCuttingTxs.length > 0 && !billingDraft.hasOverlap && (
              <button
                type="button"
                onClick={() => setIsMarkSentOpen(true)}
                className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 text-[11px] cursor-pointer"
                title="Finalize and lock this bill"
              >
                <Lock size={13} />
                <span>Lock</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              disabled={!activeCustomer}
              className="py-2.5 px-3 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:pointer-events-none text-[11px] cursor-pointer"
              title="Open Print Preview"
            >
              <Printer size={14} />
              <span>Print</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAdvancedMenu((v) => !v)}
                disabled={!activeCustomer}
                className="p-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
                title="More export options"
                aria-label="More export options"
              >
                <MoreVertical size={15} />
              </button>
              {showAdvancedMenu && (
                <div className="absolute right-0 bottom-12 w-44 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-20">
                  <button
                    type="button"
                    onClick={handleDownloadHTML}
                    className="w-full px-3.5 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                  >
                    <FileText size={13} className="text-slate-400" />
                    <span>HTML (advanced)</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {billingDraft && activeCustomer && (
        <MarkBillSentModal
          isOpen={isMarkSentOpen}
          onClose={() => setIsMarkSentOpen(false)}
          onConfirm={handleConfirmMarkSent}
          customerName={activeCustomer.name}
          billNo={nextBillNo}
          startDate={billingDraft.effectiveStartDate}
          endDate={billingDraft.effectiveEndDate}
          cuttingCount={billingDraft.draftCuttingTxs.length}
          paymentCount={billingDraft.draftPaymentTxs.length}
          oldBalance={billingDraft.oldBalance}
          currentCharges={billingDraft.currentCharges}
          paymentsReceived={billingDraft.paymentsReceived}
          totalPayable={billingDraft.totalPayable}
          totalWeight={billingDraft.totalWeight}
        />
      )}

      {billingDraft && (
        <DuplicateBillWarningModal
          isOpen={duplicateAction !== null}
          onClose={() => setDuplicateAction(null)}
          overlappingBills={billingDraft.overlappingBills}
          billedCountInRange={billingDraft.billedCountInSelected}
          unbilledCountAvailable={billingDraft.allUnbilledCuttingTxs.length}
          isOwner={isOwner}
          onBillUnbilledOnly={() => {
            setDuplicateAction(null);
            setUnbilledOnly(true);
            showToast?.('Switched to unbilled entries with Old Balance carried forward.', 'info');
          }}
          onResendDuplicate={() => {
            const pending = duplicateAction;
            setDuplicateAction(null);
            if (!pending) return;
            const runDup = () => {
              if (pending === 'whatsapp') handleWhatsAppShare(true);
              else if (pending === 'download') void handleDownloadPdf(true);
              else if (pending === 'image') void handleShareImage(true);
              else void handleSharePdf(true);
            };
            if (isOwner) runDup();
            else setOwnerPinModal({ isOpen: true, onVerified: runDup });
          }}
        />
      )}

      <ImageSharePreviewModal
        isOpen={imagePreviewState !== null}
        onClose={() => setImagePreviewState(null)}
        image={imagePreviewState?.image ?? null}
        shareTitle={imagePreviewState?.image.fileName}
        shareText={imagePreviewState?.shareText || ''}
        customerPhone={activeCustomer?.phone}
        customerName={activeCustomer?.name}
        isDuplicate={Boolean(imagePreviewState?.isDuplicate)}
        onAfterShare={() => {
          if (
            imagePreviewState &&
            !imagePreviewState.isDuplicate &&
            billingDraft &&
            billingDraft.draftCuttingTxs.length > 0 &&
            onCreateSentBill
          ) {
            setIsMarkSentOpen(true);
          }
        }}
        showToast={showToast}
      />

      <OwnerPinModal
        isOpen={ownerPinModal.isOpen}
        onClose={() => setOwnerPinModal({ isOpen: false, onVerified: () => {} })}
        onVerified={() => {
          const cb = ownerPinModal.onVerified;
          setOwnerPinModal({ isOpen: false, onVerified: () => {} });
          cb();
        }}
        title="Owner PIN — Duplicate Copy"
        description="Only the Owner can resend a previously sent bill stamped as DUPLICATE COPY."
        ownerPasscode={ownerPasscode}
      />
    </div>
  );
}
