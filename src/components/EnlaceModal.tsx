import React, { useState } from "react";
import { Smartphone, X, Check, Copy, ExternalLink } from "lucide-react";
import { showAppToast } from "./SuccessToast";

interface EnlaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  urlLabel: string;
  url: string;
  toastMessage: string;
  moduleLabel: string;
}

const fallbackCopyText = (txt: string) => {
  try {
    const textArea = document.createElement("textarea");
    textArea.value = txt;
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    textArea.style.top = "0";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    document.execCommand("copy");
    document.body.removeChild(textArea);
  } catch (err) {
    console.error("Fallback copy error:", err);
  }
};

export const EnlaceModal: React.FC<EnlaceModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle = "Extensión exclusiva sincronizada en tiempo real con la aplicación",
  urlLabel,
  url,
  toastMessage,
  moduleLabel,
}) => {
  const [copiedSuccess, setCopiedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        fallbackCopyText(url);
      }
    } catch {
      fallbackCopyText(url);
    }
    setCopiedSuccess(true);
    showAppToast({
      title: "ENLACE COPIADO",
      message: toastMessage,
      moduleLabel,
      type: "success",
    });
    setTimeout(() => setCopiedSuccess(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl w-full max-w-lg flex flex-col shadow-2xl overflow-hidden text-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-[#cbd5e1]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-black border border-gray-700 rounded-xl flex items-center justify-center text-cyan-400 shrink-0 shadow-xs">
              <Smartphone className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-gray-900 uppercase tracking-wide">
                {title}
              </h3>
              <p className="text-[11px] text-gray-700 font-medium">{subtitle}</p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5 bg-[#cbd5e1]">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-black text-gray-800 uppercase tracking-wider">
              {urlLabel}
            </label>
            <input
              type="text"
              readOnly
              value={url}
              onClick={(e) => (e.target as HTMLInputElement).select()}
              className="w-full bg-white border border-gray-400 rounded-xl px-3.5 py-2.5 font-mono text-xs text-gray-900 font-semibold select-all normal-case focus:outline-none focus:border-black shadow-inner"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md border bg-black hover:bg-gray-800 text-white border-black"
            >
              {copiedSuccess ? (
                <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
              ) : (
                <Copy className="w-4 h-4 text-cyan-400 stroke-[2.5]" />
              )}
              <span>Copiar Enlace</span>
            </button>

            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md border bg-[#1c1d22] hover:bg-[#252830] text-white border-[#2b2d35]"
            >
              <ExternalLink className="w-4 h-4 text-amber-400 stroke-[2.5]" />
              <span>Abrir Enlace</span>
            </a>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-gray-300 flex items-center justify-end bg-[#cbd5e1]">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white text-xs font-bold transition-all cursor-pointer border border-[#2b2d35] shadow-xs"
          >
            <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Cerrar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
