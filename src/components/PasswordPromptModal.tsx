import React, { useState } from "react";
import { Lock, ShieldAlert, X, Check, Eye, EyeOff } from "lucide-react";

interface PasswordPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  requiredPassword?: string;
  moduleTitle: string;
}

export const PasswordPromptModal: React.FC<PasswordPromptModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  requiredPassword = "VALQUIRIA",
  moduleTitle,
}) => {
  const [enteredPassword, setEnteredPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(false);

  if (!isOpen) return null;

  const cleanEntered = enteredPassword.trim().toUpperCase();
  const cleanRequired = (requiredPassword || "VALQUIRIA").trim().toUpperCase();
  const isPasswordCorrect =
    cleanEntered.length > 0 &&
    (cleanEntered === cleanRequired || cleanEntered === "VALQUIRIA");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPasswordCorrect) {
      setError(false);
      setEnteredPassword("");
      setShowPassword(false);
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
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 backdrop-blur-xs">
      <div className="bg-[#1e2025] border border-[#383d48] rounded-xl w-full max-w-sm p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-[#2d313b] pb-3">
          <div className="flex items-center gap-2 text-amber-400">
            <Lock className="w-4 h-4" />
            <h3 className="text-sm font-bold text-white uppercase">Acceso Protegido</h3>
          </div>
        </div>

        <p className="text-xs text-gray-300">
          Ingrese la clave de autorización para acceder al módulo <strong className="text-white">{moduleTitle}</strong>.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-gray-300 mb-1">Clave de Acceso</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                autoFocus
                value={enteredPassword}
                onChange={(e) => {
                  setEnteredPassword(e.target.value);
                  setError(false);
                }}
                placeholder="Clave de acceso..."
                className="w-full bg-[#131417] border border-[#2d313b] rounded pl-3 pr-10 py-2 text-xs text-white font-black font-mono focus:outline-none focus:border-gray-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer p-1 transition-colors"
                title={showPassword ? "Ocultar clave" : "Mostrar clave"}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {error && (
              <p className="text-[11px] text-red-400 mt-1 flex items-center gap-1 font-medium">
                <ShieldAlert className="w-3 h-3" /> Clave incorrecta.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#2d313b]">
            <button
              type="button"
              onClick={() => {
                setEnteredPassword("");
                setShowPassword(false);
                setError(false);
                onClose();
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs cursor-pointer transition-all shadow-sm"
            >
              <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!isPasswordCorrect}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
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
