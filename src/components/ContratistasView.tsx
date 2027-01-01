import React, { useState, useMemo, useEffect } from "react";
import {
  Shield,
  LogIn,
  LogOut,
  Moon,
  X,
  Trash2,
  Edit2,
  MoreHorizontal,
  Download,
  Database,
  User,
  ZoomIn,
  Check,
  Calendar,
  AlertTriangle,
  AlertCircle,
  Eye,
} from "lucide-react";
import { formatMonthSpanish, matchDateFilter, formatDateTime } from "../utils/dateUtils";
import { ContratistaRecord, DirectoryItem, MasterConfig } from "../types";
import { matchesSearchTerm, isSamePerson } from "../utils/searchUtils";
import { SectionHeader } from "./SectionHeader";
import { DeletePinModal } from "./DeletePinModal";
import { EvidenciaCell, EvidenciaPreviewModal, EvidenciaPreviewTarget } from "./EvidenciaCell";
import { exportToExcel } from "../utils/exportUtils";
import { SuccessToast, showAppToast } from "./SuccessToast";
import { formatCedulaNumber } from "./DirectoryModal";
import { EnlaceModal } from "./EnlaceModal";
import { DirectoryViewerModal } from "./DirectoryViewerModal";
import { CATALOG_SYNC_EVENT } from "../utils/catalogSync";

interface ContratistasViewProps {
  records: ContratistaRecord[];
  directory?: DirectoryItem[];
  config?: MasterConfig;
  selectedMonth: string;
  onAddRecord: (rec: Omit<ContratistaRecord, "id">) => Promise<void>;
  onUpdateRecord: (id: string, updates: Partial<ContratistaRecord>) => Promise<void>;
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

const getInitialContratistasEmpresas = (): DepartmentItem[] => {
  try {
    const saved = localStorage.getItem("contratistas_empresas_db") || localStorage.getItem("contratistas_motivos_db");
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
    console.error("Error reading contratistas_empresas from localStorage", e);
  }
  return [];
};

export const ContratistasView: React.FC<ContratistasViewProps> = ({
  records,
  directory = [],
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
  const [activeTab, setActiveTab] = useState<"activos" | "egresos">("activos");
  const [searchTerm, setSearchTerm] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [empresas, setEmpresas] = useState<DepartmentItem[]>(getInitialContratistasEmpresas);

  useEffect(() => {
    const handleSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ catalogId: string; items: DepartmentItem[] }>).detail;
      if (detail?.catalogId === "contratistas_empresas" && Array.isArray(detail.items)) {
        setEmpresas(detail.items);
      }
    };
    window.addEventListener(CATALOG_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(CATALOG_SYNC_EVENT, handleSync);
  }, []);
  const [editingRecord, setEditingRecord] = useState<ContratistaRecord | null>(null);
  const [pendingEditRecord, setPendingEditRecord] = useState<ContratistaRecord | null>(null);
  const [statusMenuTarget, setStatusMenuTarget] = useState<{
    record: ContratistaRecord;
    rect: { top: number; right: number; bottom: number; left: number };
  } | null>(null);
  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [isEnlaceModalOpen, setIsEnlaceModalOpen] = useState(false);
  const [isDbViewerOpen, setIsDbViewerOpen] = useState(false);
  const [selectedDirectoryId, setSelectedDirectoryId] = useState("");

  const enlaceUrl =
    typeof window !== "undefined" ? `${window.location.origin}/?vista=contratistas-registro` : "";
  const [evidenciaPreview, setEvidenciaPreview] = useState<EvidenciaPreviewTarget | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    name: string;
    empresa?: string;
    cedula?: string;
    estatus?: string;
  } | null>(null);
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
      moduleLabel: "CONTRATISTAS",
      type,
    });
  };

  const normalizeText = (text: string = ""): string => {
    return text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  };

  const handleQuickRegister = async () => {
    const item = directory.find((d) => d.id === selectedDirectoryId);
    if (!item) return;

    const isAlreadyActive = records.some(
      (r) =>
        (r.estatus === "Activo" || r.estatus === "Pernocta") &&
        isSamePerson(
          { nombre: item.nombre, cedula: item.cedula },
          { nombre: r.nombreApellido, cedula: r.cedula },
          { allowOneDigitOcrDiff: true }
        )
    );

    if (isAlreadyActive) {
      showToast(
        "Este contratista ya se encuentra registrado como activo.",
        item.nombre,
        "ATENCIÓN",
        "error"
      );
      return;
    }

    const now = new Date();
    const formattedDate = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: true })}`;

    showToast(
      "Contratista registrado exitosamente",
      `${item.nombre} • ${item.empresa || "CONTRATISTA"}`
    );
    setSelectedDirectoryId("");

    try {
      await onAddRecord({
        nombreApellido: (item.nombre || "").toUpperCase(),
        cedula: (item.cedula || "N/A").toUpperCase(),
        empresa: (item.empresa || "CONTRATISTA").toUpperCase(),
        observacion: (item.observacion || "REGISTRO DIRECTO DESDE BASE DE DATOS").toUpperCase(),
        fechaHora: formattedDate,
        fechaHoraIngreso: formattedDate,
        fechaHoraEgreso: "",
        estatus: "Activo",
        fotoUrl: item.fotoUrl || "",
        timestamp: Date.now(),
      });
    } catch (err: any) {
      console.error("Error al registrar contratista:", err);
      showToast("Error al guardar en base de datos", err?.message, "ERROR", "error");
    }
  };

  // Form states
  const [nombreApellido, setNombreApellido] = useState("");
  const [cedula, setCedula] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [observacion, setObservacion] = useState("");

  const enrichWithDirectoryPhoto = (rec: ContratistaRecord): ContratistaRecord => {
    if (rec.fotoUrl && rec.fotoUrl.trim()) return rec;
    const normName = normalizeText(rec.nombreApellido);
    const normCedDigits = (rec.cedula || "").replace(/\D/g, "");
    const match = directory.find(
      (d) =>
        (normName && normalizeText(d.nombre) === normName) ||
        (normCedDigits.length > 0 && (d.cedula || "").replace(/\D/g, "") === normCedDigits)
    );
    return match?.fotoUrl ? { ...rec, fotoUrl: match.fotoUrl } : rec;
  };

  const handleConfirmDownload = async () => {
    const baseList = filteredList.length > 0 ? filteredList : records;
    const isEgresoView = activeTab === "egresos" || baseList.some((r) => Boolean(r.fechaHoraEgreso || r.estatus === "Egresado"));
    const listToExport = baseList.map((raw) => {
      const rec = enrichWithDirectoryPhoto(raw);
      const estatusLabel =
        rec.estatus === "Activo"
          ? "Ingreso"
          : rec.estatus === "Egresado"
            ? "Egreso"
            : rec.estatus || "-";
      const row: Record<string, any> = {
        "Nombre y Apellido": rec.nombreApellido || "-",
        "Cédula": rec.cedula || "-",
        "Empresa": rec.empresa || "-",
        "Observación": rec.observacion || "Sin novedad",
      };
      if (isEgresoView) {
        row["Fecha y Hora de Ingreso"] = rec.fechaHoraIngreso || rec.fechaHora || "-";
        row["Fecha y Hora de Egreso"] = rec.fechaHoraEgreso || "-";
      } else {
        row["Fecha y Hora"] = rec.fechaHoraIngreso || rec.fechaHora || "-";
      }
      row["Estatus"] = estatusLabel;
      if (rec.fotoUrl) {
        row.fotoUrl = rec.fotoUrl;
      }
      if (rec.evidenciaFotoUrl) {
        row.evidenciaFotoUrl = rec.evidenciaFotoUrl;
      }
      if (rec.evidenciaDocumentoUrl) {
        row.evidenciaDocumentoUrl = rec.evidenciaDocumentoUrl;
      }
      if (rec.evidenciaEgresoFotoUrl) {
        row.evidenciaEgresoFotoUrl = rec.evidenciaEgresoFotoUrl;
      }
      if (rec.evidenciaEgresoDocumentoUrl) {
        row.evidenciaEgresoDocumentoUrl = rec.evidenciaEgresoDocumentoUrl;
      }
      return row;
    });
    setIsDownloadModalOpen(false);
    await exportToExcel(listToExport, "Contratistas", "Contratistas");
  };

  const activeRecords = useMemo(() => {
    if (selectedMonth === "all") {
      return records.filter((r) => r.estatus === "Activo" || r.estatus === "Pernocta");
    }
    return records.filter((r) => {
      if (r.estatus !== "Activo" && r.estatus !== "Pernocta") return false;
      const dateStr = r.fechaHora || "";
      return matchDateFilter(dateStr, selectedMonth);
    });
  }, [records, selectedMonth]);
  
  const egressRecords = useMemo(() => {
    if (selectedMonth === "all") {
      return records.filter((r) => r.estatus === "Egresado");
    }
    return records.filter((r) => {
      if (r.estatus !== "Egresado") return false;
      const dateStr = r.fechaHoraEgreso || r.fechaHora || "";
      return matchDateFilter(dateStr, selectedMonth);
    });
  }, [records, selectedMonth]);

  const filteredActiveRecords = activeRecords.filter((r) => matchesSearchTerm(r, searchTerm));
  const filteredEgressRecords = egressRecords.filter((r) => matchesSearchTerm(r, searchTerm));

  const currentList = activeTab === "activos" ? activeRecords : egressRecords;

  const filteredList = activeTab === "activos" ? filteredActiveRecords : filteredEgressRecords;

  // Directorio disponible: excluye contratistas que ya estén Activo o Pernocta (por nombre, cédula o coincidencia de nombre completo/corto) para evitar duplicados
  const availableDirectory = useMemo(() => {
    const activeList = records.filter((r) => r.estatus === "Activo" || r.estatus === "Pernocta");
    return directory.filter(
      (d) =>
        !activeList.some((r) =>
          isSamePerson(
            { nombre: d.nombre, cedula: d.cedula },
            { nombre: r.nombreApellido, cedula: r.cedula },
            { allowOneDigitOcrDiff: true }
          )
        )
    );
  }, [directory, records]);

  const closeModal = () => {
    setShowModal(false);
    setEditingRecord(null);
    setNombreApellido("");
    setCedula("");
    setEmpresa("");
    setObservacion("");
    setModalError(null);
    setErrorField(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setErrorField(null);

    if (!nombreApellido.trim()) {
      setModalError("El campo Nombre y Apellido no puede estar en blanco.");
      setErrorField("nombre");
      showToast("Campo requerido", "Debe ingresar el Nombre y Apellido del contratista.", "ERROR DE VALIDACIÓN", "error");
      return;
    }
    if (!cedula.trim()) {
      setModalError("El campo Cédula no puede estar en blanco.");
      setErrorField("cedula");
      showToast("Campo requerido", "Debe ingresar el número de Cédula.", "ERROR DE VALIDACIÓN", "error");
      return;
    }

    const empUpper = empresa.trim().toUpperCase();
    if (!empUpper) {
      setModalError("El campo Empresa es obligatorio. Debe seleccionar una empresa autorizada.");
      setErrorField("empresa");
      showToast("Empresa requerida", "Debe ingresar o seleccionar una empresa autorizada.", "ERROR DE VALIDACIÓN", "error");
      return;
    }
    const empresaExists = empresas.some(d => d.nombre.toUpperCase() === empUpper);
    if (!empresaExists) {
      setModalError(`La empresa "${empUpper}" no existe en la Base de Datos. Solo puede ingresar empresas autorizadas y registradas previamente.`);
      setErrorField("empresa");
      showToast("Empresa no autorizada", `"${empUpper}" no está registrada en la Base de Datos. Debe registrarla primero en Base de Datos.`, "ERROR DE VALIDACIÓN", "error");
      return;
    }

    const currentEditing = editingRecord;
    const currentData = {
      nombre: nombreApellido.toUpperCase(),
      cedula: cedula.toUpperCase(),
      empresa: empUpper,
      observacion: observacion.trim().toUpperCase() || "SIN NOVEDAD",
      estatus: currentEditing ? currentEditing.estatus : ("Activo" as const),
    };

    if (!currentEditing) {
      const isAlreadyActive = records.some(
        (r) =>
          (r.estatus === "Activo" || r.estatus === "Pernocta") &&
          isSamePerson(
            { nombre: currentData.nombre, cedula: currentData.cedula },
            { nombre: r.nombreApellido, cedula: r.cedula }
          )
      );

      if (isAlreadyActive) {
        setModalError(`El contratista "${currentData.nombre}" ya se encuentra registrado actualmente como Activo o en Pernocta.`);
        setErrorField("nombre");
        showToast("Contratista ya activo", "El contratista ya se encuentra dentro de las instalaciones.", "ERROR DE VALIDACIÓN", "error");
        return;
      }
    }

    const now = new Date();
    const formattedDate = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: true })}`;

    let fotoUrl = currentEditing ? (currentEditing.fotoUrl || "") : "";
    if (!fotoUrl) {
      const match = directory.find(
        (d) => normalizeText(d.nombre) === normalizeText(currentData.nombre) ||
               (d.cedula && d.cedula.trim().toUpperCase() === currentData.cedula.trim().toUpperCase())
      );
      if (match && match.fotoUrl) {
        fotoUrl = match.fotoUrl;
      }
    }

    closeModal();

    if (currentEditing && currentEditing.id) {
      const originalIngreso = currentEditing.fechaHoraIngreso || currentEditing.fechaHora || formattedDate;
      const isNowEgresado = currentData.estatus === "Egresado";
      const wasEgresado = currentEditing.estatus === "Egresado";
      let egresoTime = currentEditing.fechaHoraEgreso || "";

      if (isNowEgresado && !wasEgresado) {
        egresoTime = formattedDate;
      } else if (!isNowEgresado && wasEgresado) {
        egresoTime = "";
      }

      await onUpdateRecord(currentEditing.id, {
        nombreApellido: currentData.nombre,
        cedula: currentData.cedula,
        empresa: currentData.empresa,
        observacion: currentData.observacion,
        estatus: currentData.estatus,
        fotoUrl: fotoUrl || currentEditing.fotoUrl,
        fechaHoraIngreso: originalIngreso,
        fechaHoraEgreso: egresoTime,
      });
      showToast(
        "Registro de contratista actualizado exitosamente",
        `${currentData.nombre} • ${currentData.empresa}`
      );
    } else {
      await onAddRecord({
        nombreApellido: currentData.nombre,
        cedula: currentData.cedula,
        empresa: currentData.empresa,
        observacion: currentData.observacion,
        fechaHora: formattedDate,
        fechaHoraIngreso: formattedDate,
        fechaHoraEgreso: "",
        estatus: "Activo",
        tipoRegistro: "ingreso",
        fotoUrl: fotoUrl,
        timestamp: Date.now(),
      });
      showToast(
        "Contratista registrado exitosamente",
        `${currentData.nombre} • ${currentData.empresa}`
      );
    }
  };

  const handleChangeStatus = async (record: ContratistaRecord, newStatus: "Pernocta" | "Activo" | "Egresado") => {
    if (!record.id) return;
    const now = new Date();
    const formattedDate = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: true })}`;
    const originalIngreso = record.fechaHoraIngreso || record.fechaHora || formattedDate;

    if (newStatus === "Egresado") {
      await onUpdateRecord(record.id, {
        estatus: "Egresado",
        fechaHoraIngreso: originalIngreso,
        fechaHoraEgreso: formattedDate,
      });
    } else {
      await onUpdateRecord(record.id, {
        estatus: newStatus,
        fechaHoraIngreso: originalIngreso,
        fechaHoraEgreso: "",
      });
    }
    showToast(
      `Estatus actualizado a ${newStatus} exitosamente`,
      record.nombreApellido
    );
    setStatusMenuTarget(null);
  };

  const openEdit = (rec: ContratistaRecord) => {
    setPendingEditRecord(rec);
  };

  const executeOpenEdit = (rec: ContratistaRecord) => {
    setEmpresas(getInitialContratistasEmpresas());
    setEditingRecord(rec);
    setNombreApellido(rec.nombreApellido);
    setCedula(rec.cedula);
    setEmpresa(rec.empresa);
    setObservacion(rec.observacion);
    setShowModal(true);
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
            <Shield className="w-6 h-6 text-black" />
          </div>
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">CONTROL DE ACCESO</h1>
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Shield className="w-6 h-6 text-black" />
          </div>
        </div>
        <p className="text-xs md:text-sm text-black font-bold mt-1">Contratistas</p>

        {/* Database Directory */}
        {!standaloneViewOnly && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3.5 w-full max-w-2xl">
            <button
              id="btn-contratistas-database"
              onClick={() => {
                try {
                  localStorage.removeItem("directory_initial_tab");
                } catch (e) {}
                onOpenDirectory();
              }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white font-bold border border-[#2b2d35] text-xs md:text-sm transition-all shadow-2xs cursor-pointer"
            >
              <Database className="w-4 h-4 text-blue-500 stroke-[2.5]" />
              <span>Base de Datos</span>
            </button>
          </div>
        )}

        {/* Quick select registry */}
        <div className="mt-5 flex items-center gap-2.5 w-full max-w-2xl">
          <select
            id="select-contratistas-directory"
            value={selectedDirectoryId}
            onChange={(e) => setSelectedDirectoryId(e.target.value)}
            className="w-full bg-black text-white border border-[#252830] rounded-xl px-4 py-2.5 text-xs md:text-sm font-medium focus:outline-none focus:border-gray-500"
          >
            <option value="" className="bg-black text-white">
              {availableDirectory.length > 0 ? "Seleccionar Contratista" : "No hay registros pendientes"}
            </option>
            {availableDirectory.map((d) => (
              <option key={d.id} value={d.id} className="bg-black text-white">
                {d.nombre} ({d.empresa || "Contratista"}) 📸
              </option>
            ))}
          </select>
          <button
            id="btn-contratistas-registrar"
            onClick={handleQuickRegister}
            disabled={
              !selectedDirectoryId ||
              records.some(
                (r) =>
                  (normalizeText(r.nombreApellido) ===
                    normalizeText(directory.find((d) => d.id === selectedDirectoryId)?.nombre || "") ||
                    (r.cedula &&
                      r.cedula === directory.find((d) => d.id === selectedDirectoryId)?.cedula)) &&
                  (r.estatus === "Activo" || r.estatus === "Pernocta")
              )
            }
            className={`px-5 py-2.5 rounded-xl text-xs md:text-sm font-bold transition-colors shrink-0 shadow-2xs border ${
              selectedDirectoryId &&
              !records.some(
                (r) =>
                  (normalizeText(r.nombreApellido) ===
                    normalizeText(directory.find((d) => d.id === selectedDirectoryId)?.nombre || "") ||
                    (r.cedula &&
                      r.cedula === directory.find((d) => d.id === selectedDirectoryId)?.cedula)) &&
                  (r.estatus === "Activo" || r.estatus === "Pernocta")
              )
                ? "bg-[#1c1d22] hover:bg-[#252830] text-white border-[#333744] cursor-pointer"
                : "bg-[#181920] text-gray-500 border-[#22242c] cursor-not-allowed"
            }`}
          >
            Registrar
          </button>
          {!standaloneViewOnly && (
            <button
              type="button"
              id="btn-contratistas-ver-bd"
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
          records={filteredList}
          fileName="Contratistas"
          onEnlace={!standaloneViewOnly ? () => setIsEnlaceModalOpen(true) : undefined}
          onNew={() => {
            setEmpresas(getInitialContratistasEmpresas());
            setEditingRecord(null);
            setNombreApellido("");
            setCedula("");
            setEmpresa("");
            setObservacion("");
            setModalError(null);
            setErrorField(null);
            setShowModal(true);
          }}
          onDownload={() => setIsDownloadModalOpen(true)}
          onDeleteAll={onDeleteAll}
          isDeleteDisabled={egressRecords.length === 0}
          isDownloadDisabled={filteredList.length === 0}
          hideNewButton={true}
          hideDeleteButton={standaloneViewOnly}
          hideDownloadButton={standaloneViewOnly}
          onOpenAI={onOpenAI}
        />

        {/* Search */}
        <div className="mb-5">
          <input
            type="text"
            id="input-search-contratistas"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value.toUpperCase())}
            placeholder="Buscar por nombre, cédula, empresa, observación, estatus o cualquier dato..."
            className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-3 text-xs md:text-sm focus:outline-none focus:border-gray-400 placeholder-slate-500 font-semibold uppercase"
          />
        </div>

        {/* Marcadores interactivos: Activos / Egresados */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
          <button
            type="button"
            id="tab-contratistas-activos"
            onClick={() => setActiveTab("activos")}
            className={`bg-[#1c1d22] rounded-xl px-5 py-3 flex items-center justify-between shadow-md text-left cursor-pointer transition-all border ${
              activeTab === "activos"
                ? "border-emerald-400/80 ring-2 ring-emerald-400/30"
                : "border-[#2b2d35] opacity-85 hover:opacity-100 hover:border-gray-500"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-white text-xs md:text-sm font-bold tracking-wide">
                ACTIVOS
              </span>
              <span className="text-xl md:text-2xl font-black text-white font-mono leading-none">
                {filteredActiveRecords.length}
              </span>
            </div>
            <LogIn className="w-5 h-5 text-emerald-400 shrink-0" />
          </button>

          <button
            type="button"
            id="tab-contratistas-egresos"
            onClick={() => setActiveTab("egresos")}
            className={`bg-[#1c1d22] rounded-xl px-5 py-3 flex items-center justify-between shadow-md text-left cursor-pointer transition-all border ${
              activeTab === "egresos"
                ? "border-rose-500/80 ring-2 ring-rose-500/30"
                : "border-[#2b2d35] opacity-85 hover:opacity-100 hover:border-gray-500"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-white text-xs md:text-sm font-bold tracking-wide">
                EGRESADOS
              </span>
              <span className="text-xl md:text-2xl font-black text-white font-mono leading-none">
                {filteredEgressRecords.length}
              </span>
            </div>
            <LogOut className="w-5 h-5 text-rose-500 shrink-0" />
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm">
          <table className="w-full text-left text-xs md:text-sm">
            <thead className="text-black border-b-2 border-gray-900 text-xs md:text-sm font-black">
              {activeTab === "activos" ? (
                <tr>
                  <th className="py-3.5 px-4">Nombre y Apellido</th>
                  <th className="py-3.5 px-4">Cédula</th>
                  <th className="py-3.5 px-4">Empresa</th>
                  <th className="py-3.5 px-4">Observación</th>
                  <th className="py-3.5 px-4">Fecha y Hora</th>
                  <th className="py-3.5 px-4">Evidencia</th>
                  <th className="py-3.5 px-4">Estatus</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              ) : (
                <tr>
                  <th className="py-3.5 px-4">Nombre y Apellido</th>
                  <th className="py-3.5 px-4">Cédula</th>
                  <th className="py-3.5 px-4">Empresa</th>
                  <th className="py-3.5 px-4">Observación</th>
                  <th className="py-3.5 px-4">Fecha y Hora de Ingreso</th>
                  <th className="py-3.5 px-4">Evidencia</th>
                  <th className="py-3.5 px-4">Fecha y Hora de Egreso</th>
                  <th className="py-3.5 px-4">Evidencia</th>
                  <th className="py-3.5 px-4">Estatus</th>
                  {!standaloneViewOnly && (
                    <th className="py-3.5 px-4 text-right">Acciones</th>
                  )}
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-gray-400/60 text-black font-medium">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={activeTab === "activos" ? 8 : standaloneViewOnly ? 9 : 10} className="py-10 text-center text-gray-900 font-medium">
                    No se encontraron registros de contratistas.
                  </td>
                </tr>
              ) : (
                filteredList.map((rec, idx) => {
                  const openUpwards = idx >= Math.max(1, filteredList.length - 2) || (filteredList.length <= 4 && idx >= 2);
                  return (
                    <tr key={rec.id} className="hover:bg-gray-300 transition-colors">
                      <td className="py-4 px-4 font-bold uppercase text-black tracking-wide text-xs md:text-sm">
                        <div className="flex items-center gap-3">
                          {rec.fotoUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPhoto({
                                  url: rec.fotoUrl!,
                                  name: rec.nombreApellido,
                                  empresa: rec.empresa,
                                  cedula: rec.cedula,
                                  estatus: rec.estatus,
                                })
                              }
                              className="relative group shrink-0 focus:outline-none cursor-pointer"
                              title="Ver fotografía ampliada"
                            >
                              <img
                                src={rec.fotoUrl}
                                alt={rec.nombreApellido}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover border border-gray-400 group-hover:ring-2 group-hover:ring-sky-500 transition-all shadow-xs"
                              />
                              <div className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                                <ZoomIn className="w-3.5 h-3.5" />
                              </div>
                            </button>
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-gray-300 border border-gray-400 flex items-center justify-center text-black shrink-0 shadow-2xs">
                              <User className="w-4 h-4 text-black" />
                            </div>
                          )}
                          <span>{rec.nombreApellido}</span>
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono text-black font-semibold text-xs md:text-sm">{rec.cedula}</td>
                      <td className="py-4 px-4 uppercase text-black font-medium">{rec.empresa}</td>
                      <td className="py-4 px-4 text-gray-900 italic text-xs">
                        {rec.observacion || "Sin novedad"}
                      </td>

                      {/* Date & Evidencia columns */}
                      {activeTab === "activos" ? (
                        <>
                          <td className="py-4 px-4 text-gray-900 font-mono text-xs md:text-sm">
                            {rec.fechaHoraIngreso || rec.fechaHora || "-"}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <EvidenciaCell
                              name={rec.nombreApellido}
                              evidenciaFotoUrl={rec.evidenciaFotoUrl}
                              evidenciaDocumentoUrl={rec.evidenciaDocumentoUrl}
                              onPreview={setEvidenciaPreview}
                            />
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-4 px-4 text-gray-900 font-mono text-xs md:text-sm">
                            {rec.fechaHoraIngreso || rec.fechaHora || "-"}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <EvidenciaCell
                              name={`${rec.nombreApellido} • INGRESO`}
                              evidenciaFotoUrl={rec.evidenciaFotoUrl}
                              evidenciaDocumentoUrl={rec.evidenciaDocumentoUrl}
                              onPreview={setEvidenciaPreview}
                            />
                          </td>
                          <td className="py-4 px-4 text-gray-900 font-mono text-xs md:text-sm">
                            {rec.fechaHoraEgreso || "-"}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <EvidenciaCell
                              name={`${rec.nombreApellido} • EGRESO`}
                              evidenciaFotoUrl={rec.evidenciaEgresoFotoUrl}
                              evidenciaDocumentoUrl={rec.evidenciaEgresoDocumentoUrl}
                              onPreview={setEvidenciaPreview}
                            />
                          </td>
                        </>
                      )}

                      {/* Estatus Column (Penúltimo) */}
                      <td className="py-4 px-4">
                        {rec.estatus === "Pernocta" ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#231936] text-[#a855f7] border border-[#a855f7]/40 text-xs font-semibold shadow-2xs">
                            <Moon className="w-3.5 h-3.5 text-[#a855f7]" />
                            <span>Pernocta</span>
                          </span>
                        ) : rec.estatus === "Activo" ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14281d] text-[#22c55e] border border-[#22c55e]/40 text-xs font-semibold shadow-2xs">
                            <LogIn className="w-3.5 h-3.5 text-[#22c55e]" />
                            <span>Ingreso</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#30161a] text-[#ef4444] border border-[#ef4444]/40 text-xs font-semibold shadow-2xs">
                            <LogOut className="w-3.5 h-3.5 text-[#ef4444]" />
                            <span>Egreso</span>
                          </span>
                        )}
                      </td>

                      {/* Acciones Column (Último) */}
                      {(activeTab === "activos" || !standaloneViewOnly) && (
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            {rec.estatus !== "Egresado" && (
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
                                  title="Editar registro"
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-gray-100 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-black">
            <div className="flex items-center justify-between border-b border-gray-300 pb-3">
              <h3 className="text-sm font-bold text-black uppercase">
                {editingRecord ? "EDITAR CONTRATISTA" : "REGISTRO DE CONTRATISTA"}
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

            <form onSubmit={handleSave} autoComplete="off" className="space-y-3">
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Nombre y Apellido</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={nombreApellido}
                  onChange={(e) => {
                    setNombreApellido(e.target.value.toUpperCase());
                    if (errorField === "nombre") {
                      setErrorField(null);
                      setModalError(null);
                    }
                  }}
                  placeholder="Ej: PEDRO PEREZ"
                  className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 transition-colors ${
                    errorField === "nombre"
                      ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                      : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  }`}
                />
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Cédula de Identidad</label>
                <div className={`flex rounded-lg overflow-hidden border bg-gray-300 transition-colors ${
                  errorField === "cedula"
                    ? "border-red-500 ring-2 ring-red-400/40"
                    : "border-gray-400 focus-within:border-gray-500 focus-within:ring-1 focus-within:ring-gray-500"
                }`}>
                  <select
                    value={cedula.startsWith("E-") || cedula.startsWith("E") ? "E-" : "V-"}
                    onChange={(e) => {
                      const prefix = e.target.value;
                      const num = formatCedulaNumber(cedula.replace(/^[VE]-?/, ""));
                      setCedula(num ? `${prefix}${num}` : prefix);
                    }}
                    className="bg-gray-400/70 hover:bg-gray-400 text-slate-800 font-semibold text-xs px-2.5 py-2 border-r border-gray-400 focus:outline-none cursor-pointer select-none"
                    title="Seleccione V- o E-"
                  >
                    <option value="V-">V-</option>
                    <option value="E-">E-</option>
                  </select>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    autoComplete="off"
                    value={formatCedulaNumber(cedula.replace(/^[VE]-?/, ""))}
                    onChange={(e) => {
                      const prefix = cedula.startsWith("E-") || cedula.startsWith("E") ? "E-" : "V-";
                      const formattedNum = formatCedulaNumber(e.target.value);
                      setCedula(formattedNum ? `${prefix}${formattedNum}` : prefix);
                      if (errorField === "cedula") {
                        setErrorField(null);
                        setModalError(null);
                      }
                    }}
                    placeholder="0.000.000"
                    className="flex-1 bg-transparent px-3 py-2 text-xs md:text-sm text-slate-800 font-semibold font-mono focus:outline-none placeholder-slate-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs md:text-sm font-bold text-black block">Empresa</label>
                  {empresa && (
                    <button
                      type="button"
                      onClick={() => {
                        setEmpresa("");
                        if (errorField === "empresa") {
                          setErrorField(null);
                          setModalError(null);
                        }
                      }}
                      className="px-2.5 py-1 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                      title="Borrar empresa seleccionada"
                    >
                      <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                      <span>Borrar</span>
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    list="contratistas-empresas-form-list"
                    value={empresa}
                    onChange={(e) => {
                      setEmpresa(e.target.value.toUpperCase());
                      if (errorField === "empresa") {
                        setErrorField(null);
                        setModalError(null);
                      }
                    }}
                    placeholder="Ej: ELECTRICOS DEL CENTRO C.A."
                    className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 transition-colors ${
                      errorField === "empresa"
                        ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                        : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    }`}
                  />
                  <datalist id="contratistas-empresas-form-list">
                    {empresas.map((item) => (
                      <option key={item.id} value={item.nombre} />
                    ))}
                  </datalist>
                </div>
                {errorField === "empresa" && (
                  <p className="text-[11px] font-bold text-red-600 flex items-center gap-1 mt-1 animate-in fade-in">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Empresa no registrada en Base de Datos</span>
                  </p>
                )}
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Observación</label>
                <input
                  type="text"
                  autoComplete="off"
                  value={observacion}
                  onChange={(e) => setObservacion(e.target.value.toUpperCase())}
                  placeholder="Ej: MANTENIMIENTO EN AREA B"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
                />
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
                  disabled={!nombreApellido.trim() || !cedula.replace(/^[VE]-?/, "").trim() || !empresa.trim()}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition-all shadow-sm"
                >
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Record Delete Confirmation PIN Modal */}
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
        validPins={[config?.claveBorrarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Trash2 className="w-4 h-4 text-red-900" />}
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
        validPins={[config?.claveDescargarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Download className="w-4 h-4 text-orange-500" />}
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
        validPins={[config?.claveEditar || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Edit2 className="w-4 h-4 text-orange-500" />}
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
                statusMenuTarget.rect.bottom + 6 + 150 > window.innerHeight
                  ? Math.max(10, statusMenuTarget.rect.top - 150)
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
                handleChangeStatus(statusMenuTarget.record, "Activo");
                setStatusMenuTarget(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-200 text-black text-xs font-semibold transition-colors cursor-pointer text-left"
            >
              <LogIn className="w-4 h-4 text-emerald-500 stroke-[2.2]" />
              <span className="text-black">Ingreso</span>
            </button>
            <button
              onClick={() => {
                handleChangeStatus(statusMenuTarget.record, "Pernocta");
                setStatusMenuTarget(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-200 text-black text-xs font-semibold transition-colors cursor-pointer text-left"
            >
              <Moon className="w-4 h-4 text-purple-500 stroke-[2.2]" />
              <span className="text-black">Pernocta</span>
            </button>
            <button
              onClick={() => {
                handleChangeStatus(statusMenuTarget.record, "Egresado");
                setStatusMenuTarget(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-200 text-black text-xs font-semibold transition-colors cursor-pointer text-left"
            >
              <LogOut className="w-4 h-4 text-red-500 stroke-[2.2]" />
              <span className="text-black">Egreso</span>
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
        moduleLabel="CONTRATISTAS"
        type={toastState.type}
      />

      {/* Evidencia Lightbox Modal */}
      <EvidenciaPreviewModal
        target={evidenciaPreview}
        onClose={() => setEvidenciaPreview(null)}
      />

      {/* Enlarged Photo Lightbox Modal */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-gray-100 border border-gray-300 rounded-2xl p-5 max-w-lg w-full flex flex-col items-center shadow-2xl space-y-4 text-black"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full border-b border-gray-300 pb-2">
              <h4 className="text-xs font-bold text-black uppercase tracking-wide truncate">
                {previewPhoto.name}
              </h4>
            </div>

            <img
              src={previewPhoto.url}
              alt={previewPhoto.name}
              referrerPolicy="no-referrer"
              className="w-full max-h-[65vh] object-contain rounded-xl border border-gray-400 shadow-md bg-white"
            />

            <div className="text-center space-y-1 w-full">
              <p className="text-xs font-bold text-black uppercase">
                {previewPhoto.empresa || "CONTRATISTA"}
              </p>
              <p className="text-[11px] text-black font-mono">C.I: {previewPhoto.cedula || "N/A"}</p>
              {previewPhoto.estatus && (
                <span className="inline-block mt-1 text-[10.5px] px-2.5 py-0.5 rounded-full bg-[#1c1d22] text-white border border-gray-400 font-semibold">
                  Estatus: {previewPhoto.estatus}
                </span>
              )}
            </div>

            <div className="w-full flex justify-end pt-2 border-t border-gray-300">
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!standaloneViewOnly && (
        <EnlaceModal
          isOpen={isEnlaceModalOpen}
          onClose={() => setIsEnlaceModalOpen(false)}
          title="ENLACE DE REGISTRO DE CONTRATISTAS"
          urlLabel="URL DE EXTENSIÓN DE CONTRATISTAS"
          url={enlaceUrl}
          toastMessage="Enlace de registro de contratistas copiado al portapapeles."
          moduleLabel="CONTRATISTAS"
        />
      )}

      <DirectoryViewerModal
        isOpen={isDbViewerOpen}
        onClose={() => setIsDbViewerOpen(false)}
        title="Contratistas"
        items={directory}
        allowPhoto={true}
        showFichaButton={true}
        category="contratistas"
        fields={[
          { key: "nombre", label: "Nombre y Apellido" },
          { key: "cedula", label: "Cédula de Identidad" },
          { key: "empresa", label: "Empresa" },
        ]}
      />
    </div>
  );
};
