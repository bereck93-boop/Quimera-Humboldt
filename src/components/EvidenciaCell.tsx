import React, { useState } from "react";
import { Camera, FileText, X } from "lucide-react";

export interface EvidenciaPreviewTarget {
  name: string;
  fotoUrl?: string;
  documentoUrl?: string;
  initialTab?: "foto" | "documento";
}

interface EvidenciaCellProps {
  name: string;
  evidenciaFotoUrl?: string;
  evidenciaDocumentoUrl?: string;
  onPreview: (target: EvidenciaPreviewTarget) => void;
}

export const EvidenciaCell: React.FC<EvidenciaCellProps> = ({
  name,
  evidenciaFotoUrl,
  evidenciaDocumentoUrl,
  onPreview,
}) => {
  const hasFoto = Boolean(evidenciaFotoUrl);
  const hasDoc = Boolean(evidenciaDocumentoUrl);

  if (!hasFoto && !hasDoc) {
    return <span className="text-gray-500 font-semibold text-xs">-</span>;
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      {hasFoto && (
        <button
          type="button"
          onClick={() =>
            onPreview({
              name,
              fotoUrl: evidenciaFotoUrl,
              documentoUrl: evidenciaDocumentoUrl,
              initialTab: "foto",
            })
          }
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[10px] font-bold cursor-pointer transition-colors shadow-2xs"
          title="Ver fotografía de evidencia"
        >
          <Camera className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Foto</span>
        </button>
      )}
      {hasDoc && (
        <button
          type="button"
          onClick={() =>
            onPreview({
              name,
              fotoUrl: evidenciaFotoUrl,
              documentoUrl: evidenciaDocumentoUrl,
              initialTab: "documento",
            })
          }
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[10px] font-bold cursor-pointer transition-colors shadow-2xs"
          title="Ver fotografía de documento"
        >
          <FileText className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>Doc</span>
        </button>
      )}
    </div>
  );
};

interface EvidenciaPreviewModalProps {
  target: EvidenciaPreviewTarget | null;
  onClose: () => void;
}

export const EvidenciaPreviewModal: React.FC<EvidenciaPreviewModalProps> = ({
  target,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<"foto" | "documento">(
    target?.initialTab || (target?.fotoUrl ? "foto" : "documento")
  );

  React.useEffect(() => {
    if (!target) return;
    setActiveTab(target.initialTab || (target.fotoUrl ? "foto" : "documento"));
  }, [target]);

  if (!target) return null;

  const hasBoth = Boolean(target.fotoUrl && target.documentoUrl);
  const currentUrl = activeTab === "foto" ? target.fotoUrl : target.documentoUrl;
  const fallbackUrl = currentUrl || target.fotoUrl || target.documentoUrl || "";

  return (
    <div
      className="fixed inset-0 z-70 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-[#18191e] border border-[#2b2d38] rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#2b2d38] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-black uppercase tracking-wide truncate">
              EVIDENCIA • {target.name}
            </h3>
            <p className="text-[11px] text-gray-400">
              {activeTab === "foto" ? "Fotografía de evidencia" : "Fotografía de documento"}
            </p>
          </div>
        </div>

        {hasBoth && (
          <div className="px-5 py-3 border-b border-[#2b2d38] flex gap-2 shrink-0 bg-[#18191e]">
            <button
              type="button"
              onClick={() => setActiveTab("foto")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
                activeTab === "foto"
                  ? "bg-amber-500/20 text-amber-300 border-amber-500/50"
                  : "bg-[#252830] text-gray-300 border-[#3a3f4d] hover:bg-[#2f333f]"
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Fotografía</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("documento")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
                activeTab === "documento"
                  ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/50"
                  : "bg-[#252830] text-gray-300 border-[#3a3f4d] hover:bg-[#2f333f]"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Documento</span>
            </button>
          </div>
        )}

        {/* Image Container */}
        <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-5 flex flex-col items-center bg-black/50">
          {fallbackUrl ? (
            <img
              src={fallbackUrl}
              alt={`${target.name} - ${activeTab}`}
              className="my-auto max-w-full max-h-[calc(92vh-15rem)] object-contain rounded-lg bg-white shadow-xl"
            />
          ) : (
            <span className="my-auto text-xs text-gray-400">Sin imagen disponible.</span>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#2b2d38] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#252830] hover:bg-[#313540] border border-[#3a3f4d] text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Cerrar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
