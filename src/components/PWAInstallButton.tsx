import React, { useState } from 'react';
import { DownloadCloud, X, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  onAfterInstall?: (outcome: 'accepted' | 'dismissed' | 'unavailable') => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
  onAfterInstall,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    const outcome = await install();
    onAfterInstall?.(outcome);
  };

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={handleInstallClick}
        className={`flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer ${
          fullWidth ? 'w-full py-2.5 px-4 text-xs' : compact ? 'px-2.5 py-1.5 text-[10px]' : 'px-3.5 py-2 text-xs'
        }`}
        title="Install Kathir Rib Cutting Ledger on your device"
      >
        <DownloadCloud size={compact ? 13 : 15} className="shrink-0" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 font-black uppercase tracking-wider transition-all cursor-pointer ${
            fullWidth ? 'w-full py-2.5 px-4 text-xs' : compact ? 'px-2.5 py-1.5 text-[10px]' : 'px-3.5 py-2 text-xs'
          }`}
          title="Add Kathir Rib Cutting Ledger to your iPhone/iPad home screen"
        >
          <Share size={compact ? 12 : 14} className="shrink-0" />
          <span>{compact ? 'Install' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/pwa-192x192.png"
                    alt="Kathir Rib Cutting logo"
                    className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white leading-tight">
                      Install Kathir Rib
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Add to iPhone / iPad Home Screen
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Close install instructions"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-700/60">
                <p>
                  1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                </p>
                <p>
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.
                </p>
                <p>
                  3. Tap <strong>Add</strong> in the top-right corner to finish installing.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export default PWAInstallButton;
