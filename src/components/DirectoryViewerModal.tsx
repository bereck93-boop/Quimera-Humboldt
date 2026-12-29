import React, { useState, useEffect } from "react";
import { X, User, ZoomIn, BookOpen } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { DirectoryItem } from "../types";
import { ColaboradorFichaModal, FichaCategory } from "./ColaboradorFichaModal";
import { normalizeSearchText } from "../utils/searchUtils";

export interface DirectoryViewerField {
  key: string;
  label: string;
}

interface DirectoryViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  items: DirectoryItem[];
  fields: DirectoryViewerField[];
  allowPhoto?: boolean;
  showFichaButton?: boolean;
  category?: FichaCategory;
  personPhotoMap?: Map<string, string>;
}

export const DirectoryViewerModal: React.FC<DirectoryViewerModalProps> = ({
  isOpen,
  onClose,
  title,
  items,
  fields,
  allowPhoto = false,
  showFichaButton = false,
  category,
  personPhotoMap,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [previewModalImg, setPreviewModalImg] = useState<{
    url: string;
    title: string;
    type: "photo" | "qr";
    subtitle?: string;
  } | null>(null);
  const [viewingColaborador, setViewingColaborador] = useState<DirectoryItem | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSearchTerm("");
      setPreviewModalImg(null);
      setViewingColaborador(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const resolvedCategory: FichaCategory =
    category ||
    (title.toLowerCase().includes("contratista")
      ? "contratistas"
      : title.toLowerCase().includes("extra")
      ? "extras"
      : "colaboradores");

  const filtered = items.filter((it) => {
    const text = Object.values(it).join(" ").toLowerCase();
    const searchLower = searchTerm.toLowerCase().trim();
    if (!searchLower) return true;
    if (text.includes(searchLower)) return true;
    const cleanSearch = searchLower.replace(/[.\-]/g, "");
    if (cleanSearch && text.replace(/[.\-]/g, "").includes(cleanSearch)) return true;
    return false;
  });

  const cleanEntityLabel =
    title.replace(/^dir_/i, "").replace(/es$/i, "").replace(/s$/i, "") || "Registro";

  const totalCols = fields.length + (allowPhoto ? 1 : 0) + 1 + (showFichaButton ? 1 : 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-black"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Read-only table view */}
        <div className="p-6 overflow-y-auto space-y-3 flex-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-black uppercase">
                REGISTROS GUARDADOS ({items.length})
              </span>
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="buscar en la base de datos..."
              className="bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-1.5 text-xs text-slate-800 font-semibold w-full sm:w-72 focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 placeholder-slate-500"
            />
          </div>

          <div className="border border-gray-300 rounded-xl overflow-hidden max-h-[60vh] overflow-y-auto bg-gray-200">
            <table className="w-full text-left text-xs text-black">
              <thead className="bg-gray-300 text-black uppercase text-[11px] font-semibold tracking-wider sticky top-0 border-b border-gray-300">
                <tr>
                  {allowPhoto && (
                    <th className="px-3 py-2.5 w-14 text-center">Foto</th>
                  )}
                  {fields.map((f) => (
                    <th key={f.key} className="px-3 py-2.5">
                      {f.label}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-center">QR</th>
                  {showFichaButton && (
                    <th className="px-3 py-2.5 text-right">Acción</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={totalCols} className="px-4 py-8 text-center text-gray-900">
                      No hay registros en la base de datos.
                    </td>
                  </tr>
                ) : (
                  filtered.map((it) => {
                    const displayPhoto =
                      it.fotoUrl ||
                      (it.nombre
                        ? personPhotoMap?.get(normalizeSearchText(it.nombre).replace(/\s+/g, " "))
                        : undefined);

                    return (
                      <tr key={it.id} className="hover:bg-gray-300 transition-colors">
                        {allowPhoto && (
                          <td className="px-3 py-2 text-center">
                            {displayPhoto ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewModalImg({
                                    url: displayPhoto,
                                    title: it.nombre,
                                    type: "photo",
                                    subtitle: `Fotografía de ${cleanEntityLabel}`,
                                  })
                                }
                                className="relative group inline-block focus:outline-none cursor-pointer"
                                title="Ver fotografía ampliada"
                              >
                                <img
                                  src={displayPhoto}
                                  alt={it.nombre}
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-full object-cover border border-blue-300 group-hover:ring-2 group-hover:ring-blue-500 transition-all"
                                />
                                <div className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white">
                                  <ZoomIn className="w-3 h-3" />
                                </div>
                              </button>
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-gray-100 border border-gray-300 flex items-center justify-center text-black mx-auto">
                                <User className="w-4 h-4" />
                              </div>
                            )}
                          </td>
                        )}
                        {fields.map((f) => (
                          <td key={f.key} className="px-3 py-2.5 font-medium text-black">
                            <span>{(it as Record<string, any>)[f.key] || "-"}</span>
                          </td>
                        ))}
                        <td className="px-3 py-2.5 text-center">
                          <div className="flex justify-center">
                            <button
                              type="button"
                              onClick={() => {
                                const svgEl = document.querySelector(`#viewer-qr-${it.id}`);
                                if (!svgEl) return;
                                setPreviewModalImg({
                                  url: `data:image/svg+xml;base64,${btoa(new XMLSerializer().serializeToString(svgEl))}`,
                                  title: `QR: ${it.nombre}`,
                                  type: "qr",
                                  subtitle: `Código QR de ${cleanEntityLabel}`,
                                });
                              }}
                              className="focus:outline-none cursor-pointer hover:ring-2 hover:ring-blue-500 rounded p-0.5 transition-all bg-gray-100 border border-gray-200"
                              title="Ver QR ampliado"
                            >
                              <QRCodeSVG
                                id={`viewer-qr-${it.id}`}
                                value={it.id || "unknown"}
                                size={40}
                                level="M"
                                bgColor="#ffffff"
                                fgColor="#000000"
                              />
                            </button>
                          </div>
                        </td>
                        {showFichaButton && (
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setViewingColaborador(
                                    displayPhoto && !it.fotoUrl
                                      ? { ...it, fotoUrl: displayPhoto }
                                      : it
                                  )
                                }
                                className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                title="Ficha informativa"
                              >
                                <BookOpen className="w-4 h-4 text-white" />
                              </button>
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

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-300 flex items-center justify-end bg-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-lg text-xs font-semibold cursor-pointer border border-gray-300 transition-colors"
          >
            <X className="w-3.5 h-3.5 text-red-500" />
            Cerrar
          </button>
        </div>
      </div>

      {/* Image Lightbox Modal */}
      {previewModalImg && (
        <div
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewModalImg(null)}
        >
          <div
            className="bg-gray-100 border border-gray-300 rounded-2xl p-5 max-w-lg w-full flex flex-col items-center shadow-2xl space-y-3 text-black"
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
              className={`w-full max-h-[65vh] rounded-xl border border-gray-300 shadow-md object-contain bg-white ${
                previewModalImg.type === "qr" ? "p-2" : ""
              }`}
            />
            <p className="text-[11px] text-gray-900 text-center font-mono">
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

      {/* Ficha Informativa (solo lectura) */}
      {showFichaButton && (
        <ColaboradorFichaModal
          isOpen={!!viewingColaborador}
          onClose={() => setViewingColaborador(null)}
          colaborador={viewingColaborador}
          category={resolvedCategory}
        />
      )}
    </div>
  );
};
