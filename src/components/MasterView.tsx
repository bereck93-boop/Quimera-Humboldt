import React, { useState, useEffect, useRef } from "react";
import { KeyRound, Check, UserPlus, Trash2, Users, Tag } from "lucide-react";
import { MasterConfig } from "../types";
import { showAppToast } from "./SuccessToast";

export interface AuthorizedUserEntry {
  email: string;
  etiqueta?: string;
  addedBy?: string;
  timestamp: number;
}

interface MasterViewProps {
  config: MasterConfig;
  onSaveConfig: (cfg: MasterConfig, actionDesc?: string) => Promise<void>;
  isAdminUser?: boolean;
  currentUserEmail?: string | null;
  authorizedUsers?: AuthorizedUserEntry[];
  onAddAuthorizedUser?: (email: string, etiqueta?: string) => Promise<void>;
  onUpdateAuthorizedUserLabel?: (email: string, etiqueta: string) => Promise<void>;
  onRemoveAuthorizedUser?: (email: string) => Promise<void>;
}

export const MasterView: React.FC<MasterViewProps> = ({
  config,
  onSaveConfig,
  isAdminUser = false,
  currentUserEmail,
  authorizedUsers = [],
  onAddAuthorizedUser,
  onUpdateAuthorizedUserLabel,
  onRemoveAuthorizedUser,
}) => {
  const [formData, setFormData] = useState<MasterConfig>({
    claveMaster: "VALQUIRIA",
    claveAccesoApp: config.claveAccesoApp || "CECOM",
    claveBorrarDatos: config.claveBorrarDatos || "VALQUIRIA",
    claveDescargarDatos: config.claveDescargarDatos || "VALQUIRIA",
    claveEditar: config.claveEditar || "VALQUIRIA",
    claveBaseDatos: config.claveBaseDatos || "VALQUIRIA",
    claveResidual: config.claveResidual || "VALQUIRIA",
    claveHistorial: config.claveHistorial || "VALQUIRIA",
    claveQrRecorridos: config.claveQrRecorridos || "VALQUIRIA",
  });

  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [newAuthEmail, setNewAuthEmail] = useState("");
  const [newAuthLabel, setNewAuthLabel] = useState("");
  const [isAddingEmail, setIsAddingEmail] = useState(false);
  const [draftLabels, setDraftLabels] = useState<Record<string, string>>({});
  const [savingLabelEmail, setSavingLabelEmail] = useState<string | null>(null);
  const savingLockRef = useRef<Record<string, boolean>>({});

  // Synchronize when config loads from Firestore
  useEffect(() => {
    if (config) {
      setFormData({
        claveMaster: "VALQUIRIA",
        claveAccesoApp: config.claveAccesoApp || "CECOM",
        claveBorrarDatos: config.claveBorrarDatos || "VALQUIRIA",
        claveDescargarDatos: config.claveDescargarDatos || "VALQUIRIA",
        claveEditar: config.claveEditar || "VALQUIRIA",
        claveBaseDatos: config.claveBaseDatos || "VALQUIRIA",
        claveResidual: config.claveResidual || "VALQUIRIA",
        claveHistorial: config.claveHistorial || "VALQUIRIA",
        claveQrRecorridos: config.claveQrRecorridos || "VALQUIRIA",
      });
    }
  }, [config]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Determine what changed for the audit log
    const changedFields: string[] = [];
    if ((formData.claveAccesoApp || "CECOM") !== (config.claveAccesoApp || "CECOM")) {
      changedFields.push("Clave de Acceso a la Aplicación (QUIMERA)");
    }
    if (formData.claveBorrarDatos !== (config.claveBorrarDatos || "VALQUIRIA")) {
      changedFields.push("Clave de Botón Borrar Datos");
    }
    if (formData.claveDescargarDatos !== (config.claveDescargarDatos || "VALQUIRIA")) {
      changedFields.push("Clave de Botón Descargar Datos");
    }
    if (formData.claveEditar !== (config.claveEditar || "VALQUIRIA")) {
      changedFields.push("Clave de Acción Editar");
    }
    if (formData.claveBaseDatos !== (config.claveBaseDatos || "VALQUIRIA")) {
      changedFields.push("Clave de Acceso (Base de Datos)");
    }
    if (formData.claveResidual !== (config.claveResidual || "VALQUIRIA")) {
      changedFields.push("Clave de Acceso (Residual)");
    }
    if (formData.claveHistorial !== (config.claveHistorial || "VALQUIRIA")) {
      changedFields.push("Clave Botón Todo el Historial / Calendario");
    }
    if (formData.claveQrRecorridos !== (config.claveQrRecorridos || "VALQUIRIA")) {
      changedFields.push("Clave Botón QR");
    }

    const actionDesc =
      changedFields.length > 0
        ? `Cambio de parámetros de seguridad: ${changedFields.join(", ")}`
        : "Actualización de Contraseñas y Claves de Acceso";

    setIsSaving(true);
    try {
      await Promise.race([
        onSaveConfig(formData, actionDesc),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
      setSavedSuccess(true);
      showAppToast({
        title: "Configuración guardada",
        detail: "Claves de seguridad actualizadas con éxito",
        moduleLabel: "MASTER",
        type: "success",
      });
      setTimeout(() => setSavedSuccess(false), 3500);
    } catch (err: any) {
      console.error("Error al guardar contraseñas:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddAuthorizedUser) return;
    const clean = newAuthEmail.trim().toLowerCase();
    const cleanLabel = newAuthLabel.trim().slice(0, 80);
    if (!clean || !/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(clean)) {
      showAppToast({
        title: "Correo inválido",
        detail: "Ingrese un correo electrónico válido (ej: operador@gmail.com)",
        moduleLabel: "MASTER",
        type: "error",
      });
      return;
    }
    setIsAddingEmail(true);
    try {
      await onAddAuthorizedUser(clean, cleanLabel);
      setNewAuthEmail("");
      setNewAuthLabel("");
    } finally {
      setIsAddingEmail(false);
    }
  };

  const commitLabel = async (email: string, savedLabel?: string) => {
    if (!onUpdateAuthorizedUserLabel) return;
    const emailLower = email.toLowerCase();
    if (savingLockRef.current[emailLower]) return;
    const currentDraft = draftLabels[emailLower];
    if (currentDraft === undefined) return;
    const nextTrimmed = currentDraft.trim().slice(0, 80);
    const prevTrimmed = (savedLabel || "").trim();
    if (nextTrimmed === prevTrimmed) {
      setDraftLabels((prev) => {
        const copy = { ...prev };
        delete copy[emailLower];
        return copy;
      });
      return;
    }
    savingLockRef.current[emailLower] = true;
    setSavingLabelEmail(emailLower);
    try {
      await onUpdateAuthorizedUserLabel(emailLower, nextTrimmed);
      setDraftLabels((prev) => {
        const copy = { ...prev };
        delete copy[emailLower];
        return copy;
      });
    } finally {
      savingLockRef.current[emailLower] = false;
      setSavingLabelEmail(null);
    }
  };

  const renderLabelEditor = (email: string, savedLabel?: string) => {
    const emailLower = email.toLowerCase();
    const value = draftLabels[emailLower] !== undefined ? draftLabels[emailLower] : (savedLabel || "");
    const isDirty = value.trim() !== (savedLabel || "").trim();
    const isThisSaving = savingLabelEmail === emailLower;

    return (
      <div className="flex items-center gap-1.5 w-full sm:w-auto sm:min-w-[210px] sm:max-w-[260px]">
        <div className="relative flex-1">
          <Tag className="w-3.5 h-3.5 text-amber-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            maxLength={80}
            value={value}
            disabled={!onUpdateAuthorizedUserLabel || isThisSaving}
            onChange={(e) =>
              setDraftLabels((prev) => ({ ...prev, [emailLower]: e.target.value }))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void commitLabel(emailLower, savedLabel);
              }
            }}
            onBlur={() => {
              void commitLabel(emailLower, savedLabel);
            }}
            placeholder="Colocar etiqueta..."
            className="w-full bg-gray-50 border border-gray-300 focus:bg-white focus:border-black rounded-lg pl-8 pr-2.5 py-1.5 text-xs font-semibold text-black placeholder-gray-400 focus:outline-none transition-colors"
          />
        </div>
        {isDirty && (
          <button
            type="button"
            disabled={isThisSaving}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => void commitLabel(emailLower, savedLabel)}
            className="p-1.5 rounded-lg bg-[#1c1d22] hover:bg-[#252830] text-emerald-400 cursor-pointer shrink-0 disabled:opacity-40"
            title="Guardar etiqueta"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Centered Top Heading */}
      <div className="flex flex-col items-center justify-center pt-2 pb-2">
        <div className="flex items-center gap-3 text-black">
          <div className="w-10 h-10 sm:w-11 sm:h-11 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <KeyRound className="w-5 h-5 text-black" />
          </div>
          <h1 className="text-2xl font-black tracking-wide text-black uppercase">PANEL MASTER</h1>
          <div className="w-10 h-10 sm:w-11 sm:h-11 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <KeyRound className="w-5 h-5 text-black" />
          </div>
        </div>
        <p className="text-xs text-gray-900 font-medium mt-0.5">
          Gestión de Claves de Acceso y Auditoría de Seguridad
        </p>
      </div>

      {/* Top Card: Gestionar Contraseñas */}
      <div className="max-w-2xl mx-auto bg-gray-100 border border-gray-200 rounded-2xl p-6 shadow-xs">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-5">
          <div>
            <h2 className="text-base font-bold text-black tracking-wide">Gestionar Contraseñas</h2>
            <p className="text-xs text-gray-900">Configure los códigos de autorización del sistema.</p>
          </div>
          {savedSuccess && (
            <span className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg flex items-center gap-1.5 animate-in fade-in font-medium">
              <Check className="w-4 h-4" />
              ¡Cambios guardados con éxito!
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="text-black font-semibold block mb-1">
              Clave de Acceso a la Aplicación (QUIMERA)
            </label>
            <input
              type="text"
              required
              value={formData.claveAccesoApp || "CECOM"}
              onChange={(e) => setFormData({ ...formData, claveAccesoApp: e.target.value.toUpperCase() })}
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-2.5 font-mono font-semibold uppercase focus:outline-none focus:border-gray-400"
            />
          </div>

          <div>
            <label className="text-black font-semibold block mb-1">Clave de Acción Editar</label>
            <input
              type="text"
              required
              value={formData.claveEditar}
              onChange={(e) => setFormData({ ...formData, claveEditar: e.target.value.toUpperCase() })}
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-2.5 font-mono font-semibold uppercase focus:outline-none focus:border-gray-400"
            />
          </div>

          <div>
            <label className="text-black font-semibold block mb-1">Clave Botón Borrar Datos</label>
            <input
              type="text"
              required
              value={formData.claveBorrarDatos}
              onChange={(e) => setFormData({ ...formData, claveBorrarDatos: e.target.value.toUpperCase() })}
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-2.5 font-mono font-semibold uppercase focus:outline-none focus:border-gray-400"
            />
          </div>

          <div>
            <label className="text-black font-semibold block mb-1">Clave Botón Descargar Datos</label>
            <input
              type="text"
              required
              value={formData.claveDescargarDatos}
              onChange={(e) => setFormData({ ...formData, claveDescargarDatos: e.target.value.toUpperCase() })}
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-2.5 font-mono font-semibold uppercase focus:outline-none focus:border-gray-400"
            />
          </div>

          <div>
            <label className="text-black font-semibold block mb-1">Clave de Acceso (Base de Datos)</label>
            <input
              type="text"
              required
              value={formData.claveBaseDatos}
              onChange={(e) => setFormData({ ...formData, claveBaseDatos: e.target.value.toUpperCase() })}
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-2.5 font-mono font-semibold uppercase focus:outline-none focus:border-gray-400"
            />
          </div>

          <div>
            <label className="text-black font-semibold block mb-1">Clave de Acceso (Residual)</label>
            <input
              type="text"
              required
              value={formData.claveResidual}
              onChange={(e) => setFormData({ ...formData, claveResidual: e.target.value.toUpperCase() })}
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-2.5 font-mono font-semibold uppercase focus:outline-none focus:border-gray-400"
            />
          </div>

          <div>
            <label className="text-black font-semibold block mb-1">Clave Botón Todo el Historial (Calendario)</label>
            <input
              type="text"
              required
              value={formData.claveHistorial || "VALQUIRIA"}
              onChange={(e) => setFormData({ ...formData, claveHistorial: e.target.value.toUpperCase() })}
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-2.5 font-mono font-semibold uppercase focus:outline-none focus:border-gray-400"
            />
          </div>

          <div>
            <label className="text-black font-semibold block mb-1">Clave Botón QR</label>
            <input
              type="text"
              required
              value={formData.claveQrRecorridos || "VALQUIRIA"}
              onChange={(e) => setFormData({ ...formData, claveQrRecorridos: e.target.value.toUpperCase() })}
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-2.5 font-mono font-semibold uppercase focus:outline-none focus:border-gray-400"
            />
          </div>

          <div className="pt-3">
            {(() => {
              const isFormValid = Boolean(
                formData.claveAccesoApp?.trim() &&
                formData.claveEditar?.trim() &&
                formData.claveBorrarDatos?.trim() &&
                formData.claveDescargarDatos?.trim() &&
                formData.claveBaseDatos?.trim() &&
                formData.claveResidual?.trim() &&
                formData.claveHistorial?.trim() &&
                formData.claveQrRecorridos?.trim()
              );
              return (
                <button
                  type="submit"
                  disabled={isSaving || !isFormValid}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                  <span>{isSaving ? "Guardando..." : "Guardar"}</span>
                </button>
              );
            })()}
          </div>
        </form>
      </div>

      {/* Multi-device Google Authorized Accounts Card (Admin Only) */}
      {isAdminUser && (
        <div className="max-w-2xl mx-auto bg-gray-100 border border-gray-200 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 border-b border-gray-200 pb-3">
            <Users className="w-5 h-5 text-black shrink-0" />
            <div>
              <h2 className="text-base font-bold text-black tracking-wide">
                Cuentas Google Autorizadas (Multidispositivo)
              </h2>
              <p className="text-xs text-gray-800">
                Agregue los correos de Google de otros dispositivos o guardias para darles acceso en tiempo real.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddEmailSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
            <input
              type="email"
              required
              value={newAuthEmail}
              onChange={(e) => setNewAuthEmail(e.target.value)}
              placeholder="correo.operador@gmail.com"
              className="sm:col-span-5 bg-white border border-gray-300 text-black rounded-xl px-4 py-2.5 font-mono focus:outline-none focus:border-black"
            />
            <input
              type="text"
              maxLength={80}
              value={newAuthLabel}
              onChange={(e) => setNewAuthLabel(e.target.value)}
              placeholder="Etiqueta (ej: Richar Asten)"
              className="sm:col-span-4 bg-white border border-gray-300 text-black rounded-xl px-4 py-2.5 font-semibold focus:outline-none focus:border-black"
            />
            <button
              type="submit"
              disabled={isAddingEmail || !newAuthEmail.trim()}
              className="sm:col-span-3 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold cursor-pointer disabled:opacity-40 transition-all shrink-0"
            >
              <UserPlus className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{isAddingEmail ? "Autorizando..." : "Autorizar"}</span>
            </button>
          </form>

          <div className="space-y-2 text-xs">
            {(() => {
              const adminEmail = "bereck93@gmail.com";
              const adminEntry = authorizedUsers.find((u) => u.email.toLowerCase() === adminEmail);
              return (
                <div className="bg-white border border-gray-200 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-black truncate">
                      {adminEmail}
                      {currentUserEmail?.toLowerCase() === adminEmail && " (Tú)"}
                    </p>
                    <p className="text-[11px] text-gray-600">Administrador Principal</p>
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap justify-end">
                    {renderLabelEditor(adminEmail, adminEntry?.etiqueta)}
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg shrink-0">
                      Permanente
                    </span>
                  </div>
                </div>
              );
            })()}

            {authorizedUsers
              .filter((u) => u.email.toLowerCase() !== "bereck93@gmail.com")
              .map((user) => {
                const emailLower = user.email.toLowerCase();
                return (
                  <div
                    key={user.email}
                    className="bg-white border border-gray-200 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-black truncate">
                        {user.email}
                        {currentUserEmail?.toLowerCase() === emailLower && " (Tú)"}
                      </p>
                      {user.addedBy && (
                        <p className="text-[11px] text-gray-600 truncate">
                          Autorizado por {user.addedBy}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end">
                      {renderLabelEditor(user.email, user.etiqueta)}
                      {onRemoveAuthorizedUser && (
                        <button
                          type="button"
                          onClick={() => onRemoveAuthorizedUser(user.email)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 cursor-pointer transition-colors shrink-0"
                          title="Revocar acceso"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
};
