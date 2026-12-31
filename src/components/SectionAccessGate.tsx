import React, { useState } from "react";
import { Lock, Wrench, ShieldAlert, Archive, Check, Eye, EyeOff } from "lucide-react";
import { ModuleType, MasterConfig } from "../types";

interface SectionAccessGateProps {
  module: ModuleType;
  config: MasterConfig;
  onUnlock: () => void;
}

export const SectionAccessGate: React.FC<SectionAccessGateProps> = ({
  module,
  config,
  onUnlock,
}) => {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(false);

  const getModuleInfo = () => {
    switch (module) {
      case "master":
        return {
          title: "Acceso a Panel Master",
          icon: Wrench,
          configuredKey: "VALQUIRIA",
        };
      case "residual":
        return {
          title: "Acceso a Residual",
          icon: Archive,
          configuredKey: config.claveResidual || "VALQUIRIA",
        };
      default:
        return {
          title: "Acceso Protegido",
          icon: Lock,
          configuredKey: "VALQUIRIA",
        };
    }
  };

  const { title, icon: Icon, configuredKey } = getModuleInfo();

  const cleanEntered = password.trim().toUpperCase();
  const cleanConfigured = (configuredKey || "").trim().toUpperCase();
  const masterKey = (config.claveMaster || "VALQUIRIA").trim().toUpperCase();
  const isMasterModule = module === "master";
  const isPasswordCorrect =
    cleanEntered.length > 0 &&
    (isMasterModule
      ? cleanEntered === "VALQUIRIA"
      : cleanEntered === cleanConfigured || cleanEntered === masterKey);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isPasswordCorrect) {
      setError(false);
      setPassword("");
      setShowPassword(false);
      onUnlock();
    } else {
      setError(true);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#18191e] border border-[#2b2d38] rounded-2xl p-7 shadow-2xl space-y-6 text-white">
        {/* Title with matching Icon exactly like reference images */}
        <div className="flex items-center justify-center gap-2.5 text-white">
          <h2 className="text-xl md:text-2xl font-bold tracking-tight text-white">{title}</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-2 tracking-wide">
              Clave de Acceso
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(false);
                }}
                placeholder=""
                className={`w-full bg-[#131417] border ${
                  error ? "border-red-500 ring-1 ring-red-500" : "border-[#323642] focus:border-gray-400"
                } rounded-lg pl-4 pr-11 py-2.5 text-sm text-white placeholder-gray-500 outline-none transition-all font-mono`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer p-1 transition-colors"
                title={showPassword ? "Ocultar clave" : "Mostrar clave"}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {error && (
              <p className="text-xs text-red-400 mt-2 font-medium flex items-center gap-1.5 animate-in fade-in">
                <ShieldAlert className="w-3.5 h-3.5" /> Clave incorrecta. Ingrese la clave asignada en Panel Master.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={!isPasswordCorrect}
            className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-sm cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition-all shadow-sm"
          >
            <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
            Ingresar
          </button>
        </form>
      </div>
    </div>
  );
};
