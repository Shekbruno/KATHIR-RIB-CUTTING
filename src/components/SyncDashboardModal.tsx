import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Cloud, CloudOff, Database, CheckCircle2, AlertCircle, Info, 
  HelpCircle, Copy, Check, Download, RefreshCw, Sparkles, ArrowRight, Server, ShieldCheck
} from 'lucide-react';

interface SyncDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  syncRoom: string;
  syncStatus: 'idle' | 'syncing' | 'success' | 'error';
  lastSyncedTime: string;
  onManualSync: () => void;
  isSyncEnabled: boolean;
  isOnline: boolean;
  dbStatus: {
    connected: boolean;
    provider: string;
    hasDatabaseUrl: boolean;
    error?: string | null;
  } | null;
  theme: 'light' | 'dark';
  onExportBackup: () => void;
}

export default function SyncDashboardModal({
  isOpen,
  onClose,
  syncRoom,
  syncStatus,
  lastSyncedTime,
  onManualSync,
  isSyncEnabled,
  isOnline,
  dbStatus,
  theme,
  onExportBackup
}: SyncDashboardModalProps) {
  const [copiedStep, setCopiedStep] = useState<number | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [activeStep, setActiveStep] = useState(1);

  if (!isOpen) return null;

  const isCloudConnected = dbStatus?.connected === true;

  const steps = [
    {
      id: 1,
      title: "Get a Free Cloud Database",
      desc: "Go to Neon.tech or Supabase.com and create a 100% free, high-performance PostgreSQL database project in 30 seconds.",
      link: "https://neon.tech",
      linkLabel: "Visit Neon.tech"
    },
    {
      id: 2,
      title: "Copy the Database URL",
      desc: "Copy your connection string. It will look like this: postgresql://[user]:[password]@[host]/[database]?sslmode=require",
      codeSample: "postgresql://neondb_owner:npg_xY1z...@ep-cool-snowflake-123.aws.neon.tech/neondb?sslmode=require"
    },
    {
      id: 3,
      title: "Add to Environment Variables",
      desc: "Open your AI Studio App Settings / Environment Variables menu, add a new variable with Key: DATABASE_URL and paste your copied connection string.",
      badge: "Key: DATABASE_URL"
    }
  ];

  const handleCopyCode = (text: string, id: number) => {
    navigator.clipboard.writeText(text);
    setCopiedStep(id);
    setTimeout(() => setCopiedStep(null), 2000);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
        {/* Backdrop overlay */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
        />

        {/* Modal Window Container */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ type: "spring", duration: 0.5 }}
          className={`relative w-full max-w-2xl rounded-3xl shadow-2xl border flex flex-col overflow-hidden max-h-[90vh] ${
            theme === 'dark' 
              ? 'bg-slate-950 border-slate-800 text-slate-100' 
              : 'bg-white border-slate-100 text-slate-800'
          }`}
        >
          {/* Header */}
          <div className={`px-6 py-5 border-b flex items-center justify-between shrink-0 ${
            theme === 'dark' ? 'border-slate-900 bg-slate-900/20' : 'border-slate-100 bg-slate-50/40'
          }`}>
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-2xl ${
                isCloudConnected ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
              }`}>
                <Cloud size={20} className={syncStatus === 'syncing' ? 'animate-pulse' : ''} />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider font-sans">
                  Sync & Storage Durability Hub
                </h3>
                <p className="text-[10px] text-slate-400 font-mono">
                  DURABILITY GRADE: {isCloudConnected ? '🎖️ ENTERPRISE-GRADE' : '⚠️ EPHEMERAL STATE'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className={`p-2 rounded-xl transition-colors hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer ${
                theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <X size={16} />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            
            {/* Realtime Connection Diagnostic Banner */}
            <div className={`p-5 rounded-2xl border flex flex-col sm:flex-row items-start gap-4 transition-all ${
              isCloudConnected 
                ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-800 dark:text-emerald-400' 
                : 'bg-amber-500/5 border-amber-500/20 text-amber-800 dark:text-amber-400'
            }`}>
              <div className={`p-3 rounded-2xl shrink-0 ${
                isCloudConnected ? 'bg-emerald-500/10' : 'bg-amber-500/10'
              }`}>
                {isCloudConnected ? <ShieldCheck size={26} /> : <AlertCircle size={26} />}
              </div>
              <div className="space-y-1.5 flex-1">
                <h4 className="text-xs font-black uppercase tracking-wider font-sans flex items-center gap-1.5">
                  {isCloudConnected 
                    ? 'Cloud SQL Connected & Fully Durable' 
                    : 'Storage running in Temporary Fallback Mode'
                  }
                  <span className={`inline-block w-2.5 h-2.5 rounded-full ${
                    !isOnline ? 'bg-rose-500' :
                    isCloudConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}></span>
                </h4>
                
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {isCloudConnected 
                    ? "Fantastic! Your database is linked to a permanent cloud PostgreSQL cluster. This means your ledger, employee roster, wage calculations, and client histories will remain 100% safe forever, surviving any upgrades, restarts, or user sign-outs."
                    : "Your data is currently stored on the application's temporary server disk. On system upgrades, restarts, or inactivity periods, this local container resets and any data stored here will be lost. To prevent this, you should connect a persistent database."
                  }
                </p>

                <div className="flex flex-wrap gap-2.5 pt-2 text-[10px] font-mono font-bold">
                  <span className={`px-2 py-0.5 rounded-md border ${
                    theme === 'dark' ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                  }`}>
                    PROVIDER: {dbStatus?.provider || 'Unknown'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-md border ${
                    isOnline ? 'bg-emerald-500/10 border-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 border-rose-500/10 text-rose-500'
                  }`}>
                    NETWORK STATE: {isOnline ? 'ONLINE' : 'OFFLINE'}
                  </span>
                </div>
              </div>
            </div>

            {/* Connection Error Warning Diagnostic Alert */}
            {dbStatus?.error && (
              <div className="p-4 rounded-2xl bg-rose-500/5 border border-rose-500/20 text-rose-800 dark:text-rose-400 text-xs space-y-2">
                <div className="flex items-center gap-1.5 font-black uppercase tracking-wider text-[10px]">
                  <AlertCircle size={14} className="text-rose-500 shrink-0" />
                  <span>Database Connection Issue Detected</span>
                </div>
                <p className="leading-relaxed font-mono text-[10px] bg-rose-500/10 p-3 rounded-xl border border-rose-500/10 break-all select-all">
                  {dbStatus.error}
                </p>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-sans pt-1 leading-relaxed">
                  💡 <strong>How to Fix:</strong> 
                  <ul className="list-disc list-inside mt-1 space-y-1 ml-1 text-[10px]">
                    <li>You must replace the placeholder <code>[YOUR-PASSWORD]</code> (including the brackets) with the database password you created in your Supabase dashboard.</li>
                    <li>If your password contains special characters (like <code>@</code>, <code>#</code>, <code>:</code>, or <code>/</code>), you should URL-encode them (e.g. <code>@</code> is <code>%40</code>, <code>#</code> is <code>%23</code>), or use a password without special characters for the database.</li>
                  </ul>
                </div>
              </div>
            )}

            {/* Sync Configuration Guide Accordion */}
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-[10px] uppercase tracking-wider text-slate-400 block font-sans">
                  🚀 STEP-BY-STEP AUTOMATION SETUP GUIDE (100% FREE)
                </span>
                <span className="text-[10px] font-mono text-indigo-500 font-bold">
                  Zero Maintenance Cost
                </span>
              </div>

              {/* Steps Layout */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {steps.map((step) => {
                  const isActive = activeStep === step.id;
                  return (
                    <div 
                      key={step.id}
                      onClick={() => setActiveStep(step.id)}
                      className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${
                        isActive 
                          ? 'border-indigo-500 bg-indigo-500/5 ring-2 ring-indigo-500/10' 
                          : theme === 'dark' 
                            ? 'border-slate-850 hover:border-slate-700 bg-slate-900/30' 
                            : 'border-slate-100 hover:border-slate-200 bg-slate-50/30'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className={`text-[10px] font-black font-mono w-5 h-5 rounded-full flex items-center justify-center ${
                          isActive 
                            ? 'bg-indigo-600 text-white' 
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}>
                          {step.id}
                        </span>
                        {step.id === 1 && (
                          <span className="bg-emerald-500/10 text-emerald-500 font-mono text-[8px] px-1.5 py-0.5 rounded-md font-black">
                            30 SECONDS
                          </span>
                        )}
                      </div>
                      <h5 className="text-[11px] font-black uppercase tracking-wide text-slate-800 dark:text-slate-200 font-sans">
                        {step.title}
                      </h5>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {step.desc}
                      </p>

                      {step.link && isActive && (
                        <a 
                          href={step.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>{step.linkLabel}</span>
                          <ArrowRight size={10} />
                        </a>
                      )}

                      {step.codeSample && isActive && (
                        <div className="mt-2.5 flex items-center justify-between gap-1.5 p-1 px-2 bg-slate-900 text-slate-300 rounded-lg text-[9px] font-mono border border-slate-800">
                          <span className="truncate max-w-[120px]">{step.codeSample}</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyCode(step.codeSample, step.id);
                            }}
                            className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white"
                          >
                            {copiedStep === step.id ? <Check size={10} /> : <Copy size={10} />}
                          </button>
                        </div>
                      )}

                      {step.badge && isActive && (
                        <span className="mt-2.5 inline-block bg-indigo-500/10 text-indigo-500 font-mono text-[9px] px-2 py-0.5 rounded-md font-bold border border-indigo-500/10">
                          {step.badge}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Offline Data Protection Net */}
            <div className={`p-4 rounded-2xl border ${
              theme === 'dark' ? 'border-slate-900 bg-slate-900/10' : 'border-slate-100 bg-slate-50/20'
            }`}>
              <div className="flex items-start gap-3">
                <div className="p-2 bg-indigo-500/10 text-indigo-500 rounded-xl shrink-0">
                  <Database size={16} />
                </div>
                <div className="space-y-1 flex-1">
                  <h4 className="text-xs font-black uppercase tracking-wider font-sans text-slate-800 dark:text-slate-200">
                    Why Social Media Apps Don't Lose Data
                  </h4>
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    Apps like Instagram or WhatsApp save every action to a local "offline queue" first, then retry syncing to their cloud cluster. 
                    We have upgraded your Kathir Ledger sync to do exactly this: we <strong>instantly auto-sync on every edit</strong> (with 1.5s debounce) and if you go offline, we queue changes locally and push them as soon as you reconnect!
                  </p>
                </div>
              </div>
            </div>

          </div>

          {/* Footer Actions */}
          <div className={`px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            theme === 'dark' ? 'border-slate-900 bg-slate-950' : 'border-slate-100 bg-slate-50/50'
          }`}>
            <button
              onClick={onExportBackup}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all border flex items-center gap-1.5 cursor-pointer ${
                theme === 'dark' 
                  ? 'border-slate-800 hover:bg-slate-900 text-slate-300' 
                  : 'border-slate-200 hover:bg-slate-100 text-slate-600 bg-white'
              }`}
            >
              <Download size={13} />
              <span>Offline JSON Export</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={onManualSync}
                disabled={syncStatus === 'syncing' || !isSyncEnabled}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white rounded-xl font-bold text-xs uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={12} className={syncStatus === 'syncing' ? 'animate-spin' : ''} />
                <span>Sync Diagnostics</span>
              </button>
              
              <button
                onClick={onClose}
                className={`px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all cursor-pointer ${
                  theme === 'dark' ? 'bg-slate-900 hover:bg-slate-850 text-white' : 'bg-slate-200 hover:bg-slate-350 text-slate-800'
                }`}
              >
                Done
              </button>
            </div>
          </div>

        </motion.div>
      </div>
    </AnimatePresence>
  );
}
