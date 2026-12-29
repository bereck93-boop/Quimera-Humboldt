import React, { useState } from "react";
import {
  Archive,
  Search,
  Download,
  RefreshCcw,
  Trash2,
  X,
  User,
  Building2,
  PlusCircle,
  CreditCard,
  Radio,
  Lock,
  BookOpen,
  ZoomIn,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  DirectoryItem,
} from "../types";
import { matchesSearchTerm } from "../utils/searchUtils";
import { exportToExcel } from "../utils/exportUtils";
import { ColaboradorFichaModal } from "./ColaboradorFichaModal";

interface ResidualViewProps {
  dirColaboradores: DirectoryItem[];
  dirContratistas: DirectoryItem[];
  dirExtras: DirectoryItem[];
  dirVirdCard: DirectoryItem[];
  dirRadios: DirectoryItem[];
  dirCandados: DirectoryItem[];
  onRestore: (colName: string, id: string) => Promise<void>;
  onPermanentDelete: (colName: string, id: string) => Promise<void>;
  onClose: () => void;
}

type ResidualCategory = 'dir_colaboradores' | 'dir_contratistas' | 'dir_extras' | 'dir_virdcard' | 'dir_radios' | 'dir_candados';

interface ColumnConfig {
  key: keyof DirectoryItem;
  label: string;
  isMono?: boolean;
}

interface CategoryConfig {
  hasPhoto: boolean;
  columns: ColumnConfig[];
}

const CATEGORY_CONFIGS: Record<ResidualCategory, CategoryConfig> = {
  dir_colaboradores: {
    hasPhoto: true,
    columns: [
      { key: "nombre", label: "Nombre y Apellido" },
      { key: "cedula", label: "Cédula de Identidad", isMono: true },
      { key: "cargo", label: "Cargo" },
      { key: "departamento", label: "Departamento" },
      { key: "telefono", label: "Número de Teléfono", isMono: true },
      { key: "fechaIngreso", label: "Fecha de Ingreso a la Organización", isMono: true },
    ],
  },
  dir_contratistas: {
    hasPhoto: true,
    columns: [
      { key: "nombre", label: "Nombre y Apellido" },
      { key: "cedula", label: "Cédula de Identidad", isMono: true },
      { key: "empresa", label: "Empresa" },
      { key: "observacion", label: "Observación" },
    ],
  },
  dir_extras: {
    hasPhoto: true,
    columns: [
      { key: "nombre", label: "Nombre y Apellido" },
      { key: "cedula", label: "Cédula de Identidad", isMono: true },
      { key: "dependencia", label: "Dependencia" },
      { key: "observacion", label: "Observación" },
    ],
  },
  dir_virdcard: {
    hasPhoto: false,
    columns: [
      { key: "codigo", label: "Código Tarjeta", isMono: true },
      { key: "nombre", label: "Nombre y Apellido" },
      { key: "departamento", label: "Departamento" },
    ],
  },
  dir_radios: {
    hasPhoto: false,
    columns: [
      { key: "serialRadio", label: "Serial", isMono: true },
      { key: "numeroRadio", label: "Número Radio", isMono: true },
      { key: "nombre", label: "Nombre y Apellido" },
      { key: "departamento", label: "Departamento" },
      { key: "observacion", label: "Observación" },
    ],
  },
  dir_candados: {
    hasPhoto: false,
    columns: [
      { key: "numCandado", label: "N° Candado", isMono: true },
      { key: "nombre", label: "Nombre y Apellido" },
      { key: "departamento", label: "Departamento" },
      { key: "clave", label: "Clave", isMono: true },
      { key: "observacion", label: "Observación" },
    ],
  },
};

export const ResidualView: React.FC<ResidualViewProps> = ({
  dirColaboradores,
  dirContratistas,
  dirExtras,
  dirVirdCard,
  dirRadios,
  dirCandados,
  onRestore,
  onPermanentDelete,
  onClose,
}) => {
  const [activeCategory, setActiveCategory] = useState<ResidualCategory>("dir_colaboradores");
  const [searchTerm, setSearchTerm] = useState("");
  const [viewingColaborador, setViewingColaborador] = useState<DirectoryItem | null>(null);
  const [previewModalImg, setPreviewModalImg] = useState<{
    url: string;
    title: string;
    type: "photo" | "qr";
    subtitle?: string;
  } | null>(null);

  const categories: { id: ResidualCategory; label: string; icon: any }[] = [
    { id: "dir_colaboradores", label: "Colaboradores", icon: User },
    { id: "dir_contratistas", label: "Contratistas", icon: Building2 },
    { id: "dir_extras", label: "Extras", icon: PlusCircle },
    { id: "dir_virdcard", label: "Vird Card", icon: CreditCard },
    { id: "dir_radios", label: "Radios", icon: Radio },
    { id: "dir_candados", label: "Candados", icon: Lock },
  ];

  const getActiveList = () => {
    switch (activeCategory) {
      case "dir_colaboradores": return dirColaboradores;
      case "dir_contratistas": return dirContratistas;
      case "dir_extras": return dirExtras;
      case "dir_virdcard": return dirVirdCard;
      case "dir_radios": return dirRadios;
      case "dir_candados": return dirCandados;
      default: return [];
    }
  };

  const filteredList = getActiveList().filter((r) => matchesSearchTerm(r, searchTerm));
  const currentConfig = CATEGORY_CONFIGS[activeCategory];
  const activeLabel = categories.find(c => c.id === activeCategory)?.label || "Residual";

  const handleDownload = async () => {
    const activeItems = getActiveList();
    const dataToExport = activeItems.map((item) => {
      const row: Record<string, any> = {};
      currentConfig.columns.forEach((col) => {
        const val = item[col.key];
        row[col.label] = val !== undefined && val !== null && String(val).trim() !== "" ? String(val) : "-";
      });
      if (currentConfig.hasPhoto && item.fotoUrl) {
        row.fotoUrl = item.fotoUrl;
      }
      return row;
    });
    await exportToExcel(dataToExport, `Residual_${activeLabel}`, activeLabel);
  };

  return (
    <div 
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4 md:p-6 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        id="modal-residual-base"
        className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-[95vw] xl:max-w-7xl max-h-[92vh] h-full flex flex-col shadow-2xl overflow-hidden text-black animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-gray-100 shrink-0">
          <div>
            <h2 className="text-base font-bold text-black uppercase tracking-wide flex items-center gap-2">
              <Archive className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
              <span>BASE DE DATOS - RESIDUAL</span>
            </h2>
            <p className="text-xs text-gray-900">
              Visualiza y gestiona el historial residual e información archivada del sistema.
            </p>
          </div>
        </div>

        <div className="flex-1 flex overflow-hidden">
          {/* Sidebar */}
          <aside className="w-48 md:w-52 border-r border-gray-200 bg-gray-50/80 p-3 space-y-5 shrink-0 flex flex-col justify-between overflow-y-auto">
            <div>
              <span className="text-sm font-black text-black uppercase tracking-wider block mb-3 px-2 text-center border-b-2 border-gray-300 pb-2">Categorías</span>
              <nav className="space-y-1">
                {categories.map((cat) => {
                  const Icon = cat.icon;
                  const isActive = activeCategory === cat.id;
                  const count = (cat.id === 'dir_colaboradores' ? dirColaboradores :
                                cat.id === 'dir_contratistas' ? dirContratistas :
                                cat.id === 'dir_extras' ? dirExtras :
                                cat.id === 'dir_virdcard' ? dirVirdCard :
                                cat.id === 'dir_radios' ? dirRadios : dirCandados).length;

                  return (
                    <button
                      key={cat.id}
                      onClick={() => setActiveCategory(cat.id)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-all cursor-pointer ${
                        isActive 
                        ? "bg-[#1c1d22] text-white shadow-lg shadow-black/10" 
                        : "text-gray-800 hover:bg-white hover:shadow-sm"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-gray-800"}`} />
                        <span className="text-xs md:text-sm font-bold">{cat.label}</span>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isActive ? "bg-white/20 text-white" : "bg-gray-300 text-gray-800 border border-gray-400/30"
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>

          {/* Content Area */}
          <main className="flex-1 flex flex-col min-w-0 bg-white">
            {/* Search and Actions */}
            <div className="p-4 md:p-5 border-b border-gray-100 flex items-center gap-4 shrink-0">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-gray-800" />
                <input
                  type="text"
                  placeholder={`Buscar en archivo residual de ${activeLabel.toLowerCase()}...`}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value.toUpperCase())}
                  className="w-full pl-11 pr-4 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-gray-300 transition-all font-semibold text-slate-800 placeholder-slate-500"
                />
              </div>
              <button 
                onClick={handleDownload}
                className="flex items-center gap-2 px-4 py-2.5 bg-[#1c1d22] hover:bg-[#252830] text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50 shrink-0"
                disabled={getActiveList().length === 0}
              >
                <Download className="w-4 h-4 text-orange-500 stroke-[2.5]" />
                <span>Descargar {activeLabel}</span>
              </button>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto p-4 md:p-5">
              <div className="border border-gray-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-left">
                    <thead className="bg-gray-100 border-b border-gray-200">
                      <tr>
                        {currentConfig.hasPhoto && (
                          <th className="px-2.5 lg:px-3 py-3 text-[10px] font-black text-gray-800 uppercase tracking-wider text-center w-12">
                            Foto
                          </th>
                        )}
                        {currentConfig.columns.map((col) => (
                          <th key={col.key} className="px-2.5 lg:px-3 py-3 text-[10px] font-black text-gray-800 uppercase tracking-wider">
                            {col.label}
                          </th>
                        ))}
                        <th className="px-2.5 lg:px-3 py-3 text-center text-[10px] font-black text-gray-800 uppercase tracking-wider w-14 whitespace-nowrap">
                          QR
                        </th>
                        <th className="px-2.5 lg:px-3 py-3 text-right text-[10px] font-black text-gray-800 uppercase tracking-wider whitespace-nowrap">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {filteredList.length === 0 ? (
                        <tr>
                          <td 
                            colSpan={currentConfig.columns.length + (currentConfig.hasPhoto ? 1 : 0) + 2} 
                            className="py-20 text-center"
                          >
                            <p className="text-sm font-bold text-gray-800 italic">
                              No se encontraron registros en el archivo residual de {activeLabel}.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        filteredList.map((rec) => (
                          <tr key={rec.id} className="hover:bg-gray-50/75 transition-colors">
                            {currentConfig.hasPhoto && (
                              <td className="px-2.5 lg:px-3 py-3 text-center">
                                {rec.fotoUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewModalImg({
                                        url: rec.fotoUrl!,
                                        title: rec.nombre || "Registro",
                                        type: "photo",
                                        subtitle: `Fotografía de ${activeLabel}`,
                                      })
                                    }
                                    className="relative group inline-block focus:outline-none cursor-pointer"
                                    title="Ver fotografía ampliada"
                                  >
                                    <img 
                                      src={rec.fotoUrl} 
                                      alt="" 
                                      className="w-9 h-9 rounded-full object-cover border border-gray-200 group-hover:ring-2 group-hover:ring-blue-500 transition-all" 
                                    />
                                    <div className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white">
                                      <ZoomIn className="w-3.5 h-3.5" />
                                    </div>
                                  </button>
                                ) : (
                                  <div className="w-9 h-9 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-600 mx-auto">
                                    <User className="w-4.5 h-4.5" />
                                  </div>
                                )}
                              </td>
                            )}

                            {currentConfig.columns.map((col) => {
                              const val = rec[col.key];
                              return (
                                <td key={col.key} className="px-2.5 lg:px-3 py-3">
                                  <span className={`text-xs block ${
                                    col.isMono 
                                      ? "font-mono font-bold text-gray-700" 
                                      : "font-bold text-gray-900 uppercase"
                                  }`}>
                                    {val || "---"}
                                  </span>
                                </td>
                              );
                            })}

                            <td className="px-2.5 lg:px-3 py-3 text-center whitespace-nowrap">
                              <div className="flex justify-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const qrEl = document.querySelector(`#qr-residual-${rec.id}`);
                                    const qrData = qrEl 
                                      ? `data:image/svg+xml;base64,${btoa(new XMLSerializer().serializeToString(qrEl))}` 
                                      : "";
                                    setPreviewModalImg({
                                      url: qrData,
                                      title: `QR: ${rec.nombre || rec.codigo || rec.numCandado || rec.serialRadio || "Registro"}`,
                                      type: "qr",
                                      subtitle: `Código QR de ${activeLabel}`,
                                    });
                                  }}
                                  className="focus:outline-none cursor-pointer hover:ring-2 hover:ring-blue-500 rounded p-1 transition-all bg-white border border-gray-200"
                                  title="Ver QR ampliado"
                                >
                                  <QRCodeSVG
                                    id={`qr-residual-${rec.id}`}
                                    value={rec.id || "unknown"}
                                    size={28}
                                    level="M"
                                    bgColor="#ffffff"
                                    fgColor="#000000"
                                  />
                                </button>
                              </div>
                            </td>

                            <td className="px-2.5 lg:px-3 py-3 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                {(activeCategory === "dir_colaboradores" ||
                                  activeCategory === "dir_contratistas" ||
                                  activeCategory === "dir_extras") && (
                                  <button
                                    onClick={() => setViewingColaborador(rec)}
                                    className="p-1.5 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-lg transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                    title="Ficha informativa"
                                  >
                                    <BookOpen className="w-4 h-4 text-white" />
                                  </button>
                                )}
                                <button
                                  onClick={() => rec.id && onRestore(activeCategory, rec.id)}
                                  className="p-1.5 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-lg transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                  title="Restaurar a Base de Datos"
                                >
                                  <RefreshCcw className="w-4 h-4 text-emerald-400" />
                                </button>
                                <button
                                  onClick={() => rec.id && onPermanentDelete(activeCategory, rec.id)}
                                  className="p-1.5 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-lg transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                  title="Borrar permanentemente"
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
            </div>
          </main>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-300 flex items-center justify-end bg-gray-100 shrink-0">
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-5 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-lg text-xs font-semibold cursor-pointer border border-gray-300 transition-colors shadow-xs"
          >
            <X className="w-3.5 h-3.5 text-red-500" />
            Cerrar
          </button>
        </div>
      </div>

      {/* Ficha Informativa */}
      <ColaboradorFichaModal
        isOpen={!!viewingColaborador}
        onClose={() => setViewingColaborador(null)}
        colaborador={viewingColaborador}
        category={
          activeCategory === "dir_contratistas"
            ? "contratistas"
            : activeCategory === "dir_extras"
            ? "extras"
            : "colaboradores"
        }
      />

      {/* Preview Modal for Photo / QR */}
      {previewModalImg && (
        <div
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setPreviewModalImg(null)}
        >
          <div
            className="bg-gray-100 border border-gray-300 rounded-2xl p-5 max-w-sm w-full flex flex-col items-center shadow-2xl space-y-3 text-black"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full border-b border-gray-300 pb-2">
              <h4 className="text-xs font-bold text-black uppercase tracking-wide truncate">
                {previewModalImg.title}
              </h4>
            </div>
            <img
              src={previewModalImg.url}
              alt={previewModalImg.title}
              referrerPolicy="no-referrer"
              className={`w-64 h-64 rounded-xl border border-gray-300 shadow-md ${
                previewModalImg.type === "qr" ? "object-contain p-3 bg-white" : "object-cover"
              }`}
            />
            <p className="text-[11px] text-gray-900 text-center font-mono font-medium">
              {previewModalImg.subtitle ||
                (previewModalImg.type === "qr" ? "Código QR" : "Fotografía")}
            </p>
            <div className="w-full flex justify-end pt-2 border-t border-gray-300">
              <button
                type="button"
                onClick={() => setPreviewModalImg(null)}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
