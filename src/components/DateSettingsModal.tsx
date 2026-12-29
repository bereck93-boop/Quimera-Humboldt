import React, { useState, useMemo, useEffect, useRef } from "react";
import { X, ChevronLeft, ChevronRight, ChevronDown, Check, CheckSquare, Square, History, AlertCircle } from "lucide-react";
import { MONTH_NAMES_ES, extractDateComponents } from "../utils/dateUtils";

interface DateSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: string;
  onSave: (date: string) => void;
  title?: string;
  records?: any[];
}

export const DateSettingsModal: React.FC<DateSettingsModalProps> = ({
  isOpen,
  onClose,
  selectedDate,
  onSave,
  title,
  records = [],
}) => {
  const today = new Date();
  const [currentYear, setCurrentYear] = useState<number>(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(today.getMonth() + 1); // 1-12
  const [isYearPickerOpen, setIsYearPickerOpen] = useState<boolean>(false);
  const [yearRangeStart, setYearRangeStart] = useState<number>(today.getFullYear() - 9);
  const yearPickerRef = useRef<HTMLDivElement | null>(null);
  
  // Guardamos las selecciones independientes por mes: clave "YYYY-MM" -> array de días
  const [monthSelections, setMonthSelections] = useState<Record<string, number[]>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentMonthKey = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;

  // Calcular la cantidad exacta de días del mes actual (28, 29, 30 o 31)
  const daysInCurrentMonth = useMemo(() => {
    return new Date(currentYear, currentMonth, 0).getDate();
  }, [currentYear, currentMonth]);

  // Cerrar el selector de años al hacer clic fuera
  useEffect(() => {
    if (!isYearPickerOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (yearPickerRef.current && !yearPickerRef.current.contains(event.target as Node)) {
        setIsYearPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isYearPickerOpen]);

  // Inicializar estado según selectedDate al abrir el modal
  useEffect(() => {
    if (!isOpen) return;
    const now = new Date();
    setErrorMessage(null);
    setMonthSelections({});
    setIsYearPickerOpen(false);

    if (!selectedDate || selectedDate === "all") {
      const y = now.getFullYear();
      setCurrentYear(y);
      setCurrentMonth(now.getMonth() + 1);
      setYearRangeStart(y - 9);
      return;
    }

    // Formato varios días: "YYYY-MM:14,15,20" o "YYYY-MM:all"
    if (selectedDate.includes(":")) {
      const [yearMonth, daysPart] = selectedDate.split(":");
      const [yStr, mStr] = yearMonth.split("-");
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);
      if (!isNaN(y)) setCurrentYear(y);
      if (!isNaN(m)) setCurrentMonth(m);
      return;
    }

    // Formato día único: "YYYY-MM-DD"
    if (selectedDate.length === 10 && selectedDate.split("-").length === 3) {
      const [yStr, mStr, _dStr] = selectedDate.split("-");
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);
      if (!isNaN(y)) setCurrentYear(y);
      if (!isNaN(m)) setCurrentMonth(m);
      return;
    }

    // Formato mes completo: "YYYY-MM"
    if (selectedDate.includes("-")) {
      const [yStr, mStr] = selectedDate.split("-");
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);
      if (!isNaN(y)) setCurrentYear(y);
      if (!isNaN(m)) setCurrentMonth(m);
    }
  }, [isOpen, selectedDate]);

  // Extraer años que contienen información de historial
  const yearsWithRecords = useMemo(() => {
    const set = new Set<number>();
    if (!records || !Array.isArray(records)) return set;

    for (const rec of records) {
      if (rec?.isDeleted) continue;
      const comp =
        extractDateComponents(rec.fechaHoraEgreso) ||
        extractDateComponents(rec.fechaHoraIngreso) ||
        extractDateComponents(rec.fechaRecepcion) ||
        extractDateComponents(rec.fechaHora) ||
        extractDateComponents(rec.fecha) ||
        extractDateComponents(rec.timestamp);

      if (comp && comp.year >= 1900 && comp.year <= 2200) {
        set.add(comp.year);
      }
    }
    return set;
  }, [records]);

  // Extraer días que contienen información de historial para el mes y año actual
  const daysWithRecords = useMemo(() => {
    const set = new Set<number>();
    if (!records || !Array.isArray(records)) return set;

    for (const rec of records) {
      if (rec?.isDeleted) continue;
      const comp =
        extractDateComponents(rec.fechaHoraEgreso) ||
        extractDateComponents(rec.fechaHoraIngreso) ||
        extractDateComponents(rec.fechaRecepcion) ||
        extractDateComponents(rec.fechaHora) ||
        extractDateComponents(rec.fecha) ||
        extractDateComponents(rec.timestamp);

      if (comp && comp.year === currentYear && comp.month === currentMonth) {
        if (comp.day >= 1 && comp.day <= daysInCurrentMonth) {
          set.add(comp.day);
        }
      }
    }
    return set;
  }, [records, currentYear, currentMonth, daysInCurrentMonth]);

  if (!isOpen) return null;

  // Días seleccionados para el mes actual
  const currentSelectedDays = monthSelections[currentMonthKey] || [];
  const canProcess = currentSelectedDays.length > 0;

  // Navegación de mes
  const handlePrevMonth = () => {
    setErrorMessage(null);
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear((prev) => prev - 1);
    } else {
      setCurrentMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    setErrorMessage(null);
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear((prev) => prev + 1);
    } else {
      setCurrentMonth((prev) => prev + 1);
    }
  };

  // Toggle de un día individual
  const handleToggleDay = (day: number) => {
    if (!daysWithRecords.has(day)) return;
    setErrorMessage(null);
    const prevDays = monthSelections[currentMonthKey] || [];
    let updated: number[];
    if (prevDays.includes(day)) {
      updated = prevDays.filter((d) => d !== day);
    } else {
      updated = [...prevDays, day].sort((a, b) => a - b);
    }

    setMonthSelections({
      ...monthSelections,
      [currentMonthKey]: updated,
    });
  };

  // Seleccionar "Todas" (solo las fechas con actividad de este mes)
  const handleSelectAllDays = () => {
    setErrorMessage(null);
    const activeDays = Array.from(daysWithRecords).sort((a: number, b: number) => a - b);
    if (activeDays.length === 0) {
      setErrorMessage(`No hay días con registros de actividad en ${MONTH_NAMES_ES[currentMonth - 1]} ${currentYear}.`);
      return;
    }
    setMonthSelections({
      ...monthSelections,
      [currentMonthKey]: activeDays,
    });
  };

  // Desmarcar todas las de este mes
  const handleClearDays = () => {
    setErrorMessage(null);
    setMonthSelections({
      ...monthSelections,
      [currentMonthKey]: [],
    });
  };

  const handleSave = () => {
    if (!canProcess) return;

    // Guardamos las selecciones del mes actual
    const days = currentSelectedDays;
    const yearMonth = currentMonthKey;
    const [yStr, mStr] = yearMonth.split("-");
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    const maxD = new Date(y, m, 0).getDate();

    if (days.length === maxD) {
      // Mes completo
      onSave(yearMonth);
    } else if (days.length === 1) {
      // Día único
      const dStr = String(days[0]).padStart(2, "0");
      onSave(`${yearMonth}-${dStr}`);
    } else {
      // Varios días
      onSave(`${yearMonth}:${days.join(",")}`);
    }
    onClose();
  };

  const currentMonthName = MONTH_NAMES_ES[currentMonth - 1];

  // Seleccionar un año desde el selector desplegable
  const handleSelectYear = (year: number) => {
    setErrorMessage(null);
    setCurrentYear(year);
    setIsYearPickerOpen(false);
  };

  const yearGrid = Array.from({ length: 12 }, (_, idx) => yearRangeStart + idx);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-gray-50 border border-gray-300 rounded-2xl w-full max-w-md shadow-2xl text-black animate-in zoom-in-95 duration-150">
        
        {/* Header del Modal (White background with black text) */}
        <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between gap-3 bg-gray-50 text-black rounded-t-2xl">
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-5 h-5 text-amber-600 stroke-[2.5] shrink-0" />
            <h3 className="text-sm font-bold text-black uppercase tracking-wide truncate">
              {title || "FILTRO DE HISTORIAL POR FECHAS"}
            </h3>
          </div>

          {/* Botón selector de Año */}
          <div className="relative shrink-0" ref={yearPickerRef}>
            <button
              type="button"
              onClick={() => {
                setIsYearPickerOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    setYearRangeStart(currentYear - 9);
                  }
                  return next;
                });
              }}
              title="Cambiar año del calendario"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-xs font-extrabold tracking-wide shadow-2xs transition-all cursor-pointer active:scale-95"
            >
              <span>{currentYear}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-amber-400 stroke-[2.5] transition-transform duration-150 ${
                  isYearPickerOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isYearPickerOpen && (
              <div className="absolute right-0 top-full mt-2 w-60 bg-[#1c1d22] border border-[#2b2d35] rounded-xl shadow-2xl p-3 z-30 text-white animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between mb-2.5">
                  <button
                    type="button"
                    onClick={() => setYearRangeStart((prev) => prev - 12)}
                    className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#252830] hover:bg-[#2e323d] text-white border border-[#2b2d35] cursor-pointer transition-all"
                    title="Años anteriores"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 stroke-[2.5]" />
                  </button>
                  <span className="text-[11px] font-bold text-gray-300 tracking-wide">
                    {yearRangeStart} – {yearRangeStart + 11}
                  </span>
                  <button
                    type="button"
                    onClick={() => setYearRangeStart((prev) => prev + 12)}
                    className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#252830] hover:bg-[#2e323d] text-white border border-[#2b2d35] cursor-pointer transition-all"
                    title="Años siguientes"
                  >
                    <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {yearGrid.map((year) => {
                    const isSelectedYear = year === currentYear;
                    const hasYearData = yearsWithRecords.has(year);
                    return (
                      <button
                        key={year}
                        type="button"
                        onClick={() => handleSelectYear(year)}
                        title={
                          hasYearData
                            ? `Año ${year} (Contiene registros)`
                            : `Año ${year}`
                        }
                        className={`relative py-2 rounded-lg text-xs font-bold transition-all cursor-pointer select-none ${
                          isSelectedYear
                            ? "bg-amber-600 text-white border border-amber-400 ring-1 ring-amber-500/50 shadow-sm"
                            : hasYearData
                            ? "bg-[#252830] text-amber-300 border border-amber-500/50 hover:bg-[#2e323d]"
                            : "bg-[#252830] text-gray-300 border border-[#2b2d35] hover:bg-[#2e323d]"
                        }`}
                      >
                        {year}
                        {hasYearData && (
                          <svg
                            className="absolute bottom-0.5 right-0.5 w-2 h-2 text-amber-500 fill-current"
                            viewBox="0 0 10 10"
                          >
                            <polygon points="10,0 10,10 0,10" />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Cuerpo del Modal (White container with dark gray sub-boxes) */}
        <div className="px-6 py-4 space-y-4 bg-gray-50 text-black rounded-b-2xl">
          {/* Cabecera del Mes con flechas y SOLO el nombre del mes (Dark Gray Box) */}
          <div className="flex items-center justify-between px-3 py-2 bg-[#1c1d22] text-white rounded-xl border border-[#2b2d35] shadow-2xs">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#252830] hover:bg-[#2e323d] text-white border border-[#2b2d35] transition-all cursor-pointer shadow-2xs active:scale-95"
              title="Mes anterior"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
            </button>

            <div className="text-center select-none">
              <span className="text-base font-extrabold tracking-wide text-white capitalize">
                {currentMonthName}
              </span>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#252830] hover:bg-[#2e323d] text-white border border-[#2b2d35] transition-all cursor-pointer shadow-2xs active:scale-95"
              title="Mes siguiente"
            >
              <ChevronRight className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>

          {/* Grid con la cantidad exactas de días que tiene el mes (28, 29, 30 o 31) - (Dark Gray Box) */}
          <div className="bg-[#1c1d22] text-white p-3 rounded-xl border border-[#2b2d35] shadow-2xs">
            {/* Días de la semana */}
            <div className="grid grid-cols-7 gap-1.5 mb-2">
              {["L", "M", "Mi", "J", "V", "S", "D"].map((dayName) => (
                <div key={dayName} className="text-center text-[10px] font-bold text-gray-500 uppercase">
                  {dayName}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: (new Date(currentYear, currentMonth - 1, 1).getDay() + 6) % 7 }, (_, i) => (
                <div key={`empty-${i}`} className="aspect-square" />
              ))}
              
              {Array.from({ length: daysInCurrentMonth }, (_, i) => i + 1).map((day) => {
                const hasData = daysWithRecords.has(day);
                const isSelected = currentSelectedDays.includes(day);

                return (
                  <button
                    key={day}
                    type="button"
                    disabled={!hasData}
                    onClick={() => handleToggleDay(day)}
                    title={
                      hasData
                        ? `Día ${day} (Contiene registros de historial)`
                        : `Día ${day} (Sin registros de actividad - No seleccionable)`
                    }
                    className={`relative aspect-square flex items-center justify-center rounded-xl text-sm md:text-base font-bold transition-all select-none ${
                      !hasData
                        ? "bg-[#252830] text-gray-400 border border-amber-500/50 cursor-not-allowed opacity-75"
                        : isSelected
                        ? "bg-amber-600 text-white border border-amber-400 ring-2 ring-amber-500/50 shadow-md cursor-pointer"
                        : "bg-[#252830] text-gray-200 border border-amber-500/50 hover:bg-[#2e323d] shadow-2xs cursor-pointer"
                    }`}
                  >
                    {/* Número del día */}
                    <span className={!hasData ? "text-gray-400 font-medium" : isSelected ? "text-white" : "text-amber-300 font-extrabold"}>
                      {day}
                    </span>

                    {/* Distintivo naranja en la esquina inferior derecha si contiene información */}
                    {hasData && (
                      <svg
                        className="absolute bottom-1 right-1 w-2.5 h-2.5 text-amber-500 fill-current drop-shadow-2xs"
                        viewBox="0 0 10 10"
                      >
                        <polygon points="10,0 10,10 0,10" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accesos rápidos: "Todas" (solo este mes) y "Desmarcar" */}
          <div className="grid grid-cols-2 gap-3 text-xs font-bold">
            <button
              type="button"
              onClick={handleSelectAllDays}
              className="py-2.5 px-3 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs active:scale-98"
              title="Seleccionar todas las fechas con actividad de este mes"
            >
              <CheckSquare className="w-4 h-4 text-amber-400" />
              <span>Todas</span>
            </button>

            <button
              type="button"
              onClick={handleClearDays}
              className="py-2.5 px-3 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs active:scale-98"
              title="Desmarcar todas las fechas de este mes"
            >
              <Square className="w-4 h-4 text-gray-400" />
              <span>Desmarcar</span>
            </button>
          </div>

          {/* Mensaje de error de validación */}
          {errorMessage && (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-red-100 border border-red-300 text-red-800 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Resumen del estado actual */}
          <div className="text-center text-[11px] text-gray-700 font-medium pt-0.5">
            {currentSelectedDays.length === 0 ? (
              <span className="text-gray-500 italic">Ningún día seleccionado en {currentMonthName} {currentYear}</span>
            ) : currentSelectedDays.length === 1 ? (
              <span>Filtrando día <b className="text-amber-700 font-bold">{currentSelectedDays[0]}</b> de <b className="text-black capitalize">{currentMonthName} {currentYear}</b></span>
            ) : (
              <span>Filtrando <b className="text-amber-700 font-bold">{currentSelectedDays.length} días</b> de <b className="text-black capitalize">{currentMonthName} {currentYear}</b></span>
            )}
          </div>

          {/* Footer buttons with gray-100 background */}
          <div className="flex items-center justify-end gap-2.5 pt-3 -mx-6 -mb-4 px-6 py-3 bg-gray-100 border-t border-gray-200 rounded-b-2xl">
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#252830] hover:bg-[#2e323d] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm active:scale-98"
            >
              <X className="w-4 h-4 text-red-400 stroke-[2.5]" />
              <span>Cancelar</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={!canProcess}
              title={
                !canProcess
                  ? "Seleccione 'Todas' o tilde algún día con actividad"
                  : "Procesar filtro de fechas"
              }
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#252830] hover:bg-[#2e323d] border border-[#2b2d35] text-white font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm active:scale-98 disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none disabled:active:scale-100"
            >
              <Check className="w-4 h-4 text-green-400 stroke-[2.5]" />
              <span>Procesar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
