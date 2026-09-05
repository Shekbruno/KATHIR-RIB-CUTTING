import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Sliders, DollarSign, Bell, BellOff, Check, Users, AlertTriangle } from 'lucide-react';
import { Customer } from '../types';

interface BulkClientEditModalProps {
  isOpen: boolean;
  selectedCustomers: Customer[];
  onClose: () => void;
  onApplyBulkUpdate: (updates: { creditLimit?: number; muteAlert?: boolean }) => void;
}

export default function BulkClientEditModal({
  isOpen,
  selectedCustomers,
  onClose,
  onApplyBulkUpdate
}: BulkClientEditModalProps) {
  const [updateCreditLimit, setUpdateCreditLimit] = useState<boolean>(false);
  const [newCreditLimit, setNewCreditLimit] = useState<string>('20000');

  const [updateMuteAlert, setUpdateMuteAlert] = useState<boolean>(false);
  const [newMuteAlert, setNewMuteAlert] = useState<boolean>(false);

  if (!isOpen || selectedCustomers.length === 0) return null;

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();

    if (!updateCreditLimit && !updateMuteAlert) {
      alert('Please check at least one field option (Credit Limit or Alert Settings) to update.');
      return;
    }

    const updates: { creditLimit?: number; muteAlert?: boolean } = {};

    if (updateCreditLimit) {
      const parsedLimit = parseFloat(newCreditLimit);
      if (isNaN(parsedLimit) || parsedLimit < 0) {
        alert('Please enter a valid credit limit amount.');
        return;
      }
      updates.creditLimit = parsedLimit;
    }

    if (updateMuteAlert) {
      updates.muteAlert = newMuteAlert;
    }

    onApplyBulkUpdate(updates);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[200] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-6 text-slate-800 dark:text-slate-100 relative my-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 rounded-2xl">
              <Sliders size={22} />
            </div>
            <div>
              <h2 className="text-xl font-black uppercase tracking-tight">Bulk Client Settings</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                <Users size={13} className="text-indigo-500" />
                <span>Applying updates to <strong>{selectedCustomers.length}</strong> selected clients</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Selected Customer Chips preview */}
        <div className="space-y-1.5">
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Selected Clients ({selectedCustomers.length}):
          </label>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200/60 dark:border-slate-800 text-xs">
            {selectedCustomers.map(c => (
              <span
                key={c.id}
                className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-lg text-[10px] uppercase truncate max-w-[140px]"
              >
                {c.name}
              </span>
            ))}
          </div>
        </div>

        {/* Update Form */}
        <form onSubmit={handleApply} className="space-y-5">
          {/* 1. CREDIT LIMIT SECTION */}
          <div className={`p-4 rounded-2xl border transition-all ${
            updateCreditLimit
              ? 'bg-indigo-500/5 border-indigo-500/30'
              : 'bg-slate-50 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 opacity-80'
          }`}>
            <div className="flex items-center justify-between mb-3">
              <label className="flex items-center gap-2.5 cursor-pointer font-bold text-xs uppercase tracking-wider text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={updateCreditLimit}
                  onChange={(e) => setUpdateCreditLimit(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                <span className="flex items-center gap-1.5">
                  <DollarSign size={14} className="text-indigo-500" />
                  Update Credit Threshold Limit
                </span>
              </label>
              <span className="text-[9px] font-mono text-slate-400 uppercase">
                {updateCreditLimit ? 'ACTIVE' : 'OFF'}
              </span>
            </div>

            {updateCreditLimit && (
              <div className="space-y-3 pt-1 animate-fade-in">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    New Credit Limit Amount (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">₹</span>
                    <input
                      type="number"
                      value={newCreditLimit}
                      onChange={(e) => setNewCreditLimit(e.target.value)}
                      placeholder="e.g. 20000"
                      className="w-full pl-8 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {/* Presets */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[10000, 20000, 50000, 100000].map(limit => (
                    <button
                      key={limit}
                      type="button"
                      onClick={() => setNewCreditLimit(limit.toString())}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border transition-all cursor-pointer ${
                        newCreditLimit === limit.toString()
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      ₹{limit.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. ALERT SETTINGS SECTION */}
          <div className={`p-4 rounded-2xl border transition-all ${
            updateMuteAlert
              ? 'bg-amber-500/5 border-amber-500/30'
              : 'bg-slate-50 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 opacity-80'
          }`}>
            <div className="flex items-center justify-between mb-3">
              <label className="flex items-center gap-2.5 cursor-pointer font-bold text-xs uppercase tracking-wider text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={updateMuteAlert}
                  onChange={(e) => setUpdateMuteAlert(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
                <span className="flex items-center gap-1.5">
                  <Bell size={14} className="text-amber-500" />
                  Update Debt Alert Settings
                </span>
              </label>
              <span className="text-[9px] font-mono text-slate-400 uppercase">
                {updateMuteAlert ? 'ACTIVE' : 'OFF'}
              </span>
            </div>

            {updateMuteAlert && (
              <div className="space-y-2 pt-1 animate-fade-in">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Select Alert Mode for Selected Clients:
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewMuteAlert(false)}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                      !newMuteAlert
                        ? 'bg-emerald-600 text-white border-transparent shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Bell size={16} className={!newMuteAlert ? 'text-white' : 'text-emerald-500'} />
                    <div>
                      <div className="text-xs font-bold uppercase leading-none">Alerts On</div>
                      <div className="text-[9px] opacity-80 font-mono mt-0.5">Show limit warnings</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewMuteAlert(true)}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2 transition-all cursor-pointer ${
                      newMuteAlert
                        ? 'bg-amber-600 text-white border-transparent shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <BellOff size={16} className={newMuteAlert ? 'text-white' : 'text-amber-500'} />
                    <div>
                      <div className="text-xs font-bold uppercase leading-none">Mute Alerts</div>
                      <div className="text-[9px] opacity-80 font-mono mt-0.5">Hide limit warnings</div>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={!updateCreditLimit && !updateMuteAlert}
              className="flex-1 py-3.5 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white font-black text-xs uppercase tracking-widest rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check size={16} />
              <span>Update {selectedCustomers.length} Clients Now</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="py-3.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs uppercase tracking-wider rounded-2xl transition-all cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
