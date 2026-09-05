import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, DollarSign, Save } from 'lucide-react';
import { FabricRates } from '../types';

interface RatesConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  rates: FabricRates;
  onSave: (updatedRates: FabricRates) => void;
}

export default function RatesConfigModal({ isOpen, onClose, rates, onSave }: RatesConfigModalProps) {
  const [localRates, setLocalRates] = useState<FabricRates>({ ...rates });
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setLocalRates({ ...rates });
      setError('');
    }
  }, [isOpen, rates]);

  if (!isOpen) return null;

  const handleRateChange = (fabricType: string, val: string) => {
    const numericVal = parseFloat(val);
    setLocalRates(prev => ({
      ...prev,
      [fabricType]: isNaN(numericVal) ? 0 : numericVal
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Validate
    for (const [key, value] of Object.entries(localRates) as [string, number][]) {
      if (key !== "Custom" && value < 0) {
        setError(`Rate for ${key} cannot be negative.`);
        return;
      }
    }

    onSave(localRates);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-200"
      >
        <div className="p-6 bg-slate-900 text-white flex justify-between items-center">
          <div>
            <h3 className="text-xl font-black">Fabric Pricing Matrix</h3>
            <p className="text-xs text-indigo-200 mt-1">Set the rate per kg for cutting transactions</p>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-slate-400 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 text-red-600 text-xs font-semibold rounded-xl border border-red-100">
              {error}
            </div>
          )}

          <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
            {Object.keys(localRates).map(fabricType => {
              if (fabricType === 'Custom') return null; // Custom is always set on-the-fly or kept at 0
              return (
                <div key={fabricType} className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-100 rounded-2xl">
                  <span className="font-black text-sm text-slate-700 uppercase tracking-tight">{fabricType}</span>
                  <div className="relative w-36">
                    <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">₹</span>
                    <input
                      type="number"
                      min={0}
                      value={localRates[fabricType] === 0 ? '' : localRates[fabricType]}
                      onChange={(e) => handleRateChange(fabricType, e.target.value)}
                      placeholder="0.00"
                      className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl font-mono font-black text-right text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    />
                    <span className="absolute right-3 top-2.5 text-[9px] font-black text-slate-400 uppercase">/kg</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3.5 border border-slate-200 text-slate-600 rounded-2xl font-bold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black shadow-lg border-b-2 border-indigo-800 flex items-center justify-center gap-2 transition-colors"
            >
              <Save size={18} /> Update Rates
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
