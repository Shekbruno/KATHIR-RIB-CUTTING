import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, User, Receipt, CreditCard, MessageSquare } from 'lucide-react';
import { Customer } from '../types';
import WhatsAppShareModal from './WhatsAppShareModal';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  customers: Customer[];
  selectedCustomerId?: string;
  onSave: (payment: { customerId: string; amount: number; method: string; note: string }) => void;
}

export default function PaymentModal({ isOpen, onClose, customers, selectedCustomerId = '', onSave }: PaymentModalProps) {
  const [customerId, setCustomerId] = useState(selectedCustomerId || (customers[0]?.id || ''));
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [shareWhatsApp, setShareWhatsApp] = useState(true);
  const [whatsAppModalOpen, setWhatsAppModalOpen] = useState(false);
  const [savedPaymentInfo, setSavedPaymentInfo] = useState<{
    customer: Customer | null;
    amount: number;
    method: string;
    note: string;
  } | null>(null);

  // Sync selectedCustomerId if it changes
  React.useEffect(() => {
    if (selectedCustomerId) {
      setCustomerId(selectedCustomerId);
    } else if (customers.length > 0 && !customerId) {
      setCustomerId(customers[0].id);
    }
  }, [selectedCustomerId, customers, customerId]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      setError('Please select a customer');
      return;
    }
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid payment amount greater than 0');
      return;
    }

    const targetCust = customers.find(c => c.id === customerId) || null;

    onSave({
      customerId,
      amount: parsedAmount,
      method,
      note: note.trim()
    });

    if (shareWhatsApp) {
      setSavedPaymentInfo({
        customer: targetCust,
        amount: parsedAmount,
        method,
        note: note.trim()
      });
      setWhatsAppModalOpen(true);
    } else {
      // Reset Form
      setAmount('');
      setNote('');
      setError('');
      onClose();
    }
  };

  const selectedCustomerObj = customers.find(c => c.id === customerId);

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
            <h3 className="text-xl font-black">Record Payment</h3>
            <p className="text-xs text-indigo-200 mt-1">Log cash collections, UPI transfers, or adjustments</p>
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
            <div className="p-3 bg-red-50 text-red-600 text-xs font-semibold rounded-xl border border-red-100 font-sans">
              {error}
            </div>
          )}

          {/* Customer Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest block">Select Customer</label>
            <div className="relative">
              <User className="absolute left-3 top-3.5 text-slate-400" size={18} />
              {selectedCustomerId ? (
                <div className="w-full pl-10 pr-4 py-3 bg-slate-100 border border-slate-200 rounded-xl font-bold text-slate-700">
                  {selectedCustomerObj?.name || 'Unknown'}
                </div>
              ) : (
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none font-bold text-slate-700 appearance-none transition-all"
                >
                  <option value="" disabled>Choose customer...</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Bal: ₹{c.balance.toLocaleString()})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Amount Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest block">Payment Amount (₹)</label>
            <div className="relative">
              <Receipt className="absolute left-3 top-3.5 text-slate-400" size={18} />
              <input
                type="number"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-yellow-50 border border-yellow-200 rounded-xl focus:ring-2 focus:ring-yellow-400 focus:bg-white outline-none text-2xl font-mono font-black text-yellow-800 transition-all"
              />
            </div>
            {selectedCustomerObj && (
              <p className="text-[10px] text-slate-500 mt-1">
                Current outstanding balance: <strong className="font-mono text-slate-700">₹{selectedCustomerObj.balance.toLocaleString()}</strong>
                {amount && !isNaN(parseFloat(amount)) && (
                  <span>
                    {' → '} Remaining: <strong className="font-mono text-green-700">₹{(selectedCustomerObj.balance - parseFloat(amount)).toLocaleString()}</strong>
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Payment Method */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest block">Payment Method</label>
            <div className="grid grid-cols-3 gap-2">
              {['Cash', 'GPay/UPI', 'Bank Tx'].map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`py-2 px-3 rounded-xl border text-center font-bold text-xs transition-all ${method === m ? 'bg-indigo-600 border-indigo-600 text-white shadow-md scale-[1.03]' : 'bg-slate-50 border-slate-200 hover:border-indigo-300 text-slate-600'}`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Note */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest block">Notes / Reference (Optional)</label>
            <input
              type="text"
              placeholder="e.g. Transaction ID, GPay reference, check info"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none font-medium text-slate-700 transition-all"
            />
          </div>

          {/* WhatsApp Share Checkbox */}
          <div className="pt-1">
            <label className="flex items-center gap-2.5 p-3 bg-emerald-50 border border-emerald-200 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={shareWhatsApp}
                onChange={(e) => setShareWhatsApp(e.target.checked)}
                className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
              />
              <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <MessageSquare size={14} className="text-emerald-600" />
                Share Payment Receipt via WhatsApp immediately
              </span>
            </label>
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3.5 border border-slate-200 text-slate-600 rounded-2xl font-bold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black shadow-lg border-b-2 border-emerald-800 transition-colors flex items-center justify-center gap-2"
            >
              <Receipt size={16} /> Record Payment
            </button>
          </div>
        </form>
      </motion.div>

      {/* WhatsApp Share Modal for Payments */}
      {savedPaymentInfo && (
        <WhatsAppShareModal
          isOpen={whatsAppModalOpen}
          onClose={() => {
            setWhatsAppModalOpen(false);
            setAmount('');
            setNote('');
            setError('');
            onClose();
          }}
          customer={savedPaymentInfo.customer}
          type="payment"
          paymentAmount={savedPaymentInfo.amount}
          paymentNote={`${savedPaymentInfo.method}${savedPaymentInfo.note ? ` - ${savedPaymentInfo.note}` : ''}`}
        />
      )}
    </div>
  );
}
