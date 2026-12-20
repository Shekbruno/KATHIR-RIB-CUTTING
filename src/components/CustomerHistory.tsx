import React, { useState, useMemo, useEffect } from 'react';
import { Clock, Scissors, Receipt, RefreshCw, Trash2, Calendar, Share2, Printer, FileSpreadsheet, AlertCircle, QrCode, DownloadCloud, Pencil, MessageSquare, ArrowUpDown, ArrowUp, ArrowDown, Loader2, Lock, Unlock, History, CheckCircle2, Bell, CopyCheck, Image as ImageIcon } from 'lucide-react';
import { Customer, SentBill, Transaction } from '../types';
import QuickConfirmModal from './QuickConfirmModal';
import CustomDatePicker from './CustomDatePicker';
import WhatsAppShareModal from './WhatsAppShareModal';
import ImageSharePreviewModal from './ImageSharePreviewModal';
import { MarkBillSentModal, DuplicateBillWarningModal, OwnerPinModal } from './BillProtectionModals';
import { isBatchItemPaid, isEntryPaid, PAID_CHIP_CLASS, PAID_SURFACE_CLASS } from '../lib/paidStatus';
import {
  generateLedgerCardImage,
  generateLedgerCardPdf,
  GeneratedImageResult,
  shareOrDownloadPdf,
  triggerBlobDownload,
  ShowToastFn,
} from '../lib/pdfGenerator';
import {
  buildBillReminderText,
  computeCustomerBillingDraft,
  findActiveBillForTx,
  formatBillDate,
  formatBillPeriod,
  generateNextBillNo,
  getAllSentBillsForCustomer,
  getBillLiveStatus,
} from '../lib/billing';

interface CustomerHistoryProps {
  customer?: Customer | null;
  transactions: Transaction[];
  sentBills?: SentBill[];
  isOwner?: boolean;
  ownerPasscode?: string;
  onCreateSentBill?: (draft: Omit<SentBill, 'id' | 'sentAt' | 'sentBy' | 'updatedAt' | 'status'>) => SentBill | void;
  onUnlockSentBill?: (billId: string) => void;
  onRevertTransaction: (txId: string | string[]) => void;
  onRecordPayment: () => void;
  onGenerateStatement: () => void;
  onQuickPrint?: (tx: Transaction) => void;
  onDownloadHTML?: (tx: Transaction) => void;
  printedTxIds?: string[];
  onMarkAsPrinted?: (txId: string) => void;
  onTriggerPrintPreview?: (type: 'slip' | 'statement' | 'bulk-slips', customer: Customer | null, transactions: Transaction[]) => void;
  onEditTransaction?: (tx: Transaction) => void;
  showToast?: ShowToastFn;
}

export default function CustomerHistory({ 
  customer, 
  transactions, 
  sentBills = [],
  isOwner = false,
  ownerPasscode = '1234',
  onCreateSentBill,
  onUnlockSentBill,
  onRevertTransaction,
  onRecordPayment,
  onGenerateStatement,
  onQuickPrint,
  onDownloadHTML,
  printedTxIds = [],
  onMarkAsPrinted,
  onTriggerPrintPreview,
  onEditTransaction,
  showToast
}: CustomerHistoryProps) {
  const [filter, setFilter] = useState<'all' | 'cutting' | 'payment'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [unbilledOnly, setUnbilledOnly] = useState(false);
  const [showSentBillsPanel, setShowSentBillsPanel] = useState(false);
  const [sortKey, setSortKey] = useState<'createdAt' | 'type' | 'amount' | 'weight' | 'rate'>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [bulkPrintingTxs, setBulkPrintingTxs] = useState<Transaction[] | null>(null);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [whatsAppOverrideText, setWhatsAppOverrideText] = useState<string | undefined>(undefined);
  const [whatsAppIsDuplicate, setWhatsAppIsDuplicate] = useState(false);
  const [statementFormat, setStatementFormat] = useState<'traditional' | 'table'>('traditional');
  const [pdfBusy, setPdfBusy] = useState<null | 'download' | 'share' | 'image'>(null);
  const [imagePreviewState, setImagePreviewState] = useState<null | {
    image: GeneratedImageResult;
    isDuplicate: boolean;
    targetBill?: SentBill;
    shareText: string;
  }>(null);
  const [isMarkSentOpen, setIsMarkSentOpen] = useState(false);
  const [duplicateWarningAction, setDuplicateWarningAction] = useState<null | 'download' | 'share' | 'whatsapp' | 'image'>(null);
  const [ownerPinModal, setOwnerPinModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onVerified: () => void;
  }>({ isOpen: false, title: '', description: '', onVerified: () => {} });

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    isDelete: boolean;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
    isDelete: false
  });

  const triggerConfirm = (title: string, message: string, onConfirm: () => void, isDelete = false) => {
    setConfirmState({
      isOpen: true,
      title,
      message,
      onConfirm,
      isDelete
    });
  };

  // Reset selected txs when customer or filters change
  useEffect(() => {
    setSelectedTxIds([]);
  }, [customer?.id, filter, startDate, endDate, unbilledOnly]);

  // Reset unbilled filter & panel when switching customer
  useEffect(() => {
    setUnbilledOnly(false);
    setShowSentBillsPanel(false);
    setDuplicateWarningAction(null);
    setIsMarkSentOpen(false);
  }, [customer?.id]);

  const toggleSort = (key: 'createdAt' | 'type' | 'amount' | 'weight' | 'rate') => {
    if (sortKey === key) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir(key === 'createdAt' ? 'desc' : 'asc');
    }
  };

  const customerTx = useMemo(() => {
    if (!customer) return [];
    return transactions.filter(t => t.customerId === customer.id);
  }, [transactions, customer?.id]);

  const getTxDateObj = (tx: Transaction) => {
    if (tx.date && /^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
      const [y, m, d] = tx.date.split('-').map(Number);
      const fallbackTime = new Date(tx.createdAt);
      return new Date(y, m - 1, d, fallbackTime.getHours() || 12, fallbackTime.getMinutes() || 0);
    }
    return new Date(tx.createdAt);
  };

  const customerSentBills = useMemo(() => {
    if (!customer) return [];
    return getAllSentBillsForCustomer(sentBills, customer.id);
  }, [sentBills, customer?.id]);

  const billingDraft = useMemo(() => {
    if (!customer) return null;
    return computeCustomerBillingDraft(customer, transactions, sentBills, {
      startDate,
      endDate,
      unbilledOnly,
    });
  }, [customer, transactions, sentBills, startDate, endDate, unbilledOnly]);

  const nextBillNo = useMemo(() => generateNextBillNo(sentBills), [sentBills]);

  const filteredTx = useMemo(() => {
    let list = customerTx;
    if (unbilledOnly && customer) {
      list = list.filter(t => !findActiveBillForTx(t, sentBills));
    }
    if (filter !== 'all') {
      list = list.filter(t => t.type === filter);
    }
    if (startDate) {
      const [sy, sm, sd] = startDate.split('-').map(Number);
      const start = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
      list = list.filter(t => getTxDateObj(t) >= start);
    }
    if (endDate) {
      const [ey, em, ed] = endDate.split('-').map(Number);
      const end = new Date(ey, em - 1, ed, 23, 59, 59, 999);
      list = list.filter(t => getTxDateObj(t) <= end);
    }
    
    return [...list].sort((a, b) => {
      let result = 0;
      if (sortKey === 'createdAt') {
        result = getTxDateObj(a).getTime() - getTxDateObj(b).getTime();
      } else if (sortKey === 'amount') {
        result = Math.abs(a.amount) - Math.abs(b.amount);
      } else if (sortKey === 'weight') {
        result = (a.weight || 0) - (b.weight || 0);
      } else if (sortKey === 'rate') {
        result = (a.rate || 0) - (b.rate || 0);
      } else if (sortKey === 'type') {
        result = a.type.localeCompare(b.type);
      }
      return sortDir === 'asc' ? result : -result;
    });
  }, [customerTx, unbilledOnly, customer, sentBills, filter, startDate, endDate, sortKey, sortDir]);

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

  // CSV Statement Export
  const exportToCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Date,Time,Type,Details,Rate (INR/kg),Weight (kg),Amount (INR),Recorded By,Tags,Specs\n";
    
    filteredTx.forEach(tx => {
      const dateStr = new Date(tx.createdAt).toLocaleDateString('en-IN');
      const timeStr = new Date(tx.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const details = tx.type === 'cutting' 
        ? `${tx.fabricType} ${tx.note ? '(' + tx.note + ')' : ''}`
        : `${tx.note}`;
      const escapedDetails = `"${details.replace(/"/g, '""')}"`;
      const amount = tx.type === 'cutting' ? tx.amount : -Math.abs(tx.amount);
      const tags = tx.tag || 'Regular';
      const specs = tx.specification || '';
      
      csvContent += `${dateStr},${timeStr},${tx.type === 'cutting' ? 'Cutting' : 'Payment'},${escapedDetails},${tx.rate || ''},${tx.weight || ''},${amount},${tx.recordedBy},"${tags}","${specs}"\n`;
    });
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${(customer?.name || 'client').replace(/\s+/g, '_')}_statement.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const requireOwnerAccess = (title: string, description: string, action: () => void) => {
    if (isOwner) {
      action();
      return;
    }
    setOwnerPinModal({
      isOpen: true,
      title,
      description,
      onVerified: () => {
        setOwnerPinModal(prev => ({ ...prev, isOpen: false }));
        action();
      },
    });
  };

  const handleLoadUnbilledOnly = () => {
    setUnbilledOnly(true);
    setEndDate('');
    if (billingDraft?.suggestedStartDate) {
      setStartDate(billingDraft.suggestedStartDate);
    } else {
      setStartDate('');
    }
  };

  const executeLedgerPdfAction = async (
    mode: 'download' | 'share',
    options: { isDuplicate?: boolean; overrideBill?: SentBill } = {}
  ) => {
    if (!customer || pdfBusy) return;
    const isDuplicate = Boolean(options.isDuplicate);
    const targetBill = options.overrideBill;
    const targetTxs = targetBill
      ? customerTx.filter(
          t => (targetBill.entryIds || []).includes(t.id) || (targetBill.paymentIds || []).includes(t.id)
        )
      : filteredTx;

    const draftInfo = targetBill
      ? {
          billNo: targetBill.billNo,
          periodLabel: formatBillPeriod(targetBill.startDate, targetBill.endDate),
          oldBalance: targetBill.oldBalance,
          currentCharges: targetBill.currentCharges,
          paymentsReceived: targetBill.paymentsReceived,
          totalPayable: targetBill.totalPayable,
          isDuplicate: true,
        }
      : billingDraft
        ? {
            billNo: isDuplicate
              ? billingDraft.overlappingBills[0]?.billNo
              : nextBillNo,
            periodLabel: formatBillPeriod(billingDraft.effectiveStartDate, billingDraft.effectiveEndDate),
            oldBalance: billingDraft.oldBalance,
            currentCharges: billingDraft.currentCharges,
            paymentsReceived: billingDraft.paymentsReceived,
            totalPayable: billingDraft.totalPayable,
            isDuplicate,
          }
        : undefined;

    setPdfBusy(mode);
    try {
      const { blob, fileName } = await generateLedgerCardPdf({
        customer,
        transactions: targetTxs,
        style: statementFormat === 'traditional' ? 'traditional' : 'modern',
        documentKind: 'ledger',
        billingInfo: draftInfo,
      });

      if (mode === 'download') {
        triggerBlobDownload(blob, fileName);
        showToast?.(
          isDuplicate ? `Duplicate PDF downloaded: ${fileName}` : `PDF downloaded: ${fileName}`,
          'success'
        );
      } else {
        const result = await shareOrDownloadPdf(blob, fileName, {
          shareTitle: fileName,
          shareText: isDuplicate
            ? `DUPLICATE COPY - ${draftInfo?.billNo || ''} - Kathir Rib Cutting - ${customer.name}`
            : `Ledger bill ${draftInfo?.billNo || ''} from Kathir Rib Cutting - ${customer.name}`,
          customerPhone: customer.phone,
        });
        if (result.mode === 'shared') {
          showToast?.(isDuplicate ? 'Duplicate PDF ready to share!' : 'PDF ready to share!', 'success');
        } else if (result.mode === 'downloaded') {
          showToast?.(
            'PDF saved. Attach it in WhatsApp.',
            'info',
            result.whatsappUrl
              ? { label: 'Open WhatsApp chat', href: result.whatsappUrl }
              : undefined
          );
        }
      }

      // Prompt user to finalize & lock ONLY for fresh non-duplicate drafts with unbilled entries (never auto-lock!)
      if (!isDuplicate && !targetBill && billingDraft && billingDraft.draftCuttingTxs.length > 0 && onCreateSentBill) {
        setIsMarkSentOpen(true);
      }
    } catch (err: any) {
      console.error('Ledger PDF error:', err);
      const detail = err?.message ? ` (${err.message})` : '';
      showToast?.(`Failed to prepare ledger PDF${detail}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void executeLedgerPdfAction(mode, options);
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const executeLedgerImageAction = async (
    options: { isDuplicate?: boolean; overrideBill?: SentBill } = {}
  ) => {
    if (!customer || pdfBusy) return;
    const isDuplicate = Boolean(options.isDuplicate);
    const targetBill = options.overrideBill;
    const targetTxs = targetBill
      ? customerTx.filter(
          t => (targetBill.entryIds || []).includes(t.id) || (targetBill.paymentIds || []).includes(t.id)
        )
      : filteredTx;

    const draftInfo = targetBill
      ? {
          billNo: targetBill.billNo,
          periodLabel: formatBillPeriod(targetBill.startDate, targetBill.endDate),
          oldBalance: targetBill.oldBalance,
          currentCharges: targetBill.currentCharges,
          paymentsReceived: targetBill.paymentsReceived,
          totalPayable: targetBill.totalPayable,
          isDuplicate: true,
        }
      : billingDraft
        ? {
            billNo: isDuplicate ? billingDraft.overlappingBills[0]?.billNo : nextBillNo,
            periodLabel: formatBillPeriod(billingDraft.effectiveStartDate, billingDraft.effectiveEndDate),
            oldBalance: billingDraft.oldBalance,
            currentCharges: billingDraft.currentCharges,
            paymentsReceived: billingDraft.paymentsReceived,
            totalPayable: billingDraft.totalPayable,
            isDuplicate,
          }
        : undefined;

    setPdfBusy('image');
    try {
      const image = await generateLedgerCardImage({
        customer,
        transactions: targetTxs,
        style: statementFormat === 'traditional' ? 'traditional' : 'modern',
        documentKind: 'ledger',
        billingInfo: draftInfo,
      });

      const shareText = isDuplicate
        ? `DUPLICATE COPY - ${draftInfo?.billNo || ''} - Kathir Rib Cutting - ${customer.name}`
        : `Ledger bill ${draftInfo?.billNo || ''} from Kathir Rib Cutting - ${customer.name}`;

      setImagePreviewState({
        image,
        isDuplicate,
        targetBill,
        shareText,
      });
    } catch (err: any) {
      console.error('Ledger Image error:', err);
      const detail = err?.message ? ` (${err.message})` : '';
      showToast?.(`Failed to prepare bill image${detail}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void executeLedgerImageAction(options);
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const requestLedgerAction = (action: 'download' | 'share' | 'whatsapp' | 'image') => {
    if (!customer) return;
    if (billingDraft?.hasOverlap) {
      setDuplicateWarningAction(action);
      return;
    }
    if (action === 'whatsapp') {
      setWhatsAppOverrideText(undefined);
      setWhatsAppIsDuplicate(false);
      setIsWhatsAppModalOpen(true);
    } else if (action === 'image') {
      void executeLedgerImageAction();
    } else {
      void executeLedgerPdfAction(action);
    }
  };

  const handleConfirmMarkSent = (note: string) => {
    if (!customer || !billingDraft || !onCreateSentBill) return;
    if (billingDraft.draftCuttingTxs.length === 0) {
      showToast?.('No unbilled cutting entries to lock in this bill.', 'info');
      setIsMarkSentOpen(false);
      return;
    }
    const created = onCreateSentBill({
      billNo: nextBillNo,
      customerId: customer.id,
      customerName: customer.name,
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
    setUnbilledOnly(false);
    if (created && created.billNo) {
      showToast?.(`Locked Bill ${created.billNo}. Pending balance carries forward as Old Balance.`, 'success');
    }
  };

  // WhatsApp formatted sharing
  const shareWhatsApp = () => {
    requestLedgerAction('whatsapp');
  };

  // Direct print trigger
  const handlePrint = () => {
    if (onTriggerPrintPreview) {
      onTriggerPrintPreview('statement', customer, filteredTx);
    } else {
      window.print();
    }
  };

  // CSV Bulk Selection Export
  const handleBulkExportCSV = () => {
    const selectedTxs = filteredTx.filter(tx => selectedTxIds.includes(tx.id));
    if (selectedTxs.length === 0) return;

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Date,Time,Type,Details,Rate (INR/kg),Weight (kg),Amount (INR),Recorded By,Tags,Specs\n";
    
    selectedTxs.forEach(tx => {
      const dateStr = new Date(tx.createdAt).toLocaleDateString('en-IN');
      const timeStr = new Date(tx.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const details = tx.type === 'cutting' 
        ? `${tx.fabricType} ${tx.note ? '(' + tx.note + ')' : ''}`
        : `${tx.note}`;
      const escapedDetails = `"${details.replace(/"/g, '""')}"`;
      const amount = tx.type === 'cutting' ? tx.amount : -Math.abs(tx.amount);
      const tags = tx.tag || 'Regular';
      const specs = tx.specification || '';
      
      csvContent += `${dateStr},${timeStr},${tx.type === 'cutting' ? 'Cutting' : 'Payment'},${escapedDetails},${tx.rate || ''},${tx.weight || ''},${amount},${tx.recordedBy},"${tags}","${specs}"\n`;
    });
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${(customer?.name || 'client').replace(/\s+/g, '_')}_bulk_statement.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Bulk Print Trigger
  const handleBulkPrint = () => {
    const selectedTxs = filteredTx.filter(tx => selectedTxIds.includes(tx.id));
    if (selectedTxs.length === 0) return;
    
    if (onTriggerPrintPreview) {
      onTriggerPrintPreview('bulk-slips', customer, selectedTxs);
    } else {
      setBulkPrintingTxs(selectedTxs);
      setTimeout(() => {
        window.print();
        // Reset back to normal display after dialog
        setTimeout(() => {
          setBulkPrintingTxs(null);
        }, 500);
      }, 150);
    }
  };

  if (!customer) {
    return (
      <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl space-y-3 my-6">
        <Clock className="mx-auto text-indigo-400" size={36} />
        <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">No Client Selected</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
          Please select a client from the dropdown or search list above to view their transaction history.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mini Stats Grid for Selected Customer */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-[2rem] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Weight Cut</div>
            <div className="text-2xl font-mono font-black text-slate-800 dark:text-slate-100 mt-1">{stats.totalKgs.toFixed(2)} kg</div>
          </div>
          <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-2xl">
            <Scissors size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-[2rem] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Invoiced</div>
            <div className="text-2xl font-mono font-black text-slate-800 dark:text-slate-100 mt-1">₹{stats.totalBilled.toLocaleString()}</div>
          </div>
          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 rounded-2xl">
            <Receipt size={20} />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-[2rem] shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Payments</div>
            <div className="text-2xl font-mono font-black text-emerald-600 dark:text-emerald-400 mt-1">₹{stats.totalPaid.toLocaleString()}</div>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-2xl">
            <RefreshCw size={20} />
          </div>
        </div>
      </div>

      {/* Billing Status Strip (Old Balance + Unbilled Entries + Sent Bills History) */}
      {billingDraft && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl px-5 py-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className={`p-2 rounded-xl shrink-0 ${billingDraft.previousBill ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
              <Lock size={16} />
            </div>
            <div className="min-w-0 text-xs">
              {billingDraft.previousBill ? (
                <div className="font-bold text-slate-800 dark:text-slate-100 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>
                    Last billed up to <strong className="font-mono">{formatBillDate(billingDraft.previousBill.endDate)}</strong>{' '}
                    <span className="text-indigo-600 dark:text-indigo-400 font-mono">({billingDraft.previousBill.billNo})</span>
                  </span>
                  <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">•</span>
                  <span>
                    Old Balance:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {billingDraft.oldBalance < 0 ? '-₹' : '₹'}
                      {Math.abs(billingDraft.oldBalance).toLocaleString('en-IN')}
                    </strong>
                  </span>
                  <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">•</span>
                  <span className={billingDraft.allUnbilledCuttingTxs.length > 0 ? 'text-amber-700 dark:text-amber-400 font-black' : 'text-emerald-700 dark:text-emerald-400 font-bold'}>
                    {billingDraft.allUnbilledCuttingTxs.length} unbilled {billingDraft.allUnbilledCuttingTxs.length === 1 ? 'entry' : 'entries'} waiting
                  </span>
                </div>
              ) : (
                <div className="font-bold text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>No bills finalized & locked yet</span>
                  <span className="text-slate-300 dark:text-slate-600">•</span>
                  <span className="text-amber-700 dark:text-amber-400 font-black">
                    {billingDraft.allUnbilledCuttingTxs.length} unbilled {billingDraft.allUnbilledCuttingTxs.length === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
              )}
              {unbilledOnly && (
                <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  Showing unbilled entries only — ready for next Bill {nextBillNo}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {billingDraft.allUnbilledCuttingTxs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (unbilledOnly) {
                    setUnbilledOnly(false);
                  } else {
                    handleLoadUnbilledOnly();
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer border flex items-center gap-1.5 ${
                  unbilledOnly
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                }`}
              >
                <CheckCircle2 size={12} />
                <span>{unbilledOnly ? 'Showing Unbilled Only' : 'New Bill (Unbilled Only)'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSentBillsPanel(v => !v)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer border flex items-center gap-1.5 ${
                showSentBillsPanel
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
              }`}
            >
              <History size={12} />
              <span>Sent Bills ({customerSentBills.filter(b => b.status !== 'unlocked').length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Sent Bills History Panel */}
      {showSentBillsPanel && customer && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h4 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <History size={15} className="text-indigo-600" />
                <span>Sent Bills History — {customer.name}</span>
              </h4>
              <p className="text-[11px] text-slate-500">
                Track pending partial payments, send reminders, or resend Duplicate copies (Owner only).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSentBillsPanel(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>

          {customerSentBills.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 italic">
              No finalized bills recorded for this customer yet.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {customerSentBills.map(bill => {
                const live = getBillLiveStatus(bill, sentBills, transactions);
                const statusBadge =
                  live.status === 'paid'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : live.status === 'partial'
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : live.status === 'carried_forward'
                        ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                        : live.status === 'unlocked'
                          ? 'bg-slate-200 text-slate-600 border-slate-300'
                          : 'bg-rose-100 text-rose-800 border-rose-200';

                return (
                  <div
                    key={bill.id}
                    className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      bill.status === 'unlocked'
                        ? 'bg-slate-50/60 dark:bg-slate-900/40 border-dashed border-slate-300 dark:border-slate-700 opacity-75'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-black text-sm text-slate-900 dark:text-white">{bill.billNo}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${statusBadge}`}>
                          {live.label}
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {formatBillPeriod(bill.startDate, bill.endDate)}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-0.5">
                        {bill.oldBalance !== 0 && (
                          <span>Old Balance: <strong>{bill.oldBalance < 0 ? '-₹' : '₹'}{Math.abs(bill.oldBalance).toLocaleString('en-IN')}</strong></span>
                        )}
                        <span>Bill: <strong>₹{bill.currentCharges.toLocaleString('en-IN')}</strong></span>
                        {bill.paymentsReceived > 0 && (
                          <span className="text-emerald-700 dark:text-emerald-400">Paid: <strong>-₹{bill.paymentsReceived.toLocaleString('en-IN')}</strong></span>
                        )}
                        <span>Total: <strong>₹{Math.abs(bill.totalPayable).toLocaleString('en-IN')}</strong></span>
                        {(live.status === 'unpaid' || live.status === 'partial') && (
                          <span className="text-rose-700 dark:text-rose-400">Pending: <strong>₹{live.pendingAmount.toLocaleString('en-IN')}</strong></span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Sent {formatBillDate(bill.sentAt)} by {bill.sentBy} • {bill.entryIds.length} cutting entries ({bill.totalWeight.toFixed(1)} kg)
                        {bill.unlockedAt ? ` • Unlocked ${formatBillDate(bill.unlockedAt)} by ${bill.unlockedBy || 'Owner'}` : ''}
                      </div>
                    </div>

                    {bill.status !== 'unlocked' && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {(live.status === 'unpaid' || live.status === 'partial') && (
                          <button
                            type="button"
                            onClick={() => {
                              setWhatsAppOverrideText(
                                buildBillReminderText(customer, bill, live.pendingAmount, live.paidAfter)
                              );
                              setWhatsAppIsDuplicate(false);
                              setIsWhatsAppModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer"
                            title="Send balance reminder referencing this bill number"
                          >
                            <Bell size={11} />
                            <span>Reminder</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            requireOwnerAccess(
                              'Owner PIN — Duplicate Copy',
                              `Enter Owner PIN to download or resend ${bill.billNo} stamped as DUPLICATE COPY.`,
                              () => {
                                void executeLedgerPdfAction('download', {
                                  isDuplicate: true,
                                  overrideBill: bill,
                                });
                              }
                            )
                          }
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer"
                          title="Owner only: Resend Duplicate PDF copy"
                        >
                          <CopyCheck size={11} />
                          <span>Duplicate PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            requireOwnerAccess(
                              'Owner PIN — Duplicate Image',
                              `Enter Owner PIN to generate ${bill.billNo} as an image stamped DUPLICATE COPY.`,
                              () => {
                                void executeLedgerImageAction({
                                  isDuplicate: true,
                                  overrideBill: bill,
                                });
                              }
                            )
                          }
                          className="px-2.5 py-1.5 bg-teal-50 dark:bg-teal-950/30 hover:bg-teal-100 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer"
                          title="Owner only: Resend Duplicate bill as Image"
                        >
                          <ImageIcon size={11} />
                          <span>Dup Image</span>
                        </button>
                        {onUnlockSentBill && (
                          <button
                            type="button"
                            onClick={() =>
                              requireOwnerAccess(
                                'Owner PIN — Unlock Bill',
                                `Unlocking ${bill.billNo} will allow editing or re-billing its entries. Owner authorization required.`,
                                () => {
                                  triggerConfirm(
                                    `Unlock ${bill.billNo}?`,
                                    `This marks ${bill.billNo} as Unlocked so its ${bill.entryIds.length} entries can be edited or billed again.`,
                                    () => {
                                      onUnlockSentBill(bill.id);
                                      showToast?.(`Unlocked bill ${bill.billNo}.`, 'info');
                                    },
                                    true
                                  );
                                }
                              )
                            }
                            className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer"
                            title="Owner only: Unlock this sent bill"
                          >
                            <Unlock size={11} />
                            <span>Unlock</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Filter and Table Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] overflow-hidden shadow-sm">
        <div className="p-5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {/* Entry Filter Tabs */}
            <div className="flex gap-1.5 bg-slate-200/60 dark:bg-slate-800 p-1 rounded-xl">
              {(['all', 'cutting', 'payment'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg font-bold text-xs uppercase tracking-tight transition-all cursor-pointer ${filter === tab ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'}`}
                >
                  {tab === 'all' ? 'All Ledger' : tab === 'cutting' ? 'Cuttings' : 'Payments'}
                </button>
              ))}
            </div>

            {/* View Format Switcher */}
            <div className="flex items-center gap-1 bg-emerald-900/10 dark:bg-emerald-950/40 p-1 rounded-xl border border-emerald-200 dark:border-emerald-900">
              <button
                type="button"
                onClick={() => setStatementFormat('traditional')}
                className={`px-3 py-1.5 rounded-lg font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                  statementFormat === 'traditional'
                    ? 'bg-emerald-700 text-white shadow-md'
                    : 'text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/30'
                }`}
                title="Traditional Printed Ledger Card Format"
              >
                <Printer size={13} />
                <span>Traditional Format</span>
              </button>
              <button
                type="button"
                onClick={() => setStatementFormat('table')}
                className={`px-3 py-1.5 rounded-lg font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                  statementFormat === 'table'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
                title="Detailed Data Table View"
              >
                <FileSpreadsheet size={13} />
                <span>Table View</span>
              </button>
            </div>
          </div>

          <div className="flex gap-2 w-full sm:w-auto">
            {customer.qrCodeUrl && (
              <a
                href={customer.qrCodeUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 sm:flex-initial px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl shadow-md border-b-2 border-indigo-800 transition-colors flex items-center justify-center gap-1.5"
                title="UPI Pay or Custom QR Link"
              >
                <QrCode size={13} />
                <span>UPI PAY / QR</span>
              </a>
            )}
            <button
              onClick={onRecordPayment}
              className="flex-1 sm:flex-initial px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white text-xs font-black rounded-xl shadow-md border-b-2 border-green-800 transition-colors"
            >
              + RECORD PAYMENT
            </button>
            <button
              onClick={onGenerateStatement}
              className="flex-1 sm:flex-initial px-4 py-2.5 bg-indigo-900 hover:bg-indigo-950 text-white text-xs font-black rounded-xl shadow-md border-b-2 border-slate-950 transition-colors"
            >
              📄 STATEMENT
            </button>
          </div>
        </div>

        {/* Date Filter & Export Tools Bar */}
        <div className="px-5 py-4 bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-200/60 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-slate-400 uppercase tracking-widest text-[9px] block shrink-0">FILTER BY DATE RANGE</span>
              
              {/* Quick Preset Buttons */}
              <div className="flex flex-wrap gap-1.5 ml-0 sm:ml-2">
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    setStartDate(formatDate(now));
                    setEndDate(formatDate(now));
                  }}
                  className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/20 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-[10px] font-bold rounded-lg transition-all"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    const yesterday = new Date();
                    yesterday.setDate(now.getDate() - 1);
                    const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    setStartDate(formatDate(yesterday));
                    setEndDate(formatDate(yesterday));
                  }}
                  className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/20 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-[10px] font-bold rounded-lg transition-all"
                >
                  Yesterday
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    const dayOfWeek = now.getDay();
                    const distanceToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
                    const monday = new Date();
                    monday.setDate(now.getDate() - distanceToMonday);
                    const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    setStartDate(formatDate(monday));
                    setEndDate(formatDate(now));
                  }}
                  className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/20 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-[10px] font-bold rounded-lg transition-all"
                >
                  This Week
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
                    const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    setStartDate(formatDate(firstDay));
                    setEndDate(formatDate(now));
                  }}
                  className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/20 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-[10px] font-bold rounded-lg transition-all"
                >
                  This Month
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <CustomDatePicker 
                value={startDate} 
                onChange={setStartDate} 
                className="w-[145px]" 
                placeholder="Start Date"
              />
              <span className="text-slate-400 font-bold">to</span>
              <CustomDatePicker 
                value={endDate} 
                onChange={setEndDate} 
                className="w-[145px]" 
                placeholder="End Date"
              />
              {(startDate || endDate) && (
                <button 
                  onClick={() => { setStartDate(''); setEndDate(''); }}
                  className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 font-black rounded-lg border border-red-100 transition-all text-[10px] cursor-pointer"
                >
                  RESET
                </button>
              )}

              {/* Sort Control Dropdown & Direction Toggle */}
              <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1 shadow-sm">
                <span className="text-[10px] font-black text-slate-400 px-1.5 uppercase tracking-wider flex items-center gap-1">
                  <ArrowUpDown size={11} /> Sort:
                </span>
                <select
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value as any)}
                  className="bg-transparent text-[11px] font-bold text-slate-700 dark:text-slate-200 border-none outline-none cursor-pointer pr-1"
                >
                  <option value="createdAt">Date & Time</option>
                  <option value="amount">Amount (₹)</option>
                  <option value="weight">Weight (kg)</option>
                  <option value="rate">Rate (₹/kg)</option>
                  <option value="type">Entry Type</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortDir(prev => prev === 'asc' ? 'desc' : 'asc')}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 text-indigo-600 dark:text-indigo-400 rounded-lg transition-colors flex items-center gap-0.5 font-bold text-[10px]"
                  title={`Sort ${sortDir === 'asc' ? 'Ascending (A-Z, Low to High)' : 'Descending (Z-A, High to Low)'}`}
                >
                  {sortDir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
                  <span>{sortDir === 'asc' ? 'ASC' : 'DESC'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pdfBusy !== null || !customer}
              onClick={() => requestLedgerAction('download')}
              className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold rounded-xl shadow-sm hover:shadow transition-all cursor-pointer"
              title="Download Ledger Card as PDF"
            >
              {pdfBusy === 'download' ? <Loader2 size={13} className="animate-spin" /> : <DownloadCloud size={13} />}
              <span>{pdfBusy === 'download' ? 'PREPARING PDF...' : 'DOWNLOAD PDF'}</span>
            </button>
            <button
              type="button"
              disabled={pdfBusy !== null || !customer}
              onClick={() => requestLedgerAction('share')}
              className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-xl shadow-sm hover:shadow transition-all cursor-pointer"
              title="Share Ledger Card PDF"
            >
              {pdfBusy === 'share' ? <Loader2 size={13} className="animate-spin" /> : <Share2 size={13} />}
              <span>{pdfBusy === 'share' ? 'PREPARING PDF...' : 'SHARE PDF'}</span>
            </button>
            <button
              type="button"
              disabled={pdfBusy !== null || !customer}
              onClick={() => requestLedgerAction('image')}
              className="flex items-center gap-1.5 px-3 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-bold rounded-xl shadow-sm hover:shadow transition-all cursor-pointer"
              title="Share Ledger Card as Easy-to-Open Image"
            >
              {pdfBusy === 'image' ? <Loader2 size={13} className="animate-spin" /> : <ImageIcon size={13} />}
              <span>{pdfBusy === 'image' ? 'PREPARING IMAGE...' : 'SHARE IMAGE'}</span>
            </button>
            {onCreateSentBill && billingDraft && billingDraft.draftCuttingTxs.length > 0 && !billingDraft.hasOverlap && (
              <button
                type="button"
                onClick={() => setIsMarkSentOpen(true)}
                className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-800 dark:hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm hover:shadow transition-all cursor-pointer"
                title="Finalize this bill and lock its entries"
              >
                <Lock size={13} />
                <span>MARK SENT & LOCK</span>
              </button>
            )}
            <button
              onClick={exportToCSV}
              className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-bold rounded-xl shadow-sm hover:shadow transition-all cursor-pointer"
              title="Export ledger entries as CSV sheet"
            >
              <FileSpreadsheet size={13} className="text-emerald-600" />
              <span>EXPORT CSV</span>
            </button>
            <button
              onClick={shareWhatsApp}
              className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-bold rounded-xl shadow-sm hover:shadow transition-all cursor-pointer"
              title="Generate and copy statement to clipboard"
            >
              <MessageSquare size={13} className="text-indigo-600" />
              <span>WHATSAPP TEXT</span>
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-bold rounded-xl shadow-sm hover:shadow transition-all cursor-pointer"
              title="Open Print Preview & Advanced Export"
            >
              <Printer size={13} className="text-indigo-900" />
              <span>PRINT / PREVIEW</span>
            </button>
          </div>
        </div>

        {/* Bulk or Quick Action Panel */}
        {selectedTxIds.length > 0 && (
          selectedTxIds.length > 2 ? (
            <div className="px-5 py-3 bg-indigo-50 border-b border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center bg-indigo-600 text-white font-mono font-black text-xs px-2.5 py-0.5 rounded-full">
                  {selectedTxIds.length}
                </span>
                <span className="text-xs font-black text-indigo-950 uppercase tracking-widest">
                  Selected entries for Bulk Operation
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={handleBulkPrint}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black uppercase tracking-wider rounded-lg transition-colors shadow-sm cursor-pointer"
                >
                  <Printer size={12} />
                  <span>Bulk Print ({selectedTxIds.length})</span>
                </button>
                <button
                  onClick={handleBulkExportCSV}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black uppercase tracking-wider rounded-lg transition-colors shadow-sm cursor-pointer"
                >
                  <FileSpreadsheet size={12} />
                  <span>Bulk Export CSV</span>
                </button>
                <button
                  onClick={() => {
                    const lockedSelected = filteredTx.filter(tx => selectedTxIds.includes(tx.id) && findActiveBillForTx(tx, sentBills));
                    if (lockedSelected.length > 0 && !isOwner) {
                      showToast?.(`Cannot delete billed entries (${lockedSelected.length} locked). Ask Owner to unlock the bill first.`, 'error');
                      return;
                    }
                    triggerConfirm(
                      "Bulk Delete Transactions",
                      lockedSelected.length > 0
                        ? `${lockedSelected.length} selected entries belong to a sent bill. Delete anyway and adjust balance?`
                        : `Are you sure you want to revert/delete all ${selectedTxIds.length} selected transactions? Outstanding customer balance will be adjusted!`,
                      () => {
                        onRevertTransaction(selectedTxIds);
                        setSelectedTxIds([]);
                      },
                      true
                    );
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-[11px] font-black uppercase tracking-wider rounded-lg transition-colors shadow-sm cursor-pointer"
                >
                  <Trash2 size={12} />
                  <span>Bulk Delete</span>
                </button>
                <button
                  onClick={() => setSelectedTxIds([])}
                  className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          ) : (
            <div className="px-5 py-3 bg-emerald-50 border-b border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center bg-emerald-600 text-white font-mono font-black text-xs px-2.5 py-0.5 rounded-full">
                  {selectedTxIds.length}
                </span>
                <span className="text-xs font-black text-emerald-950 uppercase tracking-widest">
                  {selectedTxIds.length === 1 ? "Quick Access Selected Entry" : "Quick Access Selected Entries"}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => {
                    const selectedTxs = filteredTx.filter(tx => selectedTxIds.includes(tx.id));
                    selectedTxs.forEach(tx => {
                      onQuickPrint?.(tx);
                      if (onMarkAsPrinted) onMarkAsPrinted(tx.id);
                    });
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-650 hover:bg-indigo-700 text-white text-[11px] font-black uppercase tracking-wider rounded-lg transition-colors shadow-sm cursor-pointer"
                  title="Print Slip"
                >
                  <Printer size={12} />
                  <span>Print</span>
                </button>
                <button
                  onClick={() => {
                    const selectedTxs = filteredTx.filter(tx => selectedTxIds.includes(tx.id));
                    selectedTxs.forEach(tx => {
                      onDownloadHTML?.(tx);
                      if (onMarkAsPrinted) onMarkAsPrinted(tx.id);
                    });
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black uppercase tracking-wider rounded-lg transition-colors shadow-sm cursor-pointer"
                  title="Download Slip PDF"
                >
                  <DownloadCloud size={12} />
                  <span>Download PDF</span>
                </button>
                <button
                  onClick={() => {
                    const lockedSelected = filteredTx.filter(tx => selectedTxIds.includes(tx.id) && findActiveBillForTx(tx, sentBills));
                    if (lockedSelected.length > 0 && !isOwner) {
                      showToast?.('This entry is locked in a sent bill. Ask Owner to unlock it first.', 'error');
                      return;
                    }
                    triggerConfirm(
                      selectedTxIds.length === 1 ? "Delete Transaction" : "Delete Transactions",
                      `Are you sure you want to revert/delete ${selectedTxIds.length === 1 ? "this transaction" : "these transactions"}? Outstanding customer balance will be adjusted!`,
                      () => {
                        onRevertTransaction(selectedTxIds);
                        setSelectedTxIds([]);
                      },
                      true
                    );
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-[11px] font-black uppercase tracking-wider rounded-lg transition-colors shadow-sm cursor-pointer"
                  title="Revert entry"
                >
                  <Trash2 size={12} />
                  <span>Delete</span>
                </button>
                <button
                  onClick={() => setSelectedTxIds([])}
                  className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )
        )}

        {statementFormat === 'traditional' ? (
          <div className="p-6 bg-[#fcfbf7] dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-serif space-y-6">
            {/* Traditional Card Header */}
            <div className="border-4 border-[#0B5F30] dark:border-emerald-700 rounded-3xl p-6 text-center relative bg-[#fcfbf7] dark:bg-slate-900 shadow-sm">
              <div className="absolute left-6 top-6 hidden sm:flex items-center justify-center">
                <div className="w-14 h-14 rounded-full border-2 border-[#0B5F30] dark:border-emerald-500 flex items-center justify-center text-[#0B5F30] dark:text-emerald-400 font-serif font-black italic text-2xl">
                  K
                </div>
              </div>
              <div className="absolute right-6 top-6 text-right font-sans text-xs font-bold text-[#0B5F30] dark:text-emerald-400 hidden sm:block">
                <div>Cell : 91719 32090</div>
                <div>89730 61903</div>
              </div>

              <div className="sm:py-1">
                <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-wider text-[#0B5F30] dark:text-emerald-400 font-serif">
                  KATHIR RIB CUTTING
                </h2>
                <p className="text-xs sm:text-sm font-mono font-bold text-[#0B5F30]/80 dark:text-emerald-400/80 mt-1">
                  60 Feet Road West, Velliangkadu, Tirupur - 641 604.
                </p>
                <div className="mt-2 pt-2 border-t border-dashed border-[#0B5F30]/30 text-[10px] uppercase tracking-widest font-sans font-bold text-[#0B5F30]/70 dark:text-emerald-400/70">
                  Traditional Printed Ledger Statement Card
                </div>
              </div>
            </div>

            {/* Client Info Banner */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 bg-emerald-950/5 dark:bg-slate-900 rounded-2xl border border-emerald-800/20 dark:border-slate-800 gap-3 font-sans">
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-widest block">CLIENT ACCOUNT STATEMENT</span>
                <span className="text-xl font-black uppercase text-slate-900 dark:text-slate-100">{customer.name}</span>
                {customer.phone && <span className="text-xs font-mono text-slate-500 block">Ph: {customer.phone}</span>}
              </div>
              <div className="text-left sm:text-right font-mono">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-widest block">NET LEDGER OUTSTANDING</span>
                <span className={`text-2xl font-black ${customer.balance > (customer.creditLimit || 20000) ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                  ₹{customer.balance.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Traditional Cutting Roll Cards Grid */}
            <div className="space-y-3 font-sans">
              <div className="flex items-center justify-between border-b border-dashed border-emerald-800/20 dark:border-slate-800 pb-2">
                <h3 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <Scissors size={15} className="text-emerald-700 dark:text-emerald-400" />
                  <span>Cutting Entries Grid ({filteredTx.filter(t => t.type === 'cutting').length} Jobs Logged)</span>
                </h3>
                <span className="text-xs text-slate-500 font-mono font-bold">
                  Total Weight: {filteredTx.filter(t => t.type === 'cutting').reduce((acc, t) => acc + (t.weight || 0), 0).toFixed(2)} kg
                </span>
              </div>

              {filteredTx.filter(t => t.type === 'cutting').length === 0 ? (
                <div className="p-8 text-center text-slate-400 italic text-xs bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                  No cutting entries logged under the selected date filter.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {filteredTx.filter(t => t.type === 'cutting').flatMap((tx, txIdx) => {
                    const d = getTxDateObj(tx);
                    const dateStr = `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`;

                    if (tx.batchItems && tx.batchItems.length > 0) {
                      return tx.batchItems.map((item, sidx) => {
                        const isItemPaid = isBatchItemPaid(item, tx);
                        return (
                          <div 
                            key={`${tx.id}-${sidx}`}
                            className={`border-2 rounded-2xl p-3 text-center flex flex-col justify-between h-28 shadow-sm relative transition-all group ${
                              isItemPaid
                                ? 'border-emerald-500/70 border-l-4 border-l-emerald-600 bg-emerald-50/85 dark:bg-emerald-950/35 hover:border-emerald-600'
                                : 'border-emerald-700/30 dark:border-emerald-800/60 bg-white dark:bg-slate-900 hover:border-emerald-600'
                            }`}
                          >
                            <span className="absolute top-1.5 left-2 font-mono text-[9px] text-emerald-700/60 dark:text-emerald-400/60 font-bold">
                              #{sidx + 1}
                            </span>
                            {isItemPaid && (
                              <span className={`absolute top-1.5 right-1.5 ${PAID_CHIP_CLASS}`}>
                                PAID
                              </span>
                            )}
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1">
                              {dateStr} <span className="text-[9px] text-slate-400 font-normal">(R{sidx + 1})</span>
                            </div>
                            <div className="border-t border-dashed border-emerald-800/20 my-1"></div>
                            <div className="text-lg font-black text-slate-900 dark:text-slate-100 font-mono leading-none">
                              {item.weight ? item.weight.toFixed(1) : '0.0'}<span className="text-xs font-medium text-slate-500">kg</span>
                            </div>
                            <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 font-mono">
                              ₹{item.rate || tx.rate || 0}/kg
                            </div>
                            <div className="border-t border-dashed border-emerald-800/20 my-1"></div>
                            <div className="text-[10px] italic text-slate-500 truncate" title={item.measurement || tx.specification || tx.fabricType}>
                              {item.measurement || tx.specification || tx.fabricType}
                            </div>
                          </div>
                        );
                      });
                    } else {
                      const isTxPaid = isEntryPaid(tx);
                      return [(
                        <div 
                          key={tx.id}
                          className={`border-2 rounded-2xl p-3 text-center flex flex-col justify-between h-28 shadow-sm relative transition-all group ${
                            isTxPaid
                              ? 'border-emerald-500/70 border-l-4 border-l-emerald-600 bg-emerald-50/85 dark:bg-emerald-950/35 hover:border-emerald-600'
                              : 'border-emerald-700/30 dark:border-emerald-800/60 bg-white dark:bg-slate-900 hover:border-emerald-600'
                          }`}
                        >
                          <span className="absolute top-1.5 left-2 font-mono text-[9px] text-emerald-700/60 dark:text-emerald-400/60 font-bold">
                            #{txIdx + 1}
                          </span>
                          {isTxPaid && (
                            <span className={`absolute top-1.5 right-1.5 ${PAID_CHIP_CLASS}`}>
                              PAID
                            </span>
                          )}
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1">
                            {dateStr}
                          </div>
                          <div className="border-t border-dashed border-emerald-800/20 my-1"></div>
                          <div className="text-lg font-black text-slate-900 dark:text-slate-100 font-mono leading-none">
                            {tx.weight ? tx.weight.toFixed(1) : '0.0'}<span className="text-xs font-medium text-slate-500">kg</span>
                          </div>
                          <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 font-mono">
                            ₹{tx.rate || 0}/kg
                          </div>
                          <div className="border-t border-dashed border-emerald-800/20 my-1"></div>
                          <div className="text-[10px] italic text-slate-500 truncate" title={tx.specification || tx.fabricType}>
                            {tx.specification || tx.fabricType}
                          </div>
                        </div>
                      )];
                    }
                  })}
                </div>
              )}
            </div>

            {/* Payments & Totals Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-dashed border-emerald-800/20 dark:border-slate-800 font-sans">
              {/* Payments Received List */}
              <div className="bg-emerald-50/50 dark:bg-emerald-950/20 rounded-2xl p-4 border border-emerald-200 dark:border-emerald-900">
                <h4 className="text-xs font-black text-emerald-900 dark:text-emerald-300 uppercase tracking-wider flex items-center gap-2 mb-3">
                  <Receipt size={14} />
                  <span>Payments Received ({filteredTx.filter(t => t.type === 'payment').length})</span>
                </h4>
                {filteredTx.filter(t => t.type === 'payment').length === 0 ? (
                  <div className="text-xs text-slate-400 italic py-3 text-center">No payment entries in selected date filter.</div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {filteredTx.filter(t => t.type === 'payment').map(tx => (
                      <div key={tx.id} className="flex justify-between items-center text-xs p-2 bg-white dark:bg-slate-900 rounded-xl border border-emerald-100 dark:border-emerald-900/50">
                        <div>
                          <div className="font-bold text-emerald-800 dark:text-emerald-300">
                            {new Date(tx.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">{tx.note || 'Cash/UPI Collection'}</div>
                        </div>
                        <div className="font-mono font-black text-emerald-700 dark:text-emerald-400 text-sm">
                          -₹{Math.abs(tx.amount).toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Statement Total Summary Box */}
              <div className="bg-white dark:bg-slate-900 border-2 border-emerald-800/40 dark:border-emerald-800 rounded-2xl p-5 space-y-2.5 font-mono shadow-sm">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Total Fabric Cut Weight:</span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {filteredTx.filter(t => t.type === 'cutting').reduce((acc, t) => acc + (t.weight || 0), 0).toFixed(2)} kg
                  </strong>
                </div>
                {billingDraft && billingDraft.oldBalance !== 0 && (
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Old Balance:</span>
                    <strong className={billingDraft.oldBalance < 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'}>
                      {billingDraft.oldBalance < 0 ? '-₹' : '₹'}{Math.abs(billingDraft.oldBalance).toLocaleString('en-IN')}
                    </strong>
                  </div>
                )}
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Current Bill Cutting Charges:</span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    ₹{filteredTx.filter(t => t.type === 'cutting').reduce((acc, t) => acc + t.amount, 0).toLocaleString('en-IN')}
                  </strong>
                </div>
                <div className="flex justify-between text-xs text-emerald-700 dark:text-emerald-400">
                  <span>Less Payments Received:</span>
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    -₹{filteredTx.filter(t => t.type === 'payment').reduce((acc, t) => acc + Math.abs(t.amount), 0).toLocaleString('en-IN')}
                  </strong>
                </div>
                <div className="pt-2 border-t-2 border-emerald-900 dark:border-emerald-700 flex justify-between text-base font-black text-slate-900 dark:text-slate-100 border-b-2 pb-2">
                  <span>TOTAL PAYABLE:</span>
                  <span className="text-indigo-700 dark:text-indigo-400">
                    {customer.balance < 0 ? '-₹' : '₹'}{Math.abs(customer.balance).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 font-sans">
              <button
                onClick={handlePrint}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <Printer size={14} />
                <span>Print Traditional Statement Card</span>
              </button>
              <button
                onClick={shareWhatsApp}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <Share2 size={14} />
                <span>Share WhatsApp Summary</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px] text-xs">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-900 border-b-2 border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider select-none">
                  <th className="p-3.5 pl-5 w-10 text-center border-r border-slate-200/50 dark:border-slate-800">
                    <input
                      type="checkbox"
                      checked={filteredTx.length > 0 && filteredTx.every(tx => selectedTxIds.includes(tx.id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedTxIds(filteredTx.map(tx => tx.id));
                        } else {
                          setSelectedTxIds([]);
                        }
                      }}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                    />
                  </th>
                  <th className="p-3.5 w-12 text-center border-r border-slate-200/50 dark:border-slate-800">#</th>
                  <th 
                    onClick={() => toggleSort('createdAt')}
                    className="p-3.5 border-r border-slate-200/50 dark:border-slate-800 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      <span>Date & Time</span>
                      {sortKey === 'createdAt' ? (
                        sortDir === 'asc' ? <ArrowUp size={12} className="text-indigo-600 dark:text-indigo-400" /> : <ArrowDown size={12} className="text-indigo-600 dark:text-indigo-400" />
                      ) : <ArrowUpDown size={11} className="text-slate-400 opacity-60" />}
                    </div>
                  </th>
                  <th 
                    onClick={() => toggleSort('type')}
                    className="p-3.5 border-r border-slate-200/50 dark:border-slate-800 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      <span>Entry Type</span>
                      {sortKey === 'type' ? (
                        sortDir === 'asc' ? <ArrowUp size={12} className="text-indigo-600 dark:text-indigo-400" /> : <ArrowDown size={12} className="text-indigo-600 dark:text-indigo-400" />
                      ) : <ArrowUpDown size={11} className="text-slate-400 opacity-60" />}
                    </div>
                  </th>
                  <th 
                    onClick={() => toggleSort('weight')}
                    className="p-3.5 border-r border-slate-200/50 dark:border-slate-800 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      <span>Description & Fabric Specs / Weight</span>
                      {sortKey === 'weight' ? (
                        sortDir === 'asc' ? <ArrowUp size={12} className="text-indigo-600 dark:text-indigo-400" /> : <ArrowDown size={12} className="text-indigo-600 dark:text-indigo-400" />
                      ) : <ArrowUpDown size={11} className="text-slate-400 opacity-60" />}
                    </div>
                  </th>
                  <th 
                    onClick={() => toggleSort('amount')}
                    className="p-3.5 text-right border-r border-slate-200/50 dark:border-slate-800 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Debit (Invoiced)</span>
                      {sortKey === 'amount' ? (
                        sortDir === 'asc' ? <ArrowUp size={12} className="text-indigo-600 dark:text-indigo-400" /> : <ArrowDown size={12} className="text-indigo-600 dark:text-indigo-400" />
                      ) : <ArrowUpDown size={11} className="text-slate-400 opacity-60" />}
                    </div>
                  </th>
                  <th 
                    onClick={() => toggleSort('amount')}
                    className="p-3.5 text-right border-r border-slate-200/50 dark:border-slate-800 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Credit (Paid)</span>
                      {sortKey === 'amount' ? (
                        sortDir === 'asc' ? <ArrowUp size={12} className="text-indigo-600 dark:text-indigo-400" /> : <ArrowDown size={12} className="text-indigo-600 dark:text-indigo-400" />
                      ) : <ArrowUpDown size={11} className="text-slate-400 opacity-60" />}
                    </div>
                  </th>
                  <th className="p-3.5 text-center pr-6">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/80 font-medium">
                {filteredTx.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-12 text-center text-slate-400 italic">
                      <div className="flex flex-col items-center gap-2 justify-center">
                        <AlertCircle size={24} className="text-slate-300 animate-pulse" />
                        <span>No ledger transactions logged under selected date range or filter.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredTx.map((tx, idx) => {
                    const txDate = getTxDateObj(tx);
                    const dateStr = txDate.toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    });
                    const timeStr = txDate.toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit'
                    });

                    const isCutting = tx.type === 'cutting';
                    const isSelected = selectedTxIds.includes(tx.id);
                    const isTxPaid = isCutting && isEntryPaid(tx);

                    return (
                      <tr 
                        key={tx.id} 
                        className={`transition-colors ${
                          isSelected 
                            ? 'bg-indigo-500/15 dark:bg-indigo-950/40' 
                            : isTxPaid
                              ? `${PAID_SURFACE_CLASS} hover:bg-emerald-100/70 dark:hover:bg-emerald-950/45`
                              : idx % 2 === 0
                                ? 'bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                : 'bg-slate-50/60 dark:bg-slate-900/30 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <td className="p-3.5 pl-5 text-center border-r border-slate-200/50 dark:border-slate-800">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedTxIds(prev => [...prev, tx.id]);
                              } else {
                                setSelectedTxIds(prev => prev.filter(id => id !== tx.id));
                              }
                            }}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                          />
                        </td>
                        <td className="p-3.5 font-mono text-[11px] text-slate-400 font-bold text-center border-r border-slate-200/50 dark:border-slate-800">
                          {idx + 1}
                        </td>
                        <td className="p-3.5 border-r border-slate-200/50 dark:border-slate-800">
                          <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <Calendar size={12} className="text-slate-400 shrink-0" />
                            <span>{dateStr}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">{timeStr} • By {tx.recordedBy}</div>
                        </td>
                        <td className="p-3.5 border-r border-slate-200/50 dark:border-slate-800">
                          <div className="flex flex-col items-start gap-1">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${isCutting ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800' : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'}`}>
                              {isCutting ? <Scissors size={10} /> : <Receipt size={10} />}
                              {isCutting ? 'Cutting' : 'Payment'}
                            </span>
                            {(() => {
                              const lockedBill = findActiveBillForTx(tx, sentBills);
                              if (lockedBill) {
                                return (
                                  <span
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                                    title={`Locked in bill ${lockedBill.billNo}`}
                                  >
                                    <Lock size={8} />
                                    {lockedBill.billNo}
                                  </span>
                                );
                              }
                              return printedTxIds.includes(tx.id) ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
                                  Printed
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                                  Draft
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="p-3.5 border-r border-slate-200/50 dark:border-slate-800">
                          {isCutting ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-black text-slate-800 dark:text-slate-100 uppercase tracking-tight">{tx.fabricType}</span>
                                {tx.tag && (
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-tight ${tx.tag === 'Urgent' ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/50'}`}>
                                    {tx.tag}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                {tx.weight?.toFixed(2)} kg @ ₹{tx.rate}/kg
                              </div>
                              {tx.specification && (
                                <div className="text-[11px] text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/50 rounded-md px-2 py-0.5 inline-block font-bold">
                                  Spec: {tx.specification}
                                </div>
                              )}
                              {tx.batchWeights && (
                                <div className="text-[10px] text-slate-400 font-mono">
                                  Rolls entered: <span className="font-bold bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-slate-600 dark:text-slate-300">{tx.batchWeights}</span>
                                </div>
                              )}
                              {tx.note && <div className="text-xs text-slate-400 italic mt-0.5">"{tx.note}"</div>}
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <div className="font-black text-slate-800 dark:text-slate-100">Received Payment</div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">{tx.note || 'Cash/UPI payment'}</div>
                            </div>
                          )}
                        </td>
                        <td className="p-3.5 text-right font-mono font-black text-sm border-r border-slate-200/50 dark:border-slate-800 text-slate-800 dark:text-slate-100">
                          {isCutting ? (
                            <span className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              <span>₹{tx.amount.toLocaleString('en-IN')}</span>
                              {isTxPaid && <span className={PAID_CHIP_CLASS}>PAID</span>}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="p-3.5 text-right font-mono font-black text-sm border-r border-slate-200/50 dark:border-slate-800 text-emerald-600 dark:text-emerald-400">
                          {!isCutting ? `₹${Math.abs(tx.amount).toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td className="p-3.5 text-center pr-6 font-mono text-xs">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => {
                                const lockedBill = findActiveBillForTx(tx, sentBills);
                                if (lockedBill && !isOwner) {
                                  showToast?.(`Entry is locked in ${lockedBill.billNo}. Ask Owner to unlock the bill before editing.`, 'error');
                                  return;
                                }
                                onEditTransaction?.(tx);
                              }}
                              className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
                              title="Edit Transaction"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              onClick={() => {
                                onQuickPrint?.(tx);
                                if (onMarkAsPrinted) onMarkAsPrinted(tx.id);
                              }}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
                              title="Quick Print Slip"
                            >
                              <Printer size={14} />
                            </button>
                            <button
                              onClick={() => {
                                onDownloadHTML?.(tx);
                                if (onMarkAsPrinted) onMarkAsPrinted(tx.id);
                              }}
                              className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
                              title="Download Slip PDF"
                            >
                              <DownloadCloud size={14} />
                            </button>
                            <button
                              onClick={() => {
                                const lockedBill = findActiveBillForTx(tx, sentBills);
                                if (lockedBill && !isOwner) {
                                  showToast?.(`Entry is locked in ${lockedBill.billNo}. Ask Owner to unlock the bill before deleting.`, 'error');
                                  return;
                                }
                                triggerConfirm(
                                  "Delete Transaction",
                                  lockedBill
                                    ? `This entry is locked in ${lockedBill.billNo}. Delete anyway and adjust customer balance?`
                                    : "Are you sure you want to revert/delete this ledger transaction? This will readjust the customer outstanding balance!",
                                  () => {
                                    onRevertTransaction(tx.id);
                                  },
                                  true
                                );
                              }}
                              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-all cursor-pointer"
                              title="Delete/Revert Ledger Entry"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredTx.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 text-xs font-black text-slate-800 dark:text-slate-100">
                    <td className="p-3.5 border-r border-slate-200/50 dark:border-slate-800"></td>
                    <td className="p-3.5 text-center font-mono border-r border-slate-200/50 dark:border-slate-800">{filteredTx.length}</td>
                    <td className="p-3.5 uppercase tracking-wider border-r border-slate-200/50 dark:border-slate-800" colSpan={3}>
                      LEDGER TOTALS ({filteredTx.length} ENTRIES)
                    </td>
                    <td className="p-3.5 text-right font-mono text-slate-900 dark:text-slate-100 text-sm border-r border-slate-200/50 dark:border-slate-800">
                      ₹{filteredTx.filter(t => t.type === 'cutting').reduce((acc, t) => acc + t.amount, 0).toLocaleString('en-IN')}
                    </td>
                    <td className="p-3.5 text-right font-mono text-emerald-600 dark:text-emerald-400 text-sm border-r border-slate-200/50 dark:border-slate-800">
                      ₹{filteredTx.filter(t => t.type === 'payment').reduce((acc, t) => acc + Math.abs(t.amount), 0).toLocaleString('en-IN')}
                    </td>
                    <td className="p-3.5 pr-6 text-center text-[10px] text-slate-500 font-mono uppercase">
                      NET STATEMENT
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* --- BULK PRINT OVERLAY & STYLE SHEET INJECTOR --- */}
      {bulkPrintingTxs && (
        <>
          <style dangerouslySetInnerHTML={{__html: `
            @media print {
              body * {
                visibility: hidden !important;
              }
              #print-bulk-section, #print-bulk-section * {
                visibility: visible !important;
              }
              #print-bulk-section {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                background: white !important;
                color: black !important;
                padding: 10px !important;
              }
            }
          `}} />
          
          <div id="print-bulk-section" className="hidden print:block bg-white text-slate-900 font-mono text-xs leading-relaxed p-4">
            <div className="text-center space-y-1 border-b border-dashed border-slate-400 pb-3 mb-3">
              <h1 className="text-lg font-black tracking-tight uppercase">KATHIR RIB CUTTING</h1>
              <p className="text-[9px] font-sans font-semibold">60 Feet Road West, Velliangkadu, Tirupur - 641 604.</p>
              <p className="text-[9px] font-mono font-bold text-slate-700">Cell: 91719 32090, 89730 61903</p>
              <p className="text-[9px] font-sans text-slate-500 uppercase tracking-widest mt-1">Bulk Selected Client Statement</p>
            </div>
            
            <div className="space-y-1 border-b border-dashed border-slate-400 pb-2 mb-3 text-[11px]">
              <div><span className="text-slate-500">CLIENT  :</span> <strong className="uppercase">{customer.name}</strong></div>
              <div><span className="text-slate-500">PHONE   :</span> {customer.phone}</div>
              <div><span className="text-slate-500">DATE    :</span> {new Date().toLocaleString('en-IN')}</div>
              <div><span className="text-slate-500">ENTRIES :</span> {bulkPrintingTxs.length} Selected Records</div>
            </div>

            <div className="space-y-3 mb-4">
              <div className="border-b pb-1 flex justify-between font-black text-slate-800 text-[10px]">
                <span className="w-1/4">DATE / TYPE</span>
                <span className="w-2/4">DETAILS</span>
                <span className="w-1/4 text-right">AMOUNT</span>
              </div>
              
              {bulkPrintingTxs.map(tx => {
                const txDate = new Date(tx.createdAt).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short'
                });
                return (
                  <div key={tx.id} className="border-b border-slate-100 pb-1.5 flex justify-between items-start text-[10px]">
                    <span className="w-1/4 font-bold text-slate-700">
                      {txDate}
                      <span className="block text-[8px] text-slate-400 uppercase tracking-tight">{tx.type}</span>
                    </span>
                    <span className="w-2/4 pl-1">
                      {tx.type === 'cutting' ? (
                        <div>
                          <strong className="uppercase font-sans text-[10px] text-slate-900">{tx.fabricType}</strong>
                          <div className="text-[9px] text-slate-500">
                            {tx.weight?.toFixed(2)}kg @ ₹{tx.rate}/kg
                          </div>
                          {tx.specification && <div className="text-[9px] text-indigo-600">Spec: {tx.specification}</div>}
                        </div>
                      ) : (
                        <div>
                          <strong>Payment Received</strong>
                          <div className="text-[9px] text-slate-500">{tx.note || 'Cash/UPI'}</div>
                        </div>
                      )}
                    </span>
                    <span className="w-1/4 text-right font-bold text-[11px] text-slate-950">
                      {tx.type === 'cutting' 
                        ? `₹${tx.amount.toLocaleString('en-IN')}` 
                        : `-₹${Math.abs(tx.amount).toLocaleString('en-IN')}`
                      }
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Summary calculation for bulk items */}
            <div className="bg-slate-50 p-2.5 rounded-lg space-y-1 mb-4 text-[10px]">
              <div className="flex justify-between font-bold text-slate-700">
                <span>Selected Cuttings:</span>
                <span>₹{bulkPrintingTxs.filter(t => t.type === 'cutting').reduce((sum, t) => sum + t.amount, 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-bold text-green-700">
                <span>Selected Payments:</span>
                <span>-₹{Math.abs(bulkPrintingTxs.filter(t => t.type === 'payment').reduce((sum, t) => sum + t.amount, 0)).toLocaleString('en-IN')}</span>
              </div>
              <div className="border-t border-slate-200 my-1 pt-1 flex justify-between font-black text-slate-900 text-[11px]">
                <span>Net Selected Flow:</span>
                <span>
                  {(() => {
                    const cutSum = bulkPrintingTxs.filter(t => t.type === 'cutting').reduce((sum, t) => sum + t.amount, 0);
                    const paySum = bulkPrintingTxs.filter(t => t.type === 'payment').reduce((sum, t) => sum + t.amount, 0);
                    const net = cutSum - Math.abs(paySum);
                    return `${net >= 0 ? '₹' : '-₹'}${Math.abs(net).toLocaleString('en-IN')}`;
                  })()}
                </span>
              </div>
            </div>

            <div className="border-t border-dashed border-slate-400 pt-2 text-center text-[10px] text-slate-400">
              <p>Thank you for doing business with Kathir!</p>
              <p className="mt-0.5 font-sans text-[9px]">Continuous Ledger Record Sheet</p>
            </div>
          </div>
        </>
      )}

      <QuickConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        isDelete={confirmState.isDelete}
        confirmText="Confirm"
      />

      <WhatsAppShareModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => {
          setIsWhatsAppModalOpen(false);
          setWhatsAppOverrideText(undefined);
          setWhatsAppIsDuplicate(false);
        }}
        customer={customer}
        type="statement"
        transactions={filteredTx}
        customHeader="KATHIR RIB CUTTING - STATEMENT OF ACCOUNT"
        customFooter="Thank you for doing business with Kathir Rib Cutting."
        overrideText={whatsAppOverrideText}
        billingInfo={
          !whatsAppOverrideText && billingDraft
            ? {
                billNo: whatsAppIsDuplicate ? billingDraft.overlappingBills[0]?.billNo : nextBillNo,
                periodLabel: formatBillPeriod(billingDraft.effectiveStartDate, billingDraft.effectiveEndDate),
                oldBalance: billingDraft.oldBalance,
                currentCharges: billingDraft.currentCharges,
                paymentsReceived: billingDraft.paymentsReceived,
                totalPayable: billingDraft.totalPayable,
                isDuplicate: whatsAppIsDuplicate,
              }
            : undefined
        }
        onAfterSend={() => {
          if (!whatsAppOverrideText && !whatsAppIsDuplicate && billingDraft && billingDraft.draftCuttingTxs.length > 0 && onCreateSentBill) {
            setIsMarkSentOpen(true);
          }
        }}
      />

      {billingDraft && customer && (
        <MarkBillSentModal
          isOpen={isMarkSentOpen}
          onClose={() => setIsMarkSentOpen(false)}
          onConfirm={handleConfirmMarkSent}
          customerName={customer.name}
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
          isOpen={duplicateWarningAction !== null}
          onClose={() => setDuplicateWarningAction(null)}
          overlappingBills={billingDraft.overlappingBills}
          billedCountInRange={billingDraft.billedCountInSelected}
          unbilledCountAvailable={billingDraft.allUnbilledCuttingTxs.length}
          isOwner={isOwner}
          onBillUnbilledOnly={() => {
            setDuplicateWarningAction(null);
            handleLoadUnbilledOnly();
            showToast?.('Switched to unbilled entries only with Old Balance carried forward.', 'info');
          }}
          onResendDuplicate={() => {
            const pendingAction = duplicateWarningAction;
            setDuplicateWarningAction(null);
            if (!pendingAction) return;
            requireOwnerAccess(
              'Owner PIN — Duplicate Copy',
              'Only the Owner can resend a previously sent bill as a DUPLICATE COPY.',
              () => {
                if (pendingAction === 'whatsapp') {
                  setWhatsAppOverrideText(undefined);
                  setWhatsAppIsDuplicate(true);
                  setIsWhatsAppModalOpen(true);
                } else if (pendingAction === 'image') {
                  void executeLedgerImageAction({ isDuplicate: true });
                } else {
                  void executeLedgerPdfAction(pendingAction, { isDuplicate: true });
                }
              }
            );
          }}
        />
      )}

      <ImageSharePreviewModal
        isOpen={imagePreviewState !== null}
        onClose={() => setImagePreviewState(null)}
        image={imagePreviewState?.image ?? null}
        shareTitle={imagePreviewState?.image.fileName}
        shareText={imagePreviewState?.shareText || ''}
        customerPhone={customer?.phone}
        customerName={customer?.name}
        isDuplicate={Boolean(imagePreviewState?.isDuplicate)}
        onAfterShare={() => {
          if (
            imagePreviewState &&
            !imagePreviewState.isDuplicate &&
            !imagePreviewState.targetBill &&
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
        onClose={() => setOwnerPinModal(prev => ({ ...prev, isOpen: false }))}
        onVerified={ownerPinModal.onVerified}
        title={ownerPinModal.title}
        description={ownerPinModal.description}
        ownerPasscode={ownerPasscode}
      />
    </div>
  );
}
