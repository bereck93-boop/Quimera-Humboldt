import React, { useState, useEffect } from "react";
import { KeyRound, Check, UserPlus, Trash2, Users } from "lucide-react";
import { MasterConfig } from "../types";
import { showAppToast } from "./SuccessToast";

export interface AuthorizedUserEntry {
  email: string;
  addedBy?: string;
  timestamp: number;
}

interface MasterViewProps {
  config: MasterConfig;
  onSaveConfig: (cfg: MasterConfig, actionDesc?: string) => Promise<void>;
  isAdminUser?: boolean;
  currentUserEmail?: string | null;
  authorizedUsers?: AuthorizedUserEntry[];
  onAddAuthorizedUser?: (email: string) => Promise<void>;
  onRemoveAuthorizedUser?: (email: string) => Promise<void>;
}

export const MasterView: React.FC<MasterViewProps> = ({
  config,
  onSaveConfig,
  isAdminUser = false,
  currentUserEmail,
  authorizedUsers = [],
  onAddAuthorizedUser,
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
  const [isAddingEmail, setIsAddingEmail] = useState(false);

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
      await onAddAuthorizedUser(clean);
      setNewAuthEmail("");
    } finally {
      setIsAddingEmail(false);
    }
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

          <form onSubmit={handleAddEmailSubmit} className="flex flex-col sm:flex-row gap-2 text-xs">
            <input
              type="email"
              required
              value={newAuthEmail}
              onChange={(e) => setNewAuthEmail(e.target.value)}
              placeholder="correo.operador@gmail.com"
              className="flex-1 bg-white border border-gray-300 text-black rounded-xl px-4 py-2.5 font-mono focus:outline-none focus:border-black"
            />
            <button
              type="submit"
              disabled={isAddingEmail || !newAuthEmail.trim()}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold cursor-pointer disabled:opacity-40 transition-all shrink-0"
            >
              <UserPlus className="w-4 h-4 text-emerald-400" />
              <span>{isAddingEmail ? "Autorizando..." : "Autorizar Correo"}</span>
            </button>
          </form>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-2.5">
              <div>
                <p className="font-mono font-bold text-black">
                  bereck93@gmail.com
                  {currentUserEmail?.toLowerCase() === "bereck93@gmail.com" && " (Tú)"}
                </p>
                <p className="text-[11px] text-gray-600">Administrador Principal</p>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                Permanente
              </span>
            </div>

            {authorizedUsers
              .filter((u) => u.email.toLowerCase() !== "bereck93@gmail.com")
              .map((user) => (
                <div
                  key={user.email}
                  className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-4 py-2.5"
                >
                  <div className="min-w-0 pr-3">
                    <p className="font-mono font-semibold text-black truncate">
                      {user.email}
                      {currentUserEmail?.toLowerCase() === user.email.toLowerCase() && " (Tú)"}
                    </p>
                    {user.addedBy && (
                      <p className="text-[11px] text-gray-600 truncate">
                        Autorizado por {user.addedBy}
                      </p>
                    )}
                  </div>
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
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
