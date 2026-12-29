import React, { useState } from "react";
import {
  X,
  Check,
  Copy,
  User,
  CreditCard,
  Briefcase,
  Building2,
  Phone,
  Calendar,
  Camera,
  FileText,
} from "lucide-react";
import { DirectoryItem, ColaboradorRecord, ContratistaRecord, ExtraRecord } from "../types";
import { showAppToast } from "./SuccessToast";

export type FichaCategory = "colaboradores" | "contratistas" | "extras";

interface ColaboradorFichaModalProps {
  isOpen: boolean;
  onClose: () => void;
  colaborador: (DirectoryItem | ColaboradorRecord | ContratistaRecord | ExtraRecord | any) | null;
  category?: FichaCategory;
}

// Helper to convert ALL-CAPS strings into clean mixed-case/Title Case
const formatTitleCase = (str: string): string => {
  if (!str) return "";
  const minors = new Set(["de", "del", "la", "el", "los", "las", "y", "en", "para", "a", "e", "o"]);
  const words = str.trim().split(/\s+/);
  return words
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (idx > 0 && minors.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
};

interface FichaFieldRow {
  key: string;
  label: string;
  value: string;
  isMono?: boolean;
  icon: React.ReactNode;
}

export const ColaboradorFichaModal: React.FC<ColaboradorFichaModalProps> = ({
  isOpen,
  onClose,
  colaborador,
  category,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedPhoto, setCopiedPhoto] = useState(false);

  if (!isOpen || !colaborador) return null;

  const resolvedCategory: FichaCategory =
    category ||
    ("empresa" in colaborador && colaborador.empresa !== undefined && !colaborador.cargo
      ? "contratistas"
      : "dependencia" in colaborador && colaborador.dependencia !== undefined && !colaborador.cargo
      ? "extras"
      : "colaboradores");

  const rawNombre = colaborador.nombre || colaborador.nombreApellido || "";
  const nombre = rawNombre ? formatTitleCase(rawNombre) : "Sin nombre";

  const rawCargo = colaborador.cargo || "";
  const cargo = rawCargo ? formatTitleCase(rawCargo) : "No especificado";

  const rawDepartamento = colaborador.departamento || "";
  const departamento = rawDepartamento ? formatTitleCase(rawDepartamento) : "No especificado";

  const rawEmpresa = colaborador.empresa || "";
  const empresa = rawEmpresa ? formatTitleCase(rawEmpresa) : "No especificada";

  const rawDependencia = colaborador.dependencia || "";
  const dependencia = rawDependencia ? formatTitleCase(rawDependencia) : "No especificada";

  const rawObservacion = colaborador.observacion ? colaborador.observacion.toString().trim() : "";

  const telefono = colaborador.telefono ? colaborador.telefono.trim() : "";
  const fechaIngreso = colaborador.fechaIngreso ? colaborador.fechaIngreso.trim() : "";
  const rawCedula = colaborador.cedula ? colaborador.cedula.trim() : "";

  const formatDisplayCedula = (c: string) => {
    if (!c) return "";
    const prefix = c.toUpperCase().startsWith("E") ? "E-" : (c.toUpperCase().startsWith("V") ? "V-" : "");
    const cleanDigits = c.replace(/\D/g, "");
    if (!cleanDigits) return c;
    const formattedDigits = cleanDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return prefix ? `${prefix}${formattedDigits}` : formattedDigits;
  };

  const cedula = formatDisplayCedula(rawCedula);
  const fotoUrl = colaborador.fotoUrl || colaborador.foto || "";

  const fieldRows: FichaFieldRow[] =
    resolvedCategory === "contratistas"
      ? [
          {
            key: "nombre",
            label: "Nombre y Apellido",
            value: nombre,
            icon: <User className="w-5 h-5 stroke-[2.2]" />,
          },
          {
            key: "cedula",
            label: "Cédula de Identidad",
            value: cedula || "No registrada",
            isMono: true,
            icon: <CreditCard className="w-5 h-5 stroke-[2.2]" />,
          },
          {
            key: "empresa",
            label: "Empresa",
            value: empresa,
            icon: <Building2 className="w-5 h-5 stroke-[2.2]" />,
          },
          ...(rawObservacion
            ? [
                {
                  key: "observacion",
                  label: "Observación",
                  value: rawObservacion,
                  icon: <FileText className="w-5 h-5 stroke-[2.2]" />,
                },
              ]
            : []),
        ]
      : resolvedCategory === "extras"
      ? [
          {
            key: "nombre",
            label: "Nombre y Apellido",
            value: nombre,
            icon: <User className="w-5 h-5 stroke-[2.2]" />,
          },
          {
            key: "cedula",
            label: "Cédula de Identidad",
            value: cedula || "No registrada",
            isMono: true,
            icon: <CreditCard className="w-5 h-5 stroke-[2.2]" />,
          },
          {
            key: "dependencia",
            label: "Dependencia",
            value: dependencia,
            icon: <Building2 className="w-5 h-5 stroke-[2.2]" />,
          },
          ...(rawObservacion
            ? [
                {
                  key: "observacion",
                  label: "Observación",
                  value: rawObservacion,
                  icon: <FileText className="w-5 h-5 stroke-[2.2]" />,
                },
              ]
            : []),
        ]
      : [
          {
            key: "nombre",
            label: "Nombre y Apellido",
            value: nombre,
            icon: <User className="w-5 h-5 stroke-[2.2]" />,
          },
          {
            key: "cedula",
            label: "Cédula de Identidad",
            value: cedula || "No registrada",
            isMono: true,
            icon: <CreditCard className="w-5 h-5 stroke-[2.2]" />,
          },
          {
            key: "cargo",
            label: "Cargo",
            value: cargo,
            icon: <Briefcase className="w-5 h-5 stroke-[2.2]" />,
          },
          {
            key: "departamento",
            label: "Departamento",
            value: departamento,
            icon: <Building2 className="w-5 h-5 stroke-[2.2]" />,
          },
          {
            key: "telefono",
            label: "Número de Teléfono",
            value: telefono || "No registrado",
            isMono: true,
            icon: <Phone className="w-5 h-5 stroke-[2.2]" />,
          },
          {
            key: "fechaIngreso",
            label: "Fecha de Ingreso a la Organización",
            value: fechaIngreso || "No registrada",
            isMono: true,
            icon: <Calendar className="w-5 h-5 stroke-[2.2]" />,
          },
        ];

  const convertImageToPngBlob = (url: string): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (!url.startsWith("data:")) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || img.width || 300;
          canvas.height = img.naturalHeight || img.height || 300;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas context unavailable"));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (pngBlob) => {
              if (pngBlob) {
                resolve(pngBlob);
              } else {
                reject(new Error("PNG toBlob returned null"));
              }
            },
            "image/png"
          );
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error("Failed to load image for clipboard"));
      img.src = url;
    });
  };

  const fallbackCopyText = (txt: string) => {
    try {
      const textArea = document.createElement("textarea");
      textArea.value = txt;
      textArea.style.position = "fixed";
      textArea.style.left = "-9999px";
      textArea.style.top = "0";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
    } catch {}
  };

  const handleCopy = async () => {
    const textToCopy = fieldRows.map((row) => `${row.label}: ${row.value}`).join("\n");

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        fallbackCopyText(textToCopy);
      }
    } catch {
      fallbackCopyText(textToCopy);
    }

    const subjectLabel =
      resolvedCategory === "contratistas"
        ? "del contratista"
        : resolvedCategory === "extras"
        ? "del extra"
        : "del colaborador";

    setCopied(true);
    showAppToast({
      title: "DATOS COPIADOS",
      message: `Información ${subjectLabel} copiada al portapapeles.`,
      moduleLabel: "FICHA INFORMATIVA",
      type: "success",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyPhoto = async () => {
    if (!fotoUrl) return;
    if (navigator.clipboard && typeof (window as any).ClipboardItem !== "undefined") {
      try {
        const pngBlob = await convertImageToPngBlob(fotoUrl);
        const item = new (window as any).ClipboardItem({ "image/png": pngBlob });
        await navigator.clipboard.write([item]);
        setCopiedPhoto(true);
        showAppToast({
          title: "FOTO COPIADA",
          message: "Fotografía copiada al portapapeles. Lista para pegar en WhatsApp.",
          moduleLabel: "FICHA INFORMATIVA",
          type: "success",
        });
        setTimeout(() => setCopiedPhoto(false), 2000);
        return;
      } catch (err) {
        console.warn("Could not copy photo to clipboard:", err);
      }
    }
    showAppToast({
      title: "NO SE PUDO COPIAR",
      message: "Tu navegador no permitió copiar la imagen al portapapeles.",
      moduleLabel: "FICHA INFORMATIVA",
      type: "error",
    });
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-3 md:p-6 overflow-y-auto animate-in fade-in duration-200 backdrop-blur-xs"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-lg my-auto max-h-[95vh] flex flex-col">
        {/* Outer Container in #cbd5e1 slate palette */}
        <div className="relative w-full bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 overflow-y-auto">

          {/* Large Photo Display on Top */}
          <div className="flex flex-col items-center justify-center pt-2 pb-1">
            <div className="max-w-[260px] w-full h-36 sm:h-40 rounded-2xl bg-white border-2 border-gray-500/60 shadow-lg flex items-center justify-center overflow-hidden">
              {fotoUrl ? (
                <img
                  src={fotoUrl}
                  alt={nombre}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-gray-400 gap-1.5">
                  <User className="w-16 h-16 stroke-[1.8] text-gray-300" />
                  <span className="text-[10px] font-semibold text-gray-400">Sin foto</span>
                </div>
              )}
            </div>
          </div>

          {/* Cards List - Clean static informational display without dark hover */}
          <div className="flex flex-col gap-2.5">
            {fieldRows.map((row) => (
              <div
                key={row.key}
                className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-gray-300/50 border border-gray-400/70 text-left shadow-2xs"
              >
                <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-gray-400/50 border border-gray-400 text-black flex items-center justify-center">
                  {row.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-gray-800">
                    {row.label}
                  </div>
                  <div
                    className={`text-sm mt-0.5 truncate ${
                      row.isMono
                        ? "font-mono font-bold text-black"
                        : "font-semibold text-black"
                    }`}
                  >
                    {row.value}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Action Buttons Row */}
          <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-400/60">
            <div className="flex flex-wrap items-center gap-2">
              {/* Copiar Todo (Texto) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCopy();
                }}
                className="flex items-center gap-2 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer border border-[#2b2d35] transition-colors shadow-sm"
                title="Copiar datos al portapapeles"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-emerald-400 stroke-[2.2]" />
                    <span>Copiar Todo</span>
                  </>
                )}
              </button>

              {/* Copiar Foto (igual que Recorridos) */}
              {fotoUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCopyPhoto();
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer border border-[#2b2d35] transition-colors shadow-sm"
                  title="Copiar solo la fotografía al portapapeles"
                >
                  {copiedPhoto ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
                      <span>Foto Copiada</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4 text-amber-400 stroke-[2.5]" />
                      <span>Copiar Foto</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Cerrar */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="flex items-center gap-2 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer border border-[#2b2d35] transition-colors shadow-sm"
            >
              <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
              <span>Cerrar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
