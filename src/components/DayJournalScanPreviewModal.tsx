import React, { useState, useRef } from 'react';
import { 
  X, 
  Upload, 
  Camera, 
  Check, 
  Trash2, 
  Plus, 
  AlertCircle, 
  CheckCircle2, 
  FileText, 
  User, 
  Scissors, 
  DollarSign, 
  Calendar,
  Sparkles,
  RefreshCw,
  ZoomIn,
  Ruler
} from 'lucide-react';
import { Customer, Transaction, FabricRates } from '../types';

export interface ParsedJournalEntry {
  id: string;
  clientName: string;
  matchedCustomerId: string | 'NEW' | 'CASH_MISC';
  entryType: 'Cutting' | 'Cash';
  weights: number[]; // e.g. [19.6, 30.6]
  weightInput: string; // e.g. "19.6, 30.6"
  measurement: string; // e.g. "3.5" or "20 inch"
  rate: number;
  calculatedAmount: number;
  fabricType: string;
  note: string;
  selected: boolean;
}

interface DayJournalScanPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  customers: Customer[];
  rates: FabricRates;
  defaultDate: string;
  onConfirmSave: (data: {
    journalDate: string;
    entries: ParsedJournalEntry[];
    newClientsToCreate: string[];
  }) => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  theme: 'light' | 'dark';
}

export default function DayJournalScanPreviewModal({
  isOpen,
  onClose,
  customers,
  rates,
  defaultDate,
  onConfirmSave,
  showToast,
  theme
}: DayJournalScanPreviewModalProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [journalDate, setJournalDate] = useState<string>(defaultDate);
  const [parsedEntries, setParsedEntries] = useState<ParsedJournalEntry[]>([]);
  const [newClientInputs, setNewClientInputs] = useState<{ [id: string]: string }>({});
  const [isImageZoomed, setIsImageZoomed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  // Auto-match client name from handwritten string to existing customers list
  const findMatchingCustomerId = (rawName: string): string | 'NEW' | 'CASH_MISC' => {
    if (!rawName) return 'NEW';
    const cleaned = rawName.trim().toLowerCase();
    
    if (cleaned === 'cash' || cleaned.includes('cash receipt') || cleaned.includes('cash pay')) {
      return 'CASH_MISC';
    }

    // Exact or partial name match
    const found = customers.find(c => {
      const cName = c.name.toLowerCase();
      return cName === cleaned || cName.includes(cleaned) || cleaned.includes(cName);
    });

    return found ? found.id : 'NEW';
  };

  const handleImageUpload = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = e.target?.result as string;
      setImageSrc(base64);
      await analyzeImageWithGemini(base64);
    };
    reader.readAsDataURL(file);
  };

  const analyzeImageWithGemini = async (base64Image: string) => {
    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/extract-handwritten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64Image })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to scan handwritten day journal sheet');
      }

      const result = await response.json();
      
      // Parse extracted journal date if present (e.g. "12/08" -> current year 12/08)
      if (result.journalDate) {
        const dateStr = result.journalDate.trim();
        if (dateStr.includes('/')) {
          const parts = dateStr.split('/');
          if (parts.length >= 2) {
            const day = parts[0].padStart(2, '0');
            const month = parts[1].padStart(2, '0');
            const year = parts.length === 3 ? (parts[2].length === 2 ? `20${parts[2]}` : parts[2]) : new Date().getFullYear();
            setJournalDate(`${year}-${month}-${day}`);
          }
        } else if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
          setJournalDate(dateStr);
        }
      }

      // Convert extracted client entries into editable state
      const entriesToSet: ParsedJournalEntry[] = [];
      const rawList = result.clientEntries || [];

      if (rawList.length > 0) {
        rawList.forEach((item: any, idx: number) => {
          const rawName = item.clientName || `Client #${idx + 1}`;
          const isCash = item.entryType === 'Cash' || rawName.toLowerCase().includes('cash');
          const matchedId = findMatchingCustomerId(rawName);

          const weightsArr: number[] = Array.isArray(item.weights) && item.weights.length > 0 
            ? item.weights.filter((w: any) => typeof w === 'number' && !isNaN(w))
            : (item.amount ? [item.amount] : [0]);

          const weightStr = weightsArr.join(', ');
          const totalWeight = weightsArr.reduce((a: number, b: number) => a + b, 0);

          // Get default rate
          let defaultRate = item.rate || 0;
          if (!defaultRate && !isCash) {
            const matchedCust = customers.find(c => c.id === matchedId);
            const fabricKey = item.fabricType || 'Rib 1x1';
            defaultRate = (matchedCust?.customRates && matchedCust.customRates[fabricKey]) 
              ? matchedCust.customRates[fabricKey] 
              : (rates[fabricKey] || 430);
          }

          const calcAmount = isCash 
            ? (item.amount || totalWeight || 0)
            : Math.round(totalWeight * defaultRate);

          entriesToSet.push({
            id: `entry_${Date.now()}_${idx}`,
            clientName: rawName,
            matchedCustomerId: matchedId,
            entryType: isCash ? 'Cash' : 'Cutting',
            weights: weightsArr,
            weightInput: weightStr,
            measurement: item.measurement || '3.5',
            rate: defaultRate,
            calculatedAmount: calcAmount,
            fabricType: item.fabricType || 'Rib 1x1',
            note: item.note || '',
            selected: true
          });
        });
      } else if (result.rolls && result.rolls.length > 0) {
        // Fallback for single client sheet
        const clientName = result.clientName || 'Walk-in Client';
        const matchedId = findMatchingCustomerId(clientName);
        const weights = result.rolls.map((r: any) => r.weight).filter((w: any) => typeof w === 'number');
        const totalW = weights.reduce((a: number, b: number) => a + b, 0);
        const defaultRate = rates['Rib 1x1'] || 430;

        entriesToSet.push({
          id: `entry_${Date.now()}_0`,
          clientName: clientName,
          matchedCustomerId: matchedId,
          entryType: 'Cutting',
          weights: weights,
          weightInput: weights.join(', '),
          measurement: result.rolls[0]?.measurement || '3.5',
          rate: defaultRate,
          calculatedAmount: Math.round(totalW * defaultRate),
          fabricType: result.fabricType || 'Rib 1x1',
          note: result.note || '',
          selected: true
        });
      }

      setParsedEntries(entriesToSet);
      showToast(`✨ Gemini extracted ${entriesToSet.length} client entries from day journal!`, 'success');
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Failed to analyze journal sheet', 'error');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleUpdateEntry = (id: string, updates: Partial<ParsedJournalEntry>) => {
    setParsedEntries(prev => prev.map(item => {
      if (item.id !== id) return item;

      const updated = { ...item, ...updates };

      // Re-parse weights input if changed
      if (updates.weightInput !== undefined) {
        const parts = updates.weightInput
          .split(/[\s,+/]+/)
          .map(p => parseFloat(p.trim()))
          .filter(p => !isNaN(p));
        updated.weights = parts;
      }

      // Recalculate amount
      const totalW = updated.weights.reduce((a, b) => a + b, 0);
      if (updated.entryType === 'Cash') {
        updated.calculatedAmount = updated.rate || totalW || updated.calculatedAmount || 0;
      } else {
        updated.calculatedAmount = Math.round(totalW * (updated.rate || 0));
      }

      return updated;
    }));
  };

  const handleToggleSelectAll = (select: boolean) => {
    setParsedEntries(prev => prev.map(e => ({ ...e, selected: select })));
  };

  const handleAddEntryRow = () => {
    const newEntry: ParsedJournalEntry = {
      id: `entry_manual_${Date.now()}`,
      clientName: 'New Client Entry',
      matchedCustomerId: 'NEW',
      entryType: 'Cutting',
      weights: [5.0],
      weightInput: '5.0',
      measurement: '3.5',
      rate: rates['Rib 1x1'] || 430,
      calculatedAmount: 2150,
      fabricType: 'Rib 1x1',
      note: 'Manual entry',
      selected: true
    };
    setParsedEntries(prev => [...prev, newEntry]);
  };

  const handleRemoveEntry = (id: string) => {
    setParsedEntries(prev => prev.filter(e => e.id !== id));
  };

  const selectedEntries = parsedEntries.filter(e => e.selected);
  const totalWeightSum = selectedEntries
    .filter(e => e.entryType === 'Cutting')
    .reduce((acc, e) => acc + e.weights.reduce((a, b) => a + b, 0), 0);

  const totalAmountSum = selectedEntries.reduce((acc, e) => acc + e.calculatedAmount, 0);

  const handleFinalSave = () => {
    if (selectedEntries.length === 0) {
      showToast('Please select at least one entry to save to journal', 'error');
      return;
    }

    const newClientsList: string[] = [];
    selectedEntries.forEach(entry => {
      if (entry.matchedCustomerId === 'NEW' && entry.clientName && entry.clientName.trim()) {
        const cleanName = entry.clientName.trim();
        if (!newClientsList.includes(cleanName)) {
          newClientsList.push(cleanName);
        }
      }
    });

    onConfirmSave({
      journalDate,
      entries: selectedEntries,
      newClientsToCreate: newClientsList
    });
  };

  const isDark = theme === 'dark';
  const modalBg = isDark ? 'bg-slate-900 text-white border-slate-800' : 'bg-white text-slate-900 border-slate-200';
  const inputBg = isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md overflow-y-auto">
      <div className={`w-full max-w-6xl rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[95vh] ${modalBg}`}>
        
        {/* Header */}
        <div className="p-4 sm:p-6 bg-gradient-to-r from-indigo-700 via-indigo-800 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center backdrop-blur-md">
              <Sparkles className="text-amber-300 animate-pulse" size={20} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight">AI Day Journal Sheet Reader</h2>
              <p className="text-xs text-indigo-200 font-medium">Extract handwritten client entries & preview before saving to journal</p>
            </div>
          </div>

          <button 
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          
          {/* STEP 1: IMAGE UPLOAD / DROP AREA */}
          {!imageSrc ? (
            <div className="border-2 border-dashed border-indigo-300 dark:border-indigo-900/60 rounded-3xl p-8 sm:p-12 text-center bg-indigo-50/50 dark:bg-indigo-950/20 space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-xl shadow-indigo-600/30">
                <Camera size={28} />
              </div>
              <div>
                <h3 className="text-base font-black text-indigo-950 dark:text-indigo-200">
                  Upload or Capture Handwritten Day Journal Sheet
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                  Upload a photo of your handwritten shop ledger page (Tiruppur job work style). Gemini AI will extract all clients, roll weights, cut sizes, and cash entries!
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
                >
                  <Upload size={16} />
                  <span>Choose Photo / Take Picture</span>
                </button>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  accept="image/*" 
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImageUpload(file);
                  }} 
                  className="hidden" 
                />
              </div>
            </div>
          ) : isAnalyzing ? (
            <div className="p-12 text-center space-y-4 bg-indigo-50/50 dark:bg-slate-800/50 rounded-3xl border border-indigo-200 dark:border-slate-700">
              <div className="w-16 h-16 rounded-full border-4 border-indigo-600 border-t-transparent animate-spin mx-auto"></div>
              <div>
                <h3 className="text-base font-black text-indigo-900 dark:text-indigo-200">
                  Reading Handwritten Journal Image...
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Gemini AI is parsing client names, fractions (weights/sizes), and cash payments...
                </p>
              </div>
            </div>
          ) : (
            /* STEP 2: SPLIT INTERACTIVE PREVIEW VIEW (MANDATORY PREVIEW BEFORE SAVE) */
            <div className="space-y-6">
              
              {/* Top Controls Bar: Date & Re-scan */}
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-indigo-50/80 dark:bg-slate-800/80 border border-indigo-100 dark:border-slate-700">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 font-bold text-xs text-indigo-950 dark:text-indigo-200">
                    <Calendar size={16} className="text-indigo-600" />
                    <span>Journal Sheet Date:</span>
                  </div>
                  <input 
                    type="date"
                    value={journalDate}
                    onChange={(e) => setJournalDate(e.target.value)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold font-mono outline-none border ${inputBg}`}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsImageZoomed(!isImageZoomed)}
                    className="px-3 py-1.5 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-600 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ZoomIn size={14} />
                    <span>{isImageZoomed ? 'Hide Photo' : 'Toggle Photo Zoom'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setImageSrc(null);
                      setParsedEntries([]);
                    }}
                    className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={14} />
                    <span>Scan Another Sheet</span>
                  </button>
                </div>
              </div>

              {/* Collapsible Image Zoom Viewer */}
              {isImageZoomed && imageSrc && (
                <div className="relative rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 max-h-80 bg-slate-950 flex items-center justify-center p-2">
                  <img src={imageSrc} alt="Handwritten Journal" className="max-h-72 object-contain rounded-xl" />
                  <span className="absolute bottom-3 left-3 px-2.5 py-1 bg-black/70 text-white text-[10px] rounded-lg backdrop-blur-md">
                    Original Handwritten Journal Reference
                  </span>
                </div>
              )}

              {/* Table Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                    Parsed Entries ({parsedEntries.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleSelectAll(true)}
                      className="px-2 py-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => handleToggleSelectAll(false)}
                      className="px-2 py-1 text-[10px] font-bold text-slate-500 hover:underline cursor-pointer"
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddEntryRow}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Missing Entry Row</span>
                </button>
              </div>

              {/* Extracted Client Entries Table */}
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className={`border-b text-[10px] font-black uppercase tracking-wider ${
                    isDark ? 'bg-slate-800/90 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}>
                    <tr>
                      <th className="p-3 w-10 text-center">Include</th>
                      <th className="p-3 min-w-[180px]">Client / Party Name</th>
                      <th className="p-3 w-28">Entry Type</th>
                      <th className="p-3 min-w-[140px]">Weights (kg)</th>
                      <th className="p-3 w-28">Size / Cut</th>
                      <th className="p-3 w-28">Rate (₹/kg)</th>
                      <th className="p-3 w-32 text-right">Amount (₹)</th>
                      <th className="p-3 w-12 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {parsedEntries.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-slate-400 italic">
                          No client entries parsed yet. Try re-scanning or add entry manually.
                        </td>
                      </tr>
                    ) : (
                      parsedEntries.map((entry, idx) => {
                        const isCash = entry.entryType === 'Cash';
                        return (
                          <tr 
                            key={entry.id}
                            className={`transition-colors ${
                              entry.selected 
                                ? (isDark ? 'bg-slate-900/80 hover:bg-slate-800/60' : 'bg-white hover:bg-slate-50')
                                : (isDark ? 'bg-slate-950/40 opacity-50' : 'bg-slate-50/50 opacity-50')
                            }`}
                          >
                            {/* Checkbox */}
                            <td className="p-3 text-center">
                              <input 
                                type="checkbox"
                                checked={entry.selected}
                                onChange={(e) => handleUpdateEntry(entry.id, { selected: e.target.checked })}
                                className="w-4 h-4 rounded text-indigo-600 cursor-pointer"
                              />
                            </td>

                            {/* Client Name Selection */}
                            <td className="p-3">
                              <div className="space-y-1">
                                <input 
                                  type="text"
                                  value={entry.clientName}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const matched = findMatchingCustomerId(val);
                                    handleUpdateEntry(entry.id, { clientName: val, matchedCustomerId: matched });
                                  }}
                                  placeholder="Client Name"
                                  className={`w-full px-2.5 py-1.5 rounded-xl font-bold border outline-none ${inputBg}`}
                                />
                                <div className="flex items-center gap-1.5 text-[10px]">
                                  <span className="text-slate-400">Maps to:</span>
                                  <select
                                    value={entry.matchedCustomerId}
                                    onChange={(e) => {
                                      const selectedId = e.target.value as any;
                                      let nameToSet = entry.clientName;
                                      if (selectedId !== 'NEW' && selectedId !== 'CASH_MISC') {
                                        const c = customers.find(item => item.id === selectedId);
                                        if (c) nameToSet = c.name;
                                      }
                                      handleUpdateEntry(entry.id, { matchedCustomerId: selectedId, clientName: nameToSet });
                                    }}
                                    className={`px-1.5 py-0.5 rounded-lg border text-[10px] font-bold ${inputBg}`}
                                  >
                                    <option value="NEW">✨ Create New Client "{entry.clientName}"</option>
                                    <option value="CASH_MISC">💵 Cash Miscellaneous Entry</option>
                                    {customers.map(c => (
                                      <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            </td>

                            {/* Entry Type */}
                            <td className="p-3">
                              <select
                                value={entry.entryType}
                                onChange={(e) => {
                                  const t = e.target.value as 'Cutting' | 'Cash';
                                  handleUpdateEntry(entry.id, { entryType: t });
                                }}
                                className={`w-full px-2 py-1.5 rounded-xl font-bold border text-xs ${
                                  entry.entryType === 'Cash' 
                                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30' 
                                    : 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
                                }`}
                              >
                                <option value="Cutting">✂️ Cutting</option>
                                <option value="Cash">💵 Cash</option>
                              </select>
                            </td>

                            {/* Roll Weights Input */}
                            <td className="p-3">
                              {isCash ? (
                                <span className="text-slate-400 text-[10px] italic">N/A (Cash Entry)</span>
                              ) : (
                                <div className="space-y-1">
                                  <input 
                                    type="text"
                                    value={entry.weightInput}
                                    onChange={(e) => handleUpdateEntry(entry.id, { weightInput: e.target.value })}
                                    placeholder="e.g. 19.6, 30.6"
                                    className={`w-full px-2.5 py-1.5 rounded-xl font-mono font-bold border outline-none ${inputBg}`}
                                  />
                                  <div className="text-[9px] text-slate-400 font-mono">
                                    Total: <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                      {entry.weights.reduce((a, b) => a + b, 0).toFixed(2)} kg
                                    </span> ({entry.weights.length} rolls)
                                  </div>
                                </div>
                              )}
                            </td>

                            {/* Size / Cut */}
                            <td className="p-3">
                              {isCash ? (
                                <span className="text-slate-400 text-[10px] italic">-</span>
                              ) : (
                                <input 
                                  type="text"
                                  value={entry.measurement}
                                  onChange={(e) => handleUpdateEntry(entry.id, { measurement: e.target.value })}
                                  placeholder="e.g. 3.5"
                                  className={`w-full px-2 py-1.5 rounded-xl font-mono font-bold border outline-none ${inputBg}`}
                                />
                              )}
                            </td>

                            {/* Rate */}
                            <td className="p-3">
                              {isCash ? (
                                <span className="text-slate-400 text-[10px] italic">-</span>
                              ) : (
                                <input 
                                  type="number"
                                  value={entry.rate || ''}
                                  onChange={(e) => handleUpdateEntry(entry.id, { rate: parseFloat(e.target.value) || 0 })}
                                  placeholder="Rate/kg"
                                  className={`w-full px-2 py-1.5 rounded-xl font-mono font-bold border outline-none ${inputBg}`}
                                />
                              )}
                            </td>

                            {/* Calculated Amount */}
                            <td className="p-3 text-right">
                              <input 
                                type="number"
                                value={entry.calculatedAmount || ''}
                                onChange={(e) => handleUpdateEntry(entry.id, { calculatedAmount: parseFloat(e.target.value) || 0 })}
                                className={`w-full px-2 py-1.5 text-right rounded-xl font-mono font-black border outline-none ${
                                  isCash ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                                } ${inputBg}`}
                              />
                            </td>

                            {/* Action */}
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveEntry(entry.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Summary Footer Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex flex-wrap items-center justify-between gap-4 shadow-xl">
                <div className="flex flex-wrap items-center gap-6 text-xs font-mono">
                  <div>
                    <span className="text-slate-400 block text-[9px] font-sans font-bold uppercase">Selected Entries</span>
                    <span className="text-lg font-black">{selectedEntries.length} items</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9px] font-sans font-bold uppercase">Total Fabric Weight</span>
                    <span className="text-lg font-black text-emerald-400">{totalWeightSum.toFixed(2)} kg</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9px] font-sans font-bold uppercase">Total Calculated Day Bill</span>
                    <span className="text-lg font-black text-amber-300">₹{totalAmountSum.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl text-xs font-bold transition-all cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={handleFinalSave}
                    disabled={selectedEntries.length === 0}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
                  >
                    <CheckCircle2 size={16} />
                    <span>Confirm & Save All Entries to Journal</span>
                  </button>
                </div>
              </div>

            </div>
          )}

        </div>

      </div>
    </div>
  );
}
