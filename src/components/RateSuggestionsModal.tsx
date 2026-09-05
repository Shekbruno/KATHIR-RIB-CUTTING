import React, { useState } from 'react';
import { X, History, Sparkles, Check, DollarSign, Calendar, Tag, ArrowRight, Save, Clock, ChevronRight, Filter } from 'lucide-react';
import { Customer, Transaction, FabricRates } from '../types';

interface RateHistoryEntry {
  rate: number;
  fabricType: string;
  count: number;
  lastUsedDate: string;
  lastSpecification?: string;
  lastWeight?: number;
}

interface RateSuggestionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer | null;
  transactions: Transaction[];
  currentFabricType: string;
  standardRates: FabricRates;
  onSelectRate: (rate: number, fabricType?: string) => void;
  onSaveCustomerCustomRate?: (customerId: string, fabricType: string, rate: number) => void;
}

export default function RateSuggestionsModal({
  isOpen,
  onClose,
  customer,
  transactions,
  currentFabricType,
  standardRates,
  onSelectRate,
  onSaveCustomerCustomRate
}: RateSuggestionsModalProps) {
  const [selectedFabricFilter, setSelectedFabricFilter] = useState<string>('ALL');
  const [savingFabric, setSavingFabric] = useState<string>('');
  const [savingRateValue, setSavingRateValue] = useState<string>('');

  if (!isOpen || !customer) return null;

  // Filter cutting transactions for this customer
  const clientTxs = transactions.filter(
    t => t.customerId === customer.id && t.type === 'cutting' && t.rate && t.rate > 0
  );

  // Group by (rate + fabricType) or rate
  const rateMap = new Map<string, RateHistoryEntry>();

  clientTxs.forEach(tx => {
    const rateVal = tx.rate!;
    const fabric = tx.fabricType || 'Custom';
    const key = `${fabric}_${rateVal}`;

    const existing = rateMap.get(key);
    if (!existing) {
      rateMap.set(key, {
        rate: rateVal,
        fabricType: fabric,
        count: 1,
        lastUsedDate: tx.createdAt,
        lastSpecification: tx.specification,
        lastWeight: tx.weight
      });
    } else {
      existing.count += 1;
      if (new Date(tx.createdAt).getTime() > new Date(existing.lastUsedDate).getTime()) {
        existing.lastUsedDate = tx.createdAt;
        existing.lastSpecification = tx.specification || existing.lastSpecification;
        existing.lastWeight = tx.weight || existing.lastWeight;
      }
    }
  });

  const rateHistoryEntries = Array.from(rateMap.values()).sort((a, b) => {
    // Sort by recency first
    return new Date(b.lastUsedDate).getTime() - new Date(a.lastUsedDate).getTime();
  });

  const filteredHistory = selectedFabricFilter === 'ALL'
    ? rateHistoryEntries
    : rateHistoryEntries.filter(e => e.fabricType.toLowerCase() === selectedFabricFilter.toLowerCase());

  // Recent job work entries (last 15 cutting transactions for this customer)
  const recentJobWorks = [...clientTxs]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 15);

  const handleApplyRate = (rate: number, fabricType?: string) => {
    onSelectRate(rate, fabricType);
    onClose();
  };

  const handleSaveCustomRate = (fabric: string) => {
    const num = parseFloat(savingRateValue);
    if (!isNaN(num) && num > 0 && onSaveCustomerCustomRate) {
      onSaveCustomerCustomRate(customer.id, fabric, num);
      setSavingFabric('');
      setSavingRateValue('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-indigo-600 via-indigo-700 to-indigo-800 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/10 rounded-2xl backdrop-blur-md">
              <History size={22} className="text-indigo-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black tracking-tight">{customer.name}</h2>
                <span className="px-2 py-0.5 bg-indigo-500/30 text-indigo-100 rounded-full text-[10px] font-bold uppercase tracking-wider border border-indigo-400/30">
                  Rate History
                </span>
              </div>
              <p className="text-xs text-indigo-100 opacity-90 mt-0.5">
                Past negotiated prices & recent job work rate suggestions
              </p>
            </div>
          </div>
          
          <button
            onClick={onClose}
            className="p-2 text-indigo-200 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">

          {/* 1. Negotiated Special Rate Banner for this Customer */}
          {customer.customRates && Object.keys(customer.customRates).length > 0 && (
            <div className="p-4 bg-amber-500/10 dark:bg-amber-500/20 border border-amber-500/30 rounded-2xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <Sparkles size={14} className="text-amber-500" />
                  <span>Fixed Negotiated Special Rates for {customer.name}</span>
                </span>
                <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950 px-2 py-0.5 rounded-full">
                  Saved Preference
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                {Object.entries(customer.customRates).map(([fabric, rateVal]) => {
                  const numRate = Number(rateVal);
                  const isCurrent = fabric === currentFabricType;
                  return (
                    <button
                      key={fabric}
                      type="button"
                      onClick={() => handleApplyRate(numRate, fabric)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isCurrent
                          ? 'bg-amber-500 text-white border-transparent shadow-md'
                          : 'bg-white dark:bg-slate-800 border-amber-200 dark:border-amber-900/50 hover:border-amber-500/50 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">{fabric}</span>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className="text-base font-black font-mono">₹{numRate}/kg</span>
                        <span className="text-[9px] font-black underline">Use Rate →</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. Fabric Filter Bar & History Summary */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Filter size={13} className="text-indigo-500" />
                <span>Historical Rates Used for {customer.name} ({rateHistoryEntries.length})</span>
              </label>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSelectedFabricFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                    selectedFabricFilter === 'ALL'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  All Fabrics
                </button>
                {Object.keys(standardRates).map(fab => (
                  <button
                    key={fab}
                    type="button"
                    onClick={() => setSelectedFabricFilter(fab)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                      selectedFabricFilter === fab
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {fab}
                  </button>
                ))}
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/10 space-y-2">
                <History size={28} className="mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  No previous rate records found for {selectedFabricFilter === 'ALL' ? 'this client' : selectedFabricFilter}.
                </p>
                <p className="text-[10px] text-slate-400">
                  Standard system rate for {currentFabricType} is <span className="font-bold text-emerald-600 font-mono">₹{standardRates[currentFabricType] || 0}/kg</span>.
                </p>
                <button
                  type="button"
                  onClick={() => handleApplyRate(standardRates[currentFabricType] || 0, currentFabricType)}
                  className="mt-2 px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 transition-colors cursor-pointer"
                >
                  Apply Standard Rate (₹{standardRates[currentFabricType] || 0})
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredHistory.map((entry, idx) => {
                  const isMatchingActiveFabric = entry.fabricType === currentFabricType;
                  const stdRate = standardRates[entry.fabricType] || 0;
                  const rateDiff = entry.rate - stdRate;

                  return (
                    <div
                      key={`${entry.fabricType}_${entry.rate}_${idx}`}
                      className={`p-3.5 rounded-2xl border transition-all hover:shadow-md flex flex-col justify-between space-y-2 ${
                        isMatchingActiveFabric
                          ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/60'
                          : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200/60 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">
                              {entry.fabricType}
                            </span>
                            {isMatchingActiveFabric && (
                              <span className="text-[8px] bg-emerald-500 text-white font-bold px-1.5 py-0.2 rounded-full uppercase">
                                Active Selection
                              </span>
                            )}
                          </div>
                          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-0.5">
                            ₹{entry.rate}
                            <span className="text-xs font-normal text-slate-400"> / kg</span>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-[9px] font-bold text-slate-400 block">Used {entry.count} time{entry.count > 1 ? 's' : ''}</span>
                          {stdRate > 0 && (
                            <span className={`text-[8px] font-mono font-bold ${
                              rateDiff === 0 ? 'text-slate-400' : rateDiff < 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'
                            }`}>
                              {rateDiff === 0 ? 'Matches Std' : rateDiff < 0 ? `-₹${Math.abs(rateDiff)} vs Std` : `+₹${rateDiff} vs Std`}
                            </span>
                          )}
                        </div>
                      </div>

                      {entry.lastSpecification && (
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 p-1.5 rounded-lg border border-slate-200/10">
                          Last width/spec: <span className="font-bold text-slate-700 dark:text-slate-200">{entry.lastSpecification}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1 border-t border-slate-200/10 text-[9px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <Clock size={10} />
                          <span>Last: {new Date(entry.lastUsedDate).toLocaleDateString()}</span>
                        </span>

                        <button
                          type="button"
                          onClick={() => handleApplyRate(entry.rate, entry.fabricType)}
                          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-lg transition-all flex items-center gap-1 cursor-pointer shadow-sm"
                        >
                          <span>Apply Rate</span>
                          <ArrowRight size={10} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Detailed Recent Job Work Entries Timeline */}
          {recentJobWorks.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200/10">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Clock size={13} className="text-emerald-500" />
                  <span>Recent Job Work Entries for {customer.name}</span>
                </label>
                <span className="text-[9px] text-slate-400 font-mono">Last {recentJobWorks.length} entries</span>
              </div>

              <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                {recentJobWorks.map(tx => (
                  <div
                    key={tx.id}
                    className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/10 hover:border-indigo-500/30 transition-all flex items-center justify-between text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{tx.fabricType || 'Custom'}</span>
                        <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">₹{tx.rate}/kg</span>
                        {tx.specification && (
                          <span className="text-[9px] bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1.5 py-0.2 rounded font-mono">
                            {tx.specification}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {new Date(tx.createdAt).toLocaleDateString()} • {tx.weight} kg • ₹{tx.amount.toLocaleString()} total
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleApplyRate(tx.rate!, tx.fabricType)}
                      className="px-2.5 py-1 bg-slate-200 hover:bg-indigo-600 hover:text-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold rounded-lg transition-colors cursor-pointer"
                    >
                      Use ₹{tx.rate}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. Quick Action: Save Negotiated Special Rate for this Customer */}
          {onSaveCustomerCustomRate && (
            <div className="p-4 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200/20 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Tag size={13} className="text-indigo-500" />
                  <span>Fix A Negotiated Special Rate for {customer.name}</span>
                </span>
                <span className="text-[9px] text-slate-400">Permanently attaches rate to client</span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2">
                <select
                  value={savingFabric || currentFabricType}
                  onChange={(e) => setSavingFabric(e.target.value)}
                  className="w-full sm:w-1/2 p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 outline-none"
                >
                  {Object.keys(standardRates).map(fab => (
                    <option key={fab} value={fab}>
                      {fab} (Std: ₹{standardRates[fab]})
                    </option>
                  ))}
                </select>

                <div className="relative w-full sm:w-1/2">
                  <span className="absolute left-2.5 top-2 text-xs font-bold text-slate-400">₹</span>
                  <input
                    type="number"
                    placeholder="Negotiated ₹/kg"
                    value={savingRateValue}
                    onChange={(e) => setSavingRateValue(e.target.value)}
                    className="w-full pl-6 pr-12 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-100 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveCustomRate(savingFabric || currentFabricType)}
                    className="absolute right-1 top-1 bottom-1 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <Save size={10} />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="text-[10px] text-slate-400 font-mono">
            Standard System Rate ({currentFabricType}): <span className="font-bold text-slate-700 dark:text-slate-200">₹{standardRates[currentFabricType] || 0}/kg</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
}
