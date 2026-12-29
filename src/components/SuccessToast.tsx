import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export type ToastType = "success" | "error" | "info" | string;

export interface ToastData {
  title?: string;
  message?: string;
  detail?: string;
  moduleLabel?: string;
  type?: ToastType;
  duration?: number;
}

export interface SuccessToastProps extends ToastData {
  isOpen: boolean;
  onClose: () => void;
}

interface ActiveToastState extends ToastData {
  id: string;
}

// In-memory singleton pub/sub to guarantee zero missed events
type ToastListener = (toast: ActiveToastState | null) => void;
const listeners = new Set<ToastListener>();
let currentGlobalToast: ActiveToastState | null = null;
let activeDismissTimer: ReturnType<typeof setTimeout> | null = null;
let toastSequence = 0;

export const hideAppToast = () => {
  if (activeDismissTimer) {
    clearTimeout(activeDismissTimer);
    activeDismissTimer = null;
  }
  currentGlobalToast = null;
  listeners.forEach((listener) => {
    try {
      listener(null);
    } catch (e) {
      console.error("Error in toast listener", e);
    }
  });
};

export const showAppToast = (toast: ToastData) => {
  if (activeDismissTimer) {
    clearTimeout(activeDismissTimer);
    activeDismissTimer = null;
  }

  toastSequence += 1;
  const duration = toast.duration ?? 4200;
  const id = `toast-${Date.now()}-${toastSequence}`;
  const fullToast: ActiveToastState = {
    ...toast,
    id,
    duration,
  };

  currentGlobalToast = fullToast;
  listeners.forEach((listener) => {
    try {
      listener(fullToast);
    } catch (e) {
      console.error("Error in toast listener", e);
    }
  });

  activeDismissTimer = setTimeout(() => {
    if (currentGlobalToast?.id === id) {
      hideAppToast();
    }
  }, duration);
};

/**
 * Modern, prominent Toast Container mounted at the top-right of the viewport
 * using a React portal to prevent any clipping, z-index conflicts, or layout inheritance.
 */
export const SuccessToastContainer: React.FC = () => {
  const [activeToast, setActiveToast] = useState<ActiveToastState | null>(currentGlobalToast);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);

    const handleUpdate = (t: ActiveToastState | null) => {
      setActiveToast(t);
    };

    listeners.add(handleUpdate);
    setActiveToast(currentGlobalToast);

    return () => {
      listeners.delete(handleUpdate);
    };
  }, []);

  if (!isMounted || !activeToast || typeof document === "undefined") {
    return null;
  }

  const toastType = activeToast.type || "success";
  const displayTitle = activeToast.title || (toastType === "success" ? "¡PROCESO EXITOSO!" : "¡NOTIFICACIÓN!");
  const displayMessage = activeToast.message || "";
  const displayDetail = activeToast.detail || "";
  const duration = activeToast.duration ?? 4200;

  const toastCard = (
    <div
      key={activeToast.id}
      id="global-toast-notification"
      role="alert"
      aria-live="assertive"
      style={{ zIndex: 999999, animation: "toastEnter 180ms ease-out forwards" }}
      className="fixed top-6 right-6 max-w-[92vw] sm:max-w-md w-full pointer-events-auto"
    >
      <div
        className={`relative overflow-hidden rounded-2xl p-4 shadow-2xl backdrop-blur-xl border-2 flex flex-col gap-2.5 ${
          toastType === "success"
            ? "bg-[#10131a]/95 border-emerald-500/80 shadow-[0_12px_45px_rgba(0,0,0,0.85),0_0_30px_rgba(16,185,129,0.35)]"
            : toastType === "error"
            ? "bg-[#181114]/95 border-rose-500/80 shadow-[0_12px_45px_rgba(0,0,0,0.85),0_0_30px_rgba(244,63,94,0.35)]"
            : "bg-[#0f141c]/95 border-sky-500/80 shadow-[0_12px_45px_rgba(0,0,0,0.85),0_0_30px_rgba(56,189,248,0.35)]"
        }`}
      >
        <div className="flex items-start gap-3.5">
          {/* Icon Badge */}
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-inner mt-0.5 ${
              toastType === "success"
                ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/50 shadow-emerald-950"
                : toastType === "error"
                ? "bg-rose-500/20 text-rose-400 border-rose-500/50 shadow-rose-950"
                : "bg-sky-500/20 text-sky-400 border-sky-500/50 shadow-sky-950"
            }`}
          >
            {toastType === "success" ? (
              <CheckCircle2 className="w-5 h-5 stroke-[2.6]" />
            ) : toastType === "error" ? (
              <AlertCircle className="w-5 h-5 stroke-[2.6]" />
            ) : (
              <Info className="w-5 h-5 stroke-[2.6]" />
            )}
          </div>

          {/* Content Body */}
          <div className="flex-1 min-w-0 pr-1">
            {/* Top header row with status title & module pill */}
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span
                className={`text-[11px] font-black uppercase tracking-wider leading-none ${
                  toastType === "success"
                    ? "text-emerald-400"
                    : toastType === "error"
                    ? "text-rose-400"
                    : "text-sky-400"
                }`}
              >
                {displayTitle}
              </span>
              {activeToast.moduleLabel && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-zinc-800 text-zinc-300 border border-zinc-700/80 shrink-0">
                  {activeToast.moduleLabel}
                </span>
              )}
            </div>

            {/* Primary message */}
            {displayMessage && (
              <p className="text-sm font-bold text-white leading-snug tracking-tight">
                {displayMessage}
              </p>
            )}

            {/* Detailed item description */}
            {displayDetail && (
              <p className="text-xs text-zinc-300 font-medium leading-relaxed mt-0.5 break-words">
                {displayDetail}
              </p>
            )}
          </div>

          {/* Dismiss button */}
          <button
            type="button"
            onClick={hideAppToast}
            className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0 mt-0.5"
            title="Cerrar notificación"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Visual auto-dismiss progress line */}
        <div className="w-full bg-zinc-800/80 h-1 rounded-full overflow-hidden mt-1">
          <div
            key={`progress-${activeToast.id}`}
            className={`h-full rounded-full ${
              toastType === "success"
                ? "bg-emerald-500"
                : toastType === "error"
                ? "bg-rose-500"
                : "bg-sky-500"
            }`}
            style={{
              animation: `shrinkWidth ${duration}ms linear forwards`,
            }}
          />
        </div>
      </div>
      <style>{`
        @keyframes shrinkWidth {
          from { width: 100%; }
          to { width: 0%; }
        }
        @keyframes toastEnter {
          from { opacity: 0.7; transform: translateY(-6px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );

  return createPortal(toastCard, document.body);
};

/**
 * Backward-compatible SuccessToast component.
 * Uses a ref for onClose so parent re-renders never re-trigger an old toast.
 */
export const SuccessToast: React.FC<SuccessToastProps> = ({
  isOpen,
  onClose,
  title = "¡PROCESO EXITOSO!",
  message,
  detail,
  moduleLabel,
  type = "success",
  duration = 4200,
}) => {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (isOpen) {
      showAppToast({
        title,
        message,
        detail,
        moduleLabel,
        type,
        duration,
      });
      const timer = setTimeout(() => {
        onCloseRef.current?.();
      }, duration);
      return () => clearTimeout(timer);
    }
  }, [isOpen, title, message, detail, moduleLabel, type, duration]);

  return null;
};
