import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Mic,
  MicOff,
  X,
  History,
  Headphones,
  Check,
  RotateCcw,
  Send
} from 'lucide-react';
import { Customer, Transaction } from '../types';
import { formatDateShortLabel, getTodayLocalDateStr } from '../lib/dateParser';
import { PAID_CHIP_CLASS, PAID_SURFACE_CLASS } from '../lib/paidStatus';
import {
  AssistantDraft,
  AssistantField,
  AssistantTurnResult,
  buildShortReply,
  getNextFieldToFill,
  getVoiceDefaultRate,
  hasExplicitRateWord,
  learnCustomerAlias,
  loadCustomerAliases,
  matchCustomerInText,
  parseAssistantTurnLocal,
  resolveAssistantRate,
  setVoiceDefaultRate
} from '../lib/assistantEngine';

interface VoiceEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCustomer: Customer | null;
  customers: Customer[];
  transactions: Transaction[];
  rates: { [key: string]: number };
  activeRate: number;
  formFabric: string;
  formDate: string;
  inchMeasurements: string[];
  cmMeasurements: string[];
  onSaveVoiceEntry: (data: {
    customerId: string;
    fabricType: string;
    weight: number;
    measurement: string;
    rate: number;
    date: string;
    isCredit: boolean;
    note?: string;
  }) => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
}

type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'muted';

interface TranscriptItem {
  id: string;
  text: string;
  timestamp: string;
  kind: 'entry' | 'command' | 'chatter' | 'assistant';
}

const INTERRUPT_SETTING_KEY = 'kathir_assistant_allow_interrupt_v1';

function loadInterruptSetting(): boolean {
  try {
    return localStorage.getItem(INTERRUPT_SETTING_KEY) === 'true';
  } catch {
    return false;
  }
}

export const VoiceEntryModal: React.FC<VoiceEntryModalProps> = ({
  isOpen,
  onClose,
  selectedCustomer,
  customers,
  transactions,
  rates,
  activeRate,
  formFabric,
  formDate,
  onSaveVoiceEntry,
  showToast
}) => {
  const [language, setLanguage] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [isMuted, setIsMuted] = useState(false);
  const [voicePhase, setVoicePhase] = useState<VoicePhase>('idle');
  const [allowInterrupt, setAllowInterrupt] = useState<boolean>(() => loadInterruptSetting());
  const [defaultVoiceRate, setDefaultVoiceRateState] = useState<number>(() => getVoiceDefaultRate());

  // Overlays (triggered only by small top icons — keeps main screen uncluttered)
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Entry draft state — ALWAYS starts as Credit (isCredit: true)
  const [draft, setDraft] = useState<AssistantDraft>(() => ({
    customerId: '',
    customerName: '',
    weight: null,
    measurement: '',
    spokenRateOverride: null,
    fabricType: formFabric || 'Fine Fabric',
    date: formDate || getTodayLocalDateStr(),
    isCredit: true
  }));

  // Conversation state
  const [askedField, setAskedField] = useState<AssistantField>('customer');
  const [assistantLine, setAssistantLine] = useState<string>('');
  const [sessionTranscript, setSessionTranscript] = useState<TranscriptItem[]>([]);
  const [liveCaptionHistory, setLiveCaptionHistory] = useState<string[]>([]);
  const [interimCaption, setInterimCaption] = useState<string>('');
  const [typedInput, setTypedInput] = useState<string>('');
  const [savedCount, setSavedCount] = useState<number>(0);

  // Customer alias dictionary (learned & persisted)
  const [aliases, setAliases] = useState<Record<string, string[]>>(() => loadCustomerAliases());

  // Refs kept synchronously up-to-date on every render so saves & usual-rate reads are NEVER stale
  const recognitionRef = useRef<any>(null);
  const wakeLockRef = useRef<any>(null);
  const speakFallbackTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const isOpenRef = useRef(isOpen);
  const isMutedRef = useRef(isMuted);
  const isSpeakingRef = useRef(false);
  const isThinkingRef = useRef(false);
  const allowInterruptRef = useRef(allowInterrupt);
  const languageRef = useRef(language);
  const draftRef = useRef(draft);
  const askedFieldRef = useRef(askedField);
  const customersRef = useRef(customers);
  const transactionsRef = useRef(transactions);
  const aliasesRef = useRef(aliases);
  const ratesRef = useRef(rates);
  const activeRateRef = useRef(activeRate);
  const formFabricRef = useRef(formFabric);
  const formDateRef = useRef(formDate);
  const onSaveVoiceEntryRef = useRef(onSaveVoiceEntry);
  const isProcessingTurnRef = useRef(false);

  // Sync live props immediately during render so callbacks never see stale lists
  isOpenRef.current = isOpen;
  isMutedRef.current = isMuted;
  allowInterruptRef.current = allowInterrupt;
  languageRef.current = language;
  draftRef.current = draft;
  askedFieldRef.current = askedField;
  customersRef.current = customers;
  transactionsRef.current = transactions;
  aliasesRef.current = aliases;
  ratesRef.current = rates;
  activeRateRef.current = activeRate;
  formFabricRef.current = formFabric;
  formDateRef.current = formDate;
  onSaveVoiceEntryRef.current = onSaveVoiceEntry;

  // Derived customer, live usual rate (recalculated from live transactions), total, and next field
  const matchedCustomer = useMemo(
    () => customers.find(c => c.id === draft.customerId) || null,
    [customers, draft.customerId]
  );

  const resolvedRate = useMemo(
    () => resolveAssistantRate(matchedCustomer, transactions, draft.spokenRateOverride),
    [matchedCustomer, transactions, draft.spokenRateOverride, defaultVoiceRate]
  );

  const totalAmount = useMemo(() => {
    if (draft.weight === null || draft.weight <= 0) return 0;
    return Math.round(draft.weight * resolvedRate.rate);
  }, [draft.weight, resolvedRate.rate]);

  const nextField = useMemo(() => getNextFieldToFill(draft), [draft]);
  const isReadyToSave = Boolean(draft.customerId && draft.weight && draft.weight > 0 && draft.measurement.trim());

  // --- WAKE LOCK (Keep screen awake while Assistant Mode is open) ---
  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as any;
      if (nav?.wakeLock?.request && document.visibilityState === 'visible') {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Wake Lock not supported or blocked; fail silently
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    acquireWakeLock();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && isOpenRef.current) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseWakeLock();
    };
  }, [isOpen, acquireWakeLock, releaseWakeLock]);

  // --- SPEECH RECOGNITION CONTROL ---
  const stopRecognition = useCallback(() => {
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const cancelSpeech = useCallback(() => {
    if (speakFallbackTimerRef.current) {
      window.clearTimeout(speakFallbackTimerRef.current);
      speakFallbackTimerRef.current = null;
    }
    isSpeakingRef.current = false;
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  // Forward ref to startRecognition & processUtterance so they can cross-reference cleanly
  const processUtteranceRef = useRef<(raw: string) => Promise<void>>(async () => {});

  const startRecognition = useCallback(() => {
    if (!isOpenRef.current || isMutedRef.current) return;
    if (isSpeakingRef.current && !allowInterruptRef.current) return;

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setVoicePhase('idle');
      return;
    }

    stopRecognition();

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = languageRef.current;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        if (!isOpenRef.current) return;
        if (!isSpeakingRef.current && !isThinkingRef.current && !isMutedRef.current) {
          setVoicePhase('listening');
        }
      };

      recognition.onresult = (event: any) => {
        if (!isOpenRef.current || isMutedRef.current) return;

        // If user has earphone interrupt enabled and speaks while assistant is talking, stop speech immediately
        if (isSpeakingRef.current) {
          if (allowInterruptRef.current) {
            cancelSpeech();
            setVoicePhase('listening');
          } else {
            return;
          }
        }

        let interim = '';
        let finalChunk = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalChunk += piece + ' ';
          } else {
            interim += piece;
          }
        }

        if (interim.trim()) {
          setInterimCaption(interim.trim());
        }

        if (finalChunk.trim()) {
          setInterimCaption('');
          void processUtteranceRef.current(finalChunk.trim());
        }
      };

      recognition.onerror = (event: any) => {
        const err = event?.error;
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          setIsMuted(true);
          isMutedRef.current = true;
          setVoicePhase('muted');
          return;
        }
        // Transient errors like no-speech or network will trigger onend and auto-restart
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (!isOpenRef.current || isMutedRef.current) return;
        if (isSpeakingRef.current && !allowInterruptRef.current) return;

        restartTimerRef.current = window.setTimeout(() => {
          if (isOpenRef.current && !isMutedRef.current && (!isSpeakingRef.current || allowInterruptRef.current)) {
            startRecognition();
          }
        }, 180);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setVoicePhase(isMutedRef.current ? 'muted' : 'idle');
    }
  }, [stopRecognition, cancelSpeech]);

  // --- TEXT-TO-SPEECH WITH ECHO PREVENTION ---
  const speakReply = useCallback(
    (text: string) => {
      if (!text.trim() || !isOpenRef.current) return;
      setAssistantLine(text);

      // Stop listening while speaking unless earphone interrupt is explicitly enabled
      if (!allowInterruptRef.current) {
        stopRecognition();
      }

      cancelSpeech();

      if (!('speechSynthesis' in window)) {
        if (!isMutedRef.current) {
          setVoicePhase('listening');
          startRecognition();
        } else {
          setVoicePhase('muted');
        }
        return;
      }

      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = languageRef.current;
        utterance.rate = 1.06;
        utterance.pitch = 1.0;

        isSpeakingRef.current = true;
        setVoicePhase('speaking');

        const finishSpeaking = () => {
          if (speakFallbackTimerRef.current) {
            window.clearTimeout(speakFallbackTimerRef.current);
            speakFallbackTimerRef.current = null;
          }
          if (!isSpeakingRef.current) return;
          isSpeakingRef.current = false;

          if (!isOpenRef.current) return;
          if (isMutedRef.current) {
            setVoicePhase('muted');
          } else {
            setVoicePhase('listening');
            if (!recognitionRef.current) {
              startRecognition();
            }
          }
        };

        utterance.onend = finishSpeaking;
        utterance.onerror = finishSpeaking;

        // Safety timer in case mobile WebView/browser drops speechSynthesis onend
        const estMs = Math.min(9000, Math.max(2200, text.length * 85));
        speakFallbackTimerRef.current = window.setTimeout(finishSpeaking, estMs);

        window.speechSynthesis.speak(utterance);
      } catch {
        isSpeakingRef.current = false;
        if (!isMutedRef.current) {
          setVoicePhase('listening');
          startRecognition();
        }
      }
    },
    [stopRecognition, cancelSpeech, startRecognition]
  );

  // --- SAVE & RESET HANDLERS ---
  const resetDraftForNext = useCallback(() => {
    const fresh: AssistantDraft = {
      customerId: '',
      customerName: '',
      weight: null,
      measurement: '',
      spokenRateOverride: null,
      fabricType: formFabricRef.current || 'Fine Fabric',
      date: formDateRef.current || getTodayLocalDateStr(),
      isCredit: true
    };
    draftRef.current = fresh;
    setDraft(fresh);
    askedFieldRef.current = 'customer';
    setAskedField('customer');
  }, []);

  const commitSave = useCallback(() => {
    const current = draftRef.current;
    const cust = customersRef.current.find(c => c.id === current.customerId) || null;
    if (!cust || current.weight === null || current.weight <= 0 || !current.measurement.trim()) {
      const resolved = resolveAssistantRate(
        cust,
        transactionsRef.current,
        current.spokenRateOverride
      );
      const { nextField: nf, replyText } = buildShortReply(current, resolved, languageRef.current);
      askedFieldRef.current = nf;
      setAskedField(nf);
      speakReply(replyText);
      return false;
    }

    const resolved = resolveAssistantRate(
      cust,
      transactionsRef.current,
      current.spokenRateOverride
    );

    onSaveVoiceEntryRef.current({
      customerId: cust.id,
      fabricType: current.fabricType || 'Fine Fabric',
      weight: current.weight,
      measurement: current.measurement.trim(),
      rate: resolved.rate,
      date: current.date || getTodayLocalDateStr(),
      isCredit: current.isCredit,
      note: 'Voice Assistant Entry'
    });

    setSavedCount(prev => prev + 1);
    resetDraftForNext();

    const savedMsg =
      languageRef.current === 'ta-IN'
        ? 'சேவ் ஆச்சு. அடுத்த கஸ்டமர்?'
        : 'Saved. Next customer?';

    setSessionTranscript(prev => [
      ...prev,
      {
        id: `asst_${Date.now()}`,
        text: savedMsg,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        kind: 'assistant'
      }
    ]);

    speakReply(savedMsg);
    return true;
  }, [resetDraftForNext, speakReply]);

  const handleCancelDraft = useCallback(() => {
    resetDraftForNext();
    const cancelMsg =
      languageRef.current === 'ta-IN'
        ? 'நீக்கப்பட்டது. எந்த கஸ்டமர்?'
        : 'Cleared. Which customer?';
    speakReply(cancelMsg);
  }, [resetDraftForNext, speakReply]);

  // --- CORE TURN PROCESSING (Gemini /api/assistant-turn + Deterministic Local Fallback) ---
  const processUtterance = useCallback(
    async (rawUtterance: string) => {
      const cleaned = rawUtterance.trim();
      if (!cleaned || !isOpenRef.current) return;

      const timeStr = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });

      // Always capture every sentence in live captions & session transcript (even small talk)
      setLiveCaptionHistory(prev => [...prev.slice(-14), cleaned]);

      const entryId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setSessionTranscript(prev => [
        ...prev,
        { id: entryId, text: cleaned, timestamp: timeStr, kind: 'entry' }
      ]);

      // Avoid overlapping async turns
      if (isProcessingTurnRef.current) return;
      isProcessingTurnRef.current = true;
      isThinkingRef.current = true;
      setVoicePhase('thinking');

      try {
        const currentDraft = draftRef.current;
        const currentAsked = askedFieldRef.current;
        const allCustomers = customersRef.current;
        const currentAliases = aliasesRef.current;

        const currentCust = allCustomers.find(c => c.id === currentDraft.customerId) || null;
        const currentResolvedRate = resolveAssistantRate(
          currentCust,
          transactionsRef.current,
          currentDraft.spokenRateOverride
        );

        // Local parse is always computed for instant reliability & guardrail validation
        const localParsed = parseAssistantTurnLocal(
          cleaned,
          currentDraft,
          currentAsked,
          allCustomers,
          currentAliases
        );

        let finalParsed: AssistantTurnResult = localParsed;

        // Call Gemini /api/assistant-turn unless it's a pure instant save/cancel keyword
        const isPureSimpleCommand =
          localParsed.intent === 'confirm_save' || localParsed.intent === 'cancel';

        if (!isPureSimpleCommand) {
          try {
            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), 4500);

            const res = await fetch('/api/assistant-turn', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                utterance: cleaned,
                language: languageRef.current,
                askedField: currentAsked,
                defaultFabric: currentDraft.fabricType,
                rates: ratesRef.current,
                currentDraft: {
                  customerId: currentDraft.customerId || null,
                  customerName: currentDraft.customerName || null,
                  weight: currentDraft.weight,
                  measurement: currentDraft.measurement,
                  rate: currentDraft.spokenRateOverride,
                  defaultRate: currentResolvedRate.rate,
                  date: currentDraft.date,
                  isCredit: currentDraft.isCredit,
                  fabricType: currentDraft.fabricType
                },
                customers: allCustomers.map(c => ({
                  id: c.id,
                  name: c.name,
                  aliases: currentAliases[c.id] || []
                }))
              })
            });

            window.clearTimeout(timeoutId);

            if (res.ok) {
              const ct = res.headers.get('content-type') || '';
              if (ct.includes('application/json')) {
                const payload = await res.json();
                if (!payload.fallback && payload.result) {
                  const aiRes = { ...(payload.result as AssistantTurnResult) };
                  // Validate customer ID from Gemini against actual customers list
                  if (aiRes.matchedCustomerId && !allCustomers.some(c => c.id === aiRes.matchedCustomerId)) {
                    const localCustRetry = matchCustomerInText(
                      aiRes.spokenCustomerText || cleaned,
                      allCustomers,
                      currentAliases
                    );
                    aiRes.matchedCustomerId = localCustRetry?.customer.id;
                  }
                  // Strict guardrail: bare numbers MUST NEVER change rate; require an explicit rate word
                  if (aiRes.rate !== undefined && !hasExplicitRateWord(cleaned)) {
                    delete aiRes.rate;
                  }
                  // Strict guardrail: payment mode stays Credit unless user explicitly spoke paid/cash/பணம்/காசு
                  if (
                    aiRes.isCredit === false &&
                    !/(?:\b(?:paid|cash|settled)\b|(?:^|\s)(?:பணம்|காசு|கட்டிவிட்டார்)(?=$|[\s.,!?;:]))/i.test(cleaned)
                  ) {
                    delete aiRes.isCredit;
                  }
                  finalParsed = aiRes;
                }
              }
            }
          } catch {
            // Network/timeout error -> seamlessly fall back to localParsed
            finalParsed = localParsed;
          }
        }

        // Guardrail: If Gemini missed an obvious local customer match or number while marking chatter, prefer localParsed
        if (finalParsed.isChatter && !localParsed.isChatter) {
          finalParsed = localParsed;
        }

        // Update transcript item kind
        const resolvedKind: TranscriptItem['kind'] =
          finalParsed.isChatter || finalParsed.intent === 'chatter'
            ? 'chatter'
            : finalParsed.intent === 'confirm_save' || finalParsed.intent === 'cancel'
              ? 'command'
              : 'entry';

        setSessionTranscript(prev =>
          prev.map(item => (item.id === entryId ? { ...item, kind: resolvedKind } : item))
        );

        isThinkingRef.current = false;

        // 1. SMALL TALK / CHATTER -> Ignore silently (no state change, no voice reply!)
        if (finalParsed.isChatter || finalParsed.intent === 'chatter') {
          setVoicePhase(isMutedRef.current ? 'muted' : 'listening');
          return;
        }

        // 2. CANCEL -> Discard current draft
        if (finalParsed.intent === 'cancel') {
          handleCancelDraft();
          return;
        }

        // 3. CONFIRM SAVE -> Save only when user explicitly confirms
        if (finalParsed.intent === 'confirm_save') {
          commitSave();
          return;
        }

        // 4. ENTRY UPDATE / CORRECTION -> Merge only updated fields
        const nextDraft: AssistantDraft = { ...currentDraft };

        if (finalParsed.matchedCustomerId) {
          const foundCust = allCustomers.find(c => c.id === finalParsed.matchedCustomerId);
          if (foundCust) {
            const switchingCustomer = Boolean(
              currentDraft.customerId && currentDraft.customerId !== foundCust.id
            );
            nextDraft.customerId = foundCust.id;
            nextDraft.customerName = foundCust.name;

            // If switching to a new customer without specifying a rate, clear override so new customer's usual rate applies
            if (switchingCustomer && finalParsed.rate === undefined) {
              nextDraft.spokenRateOverride = null;
            }

            // Learn spoken alias automatically if different from canonical customer name
            if (finalParsed.spokenCustomerText) {
              const updatedAliases = learnCustomerAlias(
                aliasesRef.current,
                foundCust.id,
                finalParsed.spokenCustomerText,
                foundCust.name
              );
              if (updatedAliases !== aliasesRef.current) {
                aliasesRef.current = updatedAliases;
                setAliases(updatedAliases);
              }
            }
          }
        }

        if (typeof finalParsed.weight === 'number' && finalParsed.weight > 0) {
          nextDraft.weight = Number(finalParsed.weight.toFixed(2));
        }

        if (typeof finalParsed.measurement === 'string' && finalParsed.measurement.trim()) {
          nextDraft.measurement = finalParsed.measurement.trim();
        }

        if (typeof finalParsed.rate === 'number' && finalParsed.rate > 0) {
          nextDraft.spokenRateOverride = finalParsed.rate;
        }

        if (typeof finalParsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(finalParsed.date)) {
          nextDraft.date = finalParsed.date;
        }

        if (typeof finalParsed.isCredit === 'boolean') {
          nextDraft.isCredit = finalParsed.isCredit;
        }

        if (typeof finalParsed.fabricType === 'string' && finalParsed.fabricType.trim()) {
          nextDraft.fabricType = finalParsed.fabricType.trim();
        }

        draftRef.current = nextDraft;
        setDraft(nextDraft);

        const nextCust = allCustomers.find(c => c.id === nextDraft.customerId) || null;
        const nextResolvedRate = resolveAssistantRate(
          nextCust,
          transactionsRef.current,
          nextDraft.spokenRateOverride
        );

        const { nextField: computedNextField, replyText } = buildShortReply(
          nextDraft,
          nextResolvedRate,
          languageRef.current
        );

        askedFieldRef.current = computedNextField;
        setAskedField(computedNextField);

        setSessionTranscript(prev => [
          ...prev,
          {
            id: `asst_${Date.now()}`,
            text: replyText,
            timestamp: new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
            }),
            kind: 'assistant'
          }
        ]);

        speakReply(replyText);
      } finally {
        isThinkingRef.current = false;
        isProcessingTurnRef.current = false;
      }
    },
    [commitSave, handleCancelDraft, speakReply]
  );

  useEffect(() => {
    processUtteranceRef.current = processUtterance;
  }, [processUtterance]);

  // --- OPEN / CLOSE LIFECYCLE ---
  useEffect(() => {
    if (isOpen) {
      setShowHistory(false);
      setShowSettings(false);
      setIsMuted(false);
      isMutedRef.current = false;
      setSessionTranscript([]);
      setLiveCaptionHistory([]);
      setInterimCaption('');
      setTypedInput('');
      setSavedCount(0);

      // Never preselect a customer from whichever screen the user was on — always ask fresh
      const initialDraft: AssistantDraft = {
        customerId: '',
        customerName: '',
        weight: null,
        measurement: '',
        spokenRateOverride: null,
        fabricType: formFabric || 'Fine Fabric',
        date: formDate || getTodayLocalDateStr(),
        isCredit: true
      };

      draftRef.current = initialDraft;
      setDraft(initialDraft);

      const initialField: AssistantField = 'customer';
      askedFieldRef.current = initialField;
      setAskedField(initialField);

      const prompt = languageRef.current === 'ta-IN' ? 'எந்த கஸ்டமர்?' : 'Which customer?';
      setAssistantLine(prompt);
      const timer = window.setTimeout(() => {
        if (isOpenRef.current) {
          speakReply(prompt);
        }
      }, 160);
      return () => window.clearTimeout(timer);
    } else {
      stopRecognition();
      cancelSpeech();
      setVoicePhase('idle');
    }
  }, [isOpen]); // intentionally only runs on open/close transitions

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecognition();
      cancelSpeech();
      releaseWakeLock();
    };
  }, [stopRecognition, cancelSpeech, releaseWakeLock]);

  // Restart recognition cleanly when language changes while open & unmuted
  const handleToggleLanguage = () => {
    const nextLang: 'en-IN' | 'ta-IN' = language === 'en-IN' ? 'ta-IN' : 'en-IN';
    setLanguage(nextLang);
    languageRef.current = nextLang;
    if (!isMutedRef.current && !isSpeakingRef.current) {
      stopRecognition();
      window.setTimeout(() => startRecognition(), 120);
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;
    if (nextMuted) {
      stopRecognition();
      if (!isSpeakingRef.current) {
        setVoicePhase('muted');
      }
    } else {
      if (!isSpeakingRef.current) {
        setVoicePhase('listening');
        startRecognition();
      }
    }
  };

  const handleToggleInterrupt = () => {
    const next = !allowInterrupt;
    setAllowInterrupt(next);
    allowInterruptRef.current = next;
    try {
      localStorage.setItem(INTERRUPT_SETTING_KEY, String(next));
    } catch {
      // ignore
    }
    showToast(
      next
        ? 'Earphone interrupt enabled — mic stays active during replies'
        : 'Echo guard enabled — mic pauses during replies',
      'info'
    );
  };

  const handleToggleCredit = () => {
    setDraft(prev => {
      const updated = { ...prev, isCredit: !prev.isCredit };
      draftRef.current = updated;
      return updated;
    });
  };

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = typedInput.trim();
    if (!text) return;
    setTypedInput('');
    // Interrupt ongoing TTS if user types and submits
    if (isSpeakingRef.current) {
      cancelSpeech();
    }
    void processUtterance(text);
  };

  const handleCloseModal = () => {
    stopRecognition();
    cancelSpeech();
    releaseWakeLock();
    onClose();
  };

  if (!isOpen) return null;

  // Compute live caption split: earlier sentences vs latest sentence (lighter style)
  const latestFinalSentence =
    interimCaption
      ? interimCaption
      : liveCaptionHistory.length > 0
        ? liveCaptionHistory[liveCaptionHistory.length - 1]
        : '';
  const earlierSentences =
    interimCaption
      ? liveCaptionHistory.join(' · ')
      : liveCaptionHistory.length > 1
        ? liveCaptionHistory.slice(0, -1).join(' · ')
        : '';

  const statusLabel =
    voicePhase === 'speaking'
      ? 'Speaking'
      : voicePhase === 'thinking'
        ? 'Thinking'
        : voicePhase === 'muted'
          ? 'Muted'
          : voicePhase === 'listening'
            ? 'Listening'
            : 'Idle';

  const formattedDate = formatDateShortLabel(draft.date || getTodayLocalDateStr());
  const totalAliasesLearned = Object.values(aliases).reduce((sum, list) => sum + list.length, 0);

  return (
    <div
      className="fixed inset-0 z-[260] h-[100dvh] w-full flex flex-col overflow-hidden bg-[#fcfbf7] dark:bg-slate-950 text-slate-900 dark:text-slate-100"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          if (showHistory) setShowHistory(false);
          else if (showSettings) setShowSettings(false);
          else handleCloseModal();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Voice Assistant Mode"
    >
      {/* ===================== TOP 1/3: ANIMATED BUBBLE + CUSTOMER NAME + STATUS ===================== */}
      <div className="h-[34dvh] shrink-0 relative flex flex-col items-center justify-between px-4 pt-2 pb-1.5">
        {/* Quiet top-corner icon triggers */}
        <div className="w-full max-w-2xl flex items-center justify-between z-10">
          <button
            type="button"
            onClick={() => {
              setShowSettings(false);
              setShowHistory(true);
            }}
            className="min-h-[44px] min-w-[44px] rounded-2xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-emerald-950/5 dark:hover:bg-slate-800/80 active:scale-95 transition-all relative cursor-pointer"
            title="Session Transcript History"
            aria-label="Session Transcript History"
          >
            <History size={20} />
            {sessionTranscript.length > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            )}
          </button>

          {savedCount > 0 && (
            <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400 tracking-wide">
              {savedCount} saved
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              setShowHistory(false);
              setShowSettings(prev => !prev);
            }}
            className={`min-h-[44px] min-w-[44px] rounded-2xl flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
              allowInterrupt
                ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10'
                : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-950/5 dark:hover:bg-slate-800/80'
            }`}
            title="Earphone Interrupt Setting"
            aria-label="Earphone Interrupt Setting"
          >
            <Headphones size={20} />
          </button>
        </div>

        {/* Pure CSS / SVG Animated Voice Bubble */}
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
          className="relative flex items-center justify-center w-24 h-24 sm:w-28 sm:h-28 focus:outline-none cursor-pointer my-auto"
        >
          {/* Soft Ripples during Listening */}
          {voicePhase === 'listening' && (
            <>
              <span className="assistant-ripple-1 absolute inset-0 rounded-full border-2 border-emerald-500/40 dark:border-emerald-400/35 pointer-events-none" />
              <span className="assistant-ripple-2 absolute inset-0 rounded-full border-2 border-emerald-500/30 dark:border-emerald-400/25 pointer-events-none" />
              <span className="assistant-ripple-3 absolute inset-0 rounded-full border border-emerald-500/20 dark:border-emerald-400/20 pointer-events-none" />
            </>
          )}

          {/* Speaking Pulse Halo */}
          {voicePhase === 'speaking' && (
            <span className="assistant-orb-speaking absolute -inset-2 rounded-full bg-emerald-500/18 dark:bg-emerald-400/20 pointer-events-none" />
          )}

          {/* Pure SVG Voice Orb */}
          <svg
            viewBox="0 0 120 120"
            className={`w-20 h-20 sm:w-24 sm:h-24 drop-shadow-lg transition-opacity ${
              voicePhase === 'speaking'
                ? 'assistant-orb-speaking'
                : voicePhase === 'thinking'
                  ? 'assistant-orb-thinking'
                  : voicePhase === 'listening'
                    ? 'assistant-orb-listening'
                    : voicePhase === 'muted'
                      ? 'opacity-55'
                      : 'assistant-orb-idle'
            }`}
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="kathirOrbGrad" cx="35%" cy="30%" r="70%">
                <stop
                  offset="0%"
                  stopColor={
                    voicePhase === 'muted'
                      ? '#94a3b8'
                      : voicePhase === 'thinking'
                        ? '#818cf8'
                        : voicePhase === 'speaking'
                          ? '#34d399'
                          : '#10b981'
                  }
                />
                <stop
                  offset="55%"
                  stopColor={
                    voicePhase === 'muted'
                      ? '#64748b'
                      : voicePhase === 'thinking'
                        ? '#4f46e5'
                        : '#0B5F30'
                  }
                />
                <stop
                  offset="100%"
                  stopColor={
                    voicePhase === 'muted'
                      ? '#334155'
                      : voicePhase === 'thinking'
                        ? '#312e81'
                        : '#064e3b'
                  }
                />
              </radialGradient>
              <linearGradient id="kathirShimmerArc" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#a7f3d0" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Core Sphere */}
            <circle cx="60" cy="60" r="46" fill="url(#kathirOrbGrad)" />

            {/* Soft Glass Highlight */}
            <ellipse cx="47" cy="43" rx="18" ry="11" fill="#ffffff" fillOpacity="0.22" transform="rotate(-24 47 43)" />

            {/* Thinking Shimmer Ring */}
            {voicePhase === 'thinking' && (
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="url(#kathirShimmerArc)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray="90 240"
              />
            )}

            {/* Speaking Inner Sound Bars */}
            {voicePhase === 'speaking' && (
              <g fill="#ffffff" fillOpacity="0.92">
                <rect x="44" y="51" width="5" height="18" rx="2.5" />
                <rect x="53" y="42" width="5" height="36" rx="2.5" />
                <rect x="62" y="46" width="5" height="28" rx="2.5" />
                <rect x="71" y="53" width="5" height="14" rx="2.5" />
              </g>
            )}

            {/* Muted Slash Indicator */}
            {voicePhase === 'muted' && (
              <line
                x1="44"
                y1="44"
                x2="76"
                y2="76"
                stroke="#ffffff"
                strokeWidth="4"
                strokeLinecap="round"
                strokeOpacity="0.85"
              />
            )}
          </svg>
        </button>

        {/* Customer Name (Large) + Single Small Status Line */}
        <div className="w-full max-w-2xl text-center px-2">
          <h2
            className={`text-2xl sm:text-3xl font-black tracking-tight truncate leading-tight transition-colors ${
              draft.customerName
                ? 'text-slate-900 dark:text-white'
                : nextField === 'customer'
                  ? 'text-[#0B5F30] dark:text-emerald-400'
                  : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {draft.customerName || (language === 'ta-IN' ? 'எந்த கஸ்டமர்?' : 'Which customer?')}
          </h2>

          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400 mt-0.5">
            {statusLabel}
          </p>
        </div>
      </div>

      {/* ===================== ONE LINE OF LIVE CAPTIONS ===================== */}
      <div className="shrink-0 w-full max-w-2xl mx-auto px-4 py-1.5 border-y border-emerald-800/10 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/50">
        <div
          className="flex items-center justify-end overflow-hidden whitespace-nowrap text-xs sm:text-sm h-5"
          aria-live="polite"
        >
          {earlierSentences || latestFinalSentence ? (
            <span className="truncate">
              {earlierSentences && (
                <span className="text-slate-600 dark:text-slate-400 font-medium">
                  {earlierSentences}{' '}
                </span>
              )}
              <span className="text-slate-400 dark:text-slate-500 font-normal">
                {latestFinalSentence}
              </span>
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500 font-normal truncate mx-auto">
              {assistantLine || (language === 'ta-IN' ? 'பேசுங்கள்…' : 'Speak or type an entry…')}
            </span>
          )}
        </div>
      </div>

      {/* ===================== BOTTOM 2/3: LEDGER ENTRY CARD + TYPED INPUT + CONTROLS ===================== */}
      <div className="flex-1 min-h-0 w-full max-w-2xl mx-auto px-4 pt-2.5 pb-3 flex flex-col justify-between gap-2.5 overflow-hidden">
        {/* Cutting Entry Display Card (credit looks plain; ONLY paid gets soft green tint + green left border + PAID chip) */}
        <div
          className={`flex-1 min-h-0 rounded-3xl border-2 px-4 py-3 sm:px-6 sm:py-4 flex flex-col justify-between shadow-sm transition-colors ${
            !draft.isCredit
              ? `border-emerald-600/60 ${PAID_SURFACE_CLASS}`
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
          }`}
        >
          {/* Card Row 1: Date & Paid Chip (only shown when Paid; credit shows nothing special) */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 font-mono tabular-nums">
              {formattedDate}
            </span>
            {!draft.isCredit && (
              <span className={PAID_CHIP_CLASS}>
                PAID
              </span>
            )}
          </div>

          <div className="border-t border-dashed border-emerald-800/20 dark:border-emerald-500/20" />

          {/* Card Row 2: Big Weight */}
          <div
            className={`rounded-2xl px-3 py-2 text-center transition-all ${
              nextField === 'weight'
                ? 'bg-emerald-50/90 dark:bg-emerald-950/50 ring-2 ring-[#0B5F30] dark:ring-emerald-400'
                : ''
            }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
              Weight
            </div>
            <div className="text-4xl sm:text-5xl font-black font-mono tabular-nums leading-none mt-1 text-slate-900 dark:text-white">
              {draft.weight !== null ? (
                <>
                  {Number.isInteger(draft.weight) ? draft.weight : draft.weight.toFixed(1)}
                  <span className="text-lg sm:text-xl font-bold text-slate-500 dark:text-slate-400 ml-1">
                    kg
                  </span>
                </>
              ) : (
                <span className="text-slate-300 dark:text-slate-700">-- kg</span>
              )}
            </div>
          </div>

          <div className="border-t border-dashed border-emerald-800/20 dark:border-emerald-500/20" />

          {/* Card Row 3: Measurement & Rate */}
          <div className="grid grid-cols-2 gap-3">
            {/* Measurement */}
            <div
              className={`rounded-2xl px-3 py-2 text-center transition-all ${
                nextField === 'measurement'
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/50 ring-2 ring-[#0B5F30] dark:ring-emerald-400'
                  : 'bg-slate-50/70 dark:bg-slate-800/40'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
                Size
              </div>
              <div className="text-xl sm:text-2xl font-black font-mono tabular-nums mt-0.5 text-slate-900 dark:text-slate-100 truncate">
                {draft.measurement ? (
                  draft.measurement
                ) : (
                  <span className="text-slate-300 dark:text-slate-600">--</span>
                )}
              </div>
            </div>

            {/* Rate */}
            <div
              className={`rounded-2xl px-3 py-2 text-center transition-all ${
                nextField === 'rate'
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/50 ring-2 ring-[#0B5F30] dark:ring-emerald-400'
                  : 'bg-slate-50/70 dark:bg-slate-800/40'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500 flex items-center justify-center gap-1.5">
                <span>Rate</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold lowercase tracking-normal ${
                    resolvedRate.isDefault
                      ? 'bg-emerald-100 dark:bg-emerald-900/60 text-[#0B5F30] dark:text-emerald-300'
                      : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {resolvedRate.isDefault ? 'usual' : 'custom'}
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-black font-mono tabular-nums mt-0.5 text-[#0B5F30] dark:text-emerald-400">
                ₹{resolvedRate.rate}
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">/kg</span>
              </div>
            </div>
          </div>

          <div className="border-t border-dashed border-emerald-800/20 dark:border-emerald-500/20" />

          {/* Card Row 4: Total */}
          <div
            className={`rounded-2xl px-3 py-2 flex items-center justify-between transition-all ${
              nextField === 'confirm'
                ? 'bg-emerald-50/95 dark:bg-emerald-950/60 ring-2 ring-[#0B5F30] dark:ring-emerald-400'
                : ''
            }`}
          >
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
                Total Amount
              </div>
              {assistantLine && (
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 truncate max-w-[180px] sm:max-w-[320px]">
                  {assistantLine}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!draft.isCredit && (
                <span className={PAID_CHIP_CLASS}>
                  PAID
                </span>
              )}
              <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                ₹{totalAmount.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>

        {/* Compact 1-Line Typed Input (works identically to voice) */}
        <form onSubmit={handleTypedSubmit} className="shrink-0 flex items-center gap-2">
          <input
            type="text"
            value={typedInput}
            onChange={(e) => setTypedInput(e.target.value)}
            enterKeyHint="send"
            placeholder={
              language === 'ta-IN'
                ? 'டைப் செய்க: Murugan 10 கிலோ 3.2'
                : 'Type e.g. Murugan 10 kilo 3.2 · rate 20 · save'
            }
            className="flex-1 min-h-[44px] px-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0B5F30] dark:focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={!typedInput.trim()}
            aria-label="Send input"
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-slate-900 dark:bg-emerald-600 text-white flex items-center justify-center disabled:opacity-35 active:scale-95 transition-all cursor-pointer"
          >
            <Send size={17} />
          </button>
        </form>

        {/* Bottom Action Bar (Thumb Zone, >= 44px touch targets) */}
        <div className="shrink-0 space-y-2 pb-[env(safe-area-inset-bottom)]">
          {/* Primary Row: Save & Cancel */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCancelDraft}
              className="min-h-[46px] rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
            >
              <RotateCcw size={16} />
              <span>Cancel</span>
            </button>

            <button
              type="button"
              onClick={() => commitSave()}
              disabled={!isReadyToSave}
              className="min-h-[46px] rounded-2xl bg-[#0B5F30] hover:bg-emerald-800 disabled:opacity-40 text-white font-black text-sm flex items-center justify-center gap-1.5 shadow-md active:scale-[0.98] transition-all cursor-pointer"
            >
              <Check size={18} />
              <span>Save</span>
            </button>
          </div>

          {/* Secondary Row: Mute Mic, EN / தமிழ், Paid / Credit, Close */}
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleToggleMute}
              className={`min-h-[44px] rounded-2xl border text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer ${
                isMuted
                  ? 'border-rose-500/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
              aria-label={isMuted ? 'Unmute mic' : 'Mute mic'}
            >
              {isMuted ? <MicOff size={16} /> : <Mic size={16} />}
              <span>{isMuted ? 'Muted' : 'Mic'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleLanguage}
              className="min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-black flex items-center justify-center active:scale-95 transition-all cursor-pointer"
              aria-label="Switch language between English and Tamil"
            >
              {language === 'en-IN' ? 'EN' : 'தமிழ்'}
            </button>

            <button
              type="button"
              onClick={handleToggleCredit}
              className={`min-h-[44px] rounded-2xl border text-xs font-black flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                !draft.isCredit
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
              aria-label="Toggle Paid or Credit"
            >
              {draft.isCredit ? 'Credit' : 'Paid'}
            </button>

            <button
              type="button"
              onClick={handleCloseModal}
              className="min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
              aria-label="Close Assistant Mode"
            >
              <X size={16} />
              <span>Close</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===================== EARPHONES INTERRUPT POPOVER ===================== */}
      {showSettings && (
        <div
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs flex items-start justify-end p-4 pt-16"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-black text-slate-900 dark:text-white">
                Voice Settings
              </span>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleInterrupt}
              className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left cursor-pointer"
            >
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Allow interrupting (use earphones)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Keep mic open while replying and stop speech when you talk.
                </div>
              </div>
              <div
                className={`w-11 h-6 rounded-full shrink-0 p-0.5 transition-colors ${
                  allowInterrupt ? 'bg-[#0B5F30]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    allowInterrupt ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </div>
            </button>

            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Fallback default rate
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Used when a client has no past entries or custom rate.
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-xs font-bold text-slate-400">₹</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={defaultVoiceRate}
                  onChange={(e) => {
                    const num = parseFloat(e.target.value);
                    if (!isNaN(num) && num > 0) {
                      setDefaultVoiceRateState(setVoiceDefaultRate(num));
                    }
                  }}
                  className="w-16 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono font-bold text-right text-slate-900 dark:text-white"
                  aria-label="Fallback default voice rate"
                />
              </div>
            </div>

            <div className="text-[11px] text-slate-400 dark:text-slate-500 flex items-center justify-between px-1">
              <span>Learned name aliases</span>
              <span className="font-mono font-bold">{totalAliasesLearned}</span>
            </div>
          </div>
        </div>
      )}

      {/* ===================== SESSION TRANSCRIPT HISTORY DRAWER ===================== */}
      {showHistory && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
          onClick={() => setShowHistory(false)}
        >
          <div
            className="w-full max-w-lg max-h-[75dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Session Transcript
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Every sentence heard during this session
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="min-h-[44px] min-w-[44px] rounded-2xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close transcript history"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2.5">
              {sessionTranscript.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  No sentences captured yet.
                </p>
              ) : (
                sessionTranscript.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-2xl px-3.5 py-2.5 text-xs border ${
                      item.kind === 'assistant'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/70 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                        : item.kind === 'chatter'
                          ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5 text-[10px] font-mono text-slate-400">
                      <span>
                        {item.kind === 'assistant'
                          ? 'Assistant'
                          : item.kind === 'chatter'
                            ? 'Heard · Ignored'
                            : item.kind === 'command'
                              ? 'Command'
                              : 'Heard'}
                      </span>
                      <span>{item.timestamp}</span>
                    </div>
                    <div className="font-medium leading-relaxed">{item.text}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
