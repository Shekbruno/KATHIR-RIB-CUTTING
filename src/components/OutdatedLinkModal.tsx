import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldAlert, ExternalLink, KeyRound, Copy, Check, Lock, Sparkles, ArrowRight, AlertTriangle } from 'lucide-react';

interface OutdatedLinkModalProps {
  isLocked: boolean;
  upgradedLinkKey: string;
  ownerPasscode: string;
  onUpgradeLink: () => void;
  onUnlockWithPin: (pin: string) => boolean;
  onCopyUpgradedLink: () => void;
}

export default function OutdatedLinkModal({
  isLocked,
  upgradedLinkKey,
  ownerPasscode,
  onUpgradeLink,
  onUnlockWithPin,
  onCopyUpgradedLink
}: OutdatedLinkModalProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [isCopied, setIsCopied] = useState(false);
  const [showPinForm, setShowPinForm] = useState(false);

  if (!isLocked) return null;

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;
    const success = onUnlockWithPin(pinInput.trim());
    if (success) {
      setPinInput('');
      setPinError('');
    } else {
      setPinError('Incorrect Owner/Manager PIN. Access denied.');
    }
  };

  const handleCopy = () => {
    onCopyUpgradedLink();
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-[250] bg-slate-950/92 backdrop-blur-2xl flex items-center justify-center p-4 sm:p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-slate-900 border-2 border-amber-500/40 rounded-3xl p-6 sm:p-8 max-w-lg w-full text-center space-y-6 shadow-2xl shadow-amber-950/40 text-white relative overflow-hidden"
      >
        {/* Glowing Background Accent */}
        <div className="absolute -top-16 -right-16 w-40 h-40 bg-amber-500/15 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-rose-500/15 rounded-full blur-3xl pointer-events-none"></div>

        {/* Header Badge & Icon */}
        <div className="relative z-10 flex flex-col items-center space-y-3">
          <div className="w-16 h-16 bg-amber-500/10 border-2 border-amber-500/30 rounded-2xl flex items-center justify-center text-amber-400 shadow-inner">
            <ShieldAlert size={34} />
          </div>

          <div className="space-y-1">
            <span className="px-3 py-1 bg-amber-950/80 text-amber-300 border border-amber-800/60 rounded-full text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1.5">
              <Lock size={11} />
              <span>Old Link Access Restricted</span>
            </span>
            <h2 className="text-2xl font-black uppercase tracking-tight text-white mt-2">
              Outdated Link Detected
            </h2>
          </div>
        </div>

        {/* Explanatory Text */}
        <p className="text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
          You are opening the app through an <strong className="text-amber-300 font-semibold">older or non-upgraded URL link</strong>. Interface functions and data access are locked on outdated links. Please switch to our official <strong className="text-emerald-400 font-semibold">Upgraded Link</strong> to continue.
        </p>

        {/* Upgraded Link Box */}
        <div className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-2 text-left">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-400">
            <span>Required Upgraded URL Format</span>
            <span className="text-emerald-400 font-mono text-[9px] bg-emerald-950/60 border border-emerald-800/50 px-2 py-0.5 rounded-md">
              v2 Upgraded
            </span>
          </div>
          <div className="text-xs font-mono text-emerald-300 bg-slate-950/80 p-2.5 rounded-xl border border-slate-800/90 break-all select-all flex items-center justify-between gap-2">
            <span>{typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}?v=${upgradedLinkKey}` : `https://.../?v=${upgradedLinkKey}`}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors shrink-0 cursor-pointer"
              title="Copy link"
            >
              {isCopied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-3 pt-1">
          {/* Main Action: Automatically upgrade URL */}
          <button
            type="button"
            onClick={onUpgradeLink}
            className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-black text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles size={16} />
            <span>Open & Upgrade To New Link Now</span>
            <ArrowRight size={16} />
          </button>

          {/* Secondary Action: Copy Upgraded Link */}
          <button
            type="button"
            onClick={handleCopy}
            className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs uppercase tracking-wider rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {isCopied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            <span>{isCopied ? 'Upgraded Link Copied!' : 'Copy New Upgraded Shareable Link'}</span>
          </button>

          {/* Tertiary Action: Owner Override PIN Toggle */}
          {!showPinForm ? (
            <button
              type="button"
              onClick={() => setShowPinForm(true)}
              className="text-[11px] font-bold text-amber-400 hover:text-amber-300 underline underline-offset-4 transition-colors pt-1 cursor-pointer"
            >
              Owner or Manager? Override & Unlock via PIN
            </button>
          ) : (
            <form onSubmit={handlePinSubmit} className="pt-2 border-t border-slate-800 space-y-3">
              <div className="space-y-1 text-left">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Enter Owner PIN to Authorize Link
                </label>
                <input
                  type="password"
                  placeholder="Enter Owner PIN (Default: 1234)"
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError('');
                  }}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-center text-sm font-mono tracking-widest text-white outline-none focus:ring-2 focus:ring-amber-500"
                />
                {pinError && (
                  <p className="text-[11px] font-bold text-rose-400 flex items-center gap-1 mt-1">
                    <AlertTriangle size={12} /> {pinError}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                >
                  Unlock Session
                </button>
                <button
                  type="button"
                  onClick={() => setShowPinForm(false)}
                  className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800/80 text-[10px] text-slate-500 font-mono flex items-center justify-between">
          <span>Kathir Unit Security</span>
          <span>Version Enforcement v2.0</span>
        </div>
      </motion.div>
    </div>
  );
}
