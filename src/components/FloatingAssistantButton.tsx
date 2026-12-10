import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';

export const ASSISTANT_FAB_POS_KEY = 'assistant_fab_pos';
export const ASSISTANT_FAB_SETTINGS_KEY = 'assistant_fab_settings_v1';

export interface AssistantFabSettings {
  visible: boolean;
  locked: boolean;
  snapToEdge: boolean;
  doubleTapToOpen: boolean;
}

export const DEFAULT_ASSISTANT_FAB_SETTINGS: AssistantFabSettings = {
  visible: true,
  locked: false,
  snapToEdge: true,
  doubleTapToOpen: false
};

export function loadAssistantFabSettings(): AssistantFabSettings {
  try {
    const raw = localStorage.getItem(ASSISTANT_FAB_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_ASSISTANT_FAB_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      visible: typeof parsed.visible === 'boolean' ? parsed.visible : DEFAULT_ASSISTANT_FAB_SETTINGS.visible,
      locked: typeof parsed.locked === 'boolean' ? parsed.locked : DEFAULT_ASSISTANT_FAB_SETTINGS.locked,
      snapToEdge: typeof parsed.snapToEdge === 'boolean' ? parsed.snapToEdge : DEFAULT_ASSISTANT_FAB_SETTINGS.snapToEdge,
      doubleTapToOpen: typeof parsed.doubleTapToOpen === 'boolean' ? parsed.doubleTapToOpen : DEFAULT_ASSISTANT_FAB_SETTINGS.doubleTapToOpen
    };
  } catch {
    return { ...DEFAULT_ASSISTANT_FAB_SETTINGS };
  }
}

export function saveAssistantFabSettings(settings: AssistantFabSettings): void {
  try {
    localStorage.setItem(ASSISTANT_FAB_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota / privacy errors
  }
}

interface FloatingAssistantButtonProps {
  visible: boolean;
  settings: AssistantFabSettings;
  resetSignal: number;
  onOpen: () => void;
}

const BUTTON_SIZE = 56;
const HOLD_TO_DRAG_MS = 400;
const MAX_TAP_MOVE_PX = 10;
const DOUBLE_TAP_WINDOW_MS = 350;
const IDLE_FADE_MS = 4000;

interface SafeBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function readSafeAreaInsets(): { top: number; right: number; bottom: number; left: number } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  try {
    const probe = document.createElement('div');
    probe.style.position = 'fixed';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
    probe.style.paddingRight = 'env(safe-area-inset-right, 0px)';
    probe.style.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
    probe.style.paddingLeft = 'env(safe-area-inset-left, 0px)';
    document.body.appendChild(probe);
    const cs = window.getComputedStyle(probe);
    const insets = {
      top: parseFloat(cs.paddingTop) || 0,
      right: parseFloat(cs.paddingRight) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0,
      left: parseFloat(cs.paddingLeft) || 0
    };
    document.body.removeChild(probe);
    return insets;
  } catch {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
}

function computeSafeBounds(): SafeBounds {
  const vv = window.visualViewport;
  const vw = vv ? vv.width : window.innerWidth;
  const vh = vv ? vv.height : window.innerHeight;
  const offsetLeft = vv ? vv.offsetLeft : 0;
  const offsetTop = vv ? vv.offsetTop : 0;

  const insets = readSafeAreaInsets();
  const isMobile = window.innerWidth < 768;
  // On mobile, stay cleanly above the sticky bottom nav (~64px) + safe area inset
  // On desktop, stay cleanly above the bottom-right status badge
  const bottomClearance = isMobile ? 84 : 72;
  const topClearance = 14;
  const sideClearance = 14;

  const minX = Math.round(offsetLeft + insets.left + sideClearance);
  const maxX = Math.max(minX, Math.round(offsetLeft + vw - insets.right - sideClearance - BUTTON_SIZE));
  const minY = Math.round(offsetTop + insets.top + topClearance);
  const maxY = Math.max(minY, Math.round(offsetTop + vh - insets.bottom - bottomClearance - BUTTON_SIZE));

  return { minX, maxX, minY, maxY };
}

function clampPos(pos: { x: number; y: number }, bounds: SafeBounds): { x: number; y: number } {
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, Math.round(pos.x))),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, Math.round(pos.y)))
  };
}

function getDefaultPos(bounds: SafeBounds): { x: number; y: number } {
  return { x: bounds.maxX, y: bounds.maxY };
}

function loadSavedPos(bounds: SafeBounds): { x: number; y: number } {
  try {
    const raw = localStorage.getItem(ASSISTANT_FAB_POS_KEY);
    if (!raw) return getDefaultPos(bounds);
    const parsed = JSON.parse(raw);
    if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number' && isFinite(parsed.x) && isFinite(parsed.y)) {
      return clampPos({ x: parsed.x, y: parsed.y }, bounds);
    }
  } catch {
    // ignore malformed storage
  }
  return getDefaultPos(bounds);
}

function savePos(pos: { x: number; y: number }): void {
  try {
    localStorage.setItem(ASSISTANT_FAB_POS_KEY, JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y) }));
  } catch {
    // ignore storage errors
  }
}

/** Detect any modal/dialog rendered by child tabs (e.g. QuickConfirmModal, WhatsAppShareModal, ScanPreviewModal) */
function hasAnyOpenDomModal(): boolean {
  if (typeof document === 'undefined') return false;
  const dialogEl = document.querySelector('[role="dialog"], [aria-modal="true"]');
  if (dialogEl) return true;

  const fixedOverlays = document.querySelectorAll<HTMLElement>('.fixed.inset-0');
  for (let i = 0; i < fixedOverlays.length; i++) {
    const el = fixedOverlays[i];
    if (el.dataset.assistantFabIgnore === 'true') continue;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
    const z = parseInt(style.zIndex, 10);
    if (!isNaN(z) && z >= 50) {
      return true;
    }
  }
  return false;
}

export const FloatingAssistantButton: React.FC<FloatingAssistantButtonProps> = ({
  visible,
  settings,
  resetSignal,
  onOpen
}) => {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 16, y: 16 };
    return loadSavedPos(computeSafeBounds());
  });
  const [isDragging, setIsDragging] = useState(false);
  const [isSnapping, setIsSnapping] = useState(false);
  const [isIdle, setIsIdle] = useState(false);
  const [hasDomModal, setHasDomModal] = useState(false);
  const [tapHintVisible, setTapHintVisible] = useState(false);

  const posRef = useRef(pos);
  posRef.current = pos;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  // Pointer gesture state
  const pointerIdRef = useRef<number | null>(null);
  const downTimeRef = useRef<number>(0);
  const downClientRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const movedTooMuchRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const holdTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const lastTapTimeRef = useRef<number>(0);
  const tapHintTimerRef = useRef<number | null>(null);
  const resetInitRef = useRef<number>(resetSignal);

  const scheduleIdle = useCallback(() => {
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    setIsIdle(false);
    idleTimerRef.current = window.setTimeout(() => {
      if (!isDraggingRef.current) {
        setIsIdle(true);
      }
    }, IDLE_FADE_MS);
  }, []);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  // Re-clamp position on mount, resize, orientation change, and virtual keyboard open/close
  useEffect(() => {
    const handleViewportChange = () => {
      const bounds = computeSafeBounds();
      setPos(prev => {
        const clamped = clampPos(prev, bounds);
        posRef.current = clamped;
        return clamped;
      });
    };

    handleViewportChange();
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('orientationchange', handleViewportChange);
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', handleViewportChange);
      vv.addEventListener('scroll', handleViewportChange);
    }

    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('orientationchange', handleViewportChange);
      if (vv) {
        vv.removeEventListener('resize', handleViewportChange);
        vv.removeEventListener('scroll', handleViewportChange);
      }
    };
  }, []);

  // Start idle timer whenever visible
  useEffect(() => {
    if (!visible) return;
    scheduleIdle();
    return () => {
      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [visible, scheduleIdle]);

  // Watch DOM for any child modal/dialog overlays so FAB stays hidden whenever any dialog is open
  useEffect(() => {
    if (!visible) {
      setHasDomModal(false);
      return;
    }
    const checkModals = () => {
      setHasDomModal(hasAnyOpenDomModal());
    };
    checkModals();
    const observer = new MutationObserver(checkModals);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'role', 'aria-modal'] });
    return () => observer.disconnect();
  }, [visible]);

  // Respond to "Reset button position" from System Hub
  useEffect(() => {
    if (resetSignal === resetInitRef.current) return;
    resetInitRef.current = resetSignal;
    try {
      localStorage.removeItem(ASSISTANT_FAB_POS_KEY);
    } catch {
      // ignore
    }
    const bounds = computeSafeBounds();
    const def = getDefaultPos(bounds);
    setIsSnapping(true);
    setPos(def);
    posRef.current = def;
    scheduleIdle();
    if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
    snapTimerRef.current = window.setTimeout(() => setIsSnapping(false), 260);
  }, [resetSignal, scheduleIdle]);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      clearHoldTimer();
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
      if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
      if (tapHintTimerRef.current) window.clearTimeout(tapHintTimerRef.current);
    };
  }, [clearHoldTimer]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    // Only respond to primary button / touch
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.stopPropagation();
    scheduleIdle();

    pointerIdRef.current = e.pointerId;
    downTimeRef.current = performance.now();
    downClientRef.current = { x: e.clientX, y: e.clientY };
    dragOffsetRef.current = {
      dx: e.clientX - posRef.current.x,
      dy: e.clientY - posRef.current.y
    };
    movedTooMuchRef.current = false;
    isDraggingRef.current = false;
    setIsDragging(false);
    setIsSnapping(false);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture failure
    }

    clearHoldTimer();
    if (!settingsRef.current.locked) {
      holdTimerRef.current = window.setTimeout(() => {
        if (pointerIdRef.current === e.pointerId && !movedTooMuchRef.current) {
          isDraggingRef.current = true;
          setIsDragging(true);
          setIsIdle(false);
          try {
            navigator.vibrate?.(25);
          } catch {
            // vibrate unsupported
          }
        }
      }, HOLD_TO_DRAG_MS);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;

    const dxFromStart = e.clientX - downClientRef.current.x;
    const dyFromStart = e.clientY - downClientRef.current.y;
    const dist = Math.hypot(dxFromStart, dyFromStart);

    if (!isDraggingRef.current) {
      if (dist >= MAX_TAP_MOVE_PX) {
        // User moved/scrolled before hold completed — cancel hold and block tap open
        movedTooMuchRef.current = true;
        clearHoldTimer();
      }
      return;
    }

    // Active drag: follow finger/pointer smoothly inside safe bounds
    e.preventDefault();
    const bounds = computeSafeBounds();
    const nextPos = clampPos(
      {
        x: e.clientX - dragOffsetRef.current.dx,
        y: e.clientY - dragOffsetRef.current.dy
      },
      bounds
    );
    posRef.current = nextPos;
    setPos(nextPos);
  };

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    if (pointerIdRef.current !== e.pointerId) return;

    clearHoldTimer();
    pointerIdRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      setIsDragging(false);

      const bounds = computeSafeBounds();
      let finalPos = clampPos(posRef.current, bounds);

      if (settingsRef.current.snapToEdge) {
        const midX = (bounds.minX + bounds.maxX) / 2;
        finalPos = {
          x: finalPos.x <= midX ? bounds.minX : bounds.maxX,
          y: finalPos.y
        };
        setIsSnapping(true);
        if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = window.setTimeout(() => setIsSnapping(false), 240);
      }

      posRef.current = finalPos;
      setPos(finalPos);
      savePos(finalPos);
      scheduleIdle();
      return;
    }

    scheduleIdle();

    if (cancelled) return;

    const elapsed = performance.now() - downTimeRef.current;
    const dist = Math.hypot(
      e.clientX - downClientRef.current.x,
      e.clientY - downClientRef.current.y
    );

    // Deliberate quick tap only: < 400ms and < 10px movement
    const isQuickDeliberateTap = !movedTooMuchRef.current && elapsed < HOLD_TO_DRAG_MS && dist < MAX_TAP_MOVE_PX;
    if (!isQuickDeliberateTap) return;

    if (settingsRef.current.doubleTapToOpen) {
      const now = performance.now();
      if (now - lastTapTimeRef.current <= DOUBLE_TAP_WINDOW_MS) {
        lastTapTimeRef.current = 0;
        setTapHintVisible(false);
        onOpenRef.current();
      } else {
        lastTapTimeRef.current = now;
        setTapHintVisible(true);
        if (tapHintTimerRef.current) window.clearTimeout(tapHintTimerRef.current);
        tapHintTimerRef.current = window.setTimeout(() => setTapHintVisible(false), 1100);
      }
    } else {
      onOpenRef.current();
    }
  };

  if (!visible || !settings.visible || hasDomModal) {
    return null;
  }

  return (
    <div
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        width: BUTTON_SIZE,
        height: BUTTON_SIZE,
        transition: isSnapping ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined
      }}
      className="fixed top-0 left-0 z-[45] print:hidden pointer-events-auto"
    >
      {/* Brief hint when Double-tap to open is active and user tapped once */}
      {tapHintVisible && !isDragging && (
        <div
          className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-[10px] font-bold shadow-lg border border-slate-700"
          role="status"
        >
          Tap again to open
        </div>
      )}

      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        onPointerEnter={() => scheduleIdle()}
        onFocus={() => scheduleIdle()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={
          settings.doubleTapToOpen
            ? 'Open Voice Assistant (double tap)'
            : 'Open Voice Assistant (tap to open, hold to move)'
        }
        title={
          settings.locked
            ? settings.doubleTapToOpen
              ? 'Voice Assistant (double-tap to open, position locked)'
              : 'Voice Assistant (tap to open, position locked)'
            : settings.doubleTapToOpen
              ? 'Voice Assistant (double-tap to open, hold to move)'
              : 'Voice Assistant (tap to open, hold to move)'
        }
        style={{
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
          touchAction: 'none',
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none'
        }}
        className={`relative w-14 h-14 rounded-full flex items-center justify-center text-white select-none cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400/70 transition-[transform,opacity,box-shadow] duration-200 ${
          isDragging
            ? 'scale-110 opacity-100 bg-[#0B5F30] ring-4 ring-emerald-400/50 shadow-2xl cursor-grabbing'
            : isIdle
              ? 'scale-90 opacity-45 bg-[#0B5F30] shadow-md hover:opacity-100 hover:scale-100'
              : 'scale-100 opacity-100 bg-gradient-to-br from-emerald-600 to-[#0B5F30] shadow-lg shadow-emerald-950/35 hover:brightness-105'
        }`}
      >
        {/* Subtle pulse ring (hidden while dragging or faded idle) */}
        {!isDragging && !isIdle && (
          <span
            aria-hidden="true"
            className="assistant-fab-pulse pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-400/70"
          />
        )}

        <Mic size={24} className="relative z-10 drop-shadow-xs" />
      </button>
    </div>
  );
};

export default FloatingAssistantButton;
