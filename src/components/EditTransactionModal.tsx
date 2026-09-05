import React, { useState, useEffect } from 'react';
import { X, Save, Calendar, Layers, Plus, Trash2, Tag, AlertCircle } from 'lucide-react';
import { Transaction, BatchItem } from '../types';

interface EditTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: Transaction | null;
  onSave: (updatedTx: Transaction) => void;
  defaultRate?: number;
  inchMeasurements?: string[];
  cmMeasurements?: string[];
}

export default function EditTransactionModal({
  isOpen,
  onClose,
  transaction,
  onSave,
  defaultRate = 0,
  inchMeasurements = [],
  cmMeasurements = []
}: EditTransactionModalProps) {
  const [type, setType] = useState<'cutting' | 'payment'>('cutting');
  const [createdAt, setCreatedAt] = useState('');
  
  // Cutting fields
  const [fabricType, setFabricType] = useState('');
  const [weight, setWeight] = useState('');
  const [rate, setRate] = useState('');
  const [specification, setSpecification] = useState('');
  const [tag, setTag] = useState<'Regular' | 'Urgent'>('Regular');
  const [note, setNote] = useState('');
  
  // Batch states
  const [isBatch, setIsBatch] = useState(false);
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  
  // Batch quick-add temp states
  const [newRollWeight, setNewRollWeight] = useState('');
  const [newRollMeasurement, setNewRollMeasurement] = useState('24 inch');
  const [newRollRate, setNewRollRate] = useState('');

  const measurementsToUse = fabricType === 'Collar' ? cmMeasurements : inchMeasurements;

  // Keep roll measurement default in sync with selected fabric type list
  useEffect(() => {
    if (measurementsToUse && measurementsToUse.length > 0) {
      if (!measurementsToUse.includes(newRollMeasurement)) {
        setNewRollMeasurement(measurementsToUse[0]);
      }
    }
  }, [fabricType, inchMeasurements, cmMeasurements, measurementsToUse, newRollMeasurement]);

  // Payment fields
  const [paymentAmount, setPaymentAmount] = useState('');

  // Load transaction values
  useEffect(() => {
    if (transaction) {
      setType(transaction.type);
      
      // Convert ISO string to YYYY-MM-DDTHH:MM for datetime-local input
      const date = new Date(transaction.createdAt);
      // Format to local timezone ISO string
      const offset = date.getTimezoneOffset();
      const localDate = new Date(date.getTime() - (offset * 60 * 1000));
      setCreatedAt(localDate.toISOString().slice(0, 16));

      if (transaction.type === 'cutting') {
        setFabricType(transaction.fabricType || '');
        setWeight(transaction.weight?.toString() || '');
        setRate(transaction.rate?.toString() || '');
        setSpecification(transaction.specification || '');
        setTag(transaction.tag || 'Regular');
        setNote(transaction.note || '');
        
        const hasBatch = !!(transaction.batchItems && transaction.batchItems.length > 0) || !!transaction.batchWeights;
        setIsBatch(hasBatch);

        if (transaction.batchItems && transaction.batchItems.length > 0) {
          setBatchItems(transaction.batchItems);
        } else if (transaction.batchWeights) {
          // fallback from flat string
          const parsedWeights = transaction.batchWeights
            .split(/[\s,]+/)
            .map(v => parseFloat(v))
            .filter(num => !isNaN(num) && num > 0);
          
          const items: BatchItem[] = parsedWeights.map((w, idx) => ({
            id: `bi_loaded_${Date.now()}_${idx}`,
            weight: w,
            measurement: transaction.specification || undefined,
            rate: transaction.rate
          }));
          setBatchItems(items);
        } else {
          setBatchItems([]);
        }
      } else {
        // Payment
        setPaymentAmount(Math.abs(transaction.amount).toString());
        setNote(transaction.note || '');
      }
    }
  }, [transaction]);

  if (!isOpen || !transaction) return null;

  const handleAddBatchItem = () => {
    const w = parseFloat(newRollWeight);
    if (isNaN(w) || w <= 0) return;

    const r = newRollRate ? parseFloat(newRollRate) : parseFloat(rate) || defaultRate;

    const newItem: BatchItem = {
      id: `bi_edit_${Date.now()}`,
      weight: w,
      measurement: newRollMeasurement,
      rate: r
    };

    setBatchItems([...batchItems, newItem]);
    setNewRollWeight('');
  };

  const handleDeleteBatchItem = (id: string) => {
    setBatchItems(batchItems.filter(item => item.id !== id));
  };

  const handleUpdateBatchItemWeight = (id: string, newWeightStr: string) => {
    const w = parseFloat(newWeightStr);
    setBatchItems(batchItems.map(item => {
      if (item.id === id) {
        return { ...item, weight: isNaN(w) ? 0 : w };
      }
      return item;
    }));
  };

  const handleUpdateBatchItemRate = (id: string, newRateStr: string) => {
    const r = parseFloat(newRateStr);
    setBatchItems(batchItems.map(item => {
      if (item.id === id) {
        return { ...item, rate: isNaN(r) ? undefined : r };
      }
      return item;
    }));
  };

  const handleUpdateBatchItemMeasurement = (id: string, m: string) => {
    setBatchItems(batchItems.map(item => {
      if (item.id === id) {
        return { ...item, measurement: m };
      }
      return item;
    }));
  };

  const handleSave = () => {
    // Construct updated transaction
    const updatedTx = { ...transaction };
    
    // Set timestamp
    updatedTx.createdAt = new Date(createdAt).toISOString();

    if (type === 'cutting') {
      const parsedRate = parseFloat(rate) || defaultRate;
      updatedTx.fabricType = fabricType.trim();
      updatedTx.rate = parsedRate;
      updatedTx.tag = tag;
      updatedTx.specification = specification.trim();
      updatedTx.note = note.trim();

      if (isBatch) {
        // Calculate dynamic total weight and total cost from batch items
        const totalWeight = batchItems.reduce((sum, item) => sum + item.weight, 0);
        const totalAmount = batchItems.reduce((sum, item) => sum + (item.weight * (item.rate ?? parsedRate)), 0);
        
        updatedTx.weight = totalWeight;
        updatedTx.amount = totalAmount;
        updatedTx.batchWeights = batchItems.map(item => item.weight.toString()).join(', ');
        updatedTx.batchItems = batchItems;
      } else {
        const parsedWeight = parseFloat(weight) || 0;
        updatedTx.weight = parsedWeight;
        updatedTx.amount = parsedWeight * parsedRate;
        updatedTx.batchWeights = undefined;
        updatedTx.batchItems = undefined;
      }
    } else {
      // Payment
      const parsedAmt = parseFloat(paymentAmount) || 0;
      updatedTx.amount = -parsedAmt; // negative for payments
      updatedTx.note = note.trim();
    }

    onSave(updatedTx);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-2xl border border-slate-200/10 shadow-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800/40 flex items-center justify-between">
          <div>
            <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
              type === 'cutting' ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
            }`}>
              {type === 'cutting' ? 'Cutting Entry' : 'Payment Entry'}
            </span>
            <h3 className="text-lg font-black text-slate-900 dark:text-white mt-1">
              Edit Ledger Transaction #{transaction.id.slice(-6).toUpperCase()}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Updates will automatically adjust the customer's outstanding balance.
            </p>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          
          {/* General Fields: Date/Time */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                Transaction Date & Time
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-400">
                  <Calendar size={14} />
                </span>
                <input
                  type="datetime-local"
                  value={createdAt}
                  onChange={(e) => setCreatedAt(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/5 rounded-xl font-mono text-xs font-bold outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>
            
            {type === 'cutting' && (
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Fabric Type
                </label>
                <input
                  type="text"
                  value={fabricType}
                  onChange={(e) => setFabricType(e.target.value)}
                  placeholder="e.g. Rib 2x2"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/5 rounded-xl text-xs font-bold outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            )}
          </div>

          {/* Cutting Only Panel */}
          {type === 'cutting' && (
            <div className="space-y-4">
              
              {/* Toggle Batch Entry Mode inside Edit */}
              <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/5">
                <div className="flex items-center gap-2">
                  <Layers size={16} className="text-indigo-500" />
                  <div>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-200 block">Batch Roll Entry</span>
                    <span className="text-[10px] text-slate-400">Separate weights and measurements for each roll</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isBatch}
                  onChange={(e) => setIsBatch(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 cursor-pointer"
                />
              </div>

              {!isBatch ? (
                /* Standard Single Roll edit */
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                      Total Weight (kg)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/5 rounded-xl font-mono text-xs font-bold outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                      Rate/kg (₹)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={rate}
                      onChange={(e) => setRate(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/5 rounded-xl font-mono text-xs font-bold outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    />
                    {transaction.rate && (
                      <span className="text-[9px] text-slate-400 block mt-1">Original ledger rate: ₹{transaction.rate}/kg</span>
                    )}
                  </div>
                </div>
              ) : (
                /* Advanced Batch Rolls Manager inside Edit Modal */
                <div className="border border-indigo-100 dark:border-indigo-950/40 p-4 rounded-2xl bg-indigo-50/20 dark:bg-indigo-950/10 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">Batch Rolls Manager</span>
                    <span className="text-[10px] font-bold text-slate-500 font-mono">
                      Roll Count: {batchItems.length}
                    </span>
                  </div>

                  {/* Add Roll Input Strip */}
                  <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200/10 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                    <div>
                      <span className="text-[8px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">Weight (kg)</span>
                      <input
                        type="number"
                        step="any"
                        placeholder="e.g. 12.5"
                        value={newRollWeight}
                        onChange={(e) => setNewRollWeight(e.target.value)}
                        className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200/5 rounded-lg text-xs font-mono font-bold outline-none text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <span className="text-[8px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">Width/Measurement</span>
                      <select
                        value={newRollMeasurement}
                        onChange={(e) => setNewRollMeasurement(e.target.value)}
                        className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200/5 rounded-lg text-xs font-bold outline-none text-slate-800 dark:text-slate-100"
                      >
                        {measurementsToUse.map(m => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <span className="text-[8px] font-black uppercase tracking-wider text-slate-400 block mb-0.5">Rate/kg (Optional)</span>
                      <input
                        type="number"
                        placeholder={`Default ${rate || defaultRate}`}
                        value={newRollRate}
                        onChange={(e) => setNewRollRate(e.target.value)}
                        className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200/5 rounded-lg text-xs font-mono font-bold outline-none text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddBatchItem}
                      className="py-1 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10px] rounded-lg cursor-pointer flex items-center justify-center gap-1 transition-colors h-[26px]"
                    >
                      <Plus size={10} />
                      <span>Add Roll</span>
                    </button>
                  </div>

                  {/* Batch Rolls Table/Feed */}
                  {batchItems.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 bg-white dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200/15">
                      <Layers size={18} className="mx-auto opacity-25 mb-1" />
                      <span className="text-[10px] font-bold">No rolls in this batch yet</span>
                    </div>
                  ) : (
                    <div className="bg-white dark:bg-slate-900/40 rounded-xl border border-slate-200/5 max-h-[160px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/40">
                      {batchItems.map((item, index) => (
                        <div key={item.id} className="p-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs font-mono">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1 py-0.5 rounded font-black">
                              #{index + 1}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-slate-400">Weight:</span>
                              <input
                                type="number"
                                value={item.weight || ''}
                                onChange={(e) => handleUpdateBatchItemWeight(item.id, e.target.value)}
                                className="w-16 px-1.5 py-0.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/10 rounded font-black font-mono text-center"
                              />
                              <span className="text-[10px] text-slate-400">kg</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                            {/* Measurement */}
                            <select
                              value={item.measurement || (measurementsToUse[0] || '24 inch')}
                              onChange={(e) => handleUpdateBatchItemMeasurement(item.id, e.target.value)}
                              className="px-1 py-0.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/10 rounded text-[10px] outline-none"
                            >
                              {measurementsToUse.map(m => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>

                            {/* Custom Rate */}
                            <div className="flex items-center gap-0.5">
                              <span className="text-[9px] text-slate-400">₹</span>
                              <input
                                type="number"
                                value={item.rate !== undefined ? item.rate : ''}
                                onChange={(e) => handleUpdateBatchItemRate(item.id, e.target.value)}
                                placeholder={`${rate || defaultRate}`}
                                className="w-12 px-1 py-0.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/10 rounded text-center text-[10px]"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteBatchItem(item.id)}
                              className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded transition-all cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Interactive Dynamic Sums */}
                  {batchItems.length > 0 && (
                    <div className="bg-white dark:bg-slate-900/60 p-2.5 rounded-xl flex justify-between text-[11px] font-bold">
                      <div className="text-slate-500">
                        Total weight: <span className="text-slate-800 dark:text-white font-mono font-black">{batchItems.reduce((s, i) => s + i.weight, 0).toFixed(2)} kg</span>
                      </div>
                      <div className="text-slate-500">
                        Total cost: <span className="text-emerald-600 dark:text-emerald-400 font-mono font-black">₹{batchItems.reduce((s, i) => s + (i.weight * (i.rate ?? parseFloat(rate) ?? defaultRate)), 0).toLocaleString()}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Specification and Tagging */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Specification / Lot Target (default)
                  </label>
                  <input
                    type="text"
                    value={specification}
                    onChange={(e) => setSpecification(e.target.value)}
                    placeholder="e.g. 14 inch lot target"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/5 rounded-xl text-xs font-bold outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Priority / Tag
                  </label>
                  <div className="flex gap-2">
                    {(['Regular', 'Urgent'] as const).map(t => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTag(t)}
                        className={`flex-1 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                          tag === t
                            ? t === 'Urgent'
                              ? 'bg-rose-500/10 border-rose-500 text-rose-600 dark:text-rose-400'
                              : 'bg-indigo-600 border-transparent text-white shadow-md'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200/5 text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Note */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Private Note / Method
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add details about fabric quality, delivery or special billing instructions..."
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/5 rounded-xl text-xs font-bold outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none"
                />
              </div>

            </div>
          )}

          {/* Payment Only Panel */}
          {type === 'payment' && (
            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Payment Amount Received (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/5 rounded-xl font-mono text-base font-black outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Payment Method & Note
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. UPI GooglePay, Cash payment"
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/5 rounded-xl text-xs font-bold outline-none text-slate-800 dark:text-slate-100 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none"
                />
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-slate-100 dark:border-slate-800/40 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-end gap-3 rounded-b-3xl">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-black uppercase tracking-wider border border-slate-200/10 transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <Save size={13} />
            <span>Save Changes</span>
          </button>
        </div>

      </div>
    </div>
  );
}
