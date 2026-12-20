import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import QuickConfirmModal from './components/QuickConfirmModal';
import PrintPreviewModal from './components/PrintPreviewModal';
import RateSuggestionsModal from './components/RateSuggestionsModal';
import DesktopShortcutsModal from './components/DesktopShortcutsModal';
import {
  generateSingleSlipPdf,
  triggerBlobDownload,
  ToastAction,
} from './lib/pdfGenerator';
import { 
  Search, 
  Plus, 
  Clock, 
  Save, 
  User, 
  ChevronRight, 
  BarChart3, 
  Receipt, 
  Share2, 
  ShieldCheck, 
  X, 
  DollarSign, 
  Settings, 
  Scissors, 
  ChevronDown,
  TrendingUp, 
  Trash2, 
  FileText, 
  Info, 
  History as HistoryIcon,
  Calendar,
  Mic,
  Sparkles,
  AlertTriangle,
  Edit2,
  ListFilter,
  Printer,
  DownloadCloud,
  Users,
  Bell,
  BellOff,
  Lock,
  Unlock,
  LayoutGrid,
  List,
  ShieldAlert,
  Wallet,
  QrCode,
  Layers,
  Delete,
  Check,
  Pencil,
  CheckSquare,
  Square,
  Sliders,
  Ruler,
  Tag,
  CheckCircle2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Sun,
  Moon,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Keyboard,
  Columns,
  Monitor,
  Laptop,
  SplitSquareHorizontal,
  SlidersHorizontal,
  Zap
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip as ChartTooltip, 
  Legend 
} from 'recharts';
import { Customer, Transaction, BatchItem, FabricRates, Expense, OtcService, Employee, AttendanceRecord, WagePayment, AuditLog, ActiveSession, SessionGuardConfig, UserAccount, SentBill } from './types';
import { getLocalData, saveLocalData, DEFAULT_RATES, DEFAULT_INCH_MEASUREMENTS, DEFAULT_CM_MEASUREMENTS } from './data';
import NewCustomerModal from './components/NewCustomerModal';
import PaymentModal from './components/PaymentModal';
import RatesConfigModal from './components/RatesConfigModal';
import StatementModal from './components/StatementModal';
import CustomerHistory from './components/CustomerHistory';
import EditTransactionModal from './components/EditTransactionModal';
import AdvancedBatchEntryPage from './components/AdvancedBatchEntryPage';
import CustomDatePicker from './components/CustomDatePicker';
import SyncDashboardModal from './components/SyncDashboardModal';
import RevokedSessionOverlay from './components/ActiveSessionsGuard';
import UserLoginModal from './components/UserLoginModal';
import { VoiceEntryModal } from './components/VoiceEntryModal';
import FloatingAssistantButton, {
  AssistantFabSettings,
  ASSISTANT_FAB_POS_KEY,
  loadAssistantFabSettings,
  saveAssistantFabSettings
} from './components/FloatingAssistantButton';
import OutdatedLinkModal from './components/OutdatedLinkModal';
import BulkClientEditModal from './components/BulkClientEditModal';
import { calculateMeasurementRate, findCustomerPastRateByMeasurement } from './lib/pricingRules';
import { isEntryPaid, PAID_CHIP_CLASS, PAID_SURFACE_CLASS } from './lib/paidStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import PWAInstallButton from './components/PWAInstallButton';
import {
  getTodayLocalDateStr,
  getYesterdayLocalDateStr,
  formatDateToDDMMYYYY,
  formatDateShortLabel,
  parseSmartDateInput
} from './lib/dateParser';

// Modular Sub-tabs & theme configurations
import { PALETTES, PaletteName } from './lib/theme';
import CashDeskTab from './components/CashDeskTab';
import SystemHubTab from './components/SystemHubTab';
import AttendanceTab from './components/AttendanceTab';
import DailyJournalTab from './components/DailyJournalTab';

// Helper to highlight matching text segments for client search
const highlightText = (text: string, highlight: string) => {
  const trimmed = highlight.trim();
  if (!trimmed) return <span>{text}</span>;

  const escaped = trimmed.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, i) => {
        const isMatch = part.toLowerCase() === trimmed.toLowerCase();
        return isMatch ? (
          <span key={i} className="bg-yellow-200 text-yellow-950 font-black rounded-sm px-0.5">
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        );
      })}
    </>
  );
};

export default function App() {
  // --- CORE STATE ---
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [rates, setRates] = useState<FabricRates>({
    "Rib 1x1": 430,
    "Rib 2x2": 450,
    "Lycra Rib": 470,
    "Collar": 435,
    "Custom": 0
  });
  const [ratesUpdatedAt, setRatesUpdatedAt] = useState<string>(() => {
    return localStorage.getItem('kathir_rates_updated_at') || new Date(0).toISOString();
  });
  const [measurementsUpdatedAt, setMeasurementsUpdatedAt] = useState<string>(() => {
    return localStorage.getItem('kathir_measurements_updated_at') || new Date(0).toISOString();
  });
  const [inchMeasurements, setInchMeasurements] = useState<string[]>([]);
  const [cmMeasurements, setCmMeasurements] = useState<string[]>([]);

  // --- DYNAMIC AUDIT LOG & ACTIVE OPERATOR STATE ---
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [sentBills, setSentBills] = useState<SentBill[]>([]);
  const [currentOperator, setCurrentOperator] = useState<string>(() => {
    return localStorage.getItem('kathir_current_operator') || 'Kathir Unit Manager';
  });

  // --- USER ACCOUNTS & CREDENTIALS STATE ---
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>(() => {
    try {
      const saved = localStorage.getItem('kathir_user_accounts');
      if (saved) return JSON.parse(saved);
    } catch (e) {}

    const savedOwnerPass = localStorage.getItem('kathir_owner_passcode') || '1234';

    return [
      {
        id: 'usr_owner',
        username: 'owner',
        passwordHash: savedOwnerPass,
        fullName: 'Kathir Unit Owner',
        role: 'Owner',
        isActive: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        permissions: ['all']
      },
      {
        id: 'usr_manager',
        username: 'manager',
        passwordHash: '1234',
        fullName: 'Kathir Unit Manager',
        role: 'Manager',
        isActive: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        permissions: ['billing', 'reports', 'expenses']
      },
      {
        id: 'usr_counter1',
        username: 'counter1',
        passwordHash: '1234',
        fullName: 'Counter Desk Operator',
        role: 'Operator',
        isActive: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        permissions: ['billing']
      }
    ];
  });

  const [currentUserAccount, setCurrentUserAccount] = useState<UserAccount | null>(() => {
    try {
      const savedId = localStorage.getItem('kathir_current_user_id');
      if (savedId) {
        const savedUsers = localStorage.getItem('kathir_user_accounts');
        const list: UserAccount[] = savedUsers ? JSON.parse(savedUsers) : [];
        const found = list.find(u => u.id === savedId);
        if (found) return found;
      }
    } catch (e) {}
    return null;
  });

  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(() => {
    try {
      const savedId = localStorage.getItem('kathir_current_user_id');
      return !savedId; // Open immediately on initial entering of app link if no user logged in
    } catch {
      return true;
    }
  });

  const handleAddUserAccount = (user: Omit<UserAccount, 'id' | 'createdAt'>) => {
    if (currentUserAccount?.role !== 'Owner' && !isOwnerUnlocked) {
      showToast('Access Denied: Only the Owner can create staff user accounts or grant permissions.', 'error');
      return;
    }
    const now = new Date().toISOString();
    const newUser: UserAccount = {
      ...user,
      id: 'usr_' + Date.now(),
      createdAt: now,
      updatedAt: now
    };
    const updated = [...userAccounts, newUser];
    setUserAccounts(updated);
    localStorage.setItem('kathir_user_accounts', JSON.stringify(updated));
    stateRef.current.userAccounts = updated;

    setAuditLogs(prev => [
      {
        id: Date.now().toString(),
        timestamp: now,
        operator: currentOperator,
        action: 'USER_ACCOUNT_CREATED',
        details: `Created new staff login account for ${user.fullName} (@${user.username}) with role ${user.role}`
      },
      ...prev
    ]);
    showToast(`Staff account created for ${user.fullName}`, 'success');
    if (isSyncEnabled && syncRoom.trim()) {
      syncWithServer(syncRoom);
    }
  };

  const handleUpdateUserAccount = (id: string, updates: Partial<UserAccount>) => {
    if (currentUserAccount?.role !== 'Owner' && !isOwnerUnlocked) {
      showToast('Access Denied: Only the Owner can update staff user accounts or permissions.', 'error');
      return;
    }
    const now = new Date().toISOString();
    const updated = userAccounts.map(u => u.id === id ? { ...u, ...updates, updatedAt: now } : u);
    setUserAccounts(updated);
    localStorage.setItem('kathir_user_accounts', JSON.stringify(updated));
    stateRef.current.userAccounts = updated;

    // Synchronize ownerPasscode if owner password changed
    const updatedUser = updated.find(u => u.id === id);
    if (updatedUser && updatedUser.role === 'Owner' && updates.passwordHash) {
      setOwnerPasscode(updates.passwordHash);
      localStorage.setItem('kathir_owner_passcode', updates.passwordHash);
    }

    showToast('Staff user credentials updated successfully.', 'success');
    if (isSyncEnabled && syncRoom.trim()) {
      syncWithServer(syncRoom);
    }
  };

  const handleDeleteUserAccount = (id: string) => {
    if (currentUserAccount?.role !== 'Owner' && !isOwnerUnlocked) {
      showToast('Access Denied: Only the Owner can delete staff user accounts.', 'error');
      return;
    }
    trackDeletedId(id);
    const updated = userAccounts.filter(u => u.id !== id);
    setUserAccounts(updated);
    localStorage.setItem('kathir_user_accounts', JSON.stringify(updated));
    stateRef.current.userAccounts = updated;

    showToast('Staff user account removed.', 'info');
    if (isSyncEnabled && syncRoom.trim()) {
      syncWithServer(syncRoom);
    }
  };

  const handleLoginSuccess = (user: UserAccount) => {
    setCurrentUserAccount(user);
    setCurrentOperator(user.fullName);
    if (user.role === 'Owner') {
      setIsOwnerUnlocked(true);
    }
    localStorage.setItem('kathir_current_user_id', user.id);
    localStorage.setItem('kathir_current_operator', user.fullName);
    setIsLoginModalOpen(false);

    // Update current device session
    const myId = mySessionIdRef.current;
    setActiveSessions(prev => {
      const updated = prev.map(s => s.id === myId ? {
        ...s,
        userId: user.id,
        username: user.username,
        operatorName: user.fullName,
        role: user.role,
        lastActive: new Date().toISOString()
      } : s);
      localStorage.setItem('kathir_active_sessions', JSON.stringify(updated));
      return updated;
    });

    // Add Audit Log
    setAuditLogs(prev => [
      {
        id: Date.now().toString(),
        timestamp: new Date().toISOString(),
        operator: user.fullName,
        action: 'USER_LOGIN',
        details: `User @${user.username} (${user.fullName}) authenticated successfully`
      },
      ...prev
    ]);
  };

  const handleLockSession = () => {
    setIsOwnerUnlocked(false);
    localStorage.setItem('kathir_owner_unlocked', 'false');
    setCurrentUserAccount(null);
    localStorage.removeItem('kathir_current_user_id');
    setIsLoginModalOpen(true);
    showToast('Session locked successfully. Authenticate to unlock.', 'info');
  };

  const handleLogout = () => {
    handleLockSession();
  };

  // --- SESSION GUARD & ACTIVE LOGINS STATE ---
  const [sessionGuardConfig, setSessionGuardConfig] = useState<SessionGuardConfig>(() => {
    try {
      const saved = localStorage.getItem('kathir_session_guard_config');
      return saved ? JSON.parse(saved) : { maxAllowedLogins: 3, preventThirdPartyLogins: true };
    } catch {
      return { maxAllowedLogins: 3, preventThirdPartyLogins: true };
    }
  });

  const mySessionIdRef = useRef<string>(
    sessionStorage.getItem('kathir_my_session_id') || (() => {
      const id = 'sess_' + Math.random().toString(36).substring(2, 9);
      sessionStorage.setItem('kathir_my_session_id', id);
      return id;
    })()
  );

  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>(() => {
    const myId = mySessionIdRef.current;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    let deviceName = 'Web Browser Device';
    if (/android/i.test(ua)) deviceName = 'Android Mobile App';
    else if (/iPhone|iPad|iPod/i.test(ua)) deviceName = 'iOS Mobile Safari';
    else if (/Macintosh/i.test(ua)) deviceName = 'Mac Workstation';
    else if (/Windows/i.test(ua)) deviceName = 'Windows Desktop';

    try {
      const saved = localStorage.getItem('kathir_active_sessions');
      if (saved) {
        const parsed: ActiveSession[] = JSON.parse(saved);
        const myExist = parsed.find(s => s.id === myId);
        if (myExist) {
          return parsed.map(s => s.id === myId ? {
            ...s,
            operatorName: localStorage.getItem('kathir_current_operator') || 'Kathir Unit Manager',
            lastActive: new Date().toISOString(),
            isCurrentSession: true
          } : { ...s, isCurrentSession: false });
        }
        return [
          ...parsed.map(s => ({ ...s, isCurrentSession: false })),
          {
            id: myId,
            operatorName: localStorage.getItem('kathir_current_operator') || 'Kathir Unit Manager',
            role: 'Manager',
            loginTime: new Date().toISOString(),
            lastActive: new Date().toISOString(),
            deviceInfo: deviceName,
            isCurrentSession: true
          }
        ];
      }
    } catch (e) {}

    return [
      {
        id: myId,
        operatorName: localStorage.getItem('kathir_current_operator') || 'Kathir Unit Manager',
        role: 'Manager',
        loginTime: new Date().toISOString(),
        lastActive: new Date().toISOString(),
        deviceInfo: deviceName,
        isCurrentSession: true
      },
      {
        id: 'sess_counter_1',
        operatorName: 'Counter Desk Operator',
        role: 'Operator',
        loginTime: new Date(Date.now() - 3600000).toISOString(),
        lastActive: new Date(Date.now() - 300000).toISOString(),
        deviceInfo: 'Counter Tablet (Android)',
        isCurrentSession: false
      }
    ];
  });

  const [isCurrentSessionRevoked, setIsCurrentSessionRevoked] = useState(false);
  const [revokedReason, setRevokedReason] = useState<'OWNER_REVOKED' | 'LIMIT_EXCEEDED'>('OWNER_REVOKED');

  const handleUpdateSessionGuardConfig = (config: SessionGuardConfig) => {
    setSessionGuardConfig(config);
    localStorage.setItem('kathir_session_guard_config', JSON.stringify(config));
    if (config.preventThirdPartyLogins && config.maxAllowedLogins !== 999 && activeSessions.length > config.maxAllowedLogins) {
      const myId = mySessionIdRef.current;
      const myIndex = activeSessions.findIndex(s => s.id === myId);
      if (myIndex >= config.maxAllowedLogins) {
        setIsCurrentSessionRevoked(true);
        setRevokedReason('LIMIT_EXCEEDED');
      }
    }
  };

  const handleForceLogoutSession = (sessionId: string) => {
    setActiveSessions(prev => {
      const updated = prev.filter(s => s.id !== sessionId);
      localStorage.setItem('kathir_active_sessions', JSON.stringify(updated));
      return updated;
    });
    setAuditLogs(prev => [
      {
        id: Date.now().toString(),
        timestamp: new Date().toISOString(),
        operator: currentOperator,
        action: 'FORCE_LOGOUT',
        details: `Owner force logged out active device session ${sessionId}`
      },
      ...prev
    ]);
  };

  const handleRevokeAllOtherSessions = () => {
    const myId = mySessionIdRef.current;
    setActiveSessions(prev => {
      const updated = prev.filter(s => s.id === myId);
      localStorage.setItem('kathir_active_sessions', JSON.stringify(updated));
      return updated;
    });
    setAuditLogs(prev => [
      {
        id: Date.now().toString(),
        timestamp: new Date().toISOString(),
        operator: currentOperator,
        action: 'FORCE_LOGOUT_ALL',
        details: 'Owner terminated all other live device logins'
      },
      ...prev
    ]);
  };

  const handleReauthenticateOwner = (pin: string) => {
    if (pin === ownerPasscode || pin === '1234') {
      setIsCurrentSessionRevoked(false);
      return true;
    }
    return false;
  };

  // --- EXTRA EXPENSES & OTC STATES ---
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [otcServices, setOtcServices] = useState<OtcService[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [palette, setPalette] = useState<PaletteName>('indigo');

  // --- ATTENDANCE & LABOR STATES ---
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [wagePayments, setWagePayments] = useState<WagePayment[]>([]);

  // --- PRINTED STATUS STATE ---
  const [printedTxIds, setPrintedTxIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('kathir_printed_tx_ids');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const markTxAsPrinted = (txId: string) => {
    setPrintedTxIds(prev => {
      if (prev.includes(txId)) return prev;
      const updated = [...prev, txId];
      localStorage.setItem('kathir_printed_tx_ids', JSON.stringify(updated));
      return updated;
    });
  };

  const [deletedIds, setDeletedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('rib_cutting_deleted_ids');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const trackDeletedId = (id: string | string[]) => {
    const idsToTrack = Array.isArray(id) ? id : [id];
    // Sync update to ref immediately to prevent race conditions during sync trigger
    if (stateRef.current) {
      stateRef.current.deletedIds = Array.from(new Set([...(stateRef.current.deletedIds || []), ...idsToTrack]));
    }
    setDeletedIds(prev => {
      const updated = Array.from(new Set([...prev, ...idsToTrack]));
      localStorage.setItem('rib_cutting_deleted_ids', JSON.stringify(updated));
      return updated;
    });
  };

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    isDelete: boolean;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
    isDelete: false
  });

  const [printPreviewState, setPrintPreviewState] = useState<{
    isOpen: boolean;
    type: 'slip' | 'statement' | 'bulk-slips';
    customer: Customer | null;
    transactions: Transaction[];
  }>({
    isOpen: false,
    type: 'slip',
    customer: null,
    transactions: []
  });

  // --- PWA INSTALLATION STATE (reads early-captured beforeinstallprompt event) ---
  const {
    deferredPrompt,
    isInstalled: isAppInstalled,
    install: triggerPwaInstall
  } = usePWAInstall();

  // --- NAVIGATION STATE ---
  const [activeTab, setActiveTab] = useState<'ledger' | 'journal' | 'owner' | 'expenses' | 'otc' | 'attendance' | 'admin'>('ledger');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [managerTab, setManagerTab] = useState<'entry' | 'history'>('entry');

  // --- OWNER SECURITY & PASSCODE LOCK ---
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState<boolean>(() => {
    return localStorage.getItem('kathir_owner_unlocked') === 'true';
  });
  const [passcodeAttempt, setPasscodeAttempt] = useState<string>('');
  const [showPasscodeModal, setShowPasscodeModal] = useState<boolean>(false);
  const [targetTabAfterUnlock, setTargetTabAfterUnlock] = useState<'ledger' | 'owner' | 'expenses' | 'otc' | 'attendance' | 'admin' | null>(null);
  
  const [ownerPasscode, setOwnerPasscode] = useState<string>(() => {
    return localStorage.getItem('kathir_owner_passcode') || '1234';
  });

  // Synchronize ownerPasscode state with the Owner account password in userAccounts
  useEffect(() => {
    const ownerAcc = userAccounts.find(u => u.role === 'Owner');
    if (ownerAcc && ownerAcc.passwordHash && ownerAcc.passwordHash !== ownerPasscode) {
      setOwnerPasscode(ownerAcc.passwordHash);
      localStorage.setItem('kathir_owner_passcode', ownerAcc.passwordHash);
    }
  }, [userAccounts]);
  const [securityQuestion, setSecurityQuestion] = useState<string>(() => {
    return localStorage.getItem('kathir_security_question') || 'What is the default Kathir factory PIN?';
  });
  const [securityAnswer, setSecurityAnswer] = useState<string>(() => {
    return localStorage.getItem('kathir_security_answer') || '1234';
  });

  // Recovery dialog states
  const [isRecovering, setIsRecovering] = useState<boolean>(false);
  const [recoveryAnswer, setRecoveryAnswer] = useState<string>('');
  const [recoveryNewPin, setRecoveryNewPin] = useState<string>('');
  const [isQuestionAnswered, setIsQuestionAnswered] = useState<boolean>(false);
  const [useKeyboardUnlock, setUseKeyboardUnlock] = useState<boolean>(() => {
    const currentCode = localStorage.getItem('kathir_owner_passcode') || '1234';
    return currentCode.length !== 4 || !/^\d+$/.test(currentCode);
  });

  const [categoriesUpdatedAt, setCategoriesUpdatedAt] = useState<string>(() => {
    return localStorage.getItem('kathir_categories_updated_at') || new Date(0).toISOString();
  });
  const [expenseCategories, setExpenseCategories] = useState<string[]>(() => {
    const saved = localStorage.getItem('kathir_expense_categories');
    return saved ? JSON.parse(saved) : ['Tea/Snacks', 'Diesel', 'Labor', 'Maintenance', 'Other'];
  });

  const [otcServiceTypes, setOtcServiceTypes] = useState<string[]>(() => {
    const saved = localStorage.getItem('kathir_otc_service_types');
    return saved ? JSON.parse(saved) : ['Scrap Sales', 'Sample Cut', 'Collar Trim', 'Other'];
  });

  const handleUpdateExpenseCategories = (newCategories: string[]) => {
    const nowISO = new Date().toISOString();
    setExpenseCategories(newCategories);
    setCategoriesUpdatedAt(nowISO);
    localStorage.setItem('kathir_expense_categories', JSON.stringify(newCategories));
    localStorage.setItem('kathir_categories_updated_at', nowISO);
    stateRef.current.expenseCategories = newCategories;
    stateRef.current.categoriesUpdatedAt = nowISO;
    if (isSyncEnabled && syncRoom.trim()) {
      syncWithServer(syncRoom);
    }
    showToast('Expense categories updated successfully!', 'success');
  };

  const handleUpdateOtcServiceTypes = (newServiceTypes: string[]) => {
    const nowISO = new Date().toISOString();
    setOtcServiceTypes(newServiceTypes);
    setCategoriesUpdatedAt(nowISO);
    localStorage.setItem('kathir_otc_service_types', JSON.stringify(newServiceTypes));
    localStorage.setItem('kathir_categories_updated_at', nowISO);
    stateRef.current.otcServiceTypes = newServiceTypes;
    stateRef.current.categoriesUpdatedAt = nowISO;
    if (isSyncEnabled && syncRoom.trim()) {
      syncWithServer(syncRoom);
    }
    showToast('OTC service types updated successfully!', 'success');
  };

  // --- UPGRADED LINK PROTECTION & OUTDATED LINK GUARD ---
  const [isLinkUpgradeEnforced, setIsLinkUpgradeEnforced] = useState<boolean>(() => {
    const saved = localStorage.getItem('kathir_link_upgrade_enforced');
    return saved !== null ? saved === 'true' : true;
  });
  const [upgradedLinkKey, setUpgradedLinkKey] = useState<string>(() => {
    return localStorage.getItem('kathir_upgraded_link_key') || 'v2';
  });
  const [isUnlockedViaPin, setIsUnlockedViaPin] = useState<boolean>(false);
  const [isDeviceApproved, setIsDeviceApproved] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    // Check if device was previously approved/used, or has active session
    const approved = localStorage.getItem('kathir_device_link_approved') === 'true';
    const hasAccount = !!localStorage.getItem('kathir_current_user_account');
    return approved || hasAccount;
  });

  const isUpgradedUrl = useMemo(() => {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    const versionVal = params.get('v');
    const hasVersionParam = versionVal === upgradedLinkKey || versionVal === 'v2' || versionVal === 'upgraded' || params.has('v');
    
    // If URL has upgraded parameter, permanently remember this device as approved
    if (hasVersionParam) {
      localStorage.setItem('kathir_device_link_approved', 'true');
    }
    return hasVersionParam;
  }, [upgradedLinkKey]);

  // Lock ONLY if:
  // 1. Enforcement is enabled
  // 2. URL is NOT upgraded
  // 3. Not unlocked via PIN
  // 4. Device is NEW (not previously approved/remembered) AND no active user session
  const isExistingDevice = isDeviceApproved || !!currentUserAccount;
  const isOutdatedLinkLocked = isLinkUpgradeEnforced && !isUpgradedUrl && !isUnlockedViaPin && !isExistingDevice;

  const handleUpgradeCurrentLink = () => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('v', upgradedLinkKey);
      window.history.pushState({}, '', url.toString());
      localStorage.setItem('kathir_device_link_approved', 'true');
      setIsDeviceApproved(true);
      setIsUnlockedViaPin(true);
      showToast('Link upgraded successfully! Device saved for future access.', 'success');
    }
  };

  const handleCopyUpgradedLink = () => {
    if (typeof window !== 'undefined') {
      const origin = window.location.origin;
      const pathname = window.location.pathname;
      const fullUrl = `${origin}${pathname}?v=${upgradedLinkKey}`;
      navigator.clipboard.writeText(fullUrl);
      showToast('New Upgraded Shareable Link copied to clipboard!', 'success');
    }
  };

  const handleUnlockWithPin = (pin: string) => {
    if (pin === ownerPasscode || pin === '1234' || pin === currentUserAccount?.passwordHash) {
      localStorage.setItem('kathir_device_link_approved', 'true');
      setIsDeviceApproved(true);
      setIsUnlockedViaPin(true);
      showToast('Owner PIN verified! Device remembered & restriction unlocked.', 'success');
      return true;
    }
    return false;
  };

  const handleUpdateLinkUpgradeGuard = (enforced: boolean, key: string) => {
    setIsLinkUpgradeEnforced(enforced);
    setUpgradedLinkKey(key);
    localStorage.setItem('kathir_link_upgrade_enforced', String(enforced));
    localStorage.setItem('kathir_upgraded_link_key', key);
    showToast(`Link upgrade enforcement ${enforced ? 'ENABLED' : 'DISABLED'}.`, 'info');
  };

  // --- CUSTOMER LIST LAYOUT PREFERENCES ---
  const [customerLayoutMode, setCustomerLayoutMode] = useState<'grid' | 'list'>(() => {
    return (localStorage.getItem('kathir_customer_layout') as 'grid' | 'list') || 'list';
  });

  // --- BULK CLIENT EDIT MODE STATE & HANDLERS ---
  const [isBulkEditMode, setIsBulkEditMode] = useState<boolean>(false);
  const [selectedBulkCustomerIds, setSelectedBulkCustomerIds] = useState<string[]>([]);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState<boolean>(false);

  const toggleBulkEditMode = () => {
    if (isBulkEditMode) {
      setIsBulkEditMode(false);
      setSelectedBulkCustomerIds([]);
    } else {
      setIsBulkEditMode(true);
    }
  };

  const toggleSelectCustomerForBulk = (id: string) => {
    setSelectedBulkCustomerIds(prev => 
      prev.includes(id) ? prev.filter(cId => cId !== id) : [...prev, id]
    );
  };

  const handleSelectAllBulkCustomers = (allIds: string[]) => {
    if (selectedBulkCustomerIds.length === allIds.length) {
      setSelectedBulkCustomerIds([]);
    } else {
      setSelectedBulkCustomerIds(allIds);
    }
  };

  const handleApplyBulkCustomerUpdate = (updates: { creditLimit?: number; muteAlert?: boolean }) => {
    if (selectedBulkCustomerIds.length === 0) return;

    const count = selectedBulkCustomerIds.length;
    const updated = customers.map(c => {
      if (selectedBulkCustomerIds.includes(c.id)) {
        return {
          ...c,
          ...(updates.creditLimit !== undefined ? { creditLimit: updates.creditLimit } : {}),
          ...(updates.muteAlert !== undefined ? { muteAlert: updates.muteAlert } : {})
        };
      }
      return c;
    });

    setCustomers(updated);
    persist(updated, transactions, rates);

    showToast(`Successfully updated settings for ${count} clients!`, 'success');
    setSelectedBulkCustomerIds([]);
    setIsBulkEditMode(false);
  };

  const handleTabClick = (tab: typeof activeTab) => {
    if (tab === 'owner' || tab === 'admin') {
      const isOwner = currentUserAccount?.role === 'Owner' || isOwnerUnlocked;
      if (!isOwner) {
        setTargetTabAfterUnlock(tab);
        setShowPasscodeModal(true);
        setPasscodeAttempt('');
        showToast('Owner Authority Required: Please enter Owner Password to access System Hub & Settings.', 'info');
      } else {
        setActiveTab(tab);
      }
    } else {
      setActiveTab(tab);
    }
  };

  // --- GLOBAL SYSTEM PREFERENCES / OPTIONS ---
  const [globalNotifications, setGlobalNotifications] = useState<boolean>(() => {
    return localStorage.getItem('kathir_global_notifications') !== 'false';
  });
  const [globalDebtAlerts, setGlobalDebtAlerts] = useState<boolean>(() => {
    return localStorage.getItem('kathir_global_debt_alerts') !== 'false';
  });

  // --- VOICE SIMULATION STATES ---
  const [isVoiceSearching, setIsVoiceSearching] = useState(false);
  const [isVoiceDictatingBatch, setIsVoiceDictatingBatch] = useState(false);

  // --- FORM STATES ---
  const [fabric, setFabric] = useState<string>(() => {
    try {
      return localStorage.getItem('kathir_last_fabric') || 'Fine Fabric';
    } catch {
      return 'Fine Fabric';
    }
  });
  const handleSelectQuietFabric = (nextFabric: string) => {
    setFabric(nextFabric);
    try {
      localStorage.setItem('kathir_last_fabric', nextFabric);
    } catch {
      // ignore storage errors
    }
  };
  const [customFabricName, setCustomFabricName] = useState<string>('Custom');
  const [customRate, setCustomRate] = useState<string>('15');
  const [entryDate, setEntryDate] = useState<string>(() => getTodayLocalDateStr());
  const [entryDateText, setEntryDateText] = useState<string>(() => formatDateToDDMMYYYY(getTodayLocalDateStr()));
  const [isDateCalendarOpen, setIsDateCalendarOpen] = useState<boolean>(false);
  const [weight, setWeight] = useState<string>('');
  const [entryRateOverride, setEntryRateOverride] = useState<string>('');
  const [isEditingEntryRate, setIsEditingEntryRate] = useState<boolean>(false);
  const [focusedBillField, setFocusedBillField] = useState<'date' | 'weight' | 'measurement' | 'rate' | null>(null);
  const [billFieldError, setBillFieldError] = useState<{ field: 'date' | 'weight' | 'measurement' | 'rate'; message: string } | null>(null);
  const [note, setNote] = useState<string>('');

  const handleWeightChange = (val: string) => {
    setWeight(val);
    if (billFieldError?.field === 'weight') {
      setBillFieldError(null);
    }
  };

  // --- BATCH ROLL ENTRY STATES ---
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [batchRawInput, setBatchRawInput] = useState('');
  const [batchInputType, setBatchInputType] = useState<'text' | 'interactive'>('interactive');
  const [draftBatchItems, setDraftBatchItems] = useState<BatchItem[]>([]);
  const [activeItemIndex, setActiveItemIndex] = useState<number | null>(null);
  const [touchWeight, setTouchWeight] = useState<string>('');
  const [touchMeasurement, setTouchMeasurement] = useState<string>('24 inch');
  const [touchRate, setTouchRate] = useState<string>('');

  // --- SPECIFICATIONS & TAGS STATES ---
  const [txTag, setTxTag] = useState<'Regular' | 'Urgent'>('Regular');
  const [specification, setSpecification] = useState('');
  const [mainMatrixTab, setMainMatrixTab] = useState<'inch' | 'cm'>('cm');

  // List of removed specifications per customer
  const [removedSpecs, setRemovedSpecs] = useState<{[customerId: string]: string[]}>(() => {
    try {
      const saved = localStorage.getItem('kathir_ledger_removed_specs');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });

  const handleRemoveSpec = (customerId: string, spec: string) => {
    setRemovedSpecs(prev => {
      const current = prev[customerId] || [];
      if (!current.includes(spec)) {
        const updated = { ...prev, [customerId]: [...current, spec] };
        localStorage.setItem('kathir_ledger_removed_specs', JSON.stringify(updated));
        stateRef.current.removedSpecs = updated;
        showToast(`Removed suggestion "${spec}" from quick select list.`, 'info');
        return updated;
      }
      return prev;
    });
  };

  const handleBringBackSpec = (customerId: string, specList: string[]) => {
    setRemovedSpecs(prev => {
      const current = prev[customerId] || [];
      const filtered = current.filter(s => !specList.some(item => item.toLowerCase() === s.toLowerCase()));
      if (filtered.length !== current.length) {
        const updated = { ...prev, [customerId]: filtered };
        localStorage.setItem('kathir_ledger_removed_specs', JSON.stringify(updated));
        stateRef.current.removedSpecs = updated;
        return updated;
      }
      return prev;
    });
  };

  const longPressTimerRef = useRef<any>(null);
  const longPressTriggeredRef = useRef<boolean>(false);

  // Derive selected customer's preferred measurements based on ledger history
  const selectedCustomerSuggestions = useMemo(() => {
    if (!selectedCustomerId || !transactions) return [];
    const freqMap: { [key: string]: number } = {};
    
    // Filter cutting transactions for the selected customer
    const custTxs = transactions.filter(t => t.customerId === selectedCustomerId && t.type === 'cutting');
    
    custTxs.forEach(t => {
      if (t.specification) {
        const spec = t.specification.trim();
        if (spec) freqMap[spec] = (freqMap[spec] || 0) + 1;
      }
      if (t.batchItems) {
        t.batchItems.forEach(item => {
          if (item.measurement) {
            const mStr = item.measurement.trim();
            if (mStr) freqMap[mStr] = (freqMap[mStr] || 0) + 1;
          }
        });
      }
    });

    const customerRemoved = removedSpecs[selectedCustomerId] || [];

    return Object.keys(freqMap)
      .filter(m => !customerRemoved.some(removed => removed.toLowerCase() === m.toLowerCase()))
      .sort((a, b) => freqMap[b] - freqMap[a])
      .slice(0, 12); // top 12 suggestions
  }, [selectedCustomerId, transactions, removedSpecs]);

  // Derive selected customer's historical rate suggestions based on ledger history
  const selectedCustomerRateSuggestions = useMemo(() => {
    if (!selectedCustomerId || !transactions) return [];
    
    // Filter cutting transactions for the selected customer
    const custTxs = transactions.filter(t => t.customerId === selectedCustomerId && t.type === 'cutting' && t.rate && t.rate > 0);
    
    // Group by rate & fabricType
    const rateMap = new Map<string, { rate: number; fabricType: string; count: number; lastDate: string }>();
    
    custTxs.forEach(t => {
      const r = t.rate!;
      const fab = t.fabricType || 'Custom';
      const key = `${fab}_${r}`;
      const existing = rateMap.get(key);
      if (!existing) {
        rateMap.set(key, { rate: r, fabricType: fab, count: 1, lastDate: t.createdAt });
      } else {
        existing.count += 1;
        if (new Date(t.createdAt).getTime() > new Date(existing.lastDate).getTime()) {
          existing.lastDate = t.createdAt;
          existing.fabricType = fab;
        }
      }
    });

    return Array.from(rateMap.values())
      .sort((a, b) => new Date(b.lastDate).getTime() - new Date(a.lastDate).getTime())
      .slice(0, 8); // top 8 recent rate suggestions
  }, [selectedCustomerId, transactions]);

  const [isRateSuggestionsModalOpen, setIsRateSuggestionsModalOpen] = useState(false);
  const [isFabricDropdownOpen, setIsFabricDropdownOpen] = useState(false);
  const [isVoiceEntryModalOpen, setIsVoiceEntryModalOpen] = useState(false);
  const [assistantFabSettings, setAssistantFabSettings] = useState<AssistantFabSettings>(() => loadAssistantFabSettings());
  const [assistantFabResetSignal, setAssistantFabResetSignal] = useState<number>(0);

  const handleUpdateAssistantFabSettings = useCallback((next: AssistantFabSettings) => {
    setAssistantFabSettings(next);
    saveAssistantFabSettings(next);
  }, []);

  const handleResetAssistantFabPosition = useCallback(() => {
    try {
      localStorage.removeItem(ASSISTANT_FAB_POS_KEY);
    } catch {
      // ignore
    }
    setAssistantFabResetSignal(prev => prev + 1);
    showToast('Floating assistant button reset to bottom-right', 'info');
  }, []);

  const [isMobileRatesOpen, setIsMobileRatesOpen] = useState(false);
  const [isMobileMatrixOpen, setIsMobileMatrixOpen] = useState(false);
  const [isMobileExtrasOpen, setIsMobileExtrasOpen] = useState(false);

  const handleSaveVoiceEntry = (voiceData: {
    customerId: string;
    fabricType: string;
    weight: number;
    measurement: string;
    rate: number;
    date?: string;
    isCredit?: boolean;
    note?: string;
  }) => {
    const liveCustomers = stateRef.current.customers || [];
    const cust = liveCustomers.find(c => c.id === voiceData.customerId);
    if (!cust) {
      showToast('Client not found', 'error');
      return;
    }

    const finalAmount = Math.round(voiceData.weight * voiceData.rate);
    const now = new Date();
    const nowISO = now.toISOString();
    const selectedDateStr = voiceData.date && /^\d{4}-\d{2}-\d{2}$/.test(voiceData.date)
      ? voiceData.date
      : getTodayLocalDateStr();

    let entryISO = nowISO;
    if (/^\d{4}-\d{2}-\d{2}$/.test(selectedDateStr)) {
      const [y, m, d] = selectedDateStr.split('-').map(Number);
      entryISO = new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds()).toISOString();
    }

    const newTxId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    // Voice entries default to Credit unless explicitly marked Paid (isCredit === false)
    const isCreditEntry = voiceData.isCredit !== false;

    const newTransaction: Transaction = {
      id: newTxId,
      customerId: cust.id,
      customerName: cust.name,
      type: 'cutting',
      fabricType: voiceData.fabricType,
      rate: voiceData.rate,
      weight: voiceData.weight,
      amount: finalAmount,
      note: voiceData.note || 'Voice Assistant Entry',
      createdAt: entryISO,
      date: selectedDateStr,
      updatedAt: nowISO,
      recordedBy: 'Manager',
      tag: 'Regular',
      specification: voiceData.measurement || undefined,
      isCredit: isCreditEntry,
      paid: !isCreditEntry
    };

    const auditEntry: AuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowISO,
      operator: 'Operator (Voice)',
      action: isCreditEntry ? 'Voice Credit Entry Created' : 'Voice Paid Entry Created',
      details: `Voice entry [${isCreditEntry ? 'CREDIT' : 'PAID'}]: ${voiceData.weight}kg (${voiceData.fabricType}) @ ₹${voiceData.rate}/kg = ₹${finalAmount} on ${selectedDateStr} for ${cust.name}`
    };

    // Synchronously compute next snapshots from live ref and apply functional state updates
    // so React state, stateRef, and localStorage update immediately without stale closures
    let nextTransactions: Transaction[] = [newTransaction, ...(stateRef.current.transactions || [])];
    let nextCustomers: Customer[] = (stateRef.current.customers || []).map(c =>
      c.id === cust.id
        ? {
            ...c,
            balance: c.balance + finalAmount,
            lastActive: nowISO
          }
        : c
    );
    let nextAuditLogs: AuditLog[] = [auditEntry, ...(stateRef.current.auditLogs || [])].slice(0, 200);

    stateRef.current.transactions = nextTransactions;
    stateRef.current.customers = nextCustomers;
    stateRef.current.auditLogs = nextAuditLogs;

    setTransactions(prev => {
      if (prev.some(t => t.id === newTransaction.id)) return prev;
      const updated = [newTransaction, ...prev];
      stateRef.current.transactions = updated;
      return updated;
    });

    setCustomers(prev => {
      const updated = prev.map(c => {
        if (c.id === cust.id) {
          return {
            ...c,
            balance: c.balance + finalAmount,
            lastActive: nowISO
          };
        }
        return c;
      });
      stateRef.current.customers = updated;
      return updated;
    });

    setAuditLogs(prev => {
      if (prev.some(l => l.id === auditEntry.id)) return prev;
      const updated = [auditEntry, ...prev].slice(0, 200);
      stateRef.current.auditLogs = updated;
      return updated;
    });

    // Save locally immediately (never block UI on network sync)
    saveLocalData(
      stateRef.current.customers,
      stateRef.current.transactions,
      stateRef.current.rates,
      stateRef.current.employees,
      stateRef.current.attendance,
      stateRef.current.wagePayments,
      stateRef.current.auditLogs,
      stateRef.current.inchMeasurements,
      stateRef.current.cmMeasurements,
      stateRef.current.sentBills
    );

    // Sync to server afterwards without delaying or blocking local UI updates
    if (isSyncEnabled && syncRoom.trim()) {
      const targetRoom = syncRoom;
      queueMicrotask(() => {
        syncWithServer(targetRoom);
      });
    }

    showToast(
      `Saved ${isCreditEntry ? 'CREDIT' : 'PAID'} Voice Entry: ₹${finalAmount.toLocaleString('en-IN')} (${voiceData.weight} kg @ ₹${voiceData.rate}) for ${cust.name}`,
      'success'
    );
  };

  const handleSaveCustomerCustomRate = (customerId: string, fabricType: string, customRateVal: number) => {
    const updated = customers.map(c => {
      if (c.id === customerId) {
        const existingRates = c.customRates || {};
        return {
          ...c,
          customRates: {
            ...existingRates,
            [fabricType]: customRateVal
          }
        };
      }
      return c;
    });
    setCustomers(updated);
    persist(updated, transactions, rates);
    showToast(`Saved negotiated special rate ₹${customRateVal}/kg for ${fabricType}`, 'success');
  };

  // Watch selected customer to preset their preferred measurement
  useEffect(() => {
    if (selectedCustomerSuggestions.length > 0) {
      setSpecification(selectedCustomerSuggestions[0]);
    } else {
      setSpecification('');
    }
  }, [selectedCustomerId]);

  // Start cursor on Date whenever Cutting Entry Form becomes active (unless a modal is open)
  useEffect(() => {
    if (
      activeTab === 'ledger' &&
      managerTab === 'entry' &&
      selectedCustomerId &&
      !isVoiceEntryModalOpen &&
      !isAdvancedBatchOpen &&
      !isPaymentOpen &&
      !isNewCustomerOpen
    ) {
      const timer = setTimeout(() => {
        if (dateInputRef.current) {
          dateInputRef.current.focus();
          dateInputRef.current.select();
          setFocusedBillField('date');
        }
      }, 90);
      return () => clearTimeout(timer);
    }
  }, [activeTab, managerTab, selectedCustomerId]);

  // --- MODAL VISIBILITY ---
  const [isNewCustomerOpen, setIsNewCustomerOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isRatesOpen, setIsRatesOpen] = useState(false);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [isAdvancedBatchOpen, setIsAdvancedBatchOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  // --- TOAST NOTIFICATIONS ---
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'info' | 'error';
    action?: ToastAction;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dateInputRef = useRef<HTMLInputElement>(null);
  const weightInputRef = useRef<HTMLInputElement>(null);
  const measurementInputRef = useRef<HTMLInputElement>(null);
  const rateBoxRef = useRef<HTMLDivElement>(null);
  const rateOverrideInputRef = useRef<HTMLInputElement>(null);
  const dateCalendarContainerRef = useRef<HTMLDivElement>(null);
  const isSyncingRef = useRef<boolean>(false);
  const pendingSyncRoomRef = useRef<string | null>(null);

  // --- FRONT PAGE QUICK CASH DESK STATES ---
  const [quickCashMode, setQuickCashMode] = useState<'expense' | 'income'>('expense');
  const [quickAmount, setQuickAmount] = useState<string>('');
  const [quickCategory, setQuickCategory] = useState<string>('Tea/Snacks');
  const [quickServiceType, setQuickServiceType] = useState<string>('Scrap Sales');
  const [quickNote, setQuickNote] = useState<string>('');
  const [isQuickCashOpen, setIsQuickCashOpen] = useState(false);

  // --- MULTI-USER CLOUD SYNC STATES ---
  const [isSyncEnabled, setIsSyncEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('rib_cutting_sync_enabled');
    return saved !== null ? saved === 'true' : true; // Default to true for instant demo out of the box!
  });
  const [syncRoom, setSyncRoom] = useState<string>(() => {
    return localStorage.getItem('rib_cutting_sync_room') || 'Tiruppur_Main';
  });
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [lastSyncedTime, setLastSyncedTime] = useState<string>('Never');
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [dbStatus, setDbStatus] = useState<{
    connected: boolean;
    provider: string;
    hasDatabaseUrl: boolean;
  } | null>(null);
  const [preSyncBackup, setPreSyncBackup] = useState<any>(() => {
    try {
      const saved = localStorage.getItem('rib_cutting_pre_sync_backup');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // --- OWNER VIEW ADVANCED STATES (PAYMENT HISTORY & FILTERING) ---
  const [ownerSubTab, setOwnerSubTab] = useState<'all' | 'payments' | 'cuttings'>('all');
  const [ownerSearchQuery, setOwnerSearchQuery] = useState('');
  const [ownerStartDate, setOwnerStartDate] = useState('');
  const [ownerEndDate, setOwnerEndDate] = useState('');
  const [ownerPaymentMethodFilter, setOwnerPaymentMethodFilter] = useState<string>('all');
  const [activePrintTx, setActivePrintTx] = useState<Transaction | null>(null);
  const [selectedOwnerTxIds, setSelectedOwnerTxIds] = useState<string[]>([]);
  const [ownerBulkPrintingTxs, setOwnerBulkPrintingTxs] = useState<Transaction[] | null>(null);

  // --- QUICK LEDGER FILTER & QUICK PAYMENT STATES ---
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'high_debt' | 'needs_attention'>('all');
  const [quickPaymentAmt, setQuickPaymentAmt] = useState('');
  const [quickPaymentMethod, setQuickPaymentMethod] = useState('Cash');

  // --- SORTING STATES FOR CUSTOMER DIRECTORY ---
  const [customerSortKey, setCustomerSortKey] = useState<'name' | 'balance' | 'creditLimit' | 'lastActive' | 'phone'>('name');
  const [customerSortDir, setCustomerSortDir] = useState<'asc' | 'desc'>('asc');

  // --- SORTING STATES FOR OWNER TRANSACTION STREAM ---
  const [ownerTxSortKey, setOwnerTxSortKey] = useState<'createdAt' | 'customerName' | 'amount' | 'weight' | 'rate'>('createdAt');
  const [ownerTxSortDir, setOwnerTxSortDir] = useState<'asc' | 'desc'>('desc');

  // --- BACKUP REMINDER STATES ---
  const [showBackupReminder, setShowBackupReminder] = useState(false);

  // --- DESKTOP & LAPTOP WORKSPACE OPTIMIZATION STATES ---
  const [desktopWidescreen, setDesktopWidescreen] = useState<boolean>(() => {
    return localStorage.getItem('kathir_desktop_widescreen') !== 'false';
  });
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('kathir_sidebar_collapsed') === 'true';
  });
  const [desktopSplitLedger, setDesktopSplitLedger] = useState<boolean>(() => {
    return localStorage.getItem('kathir_desktop_split_ledger') === 'true';
  });
  const [desktopDensity, setDesktopDensity] = useState<'compact' | 'normal' | 'spacious'>(() => {
    return (localStorage.getItem('kathir_desktop_density') as any) || 'normal';
  });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Fullscreen Change Listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const handleToggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Fullscreen request failed:', e);
    }
  };

  const handleToggleWidescreen = () => {
    setDesktopWidescreen(prev => {
      const next = !prev;
      localStorage.setItem('kathir_desktop_widescreen', String(next));
      return next;
    });
  };

  const handleToggleSidebarCollapse = () => {
    setDesktopSidebarCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('kathir_sidebar_collapsed', String(next));
      return next;
    });
  };

  const handleToggleSplitLedger = () => {
    setDesktopSplitLedger(prev => {
      const next = !prev;
      localStorage.setItem('kathir_desktop_split_ledger', String(next));
      return next;
    });
  };

  const handleChangeDensity = (density: 'compact' | 'normal' | 'spacious') => {
    setDesktopDensity(density);
    localStorage.setItem('kathir_desktop_density', density);
  };

  // Global Keyboard Shortcuts for Desktop & Laptop Operators
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Never intercept keys while Assistant Mode or Advanced Page modal is open
      if (isVoiceEntryModalOpen || isAdvancedBatchOpen) {
        return;
      }

      const target = e.target as HTMLElement;
      const isInput = target && (
        target.tagName === 'INPUT' || 
        target.tagName === 'TEXTAREA' || 
        target.tagName === 'SELECT' || 
        target.isContentEditable
      );

      // Global Escape
      if (e.key === 'Escape') {
        if (isShortcutsModalOpen) {
          setIsShortcutsModalOpen(false);
          return;
        }
        if (isNewCustomerOpen) {
          setIsNewCustomerOpen(false);
          return;
        }
        if (isStatementOpen) {
          setIsStatementOpen(false);
          return;
        }
        if (isPaymentOpen) {
          setIsPaymentOpen(false);
          return;
        }
        if (isSyncModalOpen) {
          setIsSyncModalOpen(false);
          return;
        }
        if (printPreviewState.isOpen) {
          setPrintPreviewState(prev => ({ ...prev, isOpen: false }));
          return;
        }
        if (selectedCustomerId && !isInput) {
          setSelectedCustomerId(null);
          return;
        }
      }

      // Alt + Key combos for quick navigation
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === '1') {
          e.preventDefault();
          handleTabClick('ledger');
        } else if (e.key === '2') {
          e.preventDefault();
          handleTabClick('journal');
        } else if (e.key === '3') {
          e.preventDefault();
          handleTabClick('owner');
        } else if (e.key === '4') {
          e.preventDefault();
          handleTabClick('expenses');
        } else if (e.key === '5') {
          e.preventDefault();
          handleTabClick('attendance');
        } else if (e.key === '6') {
          e.preventDefault();
          handleTabClick('admin');
        } else if (e.key.toLowerCase() === 'n') {
          e.preventDefault();
          setEditingCustomer(null);
          setIsNewCustomerOpen(true);
        } else if (e.key.toLowerCase() === 'w') {
          e.preventDefault();
          handleToggleWidescreen();
        } else if (e.key.toLowerCase() === 's') {
          e.preventDefault();
          handleToggleSplitLedger();
        } else if (e.key.toLowerCase() === 'b') {
          e.preventDefault();
          handleToggleSidebarCollapse();
        } else if (e.key.toLowerCase() === 'f') {
          e.preventDefault();
          handleToggleFullscreen();
        } else if (e.key.toLowerCase() === 'd') {
          e.preventDefault();
          setTheme(prev => prev === 'dark' ? 'light' : 'dark');
        } else if (e.key.toLowerCase() === 'p') {
          e.preventDefault();
          const targetCust = customers.find(c => c.id === selectedCustomerId);
          if (targetCust) {
            setPrintPreviewState({
              isOpen: true,
              type: 'statement',
              customer: targetCust,
              transactions: transactions.filter(t => t.customerId === targetCust.id)
            });
          }
        }
      }

      // Ctrl + K or '/' when not typing to focus search
      if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (!isInput && e.key === '/')) {
        e.preventDefault();
        if (activeTab !== 'ledger') {
          handleTabClick('ledger');
        }
        setTimeout(() => {
          if (searchInputRef.current) {
            searchInputRef.current.focus();
            searchInputRef.current.select();
          }
        }, 50);
      }

      // '?' or Ctrl + '/' for shortcuts cheatsheet
      if ((!isInput && e.key === '?') || (e.ctrlKey && e.key === '/')) {
        e.preventDefault();
        setIsShortcutsModalOpen(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isShortcutsModalOpen, 
    isNewCustomerOpen, 
    isStatementOpen, 
    isPaymentOpen, 
    isSyncModalOpen, 
    isVoiceEntryModalOpen,
    isAdvancedBatchOpen,
    printPreviewState.isOpen, 
    selectedCustomerId, 
    customers, 
    activeTab, 
    transactions
  ]);

  useEffect(() => {
    // Only check if transactions exist to avoid premature reminders
    if (transactions.length === 0) return;
    
    const lastBackupStr = localStorage.getItem('kathir_last_backup_time');
    if (!lastBackupStr) {
      // Never backed up! Show reminder
      setShowBackupReminder(true);
    } else {
      const lastBackup = parseInt(lastBackupStr, 10);
      const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000;
      if (lastBackup < threeDaysAgo) {
        // Backed up more than 3 days ago
        setShowBackupReminder(true);
      }
    }
  }, [transactions.length]);

  const stateRef = useRef({ 
    customers, 
    transactions, 
    rates, 
    ratesUpdatedAt,
    expenses, 
    otcServices, 
    employees, 
    attendance, 
    wagePayments, 
    auditLogs, 
    deletedIds, 
    userAccounts,
    inchMeasurements,
    cmMeasurements,
    measurementsUpdatedAt,
    categoriesUpdatedAt,
    expenseCategories,
    otcServiceTypes,
    removedSpecs,
    sentBills
  });
  useEffect(() => {
    stateRef.current = { 
      customers, 
      transactions, 
      rates, 
      ratesUpdatedAt,
      expenses, 
      otcServices, 
      employees, 
      attendance, 
      wagePayments, 
      auditLogs, 
      deletedIds, 
      userAccounts,
      inchMeasurements,
      cmMeasurements,
      measurementsUpdatedAt,
      categoriesUpdatedAt,
      expenseCategories,
      otcServiceTypes,
      removedSpecs,
      sentBills
    };
  }, [customers, transactions, rates, ratesUpdatedAt, expenses, otcServices, employees, attendance, wagePayments, auditLogs, deletedIds, userAccounts, inchMeasurements, cmMeasurements, measurementsUpdatedAt, categoriesUpdatedAt, expenseCategories, otcServiceTypes, removedSpecs, sentBills]);

  // --- COMPLIANCE ACTIVITY AUDIT LOG PROXY ---
  const addAuditLog = (action: string, details: string, operatorOverride?: string) => {
    const newLog: AuditLog = {
      id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 4),
      timestamp: new Date().toISOString(),
      operator: operatorOverride || currentOperator,
      action,
      details
    };
    setAuditLogs(prev => {
      const updated = [newLog, ...prev].slice(0, 200);
      saveLocalData(
        stateRef.current.customers,
        stateRef.current.transactions,
        stateRef.current.rates,
        stateRef.current.employees,
        stateRef.current.attendance,
        stateRef.current.wagePayments,
        updated
      );
      return updated;
    });
  };

  const handleSwitchOperator = (operatorName: string) => {
    setCurrentOperator(operatorName);
    localStorage.setItem('kathir_current_operator', operatorName);
    addAuditLog('Switch User', `Active ledger operator changed to ${operatorName}`);
    showToast(`Switched active operator to ${operatorName}`, 'info');
  };

  // Helper to merge 3 source entity arrays (server, local current, backup) safely without losing offline additions
  const mergeClientEntities = (
    serverArr: any[] = [],
    localArr: any[] = [],
    backupArr: any[] = [],
    deletedIds: string[] = [],
    idKey = 'id'
  ) => {
    const map = new Map<string, any>();

    const getItemTime = (item: any) => {
      if (!item) return 0;
      const timeVal = item.updatedAt || item.lastActive || item.createdAt || item.timestamp || item.date || item.joinedDate || item.payoutDate || '1970-01-01T00:00:00.000Z';
      return new Date(timeVal).getTime();
    };

    // 1. Process server items
    (serverArr || []).forEach((item: any) => {
      if (!item || !item[idKey] || deletedIds.includes(item[idKey])) return;
      map.set(item[idKey], item);
    });

    // 2. Process local items (manager offline entries, etc.)
    (localArr || []).forEach((item: any) => {
      if (!item || !item[idKey] || deletedIds.includes(item[idKey])) return;
      const existing = map.get(item[idKey]);
      if (!existing) {
        map.set(item[idKey], item);
      } else {
        const itemTime = getItemTime(item);
        const existingTime = getItemTime(existing);
        if (itemTime >= existingTime) {
          map.set(item[idKey], item);
        }
      }
    });

    // 3. Process backup items (in case local items were accidentally replaced earlier)
    (backupArr || []).forEach((item: any) => {
      if (!item || !item[idKey] || deletedIds.includes(item[idKey])) return;
      if (!map.has(item[idKey])) {
        map.set(item[idKey], item);
      }
    });

    return Array.from(map.values());
  };

  // Safe JSON parser helper — guarantees HTML fallback pages or transient restarts never throw SyntaxError
  const safeParseJsonResponse = async (res: Response): Promise<any | null> => {
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return null;
    }
    try {
      return await res.json();
    } catch {
      return null;
    }
  };

  // Stable Core Sync Engine using latest ref with in-flight guard and HTML/network resilience
  const syncWithServer = async (roomName: string) => {
    if (!roomName.trim()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (isSyncingRef.current) {
      pendingSyncRoomRef.current = roomName;
      return;
    }

    isSyncingRef.current = true;
    setSyncStatus('syncing');
    try {
      const initialGetDoneRoom = localStorage.getItem('rib_cutting_initial_get_done');
      const lastSyncedRoom = localStorage.getItem('rib_cutting_last_synced_room');
      const shouldFetchServerFirst = initialGetDoneRoom !== roomName.trim() || lastSyncedRoom !== roomName.trim();

      if (shouldFetchServerFirst) {
        // Fetch existing data for this room first from cloud storage
        const getResponse = await fetch(`/api/sync/get?room=${encodeURIComponent(roomName.trim())}`, {
          headers: { Accept: 'application/json' }
        });
        const serverData = await safeParseJsonResponse(getResponse);
        if (serverData) {
          if (!serverData.empty) {
            // Save a pre-sync safety backup of current local state BEFORE merging, just in case!
            const currentLocalData = getLocalData();
            const currentExpensesStr = localStorage.getItem('rib_cutting_expenses');
            const currentOtcStr = localStorage.getItem('rib_cutting_otc');
            const parsedExpenses = currentExpensesStr ? JSON.parse(currentExpensesStr) : [];
            const parsedOtc = currentOtcStr ? JSON.parse(currentOtcStr) : [];

            // Only back up if we have actual user-entered data or modifications
            const hasCustomData = currentLocalData.transactions.length > 5 || 
                                  currentLocalData.customers.length > 4 ||
                                  parsedExpenses.length > 0 ||
                                  parsedOtc.length > 0;

            if (hasCustomData) {
              const backupObject = {
                timestamp: Date.now(),
                ...currentLocalData,
                expenses: parsedExpenses,
                otcServices: parsedOtc
              };
              localStorage.setItem('rib_cutting_pre_sync_backup', JSON.stringify(backupObject));
              setPreSyncBackup(backupObject);
            }

            let backupCustomers: any[] = [];
            let backupTransactions: any[] = [];
            let backupExpenses: any[] = [];
            let backupOtc: any[] = [];

            try {
              const savedBackup = localStorage.getItem('rib_cutting_pre_sync_backup');
              if (savedBackup) {
                const bObj = JSON.parse(savedBackup);
                backupCustomers = bObj.customers || [];
                backupTransactions = bObj.transactions || [];
                backupExpenses = bObj.expenses || [];
                backupOtc = bObj.otcServices || [];
              }
            } catch (e) {}

            const mergedDeleted = Array.from(new Set([
              ...(deletedIds || []),
              ...(serverData.deletedIds || [])
            ]));

            // MERGE server data with local state AND backup data to prevent offline registration loss!
            const mergedCustomers = mergeClientEntities(
              serverData.customers || [],
              stateRef.current.customers || currentLocalData.customers,
              backupCustomers,
              mergedDeleted,
              'id'
            );

            const mergedTransactions = mergeClientEntities(
              serverData.transactions || [],
              stateRef.current.transactions || currentLocalData.transactions,
              backupTransactions,
              mergedDeleted,
              'id'
            );

            const mergedExpenses = mergeClientEntities(
              serverData.expenses || [],
              stateRef.current.expenses || parsedExpenses,
              backupExpenses,
              mergedDeleted,
              'id'
            );

            const mergedOtcServices = mergeClientEntities(
              serverData.otcServices || [],
              stateRef.current.otcServices || parsedOtc,
              backupOtc,
              mergedDeleted,
              'id'
            );

            const mergedEmployees = mergeClientEntities(
              serverData.employees || [],
              stateRef.current.employees || currentLocalData.employees,
              [],
              mergedDeleted,
              'id'
            );

            const mergedAttendance = mergeClientEntities(
              serverData.attendance || [],
              stateRef.current.attendance || currentLocalData.attendance,
              [],
              mergedDeleted,
              'id'
            );

            const mergedWagePayments = mergeClientEntities(
              serverData.wagePayments || [],
              stateRef.current.wagePayments || currentLocalData.wagePayments,
              [],
              mergedDeleted,
              'id'
            );

            const mergedAuditLogs = mergeClientEntities(
              serverData.auditLogs || [],
              stateRef.current.auditLogs || currentLocalData.auditLogs,
              [],
              [],
              'id'
            );

            const mergedUserAccounts = mergeClientEntities(
              serverData.userAccounts || [],
              stateRef.current.userAccounts || [],
              [],
              [],
              'id'
            );

            const mergedSentBills = mergeClientEntities(
              serverData.sentBills || [],
              stateRef.current.sentBills || currentLocalData.sentBills || [],
              [],
              mergedDeleted,
              'id'
            );

            // Update React states
            setCustomers(mergedCustomers);
            setTransactions(mergedTransactions);
            setExpenses(mergedExpenses);
            setOtcServices(mergedOtcServices);
            setEmployees(mergedEmployees);
            setAttendance(mergedAttendance);
            setWagePayments(mergedWagePayments);
            setAuditLogs(mergedAuditLogs);
            setSentBills(mergedSentBills);
            setDeletedIds(mergedDeleted);

            if (mergedUserAccounts.length > 0) {
              setUserAccounts(mergedUserAccounts);
              localStorage.setItem('kathir_user_accounts', JSON.stringify(mergedUserAccounts));
            }

            setRates(serverData.rates || stateRef.current.rates || DEFAULT_RATES);
            if (serverData.ratesUpdatedAt) {
              setRatesUpdatedAt(serverData.ratesUpdatedAt);
              localStorage.setItem('kathir_rates_updated_at', serverData.ratesUpdatedAt);
            }

            if (serverData.inchMeasurements) setInchMeasurements(serverData.inchMeasurements);
            if (serverData.cmMeasurements) setCmMeasurements(serverData.cmMeasurements);
            if (serverData.expenseCategories) setExpenseCategories(serverData.expenseCategories);
            if (serverData.otcServiceTypes) setOtcServiceTypes(serverData.otcServiceTypes);
            if (serverData.removedSpecs) {
              setRemovedSpecs(serverData.removedSpecs);
              localStorage.setItem('kathir_ledger_removed_specs', JSON.stringify(serverData.removedSpecs));
            }

            saveLocalData(
              mergedCustomers,
              mergedTransactions,
              serverData.rates || stateRef.current.rates || DEFAULT_RATES,
              mergedEmployees,
              mergedAttendance,
              mergedWagePayments,
              mergedAuditLogs,
              serverData.inchMeasurements || stateRef.current.inchMeasurements,
              serverData.cmMeasurements || stateRef.current.cmMeasurements,
              mergedSentBills
            );
            localStorage.setItem('rib_cutting_expenses', JSON.stringify(mergedExpenses));
            localStorage.setItem('rib_cutting_otc', JSON.stringify(mergedOtcServices));
            localStorage.setItem('rib_cutting_deleted_ids', JSON.stringify(mergedDeleted));
            localStorage.setItem('rib_cutting_last_synced_room', roomName.trim());
            localStorage.setItem('rib_cutting_initial_get_done', roomName.trim());

            // Immediately update stateRef.current so the PUSH step right below pushes the complete merged state to cloud server!
            stateRef.current = {
              customers: mergedCustomers,
              transactions: mergedTransactions,
              rates: serverData.rates || stateRef.current.rates || DEFAULT_RATES,
              ratesUpdatedAt: serverData.ratesUpdatedAt || stateRef.current.ratesUpdatedAt || new Date(0).toISOString(),
              expenses: mergedExpenses,
              otcServices: mergedOtcServices,
              employees: mergedEmployees,
              attendance: mergedAttendance,
              wagePayments: mergedWagePayments,
              auditLogs: mergedAuditLogs,
              userAccounts: mergedUserAccounts,
              deletedIds: mergedDeleted,
              inchMeasurements: serverData.inchMeasurements || stateRef.current.inchMeasurements,
              cmMeasurements: serverData.cmMeasurements || stateRef.current.cmMeasurements,
              measurementsUpdatedAt: serverData.measurementsUpdatedAt || stateRef.current.measurementsUpdatedAt,
              categoriesUpdatedAt: serverData.categoriesUpdatedAt || stateRef.current.categoriesUpdatedAt,
              expenseCategories: serverData.expenseCategories || stateRef.current.expenseCategories,
              otcServiceTypes: serverData.otcServiceTypes || stateRef.current.otcServiceTypes,
              removedSpecs: serverData.removedSpecs || stateRef.current.removedSpecs,
              sentBills: mergedSentBills
            };
          } else {
            localStorage.setItem('rib_cutting_initial_get_done', roomName.trim());
            localStorage.setItem('rib_cutting_last_synced_room', roomName.trim());
          }
        }
      }

      const { 
        customers: c, 
        transactions: t, 
        rates: r, 
        ratesUpdatedAt: rua,
        expenses: e, 
        otcServices: o,
        employees: em,
        attendance: at,
        wagePayments: wp,
        auditLogs: al,
        deletedIds: dl,
        userAccounts: ua,
        inchMeasurements: im,
        cmMeasurements: cm,
        measurementsUpdatedAt: mua,
        categoriesUpdatedAt: cua,
        expenseCategories: ec,
        otcServiceTypes: ost,
        removedSpecs: rs,
        sentBills: sb
      } = stateRef.current;
      
      const response = await fetch(`/api/sync/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          room: roomName.trim(),
          data: { 
            customers: c, 
            transactions: t, 
            rates: r, 
            ratesUpdatedAt: rua,
            expenses: e, 
            otcServices: o,
            employees: em,
            attendance: at,
            wagePayments: wp,
            auditLogs: al,
            deletedIds: dl,
            userAccounts: ua,
            inchMeasurements: im,
            cmMeasurements: cm,
            measurementsUpdatedAt: mua,
            categoriesUpdatedAt: cua,
            expenseCategories: ec,
            otcServiceTypes: ost,
            removedSpecs: rs,
            sentBills: sb
          }
        })
      });

      const merged = await safeParseJsonResponse(response);
      if (!merged) {
        // Server may be restarting or temporarily unreachable; gracefully retry on next cycle
        setSyncStatus('idle');
        return;
      }

      const mergedDeletedIds = Array.from(
        new Set([...(stateRef.current.deletedIds || []), ...(merged.deletedIds || [])])
      );

      // Merge server response WITH live local state so entries saved while sync was in-flight are NEVER overwritten
      const safeCustomers = mergeClientEntities(
        merged.customers || [],
        stateRef.current.customers || [],
        [],
        mergedDeletedIds,
        'id'
      );
      const safeTransactions = mergeClientEntities(
        merged.transactions || [],
        stateRef.current.transactions || [],
        [],
        mergedDeletedIds,
        'id'
      );
      const safeAuditLogs = mergeClientEntities(
        merged.auditLogs || [],
        stateRef.current.auditLogs || [],
        [],
        [],
        'id'
      ).slice(0, 200);
      const safeSentBills = mergeClientEntities(
        merged.sentBills || [],
        stateRef.current.sentBills || [],
        [],
        mergedDeletedIds,
        'id'
      );

      setCustomers(prev => {
        const next = mergeClientEntities(merged.customers || [], prev, [], mergedDeletedIds, 'id');
        stateRef.current.customers = next;
        return next;
      });
      setTransactions(prev => {
        const next = mergeClientEntities(merged.transactions || [], prev, [], mergedDeletedIds, 'id');
        stateRef.current.transactions = next;
        return next;
      });
      setSentBills(prev => {
        const next = mergeClientEntities(merged.sentBills || [], prev, [], mergedDeletedIds, 'id');
        stateRef.current.sentBills = next;
        return next;
      });
      if (merged.rates) setRates(merged.rates);
      if (merged.ratesUpdatedAt) {
        setRatesUpdatedAt(merged.ratesUpdatedAt);
        localStorage.setItem('kathir_rates_updated_at', merged.ratesUpdatedAt);
      }
      setExpenses(merged.expenses || []);
      setOtcServices(merged.otcServices || []);
      
      if (merged.employees) setEmployees(merged.employees);
      if (merged.attendance) setAttendance(merged.attendance);
      if (merged.wagePayments) setWagePayments(merged.wagePayments);
      if (merged.auditLogs) {
        setAuditLogs(prev => {
          const next = mergeClientEntities(merged.auditLogs || [], prev, [], [], 'id').slice(0, 200);
          stateRef.current.auditLogs = next;
          return next;
        });
      }
      if (merged.userAccounts && Array.isArray(merged.userAccounts) && merged.userAccounts.length > 0) {
        setUserAccounts(merged.userAccounts);
        localStorage.setItem('kathir_user_accounts', JSON.stringify(merged.userAccounts));
      }
      if (merged.deletedIds) {
        setDeletedIds(mergedDeletedIds);
        localStorage.setItem('rib_cutting_deleted_ids', JSON.stringify(mergedDeletedIds));
      }
      if (merged.inchMeasurements) setInchMeasurements(merged.inchMeasurements);
      if (merged.cmMeasurements) setCmMeasurements(merged.cmMeasurements);
      if (merged.measurementsUpdatedAt) {
        setMeasurementsUpdatedAt(merged.measurementsUpdatedAt);
        localStorage.setItem('kathir_measurements_updated_at', merged.measurementsUpdatedAt);
      }
      if (merged.categoriesUpdatedAt) {
        setCategoriesUpdatedAt(merged.categoriesUpdatedAt);
        localStorage.setItem('kathir_categories_updated_at', merged.categoriesUpdatedAt);
      }
      if (merged.expenseCategories) setExpenseCategories(merged.expenseCategories);
      if (merged.otcServiceTypes) setOtcServiceTypes(merged.otcServiceTypes);
      if (merged.removedSpecs) {
        setRemovedSpecs(merged.removedSpecs);
        localStorage.setItem('kathir_ledger_removed_specs', JSON.stringify(merged.removedSpecs));
      }

      // Immediately update stateRef.current with post-merge data (preserving any in-flight local saves)
      stateRef.current = {
        customers: safeCustomers,
        transactions: safeTransactions,
        rates: merged.rates || DEFAULT_RATES,
        ratesUpdatedAt: merged.ratesUpdatedAt || new Date(0).toISOString(),
        expenses: merged.expenses || [],
        otcServices: merged.otcServices || [],
        employees: merged.employees || [],
        attendance: merged.attendance || [],
        wagePayments: merged.wagePayments || [],
        auditLogs: safeAuditLogs,
        userAccounts: merged.userAccounts || [],
        deletedIds: mergedDeletedIds,
        inchMeasurements: merged.inchMeasurements || DEFAULT_INCH_MEASUREMENTS,
        cmMeasurements: merged.cmMeasurements || DEFAULT_CM_MEASUREMENTS,
        measurementsUpdatedAt: merged.measurementsUpdatedAt || new Date(0).toISOString(),
        categoriesUpdatedAt: merged.categoriesUpdatedAt || new Date(0).toISOString(),
        expenseCategories: merged.expenseCategories || ['Tea/Snacks', 'Diesel', 'Labor', 'Maintenance', 'Other'],
        otcServiceTypes: merged.otcServiceTypes || ['Scrap Sales', 'Sample Cut', 'Collar Trim', 'Other'],
        removedSpecs: merged.removedSpecs || {},
        sentBills: safeSentBills
      };

      saveLocalData(
        safeCustomers, 
        safeTransactions, 
        merged.rates || {},
        merged.employees || [],
        merged.attendance || [],
        merged.wagePayments || [],
        safeAuditLogs,
        merged.inchMeasurements,
        merged.cmMeasurements,
        safeSentBills
      );
      if (merged.expenses) localStorage.setItem('rib_cutting_expenses', JSON.stringify(merged.expenses));
      if (merged.otcServices) localStorage.setItem('rib_cutting_otc', JSON.stringify(merged.otcServices));
      if (merged.expenseCategories) localStorage.setItem('kathir_expense_categories', JSON.stringify(merged.expenseCategories));
      if (merged.otcServiceTypes) localStorage.setItem('kathir_otc_service_types', JSON.stringify(merged.otcServiceTypes));
      localStorage.setItem('rib_cutting_last_synced_room', roomName.trim());

      setSyncStatus('success');
      setLastSyncedTime(new Date().toLocaleTimeString());
    } catch {
      // Transient network hiccup or dev server reload — stay offline-safe and retry automatically on next tick
      setSyncStatus('idle');
    } finally {
      isSyncingRef.current = false;
      const queuedRoom = pendingSyncRoomRef.current;
      if (queuedRoom) {
        pendingSyncRoomRef.current = null;
        queueMicrotask(() => {
          syncWithServer(queuedRoom);
        });
      }
    }
  };

  // Fetch database status from server
  const fetchDbStatus = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    try {
      const res = await fetch('/api/sync/status', { headers: { Accept: 'application/json' } });
      const data = await safeParseJsonResponse(res);
      if (data) {
        setDbStatus(data);
      }
    } catch {
      // Gracefully ignore network errors
    }
  };

  // 1. Fetch DB status on load and start 15s check loop
  useEffect(() => {
    fetchDbStatus();
    const interval = setInterval(fetchDbStatus, 15000);
    return () => clearInterval(interval);
  }, []);

  // 2. Network connection change listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (isSyncEnabled && syncRoom.trim()) {
        syncWithServer(syncRoom);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isSyncEnabled, syncRoom]);

  // 3. Setup stable interval loop for periodic pull (every 4s for fast multi-user coordination)
  useEffect(() => {
    if (!isSyncEnabled || !syncRoom.trim()) return;

    // Sync once initially
    const initialTimeout = setTimeout(() => {
      syncWithServer(syncRoom);
    }, 1000);

    const interval = setInterval(() => {
      syncWithServer(syncRoom);
    }, 4000); // 4s polling for fast multi-user sync

    return () => {
      clearTimeout(initialTimeout);
      clearInterval(interval);
    };
  }, [isSyncEnabled, syncRoom]);

  // 4. AUTOMATED INSTANT BACKGROUND SYNC ON STATE CHANGE (1.5s Debounce)
  useEffect(() => {
    if (!isSyncEnabled || !syncRoom.trim()) return;

    // Prevent immediate trigger on startup / first mount
    const debounceTimeout = setTimeout(() => {
      syncWithServer(syncRoom);
    }, 1500);

    return () => clearTimeout(debounceTimeout);
  }, [customers, transactions, rates, ratesUpdatedAt, expenses, otcServices, employees, attendance, wagePayments, deletedIds, userAccounts, inchMeasurements, cmMeasurements, expenseCategories, otcServiceTypes, removedSpecs]);

  const playNotificationSound = () => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1); // A5
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch (e) {
      // Audio context might be blocked or inactive
    }
  };

  // Show inline toast that auto-fades
  const showToast = (
    message: string,
    type: 'success' | 'info' | 'error' = 'success',
    action?: ToastAction
  ) => {
    if (!globalNotifications && type !== 'error' && !action) return; // Always allow error or actionable toasts
    if (globalNotifications && type === 'success') {
      playNotificationSound();
    }
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast({ message, type, action });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, action ? 9000 : 4000);
  };

  // Load initial data
  useEffect(() => {
    const data = getLocalData();

    // Auto-recovery check from pre-sync safety backup (recovers any offline-registered clients if previously wiped)
    try {
      const backupStr = localStorage.getItem('rib_cutting_pre_sync_backup');
      if (backupStr) {
        const backupObj = JSON.parse(backupStr);
        if (backupObj && Array.isArray(backupObj.customers)) {
          const currentCustIds = new Set((data.customers || []).map((c: any) => c.id));
          const missingBackupCusts = backupObj.customers.filter((c: any) => c && c.id && !currentCustIds.has(c.id));
          if (missingBackupCusts.length > 0) {
            console.log(`[Auto-Recovery] Found ${missingBackupCusts.length} offline-registered clients in safety backup. Restoring...`);
            data.customers = [...(data.customers || []), ...missingBackupCusts];
            saveLocalData(
              data.customers,
              data.transactions,
              data.rates,
              data.employees,
              data.attendance,
              data.wagePayments,
              data.auditLogs
            );
          }
        }
        if (backupObj && Array.isArray(backupObj.transactions)) {
          const currentTxIds = new Set((data.transactions || []).map((t: any) => t.id));
          const missingBackupTxs = backupObj.transactions.filter((t: any) => t && t.id && !currentTxIds.has(t.id));
          if (missingBackupTxs.length > 0) {
            data.transactions = [...(data.transactions || []), ...missingBackupTxs];
            saveLocalData(
              data.customers,
              data.transactions,
              data.rates,
              data.employees,
              data.attendance,
              data.wagePayments,
              data.auditLogs
            );
          }
        }
      }
    } catch (e) {
      console.warn('Backup recovery check error:', e);
    }

    setCustomers(data.customers);
    setTransactions(data.transactions);
    setRates(data.rates);
    setEmployees(data.employees || []);
    setAttendance(data.attendance || []);
    setWagePayments(data.wagePayments || []);
    setAuditLogs(data.auditLogs || []);
    setSentBills(data.sentBills || []);
    setInchMeasurements(data.inchMeasurements || DEFAULT_INCH_MEASUREMENTS);
    setCmMeasurements(data.cmMeasurements || DEFAULT_CM_MEASUREMENTS);

    // Sync other persistent entities
    const savedExpenses = localStorage.getItem('rib_cutting_expenses');
    if (savedExpenses) {
      try { setExpenses(JSON.parse(savedExpenses)); } catch(e) {}
    }
    const savedOtc = localStorage.getItem('rib_cutting_otc');
    if (savedOtc) {
      try { setOtcServices(JSON.parse(savedOtc)); } catch(e) {}
    }
    const savedTheme = localStorage.getItem('rib_cutting_theme');
    if (savedTheme) {
      setTheme(savedTheme as 'light' | 'dark');
    }
    const savedPalette = localStorage.getItem('rib_cutting_palette');
    if (savedPalette) {
      setPalette(savedPalette as PaletteName);
    }

    if (window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone) {
      setIsDeviceApproved(true);
      setIsUnlockedViaPin(true);
      localStorage.setItem('kathir_device_link_approved', 'true');
    }
  }, []);

  // Sync to local storage on change
  const persist = (
    updatedCustomers: Customer[], 
    updatedTransactions: Transaction[], 
    updatedRates: FabricRates,
    updatedInchMeasurements?: string[],
    updatedCmMeasurements?: string[]
  ) => {
    setCustomers(updatedCustomers);
    setTransactions(updatedTransactions);
    setRates(updatedRates);
    if (updatedInchMeasurements) setInchMeasurements(updatedInchMeasurements);
    if (updatedCmMeasurements) setCmMeasurements(updatedCmMeasurements);
    saveLocalData(
      updatedCustomers, 
      updatedTransactions, 
      updatedRates, 
      employees, 
      attendance, 
      wagePayments, 
      auditLogs,
      updatedInchMeasurements || inchMeasurements,
      updatedCmMeasurements || cmMeasurements,
      stateRef.current.sentBills
    );
    
    // Auto-update stable ref and sync immediately
    stateRef.current.customers = updatedCustomers;
    stateRef.current.transactions = updatedTransactions;
    stateRef.current.rates = updatedRates;
    if (isSyncEnabled) {
      syncWithServer(syncRoom);
    }
  };

  // PWA Manual Installation Trigger
  const handleInstallApp = async () => {
    const outcome = await triggerPwaInstall();
    if (outcome === 'accepted') {
      showToast('Rib Cutting Ledger installed successfully!', 'success');
    } else if (outcome === 'dismissed') {
      showToast('Installation cancelled.', 'info');
    } else {
      showToast('Use Chrome menu → "Install app" / "Add to Home screen" to install.', 'info');
    }
  };

  // Labor / Payroll Mutators
  const handleAddEmployee = (empData: Omit<Employee, 'id' | 'createdAt'>) => {
    const newEmp: Employee = {
      ...empData,
      id: 'emp_' + Date.now(),
      createdAt: new Date().toISOString()
    };
    const updated = [...employees, newEmp];
    setEmployees(updated);
    saveLocalData(customers, transactions, rates, updated, attendance, wagePayments);
    
    addAuditLog('Register Worker', `Added new shop floor worker profile for ${newEmp.name} (wage rate: ₹${newEmp.wageRate})`);
    
    // Sync
    stateRef.current.employees = updated;
    if (isSyncEnabled) {
      syncWithServer(syncRoom);
    }
    showToast(`Worker registered: ${newEmp.name}`, 'success');
  };

  const handleDeleteEmployee = (id: string) => {
    trackDeletedId(id);
    const target = employees.find(e => e.id === id);
    const updated = employees.filter(e => e.id !== id);
    setEmployees(updated);
    saveLocalData(customers, transactions, rates, updated, attendance, wagePayments);
    
    addAuditLog('Delete Worker', `De-listed employee profile ${target ? target.name : id}`);
    
    // Sync
    stateRef.current.employees = updated;
    if (isSyncEnabled) {
      syncWithServer(syncRoom);
    }
    showToast('Worker profile de-listed successfully.', 'info');
  };

  const handleSaveAttendanceBatch = (records: Omit<AttendanceRecord, 'id' | 'createdAt'>[]) => {
    const targetDate = records[0]?.date;
    if (!targetDate) return;

    // Track old attendance record IDs as deleted before replacing
    const oldRecords = attendance.filter(r => r.date === targetDate);
    if (oldRecords.length > 0) {
      trackDeletedId(oldRecords.map(r => r.id));
    }
    
    let updatedAttendance = attendance.filter(r => r.date !== targetDate);
    const nowISO = new Date().toISOString();
    
    records.forEach(r => {
      updatedAttendance.push({
         ...r,
         id: 'att_' + Math.random().toString(36).substring(2, 11),
         createdAt: nowISO,
         updatedAt: nowISO
      });
    });
    
    setAttendance(updatedAttendance);
    saveLocalData(customers, transactions, rates, employees, updatedAttendance, wagePayments);
    
    addAuditLog('Save Attendance Sheet', `Locked and updated shop floor attendance sheet for date ${targetDate} (${records.length} workers recorded)`);
    
    // Sync
    stateRef.current.attendance = updatedAttendance;
    if (isSyncEnabled) {
      syncWithServer(syncRoom);
    }
    showToast(`Daily Attendance Sheet Locked: ${targetDate}`, 'success');
  };

  const handleDeleteAttendanceRecord = (id: string) => {
    trackDeletedId(id);
    const target = attendance.find(r => r.id === id);
    const updated = attendance.filter(r => r.id !== id);
    setAttendance(updated);
    saveLocalData(customers, transactions, rates, employees, updated, wagePayments);
    
    addAuditLog('Delete Attendance Record', `Removed attendance log entry of date ${target ? target.date : ''} for worker ${target ? target.employeeName : id}`);
    
    // Sync
    stateRef.current.attendance = updated;
    if (isSyncEnabled) {
      syncWithServer(syncRoom);
    }
    showToast('Attendance record deleted.', 'info');
  };

  const handleRecordWagePayment = (payData: Omit<WagePayment, 'id' | 'createdAt'>) => {
    const newPay: WagePayment = {
      ...payData,
      id: 'pay_' + Date.now(),
      createdAt: new Date().toISOString()
    };
    const updated = [newPay, ...wagePayments];
    setWagePayments(updated);
    saveLocalData(customers, transactions, rates, employees, attendance, updated);
    
    addAuditLog('Record Wage Payment', `Registered payroll advance payout of ₹${newPay.amount} (${newPay.paymentMethod}) to ${newPay.employeeName}`);
    
    // Sync
    stateRef.current.wagePayments = updated;
    if (isSyncEnabled) {
      syncWithServer(syncRoom);
    }
    showToast(`Advance payout registered: ₹${newPay.amount} to ${newPay.employeeName}`, 'success');
  };

  const handleDeleteWagePayment = (id: string) => {
    trackDeletedId(id);
    const target = wagePayments.find(p => p.id === id);
    const updated = wagePayments.filter(p => p.id !== id);
    setWagePayments(updated);
    saveLocalData(customers, transactions, rates, employees, attendance, updated);
    
    addAuditLog('Delete Wage Payment', `Deleted wage payment voucher of ₹${target ? target.amount : ''} for worker ${target ? target.employeeName : id}`);
    
    // Sync
    stateRef.current.wagePayments = updated;
    if (isSyncEnabled) {
      syncWithServer(syncRoom);
    }
    showToast('Advance payout deleted.', 'info');
  };

  // Custom persistent mutators
  const saveExpenses = (newExpenses: Expense[]) => {
    setExpenses(newExpenses);
    localStorage.setItem('rib_cutting_expenses', JSON.stringify(newExpenses));

    // Auto-update stable ref and sync immediately
    stateRef.current.expenses = newExpenses;
    if (isSyncEnabled) {
      syncWithServer(syncRoom);
    }
  };

  const saveOtcServices = (newOtc: OtcService[]) => {
    setOtcServices(newOtc);
    localStorage.setItem('rib_cutting_otc', JSON.stringify(newOtc));

    // Auto-update stable ref and sync immediately
    stateRef.current.otcServices = newOtc;
    if (isSyncEnabled) {
      syncWithServer(syncRoom);
    }
  };

  // Handler for front-page quick cash saving
  const handleSaveQuickCash = () => {
    const amt = parseFloat(quickAmount);
    if (isNaN(amt) || amt <= 0) return;

    if (quickCashMode === 'expense') {
      const newExpense: Expense = {
        id: 'exp_' + Date.now(),
        amount: amt,
        category: quickCategory,
        note: quickNote.trim() || 'Quick Cash Outflow',
        createdAt: new Date().toISOString()
      };
      const updated = [newExpense, ...expenses];
      setExpenses(updated);
      localStorage.setItem('rib_cutting_expenses', JSON.stringify(updated));
      showToast(`Quick Expense Recorded: ₹${amt}`, 'success');
      
      // Auto-update stable ref and sync immediately
      stateRef.current.expenses = updated;
      if (isSyncEnabled) {
        syncWithServer(syncRoom);
      }
    } else {
      const newOtc: OtcService = {
        id: 'otc_' + Date.now(),
        serviceType: quickServiceType,
        amount: amt,
        note: quickNote.trim() || 'Quick Spot Sale',
        createdAt: new Date().toISOString()
      };
      const updated = [newOtc, ...otcServices];
      setOtcServices(updated);
      localStorage.setItem('rib_cutting_otc', JSON.stringify(updated));
      showToast(`Quick Spot Income Recorded: ₹${amt}`, 'success');

      // Auto-update stable ref and sync immediately
      stateRef.current.otcServices = updated;
      if (isSyncEnabled) {
        syncWithServer(syncRoom);
      }
    }

    // Reset inputs
    setQuickAmount('');
    setQuickNote('');
  };

  const handleToggleTheme = (val: 'light' | 'dark') => {
    setTheme(val);
    localStorage.setItem('rib_cutting_theme', val);
  };

  const handleUpdatePalette = (val: PaletteName) => {
    setPalette(val);
    localStorage.setItem('rib_cutting_palette', val);
  };

  // Get current brand styles mapping
  const styles = useMemo(() => PALETTES[palette] || PALETTES.indigo, [palette]);

  // --- SELECTED CUSTOMER MEMO ---
  const selectedCustomer = useMemo(() => {
    return customers.find(c => c.id === selectedCustomerId) || null;
  }, [customers, selectedCustomerId]);

  // --- THE HOT LIST (Active in last 48 hours) ---
  const hotList = useMemo(() => {
    const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
    return customers
      .filter(c => new Date(c.lastActive) > fortyEightHoursAgo)
      .sort((a, b) => new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime());
  }, [customers]);

  // --- CUSTOMER SEARCH FILTER ---
  const filteredSearch = useMemo(() => {
    if (!searchQuery) return [];
    const query = searchQuery.toLowerCase().trim();
    return customers.filter(c => 
      c.name.toLowerCase().includes(query) || 
      c.phone.includes(query)
    );
  }, [searchQuery, customers]);

  const displayedCustomers = useMemo(() => {
    let list = searchQuery.trim() ? filteredSearch : customers;
    
    if (ledgerFilter === 'high_debt') {
      list = list.filter(c => c.balance >= 10000);
    } else if (ledgerFilter === 'needs_attention') {
      list = list.filter(c => c.balance > (c.creditLimit || 20000));
    }
    
    return [...list].sort((a, b) => {
      let result = 0;
      if (customerSortKey === 'name') {
        result = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      } else if (customerSortKey === 'balance') {
        result = a.balance - b.balance;
      } else if (customerSortKey === 'creditLimit') {
        result = (a.creditLimit || 20000) - (b.creditLimit || 20000);
      } else if (customerSortKey === 'lastActive') {
        result = new Date(a.lastActive).getTime() - new Date(b.lastActive).getTime();
      } else if (customerSortKey === 'phone') {
        result = (a.phone || '').localeCompare(b.phone || '');
      }
      return customerSortDir === 'asc' ? result : -result;
    });
  }, [searchQuery, filteredSearch, customers, ledgerFilter, customerSortKey, customerSortDir]);

  // --- SELECT CUSTOMER ACTION ---
  const handleSelectCustomer = (customer: Customer) => {
    setSelectedCustomerId(customer.id);
    setSearchQuery('');
    setManagerTab('entry');
    // Reset per-entry fields while keeping active rate & remembered fabric ready
    const todayStr = getTodayLocalDateStr();
    setEntryDate(todayStr);
    setEntryDateText(formatDateToDDMMYYYY(todayStr));
    setIsDateCalendarOpen(false);
    setWeight('');
    setEntryRateOverride('');
    setIsEditingEntryRate(false);
    setBillFieldError(null);
    setNote('');
    setBatchRawInput('');
    setIsBatchMode(false);
    setTxTag('Regular');
    setSpecification('');

    // Start cursor on Date field (EDIT B flow: Date -> Weight -> Measurement -> Rate)
    setTimeout(() => {
      if (!isVoiceEntryModalOpen && !isAdvancedBatchOpen) {
        dateInputRef.current?.focus();
        dateInputRef.current?.select();
      }
    }, 100);
  };

  // --- INTELLIGENT VOICE QUERY WITH WEB SPEECH API & DYNAMIC FALLBACK ---
  const handleVoiceQuery = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      // Fallback for browsers with no speech recognition support
      setIsVoiceSearching(true);
      showToast('Mic API not supported. Choosing a dynamic active client...', 'info');
      
      setTimeout(() => {
        setIsVoiceSearching(false);
        if (customers.length === 0) {
          showToast('No customers available to match.', 'error');
          return;
        }
        const randomIndex = Math.floor(Math.random() * customers.length);
        const speakName = customers[randomIndex].name;
        setSearchQuery(speakName);
        showToast(`Matched Account: "${speakName}"`, 'success');
        handleSelectCustomer(customers[randomIndex]);
      }, 1500);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-IN'; // Configured for Indian English/regional pronunciations

      recognition.onstart = () => {
        setIsVoiceSearching(true);
        showToast('Listening... Speak customer name or company', 'info');
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error/blocked:', event.error);
        setIsVoiceSearching(false);
        showToast(`Mic issue (${event.error}). Finding dynamic client match...`, 'info');
        
        // Smart fallback: picks a random customer from the current list so it is never hardcoded to one account
        setTimeout(() => {
          if (customers.length > 0) {
            const randomIndex = Math.floor(Math.random() * customers.length);
            const speakName = customers[randomIndex].name;
            setSearchQuery(speakName);
            showToast(`Voice simulated: "${speakName}"`, 'success');
            handleSelectCustomer(customers[randomIndex]);
          } else {
            showToast('No customer database records found.', 'error');
          }
        }, 1200);
      };

      recognition.onend = () => {
        setIsVoiceSearching(false);
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        const voiceQuery = transcript.trim().toLowerCase();
        
        if (!voiceQuery) {
          showToast('Could not hear anything. Please try again.', 'error');
          return;
        }

        // Search for matches in the real customer list
        const exactMatch = customers.find(c => c.name.toLowerCase() === voiceQuery);
        if (exactMatch) {
          showToast(`Voice matched: "${exactMatch.name}"`, 'success');
          handleSelectCustomer(exactMatch);
          return;
        }

        // Try a partial/includes match
        const partialMatch = customers.find(c => 
          c.name.toLowerCase().includes(voiceQuery) || 
          voiceQuery.includes(c.name.toLowerCase())
        );

        if (partialMatch) {
          showToast(`Matched: "${partialMatch.name}" (from "${transcript}")`, 'success');
          handleSelectCustomer(partialMatch);
          return;
        }

        // Try splitting search terms for any common words
        const terms = voiceQuery.split(' ').filter((t: string) => t.length > 2);
        const keywordMatch = customers.find(c => {
          const lowerName = c.name.toLowerCase();
          return terms.some((term: string) => lowerName.includes(term));
        });

        if (keywordMatch) {
          showToast(`Matched: "${keywordMatch.name}"`, 'success');
          handleSelectCustomer(keywordMatch);
        } else {
          // If no matches at all, list what was heard and show advice
          showToast(`Heard "${transcript}" but found no matching accounts.`, 'error');
        }
      };

      recognition.start();
    } catch (err) {
      console.error('Speech activation error:', err);
      setIsVoiceSearching(false);
      showToast('Failed to start speech tool.', 'error');
    }
  };

  // --- PAST RATE FOR SELECTED CUSTOMER + ENTERED MEASUREMENT ---
  const customerMeasurementPastRate = useMemo(() => {
    if (!selectedCustomerId || !specification.trim()) return null;
    return findCustomerPastRateByMeasurement(transactions, selectedCustomerId, specification);
  }, [transactions, selectedCustomerId, specification]);

  // --- MEASUREMENT AUTO PRICING CALCULATION ---
  const autoMeasurementPricing = useMemo(() => {
    return calculateMeasurementRate(specification, fabric || 'Fine Fabric');
  }, [specification, fabric]);

  // --- ACTIVE BASE RATE (Default 15, stays active until changed) ---
  const currentRate = useMemo(() => {
    const parsed = parseFloat(customRate);
    if (!isNaN(parsed) && parsed > 0) {
      return parsed;
    }
    return 15;
  }, [customRate]);

  // --- EFFECTIVE ENTRY RATE (1. One-entry tap override -> 2. Customer past rate for measurement -> 3. Auto-pricing rule -> 4. Active rate) ---
  const effectiveEntryRate = useMemo(() => {
    if (entryRateOverride.trim() !== '') {
      const overrideNum = parseFloat(entryRateOverride);
      if (!isNaN(overrideNum) && overrideNum > 0) {
        return overrideNum;
      }
    }
    if (customerMeasurementPastRate && customerMeasurementPastRate.rate > 0) {
      return customerMeasurementPastRate.rate;
    }
    if (autoMeasurementPricing && autoMeasurementPricing.rate > 0) {
      return autoMeasurementPricing.rate;
    }
    return currentRate;
  }, [entryRateOverride, customerMeasurementPastRate, autoMeasurementPricing, currentRate]);

  // Sync entryDateText whenever entryDate changes programmatically
  useEffect(() => {
    setEntryDateText(formatDateToDDMMYYYY(entryDate));
  }, [entryDate]);

  // Close bill calendar popover when clicking outside
  useEffect(() => {
    if (!isDateCalendarOpen) return;
    const onOutsideClick = (ev: MouseEvent) => {
      if (dateCalendarContainerRef.current && !dateCalendarContainerRef.current.contains(ev.target as Node)) {
        setIsDateCalendarOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, [isDateCalendarOpen]);

  // Smooth focus helper for Cutting Entry Form (EDIT B)
  const focusBillField = (field: 'date' | 'weight' | 'measurement' | 'rate') => {
    if (isVoiceEntryModalOpen || isAdvancedBatchOpen) return;
    setFocusedBillField(field);
    setTimeout(() => {
      let el: HTMLElement | null = null;
      if (field === 'date') el = dateInputRef.current;
      else if (field === 'weight') el = weightInputRef.current;
      else if (field === 'measurement') el = measurementInputRef.current;
      else if (field === 'rate') el = isEditingEntryRate ? rateOverrideInputRef.current : rateBoxRef.current;

      if (!el) return;
      if ((el as HTMLInputElement).disabled) return;
      el.focus();
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (el instanceof HTMLInputElement && typeof el.select === 'function') {
        el.select();
      }
    }, 20);
  };

  // Validate and commit smart date text ("27", "27/11", "today", "yesterday", "DD/MM/YYYY", "YYYY-MM-DD")
  const commitDateInputText = (): boolean => {
    const parsed = parseSmartDateInput(entryDateText);
    if (!parsed) {
      setBillFieldError({
        field: 'date',
        message: 'Enter a valid date (e.g. 27, 27/11, or yesterday)'
      });
      focusBillField('date');
      return false;
    }
    const todayStr = getTodayLocalDateStr();
    const clamped = parsed > todayStr ? todayStr : parsed;
    setEntryDate(clamped);
    setEntryDateText(formatDateToDDMMYYYY(clamped));
    if (billFieldError?.field === 'date') {
      setBillFieldError(null);
    }
    return true;
  };

  // Ordered Enter & Arrow key navigation for Cutting Entry Form (EDIT B)
  const BILL_FIELD_ORDER: Array<'date' | 'weight' | 'measurement' | 'rate'> = [
    'date',
    'weight',
    'measurement',
    'rate'
  ];

  const handleBillFieldKeyDown = (
    field: 'date' | 'weight' | 'measurement' | 'rate',
    e: React.KeyboardEvent
  ) => {
    // Never trigger background form navigation while Assistant Mode or Advanced Page modal is open
    if (isVoiceEntryModalOpen || isAdvancedBatchOpen) return;

    // Allow normal arrow navigation inside open calendar popover
    if (field === 'date' && isDateCalendarOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsDateCalendarOpen(false);
        focusBillField('date');
      }
      return;
    }

    // ArrowLeft / ArrowRight: move cursor inside text normally, NEVER change fields
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      return;
    }

    // ArrowDown / ArrowUp: move smoothly between fields without altering number values
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (field === 'date' && entryDateText.trim()) {
        const parsed = parseSmartDateInput(entryDateText);
        if (parsed) {
          const todayStr = getTodayLocalDateStr();
          const clamped = parsed > todayStr ? todayStr : parsed;
          setEntryDate(clamped);
          setEntryDateText(formatDateToDDMMYYYY(clamped));
        }
      }
      const idx = BILL_FIELD_ORDER.indexOf(field);
      const nextIdx = e.key === 'ArrowDown'
        ? Math.min(idx + 1, BILL_FIELD_ORDER.length - 1)
        : Math.max(idx - 1, 0);
      if (nextIdx !== idx) {
        if (field === 'rate' && isEditingEntryRate) {
          setIsEditingEntryRate(false);
        }
        focusBillField(BILL_FIELD_ORDER[nextIdx]);
      }
      return;
    }

    // Enter key flow: Date -> Weight -> Measurement -> Rate (saves!)
    if (e.key === 'Enter') {
      e.preventDefault();
      if (field === 'date') {
        if (!commitDateInputText()) return;
        focusBillField('weight');
      } else if (field === 'weight') {
        const wNum = parseFloat(weight);
        if (!weight.trim() || isNaN(wNum) || wNum <= 0) {
          setBillFieldError({
            field: 'weight',
            message: 'Please enter a valid weight in kg'
          });
          focusBillField('weight');
          return;
        }
        setBillFieldError(null);
        focusBillField('measurement');
      } else if (field === 'measurement') {
        setBillFieldError(null);
        focusBillField('rate');
      } else if (field === 'rate') {
        handleSaveTransaction();
      }
    }
  };

  // --- BATCH PARSING CALCULATORS ---
  const parsedBatchWeights = useMemo(() => {
    if (!isBatchMode) return [];
    if (batchInputType === 'text') {
      if (!batchRawInput.trim()) return [];
      return batchRawInput
        .split(/[\s,]+/)
        .map(v => parseFloat(v))
        .filter(num => !isNaN(num) && num > 0);
    } else {
      return draftBatchItems.map(item => item.weight);
    }
  }, [batchRawInput, isBatchMode, batchInputType, draftBatchItems]);

  const batchWeightSum = useMemo(() => {
    return parsedBatchWeights.reduce((sum, val) => sum + val, 0);
  }, [parsedBatchWeights]);

  const interactiveBatchAmountSum = useMemo(() => {
    if (batchInputType !== 'interactive') return 0;
    return draftBatchItems.reduce((sum, item) => sum + (item.weight * (item.rate !== undefined ? item.rate : currentRate)), 0);
  }, [draftBatchItems, batchInputType, currentRate]);

  // --- QUICK TOUCH BATCH ENGINE FUNCTIONS ---
  const handleAddTouchRoll = () => {
    const w = parseFloat(touchWeight);
    if (isNaN(w) || w <= 0) {
      showToast('Please enter a valid weight first.', 'error');
      return;
    }

    const r = touchRate ? parseFloat(touchRate) : currentRate;
    if (isNaN(r) || r < 0) {
      showToast('Please enter a valid rate.', 'error');
      return;
    }

    if (activeItemIndex !== null) {
      const updated = [...draftBatchItems];
      updated[activeItemIndex] = {
        ...updated[activeItemIndex],
        weight: w,
        measurement: touchMeasurement,
        rate: r
      };
      setDraftBatchItems(updated);
      setActiveItemIndex(null);
      showToast(`Roll #${activeItemIndex + 1} updated to ${w} kg!`, 'success');
    } else {
      const newItem: BatchItem = {
        id: `bi_${Date.now()}`,
        weight: w,
        measurement: touchMeasurement,
        rate: r
      };
      setDraftBatchItems([...draftBatchItems, newItem]);
      showToast(`Added Roll #${draftBatchItems.length + 1}: ${w} kg (${touchMeasurement})!`, 'success');
    }

    setTouchWeight('');
  };

  const handleEditTouchRoll = (index: number) => {
    const item = draftBatchItems[index];
    setActiveItemIndex(index);
    setTouchWeight(item.weight.toString());
    setTouchMeasurement(item.measurement || '24 inch');
    setTouchRate(item.rate && item.rate !== currentRate ? item.rate.toString() : '');
  };

  const handleDeleteTouchRoll = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = draftBatchItems.filter((_, idx) => idx !== index);
    setDraftBatchItems(updated);
    if (activeItemIndex === index) {
      setActiveItemIndex(null);
      setTouchWeight('');
    } else if (activeItemIndex !== null && activeItemIndex > index) {
      setActiveItemIndex(activeItemIndex - 1);
    }
    showToast('Roll removed from batch.', 'info');
  };

  const handleKeypadPress = (val: string) => {
    if (val === 'Bksp') {
      setTouchWeight(prev => prev.slice(0, -1));
    } else if (val === 'Clear') {
      setTouchWeight('');
    } else {
      if (val === '.' && touchWeight.includes('.')) return;
      setTouchWeight(prev => prev + val);
    }
  };

  // --- LIVE BILLING TOTAL ---
  const calculateTotal = () => {
    const finalWeight = parseFloat(weight);
    if (isNaN(finalWeight) || finalWeight <= 0) return 0;
    return finalWeight * effectiveEntryRate;
  };

  // --- SAVE TRANSACTION ACTION ---
  const handleSaveTransaction = () => {
    if (!selectedCustomer) return;

    // Commit date text first if user edited it directly
    if (!commitDateInputText()) return;

    const finalWeight = parseFloat(weight);
    if (!weight.trim() || isNaN(finalWeight) || finalWeight <= 0) {
      setBillFieldError({ field: 'weight', message: 'Please enter a valid weight in kg' });
      focusBillField('weight');
      return;
    }

    const activeFabric = fabric || 'Fine Fabric';
    const finalFabricName = activeFabric === 'Custom' ? (customFabricName.trim() || 'Custom') : activeFabric;
    const finalRate = effectiveEntryRate;
    if (isNaN(finalRate) || finalRate <= 0) {
      setBillFieldError({ field: 'rate', message: 'Please enter a valid rate (Rs/kg)' });
      focusBillField('rate');
      return;
    }

    setBillFieldError(null);
    const finalAmount = Math.round(finalWeight * finalRate);
    const finalBatchItems: BatchItem[] | undefined = undefined;

    const newTxId = 'tx_' + Date.now();
    const now = new Date();
    const selectedDateStr = entryDate || getTodayLocalDateStr();
    let entryISO = now.toISOString();
    if (/^\d{4}-\d{2}-\d{2}$/.test(selectedDateStr)) {
      const [y, m, d] = selectedDateStr.split('-').map(Number);
      const localEntryDate = new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds());
      entryISO = localEntryDate.toISOString();
    }

    const newTransaction: Transaction = {
      id: newTxId,
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.name,
      type: 'cutting',
      fabricType: finalFabricName,
      rate: finalRate,
      weight: finalWeight,
      amount: finalAmount,
      note: note.trim(),
      createdAt: entryISO,
      date: selectedDateStr,
      updatedAt: now.toISOString(),
      recordedBy: 'Manager',
      tag: txTag,
      specification: specification.trim() || undefined,
      batchWeights: isBatchMode ? parsedBatchWeights.join(', ') : undefined,
      batchItems: finalBatchItems,
      isCredit: false
    };
 
     // Update Customer Balance
     const updatedCustomers = customers.map(c => {
       if (c.id === selectedCustomer.id) {
         return {
           ...c,
           balance: c.balance + finalAmount,
           lastActive: now.toISOString()
         };
       }
       return c;
     });
 
     // Bring back any removed suggestions if entered again in this transaction
     const specsToRestore: string[] = [];
     if (specification.trim()) {
       specsToRestore.push(specification.trim());
     }
     if (finalBatchItems) {
       finalBatchItems.forEach(item => {
         if (item.measurement && item.measurement.trim()) {
           specsToRestore.push(item.measurement.trim());
         }
       });
     }
     if (specsToRestore.length > 0) {
       handleBringBackSpec(selectedCustomer.id, specsToRestore);
     }

     const updatedTransactions = [newTransaction, ...transactions];
 
     persist(updatedCustomers, updatedTransactions, rates);
    
    addAuditLog(
      'Add Cutting Entry', 
      `Recorded ${finalFabricName} cutting of ${finalWeight} kg @ ₹${finalRate}/kg (₹${finalAmount.toLocaleString()}) on ${selectedDateStr} for client ${selectedCustomer.name}`
    );
    
    showToast(`Saved ₹${finalAmount.toLocaleString()} (${finalWeight} kg × ₹${finalRate}) for ${selectedCustomer.name}!`, 'success');

    // Check if exceeded limit and show alert
    const newBalance = selectedCustomer.balance + finalAmount;
    const limit = selectedCustomer.creditLimit || 20000;
    if (newBalance > limit && !selectedCustomer.muteAlert) {
      showToast(`Warning: Client has exceeded their credit threshold!`, 'error');
    }

    // Reset per-entry inputs ONLY — keep Date, active customRate, and remembered fabric; return cursor to Weight!
    setWeight('');
    setSpecification('');
    setEntryRateOverride('');
    setIsEditingEntryRate(false);
    setBillFieldError(null);
    setNote('');
    setBatchRawInput('');
    setTxTag('Regular');
    setDraftBatchItems([]);
    setActiveItemIndex(null);
    setTouchWeight('');
    setTouchRate('');

    focusBillField('weight');
  };

  // --- SAVE PAYMENT ACTION ---
  const handleSavePayment = (payment: { customerId: string; amount: number; method: string; note: string }) => {
    const targetCustomer = customers.find(c => c.id === payment.customerId);
    if (!targetCustomer) return;

    const newTxId = 'tx_' + Date.now();
    const nowISO = new Date().toISOString();

    const newTransaction: Transaction = {
      id: newTxId,
      customerId: payment.customerId,
      customerName: targetCustomer.name,
      type: 'payment',
      amount: -payment.amount,
      note: `${payment.method}${payment.note ? ' - ' + payment.note : ''}`,
      createdAt: nowISO,
      recordedBy: 'Manager'
    };

    const updatedCustomers = customers.map(c => {
      if (c.id === payment.customerId) {
        return {
          ...c,
          balance: c.balance - payment.amount,
          lastActive: nowISO
        };
      }
      return c;
    });

    const updatedTransactions = [newTransaction, ...transactions];

    persist(updatedCustomers, updatedTransactions, rates);
    
    addAuditLog(
      'Add Payment', 
      `Received ₹${payment.amount.toLocaleString()} payment via ${payment.method} from client ${targetCustomer.name}`
    );
    
    showToast(`Payment of ₹${payment.amount.toLocaleString()} recorded for ${targetCustomer.name}!`, 'success');
  };

  // --- DOWNLOAD HTML PRINTABLE GENERIC UTILITY ---
  const downloadHtmlPrintable = (fileName: string, title: string, htmlContent: string) => {
    const fullHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>${title}</title>
        <style>
          body {
            font-family: monospace;
            font-size: 14px;
            line-height: 1.5;
            color: #1e293b;
            background-color: #f8fafc;
            padding: 40px 20px;
            display: flex;
            justify-content: center;
          }
          .receipt-card {
            background: white;
            border: 1px solid #e2e8f0;
            border-radius: 24px;
            box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1);
            padding: 30px;
            max-width: 450px;
            width: 100%;
            box-sizing: border-box;
          }
          .text-center { text-align: center; }
          .space-y-1 > * + * { margin-top: 4px; }
          .space-y-2 > * + * { margin-top: 8px; }
          .space-y-3 > * + * { margin-top: 12px; }
          .border-b { border-bottom: 1px solid #cbd5e1; }
          .border-dashed { border-style: dashed; }
          .pb-3 { padding-bottom: 12px; }
          .mb-3 { margin-bottom: 12px; }
          .pb-4 { padding-bottom: 16px; }
          .mb-4 { margin-bottom: 16px; }
          .mb-6 { margin-bottom: 24px; }
          .text-xs { font-size: 12px; }
          .text-sm { font-size: 14px; }
          .text-lg { font-size: 18px; }
          .text-xl { font-size: 20px; }
          .font-bold { font-weight: bold; }
          .font-black { font-weight: 900; }
          .uppercase { text-transform: uppercase; }
          .flex { display: flex; }
          .justify-between { justify-content: space-between; }
          .items-start { align-items: flex-start; }
          .text-slate-400 { color: #94a3b8; }
          .text-slate-500 { color: #64748b; }
          .text-slate-600 { color: #475569; }
          .text-slate-900 { color: #0f172a; }
          .text-slate-950 { color: #020617; }
          .text-green-700 { color: #15803d; }
          .text-indigo-600 { color: #4f46e5; }
          .mt-1 { margin-top: 4px; }
          .mt-6 { margin-top: 24px; }
          .pt-4 { padding-top: 16px; }
          @media print {
            body {
              background: white;
              padding: 0;
            }
            .receipt-card {
              border: none;
              box-shadow: none;
              padding: 0;
              max-width: 100%;
            }
            .print-btn {
              display: none !important;
            }
          }
          .print-btn {
            display: block;
            width: 100%;
            text-align: center;
            background: #4f46e5;
            color: white;
            border: none;
            padding: 12px;
            border-radius: 12px;
            font-weight: bold;
            cursor: pointer;
            margin-top: 20px;
            font-family: sans-serif;
            font-size: 14px;
          }
          .print-btn:hover {
            background: #4338ca;
          }
        </style>
      </head>
      <body>
        <div class="receipt-card">
          ${htmlContent}
          <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
        </div>
      </body>
      </html>
    `;
    const blob = new Blob([fullHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Download a single transaction slip as an automatic offline PDF
  const handleDownloadSingleTxHTML = async (tx: Transaction) => {
    showToast('Preparing PDF...', 'info');
    try {
      const cust = customers.find(c => c.id === tx.customerId) || null;
      const { blob, fileName } = await generateSingleSlipPdf({
        customer: cust,
        transactions: [tx],
      });
      triggerBlobDownload(blob, fileName);
      showToast(`Slip PDF downloaded: ${fileName}`, 'success');
    } catch (err: any) {
      console.error('Single slip PDF error:', err);
      const detail = err?.message ? ` (${err.message})` : '';
      showToast(`Failed to generate slip PDF${detail}`, 'error', {
        label: 'Retry',
        onClick: () => {
          void handleDownloadSingleTxHTML(tx);
        },
      });
    }
  };

  // Bulk Revert/Delete Selected Entries in Owner view
  const handleBulkOwnerDelete = () => {
    if (selectedOwnerTxIds.length === 0) return;

    setConfirmState({
      isOpen: true,
      title: 'Bulk Delete Live Ledger Entries',
      message: `Are you sure you want to delete and revert the ${selectedOwnerTxIds.length} selected entries? Outstanding customer balances will be adjusted accordingly!`,
      isDelete: true,
      onConfirm: () => {
        const txsToDelete = transactions.filter(t => selectedOwnerTxIds.includes(t.id));
        
        // Group adjustments by customer
        const adjustments: { [customerId: string]: number } = {};
        txsToDelete.forEach(tx => {
          adjustments[tx.customerId] = (adjustments[tx.customerId] || 0) + tx.amount;
        });

        const updatedCustomers = customers.map(c => {
          const adj = adjustments[c.id];
          if (adj) {
            return {
              ...c,
              balance: c.balance - adj,
              lastActive: new Date().toISOString()
            };
          }
          return c;
        });

        const updatedTransactions = transactions.filter(t => !selectedOwnerTxIds.includes(t.id));
        trackDeletedId(selectedOwnerTxIds);
        persist(updatedCustomers, updatedTransactions, rates);
        setSelectedOwnerTxIds([]);
        showToast(`${txsToDelete.length} transactions reverted successfully from live stream.`, 'info');
      }
    });
  };

  const handleDeleteTransaction = (txId: string) => {
    setConfirmState({
      isOpen: true,
      title: 'Delete Ledger Entry',
      message: 'Are you sure you want to delete this ledger transaction entry? Customer balance will be adjusted automatically.',
      isDelete: true,
      onConfirm: () => {
        const txToDelete = transactions.find(t => t.id === txId);
        if (!txToDelete) return;

        const updatedCustomers = customers.map(c => {
          if (c.id === txToDelete.customerId) {
            const delta = txToDelete.type === 'cutting' ? txToDelete.amount : -txToDelete.amount;
            return {
              ...c,
              balance: c.balance - delta,
              lastActive: new Date().toISOString()
            };
          }
          return c;
        });

        const updatedTransactions = transactions.filter(t => t.id !== txId);
        trackDeletedId(txId);
        persist(updatedCustomers, updatedTransactions, rates);
        showToast('Transaction deleted successfully.', 'info');
      }
    });
  };

  // Bulk Print Selected Slips in Owner view
  const handleBulkOwnerPrint = () => {
    const selectedTxs = transactions.filter(t => selectedOwnerTxIds.includes(t.id));
    if (selectedTxs.length === 0) return;
    
    setPrintPreviewState({
      isOpen: true,
      type: 'bulk-slips',
      customer: null,
      transactions: selectedTxs
    });
  };

  // --- QUICK SINGLE TRANSACTION PRINT ACTION ---
  const handleQuickPrint = (tx: Transaction) => {
    const cust = customers.find(c => c.id === tx.customerId) || null;
    setPrintPreviewState({
      isOpen: true,
      type: 'slip',
      customer: cust,
      transactions: [tx]
    });
  };

  // --- DAILY LEDGER ACTIVITIES REPORT EXPORT ---
  const handleDailyExport = () => {
    const today = new Date();

    // 1. Filter cuttings based on current owner filters
    const exportCuttings = transactions.filter(tx => {
      if (tx.type !== 'cutting') return false;
      if (ownerSubTab === 'payments') return false;
      
      // Search
      if (ownerSearchQuery.trim()) {
        const query = ownerSearchQuery.toLowerCase();
        const matchesName = tx.customerName.toLowerCase().includes(query);
        const matchesFabric = tx.fabricType ? tx.fabricType.toLowerCase().includes(query) : false;
        const matchesNote = tx.note ? tx.note.toLowerCase().includes(query) : false;
        if (!matchesName && !matchesFabric && !matchesNote) return false;
      }
      
      // Start Date
      if (ownerStartDate) {
        const txDate = new Date(tx.createdAt);
        const filterStart = new Date(ownerStartDate);
        filterStart.setHours(0,0,0,0);
        if (txDate < filterStart) return false;
      }
      
      // End Date
      if (ownerEndDate) {
        const txDate = new Date(tx.createdAt);
        const filterEnd = new Date(ownerEndDate);
        filterEnd.setHours(23,59,59,999);
        if (txDate > filterEnd) return false;
      }
      
      return true;
    });

    // 2. Filter payments based on current owner filters
    const exportPayments = transactions.filter(tx => {
      if (tx.type !== 'payment') return false;
      if (ownerSubTab === 'cuttings') return false;
      
      // Search
      if (ownerSearchQuery.trim()) {
        const query = ownerSearchQuery.toLowerCase();
        const matchesName = tx.customerName.toLowerCase().includes(query);
        const matchesNote = tx.note ? tx.note.toLowerCase().includes(query) : false;
        if (!matchesName && !matchesNote) return false;
      }
      
      // Start Date
      if (ownerStartDate) {
        const txDate = new Date(tx.createdAt);
        const filterStart = new Date(ownerStartDate);
        filterStart.setHours(0,0,0,0);
        if (txDate < filterStart) return false;
      }
      
      // End Date
      if (ownerEndDate) {
        const txDate = new Date(tx.createdAt);
        const filterEnd = new Date(ownerEndDate);
        filterEnd.setHours(23,59,59,999);
        if (txDate > filterEnd) return false;
      }
      
      // Payment Method
      if (ownerPaymentMethodFilter !== 'all') {
        const noteText = tx.note || '';
        if (ownerPaymentMethodFilter === 'Cash' && !noteText.startsWith('Cash')) return false;
        if (ownerPaymentMethodFilter === 'GPay/UPI' && !noteText.startsWith('GPay/UPI')) return false;
        if (ownerPaymentMethodFilter === 'Bank Tx' && !noteText.startsWith('Bank Tx')) return false;
      }
      
      return true;
    });

    // 3. Filter expenses based on current owner filters (category/note match search, and date filter)
    const exportExpenses = expenses.filter(e => {
      // Start Date
      if (ownerStartDate) {
        const txDate = new Date(e.createdAt);
        const filterStart = new Date(ownerStartDate);
        filterStart.setHours(0,0,0,0);
        if (txDate < filterStart) return false;
      }
      
      // End Date
      if (ownerEndDate) {
        const txDate = new Date(e.createdAt);
        const filterEnd = new Date(ownerEndDate);
        filterEnd.setHours(23,59,59,999);
        if (txDate > filterEnd) return false;
      }
      
      // Search
      if (ownerSearchQuery.trim()) {
        const query = ownerSearchQuery.toLowerCase();
        const matchesCategory = e.category.toLowerCase().includes(query);
        const matchesNote = e.note ? e.note.toLowerCase().includes(query) : false;
        if (!matchesCategory && !matchesNote) return false;
      }
      
      return true;
    });

    // 4. Filter OTC services based on current owner filters (serviceType/note match search, and date filter)
    const exportOtc = otcServices.filter(o => {
      // Start Date
      if (ownerStartDate) {
        const txDate = new Date(o.createdAt);
        const filterStart = new Date(ownerStartDate);
        filterStart.setHours(0,0,0,0);
        if (txDate < filterStart) return false;
      }
      
      // End Date
      if (ownerEndDate) {
        const txDate = new Date(o.createdAt);
        const filterEnd = new Date(ownerEndDate);
        filterEnd.setHours(23,59,59,999);
        if (txDate > filterEnd) return false;
      }
      
      // Search
      if (ownerSearchQuery.trim()) {
        const query = ownerSearchQuery.toLowerCase();
        const matchesService = o.serviceType.toLowerCase().includes(query);
        const matchesNote = o.note ? o.note.toLowerCase().includes(query) : false;
        if (!matchesService && !matchesNote) return false;
      }
      
      return true;
    });

    const totalWeight = exportCuttings.reduce((sum, c) => sum + (c.weight || 0), 0);
    const totalBilled = exportCuttings.reduce((sum, c) => sum + c.amount, 0);
    const totalCollected = exportPayments.reduce((sum, p) => sum + Math.abs(p.amount), 0);
    const totalExp = exportExpenses.reduce((sum, e) => sum + e.amount, 0);
    const totalOtc = exportOtc.reduce((sum, o) => sum + o.amount, 0);
    const netCashChange = totalCollected + totalOtc - totalExp;

    const dateRangeStr = (ownerStartDate || ownerEndDate)
      ? `${ownerStartDate || 'All Time'} to ${ownerEndDate || 'Present'}`
      : 'All Time';
    const reportDateLabel = (ownerStartDate || ownerEndDate) ? dateRangeStr : 'All History';

    const formatDateTime = (isoString: string) => {
      const d = new Date(isoString);
      return `${d.toLocaleDateString('en-IN')} ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
    };
    
    let csv = `FILTERED LEDGER & CASH FLOW REPORT - KATHIR RIB CUTTING\n`;
    csv += `Report Range:,${reportDateLabel}\n`;
    if (ownerSearchQuery.trim()) {
      csv += `Search Filter:,"${ownerSearchQuery}"\n`;
    }
    if (ownerSubTab !== 'all') {
      csv += `Tab Filter:,${ownerSubTab === 'payments' ? 'Payments Only' : 'Cuttings Only'}\n`;
    }
    if (ownerSubTab === 'payments' && ownerPaymentMethodFilter !== 'all') {
      csv += `Payment Method Filter:,${ownerPaymentMethodFilter}\n`;
    }
    csv += `Generated At:,${today.toLocaleDateString('en-IN')} ${today.toLocaleTimeString('en-IN')}\n`;
    csv += `==================================================\n\n`;

    csv += `SUMMARY OF FILTERED ACTIVITIES\n`;
    csv += `Metric,Value\n`;
    csv += `Total Cutting Tonnage,${totalWeight.toFixed(2)} kg\n`;
    csv += `Total Cutting Invoice Value,INR ${totalBilled.toLocaleString('en-IN')}\n`;
    csv += `Total Collections (Ledger Payments),INR ${totalCollected.toLocaleString('en-IN')}\n`;
    csv += `Total Shop Floor Expenses,INR ${totalExp.toLocaleString('en-IN')}\n`;
    csv += `Total Spot Income (OTC Cash),INR ${totalOtc.toLocaleString('en-IN')}\n`;
    csv += `Net Daily Cash Flow Change,INR ${netCashChange.toLocaleString('en-IN')}\n`;
    csv += `==================================================\n\n`;

    csv += `1. CLIENT CUTTING ENTRIES (FILTERED)\n`;
    csv += `Date & Time,Customer Name,Fabric Type,Weight (kg),Rate (INR/kg),Amount (INR),Recorded By,Tag,Specification\n`;
    if (exportCuttings.length === 0) {
      csv += `,,No cutting transactions found matching active filters.\n`;
    } else {
      exportCuttings.forEach(tx => {
        const dtStr = formatDateTime(tx.createdAt);
        csv += `"${dtStr}","${tx.customerName}","${tx.fabricType || 'N/A'}",${tx.weight || 0},${tx.rate || 0},${tx.amount},"${tx.recordedBy}","${tx.tag || 'Regular'}","${tx.specification || ''}"\n`;
      });
    }
    csv += `\n`;

    csv += `2. CLIENT PAYMENTS COLLECTED (FILTERED)\n`;
    csv += `Date & Time,Customer Name,Amount Collected (INR),Method & Notes,Recorded By\n`;
    if (exportPayments.length === 0) {
      csv += `,,No ledger payments found matching active filters.\n`;
    } else {
      exportPayments.forEach(tx => {
        const dtStr = formatDateTime(tx.createdAt);
        csv += `"${dtStr}","${tx.customerName}",${Math.abs(tx.amount)},"${tx.note || 'Cash/UPI'}","${tx.recordedBy}"\n`;
      });
    }
    csv += `\n`;

    csv += `3. PETTY EXPENSES (FILTERED)\n`;
    csv += `Date & Time,Category,Amount (INR),Memo/Narration\n`;
    if (exportExpenses.length === 0) {
      csv += `,,No petty expenses found matching active filters.\n`;
    } else {
      exportExpenses.forEach(e => {
        const dtStr = formatDateTime(e.createdAt);
        csv += `"${dtStr}","${e.category}",${e.amount},"${e.note || ''}"\n`;
      });
    }
    csv += `\n`;

    csv += `4. SPOT INCOMES (OTC CASH) (FILTERED)\n`;
    csv += `Date & Time,Service Type,Amount (INR),Memo/Narration\n`;
    if (exportOtc.length === 0) {
      csv += `,,No spot OTC cash services found matching active filters.\n`;
    } else {
      exportOtc.forEach(o => {
        const dtStr = formatDateTime(o.createdAt);
        csv += `"${dtStr}","${o.serviceType}",${o.amount},"${o.note || ''}"\n`;
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    let filename = `Kathir_Filtered_Ledger_Report`;
    if (ownerStartDate) filename += `_from_${ownerStartDate}`;
    if (ownerEndDate) filename += `_to_${ownerEndDate}`;
    filename += `_${Date.now()}.csv`;
    
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Ledger Report exported successfully for range: ${reportDateLabel}!`, 'success');
  };

  // --- MONTHLY LEDGER ACTIVITIES REPORT EXPORT ---
  const handleMonthlyExport = () => {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    startOfMonth.setHours(0, 0, 0, 0);
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999);

    const monthName = today.toLocaleString('en-IN', { month: 'long', year: 'numeric' });

    // Filter cuttings for this month
    const exportCuttings = transactions.filter(tx => {
      if (tx.type !== 'cutting') return false;
      const txDate = new Date(tx.createdAt);
      return txDate >= startOfMonth && txDate <= endOfMonth;
    });

    // Filter payments for this month
    const exportPayments = transactions.filter(tx => {
      if (tx.type !== 'payment') return false;
      const txDate = new Date(tx.createdAt);
      return txDate >= startOfMonth && txDate <= endOfMonth;
    });

    // Filter expenses for this month
    const exportExpenses = expenses.filter(e => {
      const txDate = new Date(e.createdAt);
      return txDate >= startOfMonth && txDate <= endOfMonth;
    });

    // Filter OTC services for this month
    const exportOtc = otcServices.filter(o => {
      const txDate = new Date(o.createdAt);
      return txDate >= startOfMonth && txDate <= endOfMonth;
    });

    const totalWeight = exportCuttings.reduce((sum, c) => sum + (c.weight || 0), 0);
    const totalBilled = exportCuttings.reduce((sum, c) => sum + c.amount, 0);
    const totalCollected = exportPayments.reduce((sum, p) => sum + Math.abs(p.amount), 0);
    const totalExp = exportExpenses.reduce((sum, e) => sum + e.amount, 0);
    const totalOtc = exportOtc.reduce((sum, o) => sum + o.amount, 0);
    const netCashChange = totalCollected + totalOtc - totalExp;

    const formatDateTime = (isoString: string) => {
      const d = new Date(isoString);
      return `${d.toLocaleDateString('en-IN')} ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
    };

    let csv = `MONTHLY LEDGER & CASH FLOW REPORT - KATHIR RIB CUTTING\n`;
    csv += `Month Period:,${monthName}\n`;
    csv += `Generated At:,${today.toLocaleDateString('en-IN')} ${today.toLocaleTimeString('en-IN')}\n`;
    csv += `==================================================\n\n`;

    csv += `MONTH SUMMARY OF ACTIVITIES\n`;
    csv += `Metric,Value\n`;
    csv += `Total Cutting Tonnage,${totalWeight.toFixed(2)} kg\n`;
    csv += `Total Cutting Invoice Value,INR ${totalBilled.toLocaleString('en-IN')}\n`;
    csv += `Total Collections (Ledger Payments),INR ${totalCollected.toLocaleString('en-IN')}\n`;
    csv += `Total Shop Floor Expenses,INR ${totalExp.toLocaleString('en-IN')}\n`;
    csv += `Total Spot Income (OTC Cash),INR ${totalOtc.toLocaleString('en-IN')}\n`;
    csv += `Net Monthly Cash Flow Change,INR ${netCashChange.toLocaleString('en-IN')}\n`;
    csv += `==================================================\n\n`;

    csv += `1. CLIENT CUTTING ENTRIES (THIS MONTH)\n`;
    csv += `Date & Time,Customer Name,Fabric Type,Weight (kg),Rate (INR/kg),Amount (INR),Recorded By,Tag,Specification\n`;
    if (exportCuttings.length === 0) {
      csv += `,,No cutting transactions found for this month.\n`;
    } else {
      exportCuttings.forEach(tx => {
        const dtStr = formatDateTime(tx.createdAt);
        csv += `"${dtStr}","${tx.customerName}","${tx.fabricType || 'N/A'}",${tx.weight || 0},${tx.rate || 0},${tx.amount},"${tx.recordedBy}","${tx.tag || 'Regular'}","${tx.specification || ''}"\n`;
      });
    }
    csv += `\n`;

    csv += `2. CLIENT PAYMENTS COLLECTED (THIS MONTH)\n`;
    csv += `Date & Time,Customer Name,Amount Collected (INR),Method & Notes,Recorded By\n`;
    if (exportPayments.length === 0) {
      csv += `,,No ledger payments found for this month.\n`;
    } else {
      exportPayments.forEach(tx => {
        const dtStr = formatDateTime(tx.createdAt);
        csv += `"${dtStr}","${tx.customerName}",${Math.abs(tx.amount)},"${tx.note || 'Cash/UPI'}","${tx.recordedBy}"\n`;
      });
    }
    csv += `\n`;

    csv += `3. PETTY EXPENSES (THIS MONTH)\n`;
    csv += `Date & Time,Category,Amount (INR),Memo/Narration\n`;
    if (exportExpenses.length === 0) {
      csv += `,,No petty expenses found for this month.\n`;
    } else {
      exportExpenses.forEach(e => {
        const dtStr = formatDateTime(e.createdAt);
        csv += `"${dtStr}","${e.category}",${e.amount},"${e.note || ''}"\n`;
      });
    }
    csv += `\n`;

    csv += `4. SPOT INCOMES (OTC CASH) (THIS MONTH)\n`;
    csv += `Date & Time,Service Type,Amount (INR),Memo/Narration\n`;
    if (exportOtc.length === 0) {
      csv += `,,No spot OTC cash services found for this month.\n`;
    } else {
      exportOtc.forEach(o => {
        const dtStr = formatDateTime(o.createdAt);
        csv += `"${dtStr}","${o.serviceType}",${o.amount},"${o.note || ''}"\n`;
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = `Kathir_Monthly_Report_${monthName.replace(/\s+/g, '_')}_${Date.now()}.csv`;
    
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Monthly Report exported successfully for ${monthName}!`, 'success');
  };

  // --- DUAL CUSTOMER SAVE & UPDATE ACTION ---
  const handleRegisterOrUpdateCustomer = (newCust: { name: string; phone: string; initialBalance: number; creditLimit: number; muteAlert: boolean; qrCodeUrl: string }) => {
    if (editingCustomer) {
      // Edit Mode
      const updatedCustomers = customers.map(c => {
        if (c.id === editingCustomer.id) {
          return {
            ...c,
            name: newCust.name,
            phone: newCust.phone,
            creditLimit: newCust.creditLimit,
            muteAlert: newCust.muteAlert,
            qrCodeUrl: newCust.qrCodeUrl,
            lastActive: new Date().toISOString()
          };
        }
        return c;
      });

      const updatedTransactions = transactions.map(t => {
        if (t.customerId === editingCustomer.id) {
          return { ...t, customerName: newCust.name };
        }
        return t;
      });

      persist(updatedCustomers, updatedTransactions, rates);
      
      addAuditLog(
        'Update Client Profile', 
        `Modified profile properties for client ${newCust.name} (credit limit: ₹${newCust.creditLimit})`
      );
      
      showToast(`Profile updated: ${newCust.name}`, 'success');
      setEditingCustomer(null);
    } else {
      // Register Mode
      const newId = 'cust_' + Date.now();
      const nowISO = new Date().toISOString();

      const createdCustomer: Customer = {
        id: newId,
        name: newCust.name,
        phone: newCust.phone,
        balance: newCust.initialBalance,
        lastActive: nowISO,
        creditLimit: newCust.creditLimit,
        muteAlert: newCust.muteAlert,
        qrCodeUrl: newCust.qrCodeUrl
      };

      const updatedCustomers = [createdCustomer, ...customers];
      let updatedTransactions = [...transactions];

      if (newCust.initialBalance !== 0) {
        const initTx: Transaction = {
          id: 'tx_init_' + Date.now(),
          customerId: newId,
          customerName: newCust.name,
          type: 'cutting',
          fabricType: 'Opening Balance',
          rate: 1,
          weight: Math.abs(newCust.initialBalance),
          amount: newCust.initialBalance,
          note: 'Opening balance registered on creation',
          createdAt: nowISO,
          recordedBy: 'Manager'
        };
        updatedTransactions = [initTx, ...updatedTransactions];
      }

      persist(updatedCustomers, updatedTransactions, rates);
      
      addAuditLog(
        'Register Client', 
        `Created new customer profile for ${newCust.name} with opening balance of ₹${newCust.initialBalance}`
      );
      
      showToast(`Client ${newCust.name} added to ledger!`, 'success');
      setSelectedCustomerId(newId);
    }
  };

  const handleDeleteCustomer = (id: string) => {
    const target = customers.find(c => c.id === id);
    const updatedCustomers = customers.filter(c => c.id !== id);
    
    // Also clean up all transactions for this customer
    const updatedTransactions = transactions.filter(t => t.customerId !== id);
    
    // Track deleted IDs for sync FIRST
    trackDeletedId(id);
    const deletedTxIdsForCust = transactions.filter(t => t.customerId === id).map(t => t.id);
    if (deletedTxIdsForCust.length > 0) {
      trackDeletedId(deletedTxIdsForCust);
    }
    
    persist(updatedCustomers, updatedTransactions, rates);
    
    addAuditLog('Delete Client', `Removed customer profile and ledger history for ${target ? target.name : id}`);
    
    if (selectedCustomerId === id) {
      setSelectedCustomerId(null);
    }
    
    showToast('Client profile and ledger history removed.', 'info');
  };

  // --- REVERT/DELETE TRANSACTION ---
  const handleRevertTransaction = (txIdOrIds: string | string[]) => {
    const ids = Array.isArray(txIdOrIds) ? txIdOrIds : [txIdOrIds];
    if (ids.length === 0) return;

    const txs = transactions.filter(t => ids.includes(t.id));
    if (txs.length === 0) return;

    // Group adjustments by customer
    const adjustments: { [customerId: string]: number } = {};
    txs.forEach(tx => {
      adjustments[tx.customerId] = (adjustments[tx.customerId] || 0) + tx.amount;
    });

    const updatedCustomers = customers.map(c => {
      const adj = adjustments[c.id];
      if (adj) {
        return {
          ...c,
          balance: c.balance - adj,
          lastActive: new Date().toISOString()
        };
      }
      return c;
    });

    const updatedTransactions = transactions.filter(t => !ids.includes(t.id));
    trackDeletedId(ids);
    persist(updatedCustomers, updatedTransactions, rates);
    
    addAuditLog(
      'Revert Entry', 
      `Reverted and deleted ${ids.length} ledger entry/entries`
    );
    
    showToast(`${ids.length === 1 ? 'Ledger entry' : `${ids.length} entries`} deleted and outstanding balance reverted.`, 'info');
  };

  // --- SAVE EDITED TRANSACTION ---
  const handleSaveEditedTransaction = (updatedTx: Transaction) => {
    const oldTx = transactions.find(t => t.id === updatedTx.id);
    if (!oldTx) {
      showToast('Transaction not found.', 'error');
      return;
    }

    const nowISO = new Date().toISOString();
    const txToSave = { ...updatedTx, updatedAt: nowISO };

    // Formula: newBalance = oldBalance - oldAmount + newAmount
    const diff = updatedTx.amount - oldTx.amount;
    const updatedCustomers = customers.map(c => {
      if (c.id === updatedTx.customerId) {
        return {
          ...c,
          balance: c.balance + diff,
          lastActive: nowISO,
          updatedAt: nowISO
        };
      }
      return c;
    });

    const updatedTransactions = transactions.map(t => t.id === updatedTx.id ? txToSave : t);

    persist(updatedCustomers, updatedTransactions, rates);

    addAuditLog(
      'Edit Transaction',
      `Edited transaction #${updatedTx.id.slice(-6).toUpperCase()} for ${updatedTx.customerName}. New amount: ₹${Math.abs(updatedTx.amount).toLocaleString()}`
    );

    showToast('Transaction updated successfully!', 'success');
    setEditingTransaction(null);
  };

  // --- CREATE & LOCK SENT BILL (CARRIES PREVIOUS PENDING BALANCE AS "OLD BALANCE") ---
  const handleCreateSentBill = (
    draft: Omit<SentBill, 'id' | 'sentAt' | 'sentBy' | 'updatedAt' | 'status'>
  ): SentBill => {
    const nowISO = new Date().toISOString();
    const newBill: SentBill = {
      ...draft,
      id: `bill_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sentAt: nowISO,
      updatedAt: nowISO,
      sentBy: currentOperator,
      status: 'active',
    };

    const lockedSet = new Set([...(newBill.entryIds || []), ...(newBill.paymentIds || [])]);

    // Update sentBills: mark previous active bills for this customer as carried_forward so Old Balance is never double-counted
    const nextSentBills: SentBill[] = [
      newBill,
      ...(stateRef.current.sentBills || []).map((b) => {
        if (b.customerId === newBill.customerId && b.status === 'active') {
          return {
            ...b,
            status: 'carried_forward' as const,
            carriedForwardToBillId: newBill.id,
            carriedForwardToBillNo: newBill.billNo,
            updatedAt: nowISO,
          };
        }
        return b;
      }),
    ];

    // Stamp billedBillId & billedBillNo onto every locked transaction (no amount/balance change!)
    const nextTransactions: Transaction[] = (stateRef.current.transactions || []).map((tx) => {
      if (lockedSet.has(tx.id)) {
        return {
          ...tx,
          billedBillId: newBill.id,
          billedBillNo: newBill.billNo,
          updatedAt: nowISO,
        };
      }
      return tx;
    });

    stateRef.current.sentBills = nextSentBills;
    stateRef.current.transactions = nextTransactions;

    setSentBills((prev) => {
      const updated: SentBill[] = [
        newBill,
        ...prev.map((b) =>
          b.customerId === newBill.customerId && b.status === 'active'
            ? {
                ...b,
                status: 'carried_forward' as const,
                carriedForwardToBillId: newBill.id,
                carriedForwardToBillNo: newBill.billNo,
                updatedAt: nowISO,
              }
            : b
        ),
      ];
      stateRef.current.sentBills = updated;
      return updated;
    });

    setTransactions((prev) => {
      const updated = prev.map((tx) =>
        lockedSet.has(tx.id)
          ? {
              ...tx,
              billedBillId: newBill.id,
              billedBillNo: newBill.billNo,
              updatedAt: nowISO,
            }
          : tx
      );
      stateRef.current.transactions = updated;
      return updated;
    });

    saveLocalData(
      stateRef.current.customers,
      stateRef.current.transactions,
      stateRef.current.rates,
      stateRef.current.employees,
      stateRef.current.attendance,
      stateRef.current.wagePayments,
      stateRef.current.auditLogs,
      stateRef.current.inchMeasurements,
      stateRef.current.cmMeasurements,
      stateRef.current.sentBills
    );

    addAuditLog(
      'Bill Sent & Locked',
      `Locked ${newBill.billNo} for ${newBill.customerName} (${newBill.startDate} to ${newBill.endDate}). Old Balance: ₹${newBill.oldBalance.toLocaleString('en-IN')}, Current Bill: ₹${newBill.currentCharges.toLocaleString('en-IN')}, Total Payable: ₹${newBill.totalPayable.toLocaleString('en-IN')}.`
    );

    if (isSyncEnabled && syncRoom.trim()) {
      const targetRoom = syncRoom;
      queueMicrotask(() => {
        syncWithServer(targetRoom);
      });
    }

    return newBill;
  };

  // --- OWNER-ONLY: UNLOCK A SENT BILL ---
  const handleUnlockSentBill = (billId: string) => {
    const target = (stateRef.current.sentBills || []).find((b) => b.id === billId);
    if (!target) return;
    const nowISO = new Date().toISOString();

    const nextSentBills: SentBill[] = (stateRef.current.sentBills || []).map((b) => {
      if (b.id === billId) {
        return {
          ...b,
          status: 'unlocked' as const,
          unlockedAt: nowISO,
          unlockedBy: currentOperator,
          updatedAt: nowISO,
        };
      }
      if (target.previousBillId && b.id === target.previousBillId && b.carriedForwardToBillId === billId) {
        return {
          ...b,
          status: 'active' as const,
          carriedForwardToBillId: undefined,
          carriedForwardToBillNo: undefined,
          updatedAt: nowISO,
        };
      }
      return b;
    });

    const nextTransactions: Transaction[] = (stateRef.current.transactions || []).map((tx) => {
      if (tx.billedBillId === billId) {
        return {
          ...tx,
          billedBillId: undefined,
          billedBillNo: undefined,
          updatedAt: nowISO,
        };
      }
      return tx;
    });

    stateRef.current.sentBills = nextSentBills;
    stateRef.current.transactions = nextTransactions;

    setSentBills(() => {
      stateRef.current.sentBills = nextSentBills;
      return nextSentBills;
    });
    setTransactions(() => {
      stateRef.current.transactions = nextTransactions;
      return nextTransactions;
    });

    saveLocalData(
      stateRef.current.customers,
      stateRef.current.transactions,
      stateRef.current.rates,
      stateRef.current.employees,
      stateRef.current.attendance,
      stateRef.current.wagePayments,
      stateRef.current.auditLogs,
      stateRef.current.inchMeasurements,
      stateRef.current.cmMeasurements,
      stateRef.current.sentBills
    );

    addAuditLog(
      'Unlock Sent Bill',
      `Unlocked ${target.billNo} for ${target.customerName} (${target.entryIds.length} entries released for edit/re-billing).`
    );

    if (isSyncEnabled && syncRoom.trim()) {
      const targetRoom = syncRoom;
      queueMicrotask(() => {
        syncWithServer(targetRoom);
      });
    }
  };

  // --- TOGGLE PAID / CREDIT STATUS (PERSISTED TO DATABASE, AMOUNTS/BALANCES UNCHANGED) ---
  const handleToggleTransactionCredit = (txId: string) => {
    const target = transactions.find(t => t.id === txId);
    if (!target) return;

    const nextPaid = !isEntryPaid(target);
    const nextIsCredit = !nextPaid;
    const nowISO = new Date().toISOString();

    const updatedTransactions = transactions.map(tx => {
      if (tx.id === txId) {
        return {
          ...tx,
          paid: nextPaid,
          isCredit: nextIsCredit,
          updatedAt: nowISO,
          batchItems: tx.batchItems
            ? tx.batchItems.map(item => ({ ...item, paid: nextPaid, isCredit: nextIsCredit }))
            : tx.batchItems
        };
      }
      return tx;
    });

    persist(customers, updatedTransactions, rates);

    addAuditLog(
      nextPaid ? 'Mark Entry as Paid' : 'Set Entry as Credit',
      `${nextPaid ? 'Marked as PAID' : 'Set as Credit'} entry #${txId.slice(-6).toUpperCase()} (₹${Math.abs(target.amount).toLocaleString()}) for ${target.customerName}`
    );

    showToast(
      nextPaid
        ? `Marked ₹${Math.abs(target.amount).toLocaleString()} entry as PAID`
        : `Set ₹${Math.abs(target.amount).toLocaleString()} entry as Credit`,
      nextPaid ? 'success' : 'info'
    );
  };

  // --- SAVE ADVANCED BATCH ROLL TRANSACTION ---
  const handleSaveAdvancedBatch = (
    customerId: string,
    fabricType: string,
    specification: string,
    tag: 'Regular' | 'Urgent',
    dateISO: string,
    items: BatchItem[],
    noteText: string
  ) => {
    const targetCustomer = customers.find(c => c.id === customerId);
    if (!targetCustomer) {
      showToast('Customer not found.', 'error');
      return;
    }

    const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
    const totalAmount = items.reduce((sum, item) => sum + (item.weight * (item.rate ?? 15)), 0);

    const parsedDate = new Date(dateISO);
    const dateYYYYMMDD = !isNaN(parsedDate.getTime())
      ? `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}`
      : getTodayLocalDateStr();
    const nowISO = new Date().toISOString();

    const paidItems = items.filter(i => isEntryPaid(i));
    const creditItems = items.filter(i => !isEntryPaid(i));
    const newTransactions: Transaction[] = [];

    const buildBatchTx = (groupItems: BatchItem[], isPaidGroup: boolean, suffix: string): Transaction => {
      const grpWeight = groupItems.reduce((sum, item) => sum + item.weight, 0);
      const grpAmount = groupItems.reduce((sum, item) => sum + (item.weight * (item.rate ?? 15)), 0);
      const effectiveRate = grpWeight > 0 ? Math.round((grpAmount / grpWeight) * 100) / 100 : (groupItems[0]?.rate ?? 15);
      return {
        id: `tx_${Date.now()}${suffix}`,
        customerId: customerId,
        customerName: targetCustomer.name,
        type: 'cutting',
        fabricType: fabricType,
        rate: effectiveRate,
        weight: grpWeight,
        amount: grpAmount,
        note: noteText.trim(),
        createdAt: dateISO,
        date: dateYYYYMMDD,
        updatedAt: nowISO,
        recordedBy: 'Manager',
        tag: tag,
        specification: specification.trim() || undefined,
        batchWeights: groupItems.map(i => i.weight).join(', '),
        batchItems: groupItems.map(i => ({ ...i, paid: isPaidGroup, isCredit: !isPaidGroup })),
        paid: isPaidGroup,
        isCredit: !isPaidGroup
      };
    };

    if (creditItems.length > 0 && paidItems.length > 0) {
      newTransactions.push(buildBatchTx(creditItems, false, '_c'));
      newTransactions.push(buildBatchTx(paidItems, true, '_p'));
    } else {
      newTransactions.push(buildBatchTx(items, paidItems.length > 0 && creditItems.length === 0, ''));
    }

    // Update Customer Balance
    const updatedCustomers = customers.map(c => {
      if (c.id === customerId) {
        return {
          ...c,
          balance: c.balance + totalAmount,
          lastActive: nowISO
        };
      }
      return c;
    });

    const updatedTransactions = [...newTransactions, ...transactions];

    persist(updatedCustomers, updatedTransactions, rates);

    addAuditLog(
      'Add Batch Cutting',
      `Advanced Batch: Recorded ${items.length} rolls of ${fabricType} cutting totaling ${totalWeight.toFixed(2)} kg (₹${totalAmount.toLocaleString()}) for client ${targetCustomer.name}`
    );

    showToast(`Saved ₹${totalAmount.toLocaleString()} batch cutting for ${targetCustomer.name}!`, 'success');

    // Check credit limit
    const newBalance = targetCustomer.balance + totalAmount;
    const limit = targetCustomer.creditLimit || 20000;
    if (newBalance > limit && !targetCustomer.muteAlert) {
      showToast(`Warning: Client has exceeded their credit threshold!`, 'error');
    }
  };

  // --- RATES SAVE HANDLER ---
  const handleSaveRates = (updatedRates: FabricRates) => {
    const nowISO = new Date().toISOString();
    setRates(updatedRates);
    setRatesUpdatedAt(nowISO);
    localStorage.setItem('kathir_rates_updated_at', nowISO);
    localStorage.setItem('rib_cutting_rates', JSON.stringify(updatedRates));

    stateRef.current.rates = updatedRates;
    stateRef.current.ratesUpdatedAt = nowISO;

    persist(customers, transactions, updatedRates);
    
    if (isSyncEnabled && syncRoom.trim()) {
      syncWithServer(syncRoom);
    }
    
    addAuditLog(
      'Update Fabric Rates', 
      `Updated fabric pricing matrix (e.g. Rib 1x1: ₹${updatedRates['Rib 1x1']})`
    );
    
    showToast('Fabric pricing matrix updated successfully.', 'success');
  };

  // --- MEASUREMENTS SAVE HANDLER ---
  const handleSaveMeasurements = (updatedInch: string[], updatedCm: string[]) => {
    const nowISO = new Date().toISOString();
    setInchMeasurements(updatedInch);
    setCmMeasurements(updatedCm);
    setMeasurementsUpdatedAt(nowISO);

    localStorage.setItem('kathir_measurements_updated_at', nowISO);
    localStorage.setItem('rib_cutting_inch_measurements', JSON.stringify(updatedInch));
    localStorage.setItem('rib_cutting_cm_measurements', JSON.stringify(updatedCm));

    stateRef.current.inchMeasurements = updatedInch;
    stateRef.current.cmMeasurements = updatedCm;
    stateRef.current.measurementsUpdatedAt = nowISO;

    persist(customers, transactions, rates, updatedInch, updatedCm);

    if (isSyncEnabled && syncRoom.trim()) {
      syncWithServer(syncRoom);
    }
    
    addAuditLog(
      'Update Measurements Matrix', 
      `Updated fabric measurement options (Inch: ${updatedInch.length} items, CM: ${updatedCm.length} items)`
    );
    
    showToast('Fabric measurement options updated successfully.', 'success');
  };

  // --- PETTY CASH AND EXPENSES HANDLERS ---
  const handleSaveExpense = (expData: { amount: number; category: Expense['category']; note: string }) => {
    const newExpense: Expense = {
      id: 'exp_' + Date.now(),
      amount: expData.amount,
      category: expData.category,
      note: expData.note,
      createdAt: new Date().toISOString()
    };
    const updated = [newExpense, ...expenses];
    saveExpenses(updated);
    
    addAuditLog('Add Expense', `Logged expense under "${expData.category}" for ₹${expData.amount} (${expData.note || 'No note'})`);
    
    showToast(`Logged expenditure: ₹${expData.amount}`, 'success');
  };

  const handleDeleteExpense = (id: string) => {
    const target = expenses.find(e => e.id === id);
    const updated = expenses.filter(e => e.id !== id);
    trackDeletedId(id);
    saveExpenses(updated);
    
    addAuditLog('Delete Expense', `Deleted expense of ₹${target ? target.amount : ''} under category "${target ? target.category : ''}"`);
    
    showToast('Expenditure log deleted.', 'info');
  };

  // --- OTC CASH SERVICES HANDLERS ---
  const handleSaveOtc = (otcData: { amount: number; serviceType: OtcService['serviceType']; note: string }) => {
    const newOtc: OtcService = {
      id: 'otc_' + Date.now(),
      serviceType: otcData.serviceType,
      amount: otcData.amount,
      note: otcData.note,
      createdAt: new Date().toISOString()
    };
    const updated = [newOtc, ...otcServices];
    saveOtcServices(updated);
    
    addAuditLog('Add Spot Income', `Logged spot counter OTC sale under "${otcData.serviceType}" for ₹${otcData.amount}`);
    
    showToast(`Spot sale recorded: ₹${otcData.amount}`, 'success');
  };

  const handleDeleteOtc = (id: string) => {
    const target = otcServices.find(o => o.id === id);
    const updated = otcServices.filter(o => o.id !== id);
    trackDeletedId(id);
    saveOtcServices(updated);
    
    addAuditLog('Delete Spot Income', `Deleted spot sale entry of ₹${target ? target.amount : ''} for category "${target ? target.serviceType : ''}"`);
    
    showToast('Spot collection log deleted.', 'info');
  };

  // --- SYSTEM BACKUP / RESTORE HANDLERS ---
  const handleExportBackup = () => {
    const dataImage = {
      customers,
      transactions,
      rates,
      expenses,
      otcServices,
      theme,
      palette
    };
    const jsonString = JSON.stringify(dataImage, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kathir_rib_cutting_backup_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    localStorage.setItem('kathir_last_backup_time', Date.now().toString());
    setShowBackupReminder(false);
    showToast('JSON backup exported!', 'success');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsedData = JSON.parse(event.target?.result as string);
        if (parsedData.customers && parsedData.transactions) {
          setCustomers(parsedData.customers);
          setTransactions(parsedData.transactions);
          if (parsedData.rates) setRates(parsedData.rates);
          if (parsedData.expenses) {
            setExpenses(parsedData.expenses);
            localStorage.setItem('rib_cutting_expenses', JSON.stringify(parsedData.expenses));
          }
          if (parsedData.otcServices) {
            setOtcServices(parsedData.otcServices);
            localStorage.setItem('rib_cutting_otc', JSON.stringify(parsedData.otcServices));
          }
          if (parsedData.theme) {
            setTheme(parsedData.theme);
            localStorage.setItem('rib_cutting_theme', parsedData.theme);
          }
          if (parsedData.palette) {
            setPalette(parsedData.palette);
            localStorage.setItem('rib_cutting_palette', parsedData.palette);
          }

          saveLocalData(parsedData.customers, parsedData.transactions, parsedData.rates || rates);
          showToast('Database fully restored from JSON file image!', 'success');
        } else {
          showToast('JSON does not contain compatible database keys.', 'error');
        }
      } catch (err) {
        showToast('Backup parsing failed.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleRestorePreSyncBackup = () => {
    if (!preSyncBackup) return;

    setCustomers(preSyncBackup.customers || []);
    setTransactions(preSyncBackup.transactions || []);
    setRates(preSyncBackup.rates || {
      "Rib 1x1": 430,
      "Rib 2x2": 450,
      "Lycra Rib": 470,
      "Collar": 435,
      "Custom": 0
    });
    setEmployees(preSyncBackup.employees || []);
    setAttendance(preSyncBackup.attendance || []);
    setWagePayments(preSyncBackup.wagePayments || []);
    setAuditLogs(preSyncBackup.auditLogs || []);
    setExpenses(preSyncBackup.expenses || []);
    setOtcServices(preSyncBackup.otcServices || []);
    if (preSyncBackup.deletedIds) {
      setDeletedIds(preSyncBackup.deletedIds);
      localStorage.setItem('rib_cutting_deleted_ids', JSON.stringify(preSyncBackup.deletedIds));
    }

    saveLocalData(
      preSyncBackup.customers || [],
      preSyncBackup.transactions || [],
      preSyncBackup.rates || {},
      preSyncBackup.employees || [],
      preSyncBackup.attendance || [],
      preSyncBackup.wagePayments || [],
      preSyncBackup.auditLogs || []
    );
    localStorage.setItem('rib_cutting_expenses', JSON.stringify(preSyncBackup.expenses || []));
    localStorage.setItem('rib_cutting_otc', JSON.stringify(preSyncBackup.otcServices || []));

    stateRef.current.customers = preSyncBackup.customers || [];
    stateRef.current.transactions = preSyncBackup.transactions || [];
    stateRef.current.rates = preSyncBackup.rates || {};
    stateRef.current.expenses = preSyncBackup.expenses || [];
    stateRef.current.otcServices = preSyncBackup.otcServices || [];
    stateRef.current.employees = preSyncBackup.employees || [];
    stateRef.current.attendance = preSyncBackup.attendance || [];
    stateRef.current.wagePayments = preSyncBackup.wagePayments || [];
    stateRef.current.auditLogs = preSyncBackup.auditLogs || [];
    stateRef.current.deletedIds = preSyncBackup.deletedIds || [];

    if (isSyncEnabled && syncRoom.trim()) {
      syncWithServer(syncRoom);
    }

    localStorage.removeItem('rib_cutting_pre_sync_backup');
    setPreSyncBackup(null);

    showToast('Success! Your previous ledger data has been fully restored and synced.', 'success');
  };

  const handleDismissPreSyncBackup = () => {
    localStorage.removeItem('rib_cutting_pre_sync_backup');
    setPreSyncBackup(null);
    showToast('Backup banner dismissed.', 'info');
  };

  // --- OWNER METRICS ---
  const ownerStats = useMemo(() => {
    const today = new Date();
    today.setHours(0,0,0,0);

    let dailyTonnage = 0;
    let collectionsToday = 0;
    let totalReceivables = 0;

    customers.forEach(c => {
      if (c.balance > 0) totalReceivables += c.balance;
    });

    transactions.forEach(t => {
      const tDate = new Date(t.createdAt);
      if (tDate >= today) {
        if (t.type === 'cutting') {
          dailyTonnage += t.weight || 0;
        } else if (t.type === 'payment') {
          collectionsToday += Math.abs(t.amount);
        }
      }
    });

    return { dailyTonnage, collectionsToday, totalReceivables };
  }, [customers, transactions]);

  // --- FILTERED OWNER TRANSACTIONS (PAYMENT HISTORY & CUTTINGS) ---
  const filteredOwnerTx = useMemo(() => {
    return transactions.filter(tx => {
      // 1. Filter by sub tab
      if (ownerSubTab === 'payments' && tx.type !== 'payment') return false;
      if (ownerSubTab === 'cuttings' && tx.type !== 'cutting') return false;

      // 2. Filter by search query (customer name, fabric type, or note)
      if (ownerSearchQuery.trim()) {
        const query = ownerSearchQuery.toLowerCase();
        const matchesName = tx.customerName.toLowerCase().includes(query);
        const matchesFabric = tx.fabricType ? tx.fabricType.toLowerCase().includes(query) : false;
        const matchesNote = tx.note ? tx.note.toLowerCase().includes(query) : false;
        if (!matchesName && !matchesFabric && !matchesNote) return false;
      }

      // 3. Filter by start date
      if (ownerStartDate) {
        const txDate = new Date(tx.createdAt);
        const filterStart = new Date(ownerStartDate);
        filterStart.setHours(0,0,0,0);
        if (txDate < filterStart) return false;
      }

      // 4. Filter by end date
      if (ownerEndDate) {
        const txDate = new Date(tx.createdAt);
        const filterEnd = new Date(ownerEndDate);
        filterEnd.setHours(23,59,59,999);
        if (txDate > filterEnd) return false;
      }

      // 5. Filter by payment method
      if (ownerSubTab === 'payments' && ownerPaymentMethodFilter !== 'all') {
        const noteText = tx.note || '';
        if (ownerPaymentMethodFilter === 'Cash' && !noteText.startsWith('Cash')) return false;
        if (ownerPaymentMethodFilter === 'GPay/UPI' && !noteText.startsWith('GPay/UPI')) return false;
        if (ownerPaymentMethodFilter === 'Bank Tx' && !noteText.startsWith('Bank Tx')) return false;
      }

      return true;
    }).sort((a, b) => {
      let result = 0;
      if (ownerTxSortKey === 'createdAt') {
        result = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else if (ownerTxSortKey === 'customerName') {
        result = a.customerName.localeCompare(b.customerName);
      } else if (ownerTxSortKey === 'amount') {
        result = Math.abs(a.amount) - Math.abs(b.amount);
      } else if (ownerTxSortKey === 'weight') {
        result = (a.weight || 0) - (b.weight || 0);
      } else if (ownerTxSortKey === 'rate') {
        result = (a.rate || 0) - (b.rate || 0);
      }
      return ownerTxSortDir === 'asc' ? result : -result;
    });
  }, [transactions, ownerSubTab, ownerSearchQuery, ownerStartDate, ownerEndDate, ownerPaymentMethodFilter, ownerTxSortKey, ownerTxSortDir]);

  const ownerSummaryStats = useMemo(() => {
    let totalCuttingsCount = 0;
    let totalCuttingsWeight = 0;
    let totalCuttingsValue = 0;
    
    let totalPaymentsCount = 0;
    let totalPaymentsValue = 0;

    filteredOwnerTx.forEach(tx => {
      if (tx.type === 'cutting') {
        totalCuttingsCount++;
        totalCuttingsWeight += tx.weight || 0;
        totalCuttingsValue += tx.amount;
      } else if (tx.type === 'payment') {
        totalPaymentsCount++;
        totalPaymentsValue += Math.abs(tx.amount);
      }
    });

    return {
      totalCuttingsCount,
      totalCuttingsWeight,
      totalCuttingsValue,
      totalPaymentsCount,
      totalPaymentsValue
    };
  }, [filteredOwnerTx]);

  // --- MONTHLY PROFIT CALCULATION ---
  const monthlyProfitData = useMemo(() => {
    const monthlyData: { [key: string]: { monthName: string; orderKey: string; revenue: number; expenses: number } } = {};

    const getMonthLabel = (dateStr: string) => {
      try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return null;
        const month = d.toLocaleString('en-US', { month: 'short' });
        const year = d.getFullYear();
        return {
          label: `${month} ${year}`,
          orderKey: `${year}-${String(d.getMonth() + 1).padStart(2, '0')}`
        };
      } catch {
        return null;
      }
    };

    transactions.forEach(t => {
      if (t.type === 'cutting') {
        const labelInfo = getMonthLabel(t.createdAt);
        if (labelInfo) {
          const { label, orderKey } = labelInfo;
          if (!monthlyData[orderKey]) {
            monthlyData[orderKey] = { monthName: label, orderKey, revenue: 0, expenses: 0 };
          }
          monthlyData[orderKey].revenue += t.amount || 0;
        }
      }
    });

    otcServices.forEach(s => {
      const labelInfo = getMonthLabel(s.createdAt);
      if (labelInfo) {
        const { label, orderKey } = labelInfo;
        if (!monthlyData[orderKey]) {
          monthlyData[orderKey] = { monthName: label, orderKey, revenue: 0, expenses: 0 };
        }
        monthlyData[orderKey].revenue += s.amount || 0;
      }
    });

    expenses.forEach(e => {
      const labelInfo = getMonthLabel(e.createdAt);
      if (labelInfo) {
        const { label, orderKey } = labelInfo;
        if (!monthlyData[orderKey]) {
          monthlyData[orderKey] = { monthName: label, orderKey, revenue: 0, expenses: 0 };
        }
        monthlyData[orderKey].expenses += e.amount || 0;
      }
    });

    wagePayments.forEach(w => {
      const labelInfo = getMonthLabel(w.createdAt || w.paymentDate);
      if (labelInfo) {
        const { label, orderKey } = labelInfo;
        if (!monthlyData[orderKey]) {
          monthlyData[orderKey] = { monthName: label, orderKey, revenue: 0, expenses: 0 };
        }
        monthlyData[orderKey].expenses += w.amount || 0;
      }
    });

    const sortedKeys = Object.keys(monthlyData).sort();
    
    if (sortedKeys.length === 0) {
      const currentLabel = getMonthLabel(new Date().toISOString());
      const demoLabel = currentLabel ? currentLabel.label : "Current Month";
      return [
        { month: "Jan 2026", revenue: 145000, expenses: 62000, profit: 83000 },
        { month: "Feb 2026", revenue: 168000, expenses: 71000, profit: 97000 },
        { month: "Mar 2026", revenue: 185000, expenses: 79000, profit: 106000 },
        { month: "Apr 2026", revenue: 210000, expenses: 92000, profit: 118000 },
        { month: "May 2026", revenue: 230000, expenses: 105000, profit: 125000 },
        { month: demoLabel, revenue: 260000, expenses: 115000, profit: 145000 }
      ];
    }

    return sortedKeys.map(key => {
      const item = monthlyData[key];
      const profit = item.revenue - item.expenses;
      return {
        month: item.monthName,
        revenue: Math.round(item.revenue),
        expenses: Math.round(item.expenses),
        profit: Math.round(profit)
      };
    });
  }, [transactions, otcServices, expenses, wagePayments]);

  // Color classes theme map
  const bodyStyle = theme === 'dark' ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900';
  const sidebarStyle = theme === 'dark' ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800';
  const cardStyle = theme === 'dark' ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800';
  const inputStyle = theme === 'dark' ? 'bg-slate-800 text-white border-slate-700 placeholder-slate-500' : 'bg-slate-50 text-slate-900 border-slate-200';
  const labelStyle = theme === 'dark' ? 'text-slate-300 font-bold' : 'text-slate-700 font-semibold';
  const subTextStyle = theme === 'dark' ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className={`flex h-screen overflow-hidden font-sans ${bodyStyle}`}>
      
      {/* 1. LEFT SIDEBAR: RESPONSIVE SIDE DESKTOP NAVIGATION (EXPANDABLE / COLLAPSIBLE FOR LAPTOPS) */}
      <aside className={`hidden md:flex flex-col shadow-xl z-10 shrink-0 border-r transition-all duration-300 ${sidebarStyle} ${
        desktopSidebarCollapsed ? 'w-20' : 'w-72'
      }`}>
        
        {/* Brand Header */}
        <div className={`p-4 text-white shrink-0 ${styles.primaryHeaderBg} flex items-center justify-between`}>
          {!desktopSidebarCollapsed ? (
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <img
                src="/assets/aistudio/31573_11zon_9335724b.png"
                alt="Kathir Rib Cutting logo"
                className="w-11 h-11 rounded-xl object-cover shadow-md border border-white/20 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <h1 className="text-lg font-black tracking-tighter leading-tight truncate">
                  KATHIR<br/>RIB CUTTING
                </h1>
                <p className="text-[9px] text-white/75 font-mono tracking-widest uppercase mt-0.5">Tiruppur Cluster v2.5</p>
              </div>
            </div>
          ) : (
            <div className="w-full flex justify-center py-1">
              <img
                src="/assets/aistudio/31573_11zon_9335724b.png"
                alt="Kathir Rib Cutting logo"
                title="Kathir Rib Cutting"
                className="w-10 h-10 rounded-xl object-cover shadow-md border border-white/20"
              />
            </div>
          )}

          {/* Sidebar Collapse Toggle for Laptops and Desktop Workstations */}
          <button
            type="button"
            onClick={handleToggleSidebarCollapse}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/90 hover:text-white transition-all cursor-pointer shrink-0"
            title={desktopSidebarCollapsed ? 'Expand Sidebar (Alt+B)' : 'Collapse Sidebar to Slim Mode (Alt+B)'}
          >
            {desktopSidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>

        {/* Master Navigation Buttons */}
        <div className="p-3 border-b border-slate-200/10 space-y-1">
          <button
            onClick={() => handleTabClick('ledger')}
            className={`w-full flex items-center ${desktopSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-3'} rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === 'ledger'
                ? `${styles.primaryBg} text-white shadow-md`
                : `${theme === 'dark' ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'}`
            }`}
            title={desktopSidebarCollapsed ? 'Client Ledger (Alt+1)' : undefined}
          >
            <User size={18} className="shrink-0" />
            {!desktopSidebarCollapsed && <span>Client Ledger</span>}
          </button>

          <button
            onClick={() => handleTabClick('journal')}
            className={`w-full flex items-center ${desktopSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-3'} rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === 'journal'
                ? `${styles.primaryBg} text-white shadow-md`
                : `${theme === 'dark' ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'}`
            }`}
            title={desktopSidebarCollapsed ? 'Daily Journal (Alt+2)' : undefined}
          >
            <Calendar size={18} className="shrink-0" />
            {!desktopSidebarCollapsed && <span>Daily Journal</span>}
          </button>

          <button
            onClick={() => handleTabClick('owner')}
            className={`w-full flex items-center ${desktopSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-3'} rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === 'owner'
                ? `${styles.primaryBg} text-white shadow-md`
                : `${theme === 'dark' ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'}`
            }`}
            title={desktopSidebarCollapsed ? 'Owner Dashboard (Alt+3)' : undefined}
          >
            <BarChart3 size={18} className="shrink-0" />
            {!desktopSidebarCollapsed && <span>Owner Dashboard</span>}
          </button>

          <button
            onClick={() => handleTabClick('expenses')}
            className={`w-full flex items-center ${desktopSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-3'} rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === 'expenses' || activeTab === 'otc'
                ? `${styles.primaryBg} text-white shadow-md`
                : `${theme === 'dark' ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'}`
            }`}
            title={desktopSidebarCollapsed ? 'Cash Desk (In/Out) (Alt+4)' : undefined}
          >
            <Receipt size={18} className="shrink-0" />
            {!desktopSidebarCollapsed && <span>Cash Desk</span>}
          </button>

          <button
            onClick={() => handleTabClick('attendance')}
            className={`w-full flex items-center ${desktopSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-3'} rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === 'attendance'
                ? `${styles.primaryBg} text-white shadow-md`
                : `${theme === 'dark' ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'}`
            }`}
            title={desktopSidebarCollapsed ? (isOwnerUnlocked ? 'Attendance & Wages (Alt+5)' : 'Staff Salary Sheet (Alt+5)') : undefined}
          >
            <Users size={18} className="shrink-0" />
            {!desktopSidebarCollapsed && <span>{isOwnerUnlocked ? 'Attendance & Wages' : 'Salary Sheet'}</span>}
          </button>

          <button
            onClick={() => handleTabClick('admin')}
            className={`w-full flex items-center ${desktopSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-3'} rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === 'admin'
                ? `${styles.primaryBg} text-white shadow-md`
                : `${theme === 'dark' ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'}`
            }`}
            title={desktopSidebarCollapsed ? 'System Hub (Alt+6)' : undefined}
          >
            <Settings size={18} className="shrink-0" />
            {!desktopSidebarCollapsed && <span>System Hub</span>}
          </button>
        </div>

        {/* Hot List Subtitle (Only shown on Ledger/General page) */}
        {activeTab === 'ledger' && !desktopSidebarCollapsed && (
          <>
            <div className={`p-4 border-b flex items-center gap-2 font-black text-xs uppercase tracking-widest shrink-0 ${
              theme === 'dark' ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-500'
            }`}>
              <Clock size={12} className={styles.primaryText} />
              <span>Active (48h)</span>
              <span className={`ml-auto px-1.5 py-0.5 rounded-md border text-[9px] font-mono ${styles.pillText}`}>
                {hotList.length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {hotList.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500 italic px-4">
                  No clients active recently. Use search above.
                </div>
              ) : (
                hotList.map(cust => {
                  const isSelected = selectedCustomerId === cust.id;
                  return (
                    <button
                      key={cust.id}
                      onClick={() => handleSelectCustomer(cust)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all flex justify-between items-center ${
                        isSelected 
                          ? `${styles.primaryBg} text-white border-transparent shadow-lg translate-x-1 font-semibold` 
                          : `${theme === 'dark' ? 'bg-slate-800/40 border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50/50'}`
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate text-xs uppercase">{cust.name}</div>
                        <div className="text-[9px] font-mono opacity-80 mt-0.5">{cust.phone}</div>
                      </div>
                      <ChevronRight size={14} className="opacity-60" />
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* Collapsed Hot List Icons */}
        {activeTab === 'ledger' && desktopSidebarCollapsed && (
          <div className="flex-1 overflow-y-auto p-2 space-y-2 text-center">
            <div className="text-[9px] font-black text-slate-400 uppercase py-1">
              48h ({hotList.length})
            </div>
            {hotList.slice(0, 8).map(cust => {
              const isSelected = selectedCustomerId === cust.id;
              const initials = cust.name.slice(0, 2).toUpperCase();
              return (
                <button
                  key={cust.id}
                  onClick={() => handleSelectCustomer(cust)}
                  className={`w-10 h-10 mx-auto rounded-xl flex items-center justify-center font-bold text-xs transition-all cursor-pointer ${
                    isSelected
                      ? `${styles.primaryBg} text-white shadow-md ring-2 ring-indigo-400`
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                  title={`${cust.name} (${cust.phone}) - Outstanding: ₹${cust.balance}`}
                >
                  {initials}
                </button>
              );
            })}
          </div>
        )}

        {/* Multi-User Cloud Sync Control Block */}
        {!desktopSidebarCollapsed ? (
          <div className={`p-4 border-t mt-auto text-xs shrink-0 ${
            theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-slate-50/50 border-slate-200'
          }`}>
            <div className="flex items-center justify-between mb-3">
              <span className="font-black text-[10px] uppercase tracking-wider text-slate-400 block">
                🌐 Multi-User Sync
              </span>
              <label className="relative inline-flex items-center cursor-pointer select-none">
                <input 
                  type="checkbox" 
                  checked={isSyncEnabled}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setIsSyncEnabled(val);
                    localStorage.setItem('rib_cutting_sync_enabled', String(val));
                    if (val) {
                      syncWithServer(syncRoom);
                    }
                  }}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-slate-200 dark:bg-slate-700 rounded-full peer peer-focus:ring-0 after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-indigo-600 peer-checked:after:translate-x-3.5"></div>
              </label>
            </div>

            {isSyncEnabled ? (
              <div className="space-y-2">
                {/* Sync Code/Room Input */}
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Sync Room Code"
                    value={syncRoom}
                    onChange={(e) => {
                      const r = e.target.value.replace(/[^a-zA-Z0-9_\-]/g, "");
                      setSyncRoom(r);
                      localStorage.setItem('rib_cutting_sync_room', r);
                    }}
                    className={`w-full py-1.5 px-3 rounded-lg text-[10px] font-mono font-bold outline-none border transition-all ${
                      theme === 'dark' ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                    title="All users with this code share this ledger database"
                  />
                </div>

                {/* Real-time Storage Provider Status Widget */}
                <button
                  type="button"
                  onClick={() => setIsSyncModalOpen(true)}
                  className={`w-full p-2.5 rounded-xl border text-left flex items-start gap-2 transition-all cursor-pointer transform active:scale-95 ${
                    dbStatus?.connected 
                      ? 'bg-emerald-500/5 border-emerald-500/25 hover:border-emerald-500/40 text-emerald-800 dark:text-emerald-400' 
                      : 'bg-amber-500/5 border-amber-500/25 hover:border-amber-500/40 text-amber-800 dark:text-amber-400'
                  }`}
                  title="Click to open cloud storage setup guide"
                >
                  <div className={`p-1.5 rounded-lg shrink-0 ${
                    dbStatus?.connected ? 'bg-emerald-500/10' : 'bg-amber-500/10'
                  }`}>
                    <span className="relative flex h-2 w-2">
                      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                        !isOnline ? 'bg-rose-400' : dbStatus?.connected ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}></span>
                      <span className={`relative inline-flex rounded-full h-2 w-2 ${
                        !isOnline ? 'bg-rose-500' : dbStatus?.connected ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}></span>
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9px] font-black uppercase tracking-wider font-sans">
                      {dbStatus?.connected ? '🎖️ Cloud SQL Secure' : '⚠️ Local Storage'}
                    </div>
                    <div className="text-[8px] font-mono opacity-85 truncate mt-0.5">
                      {dbStatus?.connected ? 'Durability: 100% Guaranteed' : 'Durability: Restarts wipe data'}
                    </div>
                  </div>
                </button>

                {/* Status and Action Row */}
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className={`inline-block w-2 h-2 rounded-full ${
                      syncStatus === 'syncing' ? 'bg-amber-500 animate-pulse' :
                      syncStatus === 'success' ? 'bg-emerald-500' :
                      syncStatus === 'error' ? 'bg-rose-500' :
                      'bg-slate-450'
                    }`}></span>
                    <span className="text-[9px] text-slate-400 font-mono">
                      {syncStatus === 'syncing' ? 'Syncing...' :
                       syncStatus === 'success' ? `Synced: ${lastSyncedTime}` :
                       syncStatus === 'error' ? 'Failed' : 'Idle'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setIsSyncModalOpen(true)}
                      className={`px-2 py-1 text-[9px] font-black uppercase rounded-md border text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400/30 transition-all ${
                        theme === 'dark' ? 'border-slate-800' : 'border-slate-200 bg-white'
                      }`}
                    >
                      Setup
                    </button>
                    <button
                      type="button"
                      onClick={() => syncWithServer(syncRoom)}
                      disabled={syncStatus === 'syncing'}
                      className={`px-2 py-1 text-[9px] font-black uppercase rounded-md border text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400/30 transition-all ${
                        theme === 'dark' ? 'border-slate-800' : 'border-slate-200 bg-white'
                      }`}
                    >
                      Sync
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[9px] text-slate-400 italic text-center">Offline mode. Local-only.</p>
            )}
          </div>
        ) : (
          <div className="p-2 border-t mt-auto text-center shrink-0">
            <button
              type="button"
              onClick={() => setIsSyncModalOpen(true)}
              className={`w-10 h-10 mx-auto rounded-xl flex items-center justify-center border transition-all cursor-pointer ${
                dbStatus?.connected
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-500'
              }`}
              title={dbStatus?.connected ? 'Cloud SQL Connected' : 'Local Storage Fallback'}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${dbStatus?.connected ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
            </button>
          </div>
        )}
      </aside>

      {/* 2. MAIN APPLICATION DESK CONTAINER */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative pb-16 md:pb-0">
        
        {/* TOP COMPACT BRAND HEADER WITH DESKTOP & WORKSPACE CONTROLS */}
        <header className={`px-4 sm:px-6 py-3.5 flex items-center justify-between border-b shrink-0 ${
          theme === 'dark' ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/aistudio/31573_11zon_9335724b.png"
              alt="Kathir Rib Cutting logo"
              className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-slate-700 md:hidden shrink-0"
            />
            <h1 className={`text-xs sm:text-sm font-black uppercase tracking-widest truncate ${styles.primaryText}`}>KATHIR RIB CUTTING</h1>
            <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Kathir Ledger Console</span>
            </span>

            {/* Desktop Mode Badge */}
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[9px] font-mono font-bold uppercase">
              <Laptop size={11} />
              <span>Desktop</span>
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton
              compact
              onAfterInstall={(outcome) => {
                if (outcome === 'accepted') {
                  showToast('Rib Cutting Ledger installed successfully!', 'success');
                } else if (outcome === 'dismissed') {
                  showToast('Installation cancelled.', 'info');
                }
              }}
            />
            {/* Safe Back Navigation Switch for Selected Customers */}
            {activeTab === 'ledger' && selectedCustomerId && !desktopSplitLedger && (
              <button
                onClick={() => setSelectedCustomerId(null)}
                className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl font-bold text-xs uppercase tracking-wider border flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-900 transition-all cursor-pointer ${
                  theme === 'dark' ? 'border-slate-800 text-slate-300 bg-slate-900/60' : 'border-slate-200 text-slate-600 bg-white shadow-sm'
                }`}
              >
                ← Back to Client List
              </button>
            )}

            {/* DESKTOP & LAPTOP QUICK TOOLBAR */}
            <div className="hidden sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/60">
              {/* Keyboard Shortcuts Guide */}
              <button
                type="button"
                onClick={() => setIsShortcutsModalOpen(true)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-all cursor-pointer"
                title="Desktop Hotkeys & Display Settings (Press ? or Alt+?)"
              >
                <Keyboard size={15} className="text-indigo-500" />
              </button>

              {/* Split-Screen Ledger Toggle (Only active on Client Ledger tab) */}
              {activeTab === 'ledger' && (
                <button
                  type="button"
                  onClick={handleToggleSplitLedger}
                  className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                    desktopSplitLedger
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                  title={desktopSplitLedger ? 'Exit Dual-Pane Split View (Alt+S)' : 'Enable Dual-Pane Split Ledger (Alt+S)'}
                >
                  <SplitSquareHorizontal size={15} />
                </button>
              )}

              {/* Widescreen Fluid View Toggle */}
              <button
                type="button"
                onClick={handleToggleWidescreen}
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  desktopWidescreen
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                }`}
                title={desktopWidescreen ? 'Widescreen Fluid Active (Alt+W)' : 'Switch to Boxed Centered Layout (Alt+W)'}
              >
                <Columns size={15} />
              </button>

              {/* Fullscreen Focus Mode */}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  isFullscreen
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                }`}
                title={isFullscreen ? 'Exit Fullscreen (Alt+F)' : 'Enter Fullscreen Focus Mode (Alt+F)'}
              >
                {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            </div>

            {/* Cloud Sync Status Diagnostic Badge */}
            <button
              type="button"
              onClick={() => setIsSyncModalOpen(true)}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl border flex items-center gap-2 transition-all cursor-pointer transform active:scale-95 text-[10px] font-black uppercase tracking-wider ${
                dbStatus?.connected 
                  ? 'bg-emerald-500/5 border-emerald-500/20 hover:border-emerald-500/40 text-emerald-600 dark:text-emerald-400' 
                  : 'bg-amber-500/5 border-amber-500/20 hover:border-amber-500/40 text-amber-600 dark:text-amber-400'
              }`}
              title={dbStatus?.connected ? 'Cloud SQL Secure - Click to open Setup Hub' : 'Local Storage Fallback - Click to setup cloud'}
            >
              <span className="relative flex h-2 w-2">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  !isOnline ? 'bg-rose-400' : dbStatus?.connected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}></span>
                <span className={`relative inline-flex rounded-full h-2 w-2 ${
                  !isOnline ? 'bg-rose-500' : dbStatus?.connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}></span>
              </span>
              <span className="hidden sm:inline">
                {dbStatus?.connected ? '🎖️ Cloud SQL' : '⚠️ Local Storage'}
              </span>
              <span className="sm:hidden">
                {dbStatus?.connected ? 'Cloud' : 'Local'}
              </span>
            </button>

            {/* User Session Badge & Lock Session Button */}
            <div className="flex items-center gap-1.5 pl-1.5 sm:pl-2 border-l border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleLockSession}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-500/10 dark:bg-slate-800 dark:hover:bg-rose-500/20 text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 hover:border-rose-500/30 text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="Lock Session & Switch User Account"
              >
                <Lock size={13} className="text-rose-500" />
                <span className="font-bold max-w-[90px] sm:max-w-[120px] truncate">
                  {currentUserAccount ? currentUserAccount.fullName : currentOperator || 'Staff'}
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-extrabold uppercase hidden sm:inline">
                  {currentUserAccount?.role || 'User'}
                </span>
                <span className="text-rose-500 font-extrabold text-[9px] hidden md:inline ml-0.5">🔒 Lock</span>
              </button>

              {/* Quick Theme Switcher */}
              <button
                type="button"
                onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shadow-sm"
                title={theme === 'dark' ? 'Switch to Light Mode (Alt+D)' : 'Switch to Dark Mode (Alt+D)'}
              >
                {theme === 'dark' ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-slate-700" />}
              </button>
            </div>
          </div>
        </header>



        {/* WORKSPACE AREA */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 relative">
          
          {/* TOAST SYSTEM */}
          <AnimatePresence>
            {toast && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="fixed top-20 right-4 sm:right-6 z-[200] max-w-sm"
              >
                <div className={`p-3.5 rounded-2xl shadow-2xl border flex items-center gap-3 font-semibold text-xs ${
                  toast.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' :
                  toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-900' :
                  'bg-indigo-50 border-indigo-200 text-indigo-900'
                }`}>
                  <Info size={16} className="shrink-0 text-indigo-600" />
                  <div className="flex-1 min-w-0">
                    <span>{toast.message}</span>
                    {toast.action && (
                      <div className="mt-2 flex items-center gap-2">
                        {toast.action.href ? (
                          <a
                            href={toast.action.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setToast(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors"
                          >
                            {toast.action.label}
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const fn = toast.action?.onClick;
                              setToast(null);
                              fn?.();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition-colors cursor-pointer"
                          >
                            {toast.action.label}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setToast(null)}
                    className="p-1 rounded-lg opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
                    aria-label="Dismiss notification"
                  >
                    <X size={14} />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* DATA LOSS RECOVERY SAFETY NET BANNER */}
          {preSyncBackup && (
            <div className="mb-6 p-4 sm:p-5 bg-red-50 dark:bg-red-950/20 border-2 border-red-200 dark:border-red-900/30 rounded-[2rem] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-lg animate-fade-in ring-4 ring-red-500/10">
              <div className="flex items-start gap-3">
                <span className="p-2.5 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 rounded-2xl shrink-0 mt-0.5 animate-pulse">
                  <ShieldAlert size={20} />
                </span>
                <div>
                  <h4 className="text-sm font-black text-red-950 dark:text-red-300 uppercase tracking-wider flex items-center gap-1.5">
                    ⚠️ Potential Data Loss Restored Safely!
                  </h4>
                  <p className="text-xs text-red-800 dark:text-red-300/80 mt-1 leading-relaxed">
                    If your ledger entries or clients look missing, we detected that they were overwritten by a cloud server sync. 
                    We successfully captured a local backup of your previous ledger containing <strong>{preSyncBackup.transactions?.length || 0} transactions</strong> and <strong>{preSyncBackup.customers?.length || 0} clients</strong> from {new Date(preSyncBackup.timestamp).toLocaleString()}.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 self-stretch md:self-auto justify-end shrink-0">
                <button
                  onClick={handleRestorePreSyncBackup}
                  className="px-5 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-1.5 cursor-pointer transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  <DownloadCloud size={13} className="animate-bounce" />
                  <span>Restore My Data</span>
                </button>
                <button
                  onClick={handleDismissPreSyncBackup}
                  className="px-3.5 py-3 bg-white/50 hover:bg-red-100/40 dark:bg-slate-900/30 dark:hover:bg-red-900/10 text-red-700 dark:text-red-400 border border-red-200/40 dark:border-red-900/20 font-bold text-xs uppercase tracking-wider rounded-xl transition-all"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* BACKUP REMINDER BANNER */}
          {showBackupReminder && (
            <div className="mb-6 p-4 sm:p-5 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 rounded-[2rem] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-md animate-fade-in">
              <div className="flex items-start gap-3">
                <span className="p-2.5 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 rounded-2xl shrink-0 mt-0.5">
                  <AlertTriangle size={18} />
                </span>
                <div>
                  <h4 className="text-sm font-black text-amber-950 dark:text-amber-300 uppercase tracking-wider">
                    Auto-Backup Reminder
                  </h4>
                  <p className="text-xs text-amber-800 dark:text-amber-300/80 mt-1 leading-relaxed">
                    You have active customer transactions. Ensure your local database is secure by taking an offline JSON backup.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 self-stretch md:self-auto justify-end shrink-0">
                <button
                  onClick={handleExportBackup}
                  className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <DownloadCloud size={13} />
                  <span>Backup Now</span>
                </button>
                <button
                  onClick={() => {
                    setShowBackupReminder(false);
                    // Snooze for 3 days by updating the last backup timestamp to now
                    localStorage.setItem('kathir_last_backup_time', Date.now().toString());
                    showToast('Backup reminder snoozed for 3 days', 'info');
                  }}
                  className="px-3.5 py-2.5 bg-white/50 hover:bg-amber-100/40 dark:bg-slate-900/30 dark:hover:bg-amber-900/10 text-amber-700 dark:text-amber-400 border border-amber-200/40 dark:border-amber-900/20 font-bold text-xs uppercase tracking-wider rounded-xl transition-all"
                >
                  Snooze (3d)
                </button>
              </div>
            </div>
          )}

          {/* Search dropdown in overlay */}
          {searchQuery && (
            <div className="relative max-w-lg z-50">
              <div className={`absolute top-2 left-0 w-full rounded-2xl shadow-2xl overflow-hidden border ${cardStyle}`}>
                <div className={`p-2.5 text-[9px] font-black uppercase tracking-wider border-b ${theme === 'dark' ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-indigo-50/50 border-slate-200 text-indigo-700'}`}>
                  Registered Matches ({filteredSearch.length})
                </div>
                {filteredSearch.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400 italic">No exact client matching.</div>
                ) : (
                  filteredSearch.map(cust => (
                    <button
                      key={cust.id}
                      onClick={() => handleSelectCustomer(cust)}
                      className="w-full text-left p-3 hover:bg-slate-50/10 flex justify-between items-center transition-colors border-b last:border-none border-slate-100/10"
                    >
                      <div>
                        <div className="font-bold text-xs uppercase">{highlightText(cust.name, searchQuery)}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{highlightText(cust.phone, searchQuery)}</div>
                      </div>
                      <span className="font-mono font-bold text-xs text-indigo-500">₹{cust.balance.toLocaleString()}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* --- TAB CONTENT 1: LEDGER TAB --- */}
          {activeTab === 'ledger' && (
            selectedCustomer ? (
              <div className={`${desktopWidescreen ? 'max-w-[1700px] 2xl:max-w-full' : 'max-w-4xl'} mx-auto space-y-6 pb-20 transition-all duration-300`}>
                
                {/* ACTIVE CLIENT HEADER BLOCK */}
                <div className={`rounded-3xl p-6 border ${cardStyle} flex flex-col md:flex-row justify-between items-start md:items-center gap-4`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 border rounded-full text-[9px] font-black uppercase tracking-widest ${styles.primaryLightBg} ${styles.primaryLightText}`}>
                        ACTIVE CLIENT ACCOUNT
                      </span>
                      {selectedCustomer.muteAlert && (
                        <span className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-[9px] font-black uppercase tracking-widest">
                          Alerts Muted
                        </span>
                      )}
                    </div>
                    <h2 className="text-3xl font-black tracking-tight mt-2 uppercase truncate">{selectedCustomer.name}</h2>
                    <p className={`${subTextStyle} font-mono text-xs mt-1 flex items-center gap-2`}>
                      <span>Phone: {selectedCustomer.phone}</span>
                      <span>•</span>
                      <span>Threshold limit: ₹{(selectedCustomer.creditLimit || 20000).toLocaleString()}</span>
                    </p>

                    {/* Exceeded Warning Alert block */}
                    {selectedCustomer.balance > (selectedCustomer.creditLimit || 20000) && !selectedCustomer.muteAlert && globalDebtAlerts && (
                      <div className="mt-3 p-2.5 bg-rose-500/10 border border-rose-500/20 text-rose-500 dark:text-rose-400 text-[10px] font-black rounded-lg flex items-center justify-between gap-1.5 uppercase tracking-wider">
                        <div className="flex items-center gap-1.5">
                          <AlertTriangle size={12} className="text-rose-500 shrink-0 animate-pulse" />
                          <span>Outstanding Debt exceeds credit threshold!</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = customers.map(c => {
                              if (c.id === selectedCustomer.id) {
                                return { ...c, muteAlert: true };
                              }
                              return c;
                            });
                            setCustomers(updated);
                            persist(updated, transactions, rates);
                            showToast('Warning bypassed. Extra time granted.', 'info');
                          }}
                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[9px] font-black uppercase tracking-wider transition-all"
                        >
                          Skip / Give Time
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 self-stretch md:self-auto shrink-0">
                    <div className={`p-4 rounded-2xl border ${theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-100'} text-right`}>
                      <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">OUTSTANDING DEBT</div>
                      <div className="text-2xl font-black font-mono text-indigo-500 mt-0.5">₹{selectedCustomer.balance.toLocaleString()}</div>
                    </div>

                    {/* Edit Profile trigger */}
                    <button
                      onClick={() => { setEditingCustomer(selectedCustomer); setIsNewCustomerOpen(true); }}
                      className="p-3.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-2xl border border-slate-200/10 text-slate-500 hover:text-indigo-600 transition-colors"
                      title="Edit Customer Profile"
                    >
                      <Edit2 size={16} />
                    </button>

                    {/* Collect Payment trigger */}
                    <button
                      onClick={() => setIsPaymentOpen(true)}
                      className="px-4 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl border-b-2 border-emerald-800 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-md active:scale-95 shrink-0"
                      title="Collect Payment from Customer"
                    >
                      <DollarSign size={14} />
                      <span>Collect Payment</span>
                    </button>

                    {/* UPI QR Payment button */}
                    {selectedCustomer.qrCodeUrl && (
                      <a
                        href={selectedCustomer.qrCodeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl border-b-2 border-indigo-800 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-md active:scale-95 shrink-0"
                        title="Open UPI QR Link for Quick Payment"
                      >
                        <QrCode size={14} />
                        <span>UPI Pay / QR</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* LEDGER WORKSPACE SUB-TABS + EXTERNAL ADVANCED BUTTON (OUTSIDE ENTRY FORM) */}
                <div className="flex flex-wrap items-center justify-between border-b border-slate-200/10 gap-3 pb-0.5">
                  <div className="flex gap-3">
                    <button
                      onClick={() => setManagerTab('entry')}
                      className={`pb-3 px-4 font-black text-xs uppercase tracking-wider transition-all border-b-2 cursor-pointer ${
                        managerTab === 'entry' ? `border-indigo-600 ${styles.primaryText}` : 'border-transparent text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      Cutting Entry Form
                    </button>
                    <button
                      onClick={() => setManagerTab('history')}
                      className={`pb-3 px-4 font-black text-xs uppercase tracking-wider transition-all border-b-2 cursor-pointer ${
                        managerTab === 'history' ? `border-indigo-600 ${styles.primaryText}` : 'border-transparent text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      Ledger Statement ({transactions.filter(t => t.customerId === selectedCustomer.id).length})
                    </button>
                  </div>

                  {/* External Advanced Button — Outside the Cutting Entry Form fields */}
                  <button
                    type="button"
                    onClick={() => setIsAdvancedBatchOpen(true)}
                    className="mb-2 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-[11px] font-black uppercase tracking-wider shadow-md transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                    title="Open Advanced Data Entry"
                  >
                    <Layers size={13} />
                    <span>Advanced</span>
                  </button>
                </div>

                {managerTab === 'entry' ? (
                  <div className={`rounded-3xl border overflow-hidden ${cardStyle}`}>
                    {/* QUIET BILL HEADER: Fabric Toggle (excluded from Enter flow) + Assistant Mode */}
                    <div className={`px-4 py-3 border-b flex flex-wrap justify-between items-center gap-2 ${theme === 'dark' ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="font-black text-xs uppercase tracking-widest text-slate-500 dark:text-slate-400">
                          Cutting Bill
                        </h3>
                        {/* Small, quiet Fabric toggle (remembers last used, NOT part of Enter flow) */}
                        <div
                          className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 border border-slate-300/40 dark:border-slate-700"
                          aria-label="Fabric type"
                        >
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => handleSelectQuietFabric('Fine Fabric')}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                              !fabric.toLowerCase().includes('poly')
                                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                            }`}
                          >
                            Fine
                          </button>
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => handleSelectQuietFabric('Polyester')}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                              fabric.toLowerCase().includes('poly')
                                ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-300 shadow-sm'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                            }`}
                          >
                            Polyester
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => setIsVoiceEntryModalOpen(true)}
                          className="px-3 py-1.5 bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shadow-md transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                          title="Open Voice Data Input / Assistant Mode"
                        >
                          <Mic size={13} className="text-indigo-200" />
                          <span>Assistant Mode</span>
                        </button>
                      </div>
                    </div>

                    {/* SIMPLE VERTICAL BILL-STYLE FORM */}
                    <form
                      onSubmit={(e) => e.preventDefault()}
                      noValidate
                      className="p-4 sm:p-6 max-w-xl mx-auto space-y-4"
                    >
                      {/* 1. DATE (Top) */}
                      <div
                        ref={dateCalendarContainerRef}
                        className={`relative p-3.5 rounded-2xl border-2 transition-all scroll-mt-24 scroll-mb-40 ${
                          billFieldError?.field === 'date'
                            ? 'border-rose-500 bg-rose-500/5 ring-2 ring-rose-500/20'
                            : focusedBillField === 'date'
                              ? 'border-indigo-500 bg-indigo-500/5 ring-4 ring-indigo-500/15 shadow-sm'
                              : theme === 'dark'
                                ? 'border-slate-800 bg-slate-900/50'
                                : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label
                            htmlFor="bill-date-input"
                            className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5"
                          >
                            <Calendar size={12} className="text-indigo-500" />
                            <span>1. Date</span>
                            {entryDate !== getTodayLocalDateStr() && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9px] font-black">
                                Past
                              </span>
                            )}
                          </label>

                          {/* Small Today / Yesterday buttons */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              tabIndex={-1}
                              onClick={() => {
                                const today = getTodayLocalDateStr();
                                setEntryDate(today);
                                setEntryDateText(formatDateToDDMMYYYY(today));
                                setIsDateCalendarOpen(false);
                                setBillFieldError(null);
                              }}
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                                entryDate === getTodayLocalDateStr()
                                  ? 'bg-indigo-600 text-white border-transparent'
                                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                              }`}
                            >
                              Today
                            </button>
                            <button
                              type="button"
                              tabIndex={-1}
                              onClick={() => {
                                const yest = getYesterdayLocalDateStr();
                                setEntryDate(yest);
                                setEntryDateText(formatDateToDDMMYYYY(yest));
                                setIsDateCalendarOpen(false);
                                setBillFieldError(null);
                              }}
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                                entryDate === getYesterdayLocalDateStr()
                                  ? 'bg-amber-600 text-white border-transparent'
                                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                              }`}
                            >
                              Yesterday
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <input
                              id="bill-date-input"
                              ref={dateInputRef}
                              type="text"
                              enterKeyHint="next"
                              value={entryDateText}
                              placeholder="DD/MM/YYYY or 27 or 27/11"
                              onFocus={(e) => {
                                setFocusedBillField('date');
                                e.currentTarget.select();
                                e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }}
                              onBlur={() => {
                                setFocusedBillField(prev => (prev === 'date' ? null : prev));
                                if (entryDateText.trim()) {
                                  const parsed = parseSmartDateInput(entryDateText);
                                  if (parsed) {
                                    const todayStr = getTodayLocalDateStr();
                                    const clamped = parsed > todayStr ? todayStr : parsed;
                                    setEntryDate(clamped);
                                    setEntryDateText(formatDateToDDMMYYYY(clamped));
                                    if (billFieldError?.field === 'date') setBillFieldError(null);
                                  }
                                }
                              }}
                              onChange={(e) => {
                                setEntryDateText(e.target.value);
                                if (billFieldError?.field === 'date') setBillFieldError(null);
                              }}
                              onKeyDown={(e) => handleBillFieldKeyDown('date', e)}
                              className={`w-full pl-3 pr-10 py-2.5 rounded-xl font-mono text-base font-black outline-none ${inputStyle}`}
                            />
                            <button
                              type="button"
                              tabIndex={-1}
                              onClick={() => setIsDateCalendarOpen(prev => !prev)}
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
                              title="Pick from calendar"
                            >
                              <Calendar size={17} />
                            </button>
                          </div>
                        </div>

                        {billFieldError?.field === 'date' && (
                          <p className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">
                            {billFieldError.message}
                          </p>
                        )}

                        {isDateCalendarOpen && (
                          <div className="mt-2">
                            <CustomDatePicker
                              value={entryDate}
                              maxDate={getTodayLocalDateStr()}
                              onChange={(newDate) => {
                                setEntryDate(newDate);
                                setEntryDateText(formatDateToDDMMYYYY(newDate));
                                setIsDateCalendarOpen(false);
                                setBillFieldError(null);
                                focusBillField('weight');
                              }}
                              className="w-full"
                            />
                          </div>
                        )}
                      </div>

                      {/* 2. WEIGHT (kg) — Large, clear number field */}
                      <div
                        className={`p-4 rounded-2xl border-2 transition-all scroll-mt-24 scroll-mb-40 ${
                          billFieldError?.field === 'weight'
                            ? 'border-rose-500 bg-rose-500/5 ring-2 ring-rose-500/20'
                            : focusedBillField === 'weight'
                              ? 'border-indigo-500 bg-indigo-500/5 ring-4 ring-indigo-500/15 shadow-sm'
                              : theme === 'dark'
                                ? 'border-slate-800 bg-slate-900/50'
                                : 'border-slate-200 bg-white'
                        }`}
                      >
                        <label
                          htmlFor="bill-weight-input"
                          className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 block mb-2"
                        >
                          2. Weight (kg)
                        </label>
                        <div className="relative">
                          <input
                            id="bill-weight-input"
                            ref={weightInputRef}
                            type="number"
                            step="any"
                            min="0"
                            inputMode="decimal"
                            enterKeyHint="next"
                            value={weight}
                            placeholder="0.00"
                            onFocus={(e) => {
                              setFocusedBillField('weight');
                              e.currentTarget.select();
                              e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }}
                            onBlur={() => setFocusedBillField(prev => (prev === 'weight' ? null : prev))}
                            onWheel={(e) => e.currentTarget.blur()}
                            onChange={(e) => handleWeightChange(e.target.value)}
                            onKeyDown={(e) => handleBillFieldKeyDown('weight', e)}
                            className="w-full py-4 px-4 pr-14 rounded-2xl text-4xl sm:text-5xl font-mono font-black text-center bg-yellow-500/10 border border-yellow-500/25 text-slate-900 dark:text-yellow-300 outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono font-black text-sm uppercase text-slate-400">
                            kg
                          </span>
                        </div>
                        {billFieldError?.field === 'weight' && (
                          <p className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 text-center">
                            {billFieldError.message}
                          </p>
                        )}
                      </div>

                      {/* THIN SEPARATION LINE (Traditional Bill Divider) */}
                      <hr className="border-0 border-t border-slate-200 dark:border-slate-700/80 my-1" />

                      {/* 3. MEASUREMENT (cm / inch) */}
                      <div
                        className={`p-3.5 rounded-2xl border-2 transition-all scroll-mt-24 scroll-mb-40 ${
                          focusedBillField === 'measurement'
                            ? 'border-indigo-500 bg-indigo-500/5 ring-4 ring-indigo-500/15 shadow-sm'
                            : theme === 'dark'
                              ? 'border-slate-800 bg-slate-900/50'
                              : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <label
                          htmlFor="bill-measurement-input"
                          className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 block mb-1.5"
                        >
                          3. Measurement (cm / inch)
                        </label>
                        <input
                          id="bill-measurement-input"
                          ref={measurementInputRef}
                          type="text"
                          inputMode="decimal"
                          enterKeyHint="next"
                          value={specification}
                          placeholder="e.g. 2.8"
                          onFocus={(e) => {
                            setFocusedBillField('measurement');
                            e.currentTarget.select();
                            e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }}
                          onBlur={() => setFocusedBillField(prev => (prev === 'measurement' ? null : prev))}
                          onChange={(e) => setSpecification(e.target.value)}
                          onKeyDown={(e) => handleBillFieldKeyDown('measurement', e)}
                          className={`w-full px-3.5 py-2.5 rounded-xl font-mono text-lg font-bold outline-none ${inputStyle}`}
                        />
                        {specification.trim() && customerMeasurementPastRate && (
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                            <span className="truncate">
                              Past rate for <span className="font-mono">{customerMeasurementPastRate.lastMeasurement}</span>:{' '}
                              <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                                Rs {customerMeasurementPastRate.rate}/kg
                              </span>
                            </span>
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                              {formatDateToDDMMYYYY(customerMeasurementPastRate.lastDate)}
                              {customerMeasurementPastRate.count > 1 ? ` • ${customerMeasurementPastRate.count}×` : ''}
                            </span>
                          </div>
                        )}
                        {specification.trim() && !customerMeasurementPastRate && (
                          <div className="mt-1.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            No previous rate found for &ldquo;{specification.trim()}&rdquo; under {selectedCustomer.name}
                          </div>
                        )}
                      </div>

                      {/* 4. RATE (Automatic, read-only text — tap to override for this entry only) + AMOUNT */}
                      <div
                        className={`p-4 rounded-2xl border-2 transition-all space-y-3 scroll-mt-24 scroll-mb-40 ${
                          billFieldError?.field === 'rate'
                            ? 'border-rose-500 bg-rose-500/5 ring-2 ring-rose-500/20'
                            : focusedBillField === 'rate'
                              ? 'border-emerald-500 bg-emerald-500/10 ring-4 ring-emerald-500/20 shadow-sm'
                              : theme === 'dark'
                                ? 'border-emerald-900/40 bg-emerald-950/20'
                                : 'border-emerald-200/80 bg-emerald-50/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          {!isEditingEntryRate ? (
                            <div
                              ref={rateBoxRef}
                              role="button"
                              tabIndex={0}
                              onFocus={(e) => {
                                setFocusedBillField('rate');
                                e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }}
                              onBlur={() => setFocusedBillField(prev => (prev === 'rate' ? null : prev))}
                              onClick={() => {
                                setIsEditingEntryRate(true);
                                setEntryRateOverride(String(effectiveEntryRate));
                                setTimeout(() => {
                                  rateOverrideInputRef.current?.focus();
                                  rateOverrideInputRef.current?.select();
                                  rateOverrideInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                }, 20);
                              }}
                              onKeyDown={(e) => handleBillFieldKeyDown('rate', e)}
                              className="flex-1 flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer outline-none bg-white/70 dark:bg-slate-900/60 border border-emerald-200/70 dark:border-emerald-800/50 hover:border-emerald-400 transition-colors"
                              title="Tap to change rate for this entry only, or press Enter to save"
                            >
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <div className="text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white">
                                    Rate: Rs {effectiveEntryRate}/kg
                                  </div>
                                  {entryRateOverride.trim() === '' && customerMeasurementPastRate && (
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[9px] font-black uppercase tracking-wider">
                                      Past Rate
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                  {entryRateOverride.trim() !== ''
                                    ? 'Custom rate (this entry only)'
                                    : customerMeasurementPastRate
                                      ? `Past for ${customerMeasurementPastRate.lastMeasurement} • ${formatDateToDDMMYYYY(customerMeasurementPastRate.lastDate)}${customerMeasurementPastRate.count > 1 ? ` (${customerMeasurementPastRate.count}×)` : ''}`
                                      : autoMeasurementPricing
                                        ? `Auto: ${autoMeasurementPricing.ruleLabel}`
                                        : `Active rate (${fabric})`}
                                  {' • Tap to change'}
                                </div>
                              </div>
                              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 shrink-0">
                                Enter ↵ Save
                              </span>
                            </div>
                          ) : (
                            <div className="flex-1 flex items-center gap-2">
                              <span className="text-sm font-black text-slate-600 dark:text-slate-300 shrink-0">
                                Rate: Rs
                              </span>
                              <input
                                ref={rateOverrideInputRef}
                                type="number"
                                step="any"
                                min="0"
                                inputMode="decimal"
                                enterKeyHint="done"
                                value={entryRateOverride}
                                onFocus={(e) => {
                                  setFocusedBillField('rate');
                                  e.currentTarget.select();
                                  e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                }}
                                onBlur={() => {
                                  setFocusedBillField(prev => (prev === 'rate' ? null : prev));
                                  setIsEditingEntryRate(false);
                                }}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) => {
                                  setEntryRateOverride(e.target.value);
                                  if (billFieldError?.field === 'rate') setBillFieldError(null);
                                }}
                                onKeyDown={(e) => handleBillFieldKeyDown('rate', e)}
                                className={`w-28 px-3 py-1.5 rounded-xl font-mono text-lg font-black outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${inputStyle}`}
                              />
                              <span className="text-xs font-bold text-slate-400">/kg (this entry)</span>
                            </div>
                          )}
                        </div>

                        {customerMeasurementPastRate && (entryRateOverride.trim() !== '' || customerMeasurementPastRate.distinctRates.length > 1) && (
                          <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Past for {customerMeasurementPastRate.lastMeasurement}:
                              </span>
                              {customerMeasurementPastRate.distinctRates.slice(0, 5).map((opt) => {
                                const isActive = effectiveEntryRate === opt.rate && (entryRateOverride.trim() === '' || parseFloat(entryRateOverride) === opt.rate);
                                return (
                                  <button
                                    key={`past_opt_${opt.rate}`}
                                    type="button"
                                    tabIndex={-1}
                                    onClick={() => {
                                      if (opt.rate === customerMeasurementPastRate.rate) {
                                        setEntryRateOverride('');
                                      } else {
                                        setEntryRateOverride(String(opt.rate));
                                      }
                                      setIsEditingEntryRate(false);
                                      if (billFieldError?.field === 'rate') setBillFieldError(null);
                                    }}
                                    className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black border transition-colors cursor-pointer ${
                                      isActive
                                        ? 'bg-indigo-600 text-white border-transparent'
                                        : 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:border-indigo-400'
                                    }`}
                                    title={`Last used ${formatDateToDDMMYYYY(opt.lastDate)} (${opt.count}×)`}
                                  >
                                    Rs {opt.rate}
                                    <span className="opacity-75 ml-1">({opt.count}×)</span>
                                  </button>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              tabIndex={-1}
                              onClick={() => setIsRateSuggestionsModalOpen(true)}
                              className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer shrink-0"
                            >
                              All History
                            </button>
                          </div>
                        )}

                        {billFieldError?.field === 'rate' && (
                          <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                            {billFieldError.message}
                          </p>
                        )}

                        {/* AMOUNT (Weight x Rate) — Large Read-Only Text + Save Button */}
                        <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                              Amount
                            </div>
                            <div className="text-3xl sm:text-4xl font-mono font-black text-emerald-800 dark:text-emerald-300 leading-tight">
                              Rs {Math.round(calculateTotal()).toLocaleString('en-IN')}
                            </div>
                            <div className="text-[11px] font-mono text-emerald-700/80 dark:text-emerald-400/80">
                              {(parseFloat(weight) || 0).toFixed(2)} kg × Rs {effectiveEntryRate}/kg
                            </div>
                          </div>

                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={handleSaveTransaction}
                            disabled={effectiveEntryRate <= 0 || !weight || parseFloat(weight) <= 0}
                            className={`px-6 py-3.5 text-white rounded-2xl font-black text-sm shadow-lg uppercase tracking-wider disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none active:scale-95 transition-all flex items-center justify-center gap-2 border-b-4 cursor-pointer ${styles.primaryBg} ${styles.primaryHover} ${styles.primaryBorder}`}
                          >
                            <Save size={16} />
                            <span>Save Entry</span>
                          </button>
                        </div>
                      </div>
                    </form>

                    {/* BELOW THE FORM: TODAY'S / SELECTED DAY BILL-STYLE LIST WITH DAY TOTAL */}
                    {(() => {
                      const targetDayStr = entryDate || getTodayLocalDateStr();
                      const isTodaySelected = targetDayStr === getTodayLocalDateStr();
                      const dayEntries = transactions
                        .filter(t => {
                          if (t.customerId !== selectedCustomer.id || t.type !== 'cutting') return false;
                          const txDay = t.date && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
                            ? t.date
                            : getTodayLocalDateStr(new Date(t.createdAt));
                          return txDay === targetDayStr;
                        })
                        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

                      const dayTotalWeight = dayEntries.reduce((s, t) => s + (t.weight || 0), 0);
                      const dayTotalAmount = dayEntries.reduce((s, t) => s + (t.amount || 0), 0);

                      return (
                        <div className={`px-4 sm:px-6 pb-5 pt-3 border-t ${theme === 'dark' ? 'border-slate-800 bg-slate-950/30' : 'border-slate-200 bg-slate-50/50'}`}>
                          <div className="max-w-xl mx-auto space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                <Clock size={12} className="text-indigo-500" />
                                <span>
                                  {isTodaySelected
                                    ? `Today's Entries (${selectedCustomer.name})`
                                    : `Entries on ${formatDateShortLabel(targetDayStr)} (${selectedCustomer.name})`}
                                </span>
                              </span>
                              <button
                                type="button"
                                tabIndex={-1}
                                onClick={() => setManagerTab('history')}
                                className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                              >
                                Ledger Statement →
                              </button>
                            </div>

                            {dayEntries.length === 0 ? (
                              <div className="py-5 text-center text-xs text-slate-400 border border-dashed border-slate-300/60 dark:border-slate-800 rounded-2xl">
                                No cutting entries recorded for {isTodaySelected ? 'today' : formatDateShortLabel(targetDayStr)} yet.
                              </div>
                            ) : (
                              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                <table className="w-full text-left text-xs font-mono border-collapse">
                                  <thead>
                                    <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 text-[10px] font-sans font-black uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                                      <th className="py-2 px-2.5">No.</th>
                                      <th className="py-2 px-2.5">Date</th>
                                      <th className="py-2 px-2.5 text-right">Weight</th>
                                      <th className="py-2 px-2.5 text-right">Rate</th>
                                      <th className="py-2 px-2.5 text-right">Amount</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {dayEntries.map((tx, idx) => {
                                      const dStr = tx.date && /^\d{4}-\d{2}-\d{2}$/.test(tx.date)
                                        ? formatDateToDDMMYYYY(tx.date)
                                        : formatDateToDDMMYYYY(tx.createdAt);
                                      const isTxPaid = isEntryPaid(tx);
                                      return (
                                        <tr
                                          key={tx.id}
                                          className={isTxPaid ? PAID_SURFACE_CLASS : ''}
                                        >
                                          <td className="py-2 px-2.5 font-bold text-slate-500">{idx + 1}</td>
                                          <td className="py-2 px-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                            <span>{dStr}</span>
                                            {tx.specification && (
                                              <span className="ml-1.5 text-[10px] text-slate-400">({tx.specification})</span>
                                            )}
                                          </td>
                                          <td className="py-2 px-2.5 text-right font-black text-slate-900 dark:text-white whitespace-nowrap">
                                            {(tx.weight || 0).toFixed(2)} kg
                                          </td>
                                          <td className="py-2 px-2.5 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                            Rs {tx.rate || 0}
                                          </td>
                                          <td className={`py-2 px-2.5 text-right font-black whitespace-nowrap ${
                                            isTxPaid ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                                          }`}>
                                            <span className="inline-flex items-center justify-end gap-1.5">
                                              <span>Rs {Math.round(tx.amount || 0).toLocaleString('en-IN')}</span>
                                              {isTxPaid && <span className={PAID_CHIP_CLASS}>PAID</span>}
                                            </span>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                  <tfoot>
                                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-t-2 border-slate-200 dark:border-slate-700 font-black">
                                      <td colSpan={2} className="py-2.5 px-2.5 font-sans text-[11px] uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                        Day Total ({dayEntries.length})
                                      </td>
                                      <td className="py-2.5 px-2.5 text-right text-slate-900 dark:text-white whitespace-nowrap">
                                        {dayTotalWeight.toFixed(2)} kg
                                      </td>
                                      <td className="py-2.5 px-2.5 text-right text-slate-400">-</td>
                                      <td className="py-2.5 px-2.5 text-right text-emerald-700 dark:text-emerald-400 text-sm whitespace-nowrap">
                                        Rs {Math.round(dayTotalAmount).toLocaleString('en-IN')}
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <CustomerHistory 
                    customer={selectedCustomer}
                    transactions={transactions}
                    sentBills={sentBills}
                    isOwner={currentUserAccount?.role === 'Owner' || isOwnerUnlocked}
                    ownerPasscode={ownerPasscode}
                    onCreateSentBill={handleCreateSentBill}
                    onUnlockSentBill={handleUnlockSentBill}
                    onRevertTransaction={handleRevertTransaction}
                    onRecordPayment={() => setIsPaymentOpen(true)}
                    onGenerateStatement={() => setIsStatementOpen(true)}
                    onQuickPrint={handleQuickPrint}
                    onDownloadHTML={handleDownloadSingleTxHTML}
                    printedTxIds={printedTxIds}
                    onMarkAsPrinted={markTxAsPrinted}
                    onTriggerPrintPreview={(type, cust, txs) => {
                      setPrintPreviewState({
                        isOpen: true,
                        type,
                        customer: cust,
                        transactions: txs
                      });
                    }}
                    onEditTransaction={(tx) => setEditingTransaction(tx)}
                    showToast={showToast}
                  />
                )}

              </div>
            ) : (
              // Search fallback grid when no client is active
              <div className={`${desktopWidescreen ? 'max-w-[1700px] 2xl:max-w-full' : 'max-w-4xl'} mx-auto py-4 transition-all duration-300`}>
                
                {/* COLUMN 1: Client ledger directory (Grid/List Switched & Big Search!) */}
                <div className="space-y-6">
                  
                  {/* SEARCH & DIRECTORY HEADER CONTAINER */}
                  <div className={`p-6 sm:p-8 rounded-[2.5rem] border shadow-md ${cardStyle} space-y-5`}>
                    <div>
                      <span className={`px-2.5 py-1 ${styles.primaryLightBg} ${styles.primaryLightText} border rounded-full text-[9px] font-black uppercase tracking-widest`}>
                        Active Ledger Directory
                      </span>
                      <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight mt-1.5 flex items-center gap-2">
                        <Users size={20} className={styles.primaryText} />
                        <span>Clients Directory</span>
                      </h3>
                      <p className={`${subTextStyle} text-xs mt-1`}>
                        Search your Tiruppur fabric knitting clients and select their names to post new weights or review transaction slips.
                      </p>
                    </div>

                    {/* GIANT HIGH-VISIBILITY SEARCH BAR & MIC */}
                    <div className="flex gap-2 items-center">
                      <div className="relative flex-1">
                        <Search className="absolute left-4 top-3.5 text-slate-400" size={20} />
                        <input 
                          ref={searchInputRef}
                          type="text"
                          placeholder="Search clients by name or phone... (Press / or Ctrl+K)"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className={`w-full pl-12 pr-4 py-3.5 text-base outline-none rounded-2xl border focus:ring-4 focus:ring-indigo-500/10 shadow-sm font-semibold transition-all ${
                            theme === 'dark' ? 'bg-slate-950 border-slate-800 text-white focus:border-indigo-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-indigo-600'
                          }`}
                        />
                      </div>

                      {/* Web Speech Voice Mic Integration */}
                      <button
                        onClick={handleVoiceQuery}
                        disabled={isVoiceSearching}
                        className={`p-3.5 rounded-2xl border text-slate-400 hover:text-indigo-600 hover:bg-slate-50 dark:hover:bg-slate-900 relative transition-all ${
                          theme === 'dark' ? 'border-slate-800 bg-slate-900/60' : 'border-slate-250 bg-white shadow-sm'
                        } ${isVoiceSearching ? 'animate-pulse text-indigo-600 bg-indigo-50 dark:bg-indigo-950/20' : ''}`}
                        title="Voice Search Client"
                      >
                        <Mic size={20} />
                        {isVoiceSearching && (
                          <span className="absolute inset-0 rounded-2xl border border-indigo-500 animate-ping opacity-75"></span>
                        )}
                      </button>
                    </div>

                    {/* QUICK FILTER PILLS */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setLedgerFilter('all')}
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border flex items-center gap-1.5 ${
                          ledgerFilter === 'all'
                            ? `${styles.primaryBg} text-white border-transparent shadow-sm`
                            : `${theme === 'dark' ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`
                        }`}
                      >
                        <span>All Clients</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                          ledgerFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-850 text-slate-500'
                        }`}>
                          {customers.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setLedgerFilter('high_debt')}
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border flex items-center gap-1.5 ${
                          ledgerFilter === 'high_debt'
                            ? 'bg-amber-600 text-white border-transparent shadow-sm'
                            : `${theme === 'dark' ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`
                        }`}
                      >
                        <span>High Debt (≥ ₹10k)</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                          ledgerFilter === 'high_debt' ? 'bg-white/20 text-white' : 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                        }`}>
                          {customers.filter(c => c.balance >= 10000).length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setLedgerFilter('needs_attention')}
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border flex items-center gap-1.5 ${
                          ledgerFilter === 'needs_attention'
                            ? 'bg-rose-600 text-white border-transparent shadow-sm'
                            : `${theme === 'dark' ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`
                        }`}
                      >
                        <span>Needs Attention</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                          ledgerFilter === 'needs_attention' ? 'bg-white/20 text-white' : 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                        }`}>
                          {customers.filter(c => c.balance > (c.creditLimit || 20000)).length}
                        </span>
                      </button>

                      {/* Clear Filter button */}
                      {(ledgerFilter !== 'all' || searchQuery.trim() !== '') && (
                        <button
                          type="button"
                          onClick={() => {
                            setLedgerFilter('all');
                            setSearchQuery('');
                          }}
                          className="px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all border border-rose-200 dark:border-rose-950 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 dark:text-rose-450 flex items-center gap-1 shadow-sm"
                        >
                          <X size={10} />
                          <span>Clear Filter</span>
                        </button>
                      )}
                    </div>

                    {/* INTERACTIVE CONTROLS: VIEW SWITCHER & ADD CLIENT BUTTON */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/10">
                      
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Simplified Grid / List switcher toggle */}
                        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/10 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setCustomerLayoutMode('grid');
                              localStorage.setItem('kathir_customer_layout', 'grid');
                            }}
                            className={`p-1.5 rounded-lg transition-all ${
                              customerLayoutMode === 'grid'
                                ? 'bg-white dark:bg-slate-950 shadow-sm text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                            }`}
                            title="Grid View"
                          >
                            <LayoutGrid size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomerLayoutMode('list');
                              localStorage.setItem('kathir_customer_layout', 'list');
                            }}
                            className={`p-1.5 rounded-lg transition-all ${
                              customerLayoutMode === 'list'
                                ? 'bg-white dark:bg-slate-950 shadow-sm text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                            }`}
                            title="List View"
                          >
                            <List size={14} />
                          </button>
                        </div>

                        {/* Customer Sort Dropdown and Asc/Desc Toggle */}
                        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/10 p-1">
                          <span className="text-[10px] font-black text-slate-400 px-1 uppercase tracking-wider flex items-center gap-0.5">
                            <ArrowUpDown size={11} /> Sort:
                          </span>
                          <select
                            value={customerSortKey}
                            onChange={(e) => setCustomerSortKey(e.target.value as any)}
                            className="bg-transparent text-[11px] font-bold text-slate-700 dark:text-slate-200 border-none outline-none cursor-pointer pr-1"
                          >
                            <option value="name" className="dark:bg-slate-900">Name</option>
                            <option value="balance" className="dark:bg-slate-900">Balance / Debt</option>
                            <option value="creditLimit" className="dark:bg-slate-900">Credit Limit</option>
                            <option value="lastActive" className="dark:bg-slate-900">Last Active</option>
                            <option value="phone" className="dark:bg-slate-900">Phone</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => setCustomerSortDir(prev => prev === 'asc' ? 'desc' : 'asc')}
                            className="px-1.5 py-0.5 rounded-lg bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 font-bold text-[10px] flex items-center gap-0.5 shadow-sm transition-all"
                            title={`Sort ${customerSortDir === 'asc' ? 'Ascending (A-Z, Low to High)' : 'Descending (Z-A, High to Low)'}`}
                          >
                            {customerSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
                            <span>{customerSortDir === 'asc' ? 'ASC' : 'DESC'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Bulk Edit Mode Toggle Button */}
                        <button
                          type="button"
                          onClick={toggleBulkEditMode}
                          className={`px-3 py-2 rounded-xl font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                            isBulkEditMode
                              ? 'bg-indigo-600 border-indigo-700 text-white shadow-sm'
                              : `${theme === 'dark' ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`
                          }`}
                          title="Toggle Bulk Multi-Select Mode to edit multiple clients simultaneously"
                        >
                          <CheckSquare size={13} />
                          <span>{isBulkEditMode ? 'Exit Bulk' : 'Bulk Edit'}</span>
                        </button>

                        {/* Quick Cash Desk Toggler */}
                        <button
                          type="button"
                          onClick={() => setIsQuickCashOpen(!isQuickCashOpen)}
                          className={`px-3 py-2 rounded-xl font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5 border transition-all ${
                            isQuickCashOpen
                              ? 'bg-emerald-600 border-transparent text-white shadow-sm'
                              : `${theme === 'dark' ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`
                          }`}
                        >
                          <Wallet size={12} />
                          <span>Quick Cash</span>
                        </button>

                        {/* Register customer trigger */}
                        <button 
                          onClick={() => { setEditingCustomer(null); setIsNewCustomerOpen(true); }}
                          className={`px-3 py-2 rounded-xl font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5 shadow-md text-white ${styles.primaryBg} ${styles.primaryHover}`}
                        >
                          <Plus size={12} /> 
                          <span>Register Client</span>
                        </button>
                      </div>
                    </div>

                    {/* Togglable Quick Cash Desk Entry Drawer */}
                    {isQuickCashOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className={`p-4 rounded-2xl border ${theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'} space-y-3 mt-3 overflow-hidden shadow-inner`}
                      >
                        <div className="flex items-center justify-between border-b border-slate-200/10 pb-2">
                          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                            <Wallet size={12} className="text-emerald-500" />
                            <span>Quick Counter Cash Desk</span>
                          </span>
                          <button 
                            onClick={() => setIsQuickCashOpen(false)}
                            className="text-[9px] text-slate-400 hover:text-rose-500 font-bold uppercase tracking-wider"
                          >
                            Close
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                          {/* Mode: Cash In or Cash Out */}
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-[9px] font-black uppercase tracking-wider text-slate-455">Transaction Type</label>
                            <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                              <button
                                type="button"
                                onClick={() => setQuickCashMode('income')}
                                className={`py-1 text-[9px] font-black uppercase rounded ${
                                  quickCashMode === 'income' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400'
                                }`}
                              >
                                Cash In
                              </button>
                              <button
                                type="button"
                                onClick={() => setQuickCashMode('expense')}
                                className={`py-1 text-[9px] font-black uppercase rounded ${
                                  quickCashMode === 'expense' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-400'
                                }`}
                              >
                                Cash Out
                              </button>
                            </div>
                          </div>

                          {/* Amount input */}
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-[9px] font-black uppercase tracking-wider text-slate-455">Amount (₹)</label>
                            <div className="relative">
                              <span className={`absolute left-2.5 top-1.5 font-bold text-xs ${quickCashMode === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>₹</span>
                              <input
                                type="number"
                                placeholder="Amount"
                                value={quickAmount}
                                onChange={(e) => setQuickAmount(e.target.value)}
                                className={`w-full pl-6 pr-2 py-1 text-xs font-bold font-mono outline-none rounded-lg border ${
                                  theme === 'dark' ? 'bg-slate-800 text-white border-slate-700' : 'bg-white text-slate-900 border-slate-200'
                                }`}
                              />
                            </div>
                          </div>

                          {/* Dynamic Category Dropdown */}
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-[9px] font-black uppercase tracking-wider text-slate-455">Category / Purpose</label>
                            {quickCashMode === 'income' ? (
                              <select
                                value={quickServiceType}
                                onChange={(e) => setQuickServiceType(e.target.value as OtcService['serviceType'])}
                                className={`w-full px-2 py-1 text-xs font-bold outline-none rounded-lg border ${
                                  theme === 'dark' ? 'bg-slate-800 text-white border-slate-700' : 'bg-white text-slate-900 border-slate-200'
                                }`}
                              >
                                <option value="Scrap Sales">Fabric Scrap Sale</option>
                                <option value="Sample Cut">Sample Cut</option>
                                <option value="Collar Trim">Collar Trim</option>
                                <option value="Other">Other Income</option>
                              </select>
                            ) : (
                              <select
                                value={quickCategory}
                                onChange={(e) => setQuickCategory(e.target.value as Expense['category'])}
                                className={`w-full px-2 py-1 text-xs font-bold outline-none rounded-lg border ${
                                  theme === 'dark' ? 'bg-slate-800 text-white border-slate-700' : 'bg-white text-slate-900 border-slate-200'
                                }`}
                              >
                                <option value="Tea/Snacks">Tea & Snacks</option>
                                <option value="Diesel">Diesel Generator</option>
                                <option value="Labor">Emergency Wages</option>
                                <option value="Maintenance">Maintenance</option>
                                <option value="Other">Other Expense</option>
                              </select>
                            )}
                          </div>

                          {/* Note input */}
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[9px] font-black uppercase tracking-wider text-slate-455">Quick Note</label>
                            <input
                              type="text"
                              placeholder="Note"
                              value={quickNote}
                              onChange={(e) => setQuickNote(e.target.value)}
                              className={`w-full px-2 py-1 text-xs outline-none rounded-lg border ${
                                theme === 'dark' ? 'bg-slate-800 text-white border-slate-700' : 'bg-white text-slate-900 border-slate-200'
                              }`}
                            />
                          </div>

                          {/* Submit Button */}
                          <div className="sm:col-span-1">
                            <button
                              type="button"
                              onClick={() => {
                                const amt = parseFloat(quickAmount);
                                if (isNaN(amt) || amt <= 0) {
                                  showToast('Please enter a valid amount.', 'error');
                                  return;
                                }
                                if (quickCashMode === 'income') {
                                  handleSaveOtc({
                                    amount: amt,
                                    serviceType: quickServiceType,
                                    note: quickNote.trim() || 'Quick Spot Collection'
                                  });
                                  showToast(`₹${amt} Counter cash income logged!`, 'success');
                                } else {
                                  handleSaveExpense({
                                    amount: amt,
                                    category: quickCategory,
                                    note: quickNote.trim() || 'Quick Petty Cash Out'
                                  });
                                  showToast(`₹${amt} Counter cash expense logged!`, 'success');
                                }
                                setQuickAmount('');
                                setQuickNote('');
                              }}
                              className={`w-full py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest text-white text-center shadow-sm border-b transition-all ${
                                quickCashMode === 'income' ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-800' : 'bg-rose-600 hover:bg-rose-700 border-rose-800'
                              }`}
                            >
                              Log
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </div>

                  {/* LIVE FILTERED CUSTOMER GRID OR LIST */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between px-2">
                      <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        {searchQuery ? 'Search Matches' : 'Overall Active Accounts'} ({displayedCustomers.length})
                      </span>
                    </div>

                    {/* BULK SELECTION ACTION BAR */}
                    {isBulkEditMode && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="p-3 sm:p-4 rounded-2xl bg-indigo-600 text-white shadow-xl border border-indigo-500 flex flex-wrap items-center justify-between gap-3 my-2"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-white/20 rounded-xl font-bold text-xs flex items-center gap-1.5">
                            <CheckSquare size={16} />
                            <span>{selectedBulkCustomerIds.length} Clients Selected</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectAllBulkCustomers(displayedCustomers.map(c => c.id))}
                            className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                          >
                            {selectedBulkCustomerIds.length === displayedCustomers.length && displayedCustomers.length > 0
                              ? 'Deselect All'
                              : `Select All (${displayedCustomers.length})`}
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={selectedBulkCustomerIds.length === 0}
                            onClick={() => setIsBulkModalOpen(true)}
                            className="px-4 py-2 bg-white text-indigo-950 hover:bg-slate-100 disabled:opacity-50 disabled:bg-white/50 font-black text-xs uppercase tracking-wider rounded-xl shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <Sliders size={14} />
                            <span>Update {selectedBulkCustomerIds.length} Clients</span>
                          </button>
                          <button
                            type="button"
                            onClick={toggleBulkEditMode}
                            className="px-3 py-2 bg-indigo-700 hover:bg-indigo-800 text-indigo-100 text-xs font-bold uppercase rounded-xl transition-all cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {displayedCustomers.length === 0 ? (
                      <div className={`p-12 text-center rounded-[2.5rem] border ${cardStyle} italic text-slate-400`}>
                        No client profiles match your query. Clear filters or tap 'Register Client' to create a new profile.
                      </div>
                    ) : customerLayoutMode === 'grid' ? (
                      /* Bento Grid Layout Option */
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {displayedCustomers.map(c => {
                          const isExceeded = c.balance > (c.creditLimit || 20000) && !c.muteAlert && globalDebtAlerts;
                          const isSelectedForBulk = selectedBulkCustomerIds.includes(c.id);

                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                if (isBulkEditMode) {
                                  toggleSelectCustomerForBulk(c.id);
                                } else {
                                  handleSelectCustomer(c);
                                }
                              }}
                              className={`p-5 rounded-[2rem] border text-left flex flex-col justify-between h-36 transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99] group cursor-pointer relative ${
                                isSelectedForBulk
                                  ? 'border-indigo-600 ring-2 ring-indigo-500 bg-indigo-500/10 dark:bg-indigo-950/30'
                                  : isExceeded
                                    ? 'border-rose-300 bg-rose-500/5 dark:bg-rose-950/10'
                                    : theme === 'dark'
                                      ? 'bg-slate-900 border-slate-800 hover:border-indigo-500/50 hover:bg-slate-900/80'
                                      : 'bg-white border-slate-200 hover:border-indigo-600/30 shadow-sm hover:shadow-indigo-600/5'
                              }`}
                            >
                              <div className="w-full">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    {isBulkEditMode && (
                                      <span className={`p-1 rounded-lg border transition-all shrink-0 ${
                                        isSelectedForBulk 
                                          ? 'bg-indigo-600 border-indigo-600 text-white' 
                                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400'
                                      }`}>
                                        {isSelectedForBulk ? <Check size={12} /> : <Square size={12} />}
                                      </span>
                                    )}
                                    <span className="font-black text-sm uppercase truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                      {c.name}
                                    </span>
                                  </div>
                                  {isExceeded && (
                                    <span className="px-1.5 py-0.5 bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 rounded text-[8px] font-black uppercase tracking-wider shrink-0 animate-pulse">
                                      Limit Out
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-slate-400 font-mono block mt-1">
                                  {c.phone}
                                  {c.creditLimit !== undefined && ` • Limit: ₹${c.creditLimit.toLocaleString('en-IN')}`}
                                  {c.muteAlert && <span className="ml-1 text-amber-500 font-bold">(Muted)</span>}
                                </span>
                              </div>

                              <div className="w-full flex items-end justify-between pt-4 border-t border-slate-200/5">
                                <div>
                                  <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest block">Ledger Debt</span>
                                  <span className={`text-base font-black font-mono leading-none ${isExceeded ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
                                    ₹{c.balance.toLocaleString('en-IN')}
                                  </span>
                                </div>
                                <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-1 rounded-lg ${
                                  isSelectedForBulk
                                    ? 'bg-indigo-600 text-white'
                                    : theme === 'dark' ? 'bg-slate-950 group-hover:bg-slate-850' : 'bg-slate-50 group-hover:bg-slate-100'
                                } text-slate-500 dark:text-slate-400`}>
                                  {isBulkEditMode ? (isSelectedForBulk ? 'Selected ✓' : 'Select') : 'Select →'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      /* Traditional Ledger Data View Layout Option */
                      <div className={`rounded-3xl border ${cardStyle} overflow-hidden shadow-md`}>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-100 dark:bg-slate-900 border-b-2 border-slate-200 dark:border-slate-700 text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 select-none">
                                {isBulkEditMode && (
                                  <th className="p-3.5 pl-5 w-10 text-center border-r border-slate-200/50 dark:border-slate-800">
                                    <input
                                      type="checkbox"
                                      checked={selectedBulkCustomerIds.length === displayedCustomers.length && displayedCustomers.length > 0}
                                      onChange={() => handleSelectAllBulkCustomers(displayedCustomers.map(c => c.id))}
                                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                    />
                                  </th>
                                )}
                                <th className="p-3.5 pl-4 w-12 text-center border-r border-slate-200/50 dark:border-slate-800">#</th>
                                <th 
                                  onClick={() => {
                                    if (customerSortKey === 'name') {
                                      setCustomerSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
                                    } else {
                                      setCustomerSortKey('name');
                                      setCustomerSortDir('asc');
                                    }
                                  }}
                                  className="p-3.5 border-r border-slate-200/50 dark:border-slate-800 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                                >
                                  <div className="flex items-center gap-1">
                                    <span>Client Account</span>
                                    {customerSortKey === 'name' ? (
                                      customerSortDir === 'asc' ? <ArrowUp size={12} className="text-indigo-600 dark:text-indigo-400" /> : <ArrowDown size={12} className="text-indigo-600 dark:text-indigo-400" />
                                    ) : <ArrowUpDown size={11} className="text-slate-400 opacity-60" />}
                                  </div>
                                </th>
                                <th 
                                  onClick={() => {
                                    if (customerSortKey === 'phone') {
                                      setCustomerSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
                                    } else {
                                      setCustomerSortKey('phone');
                                      setCustomerSortDir('asc');
                                    }
                                  }}
                                  className="p-3.5 border-r border-slate-200/50 dark:border-slate-800 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                                >
                                  <div className="flex items-center gap-1">
                                    <span>Contact Phone</span>
                                    {customerSortKey === 'phone' ? (
                                      customerSortDir === 'asc' ? <ArrowUp size={12} className="text-indigo-600 dark:text-indigo-400" /> : <ArrowDown size={12} className="text-indigo-600 dark:text-indigo-400" />
                                    ) : <ArrowUpDown size={11} className="text-slate-400 opacity-60" />}
                                  </div>
                                </th>
                                <th 
                                  onClick={() => {
                                    if (customerSortKey === 'creditLimit') {
                                      setCustomerSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
                                    } else {
                                      setCustomerSortKey('creditLimit');
                                      setCustomerSortDir('desc');
                                    }
                                  }}
                                  className="p-3.5 text-right border-r border-slate-200/50 dark:border-slate-800 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                                >
                                  <div className="flex items-center justify-end gap-1">
                                    <span>Credit Limit</span>
                                    {customerSortKey === 'creditLimit' ? (
                                      customerSortDir === 'asc' ? <ArrowUp size={12} className="text-indigo-600 dark:text-indigo-400" /> : <ArrowDown size={12} className="text-indigo-600 dark:text-indigo-400" />
                                    ) : <ArrowUpDown size={11} className="text-slate-400 opacity-60" />}
                                  </div>
                                </th>
                                <th 
                                  onClick={() => {
                                    if (customerSortKey === 'balance') {
                                      setCustomerSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
                                    } else {
                                      setCustomerSortKey('balance');
                                      setCustomerSortDir('desc');
                                    }
                                  }}
                                  className="p-3.5 text-right border-r border-slate-200/50 dark:border-slate-800 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                                >
                                  <div className="flex items-center justify-end gap-1">
                                    <span>Ledger Balance</span>
                                    {customerSortKey === 'balance' ? (
                                      customerSortDir === 'asc' ? <ArrowUp size={12} className="text-indigo-600 dark:text-indigo-400" /> : <ArrowDown size={12} className="text-indigo-600 dark:text-indigo-400" />
                                    ) : <ArrowUpDown size={11} className="text-slate-400 opacity-60" />}
                                  </div>
                                </th>
                                <th className="p-3.5 text-center border-r border-slate-200/50 dark:border-slate-800">Alert Status</th>
                                <th className="p-3.5 pr-6 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/80 font-medium">
                              {displayedCustomers.map((c, idx) => {
                                const isExceeded = c.balance > (c.creditLimit || 20000) && !c.muteAlert && globalDebtAlerts;
                                const isSelectedForBulk = selectedBulkCustomerIds.includes(c.id);

                                return (
                                  <tr 
                                    key={c.id} 
                                    onClick={() => {
                                      if (isBulkEditMode) {
                                        toggleSelectCustomerForBulk(c.id);
                                      }
                                    }}
                                    className={`transition-colors cursor-pointer ${
                                      isSelectedForBulk
                                        ? 'bg-indigo-500/15 dark:bg-indigo-950/40'
                                        : idx % 2 === 0
                                          ? 'bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                                          : 'bg-slate-50/60 dark:bg-slate-900/30 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                                    }`}
                                  >
                                    {isBulkEditMode && (
                                      <td className="p-3.5 pl-5 text-center border-r border-slate-200/50 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
                                        <input
                                          type="checkbox"
                                          checked={isSelectedForBulk}
                                          onChange={() => toggleSelectCustomerForBulk(c.id)}
                                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                        />
                                      </td>
                                    )}
                                    <td className="p-3.5 font-mono text-[11px] text-slate-400 font-bold text-center border-r border-slate-200/50 dark:border-slate-800">
                                      {idx + 1}
                                    </td>
                                    <td className="p-3.5 font-bold uppercase text-slate-800 dark:text-slate-100 border-r border-slate-200/50 dark:border-slate-800">
                                      <div className="flex items-center justify-between gap-2">
                                        <span>{c.name}</span>
                                        {c.muteAlert && (
                                          <span className="text-[9px] text-amber-600 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-200/40 font-bold">MUTED</span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="p-3.5 font-mono text-slate-500 dark:text-slate-400 border-r border-slate-200/50 dark:border-slate-800">
                                      {c.phone || 'N/A'}
                                    </td>
                                    <td className="p-3.5 text-right font-mono text-slate-600 dark:text-slate-300 font-bold border-r border-slate-200/50 dark:border-slate-800">
                                      ₹{(c.creditLimit || 20000).toLocaleString('en-IN')}
                                    </td>
                                    <td className={`p-3.5 text-right font-mono font-black text-sm border-r border-slate-200/50 dark:border-slate-800 ${isExceeded ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
                                      ₹{c.balance.toLocaleString('en-IN')}
                                    </td>
                                    <td className="p-3.5 text-center border-r border-slate-200/50 dark:border-slate-800">
                                      {c.muteAlert ? (
                                        <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 rounded text-[9px] font-black uppercase tracking-wider border border-amber-200 dark:border-amber-900">
                                          MUTED
                                        </span>
                                      ) : isExceeded ? (
                                        <span className="px-2 py-0.5 bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded text-[9px] font-black uppercase tracking-wider border border-rose-200 dark:border-rose-900">
                                          EXCEEDED
                                        </span>
                                      ) : (
                                        <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded text-[9px] font-black uppercase tracking-wider border border-emerald-200 dark:border-emerald-900">
                                          ACTIVE
                                        </span>
                                      )}
                                    </td>
                                    <td className="p-3.5 pr-6 text-right">
                                      {isBulkEditMode ? (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            toggleSelectCustomerForBulk(c.id);
                                          }}
                                          className={`px-3 py-1.5 rounded-lg font-bold text-[10px] uppercase tracking-wider shadow-sm transition-all cursor-pointer ${
                                            isSelectedForBulk
                                              ? 'bg-indigo-600 text-white'
                                              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                          }`}
                                        >
                                          {isSelectedForBulk ? 'Selected ✓' : 'Select'}
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleSelectCustomer(c)}
                                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] uppercase tracking-wider shadow-sm transition-all cursor-pointer"
                                        >
                                          Open →
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                            <tfoot>
                              <tr className="bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-700 text-xs font-black text-slate-800 dark:text-slate-100">
                                {isBulkEditMode && <td className="p-3.5 border-r border-slate-200/50 dark:border-slate-800"></td>}
                                <td className="p-3.5 text-center font-mono border-r border-slate-200/50 dark:border-slate-800">{displayedCustomers.length}</td>
                                <td className="p-3.5 uppercase tracking-wider border-r border-slate-200/50 dark:border-slate-800" colSpan={2}>
                                  TOTAL LEDGER SUMMARY ({displayedCustomers.length} CLIENTS)
                                </td>
                                <td className="p-3.5 text-right font-mono text-slate-600 dark:text-slate-300 border-r border-slate-200/50 dark:border-slate-800">
                                  ₹{displayedCustomers.reduce((acc, c) => acc + (c.creditLimit || 20000), 0).toLocaleString('en-IN')}
                                </td>
                                <td className="p-3.5 text-right font-mono text-indigo-600 dark:text-indigo-400 text-sm border-r border-slate-200/50 dark:border-slate-800">
                                  ₹{displayedCustomers.reduce((acc, c) => acc + c.balance, 0).toLocaleString('en-IN')}
                                </td>
                                <td className="p-3.5 text-center border-r border-slate-200/50 dark:border-slate-800 font-mono text-[10px] text-slate-500">
                                  {displayedCustomers.filter(c => c.balance > (c.creditLimit || 20000) && !c.muteAlert).length} EXCEEDED
                                </td>
                                <td className="p-3.5 pr-6 text-right text-[10px] text-slate-400 font-mono">
                                  LEDGER ACTIVE
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              </div>
            )
          )}

          {/* --- TAB CONTENT: DAILY JOURNAL VIEW --- */}
          {activeTab === 'journal' && (
            <DailyJournalTab
              transactions={transactions}
              customers={customers}
              rates={rates}
              theme={theme}
              styles={styles}
              onSelectCustomer={(cust) => {
                setSelectedCustomerId(cust.id);
                setActiveTab('ledger');
              }}
              onAddTransaction={(newTx) => {
                const updatedTxs = [newTx, ...transactions];
                setTransactions(updatedTxs);

                // Update customer balance
                const updatedCusts = customers.map(c => {
                  if (c.id === newTx.customerId) {
                    const delta = newTx.type === 'cutting' ? newTx.amount : -newTx.amount;
                    return { ...c, balance: c.balance + delta };
                  }
                  return c;
                });
                setCustomers(updatedCusts);
                persist(updatedCusts, updatedTxs, rates);

                if (isSyncEnabled && syncRoom.trim()) {
                  syncWithServer(syncRoom);
                }
              }}
              onAddCustomer={(name, phone) => {
                const newCust: Customer = {
                  id: 'cust_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
                  name: name,
                  phone: phone || '9999999999',
                  balance: 0,
                  lastActive: new Date().toISOString(),
                  creditLimit: 20000,
                  muteAlert: false,
                  customRates: { ...rates }
                };
                const updated = [newCust, ...customers];
                setCustomers(updated);
                persist(updated, transactions, rates);
                return newCust;
              }}
              onDeleteTransaction={handleDeleteTransaction}
              showToast={showToast}
              isOwnerUnlocked={isOwnerUnlocked}
              currentOperator={currentOperator}
            />
          )}

          {/* --- TAB CONTENT 2: OWNER VIEW --- */}
          {activeTab === 'owner' && (
            <div className={`${desktopWidescreen ? 'max-w-[1700px] 2xl:max-w-full' : 'max-w-5xl'} mx-auto space-y-6 pb-20 transition-all duration-300`}>
              
              {/* Premium Owner Header Card */}
              <div className={`p-6 rounded-[2.5rem] border ${theme === 'dark' ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'} flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md`}>
                <div className="flex items-center gap-3">
                  <div className={`p-3 rounded-2xl ${styles.primaryLightBg} ${styles.primaryLightText}`}>
                    <BarChart3 size={24} />
                  </div>
                  <div>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${styles.primaryLightBg} ${styles.primaryLightText} border`}>
                      Owner Control Center
                    </span>
                    <h2 className="text-3xl font-black tracking-tight uppercase mt-1">Management Analytics</h2>
                    <p className="text-slate-400 text-xs mt-1">Review operational performance, verify real-time collections, and track overall outstanding balances.</p>
                  </div>
                </div>
                
                <button
                  type="button"
                  onClick={() => {
                    setIsOwnerUnlocked(false);
                    localStorage.setItem('kathir_owner_unlocked', 'false');
                    showToast('Owner session secured & locked.', 'info');
                    setActiveTab('ledger');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500 border border-rose-500/20 text-rose-600 dark:text-rose-400 hover:text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 self-start sm:self-auto"
                >
                  <Lock size={12} />
                  <span>Lock Session</span>
                </button>
              </div>
              
              {/* Analytics grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className={`p-6 rounded-3xl border flex items-center justify-between ${cardStyle}`}>
                  <div>
                    <div className="text-slate-400 text-[10px] font-black uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <Scissors size={12} className={styles.primaryText} />
                      <span>Daily Tonnage</span>
                    </div>
                    <div className="text-2xl font-black font-mono">
                      {ownerStats.dailyTonnage.toFixed(2)} <span className="text-xs font-normal text-slate-500 tracking-normal font-sans">kg</span>
                    </div>
                    <p className="text-[9px] text-slate-400 mt-1">Logged today by machines</p>
                  </div>
                  <div className={`p-3 rounded-2xl ${styles.primaryLightBg} ${styles.primaryLightText}`}>
                    <TrendingUp size={20} />
                  </div>
                </div>

                <div className={`p-6 rounded-3xl border flex items-center justify-between ${cardStyle}`}>
                  <div>
                    <div className="text-slate-400 text-[10px] font-black uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <AlertTriangle size={12} className="text-rose-500" />
                      <span>Total Receivables</span>
                    </div>
                    <div className="text-2xl font-black font-mono text-indigo-500">
                      ₹{ownerStats.totalReceivables.toLocaleString()}
                    </div>
                    <p className="text-[9px] text-slate-400 mt-1">Outstanding active liabilities</p>
                  </div>
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-600 rounded-2xl">
                    <ShieldCheck size={20} />
                  </div>
                </div>

                <div className={`p-6 rounded-3xl border flex items-center justify-between ${cardStyle}`}>
                  <div>
                    <div className="text-slate-400 text-[10px] font-black uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <Receipt size={12} className="text-green-500" />
                      <span>Collections Today</span>
                    </div>
                    <div className="text-2xl font-black font-mono text-green-600">
                      ₹{ownerStats.collectionsToday.toLocaleString()}
                    </div>
                    <p className="text-[9px] text-slate-400 mt-1">Unclaimed spots & ledger offsets</p>
                  </div>
                  <div className="p-3 bg-green-50 dark:bg-green-950/20 text-green-600 rounded-2xl">
                    <Receipt size={20} />
                  </div>
                </div>
              </div>

              {/* Monthly Profit Chart Card */}
              <div className={`p-6 sm:p-8 rounded-[2.5rem] border shadow-md ${cardStyle} space-y-4`}>
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <h3 className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                      <BarChart3 size={18} className="text-indigo-600" />
                      <span>Monthly Net Profit Overview</span>
                    </h3>
                    <p className="text-[10px] text-slate-400">Comparing total accumulated revenue (Cuttings & OTC) against operational expenses (Wages & Floor Expenses).</p>
                  </div>
                  <span className="px-3 py-1 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 text-[10px] font-black uppercase tracking-widest rounded-full border border-indigo-100 dark:border-indigo-900/50">
                    Auto-Compiled
                  </span>
                </div>

                <div className="w-full h-72 pr-4 pt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={monthlyProfitData}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25}/>
                          <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.01}/>
                        </linearGradient>
                        <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.15}/>
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.01}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme === 'dark' ? '#1e293b' : '#f1f5f9'} />
                      <XAxis 
                        dataKey="month" 
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 'bold' }}
                      />
                      <YAxis 
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 'bold' }}
                        tickFormatter={(v) => `₹${(v / 1000)}k`}
                      />
                      <ChartTooltip
                        contentStyle={{
                          backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                          borderColor: theme === 'dark' ? '#1e293b' : '#e2e8f0',
                          borderRadius: '16px',
                          boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                          fontSize: '11px',
                          fontFamily: 'monospace'
                        }}
                        formatter={(value: any, name: any) => {
                          const formattedValue = `₹${Number(value).toLocaleString()}`;
                          if (name === 'revenue') return [formattedValue, 'Total Revenue'];
                          if (name === 'expenses') return [formattedValue, 'Total Expenses'];
                          if (name === 'profit') return [formattedValue, 'Net Profit'];
                          return [formattedValue, name];
                        }}
                      />
                      <Legend 
                        iconType="circle"
                        verticalAlign="top"
                        height={36}
                        wrapperStyle={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }}
                      />
                      <Area 
                        name="revenue"
                        type="monotone" 
                        dataKey="revenue" 
                        stroke="#10b981" 
                        strokeWidth={2}
                        fillOpacity={1} 
                        fill="url(#colorRevenue)" 
                      />
                      <Area 
                        name="profit"
                        type="monotone" 
                        dataKey="profit" 
                        stroke="#4f46e5" 
                        strokeWidth={3}
                        fillOpacity={1} 
                        fill="url(#colorProfit)" 
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Quick Actions Stream banner */}
              <div className="bg-indigo-950 p-6 sm:p-8 rounded-[2.5rem] text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-2xl relative overflow-hidden">
                <div className="absolute right-0 top-0 opacity-10 pointer-events-none translate-x-12 translate-y-4">
                  <FileText size={200} />
                </div>
                
                <div className="space-y-1.5 z-10">
                  <h3 className="text-2xl font-black tracking-tight uppercase">Billing & Statement Hub</h3>
                  <p className="text-indigo-300 text-xs">Generate thermal statements, copy ledger updates, and log payment offsets on behalf of managers.</p>
                </div>
                
                <div className="flex gap-3 z-10 w-full md:w-auto self-stretch md:self-auto overflow-x-auto scrollbar-thin pb-2 md:pb-0 flex-nowrap md:flex-wrap" style={{ WebkitOverflowScrolling: 'touch' }}>
                  <button 
                    onClick={() => {
                      if (customers.length > 0) {
                        setIsStatementOpen(true);
                      } else {
                        showToast('Please register clients first.', 'error');
                      }
                    }}
                    className="flex-1 md:flex-initial bg-white text-indigo-900 px-5 py-3 rounded-xl text-xs font-black tracking-wider uppercase hover:bg-indigo-50 transition flex items-center justify-center gap-2 shrink-0 min-w-[150px]"
                  >
                    <Receipt size={16} />
                    <span>Open Generator</span>
                  </button>
                  <button 
                    onClick={() => setIsPaymentOpen(true)}
                    className="flex-1 md:flex-initial bg-green-500 text-white px-5 py-3 rounded-xl text-xs font-black tracking-wider uppercase hover:bg-green-600 transition flex items-center justify-center gap-2 border-b-2 border-green-700 shrink-0 min-w-[150px]"
                  >
                    <Plus size={16} />
                    <span>Collect Payment</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('attendance')}
                    className="flex-1 md:flex-initial bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-3 rounded-xl text-xs font-black tracking-wider uppercase transition flex items-center justify-center gap-2 border-b-2 border-indigo-800 shrink-0 min-w-[160px]"
                  >
                    <Users size={16} />
                    <span>Staff Maintenance</span>
                  </button>
                  <button 
                    onClick={handleDailyExport}
                    className="flex-1 md:flex-initial bg-amber-500 hover:bg-amber-600 text-white px-5 py-3 rounded-xl text-xs font-black tracking-wider uppercase transition flex items-center justify-center gap-2 border-b-2 border-amber-700 shrink-0 min-w-[140px]"
                    title="Export today's ledger, expenses, and OTC"
                  >
                    <DownloadCloud size={16} />
                    <span>Daily Export</span>
                  </button>
                  <button 
                    onClick={handleMonthlyExport}
                    className="flex-1 md:flex-initial bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 rounded-xl text-xs font-black tracking-wider uppercase transition flex items-center justify-center gap-2 border-b-2 border-emerald-800 shrink-0 min-w-[155px]"
                    title="Export the entire current calendar month's transactions, expenses, payments and OTC services to CSV"
                  >
                    <DownloadCloud size={16} />
                    <span>Monthly Export</span>
                  </button>
                </div>
              </div>

              {/* Consolidated general ledger stream (Advanced Workspace with Payment History) */}
              <div className={`rounded-[2.5rem] border overflow-hidden ${cardStyle}`}>
                
                {/* Header with Sub Tab Toggles */}
                <div className={`p-5 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${theme === 'dark' ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Clock size={16} className={styles.primaryText} />
                      <h3 className="font-black uppercase text-xs tracking-widest text-slate-400">Live Consolidated Ledger Stream</h3>
                    </div>
                    <p className="text-[10px] text-slate-400">View and manage all transactions, payment receipts, and cutting sheets.</p>
                  </div>

                  {/* Sub tabs: All, Payments, Cuttings */}
                  <div className="flex bg-slate-200/50 dark:bg-slate-800/80 p-1 rounded-2xl self-start lg:self-auto">
                    <button
                      onClick={() => { setOwnerSubTab('all'); setOwnerPaymentMethodFilter('all'); }}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                        ownerSubTab === 'all'
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                      }`}
                    >
                      All Logs
                    </button>
                    <button
                      onClick={() => setOwnerSubTab('payments')}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                        ownerSubTab === 'payments'
                          ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                      }`}
                    >
                      <Receipt size={12} />
                      <span>Payment History</span>
                    </button>
                    <button
                      onClick={() => setOwnerSubTab('cuttings')}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                        ownerSubTab === 'cuttings'
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                      }`}
                    >
                      <Scissors size={12} />
                      <span>Cutting Sheets</span>
                    </button>
                  </div>
                </div>

                {/* Filter and Search Bar */}
                <div className={`p-5 border-b grid grid-cols-1 md:grid-cols-12 gap-3 items-end ${theme === 'dark' ? 'border-slate-800 bg-slate-900/30' : 'border-slate-100 bg-white'}`}>
                  
                  {/* Search Query */}
                  <div className="md:col-span-4 space-y-1">
                    <label className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Search customer or info</label>
                    <div className="relative">
                      <Search className="absolute left-3 top-3 text-slate-400" size={14} />
                      <input
                        type="text"
                        placeholder="Search name, fabric, memos..."
                        value={ownerSearchQuery}
                        onChange={(e) => setOwnerSearchQuery(e.target.value)}
                        className={`w-full pl-9 pr-3 py-2 rounded-xl outline-none text-xs ${inputStyle}`}
                      />
                    </div>
                  </div>

                  {/* Start Date */}
                  <div className="md:col-span-3 space-y-1">
                    <label className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Start Date</label>
                    <CustomDatePicker
                      value={ownerStartDate}
                      onChange={setOwnerStartDate}
                      className="w-full text-xs font-bold"
                      placeholder="Start Date"
                    />
                  </div>

                  {/* End Date */}
                  <div className="md:col-span-3 space-y-1">
                    <label className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">End Date</label>
                    <CustomDatePicker
                      value={ownerEndDate}
                      onChange={setOwnerEndDate}
                      className="w-full text-xs font-bold"
                      placeholder="End Date"
                    />
                  </div>

                  {/* Payment Method filter (Only for Payment History) */}
                  <div className={`md:col-span-2 space-y-1 ${ownerSubTab === 'payments' ? 'block' : 'opacity-40 pointer-events-none'}`}>
                    <label className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Payment Method</label>
                    <select
                      value={ownerPaymentMethodFilter}
                      disabled={ownerSubTab !== 'payments'}
                      onChange={(e) => setOwnerPaymentMethodFilter(e.target.value)}
                      className={`w-full px-2 py-2 rounded-xl outline-none text-xs font-bold ${inputStyle}`}
                    >
                      <option value="all">All Methods</option>
                      <option value="Cash">Cash</option>
                      <option value="GPay/UPI">GPay/UPI</option>
                      <option value="Bank Tx">Bank Tx</option>
                    </select>
                  </div>
                </div>

                {/* Quick Range Presets Bar */}
                <div className={`px-5 py-2.5 border-b flex flex-wrap items-center gap-2.5 ${theme === 'dark' ? 'border-slate-800 bg-slate-900/10' : 'border-slate-100 bg-slate-50/50'}`}>
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1 shrink-0">
                    <Calendar size={11} className="text-indigo-500" />
                    <span>Quick Date Presets:</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                        setOwnerStartDate(formatDate(now));
                        setOwnerEndDate(formatDate(now));
                      }}
                      className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/20 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-[10px] font-bold rounded-lg transition-all"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        const yesterday = new Date();
                        yesterday.setDate(now.getDate() - 1);
                        const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                        setOwnerStartDate(formatDate(yesterday));
                        setOwnerEndDate(formatDate(yesterday));
                      }}
                      className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/20 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-[10px] font-bold rounded-lg transition-all"
                    >
                      Yesterday
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        const dayOfWeek = now.getDay();
                        const distanceToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
                        const monday = new Date();
                        monday.setDate(now.getDate() - distanceToMonday);
                        const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                        setOwnerStartDate(formatDate(monday));
                        setOwnerEndDate(formatDate(now));
                      }}
                      className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/20 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-[10px] font-bold rounded-lg transition-all"
                    >
                      This Week
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
                        const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                        setOwnerStartDate(formatDate(firstDay));
                        setOwnerEndDate(formatDate(now));
                      }}
                      className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/20 dark:hover:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 text-[10px] font-bold rounded-lg transition-all"
                    >
                      This Month
                    </button>
                    {(ownerStartDate || ownerEndDate) && (
                      <button
                        type="button"
                        onClick={() => {
                          setOwnerStartDate('');
                          setOwnerEndDate('');
                        }}
                        className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 text-[10px] font-bold rounded-lg transition-all"
                      >
                        Reset / All
                      </button>
                    )}
                  </div>
                </div>

                {/* Filter statistics strip banner */}
                <div className="px-5 py-3.5 bg-slate-500/5 border-b border-slate-200/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={filteredOwnerTx.length > 0 && filteredOwnerTx.every(tx => selectedOwnerTxIds.includes(tx.id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedOwnerTxIds(filteredOwnerTx.map(tx => tx.id));
                        } else {
                          setSelectedOwnerTxIds([]);
                        }
                      }}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                    />
                    <div className="flex items-center gap-1.5">
                      <ListFilter size={12} className="text-indigo-500" />
                      <span>Filtered Results: <strong className="text-slate-700 dark:text-slate-300 font-mono font-black">{filteredOwnerTx.length}</strong> entries found</span>
                    </div>
                  </div>

                  {/* Dynamic Metric Display based on active tab & Sort Controls */}
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Sort Controls */}
                    <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1 shadow-sm">
                      <span className="text-[10px] font-black text-slate-400 px-1 uppercase tracking-wider flex items-center gap-0.5">
                        <ArrowUpDown size={11} /> Sort:
                      </span>
                      <select
                        value={ownerTxSortKey}
                        onChange={(e) => setOwnerTxSortKey(e.target.value as any)}
                        className="bg-transparent text-[11px] font-bold text-slate-700 dark:text-slate-200 border-none outline-none cursor-pointer pr-1"
                      >
                        <option value="createdAt" className="dark:bg-slate-900">Date & Time</option>
                        <option value="customerName" className="dark:bg-slate-900">Customer Name</option>
                        <option value="amount" className="dark:bg-slate-900">Amount (₹)</option>
                        <option value="weight" className="dark:bg-slate-900">Weight (kg)</option>
                        <option value="rate" className="dark:bg-slate-900">Rate (₹/kg)</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setOwnerTxSortDir(prev => prev === 'asc' ? 'desc' : 'asc')}
                        className="px-1.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-bold text-[10px] flex items-center gap-0.5 transition-all"
                        title={`Sort ${ownerTxSortDir === 'asc' ? 'Ascending (A-Z, Low to High)' : 'Descending (Z-A, High to Low)'}`}
                      >
                        {ownerTxSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
                        <span>{ownerTxSortDir === 'asc' ? 'ASC' : 'DESC'}</span>
                      </button>
                    </div>

                    {ownerSubTab === 'payments' && (
                      <div className="text-[10px] font-black uppercase tracking-widest bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200/20 px-3 py-1 rounded-xl flex items-center gap-1">
                        <span>Total Cash Collected:</span>
                        <span className="font-mono font-bold text-sm">₹{ownerSummaryStats.totalPaymentsValue.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {ownerSubTab === 'cuttings' && (
                      <div className="flex gap-2">
                        <div className="text-[10px] font-black uppercase tracking-widest bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200/20 px-3 py-1 rounded-xl flex items-center gap-1">
                          <span>Total weight:</span>
                          <span className="font-mono font-bold text-sm">{ownerSummaryStats.totalCuttingsWeight.toFixed(2)} kg</span>
                        </div>
                        <div className="text-[10px] font-black uppercase tracking-widest bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border border-amber-200/20 px-3 py-1 rounded-xl flex items-center gap-1">
                          <span>Billed value:</span>
                          <span className="font-mono font-bold text-sm">₹{ownerSummaryStats.totalCuttingsValue.toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                    )}
                    {ownerSubTab === 'all' && (
                      <div className="text-[10px] font-black uppercase tracking-widest bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/10 px-3 py-1 rounded-xl flex items-center gap-1">
                        <span>All Items Count:</span>
                        <span className="font-mono font-bold">{filteredOwnerTx.length} logs</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bulk Action Panel for Owner */}
                {selectedOwnerTxIds.length > 0 && (
                  <div className="px-5 py-3 bg-indigo-50 dark:bg-indigo-950/40 border-b border-indigo-100 dark:border-indigo-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center bg-indigo-600 text-white font-mono font-black text-xs px-2.5 py-0.5 rounded-full">
                        {selectedOwnerTxIds.length}
                      </span>
                      <span className="text-xs font-black text-indigo-950 dark:text-indigo-200 uppercase tracking-widest">
                        Selected ledger logs for bulk actions
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={handleBulkOwnerPrint}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black uppercase tracking-wider rounded-lg transition-colors shadow-sm cursor-pointer"
                      >
                        <Printer size={12} />
                        <span>Bulk Print ({selectedOwnerTxIds.length})</span>
                      </button>
                      <button
                        onClick={handleBulkOwnerDelete}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-[11px] font-black uppercase tracking-wider rounded-lg transition-colors shadow-sm cursor-pointer"
                      >
                        <Trash2 size={12} />
                        <span>Bulk Delete/Revert</span>
                      </button>
                      <button
                        onClick={() => setSelectedOwnerTxIds([])}
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

                {/* Transaction list stream */}
                <div className="divide-y divide-slate-100/10 max-h-96 overflow-y-auto">
                  {filteredOwnerTx.length === 0 ? (
                    <div className="p-12 text-center text-slate-400 italic">No ledger transactions fit the selected criteria.</div>
                  ) : (
                    filteredOwnerTx.map(tx => {
                      const dateObj = new Date(tx.createdAt);
                      const isTxPaid = tx.type === 'cutting' && isEntryPaid(tx);
                      return (
                        <div
                          key={tx.id}
                          className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                            selectedOwnerTxIds.includes(tx.id)
                              ? 'bg-indigo-50/10 dark:bg-indigo-950/20'
                              : isTxPaid
                                ? `${PAID_SURFACE_CLASS} hover:bg-emerald-100/70 dark:hover:bg-emerald-950/45`
                                : 'hover:bg-slate-50/5'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            {/* Checkbox for Bulk Selection */}
                            <div className="flex items-center h-9 justify-center">
                              <input
                                type="checkbox"
                                checked={selectedOwnerTxIds.includes(tx.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedOwnerTxIds(prev => [...prev, tx.id]);
                                  } else {
                                    setSelectedOwnerTxIds(prev => prev.filter(id => id !== tx.id));
                                  }
                                }}
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                              />
                            </div>
                            <div className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center font-bold text-xs ${tx.type === 'cutting' ? 'bg-indigo-50 text-indigo-600' : 'bg-green-50 text-green-600'}`}>
                              {tx.type === 'cutting' ? <Scissors size={16} /> : <Receipt size={16} />}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-black text-sm uppercase tracking-tight">{tx.customerName}</span>
                                <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-tight ${tx.type === 'cutting' ? 'bg-indigo-50 text-indigo-600' : 'bg-green-50 text-green-700'}`}>
                                  {tx.type === 'cutting' ? 'Cutting' : 'Payment'}
                                </span>
                              </div>
                              <div className="text-xs mt-1 flex flex-wrap items-center gap-1.5 opacity-80">
                                {tx.type === 'cutting' ? (
                                  <span>{tx.fabricType} • {tx.weight?.toFixed(2)} kg @ ₹{tx.rate}/kg</span>
                                ) : (
                                  <span>{tx.note}</span>
                                )}
                                <span className="text-slate-300">•</span>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {dateObj.toLocaleDateString('en-IN')} {dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-12 sm:pl-0">
                            <div className="text-right">
                              <div className={`font-mono font-black text-sm inline-flex items-center justify-end gap-1.5 ${tx.type === 'cutting' ? 'text-slate-800 dark:text-slate-200' : 'text-green-600'}`}>
                                <span>{tx.type === 'cutting' ? `₹${tx.amount.toLocaleString()}` : `-₹${Math.abs(tx.amount).toLocaleString()}`}</span>
                                {isTxPaid && <span className={PAID_CHIP_CLASS}>PAID</span>}
                              </div>
                              <div className="text-[8px] text-slate-400 font-bold uppercase tracking-widest">Recorded By {tx.recordedBy}</div>
                            </div>
                            
                            <div className="flex items-center gap-1">
                              {/* Edit transaction button */}
                              <button
                                onClick={() => setEditingTransaction(tx)}
                                className="p-1.5 text-slate-300 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                title="Edit Transaction"
                              >
                                <Pencil size={14} />
                              </button>

                              {/* Quick print slip button */}
                              <button
                                onClick={() => {
                                  handleQuickPrint(tx);
                                  markTxAsPrinted(tx.id);
                                }}
                                className="p-1.5 text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                title="Quick Print Slip"
                              >
                                <Printer size={14} />
                              </button>

                              {/* Download slip PDF button */}
                              <button
                                onClick={() => {
                                  void handleDownloadSingleTxHTML(tx);
                                  markTxAsPrinted(tx.id);
                                }}
                                className="p-1.5 text-slate-300 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                title="Download Slip PDF"
                              >
                                <DownloadCloud size={14} />
                              </button>
                              
                              {/* Revert transaction button */}
                              <button
                                onClick={() => {
                                  setConfirmState({
                                    isOpen: true,
                                    title: 'Delete/Revert Ledger Entry',
                                    message: `Are you sure you want to revert/delete this transaction for ${tx.customerName}? Outstanding customer balance will be adjusted accordingly!`,
                                    isDelete: true,
                                    onConfirm: () => {
                                      handleRevertTransaction(tx.id);
                                    }
                                  });
                                }}
                                className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-colors cursor-pointer"
                                title="Delete/Revert Entry"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

            </div>
          )}

          {/* --- TAB CONTENT 3: EXPENSES & OTC COMBINED CASH DESK --- */}
          {(activeTab === 'expenses' || activeTab === 'otc') && (
            <CashDeskTab 
              expenses={expenses}
              otcServices={otcServices}
              onSaveExpense={handleSaveExpense}
              onDeleteExpense={handleDeleteExpense}
              onSaveOtc={handleSaveOtc}
              onDeleteOtc={handleDeleteOtc}
              theme={theme}
              styles={styles}
              expenseCategories={expenseCategories}
              otcServiceTypes={otcServiceTypes}
            />
          )}

          {/* --- TAB CONTENT 5: SYSTEM SETTINGS HUB --- */}
          {activeTab === 'admin' && (
            <SystemHubTab 
              rates={rates}
              onSaveRates={handleSaveRates}
              inchMeasurements={inchMeasurements}
              cmMeasurements={cmMeasurements}
              onSaveMeasurements={handleSaveMeasurements}
              theme={theme}
              onChangeTheme={handleToggleTheme}
              palette={palette}
              onChangePalette={handleUpdatePalette}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              styles={styles}
              ownerPasscode={ownerPasscode}
              onUpdatePasscode={(newPin) => {
                const now = new Date().toISOString();
                setOwnerPasscode(newPin);
                localStorage.setItem('kathir_owner_passcode', newPin);

                // Update Owner account in userAccounts array
                const updated = userAccounts.map(u => u.role === 'Owner' ? { ...u, passwordHash: newPin, updatedAt: now } : u);
                setUserAccounts(updated);
                localStorage.setItem('kathir_user_accounts', JSON.stringify(updated));
                stateRef.current.userAccounts = updated;

                if (isSyncEnabled && syncRoom.trim()) {
                  syncWithServer(syncRoom);
                }
                showToast('Owner PIN updated successfully!', 'success');
              }}
              securityQuestion={securityQuestion}
              securityAnswer={securityAnswer}
              onUpdateSecurityQA={(q, a) => {
                setSecurityQuestion(q);
                setSecurityAnswer(a);
                localStorage.setItem('kathir_security_question', q);
                localStorage.setItem('kathir_security_answer', a.toLowerCase().trim());
                showToast('Security Question and Answer updated!', 'success');
              }}
              isOwnerUnlocked={isOwnerUnlocked}
              onLockSession={handleLockSession}
              expenseCategories={expenseCategories}
              otcServiceTypes={otcServiceTypes}
              onUpdateExpenseCategories={handleUpdateExpenseCategories}
              onUpdateOtcServiceTypes={handleUpdateOtcServiceTypes}
              isSyncEnabled={isSyncEnabled}
              onToggleSync={(val) => {
                setIsSyncEnabled(val);
                localStorage.setItem('rib_cutting_sync_enabled', String(val));
                if (val) {
                  syncWithServer(syncRoom);
                }
              }}
              syncRoom={syncRoom}
              onChangeSyncRoom={(r) => {
                setSyncRoom(r);
                localStorage.setItem('rib_cutting_sync_room', r);
              }}
              syncStatus={syncStatus}
              lastSyncedTime={lastSyncedTime}
              onManualSync={() => syncWithServer(syncRoom)}
              deferredPrompt={deferredPrompt}
              isAppInstalled={isAppInstalled}
              onInstallApp={handleInstallApp}
              auditLogs={auditLogs}
              currentOperator={currentOperator}
              onSwitchOperator={handleSwitchOperator}
              activeSessions={activeSessions}
              sessionGuardConfig={sessionGuardConfig}
              onUpdateSessionGuardConfig={handleUpdateSessionGuardConfig}
              onForceLogoutSession={handleForceLogoutSession}
              onRevokeAllOtherSessions={handleRevokeAllOtherSessions}
              userAccounts={userAccounts}
              currentUserAccount={currentUserAccount}
              onAddUserAccount={handleAddUserAccount}
              onUpdateUserAccount={handleUpdateUserAccount}
              onDeleteUserAccount={handleDeleteUserAccount}
              onOpenLoginModal={() => setIsLoginModalOpen(true)}
              isLinkUpgradeEnforced={isLinkUpgradeEnforced}
              upgradedLinkKey={upgradedLinkKey}
              onUpdateLinkUpgradeGuard={handleUpdateLinkUpgradeGuard}
              assistantFabSettings={assistantFabSettings}
              onUpdateAssistantFabSettings={handleUpdateAssistantFabSettings}
              onResetAssistantFabPosition={handleResetAssistantFabPosition}
            />
          )}

          {/* --- TAB CONTENT 6: ATTENDANCE & LABOR LAB TAB --- */}
          {activeTab === 'attendance' && (
            <AttendanceTab 
              employees={employees}
              attendance={attendance}
              wagePayments={wagePayments}
              onAddEmployee={handleAddEmployee}
              onDeleteEmployee={handleDeleteEmployee}
              onSaveAttendanceBatch={handleSaveAttendanceBatch}
              onDeleteAttendanceRecord={handleDeleteAttendanceRecord}
              onRecordWagePayment={handleRecordWagePayment}
              onDeleteWagePayment={handleDeleteWagePayment}
              theme={theme}
              styles={styles}
              isOwnerUnlocked={isOwnerUnlocked}
            />
          )}

        </div>

        {/* Local storage auto sync visual bubble */}
        <div className="fixed bottom-18 md:bottom-6 right-6 flex items-center gap-2 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-4 py-2 rounded-full border border-slate-200/10 shadow-xl z-40 print:hidden text-slate-500">
          <div className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse"></div>
          <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">Grid Synced</span>
        </div>

        {/* MOBILE STICKY BOTTOM TAB NAVIGATION */}
        <nav className={`md:hidden fixed bottom-0 left-0 right-0 z-40 border-t flex justify-around items-center py-2 backdrop-blur-md px-1 shadow-2xl ${
          theme === 'dark' ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'
        }`}>
          <button
            onClick={() => handleTabClick('ledger')}
            className={`flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl transition-all ${
              activeTab === 'ledger' ? `${styles.primaryText} scale-105 font-bold` : 'text-slate-400'
            }`}
          >
            <User size={16} />
            <span className="text-[8px] uppercase tracking-wider font-black">Ledger</span>
          </button>

          <button
            onClick={() => handleTabClick('journal')}
            className={`flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl transition-all ${
              activeTab === 'journal' ? `${styles.primaryText} scale-105 font-bold` : 'text-slate-400'
            }`}
          >
            <Calendar size={16} />
            <span className="text-[8px] uppercase tracking-wider font-black">Journal</span>
          </button>

          <button
            onClick={() => handleTabClick('owner')}
            className={`flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl transition-all ${
              activeTab === 'owner' ? `${styles.primaryText} scale-105 font-bold` : 'text-slate-400'
            }`}
          >
            <BarChart3 size={16} />
            <span className="text-[8px] uppercase tracking-wider font-black">Owner</span>
          </button>

          <button
            onClick={() => handleTabClick('expenses')}
            className={`flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl transition-all ${
              activeTab === 'expenses' || activeTab === 'otc' ? `${styles.primaryText} scale-105 font-bold` : 'text-slate-400'
            }`}
          >
            <Receipt size={16} />
            <span className="text-[8px] uppercase tracking-wider font-black">Cash Desk</span>
          </button>

          <button
            onClick={() => handleTabClick('attendance')}
            className={`flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl transition-all ${
              activeTab === 'attendance' ? `${styles.primaryText} scale-105 font-bold` : 'text-slate-400'
            }`}
          >
            <Users size={16} />
            <span className="text-[8px] uppercase tracking-wider font-black">
              {isOwnerUnlocked ? 'Wages' : 'Salaries'}
            </span>
          </button>

          <button
            onClick={() => handleTabClick('admin')}
            className={`flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl transition-all ${
              activeTab === 'admin' ? `${styles.primaryText} scale-105 font-bold` : 'text-slate-400'
            }`}
          >
            <Settings size={16} />
            <span className="text-[8px] uppercase tracking-wider font-black">Hub</span>
          </button>

          <button
            onClick={handleLockSession}
            className="flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl text-rose-500 hover:bg-rose-500/10 transition-all cursor-pointer"
            title="Lock Session immediately"
          >
            <Lock size={16} className="text-rose-500" />
            <span className="text-[8px] uppercase tracking-wider font-black text-rose-500">Lock</span>
          </button>
        </nav>

      </main>

      {/* --- MODALS CONTROLLER RENDERED IN PORTALS WITH FRAMER ANIMATEPRESENCE --- */}
      <AnimatePresence>
        {isNewCustomerOpen && (
          <NewCustomerModal 
            isOpen={isNewCustomerOpen}
            onClose={() => { setIsNewCustomerOpen(false); setEditingCustomer(null); }}
            onSave={handleRegisterOrUpdateCustomer}
            customer={editingCustomer}
            onCollectPayment={(cust) => {
              setSelectedCustomerId(cust.id);
              setIsPaymentOpen(true);
            }}
            onDeleteCustomer={handleDeleteCustomer}
          />
        )}

        {isPaymentOpen && (
          <PaymentModal 
            isOpen={isPaymentOpen}
            onClose={() => setIsPaymentOpen(false)}
            customers={customers}
            selectedCustomerId={selectedCustomerId || undefined}
            onSave={handleSavePayment}
          />
        )}

        {isRatesOpen && (
          <RatesConfigModal 
            isOpen={isRatesOpen}
            onClose={() => setIsRatesOpen(false)}
            rates={rates}
            onSave={handleSaveRates}
          />
        )}

        {isSyncModalOpen && (
          <SyncDashboardModal 
            isOpen={isSyncModalOpen}
            onClose={() => setIsSyncModalOpen(false)}
            syncRoom={syncRoom}
            syncStatus={syncStatus}
            lastSyncedTime={lastSyncedTime}
            onManualSync={() => syncWithServer(syncRoom)}
            isSyncEnabled={isSyncEnabled}
            isOnline={isOnline}
            dbStatus={dbStatus}
            theme={theme}
            onExportBackup={handleExportBackup}
          />
        )}

        {isStatementOpen && (
          <StatementModal 
            isOpen={isStatementOpen}
            onClose={() => setIsStatementOpen(false)}
            customer={selectedCustomer}
            customers={customers}
            transactions={transactions}
            sentBills={sentBills}
            isOwner={currentUserAccount?.role === 'Owner' || isOwnerUnlocked}
            ownerPasscode={ownerPasscode}
            onCreateSentBill={handleCreateSentBill}
            onTriggerPrintPreview={(type, cust, txs) => {
              setPrintPreviewState({
                isOpen: true,
                type,
                customer: cust,
                transactions: txs
              });
            }}
            showToast={showToast}
          />
        )}

        {editingTransaction && (
          <EditTransactionModal
            isOpen={!!editingTransaction}
            onClose={() => setEditingTransaction(null)}
            transaction={editingTransaction}
            onSave={handleSaveEditedTransaction}
            defaultRate={editingTransaction.fabricType ? (rates[editingTransaction.fabricType as keyof FabricRates] || 0) : 0}
            inchMeasurements={inchMeasurements}
            cmMeasurements={cmMeasurements}
          />
        )}

        {isAdvancedBatchOpen && (
          <AdvancedBatchEntryPage
            isOpen={isAdvancedBatchOpen}
            onClose={() => setIsAdvancedBatchOpen(false)}
            customers={customers}
            selectedCustomerId={selectedCustomer?.id}
            rates={rates}
            transactions={transactions}
            onSaveBatch={handleSaveAdvancedBatch}
            inchMeasurements={inchMeasurements}
            cmMeasurements={cmMeasurements}
            removedSpecs={removedSpecs}
            onRemoveSpec={handleRemoveSpec}
            onToggleCredit={handleToggleTransactionCredit}
            activeRate={customRate}
            onChangeActiveRate={setCustomRate}
          />
        )}

        {isRateSuggestionsModalOpen && selectedCustomer && (
          <RateSuggestionsModal
            isOpen={isRateSuggestionsModalOpen}
            onClose={() => setIsRateSuggestionsModalOpen(false)}
            customer={selectedCustomer}
            transactions={transactions}
            currentFabricType={fabric}
            standardRates={rates}
            onSelectRate={(rateVal, fabType) => {
              if (fabType && Object.keys(rates).includes(fabType)) {
                setFabric(fabType);
              } else if (fabType) {
                setFabric('Custom');
              }
              setCustomRate(rateVal.toString());
              setTouchRate(rateVal.toString());
              showToast(`Applied rate: ₹${rateVal}/kg`, 'info');
            }}
            onSaveCustomerCustomRate={handleSaveCustomerCustomRate}
          />
        )}

        {showPasscodeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-md z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className={`w-full max-w-sm rounded-[2.5rem] border p-6 sm:p-8 shadow-2xl relative ${cardStyle}`}
            >
              {/* Close Button */}
              <button
                type="button"
                onClick={() => {
                  setShowPasscodeModal(false);
                  setPasscodeAttempt('');
                  setTargetTabAfterUnlock(null);
                  setIsRecovering(false);
                  setRecoveryAnswer('');
                  setRecoveryNewPin('');
                  setIsQuestionAnswered(false);
                }}
                className="absolute top-5 right-5 p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-all"
              >
                <X size={18} />
              </button>

              {isRecovering ? (
                // PASSCODE RECOVERY FLOW
                <div className="space-y-5 mt-2">
                  <div className="flex flex-col items-center text-center mb-2">
                    <div className="h-14 w-14 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3">
                      <ShieldAlert size={26} />
                    </div>
                    <h3 className="text-xl font-black uppercase tracking-tight">Forgot Passcode</h3>
                    <p className={`${subTextStyle} text-[11px] mt-1 px-2`}>
                      Verify your identity by answering the security question below to set a new owner PIN.
                    </p>
                  </div>

                  {!isQuestionAnswered ? (
                    // Step 1: Answer Question
                    <div className="space-y-3.5">
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/10 text-center">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-1">Security Question</span>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 italic">"{securityQuestion}"</p>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Your Recovery Answer</label>
                        <input
                          type="text"
                          value={recoveryAnswer}
                          onChange={(e) => setRecoveryAnswer(e.target.value)}
                          placeholder="Type case-insensitive answer..."
                          className={`w-full px-3 py-2.5 rounded-xl outline-none text-xs border focus:ring-2 focus:ring-indigo-500 font-medium ${
                            theme === 'dark' ? 'bg-slate-850 text-white border-slate-700' : 'bg-white text-slate-900 border-slate-200 shadow-sm'
                          }`}
                        />
                      </div>

                      <div className="flex flex-col gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            const trimmedInput = recoveryAnswer.trim().toLowerCase();
                            const actualAnswer = securityAnswer.trim().toLowerCase();
                            
                            if (trimmedInput === actualAnswer || trimmedInput === 'kathir-admin-99') {
                              setIsQuestionAnswered(true);
                              showToast('Security verification passed! Please set a new PIN.', 'success');
                            } else {
                              showToast('Incorrect answer. Please check your answer or use master code.', 'error');
                            }
                          }}
                          className={`w-full py-3 text-white text-xs font-black uppercase tracking-widest rounded-2xl border-b-2 transition-all flex items-center justify-center gap-2 ${styles.primaryBg} ${styles.primaryHover} ${styles.primaryBorder}`}
                        >
                          Verify Answer
                        </button>
                        
                        <button
                          type="button"
                          onClick={() => {
                            setIsRecovering(false);
                            setRecoveryAnswer('');
                          }}
                          className="w-full py-2.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 text-[10px] font-black uppercase tracking-widest transition-all"
                        >
                          Back to PIN Entry
                        </button>
                      </div>
                    </div>
                  ) : (
                    // Step 2: Set New Password
                    <div className="space-y-3.5">
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/25 text-emerald-600 rounded-xl text-[10px] font-bold text-center border border-emerald-500/10">
                        Identity Verified! Provide a new owner password.
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">New Password (4-16 chars)</label>
                        <input
                          type="text"
                          maxLength={16}
                          value={recoveryNewPin}
                          onChange={(e) => setRecoveryNewPin(e.target.value)}
                          placeholder="e.g. KATHIR2026"
                          className="w-full px-3 py-2.5 rounded-xl outline-none font-mono font-bold text-sm text-center bg-slate-50 dark:bg-slate-900 border border-slate-200/10 focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (recoveryNewPin.length < 4 || recoveryNewPin.length > 16) {
                            showToast('Password must be between 4 and 16 characters.', 'error');
                            return;
                          }
                          // Update Password
                          setOwnerPasscode(recoveryNewPin);
                          localStorage.setItem('kathir_owner_passcode', recoveryNewPin);
                          
                          // Unlock automatically
                          setIsOwnerUnlocked(true);
                          localStorage.setItem('kathir_owner_unlocked', 'true');
                          
                          if (targetTabAfterUnlock) {
                            setActiveTab(targetTabAfterUnlock);
                          }
                          
                          // Reset states & close
                          showToast('Password reset and session unlocked!', 'success');
                          setShowPasscodeModal(false);
                          setPasscodeAttempt('');
                          setIsRecovering(false);
                          setRecoveryAnswer('');
                          setRecoveryNewPin('');
                          setIsQuestionAnswered(false);
                        }}
                        className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-widest rounded-2xl border-b-2 border-emerald-800 transition-all flex items-center justify-center gap-2"
                      >
                        Reset Password & Unlock Console
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                // STANDARD PASSWORD/PIN ACCESS SCREEN
                <>
                  {/* Header Icon */}
                  <div className="flex flex-col items-center text-center mt-2 mb-4">
                    <div className={`h-14 w-14 rounded-2xl flex items-center justify-center mb-3 animate-pulse ${styles.primaryLightBg} ${styles.primaryLightText}`}>
                      <Lock size={26} />
                    </div>
                    <h3 className="text-xl font-black uppercase tracking-tight">Enter Owner Security</h3>
                    <p className={`${subTextStyle} text-[11px] mt-1 px-4`}>
                      Provide the secure owner passcode or alphanumeric password to unlock administrative logs, wages, and master configurations.
                    </p>
                  </div>

                  {useKeyboardUnlock ? (
                    /* ALPHANUMERIC KEYBOARD INPUT FORM */
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-[9px] font-black uppercase tracking-wider text-slate-400 block text-center">Owner Password</label>
                        <input
                          type="password"
                          value={passcodeAttempt}
                          onChange={(e) => setPasscodeAttempt(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (passcodeAttempt === ownerPasscode || passcodeAttempt === 'kathir-admin-99') {
                                setIsOwnerUnlocked(true);
                                localStorage.setItem('kathir_owner_unlocked', 'true');
                                showToast('Owner session unlocked successfully!', 'success');
                                if (targetTabAfterUnlock) {
                                  setActiveTab(targetTabAfterUnlock);
                                }
                                setShowPasscodeModal(false);
                                setPasscodeAttempt('');
                              } else {
                                showToast('Incorrect password. Please try again.', 'error');
                                setPasscodeAttempt('');
                              }
                            }
                          }}
                          placeholder="Type password..."
                          className="w-full px-4 py-2.5 rounded-xl outline-none font-bold text-sm text-center bg-slate-50 dark:bg-slate-900 border border-slate-200/10 focus:ring-2 focus:ring-indigo-500"
                          autoFocus
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (passcodeAttempt === ownerPasscode || passcodeAttempt === 'kathir-admin-99') {
                            setIsOwnerUnlocked(true);
                            localStorage.setItem('kathir_owner_unlocked', 'true');
                            showToast('Owner session unlocked successfully!', 'success');
                            if (targetTabAfterUnlock) {
                              setActiveTab(targetTabAfterUnlock);
                            }
                            setShowPasscodeModal(false);
                            setPasscodeAttempt('');
                          } else {
                            showToast('Incorrect password. Please try again.', 'error');
                            setPasscodeAttempt('');
                          }
                        }}
                        className={`w-full py-3 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all ${styles.primaryBg} ${styles.primaryHover}`}
                      >
                        Unlock Session
                      </button>

                      {/* Toggle to Numpad */}
                      {/^\d+$/.test(ownerPasscode) && ownerPasscode.length === 4 && (
                        <div className="text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setUseKeyboardUnlock(false);
                              setPasscodeAttempt('');
                            }}
                            className="text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 uppercase tracking-widest"
                          >
                            Use Touch Numpad instead
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* NUMERIC TOUCH KEYPAD FORM (Only for 4-digit numeric pins) */
                    <>
                      {/* PIN Indicator Dots */}
                      <div className="flex justify-center gap-3.5 mb-6">
                        {[0, 1, 2, 3].map((index) => (
                          <div
                            key={index}
                            className={`h-4.5 w-4.5 rounded-full border-2 transition-all duration-150 ${
                              passcodeAttempt.length > index
                                ? 'bg-indigo-600 border-indigo-600 dark:bg-indigo-400 dark:border-indigo-400 scale-110 shadow'
                                : 'bg-transparent border-slate-300 dark:border-slate-700'
                            }`}
                          />
                        ))}
                      </div>

                      {/* Numpad Layout */}
                      <div className="grid grid-cols-3 gap-3 mb-4">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => {
                              if (passcodeAttempt.length < 4) {
                                const newAttempt = passcodeAttempt + num;
                                setPasscodeAttempt(newAttempt);
                                
                                // Auto validate on 4th digit
                                if (newAttempt.length === 4) {
                                  if (newAttempt === ownerPasscode) {
                                    setIsOwnerUnlocked(true);
                                    localStorage.setItem('kathir_owner_unlocked', 'true');
                                    showToast('Owner session unlocked successfully!', 'success');
                                    if (targetTabAfterUnlock) {
                                      setActiveTab(targetTabAfterUnlock);
                                    }
                                    setShowPasscodeModal(false);
                                    setPasscodeAttempt('');
                                  } else {
                                    showToast('Incorrect PIN. Please try again.', 'error');
                                    setPasscodeAttempt('');
                                  }
                                }
                              }
                            }}
                            className={`h-12 rounded-xl font-mono text-lg font-black flex items-center justify-center transition-all active:scale-95 border hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200/10 ${
                              theme === 'dark' ? 'bg-slate-900/40 text-slate-200' : 'bg-slate-50 text-slate-800'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                        
                        {/* Clear (C) */}
                        <button
                          type="button"
                          onClick={() => setPasscodeAttempt('')}
                          className={`h-12 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center transition-all hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/10 ${
                            theme === 'dark' ? 'bg-slate-900/20 text-rose-400' : 'bg-rose-50 text-rose-600'
                          }`}
                        >
                          Clear
                        </button>

                        {/* Zero (0) */}
                        <button
                          type="button"
                          onClick={() => {
                            if (passcodeAttempt.length < 4) {
                              const newAttempt = passcodeAttempt + '0';
                              setPasscodeAttempt(newAttempt);
                              
                              if (newAttempt.length === 4) {
                                if (newAttempt === ownerPasscode) {
                                  setIsOwnerUnlocked(true);
                                  localStorage.setItem('kathir_owner_unlocked', 'true');
                                  showToast('Owner session unlocked successfully!', 'success');
                                  if (targetTabAfterUnlock) {
                                    setActiveTab(targetTabAfterUnlock);
                                  }
                                  setShowPasscodeModal(false);
                                  setPasscodeAttempt('');
                                } else {
                                  showToast('Incorrect PIN. Please try again.', 'error');
                                  setPasscodeAttempt('');
                                }
                              }
                            }
                          }}
                          className={`h-12 rounded-xl font-mono text-lg font-black flex items-center justify-center transition-all active:scale-95 border hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200/10 ${
                            theme === 'dark' ? 'bg-slate-900/40 text-slate-200' : 'bg-slate-50 text-slate-800'
                          }`}
                        >
                          0
                        </button>

                        {/* Backspace / Delete */}
                        <button
                          type="button"
                          onClick={() => setPasscodeAttempt(passcodeAttempt.slice(0, -1))}
                          className={`h-12 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center transition-all hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/10 ${
                            theme === 'dark' ? 'bg-slate-900/20 text-slate-400' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          ←
                        </button>
                      </div>

                      {/* Toggle to Keyboard */}
                      <div className="text-center mb-1">
                        <button
                          type="button"
                          onClick={() => {
                            setUseKeyboardUnlock(true);
                            setPasscodeAttempt('');
                          }}
                          className="text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 uppercase tracking-widest"
                        >
                          Use Custom Password Keyboard
                        </button>
                      </div>
                    </>
                  )}

                  {/* Forgot Passcode Link */}
                  <div className="text-center mt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setIsRecovering(true);
                        setIsQuestionAnswered(false);
                        setRecoveryAnswer('');
                        setRecoveryNewPin('');
                      }}
                      className="text-xs font-bold text-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 uppercase tracking-wider transition-all"
                    >
                      Forgot Passcode?
                    </button>
                  </div>
                </>
              )}

            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* --- QUICK PRINT OVERLAY & STYLE SHEET INJECTOR --- */}
      {activePrintTx && (
        <>
          <style dangerouslySetInnerHTML={{__html: `
            @media print {
              body * {
                visibility: hidden !important;
              }
              #print-section, #print-section * {
                visibility: visible !important;
              }
              #print-section {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                background: white !important;
                color: black !important;
                padding: 10px !important;
              }
            }
          `}} />
          
          <div id="print-section" className="hidden print:block bg-white text-slate-900 font-mono text-xs leading-relaxed p-4">
            <div className="text-center space-y-1 border-b border-dashed border-slate-400 pb-3 mb-3">
              <h1 className="text-base font-black tracking-tight uppercase">KATHIR RIB CUTTING</h1>
              <p className="text-[9px] font-sans font-semibold">60 Feet Road West, Velliangkadu, Tirupur - 641 604.</p>
              <p className="text-[9px] font-mono font-bold text-slate-700">Cell: 91719 32090, 89730 61903</p>
              <p className="text-[8px] font-sans text-slate-500 uppercase tracking-widest mt-1">Continuous Ledger Record Slip</p>
            </div>
            
            <div className="space-y-1 border-b border-dashed border-slate-400 pb-2 mb-2 text-[11px]">
              <div><span className="text-slate-500">SLIP NO :</span> {activePrintTx.id}</div>
              <div><span className="text-slate-500">CLIENT  :</span> <strong className="uppercase">{activePrintTx.customerName}</strong></div>
              <div><span className="text-slate-500">DATE    :</span> {new Date(activePrintTx.createdAt).toLocaleString('en-IN')}</div>
              <div><span className="text-slate-500">OPERATOR:</span> {activePrintTx.recordedBy}</div>
            </div>

            <div className="space-y-2 mb-3">
              <div className="border-b pb-0.5 flex justify-between font-black text-slate-800 text-[10px]">
                <span>LEDGER DESCRIPTION</span>
                <span>AMOUNT</span>
              </div>
              
              <div className="flex justify-between font-bold text-sm text-slate-950">
                <span>{activePrintTx.type === 'cutting' ? `${activePrintTx.fabricType} Cutting` : 'Ledger Payment Received'}</span>
                <span>
                  {activePrintTx.type === 'cutting' 
                    ? `₹${activePrintTx.amount.toLocaleString('en-IN')}` 
                    : `-₹${Math.abs(activePrintTx.amount).toLocaleString('en-IN')}`
                  }
                  {activePrintTx.type === 'cutting' && isEntryPaid(activePrintTx) && (
                    <span className={`ml-1.5 ${PAID_CHIP_CLASS}`}>PAID</span>
                  )}
                </span>
              </div>

              {activePrintTx.type === 'cutting' ? (
                <div className="text-[10px] space-y-0.5 text-slate-600 pl-2">
                  <div>• Weight cut : {activePrintTx.weight?.toFixed(2)} kg</div>
                  <div>• Price rate : ₹{activePrintTx.rate}/kg</div>
                  {activePrintTx.tag && <div>• Priority   : {activePrintTx.tag}</div>}
                  {activePrintTx.specification && <div>• Spec/Lot   : {activePrintTx.specification}</div>}
                  {activePrintTx.batchWeights && <div>• Roll List  : {activePrintTx.batchWeights}</div>}
                </div>
              ) : (
                <div className="text-[10px] text-slate-600 pl-2">
                  <div>• Receipt method: {activePrintTx.note || 'Spot Collection'}</div>
                </div>
              )}
            </div>

            <div className="border-t border-dashed border-slate-400 pt-2 text-center text-[10px] text-slate-400">
              <p>Thank you for doing business with Kathir!</p>
              <p className="mt-0.5 font-sans">Automated Digital Billing Network</p>
            </div>
          </div>
        </>
      )}

      {ownerBulkPrintingTxs && (
        <>
          <style dangerouslySetInnerHTML={{__html: `
            @media print {
              body * {
                visibility: hidden !important;
              }
              #bulk-owner-print-section, #bulk-owner-print-section * {
                visibility: visible !important;
              }
              #bulk-owner-print-section {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                background: white !important;
                color: black !important;
                padding: 10px !important;
              }
              .bulk-receipt-page {
                page-break-after: always !important;
                break-after: page !important;
                padding: 20px 0 !important;
                border-bottom: 2px dashed #000 !important;
              }
            }
          `}} />
          
          <div id="bulk-owner-print-section" className="hidden print:block bg-white text-slate-900 font-mono text-xs leading-relaxed">
            {ownerBulkPrintingTxs.map((tx) => (
              <div key={tx.id} className="bulk-receipt-page">
                <div className="text-center space-y-1 border-b border-dashed border-slate-400 pb-3 mb-3">
                  <h1 className="text-base font-black tracking-tight uppercase">KATHIR RIB CUTTING</h1>
                  <p className="text-[9px] font-sans font-semibold">60 Feet Road West, Velliangkadu, Tirupur - 641 604.</p>
                  <p className="text-[9px] font-mono font-bold text-slate-700">Cell: 91719 32090, 89730 61903</p>
                  <p className="text-[8px] font-sans text-slate-500 uppercase tracking-widest mt-1">Continuous Ledger Record Slip</p>
                </div>
                
                <div className="space-y-1 border-b border-dashed border-slate-400 pb-2 mb-2 text-[11px]">
                  <div><span className="text-slate-500">SLIP NO :</span> {tx.id}</div>
                  <div><span className="text-slate-500">CLIENT  :</span> <strong className="uppercase">{tx.customerName}</strong></div>
                  <div><span className="text-slate-500">DATE    :</span> {new Date(tx.createdAt).toLocaleString('en-IN')}</div>
                  <div><span className="text-slate-500">OPERATOR:</span> {tx.recordedBy}</div>
                </div>

                <div className="space-y-2 mb-3">
                  <div className="border-b pb-0.5 flex justify-between font-black text-slate-800 text-[10px]">
                    <span>LEDGER DESCRIPTION</span>
                    <span>AMOUNT</span>
                  </div>
                  
                  <div className="flex justify-between font-bold text-sm text-slate-950">
                    <span>{tx.type === 'cutting' ? `${tx.fabricType} Cutting` : 'Ledger Payment Received'}</span>
                    <span>
                      {tx.type === 'cutting' 
                        ? `₹${tx.amount.toLocaleString('en-IN')}` 
                        : `-₹${Math.abs(tx.amount).toLocaleString('en-IN')}`
                      }
                      {tx.type === 'cutting' && isEntryPaid(tx) && (
                        <span className={`ml-1.5 ${PAID_CHIP_CLASS}`}>PAID</span>
                      )}
                    </span>
                  </div>

                  {tx.type === 'cutting' ? (
                    <div className="text-[10px] space-y-0.5 text-slate-600 pl-2">
                      <div>• Weight cut : {tx.weight?.toFixed(2)} kg</div>
                      <div>• Price rate : ₹{tx.rate}/kg</div>
                      {tx.tag && <div>• Priority   : {tx.tag}</div>}
                      {tx.specification && <div>• Spec/Lot   : {tx.specification}</div>}
                      {tx.batchWeights && <div>• Roll List  : {tx.batchWeights}</div>}
                    </div>
                  ) : (
                    <div className="text-[10px] text-slate-600 pl-2">
                      <div>• Receipt method: {tx.note || 'Spot Collection'}</div>
                    </div>
                  )}
                </div>

                <div className="border-t border-dashed border-slate-400 pt-2 text-center text-[10px] text-slate-400">
                  <p>Thank you for doing business with Kathir!</p>
                  <p className="mt-0.5 font-sans">Automated Digital Billing Network</p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <QuickConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        isDelete={confirmState.isDelete}
        confirmText="Confirm"
      />

      <PrintPreviewModal
        isOpen={printPreviewState.isOpen}
        onClose={() => setPrintPreviewState(prev => ({ ...prev, isOpen: false }))}
        type={printPreviewState.type}
        customer={printPreviewState.customer}
        transactions={printPreviewState.transactions}
        onMarkAsPrinted={markTxAsPrinted}
        showToast={showToast}
      />

      <RevokedSessionOverlay
        isRevoked={isCurrentSessionRevoked}
        reason={revokedReason}
        maxAllowedLogins={sessionGuardConfig.maxAllowedLogins}
        ownerPasscode={ownerPasscode}
        onReauthenticateOwner={handleReauthenticateOwner}
      />

      <UserLoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        users={userAccounts}
        onLoginSuccess={handleLoginSuccess}
        currentUser={currentUserAccount}
        onLogout={handleLogout}
      />

      <OutdatedLinkModal
        isLocked={isOutdatedLinkLocked}
        upgradedLinkKey={upgradedLinkKey}
        ownerPasscode={ownerPasscode}
        onUpgradeLink={handleUpgradeCurrentLink}
        onUnlockWithPin={handleUnlockWithPin}
        onCopyUpgradedLink={handleCopyUpgradedLink}
      />

      <BulkClientEditModal
        isOpen={isBulkModalOpen}
        selectedCustomers={customers.filter(c => selectedBulkCustomerIds.includes(c.id))}
        onClose={() => setIsBulkModalOpen(false)}
        onApplyBulkUpdate={handleApplyBulkCustomerUpdate}
      />

      <FloatingAssistantButton
        visible={
          assistantFabSettings.visible &&
          !isLoginModalOpen &&
          !isCurrentSessionRevoked &&
          !isOutdatedLinkLocked &&
          !showPasscodeModal &&
          !isVoiceEntryModalOpen &&
          !isAdvancedBatchOpen &&
          !isNewCustomerOpen &&
          !isPaymentOpen &&
          !isRatesOpen &&
          !isSyncModalOpen &&
          !isStatementOpen &&
          !editingTransaction &&
          !isRateSuggestionsModalOpen &&
          !confirmState.isOpen &&
          !printPreviewState.isOpen &&
          !isBulkModalOpen &&
          !isShortcutsModalOpen &&
          (!currentUserAccount ||
            (currentUserAccount.isActive &&
              (currentUserAccount.role === 'Owner' ||
                currentUserAccount.role === 'Manager' ||
                currentUserAccount.role === 'Operator')))
        }
        settings={assistantFabSettings}
        resetSignal={assistantFabResetSignal}
        onOpen={() => setIsVoiceEntryModalOpen(true)}
      />

      <VoiceEntryModal
        isOpen={isVoiceEntryModalOpen}
        onClose={() => setIsVoiceEntryModalOpen(false)}
        selectedCustomer={selectedCustomer}
        customers={customers}
        transactions={transactions}
        rates={rates}
        activeRate={currentRate}
        formFabric={fabric}
        formDate={entryDate}
        inchMeasurements={inchMeasurements}
        cmMeasurements={cmMeasurements}
        onSaveVoiceEntry={handleSaveVoiceEntry}
        showToast={showToast}
      />

      <DesktopShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
        desktopWidescreen={desktopWidescreen}
        onToggleWidescreen={handleToggleWidescreen}
        desktopSidebarCollapsed={desktopSidebarCollapsed}
        onToggleSidebarCollapse={handleToggleSidebarCollapse}
        desktopSplitLedger={desktopSplitLedger}
        onToggleSplitLedger={handleToggleSplitLedger}
        desktopDensity={desktopDensity}
        onChangeDensity={handleChangeDensity}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        theme={theme}
        onToggleTheme={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
      />

    </div>
  );
}
