import React, { useState } from "react";
import { ShieldAlert, Check, Eye, EyeOff, LogOut, Loader2 } from "lucide-react";
import { User } from "firebase/auth";
import { MasterConfig } from "../types";

interface AppAccessGateProps {
  config: MasterConfig;
  firebaseUser: User | null;
  authReady: boolean;
  isAuthorizedOperator: boolean;
  checkingAccess: boolean;
  authError: string | null;
  standaloneMode?: boolean;
  onSignInWithGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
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
  firebaseUser,
  authReady,
  isAuthorizedOperator,
  checkingAccess,
  authError,
  standaloneMode = false,
  onSignInWithGoogle,
  onSignOut,
  onUnlock,
}) => {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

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

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    try {
      await onSignInWithGoogle();
    } finally {
      setIsSigningIn(false);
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

        {!authReady || checkingAccess ? (
          <div className="flex flex-col items-center justify-center py-6 space-y-3 text-gray-300">
            <Loader2 className="w-6 h-6 animate-spin text-red-500" />
            <p className="text-xs font-medium tracking-wide">
              {!authReady ? "Conectando con Firebase..." : "Verificando autorización..."}
            </p>
          </div>
        ) : !firebaseUser ? (
          <div className="space-y-4">
            <p className="text-xs text-gray-300 text-center leading-relaxed">
              Inicie sesión con su cuenta de Google autorizada para sincronizar la información en tiempo real entre dispositivos.
            </p>
            {authError && (
              <p className="text-xs text-red-400 font-medium flex items-center gap-1.5 bg-red-950/30 border border-red-900/60 rounded-xl px-3 py-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </p>
            )}
            <button
              type="button"
              disabled={isSigningIn}
              onClick={handleGoogleSignIn}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-xl bg-white hover:bg-gray-100 text-black font-bold text-sm cursor-pointer disabled:opacity-50 transition-all shadow-sm"
            >
              {isSigningIn ? (
                <Loader2 className="w-4 h-4 animate-spin text-black" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
              )}
              <span>{isSigningIn ? "Iniciando sesión..." : "Ingresar con Google"}</span>
            </button>
          </div>
        ) : !isAuthorizedOperator ? (
          <div className="space-y-4">
            <div className="bg-red-950/30 border border-red-800/70 rounded-xl p-4 space-y-2 text-xs text-red-200">
              <div className="flex items-center gap-2 font-bold text-red-400">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Cuenta no autorizada</span>
              </div>
              <p className="leading-relaxed">
                El correo <span className="font-mono font-bold text-white">{firebaseUser.email}</span> no está registrado en las cuentas autorizadas del Panel Master.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-sm cursor-pointer transition-all"
            >
              <LogOut className="w-4 h-4 text-gray-300" />
              <span>Cambiar cuenta de Google</span>
            </button>
          </div>
        ) : standaloneMode ? (
          <div className="flex flex-col items-center justify-center py-4 space-y-2 text-gray-300">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
            <p className="text-xs font-medium">Cargando módulo...</p>
          </div>
        ) : (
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

            <div className="flex items-center justify-between pt-2 border-t border-[#22242c] text-[11px] text-gray-400">
              <span className="truncate font-mono">{firebaseUser.email}</span>
              <button
                type="button"
                onClick={onSignOut}
                className="text-gray-300 hover:text-white underline shrink-0 ml-2 cursor-pointer"
              >
                Cambiar cuenta
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
