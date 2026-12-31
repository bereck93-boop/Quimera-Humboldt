import React, { useState } from "react";
import { X, Check, Eye, EyeOff } from "lucide-react";

interface AccessPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
  description?: string;
  validPins?: string[];
}

export const AccessPinModal: React.FC<AccessPinModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  title = "Editar Colaborador",
  description = "Ingrese la clave para editar los datos del colaborador.",
  validPins,
}) => {
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState(false);

  if (!isOpen) return null;

  const cleanPin = pin.trim().toUpperCase();
  const defaultAllowed = ["VALQUIRIA"];
  const allowed = validPins
    ? [...defaultAllowed, ...validPins.map((p) => (p || "").trim().toUpperCase())]
    : defaultAllowed;
  const isPinCorrect = cleanPin.length > 0 && allowed.includes(cleanPin);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isPinCorrect) {
      setError(false);
      setPin("");
      setShowPin(false);
      try {
        onSuccess();
      } finally {
        onClose();
      }
    } else {
      setError(true);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-[#18191e] border border-[#2b2d38] rounded-2xl shadow-2xl w-full max-w-md overflow-hidden relative text-white">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-2 border-b border-[#2b2d38]">
          <h3 className="text-base md:text-lg font-bold text-white tracking-wide">{title}</h3>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="px-6 py-4 space-y-4">
          <p className="text-xs md:text-sm text-gray-300 leading-relaxed">{description}</p>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-300">Clave de Acceso</label>
            <div className="relative">
              <input
                type={showPin ? "text" : "password"}
                maxLength={20}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  if (error) setError(false);
                }}
                placeholder="••••"
                autoFocus
                className={`w-full bg-[#131417] border ${
                  error
                    ? "border-red-500 ring-1 ring-red-500"
                    : "border-[#323642] focus:border-gray-400 focus:ring-1 focus:ring-gray-400"
                } rounded-xl pl-11 pr-11 py-2.5 text-sm text-white placeholder-gray-500 outline-none transition-all tracking-widest text-center font-mono`}
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer p-1 transition-colors"
                title={showPin ? "Ocultar clave" : "Mostrar clave"}
                tabIndex={-1}
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {error && <p className="text-[11px] text-red-400 font-medium">Clave incorrecta.</p>}
          </div>

          {/* Footer buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#2b2d38]">
            <button
              type="button"
              onClick={() => {
                setPin("");
                setShowPin(false);
                setError(false);
                onClose();
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white text-xs md:text-sm font-bold transition-all cursor-pointer border border-[#2b2d35] shadow-sm"
            >
              <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!isPinCorrect}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-xs md:text-sm font-bold disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer shadow-sm"
            >
              <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
              Ingresar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
