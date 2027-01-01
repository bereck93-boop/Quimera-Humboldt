import React, { useState, useEffect } from "react";
import { Package, ArrowUpRight, ArrowDownLeft, ArrowLeftRight, X, Trash2, Edit2, FileText, Camera, MoreHorizontal, Plus, Search, Database, Check, Calendar, AlertTriangle, Download, Link2, Smartphone, Copy, ExternalLink } from "lucide-react";
import { formatMonthSpanish, matchDateFilter, formatDateTime } from "../utils/dateUtils";
import { exportToExcel } from "../utils/exportUtils";
import { GestionMaterialesRecord, MasterConfig } from "../types";
import { SectionHeader } from "./SectionHeader";
import { DeletePinModal } from "./DeletePinModal";
import { AccessPinModal } from "./AccessPinModal";
import { showAppToast } from "./SuccessToast";
import { CATALOG_SYNC_EVENT, saveCatalogListToCloud } from "../utils/catalogSync";

interface MaterialDescriptionItem {
  id: string;
  texto: string;
  categoria: "Ingreso" | "Egreso";
}

const DEFAULT_PRELOAD_TEXTS = new Set([
  "EGRESO DE BEBIDAS Y INSUMOS",
  "RETIRO DE MATERIALES Y HERRAMIENTAS",
  "SALIDA DE EQUIPOS DE COMPUTO",
  "INGRESO DE MERCANCÍA Y PRODUCTOS",
  "ENTRADA DE MATERIAL DE OFICINA",
  "RECEPCIÓN DE REPUESTOS Y INSUMOS",
  "TRANSFERENCIA DE INSUMOS GENERALES",
]);

const getInitialDescripciones = (): MaterialDescriptionItem[] => {
  try {
    const saved = localStorage.getItem("materiales_descripciones_db");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        // Filtrar y eliminar cualquier dato precargado no creado manualmente por el usuario
        const cleaned = parsed.filter(
          (item: MaterialDescriptionItem) =>
            !DEFAULT_PRELOAD_TEXTS.has((item.texto || "").trim().toUpperCase()) &&
            !/^desc-[1-7]$/.test(item.id)
        );
        return cleaned;
      }
    }
  } catch (e) {
    console.error("Error reading descripciones from localStorage", e);
  }
  return [];
};

interface GestionMaterialesViewProps {
  records: GestionMaterialesRecord[];
  config?: MasterConfig;
  selectedMonth: string;
  onAddRecord: (rec: Omit<GestionMaterialesRecord, "id">) => Promise<void>;
  onUpdateRecord: (id: string, updates: Partial<GestionMaterialesRecord>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onDeleteAll: () => void;
  onOpenAI: () => void;
  onOpenDateSettings: () => void;
  standaloneFormOnly?: boolean;
}

export const GestionMaterialesView: React.FC<GestionMaterialesViewProps> = ({
  records,
  config,
  selectedMonth,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onDeleteAll,
  onOpenAI,
  onOpenDateSettings,
  standaloneFormOnly = false,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [showModal, setShowModal] = useState(standaloneFormOnly ? true : false);
  const [editingRecord, setEditingRecord] = useState<GestionMaterialesRecord | null>(null);
  const [pendingEditRecord, setPendingEditRecord] = useState<GestionMaterialesRecord | null>(null);
  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [isEnlaceModalOpen, setIsEnlaceModalOpen] = useState(false);
  const [copiedEnlaceSuccess, setCopiedEnlaceSuccess] = useState(false);

  const enlaceMaterialesUrl =
    typeof window !== "undefined" ? `${window.location.origin}/?vista=materiales-registro` : "";

  const handleConfirmDownload = async () => {
    const baseList = filteredList.length > 0 ? filteredList : records;
    const listToExport = baseList.map((rec) => ({
      "Fecha y Hora": rec.fechaHora || "-",
      "Conductor": rec.conductor || "-",
      "Vehículo": rec.vehiculo || "-",
      "Descripción": rec.descripcion || "-",
      "Observación": rec.observacion || "-",
      "Responsable": rec.responsable || "N/A",
      "Sentido": rec.sentido || "-",
    }));
    setIsDownloadModalOpen(false);
    await exportToExcel(listToExport, "Gestion_Materiales", "Gestión de Materiales");
  };

  const getNowFormattedDate = () => {
    const now = new Date();
    const day = String(now.getDate()).padStart(2, "0");
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const year = now.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const getNowFormattedTime = () => {
    const now = new Date();
    return formatDateTime(now).split(",")[1].trim();
  };

  // Form states matching user specification & image structure
  const [fecha, setFecha] = useState(getNowFormattedDate);
  const [hora, setHora] = useState(getNowFormattedTime);
  const [sentido, setSentido] = useState<"Ingreso" | "Egreso">("Ingreso");
  const [conductor, setConductor] = useState("");
  const [vehiculo, setVehiculo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [responsable, setResponsable] = useState("");
  const [observacion, setObservacion] = useState("");
  const [guiaPase, setGuiaPase] = useState("");

  // Base de Datos de Descripciones state
  const [descripciones, setDescripciones] = useState<MaterialDescriptionItem[]>(getInitialDescripciones);
  const [showDescDbModal, setShowDescDbModal] = useState(false);
  const [isDescDbPinModalOpen, setIsDescDbPinModalOpen] = useState(false);
  const [newDescTexto, setNewDescTexto] = useState("");
  const [newDescCategoria, setNewDescCategoria] = useState<"Ingreso" | "Egreso">("Ingreso");
  const [searchDescTerm, setSearchDescTerm] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [descSubError, setDescSubError] = useState<string | null>(null);

  // Listen for cloud catalog updates for materiales_descripciones
  useEffect(() => {
    const handleSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ catalogId: string; items: MaterialDescriptionItem[] }>).detail;
      if (detail?.catalogId === "materiales_descripciones" && Array.isArray(detail.items)) {
        setDescripciones(detail.items);
      }
    };
    window.addEventListener(CATALOG_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(CATALOG_SYNC_EVENT, handleSync);
  }, []);

  const monthFilteredRecords = React.useMemo(() => {
    if (selectedMonth === "all") return records;
    return records.filter((r) => matchDateFilter(r.fechaHora, selectedMonth));
  }, [records, selectedMonth]);

  const filteredList = monthFilteredRecords.filter((r) => {
    const term = searchTerm.toLowerCase();
    return (
      (r.conductor || "").toLowerCase().includes(term) ||
      (r.vehiculo || "").toLowerCase().includes(term) ||
      (r.descripcion || "").toLowerCase().includes(term) ||
      (r.sentido || "").toLowerCase().includes(term) ||
      (r.responsable || "").toLowerCase().includes(term) ||
      (r.observacion || "").toLowerCase().includes(term) ||
      (r.fechaHora || "").toLowerCase().includes(term)
    );
  });

  // KPI Calculations: Total Gestiones, Total Ingreso (green), Total Egreso (red) — dynamic with search & calendar
  const totalGestiones = filteredList.length;
  const totalIngreso = filteredList.filter((r) => r.sentido === "Ingreso").length;
  const totalEgreso = filteredList.filter((r) => r.sentido === "Egreso").length;

  const openNewModal = () => {
    setEditingRecord(null);
    setFecha(getNowFormattedDate());
    setHora(getNowFormattedTime());
    setSentido("Ingreso");
    setConductor("");
    setVehiculo("");
    setDescripcion("");
    setResponsable("");
    setObservacion("");
    setGuiaPase("");
    setShowModal(true);
  };

  const resetFormFields = () => {
    setFecha(getNowFormattedDate());
    setHora(getNowFormattedTime());
    setSentido("Ingreso");
    setConductor("");
    setVehiculo("");
    setDescripcion("");
    setResponsable("");
    setObservacion("");
    setGuiaPase("");
    setModalError(null);
    setErrorField(null);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingRecord(null);
    setModalError(null);
    setErrorField(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setErrorField(null);

    if (!conductor.trim()) {
      setModalError("El campo Conductor no puede estar en blanco.");
      setErrorField("conductor");
      showAppToast({
        title: "CAMPO REQUERIDO",
        message: "El campo Conductor no puede estar en blanco.",
        moduleLabel: "MATERIALES",
        type: "error",
      });
      return;
    }
    if (!vehiculo.trim()) {
      setModalError("El campo Vehículo no puede estar en blanco.");
      setErrorField("vehiculo");
      showAppToast({
        title: "CAMPO REQUERIDO",
        message: "El campo Vehículo no puede estar en blanco.",
        moduleLabel: "MATERIALES",
        type: "error",
      });
      return;
    }
    if (!descripcion.trim()) {
      setModalError("El campo Descripción de Materiales no puede estar en blanco.");
      setErrorField("descripcion");
      showAppToast({
        title: "CAMPO REQUERIDO",
        message: "El campo Descripción de Materiales no puede estar en blanco.",
        moduleLabel: "MATERIALES",
        type: "error",
      });
      return;
    }
    if (!responsable.trim()) {
      setModalError("El campo Responsable no puede estar en blanco.");
      setErrorField("responsable");
      showAppToast({
        title: "CAMPO REQUERIDO",
        message: "El campo Responsable no puede estar en blanco.",
        moduleLabel: "MATERIALES",
        type: "error",
      });
      return;
    }

    const formattedDate = `${fecha.trim() || getNowFormattedDate()}, ${hora.trim() || getNowFormattedTime()}`;
    const currentEditing = editingRecord;

    // Validation for Descripción
    const descUpper = descripcion.trim().toUpperCase();
    const descExists = descripciones.some(d => d.texto.toUpperCase() === descUpper);
    if (!descExists) {
      setModalError(`La descripción "${descUpper}" no existe en la Base de Datos de Descripciones. Solo puede ingresar descripciones autorizadas.`);
      setErrorField("descripcion");
      showAppToast({
        title: "DESCRIPCIÓN NO AUTORIZADA",
        message: `"${descUpper}" no existe en la Base de Datos.`,
        detail: "Debe registrar primero la descripción en la Base de Datos de Descripciones.",
        moduleLabel: "MATERIALES",
        type: "error",
      });
      return;
    }

    closeModal();

    if (currentEditing && currentEditing.id) {
      await onUpdateRecord(currentEditing.id, {
        fechaHora: formattedDate,
        conductor: conductor.toUpperCase(),
        vehiculo: vehiculo.toUpperCase() || "N/A",
        descripcion: descripcion.toUpperCase(),
        sentido,
        responsable: responsable.toUpperCase(),
        observacion: observacion.toUpperCase(),
        guiaPase: guiaPase.toUpperCase(),
      });
      showAppToast({
        title: "Registro actualizado",
        detail: `${sentido} • ${conductor}`,
        moduleLabel: "MATERIALES",
        type: "success",
      });
    } else {
      await onAddRecord({
        fechaHora: formattedDate,
        conductor: conductor.toUpperCase(),
        vehiculo: vehiculo.toUpperCase() || "N/A",
        descripcion: descripcion.toUpperCase(),
        sentido,
        responsable: responsable.toUpperCase(),
        observacion: observacion.toUpperCase(),
        guiaPase: guiaPase.toUpperCase(),
        timestamp: Date.now(),
      });
      showAppToast({
        title: "Material registrado",
        detail: `${sentido} • ${conductor}`,
        moduleLabel: "MATERIALES",
        type: "success",
      });
      resetFormFields();
    }
  };

  const openEdit = (rec: GestionMaterialesRecord) => {
    setPendingEditRecord(rec);
  };

  const executeOpenEdit = (rec: GestionMaterialesRecord) => {
    setEditingRecord(rec);
    const parts = rec.fechaHora ? rec.fechaHora.split(",") : [];
    setFecha(parts[0] ? parts[0].trim() : getNowFormattedDate());
    setHora(parts[1] ? parts[1].trim() : getNowFormattedTime());
    setConductor(rec.conductor || "");
    setVehiculo(rec.vehiculo || "");
    setDescripcion(rec.descripcion || "");
    setSentido(rec.sentido || "Ingreso");
    setResponsable(rec.responsable || "");
    setObservacion(rec.observacion || "");
    setGuiaPase(rec.guiaPase || "");
    setModalError(null);
    setErrorField(null);
    setShowModal(true);
  };

  // Base de Datos de Descripciones helpers
  const handleAddDescItem = (e: React.FormEvent) => {
    e.preventDefault();
    setDescSubError(null);
    if (!newDescTexto.trim()) {
      setDescSubError("Debe ingresar el texto de la descripción.");
      showAppToast({
        title: "CAMPO REQUERIDO",
        message: "Debe ingresar el texto de la descripción.",
        moduleLabel: "MATERIALES",
        type: "error",
      });
      return;
    }
    const textUpper = newDescTexto.trim().toUpperCase();
    if (descripciones.some((d) => d.texto === textUpper && d.categoria === newDescCategoria)) {
      setDescSubError(`Esta descripción ya existe en la categoría ${newDescCategoria}.`);
      showAppToast({
        title: "DESCRIPCIÓN YA EXISTE",
        message: `Esta descripción ya existe en la categoría ${newDescCategoria}.`,
        moduleLabel: "MATERIALES",
        type: "error",
      });
      return;
    }
    const newItem: MaterialDescriptionItem = {
      id: `desc-${Date.now()}`,
      texto: textUpper,
      categoria: newDescCategoria,
    };
    const nextList = [newItem, ...descripciones];
    setDescripciones(nextList);
    void saveCatalogListToCloud("materiales_descripciones", nextList);
    setNewDescTexto("");
    showAppToast({
      title: "Descripción agregada",
      detail: `${newDescCategoria}: ${textUpper}`,
      moduleLabel: "MATERIALES",
      type: "success",
    });
  };

  const handleDeleteDescItem = (id: string) => {
    const nextList = descripciones.filter((d) => d.id !== id);
    setDescripciones(nextList);
    void saveCatalogListToCloud("materiales_descripciones", nextList);
  };

  // Filter descriptions by currently selected Sentido (Ingreso / Egreso) + Ambos
  const filteredDescOptions = descripciones.filter(
    (d) => d.categoria === sentido || d.categoria === "Ambos"
  );

  const filteredDescDbItems = descripciones.filter((d) =>
    d.texto.toLowerCase().includes(searchDescTerm.toLowerCase()) ||
    d.categoria.toLowerCase().includes(searchDescTerm.toLowerCase())
  );

  if (standaloneFormOnly) {
    return (
      <div className="w-full flex justify-center py-2 animate-in fade-in duration-200">
        <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 text-black">
          <div className="flex items-center justify-between border-b border-gray-300 pb-3">
            <h3 className="text-sm font-bold text-black uppercase">
              REGISTRO DE MATERIAL
            </h3>
          </div>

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
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form onSubmit={handleSave} autoComplete="off" className="space-y-4">
            {/* Row 1: Fecha & Hora */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Fecha</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  placeholder="ej: 14 de septiembre de 2026"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-black font-black focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 placeholder-gray-500 font-mono"
                />
              </div>
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Hora</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                  placeholder="ej: 11:40 am"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-black font-black focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 placeholder-gray-500 font-mono"
                />
              </div>
            </div>

            {/* Row 2: Sentido (Ingreso / Egreso) */}
            <div>
              <label className="text-xs md:text-sm font-bold text-black block mb-1.5">Sentido</label>
              <div className="grid grid-cols-2 gap-2 bg-gray-200 border border-gray-300 p-1.5 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSentido("Ingreso")}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                    sentido === "Ingreso"
                      ? "bg-[#1c1d22] text-white border-[#2b2d35] shadow-xs"
                      : "bg-white/70 hover:bg-white text-gray-700 hover:text-black border-gray-300"
                  }`}
                >
                  <ArrowDownLeft
                    className={`w-3.5 h-3.5 stroke-[2.5] ${
                      sentido === "Ingreso" ? "text-[#22c55e]" : "text-gray-500"
                    }`}
                  />
                  <span>Ingreso</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSentido("Egreso")}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                    sentido === "Egreso"
                      ? "bg-[#1c1d22] text-white border-[#2b2d35] shadow-xs"
                      : "bg-white/70 hover:bg-white text-gray-700 hover:text-black border-gray-300"
                  }`}
                >
                  <ArrowUpRight
                    className={`w-3.5 h-3.5 stroke-[2.5] ${
                      sentido === "Egreso" ? "text-[#ef4444]" : "text-gray-500"
                    }`}
                  />
                  <span>Egreso</span>
                </button>
              </div>
            </div>

            {/* Row 3: Conductor & Vehículo */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Conductor</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={conductor}
                  onChange={(e) => {
                    setConductor(e.target.value.toUpperCase());
                    if (errorField === "conductor") {
                      setErrorField(null);
                      setModalError(null);
                    }
                  }}
                  placeholder="ej: miguel añangure"
                  className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                    errorField === "conductor"
                      ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                      : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  }`}
                />
              </div>
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Vehículo</label>
                <input
                  type="text"
                  autoComplete="off"
                  value={vehiculo}
                  onChange={(e) => {
                    setVehiculo(e.target.value.toUpperCase());
                    if (errorField === "vehiculo") {
                      setErrorField(null);
                      setModalError(null);
                    }
                  }}
                  placeholder="ej: toyota / super duty"
                  className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                    errorField === "vehiculo"
                      ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                      : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  }`}
                />
              </div>
            </div>

            {/* Row 4: Descripción with [+] button */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <label className="text-xs md:text-sm font-bold text-black block">Descripción</label>
                  <span className="text-[10px] text-gray-600 font-medium">
                    (Categoría actual: <strong className="uppercase">{sentido}</strong>)
                  </span>
                </div>
                {descripcion && (
                  <button
                    type="button"
                    onClick={() => {
                      setDescripcion("");
                      if (errorField === "descripcion") {
                        setErrorField(null);
                        setModalError(null);
                      }
                    }}
                    className="px-2.5 py-1 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                  >
                    <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                    <span>Borrar</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    required
                    list="descripciones-materiales-list-sa"
                    value={descripcion}
                    onChange={(e) => {
                      setDescripcion(e.target.value.toUpperCase());
                      if (errorField === "descripcion") {
                        setErrorField(null);
                        setModalError(null);
                      }
                    }}
                    placeholder={`seleccione o escriba descripción para ${sentido.toLowerCase()}...`}
                    className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                      errorField === "descripcion"
                        ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                        : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    }`}
                  />
                  <datalist id="descripciones-materiales-list-sa">
                    {filteredDescOptions.map((item) => (
                      <option key={item.id} value={item.texto}>
                        {item.texto} ({item.categoria})
                      </option>
                    ))}
                  </datalist>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDescDbPinModalOpen(true)}
                  className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-yellow-300 border border-gray-400/40 rounded-lg shadow-xs cursor-pointer transition-colors flex items-center justify-center shrink-0"
                  title="Base de Datos - Descripciones"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </div>

            {/* Row 5: Responsable */}
            <div>
              <label className="text-xs md:text-sm font-bold text-black block mb-1">Responsable</label>
              <input
                type="text"
                autoComplete="off"
                value={responsable}
                onChange={(e) => {
                  setResponsable(e.target.value.toUpperCase());
                  if (errorField === "responsable") {
                    setErrorField(null);
                    setModalError(null);
                  }
                }}
                placeholder="ej: responsable de recepción / entrega"
                className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                  errorField === "responsable"
                    ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                    : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                }`}
              />
            </div>

            {/* Row 6: Observación */}
            <div>
              <label className="text-xs md:text-sm font-bold text-black block mb-1">Observación</label>
              <textarea
                rows={2}
                value={observacion}
                onChange={(e) => setObservacion(e.target.value.toUpperCase())}
                placeholder="ej: detalles o notas adicionales del movimiento de material"
                className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-300">
              <button
                type="button"
                onClick={resetFormFields}
                disabled={!(conductor.trim() || vehiculo.trim() || descripcion.trim() || responsable.trim() || observacion.trim() || guiaPase.trim() || sentido !== "Ingreso")}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
              >
                <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                <span>Limpiar</span>
              </button>
              <button
                type="submit"
                disabled={!(conductor.trim() && vehiculo.trim() && descripcion.trim() && responsable.trim() && observacion.trim())}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
              >
                <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                <span>Guardar</span>
              </button>
            </div>
          </form>
        </div>

        {/* Sub-Modal: Base de Datos de Descripciones */}
        {showDescDbModal && (
          <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-black animate-in zoom-in-95 duration-150">
              <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-gray-100">
                <div>
                  <h2 className="text-base font-bold text-black uppercase tracking-wide flex items-center gap-2">
                    <Database className="w-4 h-4 text-blue-500 stroke-[2.5]" />
                    <span>BASE DE DATOS - DESCRIPCIONES</span>
                  </h2>
                  <p className="text-xs text-gray-900">
                    Registra y gestiona las descripciones de materiales para el control de ingresos y egresos.
                  </p>
                </div>
              </div>
              <div className="p-6 space-y-4">
                <form onSubmit={handleAddDescItem} className="space-y-3 bg-gray-200 border border-gray-300 p-3.5 rounded-xl">
                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">Nueva Descripción</label>
                    <input
                      type="text"
                      required
                      value={newDescTexto}
                      onChange={(e) => setNewDescTexto(e.target.value.toUpperCase())}
                      placeholder="ej: retiro de chatarra y desechos"
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 uppercase placeholder-slate-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">Categoría</label>
                    <div className="bg-gray-300/50 border border-gray-400/50 rounded-xl p-1 flex gap-1">
                      {(["Ingreso", "Egreso"] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setNewDescCategoria(cat)}
                          className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                            newDescCategoria === cat
                              ? "bg-[#1c1d22] text-white shadow-xs"
                              : "text-gray-600 hover:bg-gray-300"
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2 bg-[#1c1d22] hover:bg-[#252830] text-yellow-300 font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Agregar a Base de Datos</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        <AccessPinModal
          isOpen={isDescDbPinModalOpen}
          onClose={() => setIsDescDbPinModalOpen(false)}
          onSuccess={() => setShowDescDbModal(true)}
          title="Acceso a Base de Datos – Descripciones"
          description="Ingrese la clave de acceso para gestionar la base de datos de descripciones de materiales."
          validPins={[config?.claveBaseDatos || "VALQUIRIA"]}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative">
      {/* Global Month Selector - Top Right */}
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

      {/* Mobile Month Selector */}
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

      {/* Top Banner Header */}
      <div className="flex flex-col items-center justify-center pt-2 pb-6">
        <div className="flex items-center gap-3 text-black">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Package className="w-6 h-6 text-black" />
          </div>
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
            GESTION DE MATERIALES
          </h1>
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Package className="w-6 h-6 text-black" />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* TOTAL GESTIONES */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL GESTIONES</span>
            <ArrowLeftRight className="w-5 h-5 text-[#f97316]" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">{totalGestiones}</div>
        </div>

        {/* TOTAL INGRESO */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL INGRESO</span>
            <ArrowDownLeft className="w-5 h-5 text-[#22c55e]" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">{totalIngreso}</div>
        </div>

        {/* TOTAL EGRESO */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL EGRESO</span>
            <ArrowUpRight className="w-5 h-5 text-[#ef4444]" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">{totalEgreso}</div>
        </div>
      </div>

      {/* Main card */}
      <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 md:p-8 shadow-xs">
        <SectionHeader
          title="REGISTRO DE HISTORIAL"
          subtitle="Busca y visualiza todos los registros."
          records={records}
          fileName="Gestion_Materiales"
          onEnlace={!standaloneFormOnly ? () => setIsEnlaceModalOpen(true) : undefined}
          onNew={openNewModal}
          onDeleteAll={onDeleteAll}
          onDownload={() => setIsDownloadModalOpen(true)}
          isDeleteDisabled={records.length === 0}
          isDownloadDisabled={records.length === 0}
          onOpenAI={onOpenAI}
        />

        {/* Search */}
        <div className="mb-5">
          <input
            type="text"
            id="input-search-materiales"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="buscar por fecha, conductor, vehículo, descripción, responsable u observación..."
            className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-3 text-xs md:text-sm focus:outline-none focus:border-gray-400 placeholder-slate-500 font-semibold"
          />
        </div>

        {/* Table */}
        <div className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm">
          <table className="w-full text-left text-xs md:text-sm">
            <thead className="text-black border-b-2 border-gray-900 text-xs md:text-sm font-black">
              <tr>
                <th className="py-3.5 px-4">Fecha y Hora</th>
                <th className="py-3.5 px-4">Conductor</th>
                <th className="py-3.5 px-4">Vehículo</th>
                <th className="py-3.5 px-4">Descripción</th>
                <th className="py-3.5 px-4">Responsable</th>
                <th className="py-3.5 px-4">Sentido</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-400/60 text-black font-medium">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-900 font-medium">
                    No se han registrado movimientos de materiales.
                  </td>
                </tr>
              ) : (
                filteredList.map((rec) => (
                  <tr key={rec.id} className="hover:bg-gray-300 transition-colors">
                    <td className="py-4 px-4 text-gray-900 font-mono text-xs md:text-sm">{rec.fechaHora}</td>
                    <td className="py-4 px-4 font-bold uppercase text-black tracking-wide text-xs md:text-sm">
                      {rec.conductor}
                    </td>
                    <td className="py-4 px-4 uppercase text-black font-medium">{rec.vehiculo}</td>
                    <td className="py-4 px-4 uppercase text-black font-medium text-xs">
                      <div>{rec.descripcion}</div>
                      {rec.observacion && (
                        <div className="text-[11px] text-gray-700 font-normal italic mt-0.5">
                          Obs: {rec.observacion}
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-4 uppercase text-black font-medium text-xs">
                      {rec.responsable || "N/A"}
                    </td>
                    <td className="py-4 px-4">
                      {rec.sentido === "Egreso" ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#30161a] text-[#ef4444] border border-[#ef4444]/40 text-xs font-semibold shadow-2xs">
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#ef4444]" />
                          <span>Egreso</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14281d] text-[#22c55e] border border-[#22c55e]/40 text-xs font-semibold shadow-2xs">
                          <ArrowDownLeft className="w-3.5 h-3.5 text-[#22c55e]" />
                          <span>Ingreso</span>
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4 text-right">
                      <div className="inline-flex items-center gap-2.5">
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
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Main +Nuevo / Editar Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 text-black">
            <div className="flex items-center justify-between border-b border-gray-300 pb-3">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-bold text-black uppercase">
                  {editingRecord ? "EDITAR GESTION DE MATERIALES" : "REGISTRO DE MATERIAL"}
                </h3>
              </div>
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

            <form onSubmit={handleSave} autoComplete="off" className="space-y-4">
              {/* Row 1: Fecha & Hora */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">Fecha</label>
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    placeholder="ej: 14 de septiembre de 2026"
                    className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-black font-black focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 placeholder-gray-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">Hora</label>
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={hora}
                    onChange={(e) => setHora(e.target.value)}
                    placeholder="ej: 11:40 am"
                    className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-black font-black focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 placeholder-gray-500 font-mono"
                  />
                </div>
              </div>

              {/* Row 2: Sentido (Ingreso / Egreso) */}
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1.5">Sentido</label>
                <div className="grid grid-cols-2 gap-2 bg-gray-200 border border-gray-300 p-1.5 rounded-xl">
                  {/* Ingreso */}
                  <button
                    type="button"
                    onClick={() => setSentido("Ingreso")}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                      sentido === "Ingreso"
                        ? "bg-[#1c1d22] text-white border-[#2b2d35] shadow-xs"
                        : "bg-white/70 hover:bg-white text-gray-700 hover:text-black border-gray-300"
                    }`}
                  >
                    <ArrowDownLeft
                      className={`w-3.5 h-3.5 stroke-[2.5] ${
                        sentido === "Ingreso" ? "text-[#22c55e]" : "text-gray-500"
                      }`}
                    />
                    <span>Ingreso</span>
                  </button>

                  {/* Egreso */}
                  <button
                    type="button"
                    onClick={() => setSentido("Egreso")}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                      sentido === "Egreso"
                        ? "bg-[#1c1d22] text-white border-[#2b2d35] shadow-xs"
                        : "bg-white/70 hover:bg-white text-gray-700 hover:text-black border-gray-300"
                    }`}
                  >
                    <ArrowUpRight
                      className={`w-3.5 h-3.5 stroke-[2.5] ${
                        sentido === "Egreso" ? "text-[#ef4444]" : "text-gray-500"
                      }`}
                    />
                    <span>Egreso</span>
                  </button>
                </div>
              </div>

              {/* Row 3: Conductor & Vehículo */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">Conductor</label>
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={conductor}
                    onChange={(e) => {
                      setConductor(e.target.value.toUpperCase());
                      if (errorField === "conductor") {
                        setErrorField(null);
                        setModalError(null);
                      }
                    }}
                    placeholder="ej: miguel añangure"
                    className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                      errorField === "conductor"
                        ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                        : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    }`}
                  />
                </div>
                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">Vehículo</label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={vehiculo}
                    onChange={(e) => {
                      setVehiculo(e.target.value.toUpperCase());
                      if (errorField === "vehiculo") {
                        setErrorField(null);
                        setModalError(null);
                      }
                    }}
                    placeholder="ej: toyota / super duty"
                    className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                      errorField === "vehiculo"
                        ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                        : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    }`}
                  />
                </div>
              </div>

              {/* Row 4: Descripción with [+] button */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <label className="text-xs md:text-sm font-bold text-black block">Descripción</label>
                    <span className="text-[10px] text-gray-600 font-medium">
                      (Categoría actual: <strong className="uppercase">{sentido}</strong>)
                    </span>
                  </div>
                  {descripcion && (
                    <button
                      type="button"
                      onClick={() => {
                        setDescripcion("");
                        if (errorField === "descripcion") {
                          setErrorField(null);
                          setModalError(null);
                        }
                      }}
                      className="px-2.5 py-1 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                      title="Borrar descripción seleccionada"
                    >
                      <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                      <span>Borrar</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      required
                      list="descripciones-materiales-list"
                      value={descripcion}
                      onChange={(e) => {
                        setDescripcion(e.target.value.toUpperCase());
                        if (errorField === "descripcion") {
                          setErrorField(null);
                          setModalError(null);
                        }
                      }}
                      placeholder={`seleccione o escriba descripción para ${sentido.toLowerCase()}...`}
                      className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                        errorField === "descripcion"
                          ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                          : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      }`}
                    />
                    <datalist id="descripciones-materiales-list">
                      {filteredDescOptions.map((item) => (
                        <option key={item.id} value={item.texto}>
                          {item.texto} ({item.categoria})
                        </option>
                      ))}
                    </datalist>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDescDbPinModalOpen(true)}
                    className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-yellow-300 border border-gray-400/40 rounded-lg shadow-xs cursor-pointer transition-colors flex items-center justify-center shrink-0"
                    title="Base de Datos - Descripciones"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>

              {/* Row 5: Responsable */}
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Responsable</label>
                <input
                  type="text"
                  autoComplete="off"
                  value={responsable}
                  onChange={(e) => {
                    setResponsable(e.target.value.toUpperCase());
                    if (errorField === "responsable") {
                      setErrorField(null);
                      setModalError(null);
                    }
                  }}
                  placeholder="ej: responsable de recepción / entrega"
                  className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                    errorField === "responsable"
                      ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                      : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  }`}
                />
              </div>

              {/* Row 6: Observación */}
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Observación</label>
                <textarea
                  rows={2}
                  value={observacion}
                  onChange={(e) => setObservacion(e.target.value.toUpperCase())}
                  placeholder="ej: detalles o notas adicionales del movimiento de material"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500 resize-none"
                />
              </div>

              {/* Action Buttons */}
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
                  disabled={!(conductor.trim() && vehiculo.trim() && descripcion.trim() && responsable.trim() && observacion.trim())}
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

      {/* Sub-Modal: Base de Datos de Descripciones */}
      {showDescDbModal && (
        <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-black animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-gray-100">
              <div>
                <h2 className="text-base font-bold text-black uppercase tracking-wide flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-500 stroke-[2.5]" />
                  <span>BASE DE DATOS - DESCRIPCIONES</span>
                </h2>
                <p className="text-xs text-gray-900">
                  Registra y gestiona las descripciones de materiales para el control de ingresos y egresos.
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">

            {/* Add New Description Form */}
            <form onSubmit={handleAddDescItem} className="space-y-3 bg-gray-200 border border-gray-300 p-3.5 rounded-xl">
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Nueva Descripción</label>
                <input
                  type="text"
                  required
                  value={newDescTexto}
                  onChange={(e) => setNewDescTexto(e.target.value.toUpperCase())}
                  placeholder="ej: retiro de chatarra y desechos"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 uppercase placeholder-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Categoría</label>
                <div className="bg-gray-300/50 border border-gray-400/50 rounded-xl p-1 flex gap-1">
                  {(["Ingreso", "Egreso"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNewDescCategoria(cat)}
                      className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-[11px] font-bold transition-all ${
                        newDescCategoria === cat
                          ? "bg-[#1c1d22] text-white shadow-sm"
                          : "text-gray-600 hover:bg-gray-300"
                      }`}
                    >
                      {cat === "Ingreso" && <ArrowDownLeft className={`w-3.5 h-3.5 ${newDescCategoria === cat ? "text-green-400" : "text-gray-500"}`} />}
                      {cat === "Egreso" && <ArrowUpRight className={`w-3.5 h-3.5 ${newDescCategoria === cat ? "text-red-400" : "text-gray-500"}`} />}
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="submit"
                  disabled={!newDescTexto.trim()}
                  className="bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-2xs cursor-pointer transition-colors w-full sm:w-auto justify-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                  <span>Guardar</span>
                </button>
              </div>
            </form>

            {/* Stored Descriptions List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-black uppercase">Descripciones Almacenadas</h4>
                <span className="text-[11px] text-gray-500 font-semibold">{filteredDescDbItems.length} registros</span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-500" />
                <input
                  type="text"
                  value={searchDescTerm}
                  onChange={(e) => setSearchDescTerm(e.target.value)}
                  placeholder="buscar descripción..."
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg pl-9 pr-3.5 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:border-gray-500 placeholder-slate-500"
                />
              </div>

              <div className="max-h-56 overflow-y-auto bg-gray-200 border border-gray-300 rounded-xl divide-y divide-gray-300">
                {filteredDescDbItems.length === 0 ? (
                  <div className="p-4 text-center text-xs text-gray-600">No se encontraron descripciones almacenadas.</div>
                ) : (
                  filteredDescDbItems.map((item) => (
                    <div key={item.id} className="p-2.5 flex items-center justify-between hover:bg-gray-300 transition-colors">
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold uppercase text-black">{item.texto}</div>
                        <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          item.categoria === "Ingreso"
                            ? "bg-[#14281d] text-[#22c55e] border-[#22c55e]/40"
                            : item.categoria === "Egreso"
                            ? "bg-[#30161a] text-[#ef4444] border-[#ef4444]/40"
                            : "bg-[#1c2438] text-[#60a5fa] border-[#60a5fa]/40"
                        }`}>
                          {item.categoria}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDescItem(item.id)}
                        className="p-1.5 bg-[#1c1d22] hover:bg-rose-900 text-red-400 rounded-lg transition-colors cursor-pointer border border-gray-400/40"
                        title="Eliminar descripción"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-300">
              <button
                type="button"
                onClick={() => setShowDescDbModal(false)}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 text-red-500" />
                Cerrar
              </button>
            </div>
            </div>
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

      {/* Database Description Access PIN Modal */}
      <AccessPinModal
        isOpen={isDescDbPinModalOpen}
        onClose={() => setIsDescDbPinModalOpen(false)}
        onSuccess={() => setShowDescDbModal(true)}
        title="Acceso a Base de Datos – Descripciones"
        description="Ingrese la clave de acceso para gestionar la base de datos de descripciones de materiales."
        validPins={[config?.claveBaseDatos || "VALQUIRIA"]}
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

      {/* Modal de Enlace Directo Móvil */}
      {!standaloneFormOnly && isEnlaceModalOpen && (
        <div
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setIsEnlaceModalOpen(false)}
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
                    ENLACE DE REGISTRO DE MATERIALES
                  </h3>
                  <p className="text-[11px] text-gray-700 font-medium">
                    Extensión exclusiva para registro desde teléfonos móviles
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-5 bg-[#cbd5e1]">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-black text-gray-800 uppercase tracking-wider">
                  URL DE EXTENSIÓN DE MATERIALES
                </label>
                <input
                  type="text"
                  readOnly
                  value={enlaceMaterialesUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="w-full bg-white border border-gray-400 rounded-xl px-3.5 py-2.5 font-mono text-xs text-gray-900 font-semibold select-all normal-case focus:outline-none focus:border-black shadow-inner"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(enlaceMaterialesUrl);
                      }
                    } catch {}
                    setCopiedEnlaceSuccess(true);
                    showAppToast({
                      title: "ENLACE COPIADO",
                      message: "Enlace de registro de materiales copiado al portapapeles.",
                      moduleLabel: "GESTIÓN DE MATERIALES",
                      type: "success",
                    });
                    setTimeout(() => setCopiedEnlaceSuccess(false), 2500);
                  }}
                  className="py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md border bg-black hover:bg-gray-800 text-white border-black"
                >
                  {copiedEnlaceSuccess ? (
                    <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
                  ) : (
                    <Copy className="w-4 h-4 text-cyan-400 stroke-[2.5]" />
                  )}
                  <span>Copiar Enlace</span>
                </button>

                <a
                  href={enlaceMaterialesUrl}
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
                onClick={() => setIsEnlaceModalOpen(false)}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white text-xs font-bold transition-all cursor-pointer border border-[#2b2d35] shadow-xs"
              >
                <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
