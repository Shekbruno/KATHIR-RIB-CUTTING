import React, { useState, useMemo } from 'react';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Camera, 
  Printer, 
  Share2, 
  Plus, 
  Scissors, 
  DollarSign, 
  User, 
  FileText, 
  Search, 
  TrendingUp, 
  CheckCircle2, 
  Clock, 
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Edit2,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  DownloadCloud,
  Loader2,
  MoreVertical
} from 'lucide-react';
import { Transaction, Customer, FabricRates } from '../types';
import DayJournalScanPreviewModal, { ParsedJournalEntry } from './DayJournalScanPreviewModal';
import { isEntryPaid, PAID_CHIP_CLASS, PAID_SURFACE_CLASS } from '../lib/paidStatus';
import {
  buildDailySummaryHtmlDocument,
  generateDailySummaryPdf,
  shareOrDownloadPdf,
  triggerBlobDownload,
  ShowToastFn,
} from '../lib/pdfGenerator';

interface DailyJournalTabProps {
  transactions: Transaction[];
  customers: Customer[];
  rates: FabricRates;
  theme: 'light' | 'dark';
  styles: any;
  onSelectCustomer: (customer: Customer) => void;
  onAddTransaction: (tx: Transaction) => void;
  onAddCustomer: (name: string, phone?: string) => Customer;
  onDeleteTransaction: (txId: string) => void;
  showToast: ShowToastFn;
  isOwnerUnlocked: boolean;
  currentOperator: string;
}

export default function DailyJournalTab({
  transactions,
  customers,
  rates,
  theme,
  styles,
  onSelectCustomer,
  onAddTransaction,
  onAddCustomer,
  onDeleteTransaction,
  showToast,
  isOwnerUnlocked,
  currentOperator
}: DailyJournalTabProps) {
  // --- CUSTOM DATE SELECTION STATE ---
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    // Default to current local date YYYY-MM-DD
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  const [searchFilter, setSearchFilter] = useState('');
  const [journalSortKey, setJournalSortKey] = useState<'name' | 'weight' | 'cuttingCharges' | 'payments' | 'time'>('time');
  const [journalSortDir, setJournalSortDir] = useState<'asc' | 'desc'>('desc');
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState<null | 'download' | 'share'>(null);
  const [showAdvancedMenu, setShowAdvancedMenu] = useState(false);

  // Date Navigation Helpers
  const handleDateChange = (daysOffset: number) => {
    const current = new Date(selectedDate);
    current.setDate(current.getDate() + daysOffset);
    const year = current.getFullYear();
    const month = String(current.getMonth() + 1).padStart(2, '0');
    const day = String(current.getDate()).padStart(2, '0');
    setSelectedDate(`${year}-${month}-${day}`);
  };

  const handleSetToday = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    setSelectedDate(`${year}-${month}-${day}`);
  };

  // Filter transactions for selected date
  const dayTransactions = useMemo(() => {
    return transactions.filter(t => {
      const dateVal = t.date || t.createdAt;
      if (!dateVal) return false;
      const tDateStr = dateVal.split('T')[0];
      return tDateStr === selectedDate;
    });
  }, [transactions, selectedDate]);

  // Group day transactions by Customer
  const groupedByCustomer = useMemo(() => {
    const map = new Map<string, {
      customerName: string;
      customerPhone: string;
      customerObj?: Customer;
      cuttings: Transaction[];
      payments: Transaction[];
      totalWeight: number;
      totalRolls: number;
      totalCuttingCharges: number;
      totalPaymentReceived: number;
    }>();

    dayTransactions.forEach(tx => {
      const custId = tx.customerId || 'WALK_IN';
      const custObj = customers.find(c => c.id === custId);
      const custName = tx.customerName || custObj?.name || 'Walk-in / Cash';
      const custPhone = custObj?.phone || '';

      if (!map.has(custId)) {
        map.set(custId, {
          customerName: custName,
          customerPhone: custPhone,
          customerObj: custObj,
          cuttings: [],
          payments: [],
          totalWeight: 0,
          totalRolls: 0,
          totalCuttingCharges: 0,
          totalPaymentReceived: 0
        });
      }

      const item = map.get(custId)!;
      if (tx.type === 'cutting') {
        item.cuttings.push(tx);
        item.totalWeight += tx.weight || 0;
        item.totalRolls += tx.rollCount || 1;
        item.totalCuttingCharges += tx.amount || 0;
      } else {
        item.payments.push(tx);
        item.totalPaymentReceived += tx.amount || 0;
      }
    });

    let list = Array.from(map.values());

    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase().trim();
      list = list.filter(item => 
        item.customerName.toLowerCase().includes(q) || 
        item.customerPhone.includes(q)
      );
    }

    return list.sort((a, b) => {
      let result = 0;
      if (journalSortKey === 'name') {
        result = a.customerName.localeCompare(b.customerName);
      } else if (journalSortKey === 'weight') {
        result = a.totalWeight - b.totalWeight;
      } else if (journalSortKey === 'cuttingCharges') {
        result = a.totalCuttingCharges - b.totalCuttingCharges;
      } else if (journalSortKey === 'payments') {
        result = a.totalPaymentReceived - b.totalPaymentReceived;
      } else if (journalSortKey === 'time') {
        const getLatestTime = (item: typeof a) => {
          const all = [...item.cuttings, ...item.payments];
          if (all.length === 0) return 0;
          return Math.max(...all.map(tx => new Date(tx.createdAt || tx.date || 0).getTime()));
        };
        result = getLatestTime(a) - getLatestTime(b);
      }
      return journalSortDir === 'asc' ? result : -result;
    });
  }, [dayTransactions, customers, searchFilter, journalSortKey, journalSortDir]);

  // Overall Day Summary Metrics
  const dayMetrics = useMemo(() => {
    let totalWeight = 0;
    let totalRolls = 0;
    let totalCuttingBilled = 0;
    let totalCashReceived = 0;

    dayTransactions.forEach(t => {
      if (t.type === 'cutting') {
        totalWeight += t.weight || 0;
        totalRolls += t.rollCount || 1;
        totalCuttingBilled += t.amount || 0;
      } else {
        totalCashReceived += t.amount || 0;
      }
    });

    return {
      totalWeight,
      totalRolls,
      totalCuttingBilled,
      totalCashReceived,
      activeClientsCount: groupedByCustomer.length,
      netDayBalanceChange: totalCuttingBilled - totalCashReceived
    };
  }, [dayTransactions, groupedByCustomer]);

  // Formatted Date Label (e.g. Wednesday, 12 August 2026)
  const formattedDateLabel = useMemo(() => {
    try {
      const d = new Date(selectedDate + 'T00:00:00');
      return d.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    } catch {
      return selectedDate;
    }
  }, [selectedDate]);

  const buildDailySummaryPayload = () => ({
    selectedDate,
    formattedDate: formattedDateLabel,
    totalWeight: dayMetrics.totalWeight,
    totalRolls: dayMetrics.totalRolls,
    totalBilled: dayMetrics.totalCuttingBilled,
    totalCash: dayMetrics.totalCashReceived,
    activeClients: dayMetrics.activeClientsCount,
    clientSummaries: groupedByCustomer.map((g) => ({
      customerId: g.customerObj?.id || g.customerName,
      customerName: g.customerName,
      totalWeight: g.totalWeight,
      totalRolls: g.totalRolls,
      cuttingAmount: g.totalCuttingCharges,
      paymentAmount: g.totalPaymentReceived,
      txs: [...g.cuttings, ...g.payments].sort(
        (a, b) => new Date(a.createdAt || a.date || 0).getTime() - new Date(b.createdAt || b.date || 0).getTime()
      ),
    })),
  });

  const handleDownloadDailyPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy('download');
    try {
      const { blob, fileName } = await generateDailySummaryPdf(buildDailySummaryPayload());
      triggerBlobDownload(blob, fileName);
      showToast(`Daily Summary PDF downloaded: ${fileName}`, 'success');
    } catch (err: any) {
      console.error('Daily summary PDF download error:', err);
      const detail = err?.message ? ` (${err.message})` : '';
      showToast(`Failed to generate Daily Summary PDF${detail}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void handleDownloadDailyPdf();
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const handleShareDailyPdf = async () => {
    if (pdfBusy) return;
    setPdfBusy('share');
    try {
      const { blob, fileName } = await generateDailySummaryPdf(buildDailySummaryPayload());
      const shareText = `Daily summary from Kathir Rib Cutting - ${formattedDateLabel}`;
      const result = await shareOrDownloadPdf(blob, fileName, {
        shareTitle: fileName,
        shareText,
      });
      if (result.mode === 'shared') {
        showToast('Daily Summary PDF ready to share!', 'success');
      } else if (result.mode === 'downloaded') {
        showToast('PDF saved. Attach it in WhatsApp.', 'info');
      }
    } catch (err: any) {
      console.error('Daily summary PDF share error:', err);
      const detail = err?.message ? ` (${err.message})` : '';
      showToast(`Failed to share Daily Summary PDF${detail}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void handleShareDailyPdf();
        },
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const handleDownloadDailyHtml = () => {
    setShowAdvancedMenu(false);
    const html = buildDailySummaryHtmlDocument(buildDailySummaryPayload());
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, `Kathir_Daily_Summary_${selectedDate}.html`);
    showToast('Daily summary HTML (advanced) downloaded.', 'info');
  };

  // Confirm Save AI Scanned Journal Entries
  const handleConfirmScanSave = (data: {
    journalDate: string;
    entries: ParsedJournalEntry[];
    newClientsToCreate: string[];
  }) => {
    setIsScanModalOpen(false);

    // 1. Create new clients first
    const clientMap = new Map<string, Customer>();
    customers.forEach(c => clientMap.set(c.name.toLowerCase().trim(), c));

    data.newClientsToCreate.forEach(name => {
      const clean = name.trim();
      if (clean && !clientMap.has(clean.toLowerCase())) {
        const created = onAddCustomer(clean);
        clientMap.set(clean.toLowerCase(), created);
      }
    });

    // 2. Add transactions for each verified entry
    let addedCount = 0;
    const nowIso = new Date().toISOString();

    data.entries.forEach(entry => {
      let matchedCustId = entry.matchedCustomerId;
      let matchedCustName = entry.clientName;

      if (matchedCustId === 'NEW') {
        const found = clientMap.get(entry.clientName.trim().toLowerCase());
        if (found) {
          matchedCustId = found.id;
          matchedCustName = found.name;
        }
      }

      if (entry.entryType === 'Cutting') {
        const totalW = entry.weights.reduce((a, b) => a + b, 0);
        const rollCount = entry.weights.length || 1;

        const newTx: Transaction = {
          id: `tx_journal_${Date.now()}_${addedCount}`,
          customerId: matchedCustId === 'CASH_MISC' || matchedCustId === 'NEW' ? 'WALK_IN' : matchedCustId,
          customerName: matchedCustName,
          type: 'cutting',
          fabricType: entry.fabricType || 'Rib 1x1',
          weight: totalW,
          rollCount: rollCount,
          rate: entry.rate,
          amount: entry.calculatedAmount,
          specification: entry.measurement,
          note: entry.note ? `[Scanned Journal] ${entry.note}` : '[Scanned Journal]',
          tag: 'Regular',
          date: `${data.journalDate}T12:00:00.000Z`,
          createdAt: `${data.journalDate}T12:00:00.000Z`,
          recordedBy: 'Manager',
          operator: currentOperator,
          updatedAt: nowIso
        };
        onAddTransaction(newTx);
        addedCount++;
      } else {
        // Cash entry
        const newTx: Transaction = {
          id: `tx_journal_pay_${Date.now()}_${addedCount}`,
          customerId: matchedCustId === 'CASH_MISC' || matchedCustId === 'NEW' ? 'WALK_IN' : matchedCustId,
          customerName: matchedCustName,
          type: 'payment',
          paymentMethod: 'Cash',
          amount: entry.calculatedAmount,
          note: entry.note ? `[Scanned Journal Cash] ${entry.note}` : '[Scanned Journal Cash]',
          date: `${data.journalDate}T12:00:00.000Z`,
          createdAt: `${data.journalDate}T12:00:00.000Z`,
          recordedBy: 'Manager',
          operator: currentOperator,
          updatedAt: nowIso
        };
        onAddTransaction(newTx);
        addedCount++;
      }
    });

    setSelectedDate(data.journalDate);
    showToast(`Successfully imported ${addedCount} entries for Day Journal ${data.journalDate}!`, 'success');
  };

  // Share WhatsApp Day Summary
  const handleShareWhatsApp = () => {
    let msg = `*KATHIR RIB CUTTING - DAILY JOURNAL REPORT*\n`;
    msg += `📅 *Date:* ${formattedDateLabel}\n`;
    msg += `----------------------------------------\n`;
    msg += `📦 *Total Weight Cut:* ${dayMetrics.totalWeight.toFixed(2)} kg (${dayMetrics.totalRolls} rolls)\n`;
    msg += `💵 *Total Cutting Billed:* ₹${dayMetrics.totalCuttingBilled.toLocaleString('en-IN')}\n`;
    msg += `💳 *Cash Payments Received:* ₹${dayMetrics.totalCashReceived.toLocaleString('en-IN')}\n`;
    msg += `👥 *Active Clients Today:* ${dayMetrics.activeClientsCount}\n`;
    msg += `----------------------------------------\n\n`;

    msg += `*CLIENT BREAKDOWN:*\n`;
    groupedByCustomer.forEach((cust, idx) => {
      msg += `${idx + 1}. *${cust.customerName.toUpperCase()}*\n`;
      if (cust.totalWeight > 0) {
        msg += `   • Cutting: ${cust.totalWeight.toFixed(2)} kg (₹${cust.totalCuttingCharges.toLocaleString('en-IN')})\n`;
      }
      if (cust.totalPaymentReceived > 0) {
        msg += `   • Cash Recd: ₹${cust.totalPaymentReceived.toLocaleString('en-IN')}\n`;
      }
    });

    msg += `\n_Generated via Kathir Rib Ledger System_`;

    const encoded = encodeURIComponent(msg);
    window.open(`https://wa.me/?text=${encoded}`, '_blank');
  };

  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900';
  const inputBg = isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900';

  return (
    <div className="space-y-6 pb-20">
      
      {/* 1. TOP HEADER & CUSTOM DATE SELECTOR BAR */}
      <div className={`p-5 sm:p-6 rounded-3xl border shadow-xl flex flex-wrap items-center justify-between gap-4 ${cardBg}`}>
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              Day Ledger
            </span>
            <span className="text-xs font-mono font-bold text-slate-400">Custom Date View</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight mt-1">
            Daily Journal Sheet
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
            {formattedDateLabel}
          </p>
        </div>

        {/* Date Selector Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => handleDateChange(-1)}
              className="p-2 hover:bg-white dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer text-slate-600 dark:text-slate-300"
              title="Previous Day"
            >
              <ChevronLeft size={18} />
            </button>

            <input 
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent px-3 py-1 text-xs font-mono font-black outline-none cursor-pointer text-slate-900 dark:text-white"
            />

            <button
              type="button"
              onClick={() => handleDateChange(1)}
              className="p-2 hover:bg-white dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer text-slate-600 dark:text-slate-300"
              title="Next Day"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleSetToday}
            className="px-3.5 py-2.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border border-indigo-500/20"
          >
            Today
          </button>
        </div>
      </div>

      {/* 2. ACTION TOOLBAR & SUMMARY METRICS BANNER */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        
        {/* Metric 1: Total Weight */}
        <div className={`p-5 rounded-3xl border shadow-md ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Total Fabric Cut
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Scissors size={16} />
            </div>
          </div>
          <div className="text-2xl font-black font-mono mt-2 text-emerald-600 dark:text-emerald-400">
            {dayMetrics.totalWeight.toFixed(2)} <span className="text-sm font-sans font-normal text-slate-400">kg</span>
          </div>
          <p className="text-[10px] text-slate-400 font-medium mt-1">
            Across {dayMetrics.totalRolls} total fabric rolls
          </p>
        </div>

        {/* Metric 2: Total Billed */}
        <div className={`p-5 rounded-3xl border shadow-md ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Cutting Bill Amount
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <FileText size={16} />
            </div>
          </div>
          <div className="text-2xl font-black font-mono mt-2 text-indigo-600 dark:text-indigo-400">
            ₹{dayMetrics.totalCuttingBilled.toLocaleString('en-IN')}
          </div>
          <p className="text-[10px] text-slate-400 font-medium mt-1">
            Job work revenue logged
          </p>
        </div>

        {/* Metric 3: Cash Collected */}
        <div className={`p-5 rounded-3xl border shadow-md ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Cash Payments Received
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <DollarSign size={16} />
            </div>
          </div>
          <div className="text-2xl font-black font-mono mt-2 text-amber-600 dark:text-amber-400">
            ₹{dayMetrics.totalCashReceived.toLocaleString('en-IN')}
          </div>
          <p className="text-[10px] text-slate-400 font-medium mt-1">
            Ledger payments collected
          </p>
        </div>

        {/* Metric 4: Day Actions & Quick Export */}
        <div className={`p-5 rounded-3xl border shadow-md ${cardBg} flex flex-col justify-between space-y-2.5`}>
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Day Actions & Export
            </span>
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">
              Daily Summary PDF & Share
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pdfBusy !== null}
              onClick={() => void handleDownloadDailyPdf()}
              className="flex-1 py-2 px-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1 shadow-sm transition-all cursor-pointer"
            >
              {pdfBusy === 'download' ? <Loader2 size={13} className="animate-spin" /> : <DownloadCloud size={13} />}
              <span>{pdfBusy === 'download' ? 'Preparing PDF...' : 'PDF'}</span>
            </button>

            <button
              type="button"
              disabled={pdfBusy !== null}
              onClick={() => void handleShareDailyPdf()}
              className="flex-1 py-2 px-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1 shadow-sm transition-all cursor-pointer"
            >
              {pdfBusy === 'share' ? <Loader2 size={13} className="animate-spin" /> : <Share2 size={13} />}
              <span>{pdfBusy === 'share' ? 'Preparing...' : 'Share PDF'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 relative">
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="flex-1 py-1.5 px-2.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 transition-all cursor-pointer border border-emerald-200/70 dark:border-emerald-800/50"
            >
              <Share2 size={12} />
              <span>WhatsApp Text</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 transition-all cursor-pointer border border-slate-200 dark:border-slate-700"
              title="Print Journal Sheet"
            >
              <Printer size={12} />
              <span>Print</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAdvancedMenu((v) => !v)}
                className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition-all cursor-pointer border border-slate-200 dark:border-slate-700"
                title="More export options"
                aria-label="More export options"
              >
                <MoreVertical size={13} />
              </button>
              {showAdvancedMenu && (
                <div className="absolute right-0 bottom-9 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-30">
                  <button
                    type="button"
                    onClick={handleDownloadDailyHtml}
                    className="w-full px-3 py-2 text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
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

      {/* 3. SEARCH FILTER & CLIENTS DAY BREAKDOWN HEADER */}
      <div className={`p-4 sm:p-5 rounded-3xl border shadow-md space-y-4 ${cardBg}`}>
        
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-indigo-600 text-white flex items-center justify-center">
              <User size={18} />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight">Client Entries ({groupedByCustomer.length})</h2>
              <p className="text-xs text-slate-500 font-medium">Logged transactions for {selectedDate}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Sort Control Dropdown */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/50 dark:border-slate-700/60 p-1">
              <span className="text-[10px] font-black text-slate-400 px-1 uppercase tracking-wider flex items-center gap-0.5">
                <ArrowUpDown size={11} /> Sort:
              </span>
              <select
                value={journalSortKey}
                onChange={(e) => setJournalSortKey(e.target.value as any)}
                className="bg-transparent text-[11px] font-bold text-slate-700 dark:text-slate-200 border-none outline-none cursor-pointer pr-1"
              >
                <option value="time" className="dark:bg-slate-900">Time Logged</option>
                <option value="name" className="dark:bg-slate-900">Client Name</option>
                <option value="weight" className="dark:bg-slate-900">Total Weight</option>
                <option value="cuttingCharges" className="dark:bg-slate-900">Cutting Amount</option>
                <option value="payments" className="dark:bg-slate-900">Cash Received</option>
              </select>
              <button
                type="button"
                onClick={() => setJournalSortDir(prev => prev === 'asc' ? 'desc' : 'asc')}
                className="px-1.5 py-0.5 rounded-lg bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 font-bold text-[10px] flex items-center gap-0.5 shadow-sm transition-all"
                title={`Sort ${journalSortDir === 'asc' ? 'Ascending (A-Z, Low to High)' : 'Descending (Z-A, High to Low)'}`}
              >
                {journalSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
                <span>{journalSortDir === 'asc' ? 'ASC' : 'DESC'}</span>
              </button>
            </div>

            <div className="relative min-w-[200px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter by client name or phone..."
                className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs font-bold outline-none border ${inputBg}`}
              />
            </div>
          </div>
        </div>

        {/* GROUPED CLIENT JOURNAL ENTRIES */}
        {groupedByCustomer.length === 0 ? (
          <div className="text-center py-16 px-4 space-y-4 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <div className="w-16 h-16 rounded-full bg-indigo-50 dark:bg-slate-800 text-indigo-500 flex items-center justify-center mx-auto">
              <CalendarIcon size={28} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-800 dark:text-slate-200">
                No Journal Entries Logged for {selectedDate}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                You can upload a handwritten day journal sheet photo using Gemini AI or add cutting and payment transactions manually.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsScanModalOpen(true)}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
              >
                <Camera size={16} />
                <span>AI Scan Journal Sheet Photo</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedByCustomer.map((group, idx) => {
              const hasCuttings = group.cuttings.length > 0;
              const hasPayments = group.payments.length > 0;

              return (
                <div 
                  key={group.customerName + idx}
                  className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/40"
                >
                  {/* Client Header */}
                  <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-3 ${
                    isDark ? 'bg-slate-800/80 border-slate-700' : 'bg-slate-100/80 border-slate-200'
                  }`}>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm uppercase">
                        {group.customerName.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black uppercase tracking-tight">{group.customerName}</h3>
                          {group.customerPhone && (
                            <span className="text-[10px] font-mono text-slate-400">({group.customerPhone})</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[10px] text-slate-500 font-mono mt-0.5">
                          <span>Cutting: <strong className="text-slate-800 dark:text-slate-200">{group.totalWeight.toFixed(2)} kg</strong> ({group.totalRolls} rolls)</span>
                          <span>•</span>
                          <span>Billed: <strong className="text-indigo-600 dark:text-indigo-400">₹{group.totalCuttingCharges.toLocaleString('en-IN')}</strong></span>
                          <span>•</span>
                          <span>Paid: <strong className="text-emerald-600 dark:text-emerald-400">₹{group.totalPaymentReceived.toLocaleString('en-IN')}</strong></span>
                        </div>
                      </div>
                    </div>

                    {group.customerObj && (
                      <button
                        type="button"
                        onClick={() => onSelectCustomer(group.customerObj!)}
                        className="px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 hover:bg-indigo-700 transition-colors cursor-pointer"
                      >
                        <span>Open Client Ledger</span>
                        <ArrowUpRight size={14} />
                      </button>
                    )}
                  </div>

                  {/* Individual Transactions List */}
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    
                    {/* Cutting Transactions */}
                    {group.cuttings.map(tx => {
                      const isTxPaid = isEntryPaid(tx);
                      return (
                        <div
                          key={tx.id}
                          className={`p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                            isTxPaid
                              ? `${PAID_SURFACE_CLASS} hover:bg-emerald-100/70 dark:hover:bg-emerald-950/45`
                              : 'hover:bg-white dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                              <Scissors size={14} />
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                                <span>{tx.fabricType || 'Rib 1x1'}</span>
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                                  {tx.specification || 'Standard'}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                {tx.note || 'Cutting Entry'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-6 font-mono text-xs">
                            <div>
                              <span className="text-[9px] text-slate-400 block font-sans">Weight</span>
                              <span className="font-black text-emerald-600 dark:text-emerald-400">{tx.weight?.toFixed(2)} kg</span>
                            </div>
                            <div>
                              <span className="text-[9px] text-slate-400 block font-sans">Rate</span>
                              <span className="font-bold">₹{tx.rate}/kg</span>
                            </div>
                            <div className="text-right">
                              <span className="text-[9px] text-slate-400 block font-sans">Total Charge</span>
                              <span className="inline-flex items-center justify-end gap-1.5 font-black text-slate-900 dark:text-slate-100">
                                <span>₹{tx.amount?.toLocaleString('en-IN')}</span>
                                {isTxPaid && <span className={PAID_CHIP_CLASS}>PAID</span>}
                              </span>
                            </div>

                            {(isOwnerUnlocked || currentOperator) && (
                              <button
                                type="button"
                                onClick={() => onDeleteTransaction(tx.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                title="Delete Transaction"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Payment Transactions */}
                    {group.payments.map(tx => (
                      <div key={tx.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-emerald-500/5 hover:bg-emerald-500/10 transition-colors">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                            <DollarSign size={14} />
                          </div>
                          <div>
                            <div className="font-bold text-emerald-900 dark:text-emerald-200">
                              Cash Received ({tx.paymentMethod || 'Cash'})
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                              {tx.note || 'Payment Received'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-6 font-mono text-xs">
                          <div className="text-right">
                            <span className="text-[9px] text-slate-400 block font-sans">Amount Received</span>
                            <span className="font-black text-emerald-600 dark:text-emerald-400">₹{tx.amount?.toLocaleString('en-IN')}</span>
                          </div>

                          {(isOwnerUnlocked || currentOperator) && (
                            <button
                              type="button"
                              onClick={() => onDeleteTransaction(tx.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="Delete Transaction"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* MODAL: AI DAY JOURNAL SCAN & INTERACTIVE PREVIEW */}
      <DayJournalScanPreviewModal
        isOpen={isScanModalOpen}
        onClose={() => setIsScanModalOpen(false)}
        customers={customers}
        rates={rates}
        defaultDate={selectedDate}
        onConfirmSave={handleConfirmScanSave}
        showToast={showToast}
        theme={theme}
      />

    </div>
  );
}
