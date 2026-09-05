import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Mic, 
  MicOff, 
  Volume2, 
  X, 
  Sparkles, 
  FileText, 
  RotateCcw, 
  User, 
  HelpCircle,
  CheckCircle2,
  Edit3,
  Globe,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { Customer } from '../types';

interface VoiceEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCustomer: Customer | null;
  customers: Customer[];
  rates: { [key: string]: number };
  inchMeasurements: string[];
  cmMeasurements: string[];
  onSaveVoiceEntry: (data: {
    customerId: string;
    fabricType: string;
    weight: number;
    measurement: string;
    rate: number;
    note?: string;
  }) => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const VoiceEntryModal: React.FC<VoiceEntryModalProps> = ({
  isOpen,
  onClose,
  selectedCustomer,
  customers,
  rates,
  onSaveVoiceEntry,
  showToast
}) => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  
  // Parsed Voice Fields
  const [parsedWeight, setParsedWeight] = useState<number | null>(null);
  const [parsedMeasurement, setParsedMeasurement] = useState<string>('');
  const [parsedRate, setParsedRate] = useState<number | null>(null);
  const [parsedFabric, setParsedFabric] = useState<string>('Rib');
  const [parsedNote, setParsedNote] = useState<string>('Voice Entry');

  const [isAiParsing, setIsAiParsing] = useState(false);
  const [language, setLanguage] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [isSpeakingPreview, setIsSpeakingPreview] = useState(false);

  // UI Expand / Extra Toggles (Compact UI)
  const [showHelp, setShowHelp] = useState(false);
  const [showManualEdit, setShowManualEdit] = useState(false);
  const [showTranscriptInput, setShowTranscriptInput] = useState(false);

  const recognitionRef = useRef<any>(null);

  // Sync selected customer
  useEffect(() => {
    if (selectedCustomer) {
      setSelectedCustomerId(selectedCustomer.id);
    } else if (customers.length > 0) {
      setSelectedCustomerId(customers[0].id);
    }
  }, [selectedCustomer, customers]);

  // Set default rate when fabric or customer changes
  useEffect(() => {
    if (parsedRate === null) {
      const activeCust = customers.find(c => c.id === selectedCustomerId) || selectedCustomer;
      if (activeCust?.customRates && activeCust.customRates[parsedFabric]) {
        setParsedRate(activeCust.customRates[parsedFabric]);
      } else if (rates[parsedFabric]) {
        setParsedRate(rates[parsedFabric]);
      } else {
        setParsedRate(180); // Default fallback
      }
    }
  }, [parsedFabric, selectedCustomerId, customers, selectedCustomer, rates]);

  // Initialize Speech Recognition
  useEffect(() => {
    if (!isOpen) {
      stopListening();
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let currentFinal = '';
        let currentInterim = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const trans = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            currentFinal += trans + ' ';
          } else {
            currentInterim += trans;
          }
        }

        if (currentFinal) {
          setTranscript(prev => {
            const updated = (prev + ' ' + currentFinal).trim();
            parseVoiceText(updated);
            return updated;
          });
        }
        setInterimTranscript(currentInterim);
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        if (event.error !== 'no-speech') {
          showToast(`Mic notice: ${event.error}`, 'info');
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }

    return () => {
      stopListening();
    };
  }, [isOpen, language]);

  const startListening = () => {
    if (recognitionRef.current) {
      try {
        setTranscript('');
        setInterimTranscript('');
        recognitionRef.current.lang = language;
        recognitionRef.current.start();
        setIsListening(true);
        showToast('Listening... Speak: Weight, Size, Rate', 'info');
      } catch (err) {
        console.warn('Failed to start speech recognition:', err);
      }
    } else {
      showToast('Speech API not supported in browser. You can type spoken text below.', 'info');
    }
  };

  const stopListening = () => {
    if (recognitionRef.current && isListening) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // ignore
      }
      setIsListening(false);
    }
  };

  // Regex Voice Parser for Weight, Measurement, and Rate
  const parseVoiceText = (text: string) => {
    if (!text || text.trim().length === 0) return;

    const lower = text.toLowerCase();

    // 1. EXTRACT WEIGHT
    let weightVal: number | null = null;
    const weightMatch = lower.match(/(?:weight|वेट|வேட்|எடை|kilo|kg|kilogram|weight is)\s*[:=]?\s*(\d+(?:\.\d+)?)/i) ||
                        lower.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilo|kilograms|kilos|வேட்|எடை|weight)/i);
    if (weightMatch && weightMatch[1]) {
      weightVal = parseFloat(weightMatch[1]);
    } else {
      const numbers = lower.match(/\b\d+(?:\.\d+)?\b/g);
      if (numbers && numbers.length > 0) {
        weightVal = parseFloat(numbers[0]);
      }
    }

    if (weightVal !== null && !isNaN(weightVal) && weightVal > 0) {
      setParsedWeight(weightVal);
    }

    // 2. EXTRACT MEASUREMENT / SIZE
    let measurementVal = '';
    const measMatch = lower.match(/(?:measurement|width|size|dia|inches|inch|cm|அளவு|மெஷர்மென்ட்|size is|measurement is)\s*[:=]?\s*(\d+(?:\.\d+)?\s*(?:inch|cm|")?)/i) ||
                      lower.match(/(\d+)\s*(?:inch|cm|inches|செமீ|அளவு)/i);
    if (measMatch && measMatch[1]) {
      measurementVal = measMatch[1].trim();
      if (!measurementVal.includes('inch') && !measurementVal.includes('cm') && !measurementVal.includes('"')) {
        measurementVal += '"';
      }
    } else {
      const commonSizes = ['18', '20', '22', '24', '26', '28', '30', '32', '34', '36', '38', '40', '85', '90', '95', '100'];
      const words = lower.split(/\s+/);
      for (const w of words) {
        const cleanW = w.replace(/[^\d]/g, '');
        if (commonSizes.includes(cleanW)) {
          measurementVal = cleanW + '"';
          break;
        }
      }
    }

    if (measurementVal) {
      setParsedMeasurement(measurementVal);
    }

    // 3. EXTRACT RATE
    let rateVal: number | null = null;
    const rateMatch = lower.match(/(?:rate|price|cost|rupees|rs|ரேட்|விலை|rate is|price is)\s*[:=]?\s*(\d+(?:\.\d+)?)/i) ||
                      lower.match(/(\d+(?:\.\d+)?)\s*(?:rupees|rs|per kg|விலை|ரேட்)/i);
    if (rateMatch && rateMatch[1]) {
      rateVal = parseFloat(rateMatch[1]);
    } else {
      const numbers = lower.match(/\b\d+(?:\.\d+)?\b/g);
      if (numbers && numbers.length > 1) {
        for (let i = 1; i < numbers.length; i++) {
          const val = parseFloat(numbers[i]);
          if (val >= 50 && val <= 1000) {
            rateVal = val;
            break;
          }
        }
      }
    }

    if (rateVal !== null && !isNaN(rateVal) && rateVal > 0) {
      setParsedRate(rateVal);
    }

    // 4. EXTRACT FABRIC TYPE
    Object.keys(rates).forEach(fType => {
      if (lower.includes(fType.toLowerCase())) {
        setParsedFabric(fType);
      }
    });
  };

  // AI Gemini Voice Parser Fallback
  const handleAiServerVoiceParse = async () => {
    if (!transcript.trim()) {
      showToast('Please speak or type some voice text first.', 'error');
      return;
    }

    setIsAiParsing(true);
    try {
      const res = await fetch('/api/parse-voice-entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voiceText: transcript })
      });

      if (!res.ok) throw new Error('AI parsing failed');

      const data = await res.json();
      if (data.weight) setParsedWeight(data.weight);
      if (data.measurement) setParsedMeasurement(data.measurement);
      if (data.rate) setParsedRate(data.rate);
      if (data.fabricType) setParsedFabric(data.fabricType);
      if (data.note) setParsedNote(data.note);

      showToast('AI parsed voice data successfully!', 'success');
    } catch (err) {
      console.warn('AI Voice Parse Fallback:', err);
      parseVoiceText(transcript);
      showToast('Parsed voice text locally.', 'info');
    } finally {
      setIsAiParsing(false);
    }
  };

  // Text-to-Speech Preview Readout
  const handleReadoutPreview = () => {
    const activeCust = customers.find(c => c.id === selectedCustomerId) || selectedCustomer;
    const clientName = activeCust ? activeCust.name : 'Selected Client';
    const wt = parsedWeight || 0;
    const meas = parsedMeasurement || 'Standard';
    const rt = parsedRate || 0;
    const tot = Math.round(wt * rt);

    const spokenMessage = `Ledger entry for ${clientName}. ${parsedFabric}. Weight: ${wt} kg. Size: ${meas}. Rate: ${rt} rupees. Total: ${tot} rupees.`;

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(spokenMessage);
      utterance.rate = 0.95;
      utterance.onstart = () => setIsSpeakingPreview(true);
      utterance.onend = () => setIsSpeakingPreview(false);
      utterance.onerror = () => setIsSpeakingPreview(false);
      window.speechSynthesis.speak(utterance);
    } else {
      showToast(spokenMessage, 'info');
    }
  };

  // Final Save Action
  const handleConfirmSave = () => {
    if (!selectedCustomerId) {
      showToast('Please select a client.', 'error');
      return;
    }

    if (!parsedWeight || parsedWeight <= 0) {
      showToast('Weight is required.', 'error');
      return;
    }

    const finalRate = parsedRate && parsedRate > 0 ? parsedRate : 180;

    onSaveVoiceEntry({
      customerId: selectedCustomerId,
      fabricType: parsedFabric,
      weight: parsedWeight,
      measurement: parsedMeasurement,
      rate: finalRate,
      note: parsedNote
    });

    onClose();
  };

  const activeCustomer = customers.find(c => c.id === selectedCustomerId) || selectedCustomer;
  const currentTotalAmount = parsedWeight && parsedRate ? parsedWeight * parsedRate : 0;

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 8 }}
          className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto"
        >
          {/* SLEEK COMPACT HEADER */}
          <div className="px-4 py-3 bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 text-white flex items-center justify-between border-b border-indigo-500/20">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-indigo-500/20 border border-indigo-400/30 rounded-xl text-indigo-300">
                <Mic size={18} className={isListening ? 'animate-pulse text-indigo-400' : ''} />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-tight text-white flex items-center gap-1.5">
                  Voice Entry
                  <span className="px-1.5 py-0.2 bg-indigo-500/30 text-indigo-200 text-[8px] font-black uppercase rounded-full border border-indigo-400/30">
                    Smart
                  </span>
                </h3>
              </div>
            </div>

            {/* ACTION ICONS (LANGUAGE / HELP / CLOSE) */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLanguage(prev => prev === 'en-IN' ? 'ta-IN' : 'en-IN')}
                className="px-2 py-1 bg-white/10 hover:bg-white/20 rounded-lg text-[10px] font-black text-indigo-200 transition-colors flex items-center gap-1 cursor-pointer"
                title="Toggle Language"
              >
                <Globe size={11} />
                <span>{language === 'en-IN' ? 'EN' : 'தமிழ்'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowHelp(prev => !prev)}
                className={`p-1.5 rounded-lg text-indigo-200/80 hover:text-white transition-colors cursor-pointer ${showHelp ? 'bg-indigo-600 text-white' : 'hover:bg-white/10'}`}
                title="Voice Sequence Guide"
              >
                <HelpCircle size={16} />
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-indigo-200/60 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3 max-h-[82vh] overflow-y-auto">
            {/* COLLAPSIBLE SPOKEN SEQUENCE GUIDE */}
            <AnimatePresence>
              {showHelp && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50 rounded-2xl space-y-1.5 text-xs">
                    <div className="font-black uppercase text-[10px] text-indigo-900 dark:text-indigo-300 flex items-center justify-between">
                      <span>How to speak voice entry:</span>
                      <span className="text-indigo-500 font-bold">Say in any sequence!</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] text-center font-mono">
                      <div className="p-1.5 bg-white dark:bg-slate-800 rounded-xl border border-indigo-100 dark:border-indigo-900">
                        <span className="text-indigo-600 font-bold block">1. Weight</span>
                        <span className="text-slate-500">"15.4 kg"</span>
                      </div>
                      <div className="p-1.5 bg-white dark:bg-slate-800 rounded-xl border border-indigo-100 dark:border-indigo-900">
                        <span className="text-indigo-600 font-bold block">2. Size</span>
                        <span className="text-slate-500">"24 inch"</span>
                      </div>
                      <div className="p-1.5 bg-white dark:bg-slate-800 rounded-xl border border-indigo-100 dark:border-indigo-900">
                        <span className="text-indigo-600 font-bold block">3. Rate</span>
                        <span className="text-slate-500">"Rate 180"</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* COMPACT TOP BAR: CLIENT + FABRIC SELECTOR */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[9px] font-black uppercase text-slate-400 block mb-0.5 flex items-center gap-1">
                  <User size={10} className="text-indigo-500" />
                  <span>Client Ledger:</span>
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none"
                >
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[9px] font-black uppercase text-slate-400 block mb-0.5">
                  Fabric Type:
                </label>
                <select
                  value={parsedFabric}
                  onChange={(e) => setParsedFabric(e.target.value)}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none"
                >
                  {Object.keys(rates).map(ft => (
                    <option key={ft} value={ft}>{ft}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* COMPACT MIC & REAL-TIME SPEECH BAR */}
            <div className="p-3 bg-slate-900 text-white rounded-2xl border border-slate-800 flex items-center gap-3">
              <button
                type="button"
                onClick={isListening ? stopListening : startListening}
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-lg transition-all cursor-pointer ${
                  isListening
                    ? 'bg-rose-600 text-white ring-4 ring-rose-500/30 animate-pulse'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
              >
                {isListening ? <MicOff size={20} /> : <Mic size={20} />}
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[9px] uppercase font-black tracking-wider text-slate-400">
                  <span>{isListening ? '🎙️ Listening...' : 'Click Mic & Speak'}</span>
                  <button
                    type="button"
                    onClick={() => setShowTranscriptInput(prev => !prev)}
                    className="text-indigo-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>{showTranscriptInput ? 'Hide Text' : 'Edit Spoken'}</span>
                  </button>
                </div>
                <div className="text-xs font-mono text-indigo-300 truncate mt-0.5">
                  {transcript || interimTranscript || <span className="text-slate-500 italic">"Weight 15.4 measurement 24 rate 180"</span>}
                </div>
              </div>

              <button
                type="button"
                onClick={handleAiServerVoiceParse}
                disabled={isAiParsing}
                className="p-2 bg-indigo-600/80 hover:bg-indigo-500 text-white rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer disabled:opacity-50"
                title="AI Gemini Parse"
              >
                <Sparkles size={14} className={isAiParsing ? 'animate-spin' : ''} />
              </button>
            </div>

            {/* OPTIONAL HIDDEN TEXT INPUT FOR MANUAL TRANSCRIPT */}
            {showTranscriptInput && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <input
                  type="text"
                  value={transcript}
                  onChange={(e) => {
                    setTranscript(e.target.value);
                    parseVoiceText(e.target.value);
                  }}
                  placeholder="Type or edit spoken phrase..."
                  className="w-full p-2 bg-slate-800 text-white text-xs font-mono rounded-xl border border-slate-700 outline-none"
                />
              </motion.div>
            )}

            {/* TRADITIONAL VOUCHER PREVIEW CARD (COMPACT) */}
            <div className="p-3 bg-amber-50/90 dark:bg-slate-950 border-2 border-amber-300/60 dark:border-amber-500/30 rounded-2xl space-y-2 shadow-sm">
              <div className="flex items-center justify-between border-b border-dashed border-amber-300 dark:border-slate-800 pb-1.5 text-xs">
                <div className="flex items-center gap-1.5">
                  <FileText size={14} className="text-amber-600 dark:text-amber-400" />
                  <span className="font-black uppercase tracking-tight text-slate-900 dark:text-slate-100 text-xs">
                    TRADITIONAL VOUCHER PREVIEW
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleReadoutPreview}
                    className={`p-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      isSpeakingPreview ? 'bg-amber-600 text-white animate-pulse' : 'text-amber-800 dark:text-amber-300 hover:bg-amber-100'
                    }`}
                    title="Audio Readout"
                  >
                    <Volume2 size={15} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowManualEdit(prev => !prev)}
                    className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                    title="Fine-tune values manually"
                  >
                    <Edit3 size={15} />
                  </button>
                </div>
              </div>

              {/* TRADITIONAL LEDGER TABLE */}
              <div className="overflow-x-auto rounded-xl border border-amber-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <table className="w-full text-left text-[11px] font-mono border-collapse">
                  <thead>
                    <tr className="bg-amber-100/60 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black uppercase text-[9px] border-b border-amber-200 dark:border-slate-800">
                      <th className="p-2">Description</th>
                      <th className="p-2 text-center">Size</th>
                      <th className="p-2 text-right">Weight</th>
                      <th className="p-2 text-right">Rate</th>
                      <th className="p-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="p-2 font-bold text-slate-800 dark:text-slate-200">{parsedFabric} Roll</td>
                      <td className="p-2 text-center font-black text-indigo-600 dark:text-indigo-400">
                        {parsedMeasurement || 'Standard'}
                      </td>
                      <td className="p-2 text-right font-black text-slate-900 dark:text-white">
                        {(parsedWeight || 0).toFixed(2)} kg
                      </td>
                      <td className="p-2 text-right font-black text-slate-900 dark:text-white">
                        ₹{parsedRate || 0}
                      </td>
                      <td className="p-2 text-right font-black text-emerald-700 dark:text-emerald-400">
                        ₹{Math.round(currentTotalAmount).toLocaleString()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* FINE-TUNE INPUTS (EXPANDABLE) */}
              <AnimatePresence>
                {showManualEdit && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden pt-1"
                  >
                    <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                      <div>
                        <label className="text-[8px] font-black uppercase text-slate-400 block">Weight (kg):</label>
                        <input
                          type="number"
                          step="0.01"
                          value={parsedWeight ?? ''}
                          onChange={(e) => setParsedWeight(parseFloat(e.target.value) || 0)}
                          className="w-full p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="text-[8px] font-black uppercase text-slate-400 block">Size/Measurement:</label>
                        <input
                          type="text"
                          value={parsedMeasurement}
                          onChange={(e) => setParsedMeasurement(e.target.value)}
                          placeholder='e.g. 24"'
                          className="w-full p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="text-[8px] font-black uppercase text-slate-400 block">Rate (₹/kg):</label>
                        <input
                          type="number"
                          value={parsedRate ?? ''}
                          onChange={(e) => setParsedRate(parseFloat(e.target.value) || 0)}
                          className="w-full p-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* COMPACT FOOTER */}
          <div className="p-3 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setTranscript('');
                setInterimTranscript('');
                setParsedWeight(null);
                setParsedMeasurement('');
                setParsedRate(null);
              }}
              className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
              title="Reset"
            >
              <RotateCcw size={14} />
              <span className="hidden sm:inline">Reset</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmSave}
                disabled={!parsedWeight || parsedWeight <= 0}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 size={15} />
                <span>Save Entry</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
