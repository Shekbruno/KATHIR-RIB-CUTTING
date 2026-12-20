import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Send, Copy, Check, MessageSquare, Phone, Sparkles, Building2, UserCheck, ShieldCheck, Share2 } from 'lucide-react';
import { Customer, Transaction } from '../types';
import { isBatchItemPaid, isEntryPaid } from '../lib/paidStatus';

interface WhatsAppShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer?: Customer | null;
  customerName?: string;
  phone?: string;
  type?: 'slip' | 'statement' | 'payment' | 'custom' | 'bulk-slips';
  transactions?: Transaction[];
  singleTransaction?: Transaction | null;
  paymentAmount?: number;
  paymentNote?: string;
  customHeader?: string;
  customFooter?: string;
  overrideText?: string;
  billingInfo?: {
    billNo?: string;
    periodLabel?: string;
    oldBalance?: number;
    currentCharges?: number;
    paymentsReceived?: number;
    totalPayable?: number;
    isDuplicate?: boolean;
  };
  onAfterSend?: () => void;
}

export default function WhatsAppShareModal({
  isOpen,
  onClose,
  customer,
  customerName,
  phone,
  type = 'slip',
  transactions = [],
  singleTransaction = null,
  paymentAmount,
  paymentNote,
  customHeader = 'KATHIR RIB CUTTING',
  customFooter = 'Thank you for doing business with Kathir!',
  overrideText,
  billingInfo,
  onAfterSend
}: WhatsAppShareModalProps) {
  const defaultPhone = phone || customer?.phone || '';
  const [phoneNumber, setPhoneNumber] = useState(defaultPhone);
  const [appType, setAppType] = useState<'standard' | 'business'>('standard');
  const [copied, setCopied] = useState(false);
  const [customNote, setCustomNote] = useState('');

  useEffect(() => {
    setPhoneNumber(phone || customer?.phone || '');
  }, [phone, customer, isOpen]);

  // Sanitize phone number for WhatsApp wa.me / api.whatsapp.com
  const sanitizedPhone = useMemo(() => {
    let raw = phoneNumber.replace(/[^0-9]/g, '');
    if (!raw) return '';
    // If 10 digits (Indian mobile without 91), prepend 91
    if (raw.length === 10) {
      raw = '91' + raw;
    }
    return raw;
  }, [phoneNumber]);

  // Build formatted text message for WhatsApp
  const formattedText = useMemo(() => {
    if (overrideText) {
      return customNote.trim()
        ? `${overrideText}\n\n📝 *Note:* ${customNote.trim()}`
        : overrideText;
    }
    const name = customerName || customer?.name || 'Valued Customer';
    const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    let lines: string[] = [];

    lines.push(`🧾 *${customHeader.toUpperCase()}*`);
    lines.push(`----------------------------------`);
    lines.push(`👤 *Client:* ${name}`);
    if (sanitizedPhone) {
      lines.push(`📱 *Phone:* +${sanitizedPhone}`);
    }
    lines.push(`📅 *Date:* ${dateStr} at ${timeStr}`);
    lines.push(``);

    if (type === 'payment' && (paymentAmount || singleTransaction)) {
      const amt = paymentAmount || Math.abs(singleTransaction?.amount || 0);
      const note = paymentNote || singleTransaction?.note || 'Cash / UPI Collection';
      lines.push(`💳 *PAYMENT RECEIPT ACKNOWLEDGMENT*`);
      lines.push(`• *Amount Paid:* ₹${amt.toLocaleString('en-IN')}`);
      lines.push(`• *Mode / Note:* ${note}`);
      if (singleTransaction?.recordedBy) {
        lines.push(`• *Received By:* ${singleTransaction.recordedBy}`);
      }
      lines.push(``);
      if (customer && customer.balance !== undefined) {
        lines.push(`🔴 *Updated Ledger Balance Due:* ₹${customer.balance.toLocaleString('en-IN')}`);
      }
    } else if (type === 'statement') {
      const txs = transactions.length > 0 ? transactions : (customer ? [] : []);
      const cuttingTxs = txs.filter(t => t.type === 'cutting');
      const paymentTxs = txs.filter(t => t.type === 'payment');

      const totalKgs = cuttingTxs.reduce((sum, t) => sum + (t.weight || 0), 0);
      const totalBilled = billingInfo?.currentCharges ?? cuttingTxs.reduce((sum, t) => sum + t.amount, 0);
      const totalPaid = billingInfo?.paymentsReceived ?? paymentTxs.reduce((sum, t) => sum + Math.abs(t.amount), 0);
      const currentBalance = billingInfo?.totalPayable ?? customer?.balance ?? (totalBilled - totalPaid);
      const oldBalance = billingInfo?.oldBalance ?? (currentBalance - (totalBilled - totalPaid));

      if (billingInfo?.isDuplicate) {
        lines.push(`⚠️ *DUPLICATE COPY — FOR REFERENCE ONLY*`);
      }
      if (billingInfo?.billNo) {
        lines.push(`🔢 *Bill No:* ${billingInfo.billNo}`);
      }
      if (billingInfo?.periodLabel) {
        lines.push(`📆 *Period:* ${billingInfo.periodLabel}`);
      }
      lines.push(`📊 *CUSTOMER LEDGER STATEMENT SUMMARY*`);
      lines.push(`----------------------------------`);
      lines.push(`• *Total Fabric Cut:* ${totalKgs.toFixed(2)} kg`);
      if (oldBalance !== 0) {
        lines.push(`• *Old Balance:* ${oldBalance < 0 ? '-₹' : '₹'}${Math.abs(oldBalance).toLocaleString('en-IN')}`);
      }
      lines.push(`• *Current Bill:* ₹${totalBilled.toLocaleString('en-IN')}`);
      if (totalPaid > 0) {
        lines.push(`• *Less Payments:* -₹${totalPaid.toLocaleString('en-IN')}`);
      }
      lines.push(`----------------------------------`);
      lines.push(`📌 *TOTAL PAYABLE:* ${currentBalance < 0 ? '-₹' : '₹'}${Math.abs(currentBalance).toLocaleString('en-IN')}`);
      lines.push(``);

      if (cuttingTxs.length > 0) {
        lines.push(`✂️ *Recent Cutting Entries:*`);
        cuttingTxs.slice(-5).reverse().forEach(tx => {
          const txDate = new Date(tx.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
          const paidTag = isEntryPaid(tx) ? ' [PAID]' : '';
          lines.push(`- ${txDate}: ${tx.fabricType || 'Rib'} | ${tx.weight?.toFixed(1)}kg @ ₹${tx.rate} = ₹${tx.amount.toLocaleString('en-IN')}${paidTag}`);
        });
      }
    } else {
      // Single Slip or Batch Slip
      const txList = singleTransaction ? [singleTransaction] : transactions;
      if (txList.length > 0) {
        lines.push(`✂️ *CUTTING BILL SLIP DETAILS*`);
        
        txList.forEach((tx, idx) => {
          if (txList.length > 1) {
            lines.push(`--- Slip #${idx + 1} (Ref: ${tx.id}) ---`);
          } else {
            lines.push(`• *Slip No:* ${tx.id}`);
          }
          const paidTag = tx.type === 'cutting' && isEntryPaid(tx) ? ' [PAID]' : '';
          lines.push(`• *Fabric Type:* ${tx.fabricType || 'Rib Cutting'}`);
          lines.push(`• *Total Weight:* ${tx.weight?.toFixed(2) || '0.00'} kg`);
          lines.push(`• *Price Rate:* ₹${tx.rate || 0}/kg`);
          lines.push(`• *Total Charge:* ₹${tx.amount.toLocaleString('en-IN')}${paidTag}`);
          if (tx.specification) lines.push(`• *Spec / Lot:* ${tx.specification}`);
          if (tx.tag) lines.push(`• *Priority:* ${tx.tag}`);

          if (tx.batchItems && tx.batchItems.length > 0) {
            lines.push(`\n📦 *Roll Breakdown (${tx.batchItems.length} rolls):*`);
            tx.batchItems.forEach((bItem, bIdx) => {
              const itemPaidTag = isBatchItemPaid(bItem, tx) ? ' [PAID]' : '';
              lines.push(`  Roll #${bIdx + 1}: ${bItem.weight.toFixed(1)} kg ${bItem.measurement ? `(${bItem.measurement})` : ''} @ ₹${bItem.rate || tx.rate}${itemPaidTag}`);
            });
          } else if (tx.batchWeights) {
            lines.push(`• *Roll Weights:* ${tx.batchWeights}`);
          }
          lines.push(``);
        });

        if (customer && customer.balance !== undefined) {
          lines.push(`----------------------------------`);
          lines.push(`🔴 *TOTAL ACCOUNT BALANCE DUE:* ₹${customer.balance.toLocaleString('en-IN')}`);
        }
      }
    }

    if (customNote.trim()) {
      lines.push(``);
      lines.push(`📝 *Note:* ${customNote.trim()}`);
    }

    lines.push(``);
    lines.push(`_ ${customFooter} _`);
    if (customer?.qrCodeUrl) {
      lines.push(`💳 *Pay via UPI Link:* ${customer.qrCodeUrl}`);
    }

    return lines.join('\n');
  }, [customer, customerName, type, transactions, singleTransaction, paymentAmount, paymentNote, customHeader, customFooter, customNote, sanitizedPhone, overrideText, billingInfo]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(formattedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      alert('Copied to clipboard!');
    }
  };

  const handleSendWhatsApp = () => {
    if (!sanitizedPhone) {
      alert('Please enter a valid 10-digit customer mobile number.');
      return;
    }

    const encodedMsg = encodeURIComponent(formattedText);
    let targetUrl = '';

    if (appType === 'business') {
      // Direct intent for WhatsApp Business or universal api link
      targetUrl = `https://api.whatsapp.com/send?phone=${sanitizedPhone}&text=${encodedMsg}`;
    } else {
      // Standard wa.me universal link
      targetUrl = `https://wa.me/${sanitizedPhone}?text=${encodedMsg}`;
    }

    window.open(targetUrl, '_blank');
    onAfterSend?.();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6 bg-slate-950/70 backdrop-blur-md animate-fade-in">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="p-5 bg-emerald-600 dark:bg-emerald-700 text-white flex justify-between items-center relative">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-white/10 rounded-2xl backdrop-blur-sm">
                <MessageSquare className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-black tracking-tight uppercase">Direct WhatsApp Share</h3>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-800 text-emerald-100">
                    Instant Receipt
                  </span>
                </div>
                <p className="text-xs text-emerald-100 opacity-90">Send bill slips & statements directly to client's phone</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/80 hover:text-white"
            >
              <X size={20} />
            </button>
          </div>

          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            
            {/* Phone Number Input & WhatsApp Type Switcher */}
            <div className="space-y-3 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
              <div className="flex justify-between items-center">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Phone size={12} className="text-emerald-600" /> Customer WhatsApp Mobile Number
                </label>
                {sanitizedPhone && (
                  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-md">
                    +{sanitizedPhone}
                  </span>
                )}
              </div>

              <div className="relative">
                <span className="absolute left-3.5 top-3 text-xs font-bold text-slate-400 dark:text-slate-500">+91</span>
                <input
                  type="tel"
                  placeholder="Enter 10-digit mobile number (e.g. 9171932090)"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full pl-12 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              {/* App Choice Selector */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAppType('standard')}
                  className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                    appType === 'standard'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-600/20'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <MessageSquare size={14} /> WhatsApp Standard
                </button>

                <button
                  type="button"
                  onClick={() => setAppType('business')}
                  className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer border ${
                    appType === 'business'
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-md shadow-emerald-700/20'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Building2 size={14} /> WhatsApp Business
                </button>
              </div>
            </div>

            {/* Custom Note Option */}
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1 block">
                Add Custom Message Note (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Please send payment via GPay or collect material tomorrow."
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            {/* Live Text Preview Box */}
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Formatted WhatsApp Message Preview
                </label>
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 font-bold cursor-pointer"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? 'Copied!' : 'Copy Text'}
                </button>
              </div>

              <div className="bg-emerald-950 text-emerald-100 p-4 rounded-2xl text-xs font-mono whitespace-pre-wrap max-h-56 overflow-y-auto border border-emerald-800/50 leading-relaxed shadow-inner">
                {formattedText}
              </div>
            </div>

          </div>

          {/* Action Footer */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700/60 flex items-center gap-3">
            <button
              type="button"
              onClick={handleCopyText}
              className="px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs uppercase tracking-wider rounded-2xl transition-all flex items-center gap-2 cursor-pointer"
            >
              {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </button>

            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-black text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send size={15} />
              Send to {appType === 'business' ? 'WhatsApp Business' : 'WhatsApp'}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
