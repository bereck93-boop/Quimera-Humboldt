import React, { useState } from "react";
import { Zap, Power, PowerOff, AlertTriangle, X, Trash2, Edit2, MoreHorizontal, Plus, Check, Calendar, Download, Link2, Smartphone, Copy, ExternalLink } from "lucide-react";
import { formatMonthSpanish, matchDateFilter, formatDateTime } from "../utils/dateUtils";
import { exportToExcel } from "../utils/exportUtils";
import { PlantaElectricaRecord, MasterConfig } from "../types";
import { SectionHeader } from "./SectionHeader";
import { DeletePinModal } from "./DeletePinModal";
import { showAppToast } from "./SuccessToast";

interface PlantaElectricaViewProps {
  records: PlantaElectricaRecord[];
  config?: MasterConfig;
  selectedMonth: string;
  onAddRecord: (rec: Omit<PlantaElectricaRecord, "id">) => Promise<void>;
  onUpdateRecord: (id: string, updates: Partial<PlantaElectricaRecord>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onDeleteAll: () => void;
  onOpenAI: () => void;
  onOpenDateSettings: () => void;
  standaloneFormOnly?: boolean;
}

export const PlantaElectricaView: React.FC<PlantaElectricaViewProps> = ({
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
  const [editingRecord, setEditingRecord] = useState<PlantaElectricaRecord | null>(null);
  const [pendingEditRecord, setPendingEditRecord] = useState<PlantaElectricaRecord | null>(null);
  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [isEnlaceModalOpen, setIsEnlaceModalOpen] = useState(false);
  const [copiedEnlaceSuccess, setCopiedEnlaceSuccess] = useState(false);

  const enlacePlantaUrl =
    typeof window !== "undefined" ? `${window.location.origin}/?vista=planta-registro` : "";

  const handleConfirmDownload = async () => {
    const baseList = filteredList.length > 0 ? filteredList : records;
    const listToExport = baseList.map((rec) => ({
      "Fecha y Hora": rec.fechaHora || "-",
      "Tipo": rec.tipo || "-",
      "Resp. Seguridad": rec.respSeguridad || "-",
      "Resp. Ingeniería": rec.respIngenieria || "-",
      "Observación": rec.observacion || "-",
    }));
    setIsDownloadModalOpen(false);
    await exportToExcel(listToExport, "Planta_Electrica", "Planta Eléctrica");
  };

  // Form states
  const [tipo, setTipo] = useState<
    "Encendido de Planta Eléctrica" | "Apagado de Planta Eléctrica" | "Flickeo"
  >("Encendido de Planta Eléctrica");
  const [respSeguridad, setRespSeguridad] = useState("");
  const [respIngenieria, setRespIngenieria] = useState("");
  const [observacion, setObservacion] = useState("");

  const monthFilteredRecords = React.useMemo(() => {
    if (selectedMonth === "all") return records;
    return records.filter((r) => matchDateFilter(r.fechaHora, selectedMonth));
  }, [records, selectedMonth]);

  const filteredList = monthFilteredRecords.filter((r) => {
    const term = searchTerm.toLowerCase();
    return (
      (r.tipo || "").toLowerCase().includes(term) ||
      (r.respSeguridad || "").toLowerCase().includes(term) ||
      (r.respIngenieria || "").toLowerCase().includes(term) ||
      (r.observacion || "").toLowerCase().includes(term) ||
      (r.fechaHora || "").toLowerCase().includes(term)
    );
  });

  // KPI Calculations exact from image 6: TOTAL ENCENDIDO (green), TOTAL APAGADO (red), TOTAL FLICKEO (yellow) — dynamic with search & calendar
  const totalEncendido = filteredList.filter(
    (r) => r.tipo === "Encendido de Planta Eléctrica"
  ).length;
  const totalApagado = filteredList.filter(
    (r) => r.tipo === "Apagado de Planta Eléctrica"
  ).length;
  const totalFlickeo = filteredList.filter((r) => r.tipo === "Flickeo").length;

  const closeModal = () => {
    setShowModal(false);
    setEditingRecord(null);
    setTipo("Encendido de Planta Eléctrica");
    setRespSeguridad("");
    setRespIngenieria("");
    setObservacion("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date();
    const formattedDate = formatDateTime();

    const currentEditing = editingRecord;
    closeModal();

    if (currentEditing && currentEditing.id) {
      await onUpdateRecord(currentEditing.id, {
        tipo,
        respSeguridad: respSeguridad.toUpperCase(),
        respIngenieria: respIngenieria.toUpperCase() || "N/A",
        observacion: observacion.toUpperCase() || "SIN NOVEDAD",
      });
      showAppToast({
        title: "Registro actualizado",
        detail: `${tipo} • ${respSeguridad}`,
        moduleLabel: "PLANTA ELÉCTRICA",
        type: "success",
      });
    } else {
      await onAddRecord({
        tipo,
        respSeguridad: respSeguridad.toUpperCase(),
        respIngenieria: respIngenieria.toUpperCase() || "N/A",
        observacion: observacion.toUpperCase() || "SIN NOVEDAD",
        fechaHora: formattedDate,
        timestamp: Date.now(),
      });
      showAppToast({
        title: "Registro completado",
        detail: `${tipo} • ${respSeguridad}`,
        moduleLabel: "PLANTA ELÉCTRICA",
        type: "success",
      });
    }
  };

  const openEdit = (rec: PlantaElectricaRecord) => {
    setPendingEditRecord(rec);
  };

  const executeOpenEdit = (rec: PlantaElectricaRecord) => {
    setEditingRecord(rec);
    setTipo(rec.tipo);
    setRespSeguridad(rec.respSeguridad);
    setRespIngenieria(rec.respIngenieria);
    setObservacion(rec.observacion);
    setShowModal(true);
  };

  if (standaloneFormOnly) {
    return (
      <div className="w-full flex justify-center py-2 animate-in fade-in duration-200">
        <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-black">
          <div className="flex items-center justify-between border-b border-gray-300 pb-3">
            <h3 className="text-sm font-bold text-black uppercase">
              REGISTRO DE PLANTA ELECTRICA
            </h3>
          </div>

          <form onSubmit={handleSave} autoComplete="off" className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs md:text-sm font-bold text-black block mb-1">Tipo de Evento</label>
              <div className="bg-gray-300/50 border border-gray-400/50 rounded-xl p-1 grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => setTipo("Encendido de Planta Eléctrica")}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2.5 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all cursor-pointer ${
                    tipo === "Encendido de Planta Eléctrica"
                      ? "bg-[#1c1d22] text-white shadow-sm"
                      : "text-gray-600 hover:bg-gray-300"
                  }`}
                >
                  <Power className={`w-3.5 h-3.5 ${tipo === "Encendido de Planta Eléctrica" ? "text-green-400" : "text-gray-500"}`} />
                  <span className="text-center">Encendido</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTipo("Apagado de Planta Eléctrica")}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2.5 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all cursor-pointer ${
                    tipo === "Apagado de Planta Eléctrica"
                      ? "bg-[#1c1d22] text-white shadow-sm"
                      : "text-gray-600 hover:bg-gray-300"
                  }`}
                >
                  <PowerOff className={`w-3.5 h-3.5 ${tipo === "Apagado de Planta Eléctrica" ? "text-red-400" : "text-gray-500"}`} />
                  <span className="text-center">Apagado</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTipo("Flickeo")}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2.5 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all cursor-pointer ${
                    tipo === "Flickeo"
                      ? "bg-[#1c1d22] text-white shadow-sm"
                      : "text-gray-600 hover:bg-gray-300"
                  }`}
                >
                  <AlertTriangle className={`w-3.5 h-3.5 ${tipo === "Flickeo" ? "text-yellow-400" : "text-gray-500"}`} />
                  <span className="text-center">Flickeo</span>
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs md:text-sm font-bold text-black block mb-1">Responsable de Seguridad</label>
              <input
                type="text"
                required
                autoComplete="off"
                value={respSeguridad}
                onChange={(e) => setRespSeguridad(e.target.value.toUpperCase())}
                placeholder="ej: nombre del responsable"
                className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
              />
            </div>

            <div>
              <label className="text-xs md:text-sm font-bold text-black block mb-1">Responsable de Ingeniería</label>
              <input
                type="text"
                autoComplete="off"
                value={respIngenieria}
                onChange={(e) => setRespIngenieria(e.target.value.toUpperCase())}
                placeholder="ej: maikel perez o n/a"
                className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
              />
            </div>

            <div>
              <label className="text-xs md:text-sm font-bold text-black block mb-1">Observación</label>
              <input
                type="text"
                autoComplete="off"
                value={observacion}
                onChange={(e) => setObservacion(e.target.value)}
                placeholder="ej: sin novedad"
                className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 placeholder-slate-500"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-300">
              <button
                type="button"
                onClick={closeModal}
                disabled={!(respSeguridad.trim() || respIngenieria.trim() || observacion.trim() || tipo !== "Encendido de Planta Eléctrica")}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
              >
                <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                <span>Limpiar</span>
              </button>
              <button
                type="submit"
                disabled={!(respSeguridad.trim() && respIngenieria.trim() && observacion.trim())}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
              >
                <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                <span>Guardar</span>
              </button>
            </div>
          </form>
        </div>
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
            <Zap className="w-6 h-6 text-black" />
          </div>
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">PLANTA ELECTRICA</h1>
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Zap className="w-6 h-6 text-black" />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* TOTAL ENCENDIDO */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL ENCENDIDO</span>
            <Power className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">{totalEncendido}</div>
        </div>

        {/* TOTAL APAGADO */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL APAGADO</span>
            <PowerOff className="w-5 h-5 text-rose-500" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">{totalApagado}</div>
        </div>

        {/* TOTAL FLICKEO */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL FLICKEO</span>
            <AlertTriangle className="w-5 h-5 text-amber-400" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">{totalFlickeo}</div>
        </div>
      </div>

      {/* Main card */}
      <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 md:p-8 shadow-xs">
        <SectionHeader
          title="REGISTRO DE HISTORIAL"
          subtitle="Busca y visualiza todos los registros."
          records={filteredList}
          fileName="Planta_Electrica"
          onEnlace={!standaloneFormOnly ? () => setIsEnlaceModalOpen(true) : undefined}
          onNew={() => {
            closeModal();
            setShowModal(true);
          }}
          onDeleteAll={onDeleteAll}
          onDownload={() => setIsDownloadModalOpen(true)}
          isDeleteDisabled={records.length === 0}
          isDownloadDisabled={filteredList.length === 0}
          onOpenAI={onOpenAI}
        />

        {/* Search */}
        <div className="mb-5">
          <input
            type="text"
            id="input-search-planta"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="buscar por fecha, tipo, responsable u observación..."
            className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-3 text-xs md:text-sm focus:outline-none focus:border-gray-400 placeholder-slate-500 font-semibold"
          />
        </div>

        {/* Table */}
        <div className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm">
          <table className="w-full text-left text-xs md:text-sm">
            <thead className="text-black border-b-2 border-gray-900 text-xs md:text-sm font-black">
              <tr>
                <th className="py-3.5 px-4">Fecha y Hora</th>
                <th className="py-3.5 px-4">Tipo</th>
                <th className="py-3.5 px-4">Resp. Seguridad</th>
                <th className="py-3.5 px-4">Resp. Ingeniería</th>
                <th className="py-3.5 px-4">Observación</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-400/60 text-black font-medium">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-gray-900 font-medium">
                    No se han registrado eventos de planta eléctrica.
                  </td>
                </tr>
              ) : (
                filteredList.map((rec) => (
                  <tr key={rec.id} className="hover:bg-gray-300 transition-colors">
                    <td className="py-4 px-4 text-gray-900 font-mono text-xs md:text-sm">{rec.fechaHora}</td>
                    <td className="py-4 px-4">
                      {rec.tipo === "Encendido de Planta Eléctrica" && (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#052e16] text-emerald-300 border border-emerald-700 text-xs font-semibold">
                          <Zap className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Encendido de Planta Eléctrica</span>
                        </span>
                      )}
                      {rec.tipo === "Apagado de Planta Eléctrica" && (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#450a0a] text-red-300 border border-red-800 text-xs font-semibold">
                          <PowerOff className="w-3.5 h-3.5 text-red-600" />
                          <span>Apagado de Planta Eléctrica</span>
                        </span>
                      )}
                      {rec.tipo === "Flickeo" && (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#451a03] text-amber-300 border border-amber-800 text-xs font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                          <span>Flickeo</span>
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4 font-bold uppercase text-black tracking-wide text-xs md:text-sm">
                      {rec.respSeguridad}
                    </td>
                    <td className="py-4 px-4 uppercase text-black font-medium">
                      {rec.respIngenieria}
                    </td>
                    <td className="py-4 px-4 text-gray-900 text-xs">{rec.observacion}</td>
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

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 text-black">
            <div className="flex items-center justify-between border-b border-gray-300 pb-3">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-bold text-black uppercase">
                  {editingRecord ? "EDITAR PLANTA ELECTRICA" : "REGISTRO DE PLANTA ELECTRICA"}
                </h3>
              </div>
            </div>

            <form onSubmit={handleSave} autoComplete="off" className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Tipo de Evento</label>
                <div className="bg-gray-300/50 border border-gray-400/50 rounded-xl p-1 grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => setTipo("Encendido de Planta Eléctrica")}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2.5 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all ${
                      tipo === "Encendido de Planta Eléctrica"
                        ? "bg-[#1c1d22] text-white shadow-sm"
                        : "text-gray-600 hover:bg-gray-300"
                    }`}
                  >
                    <Power className={`w-3.5 h-3.5 ${tipo === "Encendido de Planta Eléctrica" ? "text-green-400" : "text-gray-500"}`} />
                    <span className="text-center">Encendido</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipo("Apagado de Planta Eléctrica")}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2.5 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all ${
                      tipo === "Apagado de Planta Eléctrica"
                        ? "bg-[#1c1d22] text-white shadow-sm"
                        : "text-gray-600 hover:bg-gray-300"
                    }`}
                  >
                    <PowerOff className={`w-3.5 h-3.5 ${tipo === "Apagado de Planta Eléctrica" ? "text-red-400" : "text-gray-500"}`} />
                    <span className="text-center">Apagado</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipo("Flickeo")}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2.5 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all ${
                      tipo === "Flickeo"
                        ? "bg-[#1c1d22] text-white shadow-sm"
                        : "text-gray-600 hover:bg-gray-300"
                    }`}
                  >
                    <AlertTriangle className={`w-3.5 h-3.5 ${tipo === "Flickeo" ? "text-yellow-400" : "text-gray-500"}`} />
                    <span className="text-center">Flickeo</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Responsable de Seguridad</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={respSeguridad}
                  onChange={(e) => setRespSeguridad(e.target.value.toUpperCase())}
                  placeholder="ej: nombre del responsable"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
                />
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Responsable de Ingeniería</label>
                <input
                  type="text"
                  autoComplete="off"
                  value={respIngenieria}
                  onChange={(e) => setRespIngenieria(e.target.value.toUpperCase())}
                  placeholder="ej: maikel perez o n/a"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
                />
              </div>

              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Observación</label>
                <input
                  type="text"
                  autoComplete="off"
                  value={observacion}
                  onChange={(e) => setObservacion(e.target.value)}
                  placeholder="ej: sin novedad"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 placeholder-slate-500"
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
                  disabled={!(respSeguridad.trim() && respIngenieria.trim() && observacion.trim())}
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
                    ENLACE DE REGISTRO DE PLANTA ELÉCTRICA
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
                  URL DE EXTENSIÓN DE PLANTA ELÉCTRICA
                </label>
                <input
                  type="text"
                  readOnly
                  value={enlacePlantaUrl}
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
                        await navigator.clipboard.writeText(enlacePlantaUrl);
                      }
                    } catch {}
                    setCopiedEnlaceSuccess(true);
                    showAppToast({
                      title: "ENLACE COPIADO",
                      message: "Enlace de registro de planta eléctrica copiado al portapapeles.",
                      moduleLabel: "PLANTA ELÉCTRICA",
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
                  href={enlacePlantaUrl}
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
