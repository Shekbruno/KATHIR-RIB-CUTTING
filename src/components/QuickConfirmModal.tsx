import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, Trash2, X, Check, HelpCircle } from 'lucide-react';

interface QuickConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDelete?: boolean;
}

export default function QuickConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isDelete = false,
}: QuickConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
        {/* Backdrop overlay */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0"
          onClick={onClose}
        />

        {/* Modal content box */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ type: 'spring', duration: 0.3 }}
          className="relative w-full max-w-md bg-white dark:bg-slate-950 rounded-[2rem] shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 p-6 z-10"
        >
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
          >
            <X size={18} />
          </button>

          <div className="flex flex-col items-center text-center mt-2">
            {/* Elegant Icon Badge */}
            <div
              className={`h-14 w-14 rounded-2xl flex items-center justify-center mb-4 shadow-sm ${
                isDelete
                  ? 'bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400'
                  : 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400'
              }`}
            >
              {isDelete ? <AlertTriangle size={28} /> : <HelpCircle size={28} />}
            </div>

            {/* Title */}
            <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight mb-2">
              {title}
            </h3>

            {/* Message */}
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs mb-6">
              {message}
            </p>

            {/* Actions Buttons */}
            <div className="flex w-full gap-3">
              <button
                onClick={onClose}
                className="flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-2xl font-bold text-xs uppercase tracking-wider transition-all border border-transparent dark:border-slate-800"
              >
                {cancelText}
              </button>
              <button
                onClick={() => {
                  onConfirm();
                  onClose();
                }}
                className={`flex-1 py-3 px-4 text-white rounded-2xl font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 border-b-2 ${
                  isDelete
                    ? 'bg-red-600 hover:bg-red-700 border-red-800'
                    : 'bg-indigo-600 hover:bg-indigo-700 border-indigo-800'
                }`}
              >
                {isDelete ? <Trash2 size={14} /> : <Check size={14} />}
                <span>{confirmText}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
