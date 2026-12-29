import React, { useState } from "react";
import {
  QrCode,
  X,
  Download,
  Building,
  Trees,
  DoorOpen,
  CalendarClock,
  Maximize2,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { RecorridoCategoria } from "../types";
import { showAppToast } from "./SuccessToast";

interface QrItemConfig {
  id: string;
  categoria: RecorridoCategoria;
  tipoPunto: "INICIO" | "CIERRE";
  labelPunto: string;
  itemNombre: string;
  descripcion: string;
}

const DEFAULT_QR_ITEMS: QrItemConfig[] = [
  // 1. TORRE
  {
    id: "qr-torre-inicio",
    categoria: "TORRE",
    tipoPunto: "INICIO",
    labelPunto: "Primer Punto (Inicio)",
    itemNombre: "PH",
    descripcion: "Punto de inicio en Penthouse de la Torre",
  },
  {
    id: "qr-torre-cierre",
    categoria: "TORRE",
    tipoPunto: "CIERRE",
    labelPunto: "Último Punto (Cierre)",
    itemNombre: "MEZZANINA",
    descripcion: "Punto de culminación en Mezzanina de la Torre",
  },

  // 2. SALONES
  {
    id: "qr-salones-inicio",
    categoria: "SALONES",
    tipoPunto: "INICIO",
    labelPunto: "Primer Punto (Inicio)",
    itemNombre: "HALL DE ASCENSORES",
    descripcion: "Punto de inicio en Hall de Ascensores",
  },
  {
    id: "qr-salones-cierre",
    categoria: "SALONES",
    tipoPunto: "CIERRE",
    labelPunto: "Último Punto (Cierre)",
    itemNombre: "RESTAURANTE HUMBOLDT",
    descripcion: "Punto de culminación en Restaurante Humboldt",
  },

  // 3. AREAS COMUNES
  {
    id: "qr-areas-comunes-inicio",
    categoria: "AREAS COMUNES",
    tipoPunto: "INICIO",
    labelPunto: "Primer Punto (Inicio)",
    itemNombre: "COCINA PRINCIPAL",
    descripcion: "Punto de inicio en Cocina Principal",
  },
  {
    id: "qr-areas-comunes-cierre",
    categoria: "AREAS COMUNES",
    tipoPunto: "CIERRE",
    labelPunto: "Último Punto (Cierre)",
    itemNombre: "PUERTA DE CONTROL",
    descripcion: "Punto de culminación en Puerta de Control",
  },

  // 4. EXTERNO
  {
    id: "qr-externo-inicio",
    categoria: "EXTERNO",
    tipoPunto: "INICIO",
    labelPunto: "Primer Punto (Inicio)",
    itemNombre: "ÁREA DE SERVICIO",
    descripcion: "Punto de inicio en Área de Servicio exterior",
  },
  {
    id: "qr-externo-cierre",
    categoria: "EXTERNO",
    tipoPunto: "CIERRE",
    labelPunto: "Último Punto (Cierre)",
    itemNombre: "ÁREA DE PERNOTA DE LA CANINA",
    descripcion: "Punto de culminación en Área de Pernota de la Canina",
  },
];

interface RecorridosQrModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RecorridosQrModal: React.FC<RecorridosQrModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [zoomedItem, setZoomedItem] = useState<{
    qrValue: string;
    title: string;
    subtitle: string;
    category: RecorridoCategoria;
  } | null>(null);

  if (!isOpen) return null;

  const getCategoryBadgeStyle = (cat: RecorridoCategoria) => {
    switch (cat) {
      case "TORRE":
        return {
          icon: <Building className="w-4 h-4 text-emerald-600" />,
          badge: "bg-emerald-50 text-emerald-950 border border-emerald-300",
          cardBorder: "border-2 border-emerald-500 shadow-md shadow-emerald-500/10",
        };
      case "SALONES":
        return {
          icon: <DoorOpen className="w-4 h-4 text-rose-600" />,
          badge: "bg-rose-50 text-rose-950 border border-rose-300",
          cardBorder: "border-2 border-rose-500 shadow-md shadow-rose-500/10",
        };
      case "AREAS COMUNES":
        return {
          icon: <CalendarClock className="w-4 h-4 text-purple-600" />,
          badge: "bg-purple-50 text-purple-950 border border-purple-300",
          cardBorder: "border-2 border-purple-500 shadow-md shadow-purple-500/10",
        };
      case "EXTERNO":
        return {
          icon: <Trees className="w-4 h-4 text-amber-600" />,
          badge: "bg-amber-50 text-amber-950 border border-amber-300",
          cardBorder: "border-2 border-amber-500 shadow-md shadow-amber-500/10",
        };
    }
  };

  const getQrValue = (item: QrItemConfig) => {
    return JSON.stringify({
      modulo: "RECORRIDOS",
      categoria: item.categoria,
      posicion: item.tipoPunto,
      item: item.itemNombre,
      codigo: `REC-${item.categoria.replace(/\s+/g, "_")}-${item.tipoPunto}`,
    });
  };

  const handleDownloadSingle = (item: QrItemConfig) => {
    const svgEl = document.getElementById(`qr-svg-${item.id}`) as unknown as SVGElement | null;
    if (!svgEl) return;

    const svgData = new XMLSerializer().serializeToString(svgEl);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();

    img.onload = () => {
      canvas.width = 400;
      canvas.height = 460;
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = "#000000";
        ctx.font = "bold 18px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`RECORRIDO ${item.categoria}`, 200, 35);

        ctx.font = "bold 14px sans-serif";
        ctx.fillStyle = item.tipoPunto === "INICIO" ? "#000000" : "#000000";
        ctx.fillText(`${item.labelPunto}: ${item.itemNombre}`, 200, 60);

        ctx.drawImage(img, 50, 80, 300, 300);

        ctx.font = "12px monospace";
        ctx.fillStyle = "#4b5563";
        ctx.fillText(`CÓDIGO: REC-${item.categoria.replace(/\s+/g, "_")}-${item.tipoPunto}`, 200, 410);
        ctx.fillText("CONTROL DE ACCESO Y SEGURIDAD", 200, 435);

        const a = document.createElement("a");
        a.download = `QR_${item.categoria.replace(/\s+/g, "_")}_${item.tipoPunto}_${item.itemNombre.replace(/\s+/g, "_")}.png`;
        a.href = canvas.toDataURL("image/png");
        a.click();
        showAppToast({
          title: "DESCARGA EXITOSA",
          message: "Imagen del QR descargada",
          moduleLabel: "RECORRIDOS",
          type: "success",
        });
      }
    };

    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgData)))}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl max-w-5xl w-full flex flex-col shadow-2xl max-h-[92vh] overflow-hidden text-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Icon + Title + Subtitle only */}
        <div className="px-6 py-4 border-b border-gray-300 bg-[#cbd5e1] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-cyan-950/70 border border-cyan-500/40 rounded-xl flex items-center justify-center text-cyan-400 shrink-0">
              <QrCode className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-gray-900">
                CÓDIGOS QR DE RECORRIDOS
              </h2>
              <p className="text-xs text-gray-700 font-medium">
                Puntos de Inicio y Cierre predeterminados para las 4 categorías
              </p>
            </div>
          </div>
        </div>

        {/* QR Cards Grid */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 max-h-[calc(92vh-100px)] custom-scrollbar bg-[#cbd5e1]">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {DEFAULT_QR_ITEMS.map((item) => {
              const qrValue = getQrValue(item);
              const style = getCategoryBadgeStyle(item.categoria);

              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl p-4 flex flex-col justify-between transition-all duration-200 hover:shadow-xl ${style.cardBorder}`}
                >
                  {/* Card Header */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1 ${style.badge}`}>
                        {style.icon}
                        <span>{item.categoria}</span>
                      </span>

                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-black text-white border border-gray-700 tracking-wide">
                        {item.tipoPunto === "INICIO" ? "INICIO" : "CIERRE"}
                      </span>
                    </div>

                    <div className="text-[11px] text-gray-600 font-semibold">
                      {item.labelPunto}
                    </div>

                    <div className="text-sm font-black text-gray-900 uppercase tracking-wide mt-0.5 min-h-[38px] flex items-center">
                      {item.itemNombre}
                    </div>
                  </div>

                  {/* QR Box */}
                  <div className="my-3 flex flex-col items-center justify-center">
                    <div className="bg-white p-3 rounded-xl border border-gray-300 shadow-xs flex items-center justify-center">
                      <QRCodeSVG
                        id={`qr-svg-${item.id}`}
                        value={qrValue}
                        size={140}
                        level="M"
                        bgColor="#ffffff"
                        fgColor="#000000"
                      />
                    </div>

                    <div className="mt-2 text-[10px] font-mono text-gray-500 tracking-wider font-semibold">
                      REC-{item.categoria.replace(/\s+/g, "_")}-{item.tipoPunto}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 border-t border-gray-200 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedItem({
                          qrValue,
                          title: `RECORRIDO ${item.categoria}`,
                          subtitle: `${item.labelPunto}: ${item.itemNombre}`,
                          category: item.categoria,
                        })
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 border border-gray-300 text-xs font-bold text-gray-800 transition-colors cursor-pointer"
                      title="Ampliar código QR en pantalla"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-gray-600" />
                      <span>Ampliar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadSingle(item)}
                      className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 border border-gray-300 text-xs font-bold text-gray-800 transition-colors cursor-pointer gap-1.5"
                      title="Descargar imagen PNG"
                    >
                      <Download className="w-3.5 h-3.5 text-gray-700" />
                      <span>Descargar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Zoom Modal */}
      {zoomedItem && (
        <div
          className="fixed inset-0 z-60 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setZoomedItem(null)}
        >
          <div
            className="bg-white border border-gray-300 rounded-3xl p-6 max-w-sm w-full flex flex-col items-center shadow-2xl space-y-4 text-gray-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full border-b border-gray-200 pb-3">
              <div>
                <h4 className="text-sm font-black uppercase text-gray-900 tracking-wide">
                  {zoomedItem.title}
                </h4>
                <p className="text-xs text-gray-600 font-semibold">
                  {zoomedItem.subtitle}
                </p>
              </div>
            </div>

            <div className="p-4 bg-white rounded-2xl border-2 border-gray-300 shadow-xl">
              <QRCodeSVG
                value={zoomedItem.qrValue}
                size={240}
                level="Q"
                bgColor="#ffffff"
                fgColor="#000000"
              />
            </div>

            <p className="text-[11px] text-gray-500 text-center font-mono">
              Código QR de inspección predeterminado
            </p>

            <button
              type="button"
              onClick={() => setZoomedItem(null)}
              className="w-full py-2 bg-gray-100 hover:bg-gray-200 border border-gray-300 text-gray-900 rounded-xl text-xs font-bold cursor-pointer"
            >
              Cerrar Vista
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
