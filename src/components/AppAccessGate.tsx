import React, { useState } from "react";
import { ShieldAlert, Check, Eye, EyeOff } from "lucide-react";
import { MasterConfig } from "../types";

interface AppAccessGateProps {
  config: MasterConfig;
  onUnlock: () => void;
}

const ChimeraIcon: React.FC<{ className?: string; flipped?: boolean }> = ({
  className = "w-7 h-7",
  flipped = false,
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="currentColor"
    xmlns="http://www.w3.org/2000/svg"
    className={`${className} ${flipped ? "-scale-x-100" : ""}`}
    aria-hidden="true"
  >
    {/* Dragon wing */}
    <path d="M28 24C21 15 11 11 5 12C9 16 11 20 11 24C15 23 19 24 22 27L28 24Z" />
    <path d="M24 28C16 23 9 23 4 26C9 28 13 31 15 35C18 32 21 31 25 32L24 28Z" />
    {/* Chimera horned lion head & mane */}
    <path d="M35 8C37 12 37 16 34 19C38 17 42 13 43 8C46 12 46 17 43 21C47 20 51 22 54 26C56 29 56 32 53 34L48 35C49 38 47 41 44 42L39 41C37 45 35 49 36 53H29C28 49 28 45 30 41L24 39C20 43 17 48 18 53H13C12 47 14 41 18 36C21 33 24 29 27 25C26 20 28 14 33 11L35 8Z" />
    {/* Serpent tail */}
    <path d="M19 39C14 41 9 40 7 36C5 32 8 28 12 29C10 31 9 33 11 35C13 37 16 36 18 35L19 39Z" />
    {/* Eye cutout detail */}
    <circle cx="43" cy="26" r="1.6" fill="#101116" />
  </svg>
);

export const AppAccessGate: React.FC<AppAccessGateProps> = ({
  config,
  onUnlock,
}) => {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(false);

  const cleanEntered = password.trim().toUpperCase();
  const configuredAppKey = (config.claveAccesoApp || "CECOM").trim().toUpperCase();
  const masterKey = (config.claveMaster || "VALQUIRIA").trim().toUpperCase();
  const isPasswordCorrect =
    cleanEntered.length > 0 &&
    (cleanEntered === configuredAppKey || cleanEntered === masterKey);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanEntered) return;

    if (isPasswordCorrect) {
      setError(false);
      setPassword("");
      onUnlock();
    } else {
      setError(true);
    }
  };

  return (
    <div className="min-h-screen w-full bg-black flex items-center justify-center p-4 antialiased font-sans">
      <div className="w-full max-w-md bg-[#101116] border-2 border-white rounded-2xl p-7 sm:p-8 shadow-[0_0_35px_rgba(255,255,255,0.1)] space-y-6 text-white animate-in fade-in zoom-in-95 duration-200">
        {/* Title with two red chimera icons at the start and end */}
        <div className="space-y-2 text-center">
          <div className="flex items-center justify-center gap-3">
            <div className="w-12 h-12 bg-[#18191e] border border-[#2b2d38] rounded-2xl flex items-center justify-center text-red-600 shrink-0 shadow-xs">
              <ChimeraIcon className="w-8 h-8 text-red-600" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-widest text-white uppercase leading-tight">
              QUIMERA
            </h1>
            <div className="w-12 h-12 bg-[#18191e] border border-[#2b2d38] rounded-2xl flex items-center justify-center text-red-600 shrink-0 shadow-xs">
              <ChimeraIcon className="w-8 h-8 text-red-600" flipped />
            </div>
          </div>
          <p className="text-xs sm:text-sm text-gray-300 font-semibold tracking-wide">
            Gerencia de Seguridad y Prevención
          </p>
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
                placeholder="Ingrese la clave de acceso"
                className={`w-full bg-[#090a0d] border ${
                  error
                    ? "border-red-500 ring-1 ring-red-500"
                    : "border-[#323642] focus:border-white focus:ring-1 focus:ring-white"
                } rounded-xl pl-4 pr-11 py-2.5 text-sm text-white placeholder-gray-500 outline-none transition-all font-mono tracking-wider`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer p-1 transition-colors"
                title={showPassword ? "Ocultar clave" : "Mostrar clave"}
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {error && (
              <p className="text-xs text-red-400 mt-2 font-medium flex items-center gap-1.5 animate-in fade-in">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Clave incorrecta. Verifique la clave configurada en Master.</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={!isPasswordCorrect}
            className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-sm cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition-all shadow-sm"
          >
            <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
            <span>Ingresar</span>
          </button>
        </form>
      </div>
    </div>
  );
};
