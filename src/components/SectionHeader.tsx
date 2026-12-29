import React, { useState } from "react";
import { Plus, Trash2, Download, Cloud, Loader2, Sparkles, Check, Link2 } from "lucide-react";
import { exportToExcel, uploadExcelToGoogleDrive } from "../utils/exportUtils";

interface SectionHeaderProps {
  title: string;
  subtitle: string;
  records: any[];
  fileName: string;
  onNew?: () => void;
  onDeleteAll: () => void;
  onDownload?: () => void;
  onOpenAI?: () => void;
  onEnlace?: () => void;
  newButtonText?: string;
  hideNewButton?: boolean;
  hideDeleteButton?: boolean;
  hideDownloadButton?: boolean;
  isDeleteDisabled?: boolean;
  isDownloadDisabled?: boolean;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  records,
  fileName,
  onNew,
  onDeleteAll,
  onDownload,
  onOpenAI,
  onEnlace,
  newButtonText,
  hideNewButton = false,
  hideDeleteButton = false,
  hideDownloadButton = false,
  isDeleteDisabled,
  isDownloadDisabled,
}) => {
  const hasRecords = Boolean(records && records.length > 0);
  const deleteDisabled = isDeleteDisabled !== undefined ? isDeleteDisabled : !hasRecords;
  const downloadDisabled = isDownloadDisabled !== undefined ? isDownloadDisabled : !hasRecords;

  const handleDownload = () => {
    if (downloadDisabled) return;
    if (onDownload) {
      onDownload();
    } else {
      exportToExcel(records, fileName, title);
    }
  };

  const handleDeleteAll = () => {
    if (deleteDisabled) return;
    onDeleteAll();
  };

  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 select-none">
      <div>
        <h2 className="text-xl md:text-2xl font-black tracking-tight text-black">{title}</h2>
        <p className="text-xs md:text-sm text-gray-900 font-medium mt-0.5">{subtitle}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {onEnlace && (
          <button
            type="button"
            id="btn-section-enlace"
            onClick={onEnlace}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] hover:border-cyan-500/60 text-xs md:text-sm font-bold transition-all shadow-sm cursor-pointer group"
            title="Obtener enlace directo del formulario para dispositivos móviles"
          >
            <Link2 className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform stroke-[2.5]" />
            <span>Enlace</span>
          </button>
        )}

        {!hideNewButton && onNew && (
          <button
            id="btn-section-new"
            onClick={onNew}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-xs md:text-sm font-bold transition-all shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4 text-yellow-300 stroke-[2.5]" />
            <span>{newButtonText || "Nuevo"}</span>
          </button>
        )}

        {!hideDeleteButton && (
          <button
            id="btn-section-delete-all"
            onClick={handleDeleteAll}
            disabled={deleteDisabled}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs md:text-sm font-bold border bg-[#1c1d22] hover:bg-[#252830] text-white border-[#2b2d35] cursor-pointer shadow-sm disabled:opacity-40 disabled:pointer-events-none transition-all"
            title={deleteDisabled ? "No hay datos para borrar" : "Borrar datos"}
          >
            <Trash2 className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Borrar Datos</span>
          </button>
        )}

        {!hideDownloadButton && (
          <button
            id="btn-section-download-excel"
            onClick={handleDownload}
            disabled={downloadDisabled}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs md:text-sm font-bold border bg-[#1c1d22] hover:bg-[#252830] text-white border-[#2b2d35] cursor-pointer shadow-sm disabled:opacity-40 disabled:pointer-events-none transition-all"
            title={downloadDisabled ? "No hay datos para descargar" : "Descargar archivo Excel (.xlsx)"}
          >
            <Download className="w-4 h-4 text-orange-500 stroke-[2.5]" />
            <span>Descargar Datos</span>
          </button>
        )}
      </div>
    </div>
  );
};
