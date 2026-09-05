import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldAlert, Lock, KeyRound, Smartphone, LogOut, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';

interface RevokedSessionOverlayProps {
  isRevoked: boolean;
  reason?: 'OWNER_REVOKED' | 'LIMIT_EXCEEDED';
  maxAllowedLogins: number;
  ownerPasscode: string;
  onReauthenticateOwner: (pin: string) => boolean;
}

export default function RevokedSessionOverlay({
  isRevoked,
  reason = 'OWNER_REVOKED',
  maxAllowedLogins,
  ownerPasscode,
  onReauthenticateOwner
}: RevokedSessionOverlayProps) {
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!isRevoked) return null;

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (onReauthenticateOwner(pinInput)) {
      setPinInput('');
      setErrorMsg('');
    } else {
      setErrorMsg('Incorrect Owner PIN/Passcode. Access denied.');
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-slate-950/90 backdrop-blur-xl flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-slate-900 border-2 border-rose-500/50 rounded-3xl p-6 sm:p-8 max-w-md w-full text-center space-y-6 shadow-2xl shadow-rose-950/50 text-white relative overflow-hidden"
      >
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-rose-500/10 rounded-full blur-2xl"></div>

        <div className="w-16 h-16 bg-rose-500/10 border-2 border-rose-500/30 rounded-2xl flex items-center justify-center mx-auto text-rose-400 shadow-inner">
          <ShieldAlert size={36} />
        </div>

        <div className="space-y-2">
          <span className="px-3 py-1 bg-rose-950 text-rose-300 border border-rose-800/60 rounded-full text-[10px] font-black uppercase tracking-widest inline-block">
            {reason === 'LIMIT_EXCEEDED' ? 'Live Login Limit Exceeded' : 'Session Force Revoked'}
          </span>
          <h2 className="text-2xl font-black uppercase tracking-tight text-white">Access Locked by Owner</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            {reason === 'LIMIT_EXCEEDED'
              ? `The shop owner has restricted active logins to a maximum of ${maxAllowedLogins} live device(s). This device cannot login right now.`
              : 'Your login session was terminated by the shop Owner to prevent unauthorized third-party access.'
            }
          </p>
        </div>

        <form onSubmit={handleUnlock} className="space-y-4 pt-2">
          <div className="space-y-1.5 text-left">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
              Enter Owner Passcode to Re-activate
            </label>
            <div className="relative">
              <input
                type="password"
                placeholder="Enter Owner PIN (Default: 1234)"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setErrorMsg('');
                }}
                className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-center text-lg font-mono tracking-widest text-white focus:ring-2 focus:ring-rose-500 outline-none"
              />
            </div>
            {errorMsg && (
              <p className="text-xs font-bold text-rose-400 flex items-center justify-center gap-1 mt-1">
                <AlertTriangle size={12} /> {errorMsg}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-3.5 bg-rose-600 hover:bg-rose-500 active:scale-[0.99] text-white font-black text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-rose-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <KeyRound size={16} /> Re-claim Session as Owner
          </button>
        </form>

        <div className="pt-2 border-t border-slate-800/80 text-[10px] text-slate-500 font-mono">
          Kathir Billing System &bull; Unauthorized Third-Party Login Protection
        </div>
      </motion.div>
    </div>
  );
}
