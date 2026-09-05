import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import QuickConfirmModal from './QuickConfirmModal';
import { 
  Plus, 
  Trash2, 
  Calendar, 
  Coffee, 
  Truck, 
  Users, 
  Settings2, 
  HelpCircle,
  Gem, 
  Scissors, 
  Percent, 
  FileText,
  TrendingDown,
  TrendingUp,
  Wallet
} from 'lucide-react';
import { Expense, OtcService } from '../types';
import { ThemeStyles } from '../lib/theme';

interface CashDeskTabProps {
  expenses: Expense[];
  otcServices: OtcService[];
  onSaveExpense: (expense: { amount: number; category: string; note: string }) => void;
  onDeleteExpense: (id: string) => void;
  onSaveOtc: (otc: { amount: number; serviceType: string; note: string }) => void;
  onDeleteOtc: (id: string) => void;
  theme: 'light' | 'dark';
  styles: ThemeStyles;
  expenseCategories: string[];
  otcServiceTypes: string[];
}

const EXPENSE_ICONS: Record<string, React.ReactNode> = {
  'Tea/Snacks': <Coffee size={14} />,
  'Diesel': <Truck size={14} />,
  'Labor': <Users size={14} />,
  'Maintenance': <Settings2 size={14} />,
  'Other': <HelpCircle size={14} />
};

const OTC_ICONS: Record<string, React.ReactNode> = {
  'Scrap Sales': <Gem size={14} />,
  'Sample Cut': <Scissors size={14} />,
  'Collar Trim': <Percent size={14} />,
  'Other': <FileText size={14} />
};

const EXPENSE_COLORS: Record<string, string> = {
  'Tea/Snacks': 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200/20',
  'Diesel': 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200/20',
  'Labor': 'bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-300 border-purple-200/20',
  'Maintenance': 'bg-teal-100 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300 border-teal-200/20',
  'Other': 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-700/20'
};

const OTC_COLORS: Record<string, string> = {
  'Scrap Sales': 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200/20',
  'Sample Cut': 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-200/20',
  'Collar Trim': 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200/20',
  'Other': 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-700/20'
};

const getExpenseIcon = (cat: string) => EXPENSE_ICONS[cat] || <HelpCircle size={14} />;
const getOtcIcon = (type: string) => OTC_ICONS[type] || <FileText size={14} />;
const getExpenseColor = (cat: string) => EXPENSE_COLORS[cat] || 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-700/20';
const getOtcColor = (type: string) => OTC_COLORS[type] || 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-700/20';

export default function CashDeskTab({
  expenses,
  otcServices,
  onSaveExpense,
  onDeleteExpense,
  onSaveOtc,
  onDeleteOtc,
  theme,
  styles,
  expenseCategories,
  otcServiceTypes
}: CashDeskTabProps) {
  // 'in' = OTC Cash Receipt, 'out' = Floor Expense Outflow
  const [deskMode, setDeskMode] = useState<'in' | 'out'>('in');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  
  // Categorical States
  const [expenseCat, setExpenseCat] = useState<string>(() => expenseCategories[0] || 'Tea/Snacks');
  const [otcType, setOtcType] = useState<string>(() => otcServiceTypes[0] || 'Scrap Sales');

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const cardBg = theme === 'dark' ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800';
  const inputBg = theme === 'dark' ? 'bg-slate-800 text-white border-slate-700' : 'bg-slate-50 text-slate-900 border-slate-200';
  const mutedText = theme === 'dark' ? 'text-slate-400' : 'text-slate-500';

  // Math Summary
  const totalIn = useMemo(() => otcServices.reduce((sum, o) => sum + o.amount, 0), [otcServices]);
  const totalOut = useMemo(() => expenses.reduce((sum, e) => sum + e.amount, 0), [expenses]);
  const netDeskBalance = totalIn - totalOut;

  // Unified list sorted by date
  const unifiedHistory = useMemo(() => {
    const listIn = otcServices.map(o => ({
      ...o,
      deskType: 'in' as const,
      categoryLabel: o.serviceType,
      colorClass: getOtcColor(o.serviceType),
      icon: getOtcIcon(o.serviceType)
    }));
    const listOut = expenses.map(e => ({
      ...e,
      deskType: 'out' as const,
      categoryLabel: e.category,
      colorClass: getExpenseColor(e.category),
      icon: getExpenseIcon(e.category)
    }));

    return [...listIn, ...listOut].sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [expenses, otcServices]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alert('Please enter a valid amount.');
      return;
    }

    if (deskMode === 'in') {
      onSaveOtc({
        amount: parsedAmount,
        serviceType: otcType,
        note: note.trim()
      });
    } else {
      onSaveExpense({
        amount: parsedAmount,
        category: expenseCat,
        note: note.trim()
      });
    }

    setAmount('');
    setNote('');
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      
      {/* Unified Stat Dashboard Header */}
      <div className={`p-6 rounded-[2.5rem] border ${cardBg} shadow-md`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className={`px-2.5 py-1 ${styles.primaryLightBg} ${styles.primaryLightText} border border-indigo-200/20 rounded-full text-[10px] font-black uppercase tracking-widest`}>
              Unified Counter Cash Desk
            </span>
            <h2 className="text-3xl font-black tracking-tight mt-2 uppercase">Cashier & Expenses</h2>
            <p className={`${mutedText} text-xs mt-1`}>
              Record walk-in spot collections and petty cash outflows in a single simplified console.
            </p>
          </div>

          {/* Metrics block */}
          <div className="grid grid-cols-3 gap-3">
            <div className={`p-3 rounded-2xl border ${theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-100'} text-right min-w-[100px]`}>
              <div className="text-[8px] text-slate-400 font-bold uppercase tracking-wider">Spot Collections</div>
              <div className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">₹{totalIn.toLocaleString()}</div>
            </div>
            
            <div className={`p-3 rounded-2xl border ${theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-100'} text-right min-w-[100px]`}>
              <div className="text-[8px] text-slate-400 font-bold uppercase tracking-wider">Petty Outflows</div>
              <div className="text-sm font-black font-mono text-rose-500 mt-0.5">₹{totalOut.toLocaleString()}</div>
            </div>

            <div className={`p-3 rounded-2xl border ${theme === 'dark' ? 'bg-indigo-950/20 border-indigo-900/30' : 'bg-indigo-50 border-indigo-100'} text-right min-w-[100px]`}>
              <div className="text-[8px] text-indigo-500 font-bold uppercase tracking-wider">Net Counter</div>
              <div className={`text-sm font-black font-mono mt-0.5 ${netDeskBalance >= 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-rose-500'}`}>
                {netDeskBalance < 0 ? '-' : ''}₹{Math.abs(netDeskBalance).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        
        {/* Form Panel */}
        <div className="md:col-span-5">
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-4 shadow-md`}>
            
            {/* Quick Toggle pill block */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-850 rounded-xl">
              <button
                type="button"
                onClick={() => setDeskMode('in')}
                className={`py-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                  deskMode === 'in'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                }`}
              >
                <TrendingUp size={12} />
                <span>Cash In (OTC)</span>
              </button>
              <button
                type="button"
                onClick={() => setDeskMode('out')}
                className={`py-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                  deskMode === 'out'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                }`}
              >
                <TrendingDown size={12} />
                <span>Cash Out (Exp)</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              
              {/* Common Amount input */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">
                  {deskMode === 'in' ? 'Received Cash (₹)' : 'Paid Cash Out (₹)'}
                </label>
                <div className="relative">
                  <span className={`absolute left-3.5 top-3 font-bold ${deskMode === 'in' ? 'text-emerald-500' : 'text-rose-500'}`}>₹</span>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 150"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={`w-full pl-8 pr-4 py-3 rounded-2xl outline-none font-mono font-bold text-sm transition-all focus:ring-2 ${
                      deskMode === 'in' ? 'focus:ring-emerald-500' : 'focus:ring-rose-500'
                    } ${inputBg}`}
                  />
                </div>
              </div>

              {/* Category selector based on type */}
              {deskMode === 'in' ? (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Collection Type</label>
                  <select
                    value={otcType}
                    onChange={(e) => setOtcType(e.target.value)}
                    className={`w-full px-4 py-3 rounded-2xl outline-none font-bold text-sm transition-all focus:ring-2 focus:ring-emerald-500 ${inputBg}`}
                  >
                    {otcServiceTypes.map(type => (
                      <option key={type} value={type}>📝 {type}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Expense Category</label>
                  <select
                    value={expenseCat}
                    onChange={(e) => setExpenseCat(e.target.value)}
                    className={`w-full px-4 py-3 rounded-2xl outline-none font-bold text-sm transition-all focus:ring-2 focus:ring-rose-500 ${inputBg}`}
                  >
                    {expenseCategories.map(cat => (
                      <option key={cat} value={cat}>☕ {cat}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Common log note input */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Note / Purpose</label>
                <input
                  type="text"
                  required
                  placeholder={deskMode === 'in' ? "e.g. Waste scrap collection" : "e.g. Tea for factory workers"}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className={`w-full px-4 py-3 rounded-2xl outline-none font-medium text-sm transition-all focus:ring-2 ${
                    deskMode === 'in' ? 'focus:ring-emerald-500' : 'focus:ring-rose-500'
                  } ${inputBg}`}
                />
              </div>

              {/* Submit triggers */}
              <button
                type="submit"
                className={`w-full py-4 text-white text-xs font-black uppercase tracking-widest rounded-2xl border-b-4 transition-all flex items-center justify-center gap-2 ${
                  deskMode === 'in'
                    ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-800'
                    : 'bg-rose-600 hover:bg-rose-700 border-rose-800'
                }`}
              >
                <Plus size={14} />
                <span>{deskMode === 'in' ? 'Log Cash Income' : 'Log Cash Outflow'}</span>
              </button>
            </form>
          </div>
        </div>

        {/* Unified Chronological Cash Ledger list panel */}
        <div className="md:col-span-7">
          <div className={`rounded-[2.5rem] border ${cardBg} overflow-hidden shadow-md`}>
            
            <div className={`p-4 border-b flex justify-between items-center ${theme === 'dark' ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <div className="flex items-center gap-2">
                <Wallet size={14} className="text-indigo-500" />
                <span className="text-xs font-black uppercase tracking-widest text-slate-400">Cashbook Statement</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-150">
                {unifiedHistory.length} Entries
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/40 max-h-[50vh] overflow-y-auto">
              {unifiedHistory.length === 0 ? (
                <div className="p-12 text-center text-slate-400 italic text-sm">
                  No desk logs registered. Select mode above to start tracking.
                </div>
              ) : (
                unifiedHistory.map((entry) => {
                  const isIncoming = entry.deskType === 'in';
                  return (
                    <div 
                      key={entry.id} 
                      className={`p-4 flex items-center justify-between transition-colors ${
                        isIncoming 
                          ? 'hover:bg-emerald-500/5' 
                          : 'hover:bg-rose-500/5'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`h-8 w-8 rounded-xl flex items-center justify-center border font-black ${entry.colorClass}`}>
                          {entry.icon}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black uppercase tracking-tight">{entry.categoryLabel}</span>
                            <span className={`px-1.5 py-0.5 text-[8px] font-black uppercase rounded-full tracking-wide border ${
                              isIncoming 
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200/20' 
                                : 'bg-rose-50 text-rose-800 border-rose-200/20'
                            }`}>
                              {isIncoming ? 'IN' : 'OUT'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">{entry.note}</p>
                          <span className="text-[8px] text-slate-400/85 font-mono block mt-1 flex items-center gap-1.5">
                            <Calendar size={10} />
                            {new Date(entry.createdAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              hour: 'numeric',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3.5">
                        <span className={`font-mono font-black text-sm ${isIncoming ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {isIncoming ? '+' : '-'}₹{entry.amount.toLocaleString()}
                        </span>
                        
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmState({
                              isOpen: true,
                              title: 'Delete Cash Desk Record',
                              message: `Are you sure you want to delete this cash desk record of ₹${entry.amount.toLocaleString()}? This action is permanent and cannot be undone!`,
                              onConfirm: () => {
                                if (isIncoming) {
                                  onDeleteOtc(entry.id);
                                } else {
                                  onDeleteExpense(entry.id);
                                }
                              }
                            });
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-lg transition-all"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

      </div>

      <QuickConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        isDelete={true}
        confirmText="Delete"
      />

    </div>
  );
}
