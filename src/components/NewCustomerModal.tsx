import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { User, Phone, DollarSign, X, ShieldAlert, BellOff, QrCode } from 'lucide-react';
import { Customer } from '../types';

interface NewCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (customer: { name: string; phone: string; initialBalance: number; creditLimit: number; muteAlert: boolean; qrCodeUrl: string }) => void;
  customer?: Customer | null;
  onCollectPayment?: (customer: Customer) => void;
  onDeleteCustomer?: (customerId: string) => void;
}

export default function NewCustomerModal({ isOpen, onClose, onSave, customer, onCollectPayment, onDeleteCustomer }: NewCustomerModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [initialBalance, setInitialBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('20000');
  const [muteAlert, setMuteAlert] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (customer) {
      setName(customer.name);
      setPhone(customer.phone);
      setInitialBalance(''); // Opening Balance isn't editable as it's reflected in real balance
      setCreditLimit(customer.creditLimit?.toString() || '20000');
      setMuteAlert(!!customer.muteAlert);
      setQrCodeUrl(customer.qrCodeUrl || '');
    } else {
      setName('');
      setPhone('');
      setInitialBalance('');
      setCreditLimit('20000');
      setMuteAlert(false);
      setQrCodeUrl('');
    }
    setError('');
  }, [customer, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Customer name is required');
      return;
    }
    if (!phone.trim()) {
      setError('Phone number is required');
      return;
    }
    if (phone.trim().length < 10) {
      setError('Please enter a valid 10-digit phone number');
      return;
    }

    onSave({
      name: name.trim(),
      phone: phone.trim(),
      initialBalance: initialBalance ? parseFloat(initialBalance) : 0,
      creditLimit: creditLimit ? parseFloat(creditLimit) : 20000,
      muteAlert,
      qrCodeUrl: qrCodeUrl.trim()
    });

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
            <h3 className="text-xl font-black">{customer ? 'Edit Client Profile' : 'Register New Customer'}</h3>
            <p className="text-xs text-indigo-200 mt-1">
              {customer ? 'Update credit limits and client details' : 'Add client to the cutting & ledger network'}
            </p>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-slate-400 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 text-red-600 text-xs font-semibold rounded-xl border border-red-100">
              {error}
            </div>
          )}

          {/* Outstanding Debt - only visible when editing existing client */}
          {customer && (
            <div className="p-4 bg-indigo-50 border border-indigo-150 rounded-2xl flex items-center justify-between shadow-sm">
              <div>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Outstanding Debt</span>
                <span className="text-lg font-black font-mono text-indigo-600">₹{customer.balance.toLocaleString()}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCollectPayment?.(customer);
                }}
                className="px-4 py-2 bg-emerald-650 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-sm active:scale-95"
              >
                <DollarSign size={14} />
                <span>Collect Payment</span>
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest block">Customer Name</label>
            <div className="relative">
              <User className="absolute left-3 top-3.5 text-slate-400" size={18} />
              <input
                type="text"
                required
                placeholder="e.g. Balaji Textiles"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none font-medium transition-all text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest block">Phone Number</label>
            <div className="relative">
              <Phone className="absolute left-3 top-3.5 text-slate-400" size={18} />
              <input
                type="tel"
                required
                maxLength={10}
                placeholder="e.g. 9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none font-mono text-sm transition-all"
              />
            </div>
          </div>

          {/* Opening Balance - only visible when creating new client */}
          {!customer && (
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest block">Opening Balance (Optional)</label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-3.5 text-slate-400" size={18} />
                <input
                  type="number"
                  placeholder="e.g. 5000 (if outstanding exists)"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none font-mono text-sm transition-all"
                />
              </div>
              <p className="text-[10px] text-slate-400">Positive numbers represent unpaid outstanding dues, negative is advance credit.</p>
            </div>
          )}

          {/* Credit Limit Threshold */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest block">Credit Limit Threshold (₹)</label>
            <div className="relative">
              <ShieldAlert className="absolute left-3 top-3.5 text-slate-400" size={18} />
              <input
                type="number"
                placeholder="e.g. 20000"
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none font-mono text-sm transition-all"
              />
            </div>
            <p className="text-[10px] text-slate-400">Triggers a warning on the dashboard if outstanding balance exceeds this limit.</p>
          </div>

          {/* UPI QR Code Link / URL */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest block">UPI QR Link or URL (Optional)</label>
            <div className="relative">
              <QrCode className="absolute left-3 top-3.5 text-slate-400" size={18} />
              <input
                type="text"
                placeholder="e.g. upi://pay?pa=merchant@upi&pn=Balaji"
                value={qrCodeUrl}
                onChange={(e) => setQrCodeUrl(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none font-mono text-sm transition-all"
              />
            </div>
            <p className="text-[10px] text-slate-400">Add a UPI link, payment gateway URL, or custom QR link to display a quick-pay shortcut.</p>
          </div>

          {/* Mute Alert Switch */}
          {creditLimit.trim() !== '' && parseFloat(creditLimit) > 0 && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BellOff size={16} className={muteAlert ? "text-amber-500" : "text-slate-400"} />
                <div>
                  <span className="text-xs font-bold text-slate-700 block">Mute Credit Limit Alert</span>
                  <span className="text-[10px] text-slate-400 block">Hide warning badges for high-trust clients</span>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer select-none">
                <input 
                  type="checkbox" 
                  checked={muteAlert}
                  onChange={(e) => setMuteAlert(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          )}

          <div className="pt-4 flex flex-col gap-2">
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3.5 border border-slate-200 text-slate-600 rounded-2xl font-bold hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black shadow-lg border-b-2 border-indigo-800 transition-colors uppercase text-xs cursor-pointer"
              >
                {customer ? 'Update Details' : 'Register Client'}
              </button>
            </div>
            {customer && onDeleteCustomer && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Are you sure you want to permanently delete client profile "${customer.name}" and ALL their ledger transaction history? This action is IRREVERSIBLE!`)) {
                    onDeleteCustomer(customer.id);
                    onClose();
                  }
                }}
                className="w-full py-3 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 rounded-2xl font-black border border-rose-200/50 dark:border-rose-900/30 transition-colors text-xs uppercase cursor-pointer mt-1"
              >
                Delete Client Profile & History
              </button>
            )}
          </div>
        </form>
      </motion.div>
    </div>
  );
}
