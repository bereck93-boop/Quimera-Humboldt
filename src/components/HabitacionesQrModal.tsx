import React, { useEffect, useMemo, useRef, useState } from "react";
import { QrCode, Download, Maximize2, BedDouble, Search, X, ChevronDown, Check } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { showAppToast } from "./SuccessToast";

export interface HabitacionQrRoom {
  id: string;
  habitacion: string;
  piso: number;
  codigo: string;
}

// 14 floors (14 down to 1), 5 rooms per floor (05 down to 01): 1405..1401, ..., 105..101 (70 total)
export const HABITACION_ROOMS: HabitacionQrRoom[] = (() => {
  const rooms: HabitacionQrRoom[] = [];
  for (let piso = 14; piso >= 1; piso--) {
    for (let num = 5; num >= 1; num--) {
      const habitacion = `${piso}0${num}`;
      rooms.push({
        id: `qr-hab-${habitacion}`,
        habitacion,
        piso,
        codigo: `HAB-${habitacion}-INICIO`,
      });
    }
  }
  return rooms;
})();

export const HABITACION_FLOORS: number[] = Array.from({ length: 14 }, (_, i) => 14 - i);

interface FloorColorStyle {
  icon: string;
  badge: string;
  cardBorder: string;
  dot: string;
  zoomBorder: string;
  darkBorder: string;
  darkIcon: string;
}

const FLOOR_STYLE_MAP: Record<number, FloorColorStyle> = {
  14: {
    icon: "text-emerald-600",
    badge: "bg-emerald-50 text-emerald-950 border border-emerald-300",
    cardBorder: "border-2 border-emerald-500 shadow-md shadow-emerald-500/15",
    dot: "bg-emerald-500",
    zoomBorder: "border-2 border-emerald-500",
    darkBorder: "border-2 border-emerald-500",
    darkIcon: "text-emerald-400",
  },
  13: {
    icon: "text-red-600",
    badge: "bg-red-50 text-red-950 border border-red-300",
    cardBorder: "border-2 border-red-600 shadow-md shadow-red-600/15",
    dot: "bg-red-600",
    zoomBorder: "border-2 border-red-600",
    darkBorder: "border-2 border-red-600",
    darkIcon: "text-red-500",
  },
  12: {
    icon: "text-blue-800",
    badge: "bg-blue-50 text-blue-950 border border-blue-400",
    cardBorder: "border-2 border-blue-800 shadow-md shadow-blue-800/15",
    dot: "bg-blue-800",
    zoomBorder: "border-2 border-blue-800",
    darkBorder: "border-2 border-blue-700",
    darkIcon: "text-blue-400",
  },
  11: {
    icon: "text-yellow-600",
    badge: "bg-yellow-50 text-yellow-950 border border-yellow-400",
    cardBorder: "border-2 border-yellow-400 shadow-md shadow-yellow-400/20",
    dot: "bg-yellow-400",
    zoomBorder: "border-2 border-yellow-400",
    darkBorder: "border-2 border-yellow-400",
    darkIcon: "text-yellow-400",
  },
  10: {
    icon: "text-purple-800",
    badge: "bg-purple-50 text-purple-950 border border-purple-400",
    cardBorder: "border-2 border-purple-800 shadow-md shadow-purple-800/15",
    dot: "bg-purple-800",
    zoomBorder: "border-2 border-purple-800",
    darkBorder: "border-2 border-purple-700",
    darkIcon: "text-purple-400",
  },
  9: {
    icon: "text-cyan-600",
    badge: "bg-cyan-50 text-cyan-950 border border-cyan-300",
    cardBorder: "border-2 border-cyan-400 shadow-md shadow-cyan-400/15",
    dot: "bg-cyan-400",
    zoomBorder: "border-2 border-cyan-400",
    darkBorder: "border-2 border-cyan-400",
    darkIcon: "text-cyan-400",
  },
  8: {
    icon: "text-orange-600",
    badge: "bg-orange-50 text-orange-950 border border-orange-300",
    cardBorder: "border-2 border-orange-500 shadow-md shadow-orange-500/15",
    dot: "bg-orange-500",
    zoomBorder: "border-2 border-orange-500",
    darkBorder: "border-2 border-orange-500",
    darkIcon: "text-orange-400",
  },
  7: {
    icon: "text-fuchsia-600",
    badge: "bg-fuchsia-50 text-fuchsia-950 border border-fuchsia-300",
    cardBorder: "border-2 border-fuchsia-400 shadow-md shadow-fuchsia-400/15",
    dot: "bg-fuchsia-400",
    zoomBorder: "border-2 border-fuchsia-400",
    darkBorder: "border-2 border-fuchsia-400",
    darkIcon: "text-fuchsia-400",
  },
  6: {
    icon: "text-lime-600",
    badge: "bg-lime-50 text-lime-950 border border-lime-400",
    cardBorder: "border-2 border-lime-500 shadow-md shadow-lime-500/15",
    dot: "bg-lime-500",
    zoomBorder: "border-2 border-lime-500",
    darkBorder: "border-2 border-lime-500",
    darkIcon: "text-lime-400",
  },
  5: {
    icon: "text-pink-600",
    badge: "bg-pink-50 text-pink-950 border border-pink-300",
    cardBorder: "border-2 border-pink-600 shadow-md shadow-pink-600/15",
    dot: "bg-pink-600",
    zoomBorder: "border-2 border-pink-600",
    darkBorder: "border-2 border-pink-600",
    darkIcon: "text-pink-400",
  },
  4: {
    icon: "text-amber-800",
    badge: "bg-amber-50 text-amber-950 border border-amber-500",
    cardBorder: "border-2 border-amber-800 shadow-md shadow-amber-800/15",
    dot: "bg-amber-800",
    zoomBorder: "border-2 border-amber-800",
    darkBorder: "border-2 border-amber-700",
    darkIcon: "text-amber-600",
  },
  3: {
    icon: "text-teal-700",
    badge: "bg-teal-50 text-teal-950 border border-teal-400",
    cardBorder: "border-2 border-teal-700 shadow-md shadow-teal-700/15",
    dot: "bg-teal-700",
    zoomBorder: "border-2 border-teal-700",
    darkBorder: "border-2 border-teal-600",
    darkIcon: "text-teal-400",
  },
  2: {
    icon: "text-slate-600",
    badge: "bg-slate-100 text-slate-900 border border-slate-400",
    cardBorder: "border-2 border-slate-500 shadow-md shadow-slate-500/15",
    dot: "bg-slate-500",
    zoomBorder: "border-2 border-slate-500",
    darkBorder: "border-2 border-slate-400",
    darkIcon: "text-slate-300",
  },
  1: {
    icon: "text-sky-600",
    badge: "bg-sky-50 text-sky-950 border border-sky-300",
    cardBorder: "border-2 border-sky-500 shadow-md shadow-sky-500/15",
    dot: "bg-sky-500",
    zoomBorder: "border-2 border-sky-500",
    darkBorder: "border-2 border-sky-500",
    darkIcon: "text-sky-400",
  },
};

export const getFloorColorStyle = (piso: number): FloorColorStyle => {
  return FLOOR_STYLE_MAP[piso] || FLOOR_STYLE_MAP[14];
};

export function getHabitacionQrValue(room: { habitacion: string; piso: number; codigo?: string }): string {
  return JSON.stringify({
    modulo: "HABITACIONES",
    habitacion: room.habitacion,
    piso: room.piso,
    posicion: "INICIO",
    codigo: room.codigo || `HAB-${room.habitacion}-INICIO`,
  });
}

export function parseHabitacionQr(decodedText: string): { habitacion: string; piso: number; codigo: string } | null {
  if (!decodedText || typeof decodedText !== "string") return null;

  let parsed: any = null;
  try {
    parsed = JSON.parse(decodedText);
  } catch {
    // not JSON
  }

  if (parsed && typeof parsed === "object") {
    const mod = String(parsed.modulo || parsed.module || "").trim().toUpperCase();
    const rawHab = String(parsed.habitacion || "").trim();
    const rawPos = String(parsed.posicion || "INICIO").trim().toUpperCase();
    if (mod === "HABITACIONES" && rawPos === "INICIO") {
      const found = HABITACION_ROOMS.find((r) => r.habitacion === rawHab);
      if (found) return { habitacion: found.habitacion, piso: found.piso, codigo: found.codigo };
    }
  }

  const upper = decodedText.trim().toUpperCase();
  const match = upper.match(/HAB-(\d{3,4})-INICIO/);
  if (match && match[1]) {
    const found = HABITACION_ROOMS.find((r) => r.habitacion === match[1]);
    if (found) return { habitacion: found.habitacion, piso: found.piso, codigo: found.codigo };
  }

  return null;
}

interface HabitacionesQrModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HabitacionesQrModal: React.FC<HabitacionesQrModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [selectedFloor, setSelectedFloor] = useState<number | "ALL">("ALL");
  const [searchRoom, setSearchRoom] = useState("");
  const [isFloorDropdownOpen, setIsFloorDropdownOpen] = useState(false);
  const floorDropdownRef = useRef<HTMLDivElement>(null);
  const [zoomedItem, setZoomedItem] = useState<{
    qrValue: string;
    habitacion: string;
    piso: number;
    codigo: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setIsFloorDropdownOpen(false);
      return;
    }
    const handleClickOutside = (event: MouseEvent) => {
      if (floorDropdownRef.current && !floorDropdownRef.current.contains(event.target as Node)) {
        setIsFloorDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsFloorDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const visibleRooms = useMemo(() => {
    const q = searchRoom.trim().toUpperCase();
    return HABITACION_ROOMS.filter((r) => {
      if (selectedFloor !== "ALL" && r.piso !== selectedFloor) return false;
      if (q && !r.habitacion.includes(q) && !`PISO ${r.piso}`.includes(q) && !r.codigo.includes(q)) {
        return false;
      }
      return true;
    });
  }, [selectedFloor, searchRoom]);

  if (!isOpen) return null;

  const handleDownloadSingle = (room: HabitacionQrRoom) => {
    const svgEl = document.getElementById(`qr-svg-${room.id}`) as unknown as SVGElement | null;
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
        ctx.font = "bold 20px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`HABITACIÓN ${room.habitacion}`, 200, 36);

        ctx.font = "bold 14px sans-serif";
        ctx.fillStyle = "#0f172a";
        ctx.fillText(`PISO ${room.piso} • PUNTO DE INICIO`, 200, 60);

        ctx.drawImage(img, 50, 80, 300, 300);

        ctx.font = "12px monospace";
        ctx.fillStyle = "#4b5563";
        ctx.fillText(`CÓDIGO: ${room.codigo}`, 200, 410);
        ctx.fillText("CONTROL DE ACCESO Y SEGURIDAD", 200, 435);

        const a = document.createElement("a");
        a.download = `QR_HABITACION_${room.habitacion}_INICIO.png`;
        a.href = canvas.toDataURL("image/png");
        a.click();
        showAppToast({
          title: "DESCARGA EXITOSA",
          message: `QR de la habitación ${room.habitacion} descargado.`,
          moduleLabel: "HABITACIONES",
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
        className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl max-w-6xl w-full flex flex-col shadow-2xl max-h-[92vh] overflow-hidden text-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-300 bg-[#cbd5e1] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-cyan-950/70 border border-cyan-500/40 rounded-xl flex items-center justify-center text-cyan-400 shrink-0">
              <QrCode className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-gray-900 truncate">
                CÓDIGOS QR DE HABITACIONES
              </h2>
              <p className="text-xs text-gray-700 font-medium">
                Solo QR de Inicio • Pisos 14 al 1 (1405 hasta 101 — {HABITACION_ROOMS.length} habitaciones)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white text-xs font-bold transition-all cursor-pointer border border-[#2b2d35] shadow-xs shrink-0"
          >
            <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Cerrar</span>
          </button>
        </div>

        {/* Filters bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-gray-300 bg-[#dde5ed]/80 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-gray-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchRoom}
                onChange={(e) => setSearchRoom(e.target.value)}
                placeholder="Buscar habitación (ej: 1405, 803, 101)..."
                className="w-full bg-white border border-gray-400 rounded-xl pl-9 pr-3 py-2 text-xs font-bold text-gray-900 placeholder-gray-500 focus:outline-none focus:border-black"
              />
            </div>

            {/* Floor Dropdown Selector */}
            <div className="relative" ref={floorDropdownRef}>
              {(() => {
                const activeStyle = selectedFloor !== "ALL" ? getFloorColorStyle(selectedFloor) : null;
                return (
                  <button
                    type="button"
                    onClick={() => setIsFloorDropdownOpen((prev) => !prev)}
                    aria-expanded={isFloorDropdownOpen}
                    aria-haspopup="listbox"
                    className={`inline-flex items-center justify-between gap-2.5 min-w-[165px] px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wide transition-all cursor-pointer shadow-xs ${
                      activeStyle
                        ? `${activeStyle.badge} border-2`
                        : "bg-white text-gray-900 border border-gray-400 hover:border-black"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {activeStyle ? (
                        <>
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${activeStyle.dot}`} />
                          <BedDouble className={`w-4 h-4 shrink-0 ${activeStyle.icon}`} />
                          <span>Piso {selectedFloor}</span>
                        </>
                      ) : (
                        <>
                          <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-black" />
                          <BedDouble className="w-4 h-4 shrink-0 text-gray-800" />
                          <span>Todos</span>
                        </>
                      )}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                        isFloorDropdownOpen ? "rotate-180" : ""
                      } ${activeStyle ? activeStyle.icon : "text-gray-700"}`}
                    />
                  </button>
                );
              })()}

              {isFloorDropdownOpen && (
                <div
                  role="listbox"
                  className="absolute left-0 mt-1.5 w-52 max-h-72 overflow-y-auto bg-white border border-gray-300 rounded-xl shadow-2xl z-30 py-1.5 custom-scrollbar animate-in fade-in zoom-in-95 duration-100"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={selectedFloor === "ALL"}
                    onClick={() => {
                      setSelectedFloor("ALL");
                      setIsFloorDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs font-black uppercase tracking-wide transition-colors cursor-pointer ${
                      selectedFloor === "ALL"
                        ? "bg-black text-white"
                        : "text-gray-800 hover:bg-gray-100"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          selectedFloor === "ALL" ? "bg-white" : "bg-black"
                        }`}
                      />
                      <BedDouble
                        className={`w-4 h-4 shrink-0 ${
                          selectedFloor === "ALL" ? "text-white" : "text-gray-700"
                        }`}
                      />
                      <span>Todos</span>
                    </span>
                    {selectedFloor === "ALL" && <Check className="w-3.5 h-3.5 shrink-0 text-white" />}
                  </button>

                  <div className="my-1 border-t border-gray-200" />

                  {HABITACION_FLOORS.map((piso) => {
                    const floorStyle = getFloorColorStyle(piso);
                    const isSelected = selectedFloor === piso;
                    return (
                      <button
                        key={piso}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setSelectedFloor(piso);
                          setIsFloorDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs font-black uppercase tracking-wide transition-colors cursor-pointer ${
                          isSelected
                            ? `${floorStyle.badge} border-l-4`
                            : "text-gray-800 hover:bg-gray-100"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${floorStyle.dot}`} />
                          <BedDouble className={`w-4 h-4 shrink-0 ${floorStyle.icon}`} />
                          <span>Piso {piso}</span>
                        </span>
                        {isSelected && <Check className={`w-3.5 h-3.5 shrink-0 ${floorStyle.icon}`} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="text-[11px] font-black text-gray-700 uppercase tracking-wider sm:ml-auto">
              Mostrando {visibleRooms.length} de {HABITACION_ROOMS.length} QR
            </div>
          </div>
        </div>

        {/* QR Cards Grid */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-[#cbd5e1] custom-scrollbar">
          {visibleRooms.length === 0 ? (
            <div className="py-12 text-center text-gray-700 font-bold text-sm">
              No se encontraron habitaciones con ese filtro.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {visibleRooms.map((room) => {
                const qrValue = getHabitacionQrValue(room);
                const floorStyle = getFloorColorStyle(room.piso);
                return (
                  <div
                    key={room.id}
                    className={`bg-white rounded-2xl p-3.5 flex flex-col justify-between transition-all duration-200 hover:shadow-xl ${floorStyle.cardBorder}`}
                  >
                    {/* Card Header */}
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1 ${floorStyle.badge}`}
                        >
                          <BedDouble className={`w-3.5 h-3.5 ${floorStyle.icon}`} />
                          <span>PISO {room.piso}</span>
                        </span>
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-black text-white border border-gray-700 tracking-wide">
                          INICIO
                        </span>
                      </div>

                      <div className="text-base font-black text-gray-900 uppercase tracking-wide text-center mt-1">
                        HAB. {room.habitacion}
                      </div>
                    </div>

                    {/* QR Box */}
                    <div className="my-2.5 flex flex-col items-center justify-center">
                      <div className="bg-white p-2.5 rounded-xl border border-gray-300 shadow-xs flex items-center justify-center">
                        <QRCodeSVG
                          id={`qr-svg-${room.id}`}
                          value={qrValue}
                          size={120}
                          level="M"
                          bgColor="#ffffff"
                          fgColor="#000000"
                        />
                      </div>
                      <div className="mt-1.5 text-[10px] font-mono text-gray-500 tracking-wider font-semibold">
                        {room.codigo}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="pt-2 border-t border-gray-200 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setZoomedItem({
                            qrValue,
                            habitacion: room.habitacion,
                            piso: room.piso,
                            codigo: room.codigo,
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 border border-gray-300 text-[11px] font-bold text-gray-800 transition-colors cursor-pointer"
                        title="Ampliar código QR en pantalla"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-gray-600" />
                        <span>Ampliar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadSingle(room)}
                        className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 border border-gray-300 text-[11px] font-bold text-gray-800 transition-colors cursor-pointer gap-1"
                        title="Descargar imagen PNG"
                      >
                        <Download className="w-3.5 h-3.5 text-gray-700" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Zoom Modal */}
      {zoomedItem && (() => {
        const zoomedStyle = getFloorColorStyle(zoomedItem.piso);
        return (
          <div
            className="fixed inset-0 z-60 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setZoomedItem(null)}
          >
            <div
              className={`bg-white rounded-3xl p-6 max-w-sm w-full flex flex-col items-center shadow-2xl space-y-4 text-gray-900 ${zoomedStyle.zoomBorder}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between w-full border-b border-gray-200 pb-3">
                <div>
                  <h4 className="text-base font-black uppercase text-gray-900 tracking-wide">
                    HABITACIÓN {zoomedItem.habitacion}
                  </h4>
                  <p className="text-xs text-gray-600 font-semibold flex items-center gap-1.5 mt-0.5">
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${zoomedStyle.badge}`}>
                      PISO {zoomedItem.piso}
                    </span>
                    <span>• Código QR de Inicio</span>
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-md bg-black text-white">
                  INICIO
                </span>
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
                {zoomedItem.codigo}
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
        );
      })()}
    </div>
  );
};
