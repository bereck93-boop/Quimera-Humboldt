import React, { useState, useMemo, useEffect } from "react";
import { Radio, RotateCcw, CheckCircle2, X, Trash2, Edit2, MoreHorizontal, Database, Plus, Check, Calendar, AlertTriangle, Download, Eye } from "lucide-react";
import { formatMonthSpanish, matchDateFilter, formatDateTime } from "../utils/dateUtils";
import { exportToExcel } from "../utils/exportUtils";
import { RadioRecord, DirectoryItem, MasterConfig } from "../types";
import { matchesSearchTerm, normalizeSearchText } from "../utils/searchUtils";
import { SectionHeader } from "./SectionHeader";
import { DeletePinModal } from "./DeletePinModal";
import { SuccessToast, showAppToast } from "./SuccessToast";
import { EnlaceModal } from "./EnlaceModal";
import { DirectoryViewerModal } from "./DirectoryViewerModal";
import { CATALOG_SYNC_EVENT } from "../utils/catalogSync";

interface RadiosViewProps {
  records: RadioRecord[];
  directory: DirectoryItem[];
  personPhotoMap?: Map<string, string>;
  config?: MasterConfig;
  selectedMonth: string;
  onAddRecord: (rec: Omit<RadioRecord, "id">) => Promise<void>;
  onUpdateRecord: (id: string, updates: Partial<RadioRecord>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onDeleteAll: () => void;
  onOpenDirectory: () => void;
  onOpenAI: () => void;
  onOpenDateSettings: () => void;
  standaloneViewOnly?: boolean;
}

interface DepartmentItem {
  id: string;
  nombre: string;
}

const getInitialDepartamentos = (): DepartmentItem[] => {
  try {
    const saved = localStorage.getItem("colaboradores_departamentos_db");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter(item => 
          item.id !== "1" && item.id !== "2" && item.id !== "3" && item.id !== "4" && item.id !== "5"
        );
        if (filtered.length > 0) return filtered;
      }
    }
  } catch (e) {
    console.error("Error reading departamentos from localStorage", e);
  }
  return [];
};

export const RadiosView: React.FC<RadiosViewProps> = ({
  records,
  directory,
  personPhotoMap,
  config,
  selectedMonth,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onDeleteAll,
  onOpenDirectory,
  onOpenAI,
  onOpenDateSettings,
  standaloneViewOnly = false,
}) => {
  const [activeTab, setActiveTab] = useState<"entregados" | "recibidos">("entregados");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDirId, setSelectedDirId] = useState("");
  const [responsableEntrega, setResponsableEntrega] = useState("RICHAR ASTEN");
  const [showManualModal, setShowManualModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<RadioRecord | null>(null);
  const [pendingEditRecord, setPendingEditRecord] = useState<RadioRecord | null>(null);
  const [statusMenuTarget, setStatusMenuTarget] = useState<{
    record: RadioRecord;
    rect: { top: number; right: number; bottom: number; left: number };
  } | null>(null);
  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [isEnlaceModalOpen, setIsEnlaceModalOpen] = useState(false);
  const [isDbViewerOpen, setIsDbViewerOpen] = useState(false);

  const enlaceUrl =
    typeof window !== "undefined" ? `${window.location.origin}/?vista=radios-registro` : "";

  const handleConfirmDownload = async () => {
    const baseList = filteredList.length > 0 ? filteredList : records;
    const listToExport = baseList.map((rec) => ({
      "Responsable Entrega": rec.responsableEntrega || "-",
      "Número Radio": rec.numeroRadio || "-",
      "Nombre y Apellido": rec.nombreApellido || "-",
      "Departamento": rec.departamento || "-",
      "Fecha y Hora": rec.fechaHora || "-",
      "Estatus": rec.estatus || "-",
    }));
    setIsDownloadModalOpen(false);
    await exportToExcel(listToExport, "Radios_Transmisores", "Radios Transmisores");
  };
  const [departamentos, setDepartamentos] = useState<DepartmentItem[]>(getInitialDepartamentos);

  useEffect(() => {
    const handleSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ catalogId: string; items: DepartmentItem[] }>).detail;
      if (detail?.catalogId === "departamentos" && Array.isArray(detail.items)) {
        setDepartamentos(detail.items);
      }
    };
    window.addEventListener(CATALOG_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(CATALOG_SYNC_EVENT, handleSync);
  }, []);
  const [modalError, setModalError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [toastState, setToastState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    detail?: string;
    type?: "success" | "error";
  }>({
    isOpen: false,
    title: "¡PROCESO EXITOSO!",
    message: "",
  });

  const showToast = (
    message: string,
    detail?: string,
    title: string = "¡PROCESO EXITOSO!",
    type: "success" | "error" = "success"
  ) => {
    showAppToast({
      title,
      message,
      detail,
      moduleLabel: "RADIOS",
      type,
    });
  };

  // Form states
  const [formResponsable, setFormResponsable] = useState("RICHAR ASTEN");
  const [formSerial, setFormSerial] = useState("");
  const [formNumeroRadio, setFormNumeroRadio] = useState("");
  const [formNombre, setFormNombre] = useState("");
  const [formDepto, setFormDepto] = useState("");
  const [formEstatus, setFormEstatus] = useState<"Entregado" | "Recibido">("Entregado");

  const entregados = records.filter((r) => r.estatus === "Entregado");
  
  const recibidos = useMemo(() => {
    if (selectedMonth === "all") {
      return records.filter((r) => r.estatus === "Recibido");
    }
    return records.filter((r) => {
      if (r.estatus !== "Recibido") return false;
      const dateStr = r.fechaRecepcion || r.fechaHora || "";
      return matchDateFilter(dateStr, selectedMonth);
    });
  }, [records, selectedMonth]);

  const filteredEntregados = entregados.filter((r) => matchesSearchTerm(r, searchTerm));
  const filteredRecibidos = recibidos.filter((r) => matchesSearchTerm(r, searchTerm));

  const currentList = activeTab === "entregados" ? entregados : recibidos;

  const filteredList = activeTab === "entregados" ? filteredEntregados : filteredRecibidos;

  // Excluir registros que ya tengan estatus "Entregado" para que no aparezcan en la lista desplegable
  const availableDirectory = useMemo(() => {
    const activeSerials = new Set(
      records
        .filter((r) => r.estatus === "Entregado")
        .map((r) => (r.serialRadio || "").trim().toUpperCase())
        .filter(Boolean)
    );
    const activeNumeros = new Set(
      records
        .filter((r) => r.estatus === "Entregado")
        .map((r) => (r.numeroRadio || "").trim().toUpperCase())
        .filter(Boolean)
    );
    const activeNombres = new Set(
      records
        .filter((r) => r.estatus === "Entregado")
        .map((r) => (r.nombreApellido || "").trim().toUpperCase())
        .filter(Boolean)
    );
    return directory.filter((d) => {
      const serial = (d.serialRadio || "").trim().toUpperCase();
      const numero = (d.numeroRadio || "").trim().toUpperCase();
      const nom = (d.nombre || "").trim().toUpperCase();
      if (serial && activeSerials.has(serial)) return false;
      if (numero && activeNumeros.has(numero)) return false;
      if (nom && activeNombres.has(nom)) return false;
      return true;
    });
  }, [directory, records]);

  const handleQuickRegister = async () => {
    if (!selectedDirId) return;
    const item = directory.find((d) => d.id === selectedDirId);
    if (!item) return;

    const itemSerial = (item.serialRadio || "").trim().toUpperCase();
    const itemNumero = (item.numeroRadio || "").trim().toUpperCase();
    const itemNom = (item.nombre || "").trim().toUpperCase();

    const isAlreadyActive = records.some(
      (r) =>
        r.estatus === "Entregado" &&
        ((itemSerial && (r.serialRadio || "").trim().toUpperCase() === itemSerial) ||
          (itemNumero && (r.numeroRadio || "").trim().toUpperCase() === itemNumero) ||
          (itemNom && (r.nombreApellido || "").trim().toUpperCase() === itemNom))
    );

    if (isAlreadyActive) {
      showToast(
        "Este radio o persona ya se encuentra actualmente en estatus Entregado.",
        item.nombre,
        "ATENCIÓN",
        "error"
      );
      return;
    }

    const now = new Date();
    const formattedDate = `${now.getDate().toString().padStart(2, "0")}/${(now.getMonth() + 1).toString().padStart(2, "0")}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: false })}`;

    showToast(
      "Entrega de radio registrada exitosamente",
      `${item.nombre} • ${item.numeroRadio || item.serialRadio || "RADIO"}`
    );
    setSelectedDirId("");

    try {
      await onAddRecord({
        responsableEntrega: responsableEntrega.toUpperCase() || "SEGURIDAD",
        serialRadio: item.serialRadio || "",
        numeroRadio: item.numeroRadio || item.serialRadio || "RAD-01",
        nombreApellido: item.nombre,
        departamento: item.departamento || "OPERACIONES",
        fechaHora: formattedDate,
        estatus: "Entregado",
        timestamp: Date.now(),
      });
    } catch (err: any) {
      console.error("Error al registrar radio:", err);
      showToast("Error al guardar en base de datos", err?.message, "ERROR", "error");
    }
  };

  const closeModal = () => {
    setShowManualModal(false);
    setEditingRecord(null);
    setFormResponsable("CARLOS PEREZ");
    setFormSerial("");
    setFormNumeroRadio("");
    setFormNombre("");
    setFormDepto("");
    setFormEstatus("Entregado");
    setModalError(null);
    setErrorField(null);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setErrorField(null);

    if (!formNombre.trim()) {
      setModalError("El campo Nombre y Apellido no puede estar en blanco.");
      setErrorField("nombre");
      showToast("Campo requerido", "El campo Nombre y Apellido no puede estar en blanco.", "ERROR DE VALIDACIÓN", "error");
      return;
    }
    if (!formSerial.trim()) {
      setModalError("El campo Serial de Radio no puede estar en blanco.");
      setErrorField("serial");
      showToast("Campo requerido", "El campo Serial de Radio no puede estar en blanco.", "ERROR DE VALIDACIÓN", "error");
      return;
    }
    if (!formNumeroRadio.trim()) {
      setModalError("El campo Número de Radio no puede estar en blanco.");
      setErrorField("numeroRadio");
      showToast("Campo requerido", "El campo Número de Radio no puede estar en blanco.", "ERROR DE VALIDACIÓN", "error");
      return;
    }
    if (!formDepto.trim()) {
      setModalError("El campo Departamento no puede estar en blanco.");
      setErrorField("depto");
      showToast("Campo requerido", "El campo Departamento no puede estar en blanco.", "ERROR DE VALIDACIÓN", "error");
      return;
    }

    const currentEditing = editingRecord;
    const serialUpper = formSerial.trim().toUpperCase();
    const numeroUpper = formNumeroRadio.trim().toUpperCase();
    const nameUpper = formNombre.trim().toUpperCase();

    if (!currentEditing && formEstatus === "Entregado") {
      const isAlreadyActive = records.some(
        (r) =>
          r.estatus === "Entregado" &&
          ((serialUpper && (r.serialRadio || "").trim().toUpperCase() === serialUpper) ||
            (numeroUpper && (r.numeroRadio || "").trim().toUpperCase() === numeroUpper) ||
            (nameUpper && (r.nombreApellido || "").trim().toUpperCase() === nameUpper))
      );

      if (isAlreadyActive) {
        setModalError("No se permite duplicar: Este serial, número de radio o persona ya se encuentra en estatus Entregado.");
        showToast("Registro duplicado", "Este serial, número de radio o persona ya se encuentra en estatus Entregado.", "ERROR DE VALIDACIÓN", "error");
        return;
      }
    }

    const now = new Date();
    const formattedDate = `${now.getDate().toString().padStart(2, "0")}/${(now.getMonth() + 1).toString().padStart(2, "0")}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: false })}`;

    // Validation for Departamento
    const deptoUpper = formDepto.trim().toUpperCase();
    const deptoExists = departamentos.some(d => d.nombre.toUpperCase() === deptoUpper);
    if (!deptoExists) {
      setModalError(`El departamento "${deptoUpper}" no existe en la Base de Datos de Departamentos. Únicamente puede ingresar departamentos autorizados.`);
      setErrorField("depto");
      showToast(
        "Departamento no autorizado",
        `"${deptoUpper}" no está registrado en la Base de Datos de Departamentos.`,
        "ERROR DE VALIDACIÓN",
        "error"
      );
      return;
    }

    closeModal();

    if (currentEditing && currentEditing.id) {
      const wasRecibido = currentEditing.estatus === "Recibido";
      const isNowRecibido = formEstatus === "Recibido";
      let fechaRec = currentEditing.fechaRecepcion || "";
      
      if (isNowRecibido && !wasRecibido) {
        fechaRec = formattedDate;
      } else if (!isNowRecibido && wasRecibido) {
        fechaRec = "";
      }

      await onUpdateRecord(currentEditing.id, {
        responsableEntrega: formResponsable.toUpperCase(),
        serialRadio: formSerial.toUpperCase(),
        numeroRadio: formNumeroRadio.toUpperCase(),
        nombreApellido: formNombre.toUpperCase(),
        departamento: formDepto.toUpperCase() || "GENERAL",
        estatus: formEstatus,
        fechaRecepcion: fechaRec,
      });
      showToast(
        "Registro de radio actualizado exitosamente",
        `${formNombre.toUpperCase()} • N° ${formNumeroRadio.toUpperCase()} (${formSerial.toUpperCase()})`
      );
    } else {
      await onAddRecord({
        responsableEntrega: formResponsable.toUpperCase() || "SEGURIDAD",
        serialRadio: formSerial.toUpperCase(),
        numeroRadio: formNumeroRadio.toUpperCase(),
        nombreApellido: formNombre.toUpperCase(),
        departamento: formDepto.toUpperCase() || "GENERAL",
        fechaHora: formattedDate,
        fechaRecepcion: formEstatus === "Recibido" ? formattedDate : "",
        estatus: formEstatus,
        timestamp: Date.now(),
      });
      showToast(
        "Entrega de radio registrada exitosamente",
        `${formNombre.toUpperCase()} • N° ${formNumeroRadio.toUpperCase()} (${formSerial.toUpperCase()})`
      );
    }
  };

  const handleChangeStatus = async (rec: RadioRecord, newStatus: "Entregado" | "Recibido") => {
    if (!rec.id) return;
    const now = new Date();
    const formattedDate = `${now.getDate().toString().padStart(2, "0")}/${(now.getMonth() + 1).toString().padStart(2, "0")}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: false })}`;

    await onUpdateRecord(rec.id, {
      estatus: newStatus,
      fechaRecepcion: newStatus === "Recibido" ? (rec.estatus === "Recibido" && rec.fechaRecepcion ? rec.fechaRecepcion : formattedDate) : "",
    });
    showToast(
      newStatus === "Recibido"
        ? "Radio recibido / devuelto exitosamente"
        : "Radio reasignado / entregado exitosamente",
      `${rec.nombreApellido} • N° ${rec.numeroRadio || rec.serialRadio}`
    );
  };

  const openEdit = (rec: RadioRecord) => {
    setPendingEditRecord(rec);
  };

  const executeOpenEdit = (rec: RadioRecord) => {
    setEditingRecord(rec);
    setFormResponsable(rec.responsableEntrega);
    setFormSerial(rec.serialRadio || "");
    setFormNumeroRadio(rec.numeroRadio || "");
    setFormNombre(rec.nombreApellido);
    setFormDepto(rec.departamento);
    setFormEstatus(rec.estatus);
    setShowManualModal(true);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative">
      {/* Global Month Selector - Top Right */}
      {!standaloneViewOnly && (
        <div className="hidden md:flex absolute top-0 right-0 z-20 items-center gap-3">
          <button
            type="button"
            onClick={onOpenDateSettings}
            disabled={records.length === 0}
            title={records.length === 0 ? "No hay datos en el historial" : formatMonthSpanish(selectedMonth)}
            className="px-4 py-2.5 text-xs md:text-sm rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-black flex items-center gap-2 transition-all cursor-pointer shadow-2xs hover:scale-[1.02] disabled:opacity-40 disabled:pointer-events-none group"
          >
            <Calendar className="w-4 h-4 text-amber-600 shrink-0 stroke-[2.5]" />
            <span>Calendario</span>
          </button>
        </div>
      )}

      {/* Mobile Month Selector */}
      {!standaloneViewOnly && (
        <div className="md:hidden flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onOpenDateSettings}
            disabled={records.length === 0}
            title={records.length === 0 ? "No hay datos en el historial" : formatMonthSpanish(selectedMonth)}
            className="px-4 py-2.5 text-xs md:text-sm rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-black flex items-center gap-2 transition-all cursor-pointer shadow-2xs hover:scale-[1.02] disabled:opacity-40 disabled:pointer-events-none group"
          >
            <Calendar className="w-4 h-4 text-amber-600 shrink-0 stroke-[2.5]" />
            <span>Calendario</span>
          </button>
        </div>
      )}

      {/* Top Banner Header */}
      <div className="flex flex-col items-center justify-center pt-2 pb-6">
        <div className="flex items-center gap-3 text-black">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Radio className="w-6 h-6 text-black" />
          </div>
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">RADIOS</h1>
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Radio className="w-6 h-6 text-black" />
          </div>
        </div>

        {/* Database Directory Button */}
        {!standaloneViewOnly && (
          <div className="mt-5 flex flex-col sm:flex-row items-center gap-3 w-full max-w-xl justify-center">
            <button
              id="btn-radios-database"
              onClick={onOpenDirectory}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white font-bold border border-[#2b2d35] text-xs md:text-sm transition-all shadow-2xs cursor-pointer"
            >
              <Database className="w-4 h-4 text-blue-500 stroke-[2.5]" />
              <span>Base de Datos</span>
            </button>
          </div>
        )}

        {/* Quick select registry */}
        <div className="mt-4 flex items-center gap-3 w-full max-w-2xl">
          <select
            id="select-radios-directory"
            value={selectedDirId}
            onChange={(e) => setSelectedDirId(e.target.value)}
            className="w-full bg-black text-white border border-[#252830] rounded-xl px-4 py-2.5 text-xs md:text-sm font-medium focus:outline-none focus:border-gray-500"
          >
            <option value="" className="bg-black text-white">
              {availableDirectory.length > 0 ? "Seleccionar Registro" : "No hay registros pendientes"}
            </option>
            {availableDirectory.map((d) => {
              const prefix = d.numeroRadio ? `[N° ${d.numeroRadio}] ` : "";
              return (
                <option key={d.id} value={d.id} className="bg-black text-white">
                  {prefix}{d.nombre} - ({d.departamento || "General"}) 📸
                </option>
              );
            })}
          </select>

          <button
            id="btn-radios-registrar"
            onClick={handleQuickRegister}
            disabled={!selectedDirId}
            className={`px-5 py-2.5 rounded-xl text-xs md:text-sm font-bold transition-colors shrink-0 shadow-2xs border ${
              selectedDirId
                ? "bg-[#1c1d22] hover:bg-[#252830] text-white border-[#333744] cursor-pointer"
                : "bg-[#181920] text-gray-500 border-[#22242c] cursor-not-allowed"
            }`}
          >
            Registrar
          </button>
          {!standaloneViewOnly && (
            <button
              type="button"
              id="btn-radios-ver-bd"
              onClick={() => setIsDbViewerOpen(true)}
              title="Visualizar Base de Datos"
              className="bg-black hover:bg-[#1c1d22] text-white border border-[#252830] rounded-xl px-3.5 py-2.5 flex items-center justify-center shrink-0 shadow-2xs cursor-pointer transition-colors"
            >
              <Eye className="w-4 h-4 md:w-5 md:h-5 text-teal-300 stroke-[2.2]" />
            </button>
          )}
        </div>
      </div>

      {/* Main card */}
      <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 md:p-8 shadow-xs">
        <SectionHeader
          title="REGISTRO DE HISTORIAL"
          subtitle="Busca y visualiza todos los registros."
          records={records}
          fileName="Radios_Transmisores"
          onEnlace={!standaloneViewOnly ? () => setIsEnlaceModalOpen(true) : undefined}
          onDeleteAll={onDeleteAll}
          onDownload={() => setIsDownloadModalOpen(true)}
          isDeleteDisabled={records.length === 0}
          isDownloadDisabled={records.length === 0}
          hideDeleteButton={standaloneViewOnly}
          hideDownloadButton={standaloneViewOnly}
          onOpenAI={onOpenAI}
        />

        {/* Search */}
        <div className="mb-5">
          <input
            type="text"
            id="input-search-radios"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value.toUpperCase())}
            placeholder="buscar por responsable, serial, nombre, departamento, estatus o cualquier dato..."
            className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-3 text-xs md:text-sm focus:outline-none focus:border-gray-400 placeholder-slate-500 font-semibold uppercase"
          />
        </div>

        {/* Marcadores interactivos: Entregados / Recibidos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
          <button
            type="button"
            id="tab-radios-entregados"
            onClick={() => setActiveTab("entregados")}
            className={`bg-[#1c1d22] rounded-xl px-5 py-3 flex items-center justify-between shadow-md text-left cursor-pointer transition-all border ${
              activeTab === "entregados"
                ? "border-emerald-400/80 ring-2 ring-emerald-400/30"
                : "border-[#2b2d35] opacity-85 hover:opacity-100 hover:border-gray-500"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-white text-xs md:text-sm font-bold tracking-wide">
                ENTREGADOS
              </span>
              <span className="text-xl md:text-2xl font-black text-white font-mono leading-none">
                {filteredEntregados.length}
              </span>
            </div>
            <RotateCcw className="w-5 h-5 text-emerald-400 shrink-0" />
          </button>

          <button
            type="button"
            id="tab-radios-recibidos"
            onClick={() => setActiveTab("recibidos")}
            className={`bg-[#1c1d22] rounded-xl px-5 py-3 flex items-center justify-between shadow-md text-left cursor-pointer transition-all border ${
              activeTab === "recibidos"
                ? "border-rose-500/80 ring-2 ring-rose-500/30"
                : "border-[#2b2d35] opacity-85 hover:opacity-100 hover:border-gray-500"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-white text-xs md:text-sm font-bold tracking-wide">
                RECIBIDOS
              </span>
              <span className="text-xl md:text-2xl font-black text-white font-mono leading-none">
                {filteredRecibidos.length}
              </span>
            </div>
            <CheckCircle2 className="w-5 h-5 text-rose-500 shrink-0" />
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm">
          <table className="w-full text-left text-xs md:text-sm">
            <thead className="text-black border-b-2 border-gray-900 text-xs md:text-sm font-black">
              <tr>
                <th className="py-3.5 px-4">Responsable Entrega</th>
                <th className="py-3.5 px-4">Número Radio</th>
                <th className="py-3.5 px-4">Nombre y Apellido</th>
                <th className="py-3.5 px-4">Departamento</th>
                <th className="py-3.5 px-4">Fecha y Hora</th>
                <th className="py-3.5 px-4">Estatus</th>
                {(activeTab === "entregados" || !standaloneViewOnly) && (
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-400/60 text-black font-medium">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={(activeTab === "entregados" || !standaloneViewOnly) ? 7 : 6} className="py-10 text-center text-gray-900 font-medium">
                    No se encontraron registros de asignación de radios.
                  </td>
                </tr>
              ) : (
                filteredList.map((rec) => (
                  <tr key={rec.id} className="hover:bg-gray-300 transition-colors">
                    <td className="py-4 px-4 uppercase text-black font-medium text-xs md:text-sm">
                      {rec.responsableEntrega}
                    </td>
                    <td className="py-4 px-4 font-mono font-bold text-black text-xs md:text-sm">{rec.numeroRadio}</td>
                    <td className="py-4 px-4 font-bold uppercase text-black tracking-wide text-xs md:text-sm">
                      {rec.nombreApellido}
                    </td>
                    <td className="py-4 px-4 uppercase text-black font-medium">
                      {rec.departamento}
                    </td>
                    <td className="py-4 px-4 text-black font-mono text-xs md:text-sm">{rec.fechaHora}</td>
                    <td className="py-4 px-4">
                      {rec.estatus === "Entregado" ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14281d] text-[#22c55e] border border-[#22c55e]/40 text-xs font-semibold shadow-2xs">
                          <RotateCcw className="w-3.5 h-3.5 text-[#22c55e]" />
                          <span>Entregado</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#30161a] text-[#ef4444] border border-[#ef4444]/40 text-xs font-semibold shadow-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#ef4444]" />
                          <span>Recibido</span>
                        </span>
                      )}
                    </td>
                    {(activeTab === "entregados" || !standaloneViewOnly) && (
                      <td className="py-4 px-4 text-right">
                        <div className="inline-flex items-center gap-2.5">
                          {rec.estatus !== "Recibido" && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                const rect = e.currentTarget.getBoundingClientRect();
                                const isSame = statusMenuTarget?.record && (
                                  (statusMenuTarget.record.id && statusMenuTarget.record.id === rec.id) ||
                                  (statusMenuTarget.record.timestamp && statusMenuTarget.record.timestamp === rec.timestamp) ||
                                  (statusMenuTarget.record === rec)
                                );
                                setStatusMenuTarget(
                                  isSame
                                    ? null
                                    : {
                                        record: rec,
                                        rect: { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left },
                                      }
                                );
                              }}
                              className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                              title="Cambiar estatus"
                            >
                              <MoreHorizontal className="w-4 h-4 text-white" />
                            </button>
                          )}
                          {!standaloneViewOnly && (
                            <>
                              <button
                                onClick={() => openEdit(rec)}
                                className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                title="Editar"
                              >
                                <Edit2 className="w-4 h-4 text-yellow-400" />
                              </button>
                              <button
                                onClick={() => {
                                  rec.id && setDeleteModalId(rec.id);
                                }}
                                className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                title="Eliminar"
                              >
                                <Trash2 className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-black">
            <div className="flex items-center justify-between border-b border-gray-300 pb-3">
              <h3 className="text-sm font-bold text-black uppercase">
                {editingRecord ? "Editar Control de Radio" : "Asignación de Radio"}
              </h3>
            </div>

            {/* Error Banner when validation fails */}
            {modalError && (
              <div className="bg-red-50 border border-red-400 text-red-800 px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 text-xs font-semibold animate-in fade-in">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{modalError}</div>
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setErrorField(null);
                  }}
                  className="text-red-700 hover:text-red-900 cursor-pointer p-0.5"
                  title="Cerrar alerta"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveManual} autoComplete="off" className="space-y-3">
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Responsable Entrega</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={formResponsable}
                  onChange={(e) => setFormResponsable(e.target.value.toUpperCase())}
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
                />
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Serial del Radio</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={formSerial}
                  onChange={(e) => {
                    setFormSerial(e.target.value.toUpperCase());
                    if (errorField === "serial") {
                      setErrorField(null);
                      setModalError(null);
                    }
                  }}
                  placeholder="ej: ser-12345"
                  className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                    errorField === "serial"
                      ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                      : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  }`}
                />
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Número de Radio</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={formNumeroRadio}
                  onChange={(e) => {
                    setFormNumeroRadio(e.target.value.toUpperCase());
                    if (errorField === "numeroRadio") {
                      setErrorField(null);
                      setModalError(null);
                    }
                  }}
                  placeholder="ej: rad-08"
                  className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                    errorField === "numeroRadio"
                      ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                      : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  }`}
                />
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Nombre y Apellido</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={formNombre}
                  onChange={(e) => {
                    setFormNombre(e.target.value.toUpperCase());
                    if (errorField === "nombre") {
                      setErrorField(null);
                      setModalError(null);
                    }
                  }}
                  placeholder="ej: hazel gonzalez"
                  className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                    errorField === "nombre"
                      ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                      : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  }`}
                />
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Departamento</label>
                <input
                  type="text"
                  autoComplete="off"
                  value={formDepto}
                  onChange={(e) => {
                    setFormDepto(e.target.value.toUpperCase());
                    if (errorField === "depto") {
                      setErrorField(null);
                      setModalError(null);
                    }
                  }}
                  placeholder="ej: seguridad y prevencion"
                  className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                    errorField === "depto"
                      ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                      : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  }`}
                />
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Estatus</label>
                <select
                  value={formEstatus}
                  onChange={(e) => setFormEstatus(e.target.value as any)}
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                >
                  <option value="Entregado" className="bg-gray-100 text-black font-bold">Entregado</option>
                  <option value="Recibido" className="bg-gray-100 text-black font-bold">Recibido (Devuelto)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-300">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm"
                >
                  <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="submit"
                  disabled={!(formResponsable.trim() && formSerial.trim() && formNumeroRadio.trim() && formNombre.trim() && formDepto.trim())}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation PIN Modal */}
      <DeletePinModal
        isOpen={!!deleteModalId}
        onClose={() => setDeleteModalId(null)}
        onConfirm={() => {
          if (deleteModalId) {
            onDeleteRecord(deleteModalId);
            setDeleteModalId(null);
          }
        }}
        title="Confirmar Eliminación"
        description="Para eliminar este registro, ingrese la clave de borrado."
        confirmText="Eliminar"
        confirmVariant="danger"
        masterPin={config?.claveBorrarDatos || "VALQUIRIA"}
        validPins={[
          config?.claveBorrarDatos || "VALQUIRIA",
          config?.claveMaster || "VALQUIRIA",
        ]}
        icon={<Trash2 className="w-4 h-4 text-red-500" />}
      />

      {/* Edit Master PIN Modal */}
      <DeletePinModal
        isOpen={!!pendingEditRecord}
        onClose={() => setPendingEditRecord(null)}
        onConfirm={() => {
          if (pendingEditRecord) {
            executeOpenEdit(pendingEditRecord);
            setPendingEditRecord(null);
          }
        }}
        title="Confirmar Modificación"
        description="Para editar este registro, ingrese la clave de edición."
        confirmText="Continuar"
        confirmVariant="dark"
        masterPin={config?.claveEditar || "VALQUIRIA"}
        validPins={[
          config?.claveEditar || "VALQUIRIA",
          config?.claveMaster || "VALQUIRIA",
        ]}
        icon={<Edit2 className="w-4 h-4 text-orange-500" />}
      />

      {/* Download History PIN Modal */}
      <DeletePinModal
        isOpen={isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
        onConfirm={handleConfirmDownload}
        title="Confirmar Descarga"
        description="Para descargar el historial, ingrese la clave."
        confirmText="Descargar"
        confirmVariant="dark"
        masterPin={config?.claveDescargarDatos || "VALQUIRIA"}
        validPins={[
          config?.claveDescargarDatos || "VALQUIRIA",
          config?.claveMaster || "VALQUIRIA",
        ]}
        icon={<Download className="w-4 h-4 text-orange-500" />}
      />

      {/* Floating Status Menu */}
      {statusMenuTarget && (
        <>
          <div
            className="fixed inset-0 z-50 bg-black/20"
            onClick={() => setStatusMenuTarget(null)}
          />
          <div
            style={{
              position: "fixed",
              top:
                statusMenuTarget.rect.bottom + 6 + 120 > window.innerHeight
                  ? Math.max(10, statusMenuTarget.rect.top - 120)
                  : statusMenuTarget.rect.bottom + 6,
              left: Math.max(12, Math.min(window.innerWidth - 170, statusMenuTarget.rect.right - 150)),
            }}
            className="z-50 bg-gray-100 border border-gray-300 rounded-xl shadow-2xl p-1.5 w-40 space-y-1 text-left text-black animate-in fade-in duration-150"
          >
            <div className="px-2.5 py-1 text-[11px] uppercase font-bold text-black border-b border-gray-300/80 mb-1.5 tracking-wider text-left">
              CAMBIAR ESTATUS
            </div>
            <button
              onClick={() => {
                handleChangeStatus(statusMenuTarget.record, "Entregado");
                setStatusMenuTarget(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-200 text-black text-xs font-semibold transition-colors cursor-pointer text-left"
            >
              <RotateCcw className="w-4 h-4 text-emerald-500 stroke-[2.2]" />
              <span className="text-black">Entregado</span>
            </button>
            <button
              onClick={() => {
                handleChangeStatus(statusMenuTarget.record, "Recibido");
                setStatusMenuTarget(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-200 text-black text-xs font-semibold transition-colors cursor-pointer text-left"
            >
              <CheckCircle2 className="w-4 h-4 text-red-500 stroke-[2.2]" />
              <span className="text-black">Recibido</span>
            </button>
          </div>
        </>
      )}

      {/* Mensaje de proceso exitoso en pantalla */}
      <SuccessToast
        isOpen={toastState.isOpen}
        onClose={() => setToastState((prev) => ({ ...prev, isOpen: false }))}
        title={toastState.title}
        message={toastState.message}
        detail={toastState.detail}
        moduleLabel="RADIOS"
        type={toastState.type}
      />

      {!standaloneViewOnly && (
        <EnlaceModal
          isOpen={isEnlaceModalOpen}
          onClose={() => setIsEnlaceModalOpen(false)}
          title="ENLACE DE REGISTRO DE RADIOS"
          urlLabel="URL DE EXTENSIÓN DE RADIOS"
          url={enlaceUrl}
          toastMessage="Enlace de registro de radios copiado al portapapeles."
          moduleLabel="RADIOS"
        />
      )}

      <DirectoryViewerModal
        isOpen={isDbViewerOpen}
        onClose={() => setIsDbViewerOpen(false)}
        title="Radios"
        items={directory}
        allowPhoto={false}
        personPhotoMap={personPhotoMap}
        fields={[
          { key: "serialRadio", label: "Serial" },
          { key: "numeroRadio", label: "Número Radio" },
          { key: "nombre", label: "Nombre y Apellido" },
          { key: "departamento", label: "Departamento" },
          { key: "observacion", label: "Observación" },
        ]}
      />
    </div>
  );
};
