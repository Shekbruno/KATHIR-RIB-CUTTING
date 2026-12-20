import React, { useState, useEffect, useRef } from 'react';
import { 
  X, Plus, Trash2, Calendar, Layers, Save, Sliders, Play, CornerDownLeft, 
  AlertCircle, Sparkles, Scissors, History, Camera, Upload, Loader2, 
  AlertTriangle, CheckSquare, Square, RefreshCw, FileText, ChevronLeft, 
  ChevronRight, Clock, ArrowRight, ArrowLeft, Check, Lock, Unlock, DollarSign,
  CreditCard, Filter, CheckCircle2
} from 'lucide-react';
import { Customer, FabricRates, BatchItem, Transaction } from '../types';
import { DEFAULT_INCH_MEASUREMENTS, DEFAULT_CM_MEASUREMENTS } from '../data';
import RateSuggestionsModal from './RateSuggestionsModal';
import { calculateMeasurementRate, findCustomerPastRateByMeasurement } from '../lib/pricingRules';
import { isEntryPaid, PAID_CHIP_CLASS, PAID_DARK_CARD_CLASS } from '../lib/paidStatus';

const getFormattedLocalDateTime = (date: Date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const formatDateLabel = (dateStr: string) => {
  if (!dateStr) return 'Select Date';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

interface AdvancedBatchEntryPageProps {
  isOpen: boolean;
  onClose: () => void;
  customers: Customer[];
  selectedCustomerId?: string;
  rates: FabricRates;
  transactions: Transaction[];
  onSaveBatch: (
    customerId: string,
    fabricType: string,
    specification: string,
    tag: 'Regular' | 'Urgent',
    date: string,
    items: BatchItem[],
    note: string
  ) => void;
  inchMeasurements?: string[];
  cmMeasurements?: string[];
  removedSpecs?: {[customerId: string]: string[]};
  onRemoveSpec?: (customerId: string, spec: string) => void;
  onToggleCredit?: (txId: string) => void;
  activeRate?: string;
  onChangeActiveRate?: (rateStr: string) => void;
}

export default function AdvancedBatchEntryPage({
  isOpen,
  onClose,
  customers,
  selectedCustomerId,
  rates,
  transactions,
  onSaveBatch,
  inchMeasurements = DEFAULT_INCH_MEASUREMENTS,
  cmMeasurements = DEFAULT_CM_MEASUREMENTS,
  removedSpecs = {},
  onRemoveSpec,
  onToggleCredit,
  activeRate = '15',
  onChangeActiveRate
}: AdvancedBatchEntryPageProps) {
  const actualInchMeasurements = inchMeasurements.length > 0 ? inchMeasurements : DEFAULT_INCH_MEASUREMENTS;
  const actualCmMeasurements = cmMeasurements.length > 0 ? cmMeasurements : DEFAULT_CM_MEASUREMENTS;

  // Config states
  const [customerId, setCustomerId] = useState('');
  const [fabricType, setFabricType] = useState('Fine Fabric');
  const [commonRate, setCommonRate] = useState(activeRate || '15');
  const [specification, setSpecification] = useState('');
  const [tag, setTag] = useState<'Regular' | 'Urgent'>('Regular');
  const [customDate, setCustomDate] = useState('');
  const [note, setNote] = useState('');

  // Sync Active Rate helper (updates both Advanced page & main Cutting Entry Form active rate)
  const applyActiveRate = (val: string) => {
    setCommonRate(val);
    if (onChangeActiveRate) {
      onChangeActiveRate(val);
    }
  };

  // Payment status filter & right-panel view states
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid'>('all');
  const [rightPanelTab, setRightPanelTab] = useState<'batch' | 'saved'>('saved');
  const [entryScope, setEntryScope] = useState<'client' | 'all'>('all');

  // Row refs for ArrowUp/ArrowDown + Enter/Space Credit toggling
  const savedRowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const batchRowRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Step-by-Step Guided State (1: Calendar/Date, 2: Weight, 3: Measurement, 4: Rate)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [weightError, setWeightError] = useState('');
  const [rateError, setRateError] = useState('');
  const [lastAddedToast, setLastAddedToast] = useState<{ weight: number; measurement: string; rate: number; count: number } | null>(null);

  // Calendar View Date state (for the non-scrollable calendar grid)
  const [calViewDate, setCalViewDate] = useState<Date>(new Date());

  // Active items state
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  
  // Single roll input state
  const [rollWeight, setRollWeight] = useState('');
  const [rollMeasurement, setRollMeasurement] = useState('24 inch');
  const [rollRate, setRollRate] = useState('');

  // Quick Batch Roll Entry state (moved from main Cutting Entry Form so nothing is deleted)
  const [quickBatchSubMode, setQuickBatchSubMode] = useState<'text' | 'touch'>('text');
  const [quickBatchRawText, setQuickBatchRawText] = useState('');
  const [quickTouchWeight, setQuickTouchWeight] = useState('');

  // Matrix and suggestion states
  const [matrixTab, setMatrixTab] = useState<'inch' | 'cm'>('cm');
  const [historySuggestions, setHistorySuggestions] = useState<string[]>([]);

  // Input references for auto-focusing across steps
  const weightInputRef = useRef<HTMLInputElement>(null);
  const measurementInputRef = useRef<HTMLInputElement>(null);
  const rateInputRef = useRef<HTMLInputElement>(null);
  
  // Long press refs for suggestion removal
  const longPressTimerRef = useRef<any>(null);
  const longPressTriggeredRef = useRef(false);

  // Entry mode tabs: Guided Step-by-Step | Batch Roll Entry (Text/Touch) | AI OCR
  const [entryMode, setEntryMode] = useState<'manual' | 'quickBatch' | 'ocr'>('manual');
  const [isRateSuggestionsModalOpen, setIsRateSuggestionsModalOpen] = useState(false);

  const clientRateSuggestions = React.useMemo(() => {
    if (!customerId || !transactions) return [];
    const custTxs = transactions.filter(t => t.customerId === customerId && t.type === 'cutting' && t.rate && t.rate > 0);
    const rateMap = new Map<string, { rate: number; fabricType: string; count: number; lastDate: string }>();
    
    custTxs.forEach(t => {
      const r = t.rate!;
      const fab = t.fabricType || 'Custom';
      const key = `${fab}_${r}`;
      const existing = rateMap.get(key);
      if (!existing) {
        rateMap.set(key, { rate: r, fabricType: fab, count: 1, lastDate: t.createdAt });
      } else {
        existing.count += 1;
        if (new Date(t.createdAt).getTime() > new Date(existing.lastDate).getTime()) {
          existing.lastDate = t.createdAt;
          existing.fabricType = fab;
        }
      }
    });

    return Array.from(rateMap.values())
      .sort((a, b) => new Date(b.lastDate).getTime() - new Date(a.lastDate).getTime())
      .slice(0, 6);
  }, [customerId, transactions]);

  const pastMeasurementRate = React.useMemo(() => {
    if (!customerId || !rollMeasurement.trim() || !transactions) return null;
    return findCustomerPastRateByMeasurement(transactions, customerId, rollMeasurement);
  }, [customerId, rollMeasurement, transactions]);

  // Reset per-roll manual rate override when customer or measurement changes so the fetched past rate shows clearly
  useEffect(() => {
    setRollRate('');
  }, [customerId, rollMeasurement]);

  const [ocrImage, setOcrImage] = useState<string | null>(null);
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrResult, setOcrResult] = useState<any | null>(null);
  const [tempOcrRolls, setTempOcrRolls] = useState<{ weight: string; measurement: string; rate: string; checked: boolean }[]>([]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setOcrImage(reader.result as string);
      setOcrError(null);
    };
    reader.onerror = () => {
      setOcrError("Failed to read image file.");
    };
    reader.readAsDataURL(file);
  };

  const handleRunOcr = async () => {
    if (!ocrImage) return;
    setIsOcrLoading(true);
    setOcrError(null);
    setOcrResult(null);

    try {
      const response = await fetch('/api/extract-handwritten', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ image: ocrImage })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP error ${response.status}`);
      }

      const data = await response.json();
      setOcrResult(data);

      if (data.rolls && Array.isArray(data.rolls)) {
        setTempOcrRolls(
          data.rolls.map((r: any) => ({
            weight: String(r.weight || ''),
            measurement: String(r.measurement || '24 inch'),
            rate: String(r.rate || ''),
            checked: true
          }))
        );

        if (data.clientName) {
          const match = customers.find(c => 
            c.name.toLowerCase().includes(data.clientName.toLowerCase()) ||
            data.clientName.toLowerCase().includes(c.name.toLowerCase())
          );
          if (match) {
            setCustomerId(match.id);
          }
        }

        if (data.fabricType) {
          const matchedFabric = Object.keys(rates).find(f => 
            f.toLowerCase().includes(data.fabricType.toLowerCase()) ||
            data.fabricType.toLowerCase().includes(f.toLowerCase())
          );
          if (matchedFabric) {
            setFabricType(matchedFabric);
          }
        }
        
        if (data.note) {
          setNote(prev => prev ? `${prev}\n${data.note}` : data.note);
        }
      } else {
        throw new Error("No rolls found or extracted from image.");
      }
    } catch (err: any) {
      console.error(err);
      setOcrError(err.message || "An unexpected error occurred during OCR scanning.");
    } finally {
      setIsOcrLoading(false);
    }
  };

  const handleAppendOcrRolls = () => {
    const activeRateVal = rates[fabricType as keyof FabricRates] || 0;
    const rollsToAdd: BatchItem[] = tempOcrRolls
      .filter(r => r.checked && r.weight && !isNaN(parseFloat(r.weight)))
      .map((r, i) => ({
        id: `bi_adv_ocr_${Date.now()}_${i}_${Math.random().toString(36).substr(2, 9)}`,
        weight: parseFloat(r.weight),
        measurement: r.measurement,
        rate: r.rate ? parseFloat(r.rate) : activeRateVal
      }));

    if (rollsToAdd.length === 0) {
      alert("No valid, checked rolls to add.");
      return;
    }

    setBatchItems([...batchItems, ...rollsToAdd]);
    setOcrImage(null);
    setOcrResult(null);
    setTempOcrRolls([]);
    setEntryMode('manual');
  };

  const prevIsOpenRef = useRef(false);
  const prevCustomerIdRef = useRef<string | null>(null);

  // Initialize values ONLY when modal transitions from closed to open
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      const initialCustId = selectedCustomerId || (customers.length > 0 ? customers[0].id : '');
      setCustomerId(initialCustId);
      prevCustomerIdRef.current = initialCustId;

      const initialFabric = 'Fine Fabric';
      setFabricType(initialFabric);
      setCommonRate(activeRate || '15');

      const now = new Date();
      setCustomDate(getFormattedLocalDateTime(now));
      setCalViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
      setBatchItems([]);
      setRollWeight('');
      setRollRate('');
      setQuickBatchRawText('');
      setQuickTouchWeight('');
      setNote('');
      setSpecification('');
      setTag('Regular');
      setRollMeasurement('24 inch');
      setWeightError('');
      setLastAddedToast(null);
      setCurrentStep(1);
      setStatusFilter('all');
      setEntryScope(selectedCustomerId ? 'client' : 'all');
      setRightPanelTab('saved');
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, selectedCustomerId, customers, rates, activeRate]);

  // Extract previous measurement suggestions for this specific customer
  useEffect(() => {
    if (customerId && transactions) {
      const freqMap: { [key: string]: number } = {};
      
      const custTxs = transactions.filter(t => t.customerId === customerId && t.type === 'cutting');
      
      custTxs.forEach(t => {
        if (t.specification) {
          const spec = t.specification.trim();
          if (spec) {
            freqMap[spec] = (freqMap[spec] || 0) + 1;
          }
        }
        if (t.batchItems && t.batchItems.length > 0) {
          t.batchItems.forEach(item => {
            if (item.measurement) {
              const mStr = item.measurement.trim();
              if (mStr) {
                freqMap[mStr] = (freqMap[mStr] || 0) + 1;
              }
            }
          });
        }
      });

      const customerRemoved = removedSpecs && removedSpecs[customerId] ? removedSpecs[customerId] : [];

      const sorted = Object.keys(freqMap)
        .filter(m => !customerRemoved.some(removed => removed.toLowerCase() === m.toLowerCase()))
        .sort((a, b) => freqMap[b] - freqMap[a])
        .slice(0, 12);

      setHistorySuggestions(sorted);
      
      if (prevCustomerIdRef.current !== customerId) {
        prevCustomerIdRef.current = customerId;
        if (sorted.length > 0) {
          setRollMeasurement(sorted[0]);
        }
      }
    } else {
      setHistorySuggestions([]);
    }
  }, [customerId, transactions, removedSpecs]);

  // Calendar calculations (Non-scrollable, selectable visual month calendar)
  const calYear = calViewDate.getFullYear();
  const calMonth = calViewDate.getMonth();
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const dayHeaders = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const startDayOfWeek = new Date(calYear, calMonth, 1).getDay();

  const calendarDays: (number | null)[] = [];
  for (let i = 0; i < startDayOfWeek; i++) {
    calendarDays.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    calendarDays.push(d);
  }

  const isSelectedCalDay = (dayNum: number) => {
    if (!customDate) return false;
    const d = new Date(customDate);
    if (isNaN(d.getTime())) return false;
    return d.getFullYear() === calYear && d.getMonth() === calMonth && d.getDate() === dayNum;
  };

  const isTodayCalDay = (dayNum: number) => {
    const today = new Date();
    return today.getFullYear() === calYear && today.getMonth() === calMonth && today.getDate() === dayNum;
  };

  // Step 1 Date Selection -> Auto moves to Step 2
  const handleSelectCalendarDay = (dayNum: number) => {
    let hours = '12';
    let minutes = '00';
    if (customDate) {
      const d = new Date(customDate);
      if (!isNaN(d.getTime())) {
        hours = String(d.getHours()).padStart(2, '0');
        minutes = String(d.getMinutes()).padStart(2, '0');
      }
    } else {
      const now = new Date();
      hours = String(now.getHours()).padStart(2, '0');
      minutes = String(now.getMinutes()).padStart(2, '0');
    }

    const yStr = String(calYear);
    const mStr = String(calMonth + 1).padStart(2, '0');
    const dStr = String(dayNum).padStart(2, '0');
    const newDateStr = `${yStr}-${mStr}-${dStr}T${hours}:${minutes}`;
    setCustomDate(newDateStr);

    // Smoothly advance to Step 2 (Weight) and focus weight input
    setCurrentStep(2);
    setTimeout(() => {
      weightInputRef.current?.focus();
    }, 80);
  };

  const handleQuickDateShortcut = (daysAgo: number) => {
    const target = new Date();
    target.setDate(target.getDate() - daysAgo);
    setCustomDate(getFormattedLocalDateTime(target));
    setCalViewDate(new Date(target.getFullYear(), target.getMonth(), 1));
    
    // Auto-advance to Step 2 (Weight)
    setCurrentStep(2);
    setTimeout(() => {
      weightInputRef.current?.focus();
    }, 80);
  };

  // Step 2 Weight Submission -> Validates and moves to Step 3
  const handleWeightSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const w = parseFloat(rollWeight);
    if (isNaN(w) || w <= 0) {
      setWeightError('Please enter a valid weight in kg (> 0)');
      weightInputRef.current?.focus();
      return;
    }
    setWeightError('');
    setCurrentStep(3);
    setTimeout(() => {
      measurementInputRef.current?.focus();
    }, 80);
  };

  // Step 3 Measurement Submission -> Validates and moves to Step 4 (Rate Entering Command)
  const handleMeasurementSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const w = parseFloat(rollWeight);
    if (isNaN(w) || w <= 0) {
      // Return to step 2 if weight is missing
      setCurrentStep(2);
      setTimeout(() => weightInputRef.current?.focus(), 80);
      return;
    }

    if (!rollMeasurement?.trim()) {
      setRollMeasurement('24 inch');
    }

    setWeightError('');
    setRateError('');
    setCurrentStep(4);
    setTimeout(() => {
      rateInputRef.current?.focus();
      rateInputRef.current?.select();
    }, 80);
  };

  // Step 4 Rate Submission -> Adds roll to batch and cycles back to Step 1 (Calendar) for next random date!
  const handleRateSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const w = parseFloat(rollWeight);
    if (isNaN(w) || w <= 0) {
      setCurrentStep(2);
      setTimeout(() => weightInputRef.current?.focus(), 80);
      return;
    }

    const fallbackRollRate = pastMeasurementRate ? pastMeasurementRate.rate : (parseFloat(commonRate) || activeDefaultRate);
    const enteredRateNum = rollRate !== '' ? parseFloat(rollRate) : fallbackRollRate;
    const finalRate = (!isNaN(enteredRateNum) && enteredRateNum > 0) ? enteredRateNum : activeDefaultRate;
    const finalMeas = rollMeasurement?.trim() || '24 inch';

    const newItem: BatchItem = {
      id: `bi_adv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      weight: w,
      measurement: finalMeas,
      rate: finalRate,
      paid: false,
      isCredit: true
    };

    setBatchItems(prev => [...prev, newItem]);
    setRightPanelTab('batch');
    if (rollRate !== '' && !isNaN(enteredRateNum) && enteredRateNum > 0) {
      setCommonRate(String(enteredRateNum));
    }
    setLastAddedToast({
      weight: w,
      measurement: finalMeas,
      rate: finalRate,
      count: batchItems.length + 1
    });

    // Reset roll weight for the next roll; keep active rate selected
    setRollWeight('');
    setRollRate('');
    setWeightError('');
    setRateError('');

    // Smoothly cycle back to Step 1 (Calendar/Date) so the 2nd/next set can start from calendar!
    setCurrentStep(1);
  };

  // Fabric change handler that keeps commonRate synced with standard rates
  const handleFabricTypeChange = (newFabric: string) => {
    setFabricType(newFabric);
    const stdRate = rates[newFabric as keyof FabricRates];
    if (stdRate !== undefined) {
      setCommonRate(stdRate.toString());
    }
  };

  // Active default rate calculation (Uses commonRate as the primary source)
  const activeDefaultRate = React.useMemo(() => {
    if (commonRate && !isNaN(parseFloat(commonRate)) && parseFloat(commonRate) > 0) {
      return parseFloat(commonRate);
    }
    const measPricing = calculateMeasurementRate(rollMeasurement || specification, fabricType);
    if (measPricing && measPricing.rate > 0) {
      return measPricing.rate;
    }
    return rates[fabricType as keyof FabricRates] || 12;
  }, [commonRate, rollMeasurement, specification, fabricType, rates]);

  const handleDeleteRoll = (id: string) => {
    setBatchItems(batchItems.filter(item => item.id !== id));
  };

  const handleToggleDraftRollCredit = (id: string) => {
    setBatchItems(prev =>
      prev.map(item => {
        if (item.id !== id) return item;
        const nextPaid = !isEntryPaid(item);
        return { ...item, paid: nextPaid, isCredit: !nextPaid };
      })
    );
  };

  const handleClearBatch = () => {
    if (window.confirm("Are you sure you want to clear all rolls from this batch?")) {
      setBatchItems([]);
      setLastAddedToast(null);
    }
  };

  const handleSave = () => {
    if (!customerId) {
      alert("Please select a customer.");
      return;
    }
    if (batchItems.length === 0) {
      alert("Please add at least one roll to save.");
      return;
    }

    const finalDateISO = new Date(customDate).toISOString();

    onSaveBatch(
      customerId,
      fabricType,
      specification,
      tag,
      finalDateISO,
      batchItems,
      note
    );

    setBatchItems([]);
    setRollWeight('');
    setRollRate('');
    setCurrentStep(1);
    setRightPanelTab('saved');
  };

  if (!isOpen) return null;

  // Computations for Current Batch
  const totalWeight = batchItems.reduce((sum, item) => sum + item.weight, 0);
  const totalCost = batchItems.reduce((sum, item) => sum + (item.weight * (item.rate ?? activeDefaultRate)), 0);
  const draftPaidItems = batchItems.filter(item => isEntryPaid(item));
  const draftPaidAmount = draftPaidItems.reduce((sum, item) => sum + (item.weight * (item.rate ?? activeDefaultRate)), 0);

  // Saved Cutting Entries (Database-persisted)
  const scopedSavedEntries = transactions
    .filter(tx => tx.type === 'cutting' && (entryScope === 'all' || !customerId || tx.customerId === customerId))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const savedPaidEntries = scopedSavedEntries.filter(tx => isEntryPaid(tx));
  const savedPaidAmount = savedPaidEntries.reduce((sum, tx) => sum + Math.abs(tx.amount || 0), 0);

  // Combined Total Paid Amount shown at the top (credit entries remain plain)
  const totalPaidAmount = savedPaidAmount + draftPaidAmount;
  const totalPaidCount = savedPaidEntries.length + draftPaidItems.length;

  // Filtered Lists according to statusFilter
  const visibleBatchItems = statusFilter === 'paid' ? draftPaidItems : batchItems;
  const visibleSavedEntries = statusFilter === 'paid' ? savedPaidEntries : scopedSavedEntries;

  // Save Lock / Unlock logic
  const isSaveUnlocked = Boolean(customerId && batchItems.length > 0);

  const formatEntryDate = (tx: Transaction) => {
    if (tx.date && /^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
      const [y, m, d] = tx.date.split('-').map(Number);
      return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    }
    return new Date(tx.createdAt).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[250] flex flex-col h-screen overflow-hidden"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' && !isRateSuggestionsModalOpen) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      
      {/* Top Header */}
      <div className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-600 rounded-2xl text-white shadow-lg shadow-indigo-600/30">
            <Layers size={22} />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black text-white tracking-tight flex flex-wrap items-center gap-2">
              <span>Advanced Data Entry & Credit Manager</span>
              <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-0.5 rounded-full font-black uppercase tracking-wider">
                Step-by-Step + Credit Tracking
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Guided flow: <strong>1. Date</strong> ➔ <strong>2. Weight</strong> ➔ <strong>3. Measurement</strong> ➔ <strong>4. Rate</strong> • Mark any entry as Credit or Paid
            </p>
          </div>
        </div>
        
        <button
          onClick={onClose}
          className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition-colors cursor-pointer"
          title="Exit Advanced Page"
        >
          <X size={18} />
        </button>
      </div>

      {/* TOP PAID SUMMARY & FILTER BAR */}
      <div className="bg-slate-950 border-b border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Total Paid Amount Display (only PAID stands out in green) */}
        <div className="flex items-center gap-3 bg-emerald-950/40 border border-emerald-500/35 border-l-4 border-l-emerald-500 px-4 py-2 rounded-2xl">
          <div className="p-2 bg-emerald-600/20 text-emerald-400 rounded-xl">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <span>Paid Entries</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-mono">
                {totalPaidCount} {totalPaidCount === 1 ? 'Entry' : 'Entries'}
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-black font-mono text-emerald-400 leading-tight">
              ₹{totalPaidAmount.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Filter Controls & Scope Switch */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Scope: Active Client vs All Clients */}
          {customerId && (
            <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setEntryScope('client')}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                  entryScope === 'client'
                    ? 'bg-slate-700 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Selected Client
              </button>
              <button
                type="button"
                onClick={() => setEntryScope('all')}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                  entryScope === 'all'
                    ? 'bg-slate-700 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All Clients
              </button>
            </div>
          )}

          {/* Filter: All Entries vs Paid Only */}
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800">
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-500 px-2 flex items-center gap-1">
              <Filter size={11} />
              <span>Filter:</span>
            </span>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All Entries
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('paid');
                if (draftPaidItems.length === 0) {
                  setRightPanelTab('saved');
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
                statusFilter === 'paid'
                  ? 'bg-emerald-600 text-white shadow shadow-emerald-600/30'
                  : 'text-emerald-300 hover:bg-emerald-500/10'
              }`}
            >
              <span>Paid Only</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-mono ${
                statusFilter === 'paid' ? 'bg-white/20 text-white' : 'bg-emerald-500/20 text-emerald-300'
              }`}>
                {totalPaidCount}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden bg-slate-950">
        
        {/* Left Side: Step-by-Step Rapid Workspace Controls */}
        <div className="w-full lg:w-[58%] p-6 overflow-y-auto border-r border-slate-800/50 flex flex-col gap-5 scrollbar-thin">
          
          {/* Navigation Tabs (Guided | Batch Roll Entry | OCR Scanner) */}
          <div className="grid grid-cols-3 bg-slate-900/80 p-1 rounded-2xl border border-slate-800 shrink-0 shadow-sm gap-1">
            <button
              type="button"
              onClick={() => setEntryMode('manual')}
              className={`py-2.5 px-2 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                entryMode === 'manual'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders size={13} />
              <span className="truncate">Guided Entry</span>
            </button>
            <button
              type="button"
              onClick={() => setEntryMode('quickBatch')}
              className={`py-2.5 px-2 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                entryMode === 'quickBatch'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers size={13} />
              <span className="truncate">Batch Roll Mode</span>
            </button>
            <button
              type="button"
              onClick={() => setEntryMode('ocr')}
              className={`py-2.5 px-2 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                entryMode === 'ocr'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Camera size={13} />
              <span className="truncate">Photo OCR</span>
            </button>
          </div>

          {/* Client & Batch Settings Bar */}
          <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-3xl space-y-3.5 shadow-md">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              
              {/* Customer Select */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-indigo-400 block mb-1">
                  Customer / Client *
                </label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-800 border border-slate-700/70 rounded-xl text-xs font-bold outline-none text-slate-100 focus:border-indigo-500 shadow-sm"
                >
                  <option value="">-- Select Customer / Client --</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Bal: ₹{c.balance.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              {/* Fabric Type & Quick Switches */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                    Fabric Category
                  </label>
                  <div className="flex items-center gap-1 bg-slate-800 p-0.5 rounded-lg border border-slate-700/50">
                    <button
                      type="button"
                      onClick={() => handleFabricTypeChange('Fine Fabric')}
                      className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer ${
                        !fabricType.toLowerCase().includes('poly')
                          ? 'bg-indigo-600 text-white shadow'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Scissors size={10} />
                      <span>Fine</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFabricTypeChange('Polyester')}
                      className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer ${
                        fabricType.toLowerCase().includes('poly')
                          ? 'bg-purple-600 text-white shadow'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Sparkles size={10} />
                      <span>Poly</span>
                    </button>
                  </div>
                </div>

                <select
                  value={fabricType}
                  onChange={(e) => handleFabricTypeChange(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-800 border border-slate-700/70 rounded-xl text-xs font-bold outline-none text-slate-100 focus:border-indigo-500 shadow-sm"
                >
                  {Object.keys(rates).map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {/* Active Rate & Presets (Synced with main Cutting Entry Form) */}
              <div className="bg-slate-950/70 p-2.5 rounded-2xl border border-emerald-500/30 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                    <DollarSign size={12} className="text-emerald-400" />
                    <span>Active Rate *</span>
                  </label>
                  {customerId && (
                    <button
                      type="button"
                      onClick={() => setIsRateSuggestionsModalOpen(true)}
                      className="text-[9px] font-black text-indigo-400 hover:text-indigo-300 flex items-center gap-0.5 cursor-pointer underline"
                    >
                      <History size={10} />
                      <span>All History</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-emerald-400 font-black font-mono text-xs">
                      ₹
                    </span>
                    <input
                      type="number"
                      step="any"
                      placeholder="15"
                      value={commonRate}
                      onFocus={(e) => {
                        e.currentTarget.select();
                        e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
                      }}
                      onChange={(e) => applyActiveRate(e.target.value)}
                      className="w-full pl-6 pr-9 py-1.5 bg-slate-800 border border-slate-700 focus:border-emerald-400 rounded-xl text-xs font-black font-mono text-white outline-none shadow-sm"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-slate-400 uppercase">
                      /kg
                    </span>
                  </div>

                  {batchItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const num = parseFloat(commonRate);
                        if (!isNaN(num) && num > 0) {
                          setBatchItems(prev => prev.map(item => ({ ...item, rate: num })));
                        }
                      }}
                      title="Sync this rate to all rolls currently added in the batch"
                      className="px-2 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 rounded-xl text-[9px] font-black uppercase tracking-wider transition-colors cursor-pointer shrink-0"
                    >
                      Sync All
                    </button>
                  )}
                </div>

                {/* Active Rate Preset Buttons (Moved from Main Form) */}
                <div className="flex flex-wrap items-center gap-1">
                  {['12', '14', '15', '17', '18', '20', '25'].map(preset => (
                    <button
                      key={`adv_preset_${preset}`}
                      type="button"
                      onClick={() => applyActiveRate(preset)}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-black border transition-colors cursor-pointer ${
                        commonRate === preset
                          ? 'bg-emerald-600 text-white border-transparent shadow-sm'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                      }`}
                    >
                      ₹{preset}
                    </button>
                  ))}
                </div>

                {/* Preferred Rates (Ledger History) */}
                {clientRateSuggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-800/70">
                    <span className="text-[8px] font-black uppercase text-indigo-400 shrink-0">Preferred:</span>
                    {clientRateSuggestions.slice(0, 5).map(s => (
                      <button
                        key={`sug_${s.rate}_${s.fabricType}`}
                        type="button"
                        onClick={() => {
                          applyActiveRate(s.rate.toString());
                          if (s.fabricType && Object.keys(rates).includes(s.fabricType)) {
                            setFabricType(s.fabricType);
                          }
                        }}
                        className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold border transition-colors cursor-pointer ${
                          commonRate === s.rate.toString()
                            ? 'bg-indigo-600 text-white border-transparent'
                            : 'bg-slate-800 hover:bg-slate-700 text-indigo-200 border-indigo-500/30'
                        }`}
                      >
                        ₹{s.rate} ({s.fabricType.slice(0, 6)})
                      </button>
                    ))}
                  </div>
                )}
              </div>

            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/60">
              {/* Specification Lot */}
              <div>
                <label className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Lot / Order Specification (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 14 inch lot target / Winter batch"
                  value={specification}
                  onChange={(e) => setSpecification(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700/50 rounded-xl text-xs font-bold outline-none text-slate-100 placeholder:text-slate-500 focus:border-indigo-500"
                />
              </div>

              {/* Priority Tag */}
              <div>
                <label className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Priority Tag
                </label>
                <div className="flex gap-2">
                  {(['Regular', 'Urgent'] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTag(t)}
                      className={`flex-1 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                        tag === t
                          ? t === 'Urgent'
                            ? 'bg-rose-500/20 border-rose-500 text-rose-400 font-bold'
                            : 'bg-indigo-600 border-transparent text-white font-bold shadow'
                          : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* MAIN ENTRY SECTION: Step-by-Step Rapid Guided Engine */}
          {entryMode === 'manual' ? (
            <div className="space-y-4">
              
              {/* Step Navigation Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-900/90 p-1.5 rounded-2xl border border-slate-800 shadow-md">
                
                {/* Step 1 Button */}
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className={`p-2.5 rounded-xl text-left transition-all cursor-pointer flex items-center justify-between ${
                    currentStep === 1
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                      : customDate
                        ? 'bg-slate-800/80 text-emerald-400 hover:bg-slate-800'
                        : 'bg-slate-850 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[9px] font-black uppercase tracking-wider opacity-80 flex items-center gap-1">
                      <span>Step 1</span>
                      {customDate && <Check size={11} className="text-emerald-300 stroke-[3]" />}
                    </div>
                    <div className="text-xs font-black truncate mt-0.5">
                      📅 Date
                    </div>
                    <div className="text-[9px] font-mono truncate opacity-90">
                      {formatDateLabel(customDate).split(',')[0]} {customDate ? new Date(customDate).getDate() : ''}
                    </div>
                  </div>
                </button>

                {/* Step 2 Button */}
                <button
                  type="button"
                  onClick={() => {
                    setCurrentStep(2);
                    setTimeout(() => weightInputRef.current?.focus(), 80);
                  }}
                  className={`p-2.5 rounded-xl text-left transition-all cursor-pointer flex items-center justify-between ${
                    currentStep === 2
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                      : rollWeight && parseFloat(rollWeight) > 0
                        ? 'bg-slate-800/80 text-emerald-400 hover:bg-slate-800'
                        : 'bg-slate-850 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[9px] font-black uppercase tracking-wider opacity-80 flex items-center gap-1">
                      <span>Step 2</span>
                      {rollWeight && parseFloat(rollWeight) > 0 && <Check size={11} className="text-emerald-300 stroke-[3]" />}
                    </div>
                    <div className="text-xs font-black truncate mt-0.5">
                      ⚖️ Weight
                    </div>
                    <div className="text-[9px] font-mono truncate opacity-90">
                      {rollWeight ? `${rollWeight} kg` : 'Pending'}
                    </div>
                  </div>
                </button>

                {/* Step 3 Button */}
                <button
                  type="button"
                  onClick={() => {
                    setCurrentStep(3);
                    setTimeout(() => measurementInputRef.current?.focus(), 80);
                  }}
                  className={`p-2.5 rounded-xl text-left transition-all cursor-pointer flex items-center justify-between ${
                    currentStep === 3
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                      : rollMeasurement
                        ? 'bg-slate-800/80 text-emerald-400 hover:bg-slate-800'
                        : 'bg-slate-850 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[9px] font-black uppercase tracking-wider opacity-80 flex items-center gap-1">
                      <span>Step 3</span>
                      {rollMeasurement && <Check size={11} className="text-emerald-300 stroke-[3]" />}
                    </div>
                    <div className="text-xs font-black truncate mt-0.5">
                      📐 Width
                    </div>
                    <div className="text-[9px] font-mono truncate opacity-90">
                      {rollMeasurement || '24 inch'}
                    </div>
                  </div>
                </button>

                {/* Step 4 Button */}
                <button
                  type="button"
                  onClick={() => {
                    setCurrentStep(4);
                    setTimeout(() => {
                      rateInputRef.current?.focus();
                      rateInputRef.current?.select();
                    }, 80);
                  }}
                  className={`p-2.5 rounded-xl text-left transition-all cursor-pointer flex items-center justify-between ${
                    currentStep === 4
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                      : (rollRate !== '' || commonRate)
                        ? 'bg-slate-800/80 text-emerald-400 hover:bg-slate-800'
                        : 'bg-slate-850 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[9px] font-black uppercase tracking-wider opacity-80 flex items-center gap-1">
                      <span>Step 4</span>
                      {(rollRate !== '' || commonRate) && <Check size={11} className="text-emerald-300 stroke-[3]" />}
                    </div>
                    <div className="text-xs font-black truncate mt-0.5">
                      💰 Rate
                    </div>
                    <div className="text-[9px] font-mono truncate opacity-90">
                      ₹{rollRate !== '' ? rollRate : (pastMeasurementRate ? pastMeasurementRate.rate : (commonRate || activeDefaultRate))}/kg
                    </div>
                  </div>
                </button>

              </div>

              {/* Toast Badge when a roll was just added */}
              {lastAddedToast && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center justify-between text-xs text-emerald-300 animate-in fade-in slide-in-from-top-1">
                  <div className="flex items-center gap-2">
                    <div className="p-1 bg-emerald-500 text-slate-950 rounded-full font-black">
                      <Check size={12} className="stroke-[3]" />
                    </div>
                    <span>
                      Roll #{lastAddedToast.count} added: <strong>{lastAddedToast.weight.toFixed(2)} kg</strong> @ <strong>{lastAddedToast.measurement}</strong> (₹{lastAddedToast.rate}/kg)
                    </span>
                  </div>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-mono font-bold">
                    Ready for Next Roll
                  </span>
                </div>
              )}

              {/* STEP 1 CONTAINER: Easily Selectable Non-Scrollable Calendar */}
              {currentStep === 1 && (
                <div className="bg-slate-900 border-2 border-indigo-500/40 p-5 rounded-3xl space-y-4 shadow-xl shadow-indigo-950/20 animate-in fade-in">
                  
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                        <Calendar size={16} className="text-indigo-400" />
                        <span>Step 1: Select Date (Easily Selectable Calendar)</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Click any date tile directly to select and immediately advance to Weight.
                      </p>
                    </div>
                    <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2.5 py-1 rounded-full font-mono font-bold">
                      1 of 4
                    </span>
                  </div>

                  {/* 1-Click Quick Date Presets */}
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-black uppercase text-slate-400 block tracking-wider">
                      Quick 1-Click Date Shortcuts:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => handleQuickDateShortcut(0)}
                        className="py-2.5 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/30 cursor-pointer"
                      >
                        <Clock size={13} />
                        <span>Today ({new Date().getDate()} {monthNames[new Date().getMonth()].slice(0, 3)})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickDateShortcut(1)}
                        className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Yesterday</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickDateShortcut(2)}
                        className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>2 Days Ago</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickDateShortcut(3)}
                        className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>3 Days Ago</span>
                      </button>
                    </div>
                  </div>

                  {/* NON-SCROLLABLE MONTH CALENDAR GRID */}
                  <div className="bg-slate-950/80 p-4 rounded-2xl border border-slate-800 space-y-3">
                    
                    {/* Month Navigator Header */}
                    <div className="flex items-center justify-between pb-2 border-b border-slate-850">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-white">
                          {monthNames[calMonth]} {calYear}
                        </span>
                        <span className="text-[10px] text-indigo-400 font-bold bg-indigo-500/10 px-2 py-0.5 rounded-md">
                          Click any day
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCalViewDate(new Date(calYear, calMonth - 1, 1))}
                          className="p-1.5 bg-slate-850 hover:bg-slate-750 text-slate-300 rounded-lg transition-colors cursor-pointer"
                          title="Previous Month"
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            setCalViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
                          }}
                          className="px-2 py-1 bg-slate-850 hover:bg-slate-750 text-[10px] font-black uppercase text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                        >
                          Current
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalViewDate(new Date(calYear, calMonth + 1, 1))}
                          className="p-1.5 bg-slate-850 hover:bg-slate-750 text-slate-300 rounded-lg transition-colors cursor-pointer"
                          title="Next Month"
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Weekday headers */}
                    <div className="grid grid-cols-7 gap-1 text-center">
                      {dayHeaders.map(day => (
                        <div key={day} className="text-[10px] font-black uppercase tracking-wider text-slate-500 py-1">
                          {day}
                        </div>
                      ))}
                    </div>

                    {/* Interactive Days Matrix */}
                    <div className="grid grid-cols-7 gap-1.5">
                      {calendarDays.map((dayNum, idx) => {
                        if (dayNum === null) {
                          return <div key={`empty_${idx}`} className="h-10" />;
                        }

                        const isSelected = isSelectedCalDay(dayNum);
                        const isToday = isTodayCalDay(dayNum);

                        return (
                          <button
                            key={`day_${dayNum}`}
                            type="button"
                            onClick={() => handleSelectCalendarDay(dayNum)}
                            className={`h-10 rounded-xl text-xs font-bold flex flex-col items-center justify-center transition-all cursor-pointer relative ${
                              isSelected
                                ? 'bg-indigo-600 text-white font-black shadow-lg shadow-indigo-600/40 ring-2 ring-indigo-400 scale-[1.03]'
                                : isToday
                                  ? 'bg-slate-850 text-indigo-300 border border-indigo-500/50 hover:bg-slate-800'
                                  : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800/80 hover:border-slate-700'
                            }`}
                          >
                            <span>{dayNum}</span>
                            {isToday && (
                              <span className={`w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-indigo-400'}`} />
                            )}
                          </button>
                        );
                      })}
                    </div>

                  </div>

                  {/* Step 1 Footer & Next Button */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-800/60">
                    <div className="text-xs text-slate-300">
                      Selected Date: <strong className="text-white font-mono">{formatDateLabel(customDate)}</strong>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setCurrentStep(2);
                        setTimeout(() => weightInputRef.current?.focus(), 80);
                      }}
                      className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/30 cursor-pointer"
                    >
                      <span>Next: Enter Weight (Press Enter)</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>

                </div>
              )}

              {/* STEP 2 CONTAINER: Giant Weight Entry Bar */}
              {currentStep === 2 && (
                <div className="bg-slate-900 border-2 border-indigo-500/40 p-5 rounded-3xl space-y-4 shadow-xl shadow-indigo-950/20 animate-in fade-in">
                  
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                        <Play size={14} className="text-indigo-400 fill-indigo-400" />
                        <span>Step 2: Enter Roll Weight</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Type weight and press <strong>Enter</strong> to automatically move to Measurement.
                      </p>
                    </div>
                    <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2.5 py-1 rounded-full font-mono font-bold">
                      2 of 4
                    </span>
                  </div>

                  <form onSubmit={handleWeightSubmit} className="space-y-4">
                    
                    {/* Giant Numeric Input */}
                    <div className="relative">
                      <input
                        ref={weightInputRef}
                        type="number"
                        step="any"
                        inputMode="decimal"
                        enterKeyHint="next"
                        placeholder="0.00"
                        value={rollWeight}
                        onFocus={(e) => {
                          e.currentTarget.select();
                          e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
                        }}
                        onChange={(e) => {
                          setRollWeight(e.target.value);
                          if (weightError) setWeightError('');
                        }}
                        className={`w-full bg-slate-950 text-white font-mono font-black text-5xl py-6 px-6 rounded-2xl border-2 outline-none text-center shadow-inner tracking-tight placeholder:text-slate-800 transition-all ${
                          weightError ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-indigo-500/60 focus:border-indigo-400'
                        }`}
                      />
                      <span className="absolute right-6 top-1/2 -translate-y-1/2 font-mono font-black text-slate-600 text-lg uppercase">
                        KG
                      </span>
                    </div>

                    {weightError && (
                      <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex items-center gap-2">
                        <AlertCircle size={14} className="shrink-0" />
                        <span>{weightError}</span>
                      </div>
                    )}

                    {/* Quick Preset Weight Chips */}
                    <div className="space-y-1.5">
                      <span className="text-[9px] font-black uppercase text-slate-400 block tracking-wider">
                        Quick 1-Tap Weight Presets:
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {['5', '10', '12.5', '15', '20', '25', '30'].map(w => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => {
                              setRollWeight(w);
                              if (weightError) setWeightError('');
                              weightInputRef.current?.focus();
                            }}
                            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-750 text-xs font-black text-slate-200 rounded-xl border border-slate-700 transition-colors cursor-pointer active:scale-95"
                          >
                            {w} kg
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Step 2 Footer Navigation */}
                    <div className="flex items-center justify-between pt-3 border-t border-slate-800/60 gap-3">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="px-4 py-2.5 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft size={14} />
                        <span>Back: Date</span>
                      </button>

                      <button
                        type="submit"
                        className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shadow-lg shadow-indigo-600/30 cursor-pointer"
                      >
                        <span>Next: Choose Measurement (Press Enter)</span>
                        <CornerDownLeft size={14} />
                      </button>
                    </div>

                  </form>

                </div>
              )}

              {/* STEP 3 CONTAINER: Measurement Selection */}
              {currentStep === 3 && (
                <div className="bg-slate-900 border-2 border-indigo-500/40 p-5 rounded-3xl space-y-4 shadow-xl shadow-indigo-950/20 animate-in fade-in">
                  
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                        <Sparkles size={16} className="text-amber-400" />
                        <span>Step 3: Choose Measurement (for {rollWeight || '0.00'} kg)</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Select roll width, then press <strong>Enter</strong> to proceed to Rate entry.
                      </p>
                    </div>
                    <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2.5 py-1 rounded-full font-mono font-bold">
                      3 of 4
                    </span>
                  </div>

                  {/* Active Roll Status Pill */}
                  <div className="p-3 bg-slate-950/90 rounded-2xl border border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400 font-bold">Punching Roll:</span>
                      <span className="text-lg font-black font-mono text-indigo-400">
                        {rollWeight ? `${parseFloat(rollWeight).toFixed(2)} kg` : '0.00 kg'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-xl">
                      <DollarSign size={12} className="text-emerald-400" />
                      <span className="text-xs font-bold text-slate-300">
                        {pastMeasurementRate ? (
                          <>
                            Past Rate: <strong className="text-emerald-400 font-mono">₹{pastMeasurementRate.rate}/kg</strong>
                            <span className="text-[10px] text-slate-400 ml-1">
                              ({new Date(pastMeasurementRate.lastDate).toLocaleDateString('en-IN')})
                            </span>
                          </>
                        ) : (
                          <>
                            Default Rate: <strong className="text-emerald-400 font-mono">₹{commonRate || activeDefaultRate}/kg</strong>
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleMeasurementSubmit} className="space-y-4">
                    
                    {/* Customer Ledger History Suggestions */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-indigo-400 flex items-center gap-1">
                          <History size={11} />
                          <span>Customer's Preferred Widths (From Ledger):</span>
                        </span>
                        {historySuggestions.length > 0 && (
                          <span className="text-[8px] text-slate-500 font-medium animate-pulse">
                            💡 Hold/Long press to remove
                          </span>
                        )}
                      </div>

                      {historySuggestions.length === 0 ? (
                        <div className="text-[10px] text-slate-500 italic bg-slate-950/40 p-2.5 rounded-xl border border-slate-900">
                          No previous width history yet for this client. Select from matrix below.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {historySuggestions.map((m, idx) => {
                            const handleStart = () => {
                              longPressTriggeredRef.current = false;
                              longPressTimerRef.current = setTimeout(() => {
                                longPressTriggeredRef.current = true;
                                if (navigator.vibrate) navigator.vibrate(50);
                                if (onRemoveSpec) onRemoveSpec(customerId, m);
                              }, 600);
                            };

                            const handleEnd = () => {
                              if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                            };

                            const handleClick = (e: React.MouseEvent) => {
                              if (longPressTriggeredRef.current) {
                                e.preventDefault();
                                e.stopPropagation();
                                return;
                              }
                              setRollMeasurement(m);
                            };

                            return (
                              <button
                                key={m}
                                type="button"
                                onMouseDown={handleStart}
                                onTouchStart={handleStart}
                                onMouseUp={handleEnd}
                                onTouchEnd={handleEnd}
                                onMouseLeave={handleEnd}
                                onClick={handleClick}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer select-none active:scale-95 ${
                                  rollMeasurement === m
                                    ? 'bg-emerald-600 border-transparent text-white shadow-lg shadow-emerald-950/40 font-black'
                                    : 'bg-slate-950 hover:bg-slate-850 border-slate-800 text-slate-300'
                                }`}
                              >
                                <span className="text-[9px] bg-emerald-500/20 text-emerald-400 px-1 py-0.2 rounded font-mono font-black">
                                  #{idx + 1}
                                </span>
                                <span>{m}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Fabric Measurement Matrix Grid */}
                    <div className="space-y-2 bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                          <Scissors size={11} className="text-amber-400" />
                          <span>Fabric Measurement Matrix:</span>
                        </span>
                        
                        <div className="flex bg-slate-900 p-0.5 rounded-lg border border-slate-800">
                          {(['inch', 'cm'] as const).map(tab => (
                            <button
                              key={tab}
                              type="button"
                              onClick={() => setMatrixTab(tab)}
                              className={`px-2.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                matrixTab === tab
                                  ? 'bg-indigo-600 text-white shadow'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {tab === 'inch' ? 'Inch (Dia)' : 'CM (Collar/Rib)'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Clickable Matrix Buttons */}
                      <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                        {(matrixTab === 'inch' ? actualInchMeasurements : actualCmMeasurements).map(m => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setRollMeasurement(m)}
                            className={`py-2 rounded-xl text-xs font-black text-center border transition-all cursor-pointer ${
                              rollMeasurement === m
                                ? 'bg-indigo-600 text-white border-transparent shadow-lg shadow-indigo-600/40 ring-2 ring-indigo-400'
                                : 'bg-slate-900 hover:bg-slate-850 text-slate-300 border-slate-800'
                            }`}
                          >
                            {m.replace(' inch', '"').replace(' cm', ' cm')}
                          </button>
                        ))}
                      </div>

                      {/* Custom input */}
                      <div className="pt-2 border-t border-slate-900 flex items-center gap-2">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider shrink-0">Selected/Custom:</span>
                        <input
                          ref={measurementInputRef}
                          type="text"
                          placeholder="e.g. 24.5 inch"
                          value={rollMeasurement}
                          onChange={(e) => setRollMeasurement(e.target.value)}
                          className="flex-1 bg-slate-900 border border-slate-800 text-xs px-3 py-1.5 rounded-xl text-white font-bold placeholder:text-slate-600 outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    {/* Step 3 Footer Navigation */}
                    <div className="flex items-center justify-between pt-3 border-t border-slate-800/60 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentStep(2);
                          setTimeout(() => weightInputRef.current?.focus(), 80);
                        }}
                        className="px-4 py-2.5 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft size={14} />
                        <span>Back: Weight</span>
                      </button>

                      <button
                        type="submit"
                        className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shadow-lg shadow-indigo-600/30 cursor-pointer"
                      >
                        <span>Next: Rate Entry Command (Press Enter)</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>

                  </form>

                </div>
              )}

              {/* STEP 4 CONTAINER: Rate Entering Command */}
              {currentStep === 4 && (
                <div className="bg-slate-900 border-2 border-emerald-500/50 p-5 rounded-3xl space-y-5 shadow-xl shadow-emerald-950/20 animate-in fade-in">
                  
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                        <DollarSign size={16} className="text-emerald-400" />
                        <span>Step 4: Enter Cutting Rate</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Set rate per kg. Pressing <strong>Enter</strong> adds roll to batch and starts next entry directly from <strong>Step 1 (Calendar)</strong>.
                      </p>
                    </div>
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2.5 py-1 rounded-full font-mono font-bold">
                      4 of 4
                    </span>
                  </div>

                  {/* Active Roll Status Summary Card */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-950/90 p-3.5 rounded-2xl border border-slate-800">
                    <div>
                      <span className="text-[9px] font-black uppercase text-slate-500 block">Date</span>
                      <span className="text-xs font-bold text-white font-mono truncate block">
                        {formatDateLabel(customDate).split(',')[0]}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] font-black uppercase text-slate-500 block">Roll Weight</span>
                      <span className="text-xs font-black text-indigo-400 font-mono block">
                        {rollWeight ? `${parseFloat(rollWeight).toFixed(2)} kg` : '0.00 kg'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] font-black uppercase text-slate-500 block">Measurement</span>
                      <span className="text-xs font-bold text-white font-mono block">
                        {rollMeasurement || '24 inch'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] font-black uppercase text-slate-500 block">Roll Total</span>
                      <span className="text-xs font-black text-emerald-400 font-mono block">
                        ₹{((parseFloat(rollWeight) || 0) * (parseFloat(rollRate !== '' ? rollRate : (pastMeasurementRate ? String(pastMeasurementRate.rate) : commonRate)) || activeDefaultRate)).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleRateSubmit} className="space-y-4">
                    
                    {/* Highly Visible Rate Input Box */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                          <DollarSign size={12} className="text-emerald-400" />
                          <span>Cutting Rate (₹ / KG):</span>
                        </label>
                        {pastMeasurementRate && (
                          <span className="text-[10px] font-bold text-indigo-300 bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 rounded-lg">
                            Past for {pastMeasurementRate.lastMeasurement}: ₹{pastMeasurementRate.rate}/kg • {new Date(pastMeasurementRate.lastDate).toLocaleDateString('en-IN')}
                            {pastMeasurementRate.count > 1 ? ` (${pastMeasurementRate.count}×)` : ''}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <span className="absolute left-6 top-1/2 -translate-y-1/2 font-mono font-black text-emerald-400 text-3xl sm:text-4xl select-none">
                          ₹
                        </span>
                        <input
                          ref={rateInputRef}
                          type="number"
                          step="any"
                          inputMode="decimal"
                          enterKeyHint="done"
                          placeholder={(pastMeasurementRate ? pastMeasurementRate.rate : (commonRate || activeDefaultRate)).toString()}
                          value={rollRate !== '' ? rollRate : (pastMeasurementRate ? String(pastMeasurementRate.rate) : commonRate)}
                          onFocus={(e) => {
                            e.currentTarget.select();
                            e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
                          }}
                          onChange={(e) => {
                            setRollRate(e.target.value);
                            if (rateError) setRateError('');
                          }}
                          className={`w-full bg-slate-950 text-white font-mono font-black text-4xl sm:text-5xl py-6 px-16 rounded-2xl border-2 outline-none text-center shadow-inner tracking-tight placeholder:text-slate-700 transition-all ${
                            rateError ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-emerald-500/60 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/20'
                          }`}
                        />
                        <span className="absolute right-6 top-1/2 -translate-y-1/2 font-mono font-black text-slate-600 text-lg uppercase select-none">
                          / KG
                        </span>
                      </div>
                    </div>

                    {rateError && (
                      <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex items-center gap-2">
                        <AlertCircle size={14} className="shrink-0" />
                        <span>{rateError}</span>
                      </div>
                    )}

                    {/* Quick Preset Rate Chips */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black uppercase text-slate-400 block tracking-wider">
                          Quick 1-Tap Rate Presets:
                        </span>
                        {customerId && (
                          <button
                            type="button"
                            onClick={() => setIsRateSuggestionsModalOpen(true)}
                            className="text-[9px] font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer underline"
                          >
                            <History size={10} />
                            <span>Client History</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {/* Exact Customer + Measurement Past Rates */}
                        {pastMeasurementRate && pastMeasurementRate.distinctRates.slice(0, 3).map(opt => (
                          <button
                            key={`meas_past_${opt.rate}`}
                            type="button"
                            onClick={() => {
                              setRollRate(opt.rate.toString());
                              setCommonRate(opt.rate.toString());
                              rateInputRef.current?.focus();
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black font-mono border transition-all cursor-pointer ${
                              (rollRate === opt.rate.toString() || (rollRate === '' && pastMeasurementRate.rate === opt.rate))
                                ? 'bg-indigo-600 text-white border-transparent shadow-md'
                                : 'bg-indigo-950/60 hover:bg-indigo-900/70 text-indigo-200 border-indigo-500/40'
                            }`}
                          >
                            {pastMeasurementRate.lastMeasurement}: ₹{opt.rate} ({opt.count}×)
                          </button>
                        ))}

                        {/* Client Past Suggestions */}
                        {clientRateSuggestions.slice(0, 3).map(s => (
                          <button
                            key={`rate_sug_${s.rate}_${s.fabricType}`}
                            type="button"
                            onClick={() => {
                              setRollRate(s.rate.toString());
                              setCommonRate(s.rate.toString());
                              rateInputRef.current?.focus();
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black font-mono border transition-all cursor-pointer ${
                              (rollRate === s.rate.toString() || (rollRate === '' && !pastMeasurementRate && commonRate === s.rate.toString()))
                                ? 'bg-emerald-600 text-white border-transparent shadow-md'
                                : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            Client Past: ₹{s.rate}
                          </button>
                        ))}

                        {/* Standard Fabric Rate */}
                        {rates[fabricType as keyof FabricRates] && (
                          <button
                            type="button"
                            onClick={() => {
                              const std = (rates[fabricType as keyof FabricRates] || 0).toString();
                              setRollRate(std);
                              setCommonRate(std);
                              rateInputRef.current?.focus();
                            }}
                            className="px-3 py-1.5 bg-indigo-900/40 hover:bg-indigo-900/70 text-indigo-300 border border-indigo-700/50 rounded-xl text-xs font-black font-mono transition-colors cursor-pointer"
                          >
                            Std {fabricType}: ₹{rates[fabricType as keyof FabricRates]}
                          </button>
                        )}

                        {/* Common Price Points */}
                        {['10', '12', '14', '15', '16', '18', '20'].map(r => (
                          <button
                            key={`chip_r_${r}`}
                            type="button"
                            onClick={() => {
                              setRollRate(r);
                              setCommonRate(r);
                              rateInputRef.current?.focus();
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black font-mono border transition-all cursor-pointer ${
                              (rollRate === r || (rollRate === '' && commonRate === r))
                                ? 'bg-emerald-600 text-white border-transparent shadow-md'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                            }`}
                          >
                            ₹{r}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Step 4 Footer Navigation */}
                    <div className="flex items-center justify-between pt-3 border-t border-slate-800/60 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentStep(3);
                          setTimeout(() => measurementInputRef.current?.focus(), 80);
                        }}
                        className="px-4 py-3 bg-slate-800 hover:bg-slate-750 text-slate-300 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft size={14} />
                        <span>Back: Measurement</span>
                      </button>

                      <button
                        type="submit"
                        className="flex-1 py-3 px-6 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-950 cursor-pointer"
                      >
                        <Plus size={16} />
                        <span>Add Roll & Next Date (Press Enter ↵)</span>
                      </button>
                    </div>

                  </form>

                </div>
              )}

            </div>
          ) : entryMode === 'quickBatch' ? (
            /* BATCH ROLL ENTRY MODE (Text Area & Touch Pad + Preferred Widths moved from main form) */
            <div className="bg-slate-900 border border-indigo-500/30 p-5 rounded-3xl space-y-4 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <Layers size={15} className="text-indigo-400" />
                    <span>Batch Roll Entry Mode</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Add multiple rolls quickly via text list or touch pad using Preferred Widths & Active Rate.
                  </p>
                </div>

                <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setQuickBatchSubMode('text')}
                    className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                      quickBatchSubMode === 'text' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Text Area
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickBatchSubMode('touch')}
                    className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                      quickBatchSubMode === 'touch' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Touch Pad
                  </button>
                </div>
              </div>

              {/* Preferred Widths (Ledger History) */}
              <div className="space-y-1.5 bg-slate-950/60 p-3 rounded-2xl border border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-400 flex items-center gap-1">
                    <History size={11} />
                    <span>Preferred Widths (Ledger History):</span>
                  </span>
                  <span className="text-[9px] font-mono text-slate-400">Active: {rollMeasurement || 'None'}</span>
                </div>
                {historySuggestions.length === 0 ? (
                  <span className="text-[10px] text-slate-500 italic block">No previous widths logged for this client yet</span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {historySuggestions.map((m, idx) => (
                      <button
                        key={`qb_width_${m}`}
                        type="button"
                        onClick={() => setRollMeasurement(m)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                          rollMeasurement === m
                            ? 'bg-emerald-600 text-white border-transparent'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-indigo-400'
                        }`}
                      >
                        #{idx + 1} {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {quickBatchSubMode === 'text' ? (
                <div className="space-y-3">
                  <textarea
                    rows={3}
                    value={quickBatchRawText}
                    onChange={(e) => setQuickBatchRawText(e.target.value)}
                    placeholder="Type roll weights separated by spaces or commas e.g.: 10.2, 14.5, 9.8, 12"
                    className="w-full p-3.5 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-2xl text-sm font-mono font-bold text-white outline-none"
                  />
                  {(() => {
                    const parsed = quickBatchRawText
                      .split(/[\s,+/]+/)
                      .map(v => parseFloat(v.trim()))
                      .filter(n => !isNaN(n) && n > 0);
                    const autoRule = calculateMeasurementRate(rollMeasurement, fabricType);
                    const useRate = pastMeasurementRate
                      ? pastMeasurementRate.rate
                      : (autoRule && autoRule.rate > 0 ? autoRule.rate : activeDefaultRate);
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-mono text-slate-300">
                          {parsed.length > 0 ? (
                            <>
                              <strong className="text-indigo-400">{parsed.length} rolls</strong> • {parsed.reduce((a, b) => a + b, 0).toFixed(2)} kg @ ₹{useRate}/kg
                              {pastMeasurementRate && (
                                <span className="ml-1.5 text-[10px] text-emerald-400 font-sans font-bold">
                                  (past rate for {pastMeasurementRate.lastMeasurement})
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-500">Enter weights above to add to batch</span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={parsed.length === 0}
                          onClick={() => {
                            const newRolls: BatchItem[] = parsed.map((w, idx) => ({
                              id: `bi_qb_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                              weight: w,
                              measurement: rollMeasurement || undefined,
                              rate: useRate,
                              paid: false,
                              isCredit: true
                            }));
                            setBatchItems(prev => [...prev, ...newRolls]);
                            setQuickBatchRawText('');
                            setRightPanelTab('batch');
                          }}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus size={14} />
                          <span>Add {parsed.length || ''} Rolls to Batch</span>
                        </button>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-slate-950 p-3 rounded-2xl border border-slate-800">
                    <span className="text-[10px] font-black uppercase text-slate-400">Punched Weight:</span>
                    <span className="text-2xl font-mono font-black text-indigo-400">{quickTouchWeight || '0.00'} kg</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', 'Bksp'].map(k => (
                      <button
                        key={`qtk_${k}`}
                        type="button"
                        onClick={() => {
                          if (k === 'Bksp') setQuickTouchWeight(prev => prev.slice(0, -1));
                          else if (k === '.' && quickTouchWeight.includes('.')) return;
                          else setQuickTouchWeight(prev => prev + k);
                        }}
                        className="py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-sm font-mono font-black border border-slate-700 cursor-pointer"
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setQuickTouchWeight('')}
                      className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-black uppercase cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      disabled={!quickTouchWeight || parseFloat(quickTouchWeight) <= 0}
                      onClick={() => {
                        const w = parseFloat(quickTouchWeight);
                        if (isNaN(w) || w <= 0) return;
                        const autoRule = calculateMeasurementRate(rollMeasurement, fabricType);
                        const useRate = pastMeasurementRate
                          ? pastMeasurementRate.rate
                          : (autoRule && autoRule.rate > 0 ? autoRule.rate : activeDefaultRate);
                        setBatchItems(prev => [
                          ...prev,
                          {
                            id: `bi_qtp_${Date.now()}`,
                            weight: w,
                            measurement: rollMeasurement || undefined,
                            rate: useRate,
                            paid: false,
                            isCredit: true
                          }
                        ]);
                        setQuickTouchWeight('');
                        setRightPanelTab('batch');
                      }}
                      className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Add Roll to Batch</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* AI Handwritten Photo Scanner Section */
            <div className="bg-slate-900 border border-indigo-500/20 p-6 rounded-2xl space-y-5 shadow-xl shadow-indigo-950/20">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-widest text-indigo-400 flex items-center gap-1.5">
                  <Camera size={12} className="text-indigo-400" />
                  <span>AI Handwritten Ledger Scanner</span>
                </h3>
                <span className="text-[9px] bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded uppercase font-black tracking-wider animate-pulse">
                  Gemini Active
                </span>
              </div>

              {!ocrImage ? (
                <div className="border-2 border-dashed border-slate-800 hover:border-indigo-500/40 bg-slate-950/40 hover:bg-slate-950/60 transition-all rounded-2xl p-8 text-center flex flex-col items-center justify-center gap-3 group relative cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleImageChange}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  <div className="p-4 bg-slate-900 group-hover:bg-slate-850 rounded-full text-indigo-400 transition-colors">
                    <Upload size={24} />
                  </div>
                  <div>
                    <p className="text-xs font-black text-slate-300">Take a Photo or Select Ledger Image</p>
                    <p className="text-[10px] text-slate-500 mt-1">Supports camera snapshots on mobile, JPG, PNG up to 10MB</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex gap-4 items-start bg-slate-950/50 p-3 rounded-xl border border-slate-800">
                    <img
                      src={ocrImage}
                      alt="Handwritten ledger preview"
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 object-cover rounded-lg border border-slate-800 bg-slate-900 shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-xs font-black text-slate-300 truncate">ledger_snapshot.jpg</p>
                      <p className="text-[10px] text-slate-500">Image loaded. Ready for digit extraction.</p>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => { setOcrImage(null); setOcrResult(null); }}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[9px] font-black uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          Change Photo
                        </button>
                      </div>
                    </div>
                  </div>

                  {!ocrResult && !isOcrLoading && (
                    <button
                      type="button"
                      onClick={handleRunOcr}
                      className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-950 cursor-pointer"
                    >
                      <Sparkles size={14} className="animate-bounce" />
                      <span>⚡ Extract Handwritten Rolls</span>
                    </button>
                  )}

                  {isOcrLoading && (
                    <div className="bg-slate-950/80 p-6 rounded-xl border border-slate-800 text-center space-y-3">
                      <Loader2 size={24} className="animate-spin text-indigo-400 mx-auto" />
                      <div>
                        <p className="text-xs font-black text-slate-300">Gemini is parsing handwriting...</p>
                        <p className="text-[9px] text-slate-500 mt-1 font-bold">OCR-ing shop ledger, matching columns, reading weights</p>
                      </div>
                    </div>
                  )}

                  {ocrError && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-[10px] flex items-center gap-2">
                      <AlertTriangle size={14} className="shrink-0" />
                      <span>{ocrError}</span>
                    </div>
                  )}

                  {ocrResult && tempOcrRolls.length > 0 && (
                    <div className="space-y-3">
                      <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-1.5">
                        <div className="flex justify-between items-center text-[10px]">
                          <span className="text-slate-500 uppercase font-black">AI Detection Logs:</span>
                          <span className="text-indigo-400 font-bold">Successfully Parsed!</span>
                        </div>
                        {ocrResult.clientName && (
                          <p className="text-xs text-slate-300">
                            👤 Client Name matched: <strong className="text-indigo-300">{ocrResult.clientName}</strong>
                          </p>
                        )}
                        {ocrResult.fabricType && (
                          <p className="text-xs text-slate-300">
                            🧵 Fabric matched: <strong className="text-indigo-300">{ocrResult.fabricType}</strong>
                          </p>
                        )}
                      </div>

                      <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/40">
                        <div className="bg-slate-900 px-3 py-2 border-b border-slate-800 flex items-center justify-between">
                          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            Extracted Roll Entries ({tempOcrRolls.filter(r => r.checked).length} selected)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const allChecked = tempOcrRolls.every(r => r.checked);
                              setTempOcrRolls(tempOcrRolls.map(r => ({ ...r, checked: !allChecked })));
                            }}
                            className="text-[9px] font-bold text-slate-400 hover:text-white uppercase tracking-wider cursor-pointer"
                          >
                            Toggle All
                          </button>
                        </div>

                        <div className="max-h-48 overflow-y-auto divide-y divide-slate-900">
                          {tempOcrRolls.map((roll, rIdx) => (
                            <div key={rIdx} className="p-2.5 flex items-center gap-3 hover:bg-slate-900/40 transition-colors">
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...tempOcrRolls];
                                  updated[rIdx].checked = !updated[rIdx].checked;
                                  setTempOcrRolls(updated);
                                }}
                                className="text-slate-500 hover:text-white transition-colors cursor-pointer"
                              >
                                {roll.checked ? (
                                  <CheckSquare size={15} className="text-emerald-500" />
                                ) : (
                                  <Square size={15} />
                                )}
                              </button>

                              <span className="text-[10px] font-mono text-slate-600 font-bold">
                                #{rIdx + 1}
                              </span>

                              <div className="flex-1 flex gap-2">
                                <div className="w-[45%]">
                                  <span className="text-[8px] text-slate-500 uppercase block font-black leading-none mb-0.5">Weight (kg)</span>
                                  <input
                                    type="number"
                                    value={roll.weight}
                                    onChange={(e) => {
                                      const updated = [...tempOcrRolls];
                                      updated[rIdx].weight = e.target.value;
                                      setTempOcrRolls(updated);
                                    }}
                                    className="w-full bg-slate-900 border border-slate-800 text-[11px] px-2 py-1 rounded text-white font-mono font-bold"
                                  />
                                </div>

                                <div className="w-[30%]">
                                  <span className="text-[8px] text-slate-500 uppercase block font-black leading-none mb-0.5">Width</span>
                                  <input
                                    type="text"
                                    value={roll.measurement}
                                    onChange={(e) => {
                                      const updated = [...tempOcrRolls];
                                      updated[rIdx].measurement = e.target.value;
                                      setTempOcrRolls(updated);
                                    }}
                                    className="w-full bg-slate-900 border border-slate-800 text-[11px] px-2 py-1 rounded text-white font-bold"
                                  />
                                </div>

                                <div className="w-[25%]">
                                  <span className="text-[8px] text-slate-500 uppercase block font-black leading-none mb-0.5">Rate</span>
                                  <input
                                    type="number"
                                    placeholder="Default"
                                    value={roll.rate}
                                    onChange={(e) => {
                                      const updated = [...tempOcrRolls];
                                      updated[rIdx].rate = e.target.value;
                                      setTempOcrRolls(updated);
                                    }}
                                    className="w-full bg-slate-900 border border-slate-800 text-[11px] px-2 py-1 rounded text-white font-mono font-bold placeholder:text-slate-600"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => { setOcrImage(null); setOcrResult(null); setTempOcrRolls([]); }}
                          className="flex-1 py-2 bg-slate-850 hover:bg-slate-800 text-slate-300 rounded-xl font-bold text-[10px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 border border-slate-800 cursor-pointer"
                        >
                          <RefreshCw size={11} />
                          <span>Clear / Reset</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleAppendOcrRolls}
                          className="flex-[2] py-2 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white rounded-xl font-black text-[10px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950 cursor-pointer"
                        >
                          <Plus size={12} />
                          <span>Append Selected to Batch</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Internal Private Note */}
          <div className="mt-auto pt-2">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
              Private Note / Batch Reference
            </label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Combined batch, skipping Sunday night slot billing"
              rows={2}
              className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-bold text-white placeholder:text-slate-500 outline-none resize-none focus:border-indigo-500"
            />
          </div>

        </div>

        {/* Right Side: Saved Entries + Current Batch Rolls Feed, Credit Toggle, Totals, Save Unlock Panel */}
        <div className="w-full lg:w-[42%] bg-slate-900/40 p-5 sm:p-6 flex flex-col justify-between overflow-hidden">
          
          {/* Right Panel Tab Switcher: Saved Entries (DB) vs Current Batch Rolls */}
          <div className="flex-1 flex flex-col overflow-hidden gap-3.5">
            <div className="flex items-center justify-between gap-2 bg-slate-950/90 p-1 rounded-2xl border border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setRightPanelTab('saved')}
                className={`flex-1 py-2 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  rightPanelTab === 'saved'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileText size={13} />
                <span>Saved Entries ({visibleSavedEntries.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setRightPanelTab('batch')}
                className={`flex-1 py-2 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  rightPanelTab === 'batch'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers size={13} />
                <span>Current Batch ({visibleBatchItems.length})</span>
              </button>
            </div>

            {rightPanelTab === 'saved' ? (
              /* SAVED DATABASE ENTRIES — CREDIT IS PLAIN, ONLY PAID STANDS OUT IN GREEN */
              <div className="flex-1 flex flex-col overflow-hidden gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    {statusFilter === 'paid' ? 'Filtered: Paid Entries Only' : 'All Saved Cutting Entries'}
                    <span className="hidden sm:inline text-slate-500 font-bold normal-case ml-2">
                      (↑/↓ move, Enter/Space toggles Paid)
                    </span>
                  </span>
                  {savedPaidEntries.length > 0 && (
                    <span className="text-[10px] font-mono font-bold text-emerald-400 shrink-0">
                      {savedPaidEntries.length} Paid • ₹{savedPaidAmount.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>

                {visibleSavedEntries.length === 0 ? (
                  <div className="flex-1 border border-dashed border-slate-800 rounded-3xl flex flex-col items-center justify-center p-6 text-slate-500 text-center">
                    <CreditCard size={34} className="text-slate-700 stroke-[1.5] mb-2" />
                    <span className="text-xs font-black text-slate-400">
                      {statusFilter === 'paid' ? 'No Paid entries found' : 'No saved cutting entries yet'}
                    </span>
                    <span className="text-[10px] text-slate-500 mt-1 max-w-[240px]">
                      {statusFilter === 'paid'
                        ? 'Switch filter back to "All Entries" and tap "Mark as Paid" on any paid entry.'
                        : 'Save a cutting entry on the left or in the Cutting Entry Form to view it here.'}
                    </span>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto space-y-2.5 pr-1.5 scrollbar-thin">
                    {visibleSavedEntries.map((tx, rowIdx) => {
                      const isPaid = isEntryPaid(tx);
                      return (
                        <div
                          key={tx.id}
                          ref={(el) => { savedRowRefs.current[rowIdx] = el; }}
                          tabIndex={0}
                          onFocus={(e) => {
                            e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              const nextIdx = Math.min(rowIdx + 1, visibleSavedEntries.length - 1);
                              savedRowRefs.current[nextIdx]?.focus();
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              const prevIdx = Math.max(rowIdx - 1, 0);
                              savedRowRefs.current[prevIdx]?.focus();
                            } else if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onToggleCredit?.(tx.id);
                            }
                          }}
                          className={`p-3.5 rounded-2xl border transition-all space-y-2.5 shadow-sm outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 ${
                            isPaid
                              ? PAID_DARK_CARD_CLASS
                              : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-black text-white truncate">
                                  {tx.customerName}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono flex items-center gap-2 flex-wrap">
                                <span className="flex items-center gap-1 text-slate-300 font-bold">
                                  <Calendar size={10} className="text-indigo-400" />
                                  {formatEntryDate(tx)}
                                </span>
                                <span>•</span>
                                <span>{(tx.weight || 0).toFixed(2)} kg @ ₹{tx.rate || 0}/kg</span>
                                {tx.specification && (
                                  <>
                                    <span>•</span>
                                    <span className="text-indigo-300">{tx.specification}</span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0 font-mono">
                              <div className="flex items-center justify-end gap-1.5">
                                <span className={`text-sm font-black ${isPaid ? 'text-emerald-400' : 'text-slate-100'}`}>
                                  ₹{Math.abs(tx.amount || 0).toLocaleString('en-IN')}
                                </span>
                                {isPaid && (
                                  <span className={PAID_CHIP_CLASS}>
                                    PAID
                                  </span>
                                )}
                              </div>
                              <div className="text-[9px] text-slate-500 uppercase font-bold">
                                {tx.fabricType || 'Cutting'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-800/70 gap-2">
                            <span className="text-[10px] text-slate-500 truncate">
                              {tx.note || (isPaid ? 'Paid entry' : 'Cutting entry')}
                            </span>
                            <button
                              type="button"
                              onClick={() => onToggleCredit?.(tx.id)}
                              className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 ${
                                isPaid
                                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                                  : 'bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40'
                              }`}
                            >
                              {isPaid ? (
                                <>
                                  <CreditCard size={12} />
                                  <span>Set as Credit</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 size={12} />
                                  <span>Mark as Paid</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* CURRENT DRAFT BATCH ROLLS — CREDIT IS PLAIN, ONLY PAID STANDS OUT IN GREEN */
              <div className="flex-1 flex flex-col overflow-hidden gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-300 flex items-center gap-2">
                    <span>Rolls Added to Batch</span>
                    <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2.5 py-0.5 rounded-full font-bold">
                      {visibleBatchItems.length} Rolls
                    </span>
                  </h3>
                  
                  {batchItems.length > 0 && (
                    <button
                      onClick={handleClearBatch}
                      className="text-[9px] font-black text-slate-500 hover:text-red-400 uppercase tracking-wider cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {visibleBatchItems.length === 0 ? (
                  <div className="flex-1 border border-dashed border-slate-800 rounded-3xl flex flex-col items-center justify-center p-6 text-slate-500">
                    <Layers size={38} className="text-slate-700 stroke-[1.5] mb-2 animate-pulse" />
                    <span className="text-xs font-black text-slate-400">
                      {statusFilter === 'paid' ? 'No Paid rolls in current batch' : 'Batch is currently empty'}
                    </span>
                    <span className="text-[10px] text-slate-500 text-center mt-1 max-w-[220px]">
                      Follow <strong>Step 1 (Date)</strong> ➔ <strong>Step 2 (Weight)</strong> ➔ <strong>Step 3 (Width)</strong> ➔ <strong>Step 4 (Rate)</strong> to add rolls.
                    </span>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto space-y-2 pr-1.5 scrollbar-thin">
                    {visibleBatchItems.map((item, index) => {
                      const isPaid = isEntryPaid(item);
                      return (
                        <div
                          key={item.id}
                          ref={(el) => { batchRowRefs.current[index] = el; }}
                          tabIndex={0}
                          onFocus={(e) => {
                            e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              const nextIdx = Math.min(index + 1, visibleBatchItems.length - 1);
                              batchRowRefs.current[nextIdx]?.focus();
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              const prevIdx = Math.max(index - 1, 0);
                              batchRowRefs.current[prevIdx]?.focus();
                            } else if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleToggleDraftRollCredit(item.id);
                            }
                          }}
                          className={`p-3 rounded-2xl border transition-all space-y-2 text-xs font-mono shadow-sm outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 ${
                            isPaid
                              ? PAID_DARK_CARD_CLASS
                              : 'bg-slate-900/90 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <span className="text-[10px] font-black bg-indigo-500/10 text-indigo-400 px-2 py-1 rounded-lg">
                                #{index + 1}
                              </span>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-black text-white text-sm">{item.weight.toFixed(2)} kg</span>
                                </div>
                                <span className="text-[10px] text-slate-400 block mt-0.5">
                                  Width: <span className="font-bold text-slate-200">{item.measurement || '24 inch'}</span>
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <div className="text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <span className={`font-black ${isPaid ? 'text-emerald-400' : 'text-slate-100'}`}>
                                    ₹{(item.weight * (item.rate ?? activeDefaultRate)).toLocaleString()}
                                  </span>
                                  {isPaid && (
                                    <span className={PAID_CHIP_CLASS}>
                                      PAID
                                    </span>
                                  )}
                                </div>
                                <div className="text-[9px] text-slate-500">
                                  @ ₹{item.rate ?? activeDefaultRate}/kg
                                </div>
                              </div>

                              <button
                                onClick={() => handleDeleteRoll(item.id)}
                                className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                title="Remove Roll"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          <div className="flex justify-end pt-1.5 border-t border-slate-800/70">
                            <button
                              type="button"
                              onClick={() => handleToggleDraftRollCredit(item.id)}
                              className={`px-3 py-1 rounded-xl font-sans text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                                isPaid
                                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                                  : 'bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40'
                              }`}
                            >
                              {isPaid ? (
                                <>
                                  <CreditCard size={11} />
                                  <span>Set as Credit</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 size={11} />
                                  <span>Mark as Paid</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Interactive Summaries & Save Lock/Unlock Action */}
          <div className="mt-6 space-y-4 pt-4 border-t border-slate-800">
            
            {/* Accumulator Panel */}
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl grid grid-cols-2 gap-4 shadow-sm">
              <div className="space-y-0.5">
                <span className="text-[9px] font-black uppercase text-slate-400 block">
                  Total Cumulative Weight:
                </span>
                <span className="text-2xl font-black font-mono text-white">
                  {totalWeight.toFixed(2)} <span className="text-xs text-slate-400">kg</span>
                </span>
              </div>
              <div className="space-y-0.5 text-right">
                <span className="text-[9px] font-black uppercase text-slate-400 block">
                  Total Batch Value:
                </span>
                <span className="text-2xl font-black font-mono text-emerald-400">
                  ₹{totalCost.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Save Status & Lock Banner */}
            {!isSaveUnlocked ? (
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-300 rounded-2xl text-[11px] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock size={14} className="text-amber-400 shrink-0" />
                  <span>
                    <strong>Save Locked:</strong> {!customerId ? 'Select a customer' : 'Add at least 1 roll to unlock'}
                  </span>
                </div>
                <span className="text-[9px] uppercase font-bold bg-amber-500/20 px-2 py-0.5 rounded">
                  Pending Data
                </span>
              </div>
            ) : (
              <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-2xl text-[11px] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Unlock size={14} className="text-emerald-400 shrink-0" />
                  <span>
                    <strong>Save Unlocked:</strong> Ready to post {batchItems.length} rolls to ledger
                  </span>
                </div>
                <span className="text-[9px] uppercase font-bold bg-emerald-500/20 px-2 py-0.5 rounded font-mono">
                  All Data Entered
                </span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer"
              >
                Cancel
              </button>
              
              <button
                type="button"
                onClick={handleSave}
                disabled={!isSaveUnlocked}
                className={`flex-1 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer ${
                  isSaveUnlocked
                    ? 'bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 text-white shadow-emerald-950 active:scale-[0.99]'
                    : 'bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed opacity-60'
                }`}
              >
                {isSaveUnlocked ? (
                  <>
                    <Save size={16} />
                    <span>Save & Post to Ledger ({batchItems.length} Rolls)</span>
                  </>
                ) : (
                  <>
                    <Lock size={15} />
                    <span>Save Locked (Complete Entry)</span>
                  </>
                )}
              </button>
            </div>

          </div>

        </div>

      </div>

      {/* Rate Suggestions Popup Modal */}
      {isRateSuggestionsModalOpen && customerId && (
        <RateSuggestionsModal
          isOpen={isRateSuggestionsModalOpen}
          onClose={() => setIsRateSuggestionsModalOpen(false)}
          customer={customers.find(c => c.id === customerId) || null}
          transactions={transactions}
          currentFabricType={fabricType}
          standardRates={rates}
          onSelectRate={(rateVal, fabType) => {
            applyActiveRate(rateVal.toString());
            setRollRate(rateVal.toString());
            if (fabType && Object.keys(rates).includes(fabType)) {
              setFabricType(fabType);
            }
          }}
        />
      )}

    </div>
  );
}
