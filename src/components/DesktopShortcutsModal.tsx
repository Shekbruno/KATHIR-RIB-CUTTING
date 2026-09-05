import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Keyboard, 
  Monitor, 
  Laptop, 
  Maximize2, 
  Minimize2, 
  Columns, 
  PanelLeftClose, 
  PanelLeftOpen, 
  Moon, 
  Sun, 
  Zap, 
  SplitSquareHorizontal,
  SlidersHorizontal
} from 'lucide-react';

interface DesktopShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  desktopWidescreen: boolean;
  onToggleWidescreen: () => void;
  desktopSidebarCollapsed: boolean;
  onToggleSidebarCollapse: () => void;
  desktopSplitLedger: boolean;
  onToggleSplitLedger: () => void;
  desktopDensity: 'compact' | 'normal' | 'spacious';
  onChangeDensity: (density: 'compact' | 'normal' | 'spacious') => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export default function DesktopShortcutsModal({
  isOpen,
  onClose,
  desktopWidescreen,
  onToggleWidescreen,
  desktopSidebarCollapsed,
  onToggleSidebarCollapse,
  desktopSplitLedger,
  onToggleSplitLedger,
  desktopDensity,
  onChangeDensity,
  isFullscreen,
  onToggleFullscreen,
  theme,
  onToggleTheme,
}: DesktopShortcutsModalProps) {
  if (!isOpen) return null;

  const shortcutsList = [
    {
      category: '🚀 Navigation & Modules',
      items: [
        { keys: ['Alt', '1'], label: 'Switch to Client Ledger' },
        { keys: ['Alt', '2'], label: 'Switch to Daily Journal' },
        { keys: ['Alt', '3'], label: 'Switch to Owner Dashboard' },
        { keys: ['Alt', '4'], label: 'Switch to Cash Desk (In/Out)' },
        { keys: ['Alt', '5'], label: 'Switch to Attendance & Wages' },
        { keys: ['Alt', '6'], label: 'Switch to System Hub & Settings' },
      ]
    },
    {
      category: '⚡ Quick Operator Actions',
      items: [
        { keys: ['Ctrl', 'K'], altKeys: ['/'], label: 'Instant Client Search' },
        { keys: ['Alt', 'N'], label: 'Register New Client Account' },
        { keys: ['Alt', 'P'], label: 'Open Thermal Slip Print Preview' },
        { keys: ['Esc'], label: 'Close Modals / Deselect Client' },
      ]
    },
    {
      category: '🖥️ Laptop & Desktop Display Modes',
      items: [
        { keys: ['Alt', 'W'], label: 'Toggle Full Widescreen Mode' },
        { keys: ['Alt', 'S'], label: 'Toggle Split Dual-Pane Ledger' },
        { keys: ['Alt', 'B'], label: 'Collapse / Expand Sidebar' },
        { keys: ['Alt', 'F'], label: 'Toggle Fullscreen Focus Mode' },
        { keys: ['Alt', 'D'], label: 'Toggle Dark / Light Mode' },
        { keys: ['?'], altKeys: ['Ctrl', '/'], label: 'Open this Keyboard Shortcuts Hub' },
      ]
    }
  ];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6 bg-slate-950/70 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0"
          onClick={onClose}
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ type: 'spring', duration: 0.3 }}
          className="relative w-full max-w-3xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 z-10 flex flex-col"
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-indigo-600 text-white rounded-2xl shadow-sm">
                <Laptop size={20} />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black uppercase tracking-tight text-slate-800 dark:text-white flex items-center gap-2">
                  <span>Desktop & Laptop Optimization Hub</span>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                    Pro Desktop Mode
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Supercharge daily ledger speed on widescreen monitors, laptops, and desktop workstations.
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full transition-colors text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          {/* Body with Desktop Quick Toggles and Keyboard Shortcuts */}
          <div className="p-6 overflow-y-auto space-y-6">
            {/* Desktop Display Control Panel */}
            <div className="p-4 sm:p-5 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                <Monitor size={13} className="text-indigo-500" />
                <span>Live Desktop Display Settings</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* Widescreen Toggle */}
                <button
                  type="button"
                  onClick={onToggleWidescreen}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    desktopWidescreen
                      ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Columns size={16} className={desktopWidescreen ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'} />
                    <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                      desktopWidescreen ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}>
                      {desktopWidescreen ? 'Fluid 100%' : 'Boxed'}
                    </span>
                  </div>
                  <div>
                    <div className="font-bold text-xs">Widescreen</div>
                    <div className="text-[9px] text-slate-400 dark:text-slate-500">Fluid viewport</div>
                  </div>
                </button>

                {/* Sidebar Collapse Toggle */}
                <button
                  type="button"
                  onClick={onToggleSidebarCollapse}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    desktopSidebarCollapsed
                      ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    {desktopSidebarCollapsed ? <PanelLeftOpen size={16} className="text-indigo-600 dark:text-indigo-400" /> : <PanelLeftClose size={16} className="text-slate-400" />}
                    <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                      desktopSidebarCollapsed ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}>
                      {desktopSidebarCollapsed ? 'Slim' : 'Full'}
                    </span>
                  </div>
                  <div>
                    <div className="font-bold text-xs">Sidebar Mode</div>
                    <div className="text-[9px] text-slate-400 dark:text-slate-500">Maximize workspace</div>
                  </div>
                </button>

                {/* Split-Screen Ledger Toggle */}
                <button
                  type="button"
                  onClick={onToggleSplitLedger}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    desktopSplitLedger
                      ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <SplitSquareHorizontal size={16} className={desktopSplitLedger ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'} />
                    <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                      desktopSplitLedger ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}>
                      {desktopSplitLedger ? 'Split' : 'Single'}
                    </span>
                  </div>
                  <div>
                    <div className="font-bold text-xs">Dual-Pane Ledger</div>
                    <div className="text-[9px] text-slate-400 dark:text-slate-500">Side-by-side desk</div>
                  </div>
                </button>

                {/* Fullscreen Focus Toggle */}
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isFullscreen
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    {isFullscreen ? <Minimize2 size={16} className="text-emerald-600 dark:text-emerald-400" /> : <Maximize2 size={16} className="text-slate-400" />}
                    <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                      isFullscreen ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}>
                      {isFullscreen ? 'Active' : 'Off'}
                    </span>
                  </div>
                  <div>
                    <div className="font-bold text-xs">Fullscreen Focus</div>
                    <div className="text-[9px] text-slate-400 dark:text-slate-500">Distraction-free</div>
                  </div>
                </button>
              </div>

              {/* Data Density Selector */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                  <SlidersHorizontal size={14} className="text-slate-400" />
                  <span>UI Information Density:</span>
                </div>
                <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                  {(['compact', 'normal', 'spacious'] as const).map((density) => (
                    <button
                      key={density}
                      type="button"
                      onClick={() => onChangeDensity(density)}
                      className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                        desktopDensity === density
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      {density}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Keyboard Shortcuts Master Grid */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                  <Keyboard size={14} className="text-indigo-500" />
                  <span>Desktop & Laptop Keyboard Shortcuts</span>
                </div>
                <span className="text-[9px] font-mono text-slate-400">Windows: Alt / Mac: Option</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {shortcutsList.map((categoryGroup, index) => (
                  <div 
                    key={index} 
                    className={`p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/40 space-y-2.5 ${
                      index === 2 ? 'md:col-span-2' : ''
                    }`}
                  >
                    <h4 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      {categoryGroup.category}
                    </h4>
                    <div className="space-y-1.5">
                      {categoryGroup.items.map((item, itemIdx) => (
                        <div key={itemIdx} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-900 last:border-0">
                          <span className="text-slate-600 dark:text-slate-400 font-medium">{item.label}</span>
                          <div className="flex items-center gap-1 shrink-0 ml-2">
                            {item.keys.map((k, kIdx) => (
                              <kbd
                                key={kIdx}
                                className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 shadow-xs"
                              >
                                {k}
                              </kbd>
                            ))}
                            {item.altKeys && (
                              <>
                                <span className="text-[10px] text-slate-400">or</span>
                                {item.altKeys.map((ak, akIdx) => (
                                  <kbd
                                    key={akIdx}
                                    className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 shadow-xs"
                                  >
                                    {ak}
                                  </kbd>
                                ))}
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-[11px]">
              <Zap size={14} className="text-amber-500 shrink-0" />
              <span>Tip: Press <kbd className="px-1.5 py-0.5 text-[9px] font-mono bg-slate-200 dark:bg-slate-800 rounded">?</kbd> anywhere to re-open this menu.</span>
            </div>
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider transition-colors shadow-sm cursor-pointer"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
