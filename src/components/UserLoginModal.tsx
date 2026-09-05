import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, User, KeyRound, ShieldCheck, AlertTriangle, ArrowRight, UserCheck, ShieldAlert, LogOut } from 'lucide-react';
import { UserAccount } from '../types';

interface UserLoginModalProps {
  isOpen: boolean;
  onClose?: () => void;
  users: UserAccount[];
  onLoginSuccess: (user: UserAccount) => void;
  currentUser?: UserAccount | null;
  onLogout?: () => void;
}

export default function UserLoginModal({
  isOpen,
  onClose,
  users,
  onLoginSuccess,
  currentUser,
  onLogout
}: UserLoginModalProps) {
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedQuickUser, setSelectedQuickUser] = useState<UserAccount | null>(null);

  if (!isOpen) return null;

  const activeUser = selectedQuickUser || users.find(
    u => u.username.toLowerCase() === usernameInput.trim().toLowerCase()
  );
  const isOwnerSelected = activeUser?.role === 'Owner' || usernameInput.trim().toLowerCase() === 'owner';

  const handleSelectQuickUser = (user: UserAccount) => {
    setSelectedQuickUser(user);
    setUsernameInput(user.username);
    setPasswordInput('');
    setErrorMsg('');
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedUser = usernameInput.trim();
    if (!trimmedUser) {
      setErrorMsg('Please enter your User ID / Username.');
      return;
    }

    // Match user by username (case-insensitive) or quick select match
    const targetUser = users.find(
      u => u.username.toLowerCase() === trimmedUser.toLowerCase()
    ) || (selectedQuickUser && selectedQuickUser.username.toLowerCase() === trimmedUser.toLowerCase() ? selectedQuickUser : null);

    if (!targetUser) {
      setErrorMsg(`User ID "${trimmedUser}" not found. Please check spelling or contact the Owner.`);
      return;
    }

    if (!targetUser.isActive) {
      setErrorMsg(`Account "${targetUser.fullName}" is disabled by the Owner.`);
      return;
    }

    // Check password set by owner in System Hub
    if (passwordInput !== targetUser.passwordHash) {
      setErrorMsg('Incorrect Password/PIN. Please enter the password set by the Owner.');
      return;
    }

    // Successful Login
    setUsernameInput('');
    setPasswordInput('');
    setErrorMsg('');
    setSelectedQuickUser(null);
    onLoginSuccess(targetUser);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[180] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-xl animate-fade-in">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 15 }}
          className="bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden text-white flex flex-col"
        >
          {/* Header Banner */}
          <div className="p-6 bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 border-b border-slate-800 relative">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-indigo-600/20 border border-indigo-500/30 rounded-2xl text-indigo-400">
                <ShieldCheck size={28} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-black tracking-tight uppercase text-white">Kathir Staff Access</h3>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Secure Login
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">Enter individual User ID &amp; Password to authorize session</p>
              </div>
            </div>

            {onClose && currentUser && (
              <button
                type="button"
                onClick={onClose}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-full transition-colors"
              >
                ✕
              </button>
            )}
          </div>

          <div className="p-6 space-y-6">
            {/* Quick Account Selector Shortcuts */}
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
                Select Staff Account (Quick Switch)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                {users.filter(u => u.isActive).map(u => {
                  const isSelected = (selectedQuickUser?.id === u.id) || (usernameInput.trim().toLowerCase() === u.username.toLowerCase());
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleSelectQuickUser(u)}
                      className={`p-2.5 rounded-2xl border text-left transition-all flex flex-col gap-1 cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-md'
                          : 'bg-slate-800/60 border-slate-700/60 text-slate-300 hover:bg-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-700 text-indigo-300 truncate max-w-[70px]">
                          {u.role}
                        </span>
                        {isSelected && <UserCheck size={12} className="text-indigo-400 shrink-0" />}
                      </div>
                      <span className="font-bold text-xs truncate mt-0.5">{u.fullName}</span>
                      <span className="text-[9px] font-mono text-slate-400 truncate">@{u.username}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Login Form */}
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
                  User ID / Username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-3.5 text-slate-400">
                    <User size={16} />
                  </span>
                  <input
                    type="text"
                    placeholder="Enter assigned User ID"
                    value={usernameInput}
                    onChange={(e) => {
                      setUsernameInput(e.target.value);
                      setErrorMsg('');
                    }}
                    className="w-full pl-10 pr-4 py-3 bg-slate-800/90 border border-slate-700 rounded-2xl text-sm font-mono font-bold text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
                    Password / Access PIN
                  </label>
                  {isOwnerSelected && activeUser?.passwordHash === '1234' && (
                    <span className="text-[9px] font-mono text-indigo-400">Default Owner PIN: 1234</span>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-3.5 text-slate-400">
                    <KeyRound size={16} />
                  </span>
                  <input
                    type="password"
                    placeholder="Enter password"
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      setErrorMsg('');
                    }}
                    className="w-full pl-10 pr-4 py-3 bg-slate-800/90 border border-slate-700 rounded-2xl text-sm font-mono font-bold text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 bg-rose-950/60 border border-rose-800/60 rounded-2xl text-xs text-rose-300 flex items-center gap-2">
                  <AlertTriangle size={16} className="text-rose-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.99] text-white font-black text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                <Lock size={15} /> Authenticate &amp; Open Billing System
                <ArrowRight size={15} />
              </button>
            </form>

            {currentUser && onLogout && (
              <div className="pt-3 border-t border-slate-800 flex justify-between items-center text-xs">
                <span className="text-slate-400 font-mono">Current: <b className="text-white">{currentUser.fullName}</b> (@{currentUser.username})</span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <LogOut size={13} /> Logout
                </button>
              </div>
            )}
          </div>

          <div className="p-4 bg-slate-950 border-t border-slate-800 text-[10px] text-center text-slate-500 font-mono">
            Protected by Kathir Unit Security &bull; Role-Based Access Control Enabled
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
