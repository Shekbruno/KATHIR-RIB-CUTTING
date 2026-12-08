import React, { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X, Clock } from 'lucide-react';

interface CustomDatePickerProps {
  value: string; // "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" (support both date and datetime-local)
  onChange: (value: string) => void;
  showTime?: boolean;
  placeholder?: string;
  className?: string;
  maxDate?: string; // Optional "YYYY-MM-DD" upper bound (e.g. today)
}

export default function CustomDatePicker({
  value,
  onChange,
  showTime = false,
  placeholder = "Select Date",
  className = "",
  maxDate
}: CustomDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Parse initial date
  const parseDate = (valStr: string) => {
    if (!valStr) return new Date();
    // Parse YYYY-MM-DD format as a local date to avoid timezone shift glitches
    if (/^\d{4}-\d{2}-\d{2}$/.test(valStr)) {
      const [year, month, day] = valStr.split('-').map(Number);
      return new Date(year, month - 1, day);
    }
    // Parse YYYY-MM-DDTHH:mm or ISO format as local date & time to preserve user selection
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(valStr)) {
      const [datePart, timePart] = valStr.split('T');
      const [year, month, day] = datePart.split('-').map(Number);
      const [hours, minutes] = timePart.substring(0, 5).split(':').map(Number);
      return new Date(year, month - 1, day, hours, minutes);
    }
    const d = new Date(valStr);
    return isNaN(d.getTime()) ? new Date() : d;
  };

  const initialDate = parseDate(value);
  const [currentYear, setCurrentYear] = useState(initialDate.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(initialDate.getMonth()); // 0-indexed
  const [selectedTime, setSelectedTime] = useState(() => {
    if (showTime && value) {
      const d = parseDate(value);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
    return "12:00";
  });

  // Keep internal calendar month in sync with external value updates
  useEffect(() => {
    const d = parseDate(value);
    setCurrentYear(d.getFullYear());
    setCurrentMonth(d.getMonth());
    if (showTime && value) {
      setSelectedTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    }
  }, [value, showTime]);

  // Handle click outside to close popover
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const daysOfWeek = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

  // Get total days in a month
  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  // Get starting day of the month (0 = Sunday, 1 = Monday, etc.)
  const getStartDayOfMonth = (year: number, month: number) => {
    return new Date(year, month, 1).getDay();
  };

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const startDay = getStartDayOfMonth(currentYear, currentMonth);

  // Generate days array (including empty slots for start alignment)
  const daysArray: (number | null)[] = [];
  for (let i = 0; i < startDay; i++) {
    daysArray.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    daysArray.push(i);
  }

  // Prev/Next Month Handlers
  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  };

  const selectDay = (day: number) => {
    let yearStr = String(currentYear);
    let monthStr = String(currentMonth + 1).padStart(2, '0');
    let dayStr = String(day).padStart(2, '0');

    if (showTime) {
      // Return datetime-local compatible string: YYYY-MM-DDTHH:mm
      const formatted = `${yearStr}-${monthStr}-${dayStr}T${selectedTime}`;
      onChange(formatted);
    } else {
      // Return standard date string: YYYY-MM-DD
      const formatted = `${yearStr}-${monthStr}-${dayStr}`;
      onChange(formatted);
    }
    
    // Close on selection if not selecting time specifically, or close anyway for standard dates
    if (!showTime) {
      setIsOpen(false);
    }
  };

  const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = e.target.value;
    setSelectedTime(newTime);
    
    // If we have an existing date, update the time part
    const d = parseDate(value);
    const yearStr = String(d.getFullYear());
    const monthStr = String(d.getMonth() + 1).padStart(2, '0');
    const dayStr = String(d.getDate()).padStart(2, '0');
    const formatted = `${yearStr}-${monthStr}-${dayStr}T${newTime}`;
    onChange(formatted);
  };

  // Formatted date text to display in the button
  const getDisplayText = () => {
    if (!value) return placeholder;
    try {
      const d = parseDate(value);
      const options: Intl.DateTimeFormatOptions = showTime 
        ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { day: '2-digit', month: 'short', year: 'numeric' };
      return d.toLocaleDateString('en-IN', options);
    } catch {
      return value;
    }
  };

  // Helper to check if a grid day matches the currently selected date value
  const isSelected = (day: number | null) => {
    if (day === null) return false;
    if (!value) return false; // Fixed: If value is empty, do not highlight as selected
    const d = parseDate(value);
    return d.getDate() === day && d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  };

  // Helper to check if a grid day is today
  const isToday = (day: number | null) => {
    if (day === null) return false;
    const today = new Date();
    return today.getDate() === day && today.getMonth() === currentMonth && today.getFullYear() === currentYear;
  };

  // Helper to check if a grid day exceeds maxDate
  const isDisabledDay = (day: number | null) => {
    if (day === null || !maxDate) return false;
    const maxD = parseDate(maxDate);
    maxD.setHours(23, 59, 59, 999);
    const cellDate = new Date(currentYear, currentMonth, day);
    return cellDate.getTime() > maxD.getTime();
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between gap-2.5 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-slate-50 dark:hover:bg-slate-850/50 transition-all text-slate-800 dark:text-slate-100 font-mono text-xs font-bold shadow-sm text-left cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Calendar size={14} className="text-indigo-500 shrink-0" />
          <span>{getDisplayText()}</span>
        </div>
        <ChevronRight size={13} className={`text-slate-400 transition-transform ${isOpen ? 'rotate-90 text-indigo-500' : ''}`} />
      </button>

      {/* Popover Calendar */}
      {isOpen && (
        <div className="absolute z-50 mt-1.5 left-0 sm:left-auto sm:right-0 w-[280px] p-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl ring-4 ring-indigo-500/5 animate-fade-in">
          {/* Header */}
          <div className="flex items-center justify-between mb-3.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
            >
              <ChevronLeft size={15} />
            </button>
            <div className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 font-sans">
              {months[currentMonth]} {currentYear}
            </div>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {/* Days of Week label */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
            {daysOfWeek.map((day, idx) => (
              <span key={idx} className="text-[10px] font-black uppercase text-slate-400 font-sans">
                {day}
              </span>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-1 text-center font-mono text-xs font-bold">
            {daysArray.map((day, index) => {
              if (day === null) {
                return <div key={`empty-${index}`} className="aspect-square" />;
              }

              const selected = isSelected(day);
              const today = isToday(day);
              const disabled = isDisabledDay(day);

              return (
                <button
                  key={`day-${day}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => !disabled && selectDay(day)}
                  className={`aspect-square w-full rounded-lg flex items-center justify-center transition-all relative
                    ${disabled
                      ? 'text-slate-300 dark:text-slate-700 cursor-not-allowed opacity-45'
                      : selected 
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/10 cursor-pointer' 
                        : today 
                          ? 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/30 cursor-pointer' 
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer'
                    }
                  `}
                >
                  {day}
                  {today && !selected && !disabled && (
                    <span className="absolute bottom-1 w-1 h-1 bg-indigo-500 rounded-full" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Optional Time Selector */}
          {showTime && (
            <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-900 flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Clock size={11} className="text-indigo-500" />
                <span>Select Time:</span>
              </span>
              <input
                type="time"
                value={selectedTime}
                onChange={handleTimeChange}
                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 font-mono text-xs font-bold outline-none text-slate-800 dark:text-slate-100 w-[100px]"
              />
            </div>
          )}

          {/* Quick presets footer */}
          <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-900 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCurrentYear(now.getFullYear());
                setCurrentMonth(now.getMonth());
                selectDay(now.getDate());
              }}
              className="text-[10px] font-black uppercase tracking-widest text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 cursor-pointer"
            >
              Select Today
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
