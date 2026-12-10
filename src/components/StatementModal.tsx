import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Printer, Share2, Copy, Check, FileText, DownloadCloud, AlertTriangle, Loader2, MoreVertical, RotateCcw } from 'lucide-react';
import { Customer, Transaction } from '../types';
import { isEntryPaid, PAID_CHIP_CLASS, PAID_PRINT_CHIP_HTML, PAID_SURFACE_CLASS } from '../lib/paidStatus';
import {
  generateLedgerCardPdf,
  shareOrDownloadPdf,
  triggerBlobDownload,
  ShowToastFn,
} from '../lib/pdfGenerator';

interface StatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer?: Customer | null;
  customers?: Customer[];
  transactions: Transaction[];
  onTriggerPrintPreview?: (type: 'slip' | 'statement' | 'bulk-slips', customer: Customer | null, transactions: Transaction[]) => void;
  showToast?: ShowToastFn;
}

export default function StatementModal({ 
  isOpen, 
  onClose, 
  customer, 
  customers, 
  transactions,
  onTriggerPrintPreview,
  showToast
}: StatementModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedText, setCopiedText] = useState('Copy Statement');
  const [activeCustomerId, setActiveCustomerId] = useState<string>(customer?.id || (customers && customers[0]?.id) || '');
  const [pdfBusy, setPdfBusy] = useState<null | 'download' | 'share'>(null);
  const [pdfError, setPdfError] = useState<{ action: 'download' | 'share'; message: string } | null>(null);
  const [showAdvancedMenu, setShowAdvancedMenu] = useState(false);

  const activeCustomer = useMemo(() => {
    const targetId = customer?.id || activeCustomerId;
    if (customers && targetId) {
      return customers.find(c => c.id === targetId) || customer || null;
    }
    if (customer) return customer;
    return null;
  }, [customer, customers, activeCustomerId]);

  const customerTx = useMemo(() => {
    if (!activeCustomer) return [];
    return transactions
      .filter(t => t.customerId === activeCustomer.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [transactions, activeCustomer]);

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
  const getWhatsAppText = () => {
    if (!activeCustomer) return '';
    let text = `*RIB-CUTTING LEDGER STATEMENT*\n`;
    text += `------------------------------------\n`;
    text += `*Client:* ${activeCustomer.name}\n`;
    text += `*Phone:* ${activeCustomer.phone}\n`;
    text += `*Date:* ${new Date().toLocaleDateString('en-IN')}\n`;
    text += `------------------------------------\n\n`;
    text += `*RECENT TRANSACTIONS:*\n`;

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
    text += `• Total Billed Amount: ₹${stats.totalBilled.toLocaleString()}\n`;
    text += `• Total Payments Made: ₹${stats.totalPaid.toLocaleString()}\n`;
    text += `------------------------------------\n`;
    text += `*NET OUTSTANDING: ₹${activeCustomer.balance.toLocaleString()}*\n`;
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

  const handleWhatsAppShare = () => {
    if (!activeCustomer) return;
    const text = encodeURIComponent(getWhatsAppText());
    window.open(`https://wa.me/${activeCustomer.phone}?text=${text}`, '_blank');
  };

  const handlePrint = () => {
    if (onTriggerPrintPreview && activeCustomer) {
      onTriggerPrintPreview('statement', activeCustomer, customerTx);
    } else {
      window.print();
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeCustomer || pdfBusy) return;
    setPdfError(null);
    setPdfBusy('download');
    try {
      const { blob, fileName } = await generateLedgerCardPdf({
        customer: activeCustomer,
        transactions: customerTx,
        style: 'traditional',
        documentKind: 'statement',
      });
      triggerBlobDownload(blob, fileName);
      showToast?.(`PDF downloaded: ${fileName}`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Could not generate PDF.';
      setPdfError({ action: 'download', message: msg });
      showToast?.('Failed to generate statement PDF.', 'error', {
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
    if (!activeCustomer || pdfBusy) return;
    setPdfError(null);
    setPdfBusy('share');
    try {
      const { blob, fileName } = await generateLedgerCardPdf({
        customer: activeCustomer,
        transactions: customerTx,
        style: 'traditional',
        documentKind: 'statement',
      });
      const shareText = `Ledger statement from Kathir Rib Cutting - ${activeCustomer.name}`;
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
    } catch (err: any) {
      const msg = err?.message || 'Could not prepare PDF for sharing.';
      setPdfError({ action: 'share', message: msg });
      showToast?.('Failed to share statement PDF.', 'error', {
        label: 'Retry',
        onClick: () => {
          void handleSharePdf();
        },
      });
    } finally {
      setPdfBusy(null);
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
        <div class="flex justify-between">
          <span class="text-slate-500">Total Billed:</span>
          <span class="font-bold text-slate-900">₹${stats.totalBilled.toLocaleString()}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-slate-500">Total Paid:</span>
          <span class="font-bold text-green-700">₹${stats.totalPaid.toLocaleString()}</span>
        </div>
        <div class="flex justify-between border-t border-slate-300 pt-2 text-sm font-black text-slate-950">
          <span>OUTSTANDING BAL:</span>
          <span class="text-indigo-600">₹${activeCustomer.balance.toLocaleString()}</span>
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
          
          {/* Iframe warning notice */}
          <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-2xl flex items-start gap-2.5 text-xs text-amber-800 print:hidden">
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong className="font-black uppercase tracking-wider block text-[10px]">Embedded Frame Mode</strong>
              <p className="leading-relaxed text-[11px]">
                Direct browser printing might be blocked inside this preview frame. For direct printing, click <strong>"Open in New Tab"</strong> at the top right, or use the <strong>Download Printable</strong> option below!
              </p>
            </div>
          </div>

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
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Billed:</span>
                  <span className="font-bold text-slate-900">₹{stats.totalBilled.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Paid:</span>
                  <span className="font-bold text-green-700">₹{stats.totalPaid.toLocaleString()}</span>
                </div>
                <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-black text-slate-950">
                  <span>OUTSTANDING:</span>
                  <span className="text-indigo-600">₹{activeCustomer.balance.toLocaleString()}</span>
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
                onClick={() => void (pdfError.action === 'share' ? handleSharePdf() : handleDownloadPdf())}
                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RotateCcw size={11} /> Retry
              </button>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={!activeCustomer || pdfBusy !== null}
              className="flex-1 py-3 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold flex items-center justify-center gap-1.5 transition-colors border-b-2 border-indigo-800 disabled:opacity-50 disabled:pointer-events-none text-xs cursor-pointer"
            >
              {pdfBusy === 'download' ? <Loader2 size={15} className="animate-spin" /> : <DownloadCloud size={15} />}
              <span>{pdfBusy === 'download' ? 'Preparing PDF...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSharePdf()}
              disabled={!activeCustomer || pdfBusy !== null}
              className="flex-1 py-3 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold flex items-center justify-center gap-1.5 transition-colors border-b-2 border-emerald-800 disabled:opacity-50 disabled:pointer-events-none text-xs cursor-pointer"
            >
              {pdfBusy === 'share' ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />}
              <span>{pdfBusy === 'share' ? 'Preparing PDF...' : 'Share PDF'}</span>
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
              onClick={handleWhatsAppShare}
              disabled={!activeCustomer}
              className="flex-1 py-2.5 px-3 bg-green-50 hover:bg-green-100 border border-green-200 text-green-700 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:pointer-events-none text-[11px] cursor-pointer"
            >
              <Share2 size={14} />
              <span>WhatsApp Text</span>
            </button>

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
    </div>
  );
}
