import React, { useState, useEffect } from 'react';
import { Settings, Save, Sun, Moon, Palette, Database, UploadCloud, DownloadCloud, Edit, AlertCircle, Lock, Unlock, ShieldAlert, KeyRound, X, Trash2, Plus, Globe, RefreshCw, Sparkles, Scale, Smartphone, UserX, ShieldCheck, UserCheck, Users, Key, Tags, TrendingDown, TrendingUp, Mic, RotateCcw } from 'lucide-react';
import QuickConfirmModal from './QuickConfirmModal';
import { FabricRates, ActiveSession, SessionGuardConfig, UserAccount } from '../types';
import { PaletteName, ThemeStyles, PALETTES } from '../lib/theme';
import { AssistantFabSettings, DEFAULT_ASSISTANT_FAB_SETTINGS } from './FloatingAssistantButton';

interface SystemHubTabProps {
  rates: FabricRates;
  onSaveRates: (rates: FabricRates) => void;
  inchMeasurements?: string[];
  cmMeasurements?: string[];
  onSaveMeasurements?: (inchList: string[], cmList: string[]) => void;
  theme: 'light' | 'dark';
  onChangeTheme: (theme: 'light' | 'dark') => void;
  palette: PaletteName;
  onChangePalette: (palette: PaletteName) => void;
  onExportBackup: () => void;
  onImportBackup: (e: React.ChangeEvent<HTMLInputElement>) => void;
  styles: ThemeStyles;
  ownerPasscode: string;
  onUpdatePasscode: (newPasscode: string) => void;
  securityQuestion: string;
  securityAnswer: string;
  onUpdateSecurityQA: (question: string, answer: string) => void;
  isOwnerUnlocked: boolean;
  onLockSession: () => void;
  expenseCategories: string[];
  otcServiceTypes: string[];
  onUpdateExpenseCategories: (newCategories: string[]) => void;
  onUpdateOtcServiceTypes: (newServiceTypes: string[]) => void;
  
  // Cloud Sync Props
  isSyncEnabled: boolean;
  onToggleSync: (val: boolean) => void;
  syncRoom: string;
  onChangeSyncRoom: (room: string) => void;
  syncStatus: 'idle' | 'syncing' | 'success' | 'error';
  lastSyncedTime: string;
  onManualSync: () => void;

  // PWA Installation Props
  deferredPrompt?: any;
  isAppInstalled?: boolean;
  onInstallApp?: () => void;

  // Audit Logs & User Switching Props
  auditLogs?: any[];
  currentOperator?: string;
  onSwitchOperator?: (name: string) => void;

  // Active Sessions & Login Guard Props
  activeSessions?: ActiveSession[];
  sessionGuardConfig?: SessionGuardConfig;
  onUpdateSessionGuardConfig?: (config: SessionGuardConfig) => void;
  onForceLogoutSession?: (sessionId: string) => void;
  onRevokeAllOtherSessions?: () => void;

  // Staff User Accounts & Password Management Props
  userAccounts?: UserAccount[];
  currentUserAccount?: UserAccount | null;
  onAddUserAccount?: (user: Omit<UserAccount, 'id' | 'createdAt'>) => void;
  onUpdateUserAccount?: (id: string, updates: Partial<UserAccount>) => void;
  onDeleteUserAccount?: (id: string) => void;
  onOpenLoginModal?: () => void;

  // Upgraded Link & Version Enforcement Props
  isLinkUpgradeEnforced?: boolean;
  upgradedLinkKey?: string;
  onUpdateLinkUpgradeGuard?: (enforced: boolean, key: string) => void;

  // Floating Assistant Button Settings Props
  assistantFabSettings?: AssistantFabSettings;
  onUpdateAssistantFabSettings?: (next: AssistantFabSettings) => void;
  onResetAssistantFabPosition?: () => void;
}

export default function SystemHubTab({
  rates,
  onSaveRates,
  inchMeasurements = [],
  cmMeasurements = [],
  onSaveMeasurements,
  theme,
  onChangeTheme,
  palette,
  onChangePalette,
  onExportBackup,
  onImportBackup,
  styles,
  ownerPasscode,
  onUpdatePasscode,
  securityQuestion,
  securityAnswer,
  onUpdateSecurityQA,
  isOwnerUnlocked,
  onLockSession,
  expenseCategories,
  otcServiceTypes,
  onUpdateExpenseCategories,
  onUpdateOtcServiceTypes,
  
  // Cloud Sync Props
  isSyncEnabled,
  onToggleSync,
  syncRoom,
  onChangeSyncRoom,
  syncStatus,
  lastSyncedTime,
  onManualSync,

  // PWA Installation Props
  deferredPrompt,
  isAppInstalled,
  onInstallApp,

  // Audit Logs & User Switching
  auditLogs = [],
  currentOperator = 'Kathir Unit Manager',
  onSwitchOperator,

  // Active Sessions & Login Guard Props
  activeSessions = [],
  sessionGuardConfig = { maxAllowedLogins: 3, preventThirdPartyLogins: true },
  onUpdateSessionGuardConfig,
  onForceLogoutSession,
  onRevokeAllOtherSessions,

  // Staff User Accounts & Credentials Props
  userAccounts = [],
  currentUserAccount = null,
  onAddUserAccount,
  onUpdateUserAccount,
  onDeleteUserAccount,
  onOpenLoginModal,

  // Upgraded Link & Version Enforcement Props
  isLinkUpgradeEnforced = true,
  upgradedLinkKey = 'v2',
  onUpdateLinkUpgradeGuard,

  // Floating Assistant Button Settings Props
  assistantFabSettings = DEFAULT_ASSISTANT_FAB_SETTINGS,
  onUpdateAssistantFabSettings,
  onResetAssistantFabPosition
}: SystemHubTabProps) {
  const [localRates, setLocalRates] = useState<FabricRates>({ ...rates });
  const [editingRates, setEditingRates] = useState(false);
  const [newFabricName, setNewFabricName] = useState('');
  const [newFabricRate, setNewFabricRate] = useState('');

  // User Account Management Local Form States
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<'Owner' | 'Manager' | 'Operator'>('Operator');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editPasswordInput, setEditPasswordInput] = useState('');

  // Custom Measurements States
  const [localInchMeasurements, setLocalInchMeasurements] = useState<string[]>(inchMeasurements);
  const [localCmMeasurements, setLocalCmMeasurements] = useState<string[]>(cmMeasurements);
  const [editingMeasurements, setEditingMeasurements] = useState(false);
  const [measurementSubTab, setMeasurementSubTab] = useState<'inch' | 'cm'>('inch');
  const [newMeasurementVal, setNewMeasurementVal] = useState('');

  useEffect(() => {
    if (!editingRates) {
      setLocalRates({ ...rates });
    }
  }, [rates, editingRates]);

  useEffect(() => {
    if (!editingMeasurements) {
      setLocalInchMeasurements(inchMeasurements);
    }
  }, [inchMeasurements, editingMeasurements]);

  useEffect(() => {
    if (!editingMeasurements) {
      setLocalCmMeasurements(cmMeasurements);
    }
  }, [cmMeasurements, editingMeasurements]);

  const handleDeleteFabric = (fabricKey: string) => {
    setLocalRates(prev => {
      const updated = { ...prev };
      delete updated[fabricKey];
      return updated;
    });
  };

  const handleAddFabric = () => {
    const trimmed = newFabricName.trim();
    if (!trimmed) {
      alert("Please enter a fabric type name.");
      return;
    }
    if (trimmed.toLowerCase() === 'custom') {
      alert("The name 'Custom' is reserved.");
      return;
    }
    if (localRates[trimmed]) {
      alert(`Fabric type "${trimmed}" already exists.`);
      return;
    }
    const rateVal = parseFloat(newFabricRate) || 0;
    setLocalRates(prev => ({
      ...prev,
      [trimmed]: rateVal
    }));
    setNewFabricName('');
    setNewFabricRate('');
  };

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

  // Security Form States
  const [pinInput, setPinInput] = useState(ownerPasscode);
  const [secQuestion, setSecQuestion] = useState(securityQuestion);
  const [secAnswer, setSecAnswer] = useState(securityAnswer);

  // Category Navigation State
  const [activeCategory, setActiveCategory] = useState<'users' | 'devices' | 'rates' | 'theme' | 'assistant' | 'audit' | 'all'>('users');

  const cardBg = theme === 'dark' ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800';
  const inputBg = theme === 'dark' ? 'bg-slate-800 text-white border-slate-700' : 'bg-slate-50 text-slate-900 border-slate-200';
  const labelText = theme === 'dark' ? 'text-slate-300' : 'text-slate-700';
  const mutedText = theme === 'dark' ? 'text-slate-400' : 'text-slate-500';

  const handleRateChange = (key: string, val: string) => {
    setLocalRates(prev => ({
      ...prev,
      [key]: parseFloat(val) || 0
    }));
  };

  const handleSaveLocalRates = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveRates(localRates);
    setEditingRates(false);
  };

  const handleAddMeasurement = () => {
    let trimmed = newMeasurementVal.trim();
    if (!trimmed) return;
    
    // Check and append unit automatically if not written by the user
    if (measurementSubTab === 'inch') {
      if (!trimmed.toLowerCase().endsWith('inch') && !trimmed.endsWith('"')) {
        trimmed = `${trimmed} inch`;
      }
      if (localInchMeasurements.includes(trimmed)) {
        return; // Avoid duplicate
      }
      setLocalInchMeasurements(prev => [...prev, trimmed]);
    } else {
      if (!trimmed.toLowerCase().endsWith('cm')) {
        trimmed = `${trimmed} cm`;
      }
      if (localCmMeasurements.includes(trimmed)) {
        return; // Avoid duplicate
      }
      setLocalCmMeasurements(prev => [...prev, trimmed]);
    }
    setNewMeasurementVal('');
  };

  const handleDeleteMeasurement = (item: string, type: 'inch' | 'cm') => {
    if (type === 'inch') {
      setLocalInchMeasurements(prev => prev.filter(i => i !== item));
    } else {
      setLocalCmMeasurements(prev => prev.filter(i => i !== item));
    }
  };

  const handleSaveLocalMeasurements = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSaveMeasurements) {
      onSaveMeasurements(localInchMeasurements, localCmMeasurements);
    }
    setEditingMeasurements(false);
  };

  const [showPwd, setShowPwd] = useState(false);

  const handleSavePIN = () => {
    if (pinInput.length < 4 || pinInput.length > 16) {
      alert('Password must be between 4 and 16 characters long.');
      return;
    }
    onUpdatePasscode(pinInput);
    alert('Owner security password updated successfully!');
  };

  const handleSaveQA = () => {
    if (!secAnswer.trim()) {
      alert('Please enter a recovery answer.');
      return;
    }
    onUpdateSecurityQA(secQuestion, secAnswer);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      
      {/* Tab Header banner */}
      <div className={`p-6 rounded-[2.5rem] border ${cardBg}`}>
        <div className="flex items-center gap-3">
          <div className={`p-3 rounded-2xl ${styles.primaryLightBg} ${styles.primaryLightText}`}>
            <Settings size={24} />
          </div>
          <div>
            <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${styles.primaryLightBg} ${styles.primaryLightText} border`}>
              Cluster Master Hub
            </span>
            <h2 className="text-3xl font-black tracking-tight uppercase mt-1">System & Floor Settings</h2>
            <p className={`${mutedText} text-xs mt-1`}>Configure core fabric metrics, customize color palettes, switch styles, and manage database persistence.</p>
          </div>
        </div>
      </div>

      {/* Simplified Category Navigation Bar */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200/20 overflow-x-auto scrollbar-none shadow-inner">
        {[
          { id: 'users', label: 'Users & Passwords', icon: Users, count: userAccounts.length },
          { id: 'devices', label: 'Devices & Guard', icon: Smartphone, count: activeSessions.length },
          { id: 'rates', label: 'Rates & Categories', icon: Scale },
          { id: 'theme', label: 'Theme & Sync', icon: Palette },
          { id: 'assistant', label: 'Assistant Button', icon: Mic },
          { id: 'audit', label: 'Audit Logs', icon: RefreshCw, count: auditLogs.length },
          { id: 'all', label: 'All Options', icon: Settings },
        ].map((cat) => {
          const Icon = cat.icon;
          const isSelected = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id as any)}
              className={`px-3.5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25 scale-[1.02]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <Icon size={15} />
              <span>{cat.label}</span>
              {cat.count !== undefined && (
                <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}>
                  {cat.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Fabric pricing matrix */}
        {(activeCategory === 'rates' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-4 shadow-md animate-fade-in`}>
            <div className="flex justify-between items-center border-b border-slate-200/10 pb-3">
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">Fabric Pricing Matrix (INR/kg)</h3>
              {!editingRates && (
                <button
                  type="button"
                  onClick={() => setEditingRates(true)}
                  className={`px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-black uppercase tracking-wider rounded-lg border border-slate-200/15 text-slate-600 dark:text-slate-300 transition-all flex items-center gap-1`}
                >
                  <Edit size={10} /> Edit Rates
                </button>
              )}
            </div>

            <form onSubmit={handleSaveLocalRates} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {Object.keys(localRates).filter(k => k !== 'Custom').map(fabricKey => (
                  <div key={fabricKey} className="space-y-1 relative group animate-fade-in">
                    <div className="flex justify-between items-center">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">{fabricKey}</label>
                      {editingRates && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFabric(fabricKey)}
                          className="text-rose-500 hover:text-rose-700 p-0.5 rounded transition-colors cursor-pointer"
                          title={`Delete ${fabricKey}`}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">₹</span>
                      <input
                        type="number"
                        disabled={!editingRates}
                        value={localRates[fabricKey]}
                        onChange={(e) => handleRateChange(fabricKey, e.target.value)}
                        className={`w-full pl-7 pr-3 py-2.5 rounded-xl outline-none font-mono font-bold text-sm transition-all focus:ring-2 focus:ring-indigo-500 disabled:opacity-70 ${inputBg}`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {editingRates && (
                <div className={`p-4 rounded-3xl border ${theme === 'dark' ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-100'} space-y-3 mt-4`}>
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Add New Fabric Type</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Fabric Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Cotton Rib"
                        value={newFabricName}
                        onChange={(e) => setNewFabricName(e.target.value)}
                        className={`w-full px-3 py-2 rounded-xl outline-none text-xs font-bold ${inputBg}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Rate (₹/kg)</label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <span className="absolute left-3 top-2 text-xs text-slate-400 font-bold">₹</span>
                          <input
                            type="number"
                            placeholder="400"
                            value={newFabricRate}
                            onChange={(e) => setNewFabricRate(e.target.value)}
                            className={`w-full pl-7 pr-3 py-2 rounded-xl outline-none text-xs font-mono font-bold ${inputBg}`}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleAddFabric}
                          className={`px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl text-white bg-emerald-600 hover:bg-emerald-700 transition-colors flex items-center gap-1 shrink-0 cursor-pointer`}
                        >
                          <Plus size={12} /> Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {editingRates && (
                <button
                  type="submit"
                  className={`w-full py-3.5 text-white text-xs font-black uppercase tracking-widest rounded-2xl border-b-4 transition-all flex items-center justify-center gap-2 cursor-pointer ${styles.primaryBg} ${styles.primaryHover} ${styles.primaryBorder}`}
                >
                  <Save size={12} /> Save Rates Matrix
                </button>
              )}
            </form>
          </div>
        )}

        {/* Fabric Measurement Matrix */}
        {(activeCategory === 'rates' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-4 shadow-md animate-fade-in`}>
          <div className="flex justify-between items-center border-b border-slate-200/10 pb-3">
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">Fabric Measurement Matrix</h3>
              <p className="text-[10px] text-slate-400 font-medium">Configure options for fast batch-entry selection</p>
            </div>
            {!editingMeasurements && (
              <button
                type="button"
                onClick={() => setEditingMeasurements(true)}
                className={`px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-black uppercase tracking-wider rounded-lg border border-slate-200/15 text-slate-600 dark:text-slate-300 transition-all flex items-center gap-1`}
              >
                <Edit size={10} /> Edit Matrix
              </button>
            )}
          </div>

          {/* Sub-tabs to toggle between Inch and CM lists */}
          <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-950/40 rounded-xl border border-slate-200/10">
            <button
              type="button"
              onClick={() => setMeasurementSubTab('inch')}
              className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all ${
                measurementSubTab === 'inch'
                  ? `${styles.primaryBg} text-white shadow-sm`
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              Inch Matrix (Dia)
            </button>
            <button
              type="button"
              onClick={() => setMeasurementSubTab('cm')}
              className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all ${
                measurementSubTab === 'cm'
                  ? `${styles.primaryBg} text-white shadow-sm`
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              CM Matrix (Collar)
            </button>
          </div>

          <form onSubmit={handleSaveLocalMeasurements} className="space-y-4">
            {/* Grid of existing measurements in selected tab */}
            <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-1 scrollbar-thin">
              {(measurementSubTab === 'inch' ? localInchMeasurements : localCmMeasurements).map((item) => (
                <div
                  key={item}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold font-mono flex items-center gap-2 transition-all ${
                    editingMeasurements
                      ? 'border-rose-300 dark:border-rose-900/50 bg-rose-50/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/5 dark:bg-slate-900/20'
                  }`}
                >
                  <span>{item}</span>
                  {editingMeasurements && (
                    <button
                      type="button"
                      onClick={() => handleDeleteMeasurement(item, measurementSubTab)}
                      className="text-rose-500 hover:text-rose-700 hover:scale-110 transition-transform cursor-pointer p-0.5 rounded"
                      title={`Remove ${item}`}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              ))}
              {(measurementSubTab === 'inch' ? localInchMeasurements : localCmMeasurements).length === 0 && (
                <div className="w-full text-center py-6 text-xs text-slate-400 font-medium">
                  No options configured. Use form below to add.
                </div>
              )}
            </div>

            {editingMeasurements && (
              <div className={`p-4 rounded-3xl border ${theme === 'dark' ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-100'} space-y-3 mt-4 animate-fade-in`}>
                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Add New {measurementSubTab === 'inch' ? 'Inch' : 'CM'} Option
                </h4>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      placeholder={measurementSubTab === 'inch' ? "e.g. 24 inch or 24" : "e.g. 22 cm or 22"}
                      value={newMeasurementVal}
                      onChange={(e) => setNewMeasurementVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddMeasurement();
                        }
                      }}
                      className={`w-full px-3 py-2 rounded-xl outline-none text-xs font-bold font-mono ${inputBg}`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddMeasurement}
                    className={`px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl text-white bg-emerald-600 hover:bg-emerald-700 transition-colors flex items-center gap-1 shrink-0 cursor-pointer`}
                  >
                    <Plus size={12} /> Add
                  </button>
                </div>
                <p className="text-[9px] text-slate-400 leading-tight font-medium">
                  Unit (inch/cm) is appended automatically if omitted. Press Enter or click Add to append to list.
                </p>
              </div>
            )}

            {editingMeasurements && (
              <button
                type="submit"
                className={`w-full py-3.5 text-white text-xs font-black uppercase tracking-widest rounded-2xl border-b-4 transition-all flex items-center justify-center gap-2 cursor-pointer ${styles.primaryBg} ${styles.primaryHover} ${styles.primaryBorder}`}
              >
                <Save size={12} /> Save Measurements Matrix
              </button>
            )}
          </form>
        </div>
        )}

        {/* Visual Appearance theme & palette */}
        {(activeCategory === 'theme' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-5 shadow-md animate-fade-in`}>
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 border-b border-slate-200/10 pb-3">Appearance & Styling</h3>
            
            {/* Theme selection */}
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">System Style Theme</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeTheme('light')}
                  className={`py-3.5 rounded-xl border font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                    theme === 'light'
                      ? `${styles.primaryBg} text-white border-transparent shadow-md`
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Sun size={14} /> Light Mode
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('dark')}
                  className={`py-3.5 rounded-xl border font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                    theme === 'dark'
                      ? `${styles.primaryBg} text-white border-transparent shadow-md`
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Moon size={14} /> Factory Dark
                </button>
              </div>
            </div>

            {/* Palette selection */}
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Brand Color Accent</label>
              <div className="grid grid-cols-4 gap-2">
                {(['indigo', 'emerald', 'rose', 'amber'] as PaletteName[]).map(pName => {
                  const isSelected = palette === pName;
                  const pColor = PALETTES[pName].primaryBg;
                  return (
                    <button
                      type="button"
                      key={pName}
                      onClick={() => onChangePalette(pName)}
                      className={`p-2.5 rounded-xl border transition-all flex flex-col items-center justify-center gap-1.5 capitalize font-bold text-[10px] ${
                        isSelected 
                          ? 'border-indigo-600 bg-indigo-500/10 text-slate-800 dark:text-white scale-105' 
                          : 'border-slate-200 hover:border-slate-300 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/40 text-slate-500'
                      }`}
                    >
                      <div className={`h-4.5 w-4.5 rounded-full ${pColor} border border-white shadow-sm`}></div>
                      <span>{pName === 'indigo' ? 'Slate' : pName === 'emerald' ? 'Forest' : pName === 'rose' ? 'Rose' : 'Amber'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Floating Assistant Button Settings */}
        {(activeCategory === 'assistant' || activeCategory === 'theme' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-4 shadow-md animate-fade-in`}>
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 border-b border-slate-200/10 pb-3 flex items-center gap-2">
              <Mic size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span>Floating Assistant Button</span>
            </h3>

            <div className="space-y-2.5">
              {(
                [
                  {
                    key: 'visible' as const,
                    label: 'Show floating assistant button',
                    desc: 'Display the quick voice mic button on every main screen.'
                  },
                  {
                    key: 'locked' as const,
                    label: 'Lock button position',
                    desc: 'Prevent holding and dragging the button to a new spot.'
                  },
                  {
                    key: 'snapToEdge' as const,
                    label: 'Snap to edge',
                    desc: 'Snap the button to the nearest left or right edge after dragging.'
                  },
                  {
                    key: 'doubleTapToOpen' as const,
                    label: 'Double-tap to open',
                    desc: 'Require a quick double tap to open Assistant Mode (ignores single taps).'
                  }
                ]
              ).map(item => {
                const checked = assistantFabSettings[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() =>
                      onUpdateAssistantFabSettings?.({
                        ...assistantFabSettings,
                        [item.key]: !checked
                      })
                    }
                    className={`w-full flex items-center justify-between gap-3 p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                      theme === 'dark'
                        ? 'bg-slate-800/50 border-slate-800 hover:bg-slate-800'
                        : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold">{item.label}</div>
                      <div className={`text-[11px] mt-0.5 ${mutedText}`}>{item.desc}</div>
                    </div>
                    <div
                      className={`w-11 h-6 rounded-full shrink-0 p-0.5 transition-colors ${
                        checked ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          checked ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-200/10">
              <button
                type="button"
                onClick={() => onResetAssistantFabPosition?.()}
                className={`w-full py-3 px-4 rounded-2xl border font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] ${
                  theme === 'dark'
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <RotateCcw size={14} />
                <span>Reset button position</span>
              </button>
            </div>
          </div>
        )}

        {/* Security & Password Lock customization */}
        {(activeCategory === 'users' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-4 shadow-md md:col-span-2 lg:col-span-1 animate-fade-in`}>
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 border-b border-slate-200/10 pb-3 flex items-center gap-2">
              <Lock size={14} className="text-indigo-500" />
              <span>Owner Password & Security settings</span>
            </h3>
            
            <div className="space-y-4">
              {/* Change Owner Password */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Change Owner Password (4-16 characters)</label>
                <div className="flex gap-2 items-center">
                  <div className="relative flex-1">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      maxLength={16}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="e.g. KATHIR2026"
                      className={`w-full pl-3 pr-10 py-2 rounded-xl outline-none font-mono font-bold text-sm border focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd(!showPwd)}
                      className="absolute right-3 top-2.5 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPwd ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSavePIN}
                    className={`px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider transition-all flex items-center gap-1 shrink-0`}
                  >
                    <Save size={12} /> Save Password
                  </button>
                </div>
              </div>

              {/* Change Security Q&A */}
              <div className="space-y-3 pt-2 border-t border-slate-200/5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Passcode Recovery Q&A</span>
                
                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-slate-400 block">Security Recovery Question</label>
                  <select
                    value={secQuestion}
                    onChange={(e) => setSecQuestion(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl outline-none text-xs border focus:ring-2 focus:ring-indigo-500 font-medium ${inputBg}`}
                  >
                    <option value="What is the default Kathir factory PIN?">What is the default Kathir factory PIN? (Ans: 1234)</option>
                    <option value="What was your first school name?">What was your first school name?</option>
                    <option value="What is your native hometown?">What is your native hometown?</option>
                    <option value="What is your favorite brand of fabric/cotton?">What is your favorite brand of fabric/cotton?</option>
                    <option value="What was the model of your first vehicle?">What was the model of your first vehicle?</option>
                    <option value="What is the owner's primary mobile number?">What is the owner's primary mobile number?</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-slate-400 block">Recovery Answer (Case-Insensitive)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={secAnswer}
                      onChange={(e) => setSecAnswer(e.target.value)}
                      placeholder="Enter security question answer..."
                      className={`flex-1 px-3 py-2 rounded-xl outline-none text-xs border focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                    />
                    <button
                      type="button"
                      onClick={handleSaveQA}
                      className={`px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider transition-all flex items-center gap-1 shrink-0`}
                    >
                      <Save size={12} /> Save QA
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Session Lock button inside Settings */}
              <div className="pt-3 border-t border-slate-200/5 flex justify-end">
                <button
                  type="button"
                  onClick={onLockSession}
                  className="px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500 border border-rose-500/20 text-rose-600 dark:text-rose-400 hover:text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center gap-1.5"
                  title="Lock Session immediately"
                >
                  <Lock size={12} />
                  <span>Lock Owner Session Now</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Persistence and Backups */}
        {(activeCategory === 'theme' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-4 md:col-span-2 lg:col-span-1 shadow-md animate-fade-in`}>
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 border-b border-slate-200/10 pb-3">Database Persistence, Backup & Restore</h3>
          
          <div className="grid grid-cols-1 gap-4">
            
            <div className="p-4 bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-900/40 rounded-2xl flex gap-2.5 text-xs text-yellow-800 dark:text-yellow-200 leading-snug">
              <AlertCircle size={28} className="shrink-0 text-yellow-600" />
              <div>
                <span className="font-bold block uppercase tracking-wide text-[9px] mb-1">Safety warning</span>
                <span>Restoring a database will overwrite your current client list and statements. Download a backup first to avoid data loss.</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl border border-slate-200/10 flex flex-col gap-2 bg-slate-50/50 dark:bg-slate-900/40">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Database Export</span>
                <p className="text-[10px] text-slate-500">Download a JSON image representing all current statements, configurations, expenses, and client cards.</p>
                <button
                  type="button"
                  onClick={onExportBackup}
                  className={`mt-2 py-3 bg-indigo-900 hover:bg-indigo-950 text-white font-black text-xs uppercase tracking-wider rounded-xl border-b-2 border-slate-950 transition-all flex items-center justify-center gap-2`}
                >
                  <DownloadCloud size={14} /> Export JSON
                </button>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200/10 flex flex-col gap-2 bg-slate-50/50 dark:bg-slate-900/40">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Database Restore</span>
                <p className="text-[10px] text-slate-500">Upload a previously exported JSON backup file to overwrite current states and restore clients ledger.</p>
                
                <label className={`mt-2 py-3 ${styles.primaryBg} ${styles.primaryHover} text-white font-black text-xs uppercase tracking-wider rounded-xl border-b-2 ${styles.primaryBorder} transition-all flex items-center justify-center gap-2 cursor-pointer`}>
                  <UploadCloud size={14} /> Restore JSON
                  <input
                    type="file"
                    accept=".json"
                    onChange={onImportBackup}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

          </div>
        </div>
        )}

        {/* Multi-User Cloud Synchronization */}
        {(activeCategory === 'theme' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-4 md:col-span-2 lg:col-span-1 shadow-md animate-fade-in`}>
            <div className="flex justify-between items-center border-b border-slate-200/10 pb-3">
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                <Globe size={14} className="text-indigo-500 animate-pulse" />
                <span>Multi-User Cloud Sync</span>
              </h3>
              
              {/* Switch Toggle */}
              <label className="relative inline-flex items-center cursor-pointer select-none">
                <input 
                  type="checkbox" 
                  checked={isSyncEnabled}
                  onChange={(e) => onToggleSync(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-slate-200 dark:bg-slate-700 rounded-full peer peer-focus:ring-0 after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-indigo-600 peer-checked:after:translate-x-3.5"></div>
              </label>
            </div>

            <div className="space-y-4">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Enable real-time, automatic database synchronization across multiple mobile phones, tablets, or laptops. Enter any shared **Room Code** to connect your devices to the same cloud ledger workspace.
              </p>

              {isSyncEnabled ? (
                <div className="space-y-3.5 animate-fade-in">
                  {/* Room code input */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Shared Sync Room Code</label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="e.g. tiruppur-factory-1"
                        value={syncRoom}
                        onChange={(e) => {
                          const r = e.target.value.replace(/[^a-zA-Z0-9_\-]/g, "");
                          onChangeSyncRoom(r);
                        }}
                        className={`w-full px-3 py-2.5 rounded-xl outline-none text-xs font-mono font-bold border transition-all ${inputBg}`}
                        title="All users with this exact code share this ledger database"
                      />
                    </div>
                    <span className="text-[9px] text-slate-500 block">
                      Share this exact code with other operators to allow simultaneous data logging.
                    </span>
                  </div>

                  {/* Status indicator and manual Sync trigger */}
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/50 dark:bg-slate-950/25 border border-slate-200/10">
                    <div className="flex items-center gap-2">
                      <span className={`inline-block w-2 h-2 rounded-full ${
                        syncStatus === 'syncing' ? 'bg-amber-500 animate-pulse' :
                        syncStatus === 'success' ? 'bg-emerald-500' :
                        syncStatus === 'error' ? 'bg-rose-500' :
                        'bg-slate-400'
                      }`}></span>
                      <div className="flex flex-col">
                        <span className="text-[9px] text-slate-400 uppercase tracking-wider font-black">Sync Status</span>
                        <span className="text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {syncStatus === 'syncing' ? 'Syncing...' : 
                           syncStatus === 'success' ? `Synced: ${lastSyncedTime || 'Just now'}` : 
                           syncStatus === 'error' ? 'Sync Failed' : 'Ready'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onManualSync}
                      disabled={syncStatus === 'syncing'}
                      className={`px-3 py-2 text-xs font-black uppercase rounded-xl border flex items-center gap-1.5 transition-all text-slate-600 dark:text-slate-300 border-slate-200/15 hover:border-indigo-400/30 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 ${
                        syncStatus === 'syncing' ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                      }`}
                    >
                      <RefreshCw size={12} className={syncStatus === 'syncing' ? 'animate-spin' : ''} />
                      <span>Sync Now</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] leading-normal">
                  ⚠️ **Cloud Sync is currently disabled.** 
                  All data is saved securely on this device's local offline storage. Turn on the switch above to sync with your team.
                </div>
              )}

              <div className="p-4 bg-indigo-500/5 rounded-2xl border border-indigo-500/10 space-y-3.5">
                <div className="space-y-1 text-[10px] text-indigo-600 dark:text-indigo-400 leading-snug">
                  <span className="font-bold block uppercase tracking-wider text-[8px]">💡 Quick Recovery & Installation Guide</span>
                  <p>
                    If you lose your device, simply install this PWA on a new device, enable Multi-User Sync, and enter the same **Room Code** ({syncRoom || 'Tiruppur_Main'}). Your entire database will download automatically.
                  </p>
                </div>

                {/* PWA INSTALLATION STATUS & ACTION BUTTON */}
                {isAppInstalled ? (
                  <div className="flex items-center gap-2 p-2 rounded-xl bg-emerald-500/5 border border-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>Rib Cutting Ledger is installed on this device & ready for offline use!</span>
                  </div>
                ) : deferredPrompt ? (
                  <button
                    type="button"
                    onClick={onInstallApp}
                    className="w-full py-2.5 px-4 rounded-xl font-bold text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 transition-all bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer active:scale-[0.98]"
                  >
                    <DownloadCloud size={14} className="animate-bounce" />
                    <span>Install App to Desktop/Phone</span>
                  </button>
                ) : (
                  <div className="p-2 rounded-xl bg-slate-500/5 border border-slate-500/10 text-slate-500 text-[9px] leading-tight">
                    ℹ️ To install the ledger app on your home screen or desktop, use your browser's address bar install icon (Chrome/Edge) or "Add to Home Screen" menu (iOS Safari).
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Expense & Income Category Manager */}
        {(activeCategory === 'rates' || activeCategory === 'all') && (
          <div className={`p-4 md:p-5 rounded-2xl border ${cardBg} space-y-4 shadow-sm md:col-span-2 animate-fade-in`}>
            <div className="flex items-center justify-between border-b border-slate-200/10 pb-2.5">
              <div className="flex items-center gap-2">
                <div className={`p-1.5 rounded-lg ${styles.primaryLightBg} ${styles.primaryLightText}`}>
                  <Tags size={14} />
                </div>
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider">Expense & Income Category Configurator</h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Configure quick dropdown categories for floor expense logs and counter spot income.</p>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider ${styles.primaryLightBg} ${styles.primaryLightText} border border-slate-200/20`}>
                Config
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Expense Categories */}
              <div className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/10 space-y-2.5">
                <div className="flex items-center justify-between border-b border-rose-500/10 pb-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-500 flex items-center gap-1">
                    <TrendingDown size={12} />
                    <span>Expense Categories ({expenseCategories.length})</span>
                  </span>
                </div>
                
                {/* Add form */}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    id="new-expense-cat-input"
                    placeholder="e.g. Electricity"
                    className={`flex-1 px-2.5 py-1.5 rounded-lg outline-none text-xs border focus:ring-1 focus:ring-rose-500 ${inputBg}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const input = e.currentTarget;
                        const val = input.value.trim();
                        if (val) {
                          if (expenseCategories.includes(val)) {
                            alert('Category already exists.');
                            return;
                          }
                          onUpdateExpenseCategories([...expenseCategories, val]);
                          input.value = '';
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('new-expense-cat-input') as HTMLInputElement;
                      const val = el?.value.trim();
                      if (val) {
                        if (expenseCategories.includes(val)) {
                          alert('Category already exists.');
                          return;
                        }
                        onUpdateExpenseCategories([...expenseCategories, val]);
                        el.value = '';
                      }
                    }}
                    className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer"
                    title="Add Category"
                  >
                    <Plus size={12} />
                    <span>Add</span>
                  </button>
                </div>

                {/* List */}
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pt-0.5">
                  {expenseCategories.map(cat => (
                    <div
                      key={cat}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200/40 bg-white/70 dark:bg-rose-950/20 dark:border-rose-900/40 text-rose-700 dark:text-rose-300 text-[11px] font-bold shadow-2xs"
                    >
                      <span>{cat}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (expenseCategories.length <= 1) {
                            alert('You must keep at least one category.');
                            return;
                          }
                          setConfirmState({
                            isOpen: true,
                            title: 'Delete Expense Category',
                            message: `Are you sure you want to delete "${cat}"?`,
                            onConfirm: () => {
                              onUpdateExpenseCategories(expenseCategories.filter(c => c !== cat));
                            }
                          });
                        }}
                        className="text-rose-400 hover:text-rose-600 dark:hover:text-rose-200 transition-colors cursor-pointer p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-900/40"
                        title="Remove option"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* OTC Income Categories */}
              <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/10 space-y-2.5">
                <div className="flex items-center justify-between border-b border-emerald-500/10 pb-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-500 flex items-center gap-1">
                    <TrendingUp size={12} />
                    <span>Income Categories ({otcServiceTypes.length})</span>
                  </span>
                </div>
                
                {/* Add form */}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    id="new-otc-cat-input"
                    placeholder="e.g. Scrap Sales"
                    className={`flex-1 px-2.5 py-1.5 rounded-lg outline-none text-xs border focus:ring-1 focus:ring-emerald-500 ${inputBg}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const input = e.currentTarget;
                        const val = input.value.trim();
                        if (val) {
                          if (otcServiceTypes.includes(val)) {
                            alert('Income type already exists.');
                            return;
                          }
                          onUpdateOtcServiceTypes([...otcServiceTypes, val]);
                          input.value = '';
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('new-otc-cat-input') as HTMLInputElement;
                      const val = el?.value.trim();
                      if (val) {
                        if (otcServiceTypes.includes(val)) {
                          alert('Income type already exists.');
                          return;
                        }
                        onUpdateOtcServiceTypes([...otcServiceTypes, val]);
                        el.value = '';
                      }
                    }}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer"
                    title="Add Income Type"
                  >
                    <Plus size={12} />
                    <span>Add</span>
                  </button>
                </div>

                {/* List */}
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pt-0.5">
                  {otcServiceTypes.map(type => (
                    <div
                      key={type}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200/40 bg-white/70 dark:bg-emerald-950/20 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold shadow-2xs"
                    >
                      <span>{type}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (otcServiceTypes.length <= 1) {
                            alert('You must keep at least one income category.');
                            return;
                          }
                          setConfirmState({
                            isOpen: true,
                            title: 'Delete Income Category',
                            message: `Are you sure you want to delete "${type}"?`,
                            onConfirm: () => {
                              onUpdateOtcServiceTypes(otcServiceTypes.filter(t => t !== type));
                            }
                          });
                        }}
                        className="text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-200 transition-colors cursor-pointer p-0.5 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                        title="Remove option"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* --- LIVE ACTIVE LOGINS & SESSION GUARD PANEL --- */}
        {(activeCategory === 'devices' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-5 shadow-md md:col-span-2 animate-fade-in`}>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200/10 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-emerald-500" />
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-800 dark:text-slate-100">
                  Live Active Logins &amp; Session Guard
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  {activeSessions.length} / {sessionGuardConfig.maxAllowedLogins === 999 ? 'Unlimited' : sessionGuardConfig.maxAllowedLogins} Live Logins
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Monitor live operator sessions, restrict maximum simultaneous logins, and prevent third-party logins.
              </p>
            </div>

            {activeSessions.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  if (confirm("Are you sure you want to force logout ALL other active logins on other devices?")) {
                    if (onRevokeAllOtherSessions) onRevokeAllOtherSessions();
                  }
                }}
                className="px-3.5 py-2 bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 border border-rose-500/20 cursor-pointer"
              >
                <UserX size={14} /> Force Logout All Other Devices
              </button>
            )}
          </div>

          {/* Session Limit Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-200/10">
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
                Maximum Allowed Simultaneous Live Logins
              </label>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 5, 10, 999].map(num => {
                  const isSelected = sessionGuardConfig.maxAllowedLogins === num;
                  const label = num === 999 ? 'Unlimited' : `${num} ${num === 1 ? 'Device' : 'Devices'}`;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        if (onUpdateSessionGuardConfig) {
                          onUpdateSessionGuardConfig({
                            ...sessionGuardConfig,
                            maxAllowedLogins: num
                          });
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all border cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 flex flex-col justify-center">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
                Third-Party Login Protection
              </label>
              <div className="flex items-center justify-between bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Reject New Logins When Max Limit Reached
                </span>
                <label className="relative inline-flex items-center cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sessionGuardConfig.preventThirdPartyLogins}
                    onChange={(e) => {
                      if (onUpdateSessionGuardConfig) {
                        onUpdateSessionGuardConfig({
                          ...sessionGuardConfig,
                          preventThirdPartyLogins: e.target.checked
                        });
                      }
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4.5 bg-slate-200 dark:bg-slate-700 rounded-full peer peer-focus:ring-0 after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-indigo-600 peer-checked:after:translate-x-3.5"></div>
                </label>
              </div>
            </div>
          </div>

          {/* Active Sessions List */}
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
              Currently Logged In Active Devices ({activeSessions.length})
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeSessions.length === 0 ? (
                <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-xl text-center text-xs text-slate-400 italic col-span-2">
                  No active session records registered.
                </div>
              ) : (
                activeSessions.map((sess) => {
                  const loginDateStr = new Date(sess.loginTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' });
                  const lastActiveStr = new Date(sess.lastActive).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

                  return (
                    <div
                      key={sess.id}
                      className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                        sess.isCurrentSession
                          ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-800'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-2.5">
                          <div className={`p-2.5 rounded-xl ${sess.isCurrentSession ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                            <Smartphone size={16} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-900 dark:text-white uppercase">{sess.operatorName}</span>
                              <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase ${
                                sess.role === 'Owner' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}>
                                {sess.role}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono block mt-0.5">{sess.deviceInfo}</span>
                          </div>
                        </div>

                        {sess.isCurrentSession ? (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-indigo-600 text-white shadow-sm">
                            This Device
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Force logout ${sess.operatorName} on ${sess.deviceInfo}?`)) {
                                if (onForceLogoutSession) onForceLogoutSession(sess.id);
                              }
                            }}
                            className="px-2.5 py-1 bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white rounded-lg text-[10px] font-bold uppercase transition-all flex items-center gap-1 border border-rose-500/20 cursor-pointer"
                          >
                            <UserX size={11} /> Force Logout
                          </button>
                        )}
                      </div>

                      <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono border-t border-slate-100 dark:border-slate-800/60 pt-2">
                        <span>Login: {loginDateStr}</span>
                        <span className="flex items-center gap-1 text-emerald-500 font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Active {lastActiveStr}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
        )}

        {/* --- STAFF USER ACCOUNTS & CREDENTIALS PORTAL --- */}
        {(activeCategory === 'users' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-5 shadow-md md:col-span-2 animate-fade-in`}>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200/10 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Users size={20} className="text-indigo-500" />
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-800 dark:text-slate-100">
                  Staff User Accounts &amp; Individual Passwords
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  {userAccounts.length} Configured Users
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                  currentUserAccount?.role === 'Owner' 
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' 
                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                }`}>
                  {currentUserAccount?.role === 'Owner' ? '👑 Owner Authorized' : '🔒 Owner Authority Required'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Assign individual User IDs and Passwords to operators. Permission management and user creation authority is strictly reserved for the Owner account.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {onOpenLoginModal && (
                <button
                  type="button"
                  onClick={onOpenLoginModal}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-md shadow-indigo-600/20 cursor-pointer"
                >
                  <Key size={14} /> Switch / Re-Authenticate Login
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsAddingUser(!isAddingUser)}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-md shadow-emerald-600/20 cursor-pointer"
              >
                {isAddingUser ? <X size={14} /> : <Plus size={14} />}
                {isAddingUser ? 'Cancel' : 'Add New User'}
              </button>
            </div>
          </div>

          {/* Add New User Form */}
          {isAddingUser && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newUsername.trim() || !newPassword.trim() || !newFullName.trim()) {
                  alert("Please fill in User ID, Password, and Full Name.");
                  return;
                }
                if (onAddUserAccount) {
                  onAddUserAccount({
                    username: newUsername.trim().toLowerCase(),
                    passwordHash: newPassword.trim(),
                    fullName: newFullName.trim(),
                    role: newRole,
                    isActive: true,
                    permissions: newRole === 'Owner' ? ['all'] : newRole === 'Manager' ? ['billing', 'reports', 'expenses'] : ['billing']
                  });
                }
                setNewUsername('');
                setNewPassword('');
                setNewFullName('');
                setIsAddingUser(false);
              }}
              className="p-4 bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl space-y-4"
            >
              <h4 className="text-xs font-black uppercase tracking-widest text-indigo-700 dark:text-indigo-300">
                Register New Operator Account Credentials
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 block mb-1">
                    User ID / Login ID
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. cutter2"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    className={`w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border outline-none ${inputBg}`}
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 block mb-1">
                    Password / PIN
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 5678"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={`w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border outline-none ${inputBg}`}
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 block mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Suresh Kumar"
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    className={`w-full px-3 py-2 text-xs font-bold rounded-xl border outline-none ${inputBg}`}
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 block mb-1">
                    System Role
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as any)}
                    className={`w-full px-3 py-2 text-xs font-bold rounded-xl border outline-none ${inputBg}`}
                  >
                    <option value="Operator">Operator (Billing &amp; Slips)</option>
                    <option value="Manager">Manager (Reports &amp; Rates)</option>
                    <option value="Owner">Owner (Full Admin Access)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all"
                >
                  Save Account Credentials
                </button>
              </div>
            </form>
          )}

          {/* User Accounts Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {userAccounts.map(user => {
              const isEditingThisPassword = editingUserId === user.id;

              return (
                <div
                  key={user.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                    user.isActive
                      ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      : 'bg-slate-100/60 dark:bg-slate-900/40 border-slate-300 dark:border-slate-800 opacity-60'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-black text-sm text-slate-900 dark:text-white">{user.fullName}</span>
                        <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                          User ID: @{user.username}
                        </div>
                      </div>

                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                        user.role === 'Owner'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300'
                          : user.role === 'Manager'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}>
                        {user.role}
                      </span>
                    </div>

                    <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono bg-slate-50 dark:bg-slate-800/50 p-2 rounded-xl">
                      <span>Password:</span>
                      {isEditingThisPassword ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={editPasswordInput}
                            onChange={(e) => setEditPasswordInput(e.target.value)}
                            className="w-20 px-1.5 py-0.5 text-[10px] font-mono border rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (onUpdateUserAccount && editPasswordInput.trim()) {
                                onUpdateUserAccount(user.id, { passwordHash: editPasswordInput.trim() });
                              }
                              setEditingUserId(null);
                            }}
                            className="px-1.5 py-0.5 bg-emerald-600 text-white rounded text-[9px] font-bold uppercase"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            •••• ({user.passwordHash})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUserId(user.id);
                              setEditPasswordInput(user.passwordHash);
                            }}
                            className="text-indigo-500 hover:underline font-bold text-[9px]"
                          >
                            Change
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        if (onUpdateUserAccount) {
                          onUpdateUserAccount(user.id, { isActive: !user.isActive });
                        }
                      }}
                      className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-lg border cursor-pointer ${
                        user.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                      }`}
                    >
                      {user.isActive ? 'Active Login' : 'Disabled'}
                    </button>

                    {user.username !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete account for ${user.fullName} (@${user.username})?`)) {
                            if (onDeleteUserAccount) onDeleteUserAccount(user.id);
                          }
                        }}
                        className="text-rose-500 hover:text-rose-700 text-xs p-1 cursor-pointer"
                        title="Delete User"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        )}

        {/* --- UPGRADED LINK & OUTDATED URL PROTECTION PORTAL --- */}
        {(activeCategory === 'users' || activeCategory === 'devices' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-5 shadow-md md:col-span-2 animate-fade-in`}>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200/10 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldAlert size={20} className="text-amber-500" />
                  <h3 className="text-sm font-black uppercase tracking-widest text-slate-800 dark:text-slate-100">
                    Upgraded Link Access Protection &amp; Outdated URL Blocking
                  </h3>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                    isLinkUpgradeEnforced 
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' 
                      : 'bg-slate-500/10 text-slate-500 border-slate-500/20'
                  }`}>
                    {isLinkUpgradeEnforced ? '🔒 Old Links Blocked' : '🔓 Unrestricted Access'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Ensure staff and operators access the app exclusively through your official upgraded URL link. Users on older non-upgraded links will be restricted from accessing interface functions.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isLinkUpgradeEnforced}
                    onChange={(e) => {
                      if (onUpdateLinkUpgradeGuard) {
                        onUpdateLinkUpgradeGuard(e.target.checked, upgradedLinkKey);
                      }
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none dark:bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-amber-500"></div>
                </label>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {isLinkUpgradeEnforced ? 'Protection Active' : 'Protection Off'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/15 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-500 flex items-center gap-1.5">
                    <Sparkles size={13} /> Official Upgraded Shareable Link
                  </span>
                  <span className="text-[9px] font-mono text-emerald-400 font-bold bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-800/40">
                    Key: {upgradedLinkKey}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Share this link with your staff and managers. Anyone opening the app without this upgraded parameter will be locked out until upgraded or authorized:
                </p>
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-emerald-300 flex items-center justify-between gap-2 break-all select-all">
                  <span>{typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}?v=${upgradedLinkKey}` : `https://.../?v=${upgradedLinkKey}`}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined') {
                        navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?v=${upgradedLinkKey}`);
                        alert('Upgraded Link copied to clipboard!');
                      }
                    }}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all shrink-0 cursor-pointer"
                  >
                    Copy Link
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2.5 text-slate-300">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-400 block border-b border-slate-800 pb-1">
                  How Link Upgrade Security Works
                </span>
                <ul className="text-[11px] space-y-1.5 text-slate-400 list-disc list-inside leading-snug">
                  <li><strong className="text-slate-200">Old Link Isolation:</strong> Prevents unauthorized or outdated bookmarked URLs from displaying operational data.</li>
                  <li><strong className="text-slate-200">Instant 1-Click Upgrade:</strong> Visitors on old links see a clear upgrade screen to instantly switch to the new link.</li>
                  <li><strong className="text-slate-200">Owner PIN Override:</strong> Owners can bypass restriction directly on any link using their Owner PIN code.</li>
                </ul>
              </div>
            </div>
          </div>
        )}
        {(activeCategory === 'audit' || activeCategory === 'all') && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-5 shadow-md md:col-span-2 animate-fade-in`}>
          <div className="border-b border-slate-200/10 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${styles.primaryLightBg} ${styles.primaryLightText} border`}>
                Security &amp; Compliance Audit
              </span>
              <h3 className="text-lg font-black uppercase tracking-tight mt-1">Activity Audit Log &amp; User Switching</h3>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                Track modifications, edits, and deletions made across all devices connected to the room workspace ledger.
              </p>
            </div>

            {/* Quick Switch Button */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Active User:</span>
              <select
                value={currentOperator}
                onChange={(e) => onSwitchOperator?.(e.target.value)}
                className={`text-xs font-black uppercase tracking-wide py-1 px-3.5 rounded-xl border outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer ${inputBg}`}
              >
                <option value="Kathir Unit Manager">Kathir Unit Manager</option>
                <option value="Ramesh Kumar (Operator)">Ramesh Kumar (Operator)</option>
                <option value="Muthu Vel (Supervisor)">Muthu Vel (Supervisor)</option>
                <option value="Selvi Mani (Cashier)">Selvi Mani (Cashier)</option>
                <option value="Tiruppur Staff (Entry)">Tiruppur Staff (Entry)</option>
                <option value="Auditor General">Auditor General</option>
              </select>
            </div>
          </div>

          {/* Audit Logs List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Recent Ledger Activity Records ({auditLogs?.length || 0})</span>
              <span className="text-[9px] text-slate-400 italic">Synced in real-time</span>
            </div>

            <div className="border border-slate-200/10 rounded-2xl overflow-hidden divide-y divide-slate-200/10 max-h-72 overflow-y-auto font-mono text-xs">
              {!auditLogs || auditLogs.length === 0 ? (
                <div className="p-6 text-center text-slate-400 italic">
                  No activity logs recorded yet. Changes will be audited here.
                </div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-3.5 hover:bg-slate-500/5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider ${
                          log.action.includes('Delete') || log.action.includes('Revert') ? 'bg-red-500/10 text-red-500' :
                          log.action.includes('Add') || log.action.includes('Register') ? 'bg-emerald-500/10 text-emerald-500' :
                          log.action.includes('Update') || log.action.includes('Save') ? 'bg-amber-500/10 text-amber-500' :
                          'bg-indigo-500/10 text-indigo-500'
                        }`}>
                          {log.action}
                        </span>
                        <span className="font-bold text-slate-700 dark:text-slate-300">by {log.operator}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 font-sans">{log.details}</p>
                    </div>

                    <div className="text-[10px] text-slate-400 shrink-0 text-left sm:text-right">
                      {new Date(log.timestamp).toLocaleString('en-IN', {
                        dateStyle: 'short',
                        timeStyle: 'medium'
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        )}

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
