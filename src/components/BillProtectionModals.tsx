import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldAlert, Lock, CheckCircle2, X, FileWarning, KeyRound, CopyCheck, ArrowRight } from 'lucide-react';
import { SentBill } from '../types';
import { formatBillDate, formatBillPeriod } from '../lib/billing';

interface MarkBillSentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
  customerName: string;
  billNo: string;
  startDate: string;
  endDate: string;
  cuttingCount: number;
  paymentCount: number;
  oldBalance: number;
  currentCharges: number;
  paymentsReceived: number;
  totalPayable: number;
  totalWeight: number;
}

export function MarkBillSentModal({
  isOpen,
  onClose,
  onConfirm,
  customerName,
  billNo,
  startDate,
  endDate,
  cuttingCount,
  paymentCount,
  oldBalance,
  currentCharges,
  paymentsReceived,
  totalPayable,
  totalWeight,
}: MarkBillSentModalProps) {
  const [note, setNote] = useState('');

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
        >
          <div className="p-5 bg-emerald-700 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/15 rounded-xl">
                <Lock size={20} />
              </div>
              <div>
                <h3 className="text-base font-black uppercase tracking-tight">Mark Bill as Sent & Lock</h3>
                <p className="text-[11px] text-emerald-100">Prevents sending the same entries twice</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-white/15 rounded-full transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">Client</span>
                <span className="font-black text-slate-900 dark:text-white">{customerName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">Bill Number</span>
                <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">{billNo}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">Period</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{formatBillPeriod(startDate, endDate)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">Entries Included</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {cuttingCount} cutting ({totalWeight.toFixed(1)} kg){paymentCount > 0 ? ` • ${paymentCount} payment` : ''}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900 space-y-1.5 font-mono text-xs">
              {oldBalance !== 0 && (
                <div className="flex justify-between text-slate-700 dark:text-slate-300">
                  <span>Old Balance:</span>
                  <strong>{oldBalance < 0 ? '-₹' : '₹'}{Math.abs(oldBalance).toLocaleString('en-IN')}</strong>
                </div>
              )}
              <div className="flex justify-between text-slate-700 dark:text-slate-300">
                <span>Current Bill:</span>
                <strong>₹{currentCharges.toLocaleString('en-IN')}</strong>
              </div>
              {paymentsReceived > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Less Payments:</span>
                  <strong>-₹{paymentsReceived.toLocaleString('en-IN')}</strong>
                </div>
              )}
              <div className="pt-2 mt-1 border-t border-emerald-300 dark:border-emerald-800 flex justify-between text-sm font-black text-slate-900 dark:text-white">
                <span>Total Payable:</span>
                <span>{totalPayable < 0 ? '-₹' : '₹'}{Math.abs(totalPayable).toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Optional Note (e.g. Sent on WhatsApp)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Sent PDF via WhatsApp"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Locking saves <strong>{billNo}</strong> in Sent Bills history. Any pending amount carries forward automatically as <strong>Old Balance</strong> on the next bill.
            </p>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Keep as Draft
              </button>
              <button
                type="button"
                onClick={() => {
                  onConfirm(note.trim());
                  setNote('');
                }}
                className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
              >
                <CheckCircle2 size={14} />
                <span>Mark Sent & Lock</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

interface DuplicateBillWarningModalProps {
  isOpen: boolean;
  onClose: () => void;
  overlappingBills: SentBill[];
  billedCountInRange: number;
  unbilledCountAvailable: number;
  isOwner: boolean;
  onBillUnbilledOnly: () => void;
  onResendDuplicate: () => void;
}

export function DuplicateBillWarningModal({
  isOpen,
  onClose,
  overlappingBills,
  billedCountInRange,
  unbilledCountAvailable,
  isOwner,
  onBillUnbilledOnly,
  onResendDuplicate,
}: DuplicateBillWarningModalProps) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-amber-300 dark:border-amber-800 overflow-hidden"
        >
          <div className="p-5 bg-amber-600 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/15 rounded-xl">
                <FileWarning size={20} />
              </div>
              <div>
                <h3 className="text-base font-black uppercase tracking-tight">Already Billed Range</h3>
                <p className="text-[11px] text-amber-100">Duplicate bill protection is active</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-white/15 rounded-full transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              This selection overlaps with {overlappingBills.length === 1 ? 'a previously sent bill' : `${overlappingBills.length} previously sent bills`}
              {billedCountInRange > 0 ? ` (${billedCountInRange} already-billed ${billedCountInRange === 1 ? 'entry' : 'entries'})` : ''}.
              Re-sending the same bill without a <strong>DUPLICATE</strong> stamp can confuse the customer.
            </p>

            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {overlappingBills.map((bill) => (
                <div
                  key={bill.id}
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs flex justify-between items-center gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-black text-amber-900 dark:text-amber-300">{bill.billNo}</div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      {formatBillPeriod(bill.startDate, bill.endDate)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Sent {formatBillDate(bill.sentAt)} by {bill.sentBy}
                    </div>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div className="font-black text-slate-900 dark:text-white">
                      ₹{Math.abs(bill.totalPayable).toLocaleString('en-IN')}
                    </div>
                    <div className="text-[9px] uppercase font-bold text-amber-700 dark:text-amber-400">
                      {bill.entryIds.length} entries
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-1">
              {unbilledCountAvailable > 0 && (
                <button
                  type="button"
                  onClick={onBillUnbilledOnly}
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <ArrowRight size={14} />
                  <span>Bill Only Unbilled ({unbilledCountAvailable}) + Old Balance</span>
                </button>
              )}

              <button
                type="button"
                onClick={onResendDuplicate}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                {isOwner ? <CopyCheck size={14} /> : <Lock size={14} />}
                <span>
                  {isOwner
                    ? 'Resend as DUPLICATE COPY'
                    : 'Resend as DUPLICATE COPY (Owner PIN)'}
                </span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 px-4 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

interface OwnerPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerified: () => void;
  title: string;
  description: string;
  ownerPasscode: string;
}

export function OwnerPinModal({
  isOpen,
  onClose,
  onVerified,
  title,
  description,
  ownerPasscode,
}: OwnerPinModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) {
      setError('Enter the Owner PIN.');
      return;
    }
    if (pin === ownerPasscode) {
      setPin('');
      setError('');
      onVerified();
    } else {
      setError('Incorrect Owner PIN.');
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-sm bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 p-6"
        >
          <button
            type="button"
            onClick={() => {
              setPin('');
              setError('');
              onClose();
            }}
            className="absolute top-4 right-4 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 cursor-pointer"
            aria-label="Close"
          >
            <X size={18} />
          </button>

          <div className="flex flex-col items-center text-center mb-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
              <KeyRound size={22} />
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">{title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{description}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter Owner PIN"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center font-mono font-black tracking-[0.25em] text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
            />
            {error && (
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-rose-600">
                <ShieldAlert size={13} />
                <span>{error}</span>
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPin('');
                  setError('');
                  onClose();
                }}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs uppercase cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black text-xs uppercase cursor-pointer"
              >
                Verify PIN
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
