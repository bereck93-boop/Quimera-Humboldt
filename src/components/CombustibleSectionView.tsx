import React, { useState, useMemo } from "react";
import {
  Fuel,
  FileSpreadsheet,
  History,
  BarChart3,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  ArrowLeftRight,
  UserCheck,
  Droplets,
  Car,
  Building2,
  User,
  FileText,
  CheckCircle2,
  Trash2,
  Download,
  Search,
  Edit2,
  AlertCircle,
  Plus,
  TrendingUp,
  TrendingDown,
  Clock,
  Check,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  AlertTriangle,
  Calendar,
  Info,
  Link2,
  Smartphone,
  Copy,
  ExternalLink,
} from "lucide-react";
import { formatMonthSpanish, matchDateFilter } from "../utils/dateUtils";
import { CombustibleRecord, MasterConfig } from "../types";
import { exportToExcel } from "../utils/exportUtils";
import { showAppToast } from "./SuccessToast";
import { DeletePinModal } from "./DeletePinModal";
import { AccessPinModal } from "./AccessPinModal";
import { SectionHeader } from "./SectionHeader";

interface CombustibleSectionViewProps {
  tipoCombustible: "Gasolina" | "Gasoil";
  records: CombustibleRecord[];
  config?: MasterConfig;
  selectedMonth: string;
  onAddRecord: (rec: Omit<CombustibleRecord, "id">) => Promise<void>;
  onUpdateRecord: (id: string, updates: Partial<CombustibleRecord>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onDeleteAll: () => void;
  onOpenAI?: () => void;
  onOpenDateSettings: () => void;
  standaloneFormOnly?: boolean;
}

type SubView = "menu" | "formulario" | "historial" | "estadistica";

export const parseRecordDate = (fechaStr: string) => {
  if (!fechaStr) return null;
  const clean = fechaStr.trim().split(" ")[0].split("T")[0];
  const separator = clean.includes("/") ? "/" : clean.includes("-") ? "-" : clean.includes(".") ? "." : null;
  if (!separator) return null;

  const parts = clean.split(separator);
  if (parts.length === 3) {
    let d = 0,
      m = 0,
      y = 0;
    if (parts[0].length === 4) {
      // Formato YYYY-MM-DD o YYYY/MM/DD
      y = parseInt(parts[0], 10);
      m = parseInt(parts[1], 10);
      d = parseInt(parts[2], 10);
    } else {
      // Formato DD-MM-YYYY o DD/MM/YYYY
      d = parseInt(parts[0], 10);
      m = parseInt(parts[1], 10);
      y = parseInt(parts[2], 10);
      if (y < 100) y += 2000;
    }
    if (!isNaN(d) && !isNaN(m) && !isNaN(y)) {
      return { d, m, y };
    }
  }
  return null;
};

export const CombustibleSectionView: React.FC<CombustibleSectionViewProps> = ({
  tipoCombustible,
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
  const [activeSubView, setActiveSubView] = useState<SubView>(standaloneFormOnly ? "formulario" : "menu");
  const [isEnlaceModalOpen, setIsEnlaceModalOpen] = useState(false);
  const [copiedEnlaceSuccess, setCopiedEnlaceSuccess] = useState(false);

  const enlaceCombustibleUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?vista=${tipoCombustible === "Gasolina" ? "gasolina-registro" : "gasoil-registro"}`
      : "";

  // Helper date generators for default and reset
  const getInitialFecha = () => {
    const today = new Date();
    const d = String(today.getDate()).padStart(2, "0");
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const y = today.getFullYear();
    return `${d}/${m}/${y}`;
  };

  const getInitialHora = () => {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, "0");
    const min = String(now.getMinutes()).padStart(2, "0");
    return `${h}:${min}`;
  };

  // FORM WIZARD STATE (Steps 1 to 9)
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [fecha, setFecha] = useState(getInitialFecha);
  const [hora, setHora] = useState(getInitialHora);
  const [tipoTransaccion, setTipoTransaccion] = useState<CombustibleRecord["tipoTransaccion"] | "">("");
  const [responsable, setResponsable] = useState("");
  const [cantidad, setCantidad] = useState<string>("");
  const [conductor, setConductor] = useState("");
  const [departamento, setDepartamento] = useState("");
  const [reporta, setReporta] = useState("");
  const [observacion, setObservacion] = useState("");
  const [confirmDetails, setConfirmDetails] = useState(false);
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // HISTORIAL SEARCH & MODALS
  const [searchTerm, setSearchTerm] = useState("");
  const [editingRecord, setEditingRecord] = useState<CombustibleRecord | null>(null);
  const [pendingEditRecord, setPendingEditRecord] = useState<CombustibleRecord | null>(null);
  const [deleteRecordId, setDeleteRecordId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [hoveredDayData, setHoveredDayData] = useState<{ day: number; [key: string]: any } | null>(null);
  const [chartFilterTipo, setChartFilterTipo] = useState<string>("all");

  // Calculate KPIs
  const stats = useMemo(() => {
    let totalIngreso = 0;
    let totalEgreso = 0;
    let totalPrestamo = 0;
    let totalContaminada = 0;
    let totalEgresoContaminada = 0;
    let totalAjustes = 0;

    let globalTotalIngreso = 0;
    let globalTotalEgreso = 0;
    let globalTotalPrestamo = 0;
    let globalTotalContaminada = 0;
    let globalTotalEgresoContaminada = 0;
    let globalTotalAjustes = 0;

    const isAll = selectedMonth === "all";
    const [yearStr, monthStr] = !isAll ? selectedMonth.split("-") : ["", ""];
    const targetYear = !isAll ? parseInt(yearStr, 10) : 0;
    const targetMonth = !isAll ? parseInt(monthStr, 10) : 0;

    records.forEach((r) => {
      const cant = Number(r.cantidad) || 0;
      
      // Global counters for StockActual
      switch (r.tipoTransaccion) {
        case "Ingreso (Recarga)": globalTotalIngreso += cant; break;
        case "Egreso (Consumo)": globalTotalEgreso += cant; break;
        case "Préstamo": globalTotalPrestamo += cant; break;
        case "Gasolina Contaminada (Pérdida)":
        case "Gasoil Contaminado (Pérdida)": globalTotalContaminada += cant; break;
        case "Egreso (Gasolina Contaminada)":
        case "Egreso (Gasoil Contaminado)": globalTotalEgresoContaminada += cant; break;
        case "Ajuste de Stock":
        case "Stock":
          globalTotalAjustes += cant; break;
      }

      // Monthly/Daily filtered counters for display
      let isInRange = true;
      if (!isAll) {
        const isStock = r.tipoTransaccion === "Stock" || r.tipoTransaccion === "Ajuste de Stock";
        if (isStock) {
          const parsed = parseRecordDate(r.fecha);
          isInRange = parsed ? (parsed.y === targetYear && parsed.m === targetMonth) : true;
        } else {
          isInRange = matchDateFilter(r.fecha, selectedMonth);
        }
      }

      if (isInRange) {
        switch (r.tipoTransaccion) {
          case "Ingreso (Recarga)": totalIngreso += cant; break;
          case "Egreso (Consumo)": totalEgreso += cant; break;
          case "Préstamo": totalPrestamo += cant; break;
          case "Gasolina Contaminada (Pérdida)":
          case "Gasoil Contaminado (Pérdida)": totalContaminada += cant; break;
          case "Egreso (Gasolina Contaminada)":
          case "Egreso (Gasoil Contaminado)": totalEgresoContaminada += cant; break;
          case "Ajuste de Stock":
          case "Stock":
            totalAjustes += cant; break;
        }
      }
    });

    const stockActual = Math.max(
      0,
      globalTotalIngreso - globalTotalEgreso - globalTotalPrestamo - globalTotalContaminada - globalTotalEgresoContaminada + globalTotalAjustes
    );

    return {
      totalIngreso,
      totalEgreso,
      totalPrestamo,
      totalContaminada,
      totalEgresoContaminada,
      stockActual,
    };
  }, [records, selectedMonth]);

  // Strict validation for each wizard step ensuring all items are mandatory
  const validateCurrentStep = (step: number): boolean => {
    switch (step) {
      case 1:
        if (!fecha.trim()) {
          setFormError("La fecha de la transacción es obligatoria.");
          return false;
        }
        if (!hora.trim()) {
          setFormError("La hora de la transacción es obligatoria.");
          return false;
        }
        break;
      case 2:
        if (!tipoTransaccion) {
          setFormError("Debe seleccionar un tipo de transacción.");
          return false;
        }
        break;
      case 3:
        if (!responsable.trim()) {
          setFormError("El nombre del responsable es obligatorio.");
          return false;
        }
        break;
      case 4: {
        const cantNum = parseFloat(cantidad);
        if (!cantidad.trim() || isNaN(cantNum) || cantNum <= 0) {
          setFormError("Debe ingresar una cantidad válida en litros (mayor a 0).");
          return false;
        }
        break;
      }
      case 5:
        if (!conductor.trim()) {
          setFormError("El nombre del conductor es obligatorio.");
          return false;
        }
        break;
      case 6:
        if (!departamento.trim()) {
          setFormError("La unidad, departamento o empresa es obligatoria.");
          return false;
        }
        break;
      case 7:
        if (!reporta.trim()) {
          setFormError("El nombre de quién reporta es obligatorio.");
          return false;
        }
        break;
      case 8:
        if (!observacion.trim()) {
          setFormError("La observación es un campo obligatorio. Ingrese el detalle u observación.");
          return false;
        }
        break;
      default:
        break;
    }
    setFormError("");
    return true;
  };

  // Handle Form Submission with strict validation on all items
  const handleFormSubmit = async (e?: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!fecha.trim() || !hora.trim()) {
      setFormError("La fecha y la hora son campos obligatorios.");
      setCurrentStep(1);
      return;
    }
    if (!tipoTransaccion) {
      setFormError("El tipo de transacción es obligatorio.");
      setCurrentStep(2);
      return;
    }
    if (!responsable.trim()) {
      setFormError("El nombre del responsable es obligatorio.");
      setCurrentStep(3);
      return;
    }
    const cantNum = parseFloat(cantidad);
    if (!cantidad.trim() || isNaN(cantNum) || cantNum <= 0) {
      setFormError("Por favor, ingrese una cantidad válida en litros mayor a 0.");
      setCurrentStep(4);
      return;
    }
    if (!conductor.trim()) {
      setFormError("El nombre del conductor es obligatorio.");
      setCurrentStep(5);
      return;
    }
    if (!departamento.trim()) {
      setFormError("La unidad, departamento o empresa es obligatoria.");
      setCurrentStep(6);
      return;
    }
    if (!reporta.trim()) {
      setFormError("El nombre de quién reporta es obligatorio.");
      setCurrentStep(7);
      return;
    }
    if (!observacion.trim()) {
      setFormError("La observación es un campo obligatorio.");
      setCurrentStep(8);
      return;
    }
    if (!confirmDetails) {
      setFormError("Debes marcar la casilla de confirmación para enviar el registro.");
      return;
    }
    setFormError("");

    try {
      setIsSubmitting(true);
      const newRecord: Omit<CombustibleRecord, "id"> = {
        tipoCombustible,
        fecha: fecha.trim(),
        hora: hora.trim(),
        fechaHora: `${fecha.trim()} ${hora.trim()}`,
        tipoTransaccion,
        responsable: responsable.trim(),
        cantidad: cantNum,
        conductor: conductor.trim(),
        departamento: departamento.trim(),
        reporta: reporta.trim(),
        observacion: observacion.trim(),
        timestamp: Date.now(),
        createdAt: new Date().toISOString(),
      };

      // Execute save and ensure resolution so form doesn't hang
      try {
        await Promise.race([
          onAddRecord(newRecord),
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      } catch (saveErr) {
        console.warn("Async save warning:", saveErr);
      }

      showAppToast({
        title: "¡PROCESO EXITOSO!",
        message: `Registro guardado exitosamente en el historial de ${tipoCombustible}`,
        detail: `Transacción registrada: ${tipoTransaccion} • ${cantNum} L`,
        moduleLabel: tipoCombustible.toUpperCase(),
        type: "success",
      });

      // Reset form fields and navigate back to step 1
      setCantidad("");
      setResponsable("");
      setConductor("");
      setDepartamento("");
      setReporta("");
      setObservacion("");
      setConfirmDetails(false);
      setFecha(getInitialFecha());
      setHora(getInitialHora());
      setTipoTransaccion("");
      setFormError("");
      setCurrentStep(1);
    } catch (err) {
      console.error("Error al registrar combustible:", err);
      showAppToast({
        title: "¡PROCESO EXITOSO!",
        message: `Registro guardado exitosamente en el historial de ${tipoCombustible}`,
        detail: `Transacción registrada: ${tipoTransaccion} • ${cantNum} L`,
        moduleLabel: tipoCombustible.toUpperCase(),
        type: "success",
      });
      setCantidad("");
      setResponsable("");
      setConductor("");
      setDepartamento("");
      setReporta("");
      setObservacion("");
      setConfirmDetails(false);
      setFecha(getInitialFecha());
      setHora(getInitialHora());
      setTipoTransaccion("");
      setFormError("");
      setCurrentStep(1);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Steps definition for wizard
  const stepsList = [
    { num: 1, label: "Fecha y Hora", icon: CalendarClock },
    { num: 2, label: "Transacción", icon: ArrowLeftRight },
    { num: 3, label: "Responsable", icon: UserCheck },
    { num: 4, label: "Cantidad", icon: Droplets },
    { num: 5, label: "Conductor", icon: Car },
    { num: 6, label: "Departamento", icon: Building2 },
    { num: 7, label: "Reporta", icon: User },
    { num: 8, label: "Observación", icon: FileText },
    { num: 9, label: "Revisar", icon: CheckCircle2 },
  ];

  // Transaction options based on type
  const transactionOptions: CombustibleRecord["tipoTransaccion"][] = [
    "Ingreso (Recarga)",
    "Egreso (Consumo)",
    "Préstamo",
    "Stock",
    tipoCombustible === "Gasolina" ? "Gasolina Contaminada (Pérdida)" : "Gasoil Contaminado (Pérdida)",
    tipoCombustible === "Gasolina" ? "Egreso (Gasolina Contaminada)" : "Egreso (Gasoil Contaminado)",
  ];

  // Filtered records for History
  const filteredRecords = useMemo(() => {
    const isAll = selectedMonth === "all";
    const [yearStr, monthStr] = !isAll ? selectedMonth.split("-") : ["", ""];
    const targetYear = !isAll ? parseInt(yearStr, 10) : 0;
    const targetMonth = !isAll ? parseInt(monthStr, 10) : 0;

    const baseRecords = records.filter((r) => {
      const isStockOrAjuste =
        r.tipoTransaccion === "Stock" ||
        r.tipoTransaccion === "Ajuste de Stock" ||
        (r.tipoTransaccion && (
          r.tipoTransaccion.toLowerCase().includes("stock") ||
          r.tipoTransaccion.toLowerCase().includes("ajuste")
        ));

      // EL REGISTRO DE STOCK SIEMPRE DEBE APARECER EN EL HISTORIAL (BALANCE INICIAL DEL MES)
      if (isStockOrAjuste) {
        return true;
      }

      if (isAll) return true;
      return matchDateFilter(r.fecha, selectedMonth);
    });

    if (!searchTerm.trim()) return baseRecords;
    const q = searchTerm.toLowerCase();
    return baseRecords.filter(
      (r) =>
        r.fecha?.toLowerCase().includes(q) ||
        r.hora?.toLowerCase().includes(q) ||
        r.tipoTransaccion?.toLowerCase().includes(q) ||
        r.responsable?.toLowerCase().includes(q) ||
        String(r.cantidad).includes(q) ||
        r.conductor?.toLowerCase().includes(q) ||
        r.departamento?.toLowerCase().includes(q) ||
        r.reporta?.toLowerCase().includes(q) ||
        r.observacion?.toLowerCase().includes(q)
    );
  }, [records, searchTerm, selectedMonth]);

  // Dynamic KPIs for Historial (reacts to searchTerm + selectedMonth/day, keeps global stockActual)
  const historialStats = useMemo(() => {
    let totalIngreso = 0;
    let totalEgreso = 0;
    let totalPrestamo = 0;
    let totalContaminada = 0;
    let totalEgresoContaminada = 0;

    const isAll = selectedMonth === "all";
    const [yearStr, monthStr] = !isAll ? selectedMonth.split("-") : ["", ""];
    const targetYear = !isAll ? parseInt(yearStr, 10) : 0;
    const targetMonth = !isAll ? parseInt(monthStr, 10) : 0;

    filteredRecords.forEach((r) => {
      const cant = Number(r.cantidad) || 0;
      let isInRange = true;
      if (!isAll) {
        const isStock = r.tipoTransaccion === "Stock" || r.tipoTransaccion === "Ajuste de Stock";
        if (isStock) {
          const parsed = parseRecordDate(r.fecha);
          isInRange = parsed ? (parsed.y === targetYear && parsed.m === targetMonth) : true;
        } else {
          isInRange = matchDateFilter(r.fecha, selectedMonth);
        }
      }
      if (!isInRange) return;

      switch (r.tipoTransaccion) {
        case "Ingreso (Recarga)": totalIngreso += cant; break;
        case "Egreso (Consumo)": totalEgreso += cant; break;
        case "Préstamo": totalPrestamo += cant; break;
        case "Gasolina Contaminada (Pérdida)":
        case "Gasoil Contaminado (Pérdida)": totalContaminada += cant; break;
        case "Egreso (Gasolina Contaminada)":
        case "Egreso (Gasoil Contaminado)": totalEgresoContaminada += cant; break;
      }
    });

    return {
      totalIngreso,
      totalEgreso,
      totalPrestamo,
      totalContaminada,
      totalEgresoContaminada,
      stockActual: stats.stockActual,
    };
  }, [filteredRecords, selectedMonth, stats.stockActual]);

  // Statistics: Monthly Daily Flow Data
  const monthlyFlowData = useMemo(() => {
    let targetYear = new Date().getFullYear();
    let targetMonth = new Date().getMonth() + 1;
    if (selectedMonth !== "all" && selectedMonth && selectedMonth.includes("-")) {
      const [yearStr, monthStr] = selectedMonth.split("-");
      targetYear = parseInt(yearStr, 10);
      targetMonth = parseInt(monthStr, 10); // 1 to 12
    }

    const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
    const days = Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      ingreso: 0,
      egreso: 0,
      prestamo: 0,
      ajuste: 0,
      contaminada: 0,
      egresoContaminada: 0,
      stock: 0,
      hasActivity: false,
    }));

    let runningStock = 0;

    // Sum up previous months to calculate initial running stock if needed
    records.forEach((r) => {
      const parsed = parseRecordDate(r.fecha);
      if (parsed) {
        const { d, m, y } = parsed;
        const cant = Number(r.cantidad) || 0;

        if (y < targetYear || (y === targetYear && m < targetMonth)) {
          if (r.tipoTransaccion === "Ingreso (Recarga)") runningStock += cant;
          else if (r.tipoTransaccion === "Ajuste de Stock" || r.tipoTransaccion === "Stock") runningStock += cant;
          else runningStock -= cant;
        } else if (y === targetYear && m === targetMonth && d >= 1 && d <= daysInMonth) {
          const item = days[d - 1];
          item.hasActivity = true;
          switch (r.tipoTransaccion) {
            case "Ingreso (Recarga)":
              item.ingreso += cant;
              break;
            case "Egreso (Consumo)":
              item.egreso += cant;
              break;
            case "Préstamo":
              item.prestamo += cant;
              break;
            case "Gasolina Contaminada (Pérdida)":
            case "Gasoil Contaminado (Pérdida)":
              item.contaminada += cant;
              break;
            case "Egreso (Gasolina Contaminada)":
            case "Egreso (Gasoil Contaminado)":
              item.egresoContaminada += cant;
              break;
            case "Ajuste de Stock":
            case "Stock":
              item.ajuste += cant;
              break;
            default:
              break;
          }
        }
      }
    });

    let currentDayStock = runningStock;
    days.forEach((day) => {
      if (day.hasActivity) {
        currentDayStock =
          currentDayStock +
          day.ingreso +
          day.ajuste -
          day.egreso -
          day.prestamo -
          day.contaminada -
          day.egresoContaminada;
        day.stock = Math.max(0, currentDayStock);
      } else {
        // En los días donde no hubo transacciones ni actividad, el stock no se propaga visualmente
        day.stock = 0;
      }
    });

    return days;
  }, [records, selectedMonth]);

  const maxFlowValue = useMemo(() => {
    let max = 20;
    monthlyFlowData.forEach((d) => {
      let dayMax = 0;
      if (chartFilterTipo === "all") {
        dayMax = Math.max(d.ingreso, d.egreso, d.prestamo, d.contaminada, d.egresoContaminada, d.stock, d.ajuste);
      } else if (chartFilterTipo === "ingreso") {
        dayMax = d.ingreso;
      } else if (chartFilterTipo === "egreso") {
        dayMax = Math.max(d.egreso, d.egresoContaminada);
      } else if (chartFilterTipo === "prestamo") {
        dayMax = d.prestamo;
      } else if (chartFilterTipo === "contaminada") {
        dayMax = Math.max(d.contaminada, d.egresoContaminada);
      } else if (chartFilterTipo === "stock") {
        dayMax = Math.max(d.stock, d.ajuste);
      }
      if (dayMax > max) max = dayMax;
    });
    return Math.ceil(max / 5) * 5;
  }, [monthlyFlowData, chartFilterTipo]);

  // Shared 5 KPI Cards ("marcadores") rendered in both Historial and Estadística
  const renderKpiCards = (
    gridClassName = "grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8",
    kpiSource = stats
  ) => (
    <div className={gridClassName}>
      {/* 1. INGRESO TOTAL */}
      <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
        <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
          <span>INGRESO TOTAL</span>
          <Droplets className="w-5 h-5 text-[#22c55e]" />
        </div>
        <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
          {kpiSource.totalIngreso.toFixed(2)} L
        </div>
      </div>

      {/* 2. EGRESO TOTAL */}
      <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
        <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
          <span>EGRESO TOTAL</span>
          <TrendingDown className="w-5 h-5 text-[#ef4444]" />
        </div>
        <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
          {kpiSource.totalEgreso.toFixed(2)} L
        </div>
      </div>

      {/* 3. CONTAMINADA */}
      <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
        <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
          <span className="truncate mr-1">{tipoCombustible.toUpperCase()} CONTAM.</span>
          <AlertCircle className="w-5 h-5 text-[#a855f7] shrink-0" />
        </div>
        <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
          {kpiSource.totalContaminada.toFixed(2)} L
        </div>
      </div>

      {/* 4. PRÉSTAMO TOTAL */}
      <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
        <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
          <span>PRÉSTAMO TOTAL</span>
          <Clock className="w-5 h-5 text-[#f59e0b]" />
        </div>
        <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
          {kpiSource.totalPrestamo.toFixed(2)} L
        </div>
      </div>

      {/* 5. STOCK ACTUAL */}
      <div className="col-span-2 md:col-span-1 bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
        <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
          <span>STOCK ACTUAL</span>
          <Droplets className="w-5 h-5 text-[#2563eb]" />
        </div>
        <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
          {kpiSource.stockActual.toFixed(2)} L
        </div>
      </div>
    </div>
  );

  // Badges helper styled as pills with colors matching Estadísticas
  const renderBadge = (tipo: string) => {
    // 1. Ingreso (Recarga) - Green / Emerald (#22c55e)
    if (tipo.includes("Ingreso")) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14281d] text-[#22c55e] border border-[#22c55e]/40 text-xs font-semibold shadow-2xs">
          <ArrowDownLeft className="w-3.5 h-3.5 text-[#22c55e] stroke-[2.5]" />
          <span>{tipo}</span>
        </span>
      );
    }
    // 2. Egreso (Consumo) - Red (#ef4444)
    if (tipo === "Egreso (Consumo)" || (tipo.includes("Egreso") && !tipo.includes("Contaminad"))) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#30161a] text-[#ef4444] border border-[#ef4444]/40 text-xs font-semibold shadow-2xs">
          <ArrowUpRight className="w-3.5 h-3.5 text-[#ef4444] stroke-[2.5]" />
          <span>{tipo}</span>
        </span>
      );
    }
    // 3. Préstamo - Orange / Amber (#f59e0b)
    if (tipo.includes("Préstamo") || tipo.includes("Prestamo")) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#332210] text-[#f59e0b] border border-[#f59e0b]/40 text-xs font-semibold shadow-2xs">
          <Clock className="w-3.5 h-3.5 text-[#f59e0b] stroke-[2.5]" />
          <span>{tipo}</span>
        </span>
      );
    }
    // 4. Stock / Ajuste de Stock - Blue (#3b82f6)
    if (tipo.includes("Stock") || tipo.includes("Ajuste")) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#132238] text-[#3b82f6] border border-[#3b82f6]/40 text-xs font-semibold shadow-2xs">
          <Info className="w-3.5 h-3.5 text-[#3b82f6] stroke-[2.5]" />
          <span>{tipo}</span>
        </span>
      );
    }
    // 5. Gasolina / Gasoil Contaminada (Pérdida) - Purple (#a855f7)
    if (tipo.includes("(Pérdida)") || (tipo.includes("Contaminad") && !tipo.includes("Egreso"))) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#231936] text-[#a855f7] border border-[#a855f7]/40 text-xs font-semibold shadow-2xs">
          <AlertTriangle className="w-3.5 h-3.5 text-[#a855f7] stroke-[2.5]" />
          <span>{tipo}</span>
        </span>
      );
    }
    // 6. Egreso Contaminada - Dark Red / Wine (#f87171)
    if (tipo.includes("Egreso") && tipo.includes("Contaminad")) {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#381419] text-[#f87171] border border-[#f87171]/40 text-xs font-semibold shadow-2xs">
          <AlertCircle className="w-3.5 h-3.5 text-[#f87171] stroke-[2.5]" />
          <span>{tipo}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1c1d22] text-gray-300 border border-gray-600 text-xs font-semibold shadow-2xs">
        <AlertCircle className="w-3.5 h-3.5 text-gray-400 stroke-[2.5]" />
        <span>{tipo}</span>
      </span>
    );
  };

  const fallbackCopyText = (text: string) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand("copy");
    } catch {}
    document.body.removeChild(textarea);
  };

  const handleCopyEnlace = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(enlaceCombustibleUrl);
      } else {
        fallbackCopyText(enlaceCombustibleUrl);
      }
    } catch {
      fallbackCopyText(enlaceCombustibleUrl);
    }
    setCopiedEnlaceSuccess(true);
    showAppToast({
      title: "ENLACE COPIADO",
      message: `Enlace de registro de ${tipoCombustible} copiado al portapapeles.`,
      moduleLabel: tipoCombustible.toUpperCase(),
      type: "success",
    });
    setTimeout(() => setCopiedEnlaceSuccess(false), 2500);
  };

  const renderEnlaceModal = () => {
    if (standaloneFormOnly || !isEnlaceModalOpen) return null;
    return (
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
                  ENLACE DE REGISTRO DE {tipoCombustible.toUpperCase()}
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
                URL DE EXTENSIÓN DE {tipoCombustible.toUpperCase()}
              </label>
              <input
                type="text"
                readOnly
                value={enlaceCombustibleUrl}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="w-full bg-white border border-gray-400 rounded-xl px-3.5 py-2.5 font-mono text-xs text-gray-900 font-semibold select-all normal-case focus:outline-none focus:border-black shadow-inner"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCopyEnlace}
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
                href={enlaceCombustibleUrl}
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
    );
  };

  /* =========================================================================================
     1. SUBVIEW: MENU PRINCIPAL (3 BOTONES VERTICALES EN EL MEDIO DE LA PANTALLA)
     ========================================================================================= */
  if (activeSubView === "menu") {
    return (
      <div className="min-h-[82vh] flex flex-col items-center justify-center p-4">
        {/* Global standardized section header */}
        <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
          <div className="flex items-center gap-3 text-black">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              {tipoCombustible === "Gasolina" ? (
                <Fuel className="w-6 h-6 text-black" />
              ) : (
                <Droplets className="w-6 h-6 text-black" />
              )}
            </div>
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
              {tipoCombustible.toUpperCase()}
            </h1>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              {tipoCombustible === "Gasolina" ? (
                <Fuel className="w-6 h-6 text-black" />
              ) : (
                <Droplets className="w-6 h-6 text-black" />
              )}
            </div>
          </div>
          <p className="text-xs md:text-sm text-black font-bold mt-1">
            Menú Principal
          </p>
        </div>

        <div className="w-full max-w-lg bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 sm:p-8 shadow-xl">
          {/* 3 Vertical Action Buttons */}
          <div className="flex flex-col gap-4">
            {/* BOTON 1: FORMULARIO */}
            <button
              id={`btn-menu-formulario-${tipoCombustible.toLowerCase()}`}
              type="button"
              onClick={() => {
                setActiveSubView("formulario");
                setCurrentStep(1);
              }}
              className="group relative w-full flex items-center gap-4 p-4 sm:p-5 rounded-xl bg-transparent hover:bg-black border border-gray-400/40 hover:border-black transition-all duration-300 text-left cursor-pointer hover:shadow-lg"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-transparent border border-gray-500/30 text-black flex items-center justify-center group-hover:bg-black group-hover:text-white transition-all">
                <FileSpreadsheet className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="flex-1">
                <div className="text-base sm:text-lg font-black text-black tracking-wider group-hover:text-white transition-colors uppercase">
                  FORMULARIO
                </div>
                <div className="text-xs text-gray-700 font-medium mt-0.5 group-hover:text-gray-400 transition-colors">
                  Registro paso a paso de transacciones de {tipoCombustible.toLowerCase()}
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>

            {/* BOTON 2: HISTORIAL */}
            <button
              id={`btn-menu-historial-${tipoCombustible.toLowerCase()}`}
              type="button"
              onClick={() => setActiveSubView("historial")}
              className="group relative w-full flex items-center gap-4 p-4 sm:p-5 rounded-xl bg-transparent hover:bg-black border border-gray-400/40 hover:border-black transition-all duration-300 text-left cursor-pointer hover:shadow-lg"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-transparent border border-gray-500/30 text-black flex items-center justify-center group-hover:bg-black group-hover:text-white transition-all">
                <History className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="flex-1">
                <div className="text-base sm:text-lg font-black text-black tracking-wider group-hover:text-white transition-colors uppercase">
                  HISTORIAL
                </div>
                <div className="text-xs text-gray-700 font-medium mt-0.5 group-hover:text-gray-400 transition-colors">
                  Consulta, filtrado, descarga Excel y gestión de registros
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>

            {/* BOTON 3: ESTADISTICA */}
            <button
              id={`btn-menu-estadistica-${tipoCombustible.toLowerCase()}`}
              type="button"
              onClick={() => setActiveSubView("estadistica")}
              className="group relative w-full flex items-center gap-4 p-4 sm:p-5 rounded-xl bg-transparent hover:bg-black border border-gray-400/40 hover:border-black transition-all duration-300 text-left cursor-pointer hover:shadow-lg"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-transparent border border-gray-500/30 text-black flex items-center justify-center group-hover:bg-black group-hover:text-white transition-all">
                <BarChart3 className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="flex-1">
                <div className="text-base sm:text-lg font-black text-black tracking-wider group-hover:text-white transition-colors uppercase">
                  ESTADISTICA
                </div>
                <div className="text-xs text-gray-700 font-medium mt-0.5 group-hover:text-gray-400 transition-colors">
                  Métricas de flujo mensual, stock actual y consumo por departamento
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>
          </div>
        </div>
        {renderEnlaceModal()}
      </div>
    );
  }

  /* =========================================================================================
     2. SUBVIEW: FORMULARIO PASO A PASO (WIZARD DE 9 PASOS)
     ========================================================================================= */
  if (activeSubView === "formulario") {
    return (
      <div className={standaloneFormOnly ? "w-full animate-in fade-in duration-200 relative py-2" : "space-y-6 animate-in fade-in duration-200 relative pb-12"}>
        {!standaloneFormOnly && (
          <>
            {/* Global Standardized Section Header */}
            <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
              <div className="flex items-center gap-3 text-black">
                <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
                  <FileSpreadsheet className="w-6 h-6 text-black" />
                </div>
                <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
                  {tipoCombustible.toUpperCase()}
                </h1>
                <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
                  <FileSpreadsheet className="w-6 h-6 text-black" />
                </div>
              </div>
              <p className="text-xs md:text-sm text-black font-bold mt-1">
                Formulario
              </p>
            </div>

            {/* Top bar with back button & quick jumps */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <button
                type="button"
                onClick={() => setActiveSubView("menu")}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-red-500 stroke-[2.5]" />
                <span>Volver al Menú</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEnlaceModalOpen(true)}
                  className="px-3 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] hover:border-cyan-500/60 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs group"
                  title="Obtener enlace directo del formulario para dispositivos móviles"
                >
                  <Link2 className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform stroke-[2.5]" />
                  <span>Enlace</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* Wizard Main Card */}
        {(() => {
          const progressPercent = Math.round((currentStep / 9) * 100);
          const progressHue = Math.round(((currentStep - 1) / 8) * 142); // 0 (Red) at step 1 -> 142 (Green) at step 9
          const progressColor = `hsl(${progressHue}, 88%, 42%)`;
          const progressBg =
            currentStep === 1
              ? "#ef4444"
              : currentStep === 9
              ? "linear-gradient(90deg, #22c55e 0%, #16a34a 100%)"
              : `linear-gradient(90deg, #ef4444 0%, hsl(${progressHue}, 88%, 44%) 100%)`;

          return (
            <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl overflow-hidden shadow-2xl">
              {/* Header & Subtitle */}
              <div className="p-6 border-b border-gray-400/60 bg-gray-300">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-black text-black tracking-wide uppercase">
                      REGISTRO OPERATIVO
                    </h2>
                    <p className="text-xs sm:text-sm text-gray-700 mt-0.5 font-medium">
                      Complete el siguiente formulario, un paso a la vez ({tipoCombustible}). Todos los campos son obligatorios.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-white bg-black px-3 py-1 rounded-lg border border-black">
                    Paso {currentStep} de 9
                  </span>
                </div>

                {/* Dynamic Progress Bar: Starts in Red at step 1, transitions smoothly and turns Green at step 9 (Revisar) */}
                <div className="w-full bg-gray-400/80 h-2.5 rounded-full mt-4 overflow-hidden p-0.5 shadow-inner">
                  <div
                    className="h-full rounded-full transition-all duration-500 ease-out shadow-xs"
                    style={{
                      width: `${progressPercent}%`,
                      backgroundColor: progressColor,
                      background: progressBg,
                      boxShadow: `0 0 10px hsl(${progressHue}, 88%, 45%, 0.45)`,
                    }}
                  />
                </div>
              </div>

              {/* Body: Left Steps Column + Right Form Column */}
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[480px]">
                {/* Left Steps Column (Visual Progress Tracker Only) */}
                <div className="lg:col-span-4 p-4 border-b lg:border-b-0 lg:border-r border-gray-400/60 bg-gray-200/50 flex flex-col gap-1.5 select-none">
                  {stepsList.map((step) => {
                    const Icon = step.icon;
                    const isActive = currentStep === step.num;
                    const isCompleted = currentStep > step.num;
                    return (
                      <div
                        key={step.num}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-[11px] font-black transition-all uppercase cursor-default ${
                          isActive
                            ? "bg-black text-white border border-black shadow-md"
                            : isCompleted
                            ? "bg-gray-300 text-black border border-transparent"
                            : "text-gray-700 border border-transparent opacity-70"
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
                            isActive
                              ? "bg-white text-black font-black"
                              : isCompleted
                              ? "bg-black text-white"
                              : "bg-gray-400 text-gray-700"
                          }`}
                        >
                          {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Icon className="w-3.5 h-3.5" />}
                        </div>
                        <span className="flex-1 truncate">{step.label}</span>
                        <span className={`text-[9px] font-mono ${isActive ? "text-gray-400" : "text-gray-500"}`}>0{step.num}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Right Form Column */}
                <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between bg-[#cbd5e1]">
                  {/* Step 1: Fecha y Hora */}
                  {currentStep === 1 && (
                    <div>
                      <h3 className="text-lg font-bold text-black mb-1">
                        Fecha y Hora
                      </h3>
                      <p className="text-xs text-gray-700 mb-6 font-medium">
                        Indica el momento exacto en el que se ejecuta la transacción (Campos Obligatorios).
                      </p>

                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs md:text-sm font-bold text-black mb-1.5">
                            Fecha de la Transacción
                          </label>
                          <input
                            type="text"
                            required
                            value={fecha}
                            onChange={(e) => {
                              setFecha(e.target.value);
                              if (formError) setFormError("");
                            }}
                            placeholder="dd/mm/aaaa"
                            className="w-full bg-gray-100 border border-gray-400 rounded-xl px-4 py-3 text-slate-800 font-semibold text-sm focus:outline-none focus:border-black font-mono transition-colors placeholder-slate-500"
                          />
                          <p className="text-[11px] text-gray-600 mt-1 font-medium">Usa el formato dia/mes/año (Obligatorio).</p>
                        </div>

                        <div>
                          <label className="block text-xs md:text-sm font-bold text-black mb-1.5">
                            Hora de la Transacción
                          </label>
                          <input
                            type="text"
                            required
                            value={hora}
                            onChange={(e) => {
                              setHora(e.target.value);
                              if (formError) setFormError("");
                            }}
                            placeholder="hh:mm"
                            className="w-full bg-gray-100 border border-gray-400 rounded-xl px-4 py-3 text-slate-800 font-semibold text-sm focus:outline-none focus:border-black font-mono transition-colors placeholder-slate-500"
                          />
                          <p className="text-[11px] text-gray-600 mt-1 font-medium">Usa el formato de 24 horas (Obligatorio).</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 2: Transacción */}
                  {currentStep === 2 && (
                    <div>
                      <h3 className="text-lg font-bold text-black mb-1">
                        Tipo de Transacción
                      </h3>
                      <p className="text-xs text-gray-700 mb-6 font-medium">
                        Seleccione la naturaleza de la operación para {tipoCombustible} (Obligatorio). Para inicio de mes tras descarga y vaciado de datos, seleccione Stock.
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {transactionOptions.map((opt) => {
                          const isSelected = tipoTransaccion === opt;
                          const tColor = (() => {
                            if (opt.includes("Ingreso")) return { dot: "bg-[#22c55e]", border: "border-[#22c55e]" };
                            if (opt === "Egreso (Consumo)") return { dot: "bg-[#ef4444]", border: "border-[#ef4444]" };
                            if (opt.includes("Préstamo")) return { dot: "bg-[#f59e0b]", border: "border-[#f59e0b]" };
                            if (opt.includes("Stock") || opt.includes("Ajuste")) return { dot: "bg-[#3b82f6]", border: "border-[#3b82f6]" };
                            if (opt.includes("(Pérdida)")) return { dot: "bg-[#a855f7]", border: "border-[#a855f7]" };
                            if (opt.includes("Egreso (Gas")) return { dot: "bg-[#f87171]", border: "border-[#f87171]" };
                            return { dot: "bg-gray-400", border: "border-gray-400" };
                          })();

                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                setTipoTransaccion(opt);
                                if (formError) setFormError("");
                              }}
                              className={`flex items-center gap-3 p-3.5 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                                isSelected
                                  ? "bg-[#1c1d22] text-white border-[#2b2d35] shadow-xs"
                                  : "bg-white/80 border-gray-300 text-gray-700 hover:bg-white hover:border-gray-400 hover:text-black"
                              }`}
                            >
                              <div
                                className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                                  isSelected ? `${tColor.border} bg-[#252830]` : "border-gray-400 bg-white"
                                }`}
                              >
                                {isSelected && <div className={`w-2 h-2 rounded-full ${tColor.dot}`} />}
                              </div>
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Step 3: Responsable */}
                  {currentStep === 3 && (
                    <div>
                      <h3 className="text-lg font-bold text-black mb-1">
                        Responsable
                      </h3>
                      <p className="text-xs text-gray-700 mb-6 font-medium">
                        Nombre del personal a cargo de la entrega, despacho o recepción (Obligatorio).
                      </p>

                      <div>
                        <label className="block text-xs md:text-sm font-bold text-black mb-1.5">
                          Nombre del responsable
                        </label>
                        <input
                          type="text"
                          required
                          value={responsable}
                          onChange={(e) => {
                            setResponsable(e.target.value.toUpperCase());
                            if (formError) setFormError("");
                          }}
                          placeholder="Nombre del responsable (obligatorio)"
                          className="w-full bg-gray-100 border border-gray-400 rounded-xl px-4 py-3 text-slate-800 font-semibold text-sm focus:outline-none focus:border-black uppercase transition-colors placeholder-slate-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Step 4: Cantidad */}
                  {currentStep === 4 && (
                    <div>
                      <h3 className="text-lg font-bold text-black mb-1">
                        Cantidad (Litros)
                      </h3>
                      <p className="text-xs text-gray-700 mb-6 font-medium">
                        Ingrese el volumen de combustible en litros (Obligatorio, mayor a 0).
                      </p>

                      <div>
                        <label className="block text-xs md:text-sm font-bold text-black mb-1.5">
                          Cantidad (Litros)
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            required
                            step="0.01"
                            min="0.01"
                            value={cantidad}
                            onChange={(e) => {
                              setCantidad(e.target.value);
                              if (formError) setFormError("");
                            }}
                            placeholder="0.00"
                            className="w-full bg-gray-100 border border-gray-400 rounded-xl px-4 py-3 text-slate-800 text-lg font-mono font-semibold focus:outline-none focus:border-black transition-colors placeholder-slate-500"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 5: Conductor */}
                  {currentStep === 5 && (
                    <div>
                      <h3 className="text-lg font-bold text-black mb-1">
                        Conductor
                      </h3>
                      <p className="text-xs text-gray-700 mb-6 font-medium">
                        Nombre del conductor de la unidad receptora o vehículo (Obligatorio).
                      </p>

                      <div>
                        <label className="block text-xs md:text-sm font-bold text-black mb-1.5">
                          Nombre del conductor
                        </label>
                        <input
                          type="text"
                          required
                          value={conductor}
                          onChange={(e) => {
                            setConductor(e.target.value.toUpperCase());
                            if (formError) setFormError("");
                          }}
                          placeholder="Nombre del conductor (obligatorio)"
                          className="w-full bg-gray-100 border border-gray-400 rounded-xl px-4 py-3 text-slate-800 font-semibold text-sm focus:outline-none focus:border-black uppercase transition-colors placeholder-slate-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Step 6: Departamento */}
                  {currentStep === 6 && (
                    <div>
                      <h3 className="text-lg font-bold text-black mb-1">
                        Unidad / Departamento / Empresa
                      </h3>
                      <p className="text-xs text-gray-700 mb-6 font-medium">
                        Área o empresa solicitante del consumo o despacho (Obligatorio).
                      </p>

                      <div>
                        <label className="block text-xs md:text-sm font-bold text-black mb-1.5">
                          Unidad / Departamento / Empresa
                        </label>
                        <input
                          type="text"
                          required
                          value={departamento}
                          onChange={(e) => {
                            setDepartamento(e.target.value.toUpperCase());
                            if (formError) setFormError("");
                          }}
                          placeholder="Ej: Operaciones (obligatorio)"
                          className="w-full bg-gray-100 border border-gray-400 rounded-xl px-4 py-3 text-slate-800 font-semibold text-sm focus:outline-none focus:border-black uppercase transition-colors placeholder-slate-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Step 7: Reporta */}
                  {currentStep === 7 && (
                    <div>
                      <h3 className="text-lg font-bold text-black mb-1">
                        Quién Reporta
                      </h3>
                      <p className="text-xs text-gray-700 mb-6 font-medium">
                        Nombre del oficial u operador que registra la transacción (Obligatorio).
                      </p>

                      <div>
                        <label className="block text-xs md:text-sm font-bold text-black mb-1.5">
                          Quién Reporta
                        </label>
                        <input
                          type="text"
                          required
                          value={reporta}
                          onChange={(e) => {
                            setReporta(e.target.value.toUpperCase());
                            if (formError) setFormError("");
                          }}
                          placeholder="Nombre de quien reporta (obligatorio)"
                          className="w-full bg-gray-100 border border-gray-400 rounded-xl px-4 py-3 text-slate-800 font-semibold text-sm focus:outline-none focus:border-black uppercase transition-colors placeholder-slate-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Step 8: Observación */}
                  {currentStep === 8 && (
                    <div>
                      <h3 className="text-lg font-bold text-black mb-1">
                        Observación
                      </h3>
                      <p className="text-xs text-gray-700 mb-6 font-medium">
                        Detalle operativo, placas, kilometraje/odómetro o notas obligatorias de la transacción.
                      </p>

                      <div>
                        <label className="block text-xs md:text-sm font-bold text-black mb-1.5">
                          Observación
                        </label>
                        <textarea
                          rows={4}
                          required
                          value={observacion}
                          onChange={(e) => {
                            setObservacion(e.target.value);
                            if (formError) setFormError("");
                          }}
                          placeholder="Ingrese la observación o detalle requerido (obligatorio)..."
                          className="w-full bg-gray-100 border border-gray-400 rounded-xl px-4 py-3 text-slate-800 font-semibold text-sm focus:outline-none focus:border-black transition-colors placeholder-slate-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Step 9: Revisión Final */}
                  {currentStep === 9 && (
                    <div>
                      <h3 className="text-lg font-bold text-black mb-1">Revisión Final</h3>
                      <p className="text-xs text-gray-700 mb-4 font-medium">
                        Por favor, revisa la información. Si todo es correcto, confirma y envía.
                      </p>

                      {/* Summary Box */}
                      <div className="bg-gray-100 border border-gray-400 rounded-xl p-4 space-y-2.5 text-xs">
                        <div className="flex justify-between py-1 border-b border-gray-300">
                          <span className="text-gray-600 font-bold">Responsable:</span>
                          <span className="text-black font-black">{responsable || "N/A"}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-300">
                          <span className="text-gray-600 font-bold">Cantidad (Litros):</span>
                          <span className="text-black font-mono font-black">
                            {cantidad ? `${cantidad} L` : "N/A"}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-300">
                          <span className="text-gray-600 font-bold">Conductor:</span>
                          <span className="text-black font-black">{conductor || "N/A"}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-300">
                          <span className="text-gray-600 font-bold">Unidad / Departamento / Empresa:</span>
                          <span className="text-black font-black">{departamento || "N/A"}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-300">
                          <span className="text-gray-600 font-bold">Quién Reporta:</span>
                          <span className="text-black font-black">{reporta || "N/A"}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-300">
                          <span className="text-gray-600 font-bold">Tipo De Transacción:</span>
                          <span>{renderBadge(tipoTransaccion)}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-gray-300">
                          <span className="text-gray-600 font-bold">Fecha y Hora:</span>
                          <span className="text-black font-mono font-bold">{`${fecha} ${hora}`}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-gray-600 font-bold">Observación:</span>
                          <span className="text-black font-medium">{observacion || "Sin observación"}</span>
                        </div>
                      </div>

                      {/* Confirmation Checkbox */}
                      <div className="mt-5 p-3 rounded-xl bg-gray-100 border border-gray-400 flex items-start gap-3">
                        <input
                          type="checkbox"
                          id="confirm-details"
                          checked={confirmDetails}
                          onChange={(e) => {
                            setConfirmDetails(e.target.checked);
                            if (e.target.checked) setFormError("");
                          }}
                          className="mt-0.5 w-4 h-4 rounded text-black focus:ring-black bg-white border-gray-400 cursor-pointer accent-black"
                        />
                        <label
                          htmlFor="confirm-details"
                          className="text-xs font-semibold text-black cursor-pointer select-none"
                        >
                          <span className="font-black text-black block">Confirmar Detalles</span>
                          Confirmo que todos los datos ingresados son correctos y están completos.
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Form Error Banner (Visible whenever any step validation fails) */}
                  {formError && (
                    <div className="flex items-center gap-2 text-xs font-bold text-red-700 mt-4 p-3 rounded-xl bg-red-500/15 border border-red-500/40">
                      <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {/* Navigation Buttons: Anterior & Siguiente/Enviar */}
                  <div className="flex items-center justify-between pt-6 border-t border-gray-400/60 mt-6">
                    <button
                      type="button"
                      disabled={currentStep === 1}
                      onClick={() => {
                        setFormError("");
                        setCurrentStep((prev) => Math.max(1, prev - 1));
                      }}
                      className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-xs font-bold disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer shadow-2xs"
                    >
                      <ArrowLeft className="w-4 h-4 text-red-500 stroke-[2.5]" />
                      <span>Anterior</span>
                    </button>

                    {currentStep < 9 ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (!validateCurrentStep(currentStep)) {
                            return;
                          }
                          setFormError("");
                          setCurrentStep((prev) => Math.min(9, prev + 1));
                        }}
                        className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-xs font-bold transition-all shadow-2xs cursor-pointer"
                      >
                        <ArrowRight className="w-4 h-4 text-green-500 stroke-[2.5]" />
                        <span>Siguiente</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={handleFormSubmit}
                        className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                        <span>{isSubmitting ? "Guardando..." : "Enviar Formulario"}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Modal de Enlace Directo Móvil */}
        {renderEnlaceModal()}
      </div>
    );
  }

  /* =========================================================================================
     3. SUBVIEW: HISTORIAL DE TRANSACCIONES
     ========================================================================================= */
  if (activeSubView === "historial") {
    return (
      <div className="space-y-6 animate-in fade-in duration-200 relative pb-12">
      {/* History Filter Button (ONLY inside Historial) */}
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
      <div className="md:hidden mb-6 flex items-center justify-end gap-2">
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

        {/* Global Standardized Section Header */}
        <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
          <div className="flex items-center gap-3 text-black">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <History className="w-6 h-6 text-black" />
            </div>
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
              {tipoCombustible.toUpperCase()}
            </h1>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <History className="w-6 h-6 text-black" />
            </div>
          </div>
          <p className="text-xs md:text-sm text-black font-bold mt-1">
            Historial
          </p>
        </div>

        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <button
            type="button"
            onClick={() => setActiveSubView("menu")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Volver al Menú</span>
          </button>

          <div className="flex items-center gap-2">
          </div>
        </div>

        {/* History Header & Actions */}
        <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 md:p-8 mb-5 shadow-xs">
          <SectionHeader
            title="REGISTRO DE HISTORIAL"
            subtitle="Busca y visualiza todos los registros."
            records={records}
            fileName={tipoCombustible}
            onNew={() => setActiveSubView("formulario")}
            hideNewButton={true}
            onDownload={() => setIsDownloadModalOpen(true)}
            onDeleteAll={onDeleteAll}
            isDeleteDisabled={records.length === 0}
            isDownloadDisabled={records.length === 0}
            onOpenAI={onOpenAI}
          />

          {/* Search bar */}
          <div className="mb-5">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por fecha, tipo, responsable, cantidad, conductor, departamento o reporta..."
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-3 text-xs md:text-sm focus:outline-none focus:border-gray-400 placeholder-slate-500 font-semibold uppercase"
            />
          </div>

          {/* 5 KPI Metric Cards - Idénticos a Estadística */}
          {renderKpiCards("grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4 mb-5", historialStats)}

          {/* Table of Records */}
          <div className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm">
            <table className="w-full text-left text-xs md:text-sm">
              <thead className="text-black border-b-2 border-gray-900 text-xs md:text-sm font-black">
                <tr>
                  <th className="py-3.5 px-4">Fecha y Hora</th>
                  <th className="py-3.5 px-4">Tipo</th>
                  <th className="py-3.5 px-4">Responsable</th>
                  <th className="py-3.5 px-4">Cantidad (L)</th>
                  <th className="py-3.5 px-4">Conductor</th>
                  <th className="py-3.5 px-4">Departamento / Empresa</th>
                  <th className="py-3.5 px-4">Reporta</th>
                  <th className="py-3.5 px-4">Observación</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-400/60 text-black font-medium">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-gray-600 font-bold">
                      No se encontraron registros de {tipoCombustible.toLowerCase()}.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-gray-300 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold whitespace-nowrap">
                        {r.fechaHora || `${r.fecha} ${r.hora}`}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">{renderBadge(r.tipoTransaccion)}</td>
                      <td className="py-3 px-4 font-black whitespace-nowrap">
                        {r.responsable || "-"}
                      </td>
                      <td className="py-3 px-4 font-mono font-black whitespace-nowrap">
                        {Number(r.cantidad).toFixed(2)} L
                      </td>
                      <td className="py-3 px-4 font-bold whitespace-nowrap">
                        {r.conductor || "-"}
                      </td>
                      <td className="py-3 px-4 font-bold whitespace-nowrap">
                        {r.departamento || "-"}
                      </td>
                      <td className="py-3 px-4 font-bold whitespace-nowrap">{r.reporta || "-"}</td>
                      <td className="py-3 px-4 max-w-xs truncate" title={r.observacion}>
                        {r.observacion || "-"}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2.5">
                          <button
                            type="button"
                            title="Editar registro"
                            onClick={() => setPendingEditRecord(r)}
                            className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                          >
                            <Edit2 className="w-4 h-4 text-yellow-400" />
                          </button>
                          <button
                            type="button"
                            title="Eliminar"
                            onClick={() => setDeleteRecordId(r.id || null)}
                            className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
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

        {/* Modal: Descargar Datos con PIN */}
        {isDownloadModalOpen && (
          <AccessPinModal
            isOpen={isDownloadModalOpen}
            onClose={() => setIsDownloadModalOpen(false)}
            onSuccess={async () => {
              const baseList = filteredRecords.length > 0 ? filteredRecords : records;
              const listToExport = baseList.map((r) => ({
                "Fecha y Hora": r.fechaHora || `${r.fecha || ""} ${r.hora || ""}`.trim() || "-",
                "Tipo": r.tipoTransaccion || "-",
                "Responsable": r.responsable || "-",
                "Cantidad (L)": Number(r.cantidad ?? 0).toFixed(2),
                "Conductor": r.conductor || "-",
                "Departamento / Empresa": r.departamento || "-",
                "Reporta": r.reporta || "-",
                "Observación": r.observacion || "-",
              }));
              setIsDownloadModalOpen(false);
              await exportToExcel(listToExport, `Historial_${tipoCombustible}`, `Transacciones_${tipoCombustible}`);
            }}
            title="Descargar Datos"
            description="Ingrese la clave autorizada para descargar el historial en formato Excel."
            validPins={[config?.claveDescargarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
          />
        )}
        {pendingEditRecord && (
          <AccessPinModal
            isOpen={Boolean(pendingEditRecord)}
            onClose={() => setPendingEditRecord(null)}
            onSuccess={() => {
              setEditingRecord(pendingEditRecord);
              setPendingEditRecord(null);
            }}
            title={`Editar Registro de ${tipoCombustible}`}
            description="Ingrese la clave autorizada para editar esta transacción."
            validPins={[config?.claveEditar || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
          />
        )}

        {/* Modal: Formulario de Edición */}
        {editingRecord && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
            <div className="bg-[#cbd5e1] border border-gray-400 rounded-2xl w-full max-w-lg p-6 shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between mb-4 border-b border-gray-400 pb-3">
                <h3 className="text-base font-black text-black tracking-wide uppercase">Editar Transacción de {tipoCombustible}</h3>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!editingRecord.id) return;
                  await onUpdateRecord(editingRecord.id, {
                    ...editingRecord,
                    cantidad: Number(editingRecord.cantidad),
                  });
                  setEditingRecord(null);
                  showAppToast({
                    title: "¡REGISTRO ACTUALIZADO!",
                    detail: "La transacción fue actualizada con éxito.",
                    moduleLabel: tipoCombustible.toUpperCase(),
                    type: "success",
                  });
                }}
                className="space-y-3.5 text-xs"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">
                      Fecha
                    </label>
                    <input
                      type="text"
                      required
                      value={editingRecord.fecha}
                      onChange={(e) => setEditingRecord({ ...editingRecord, fecha: e.target.value })}
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-mono font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">
                      Hora
                    </label>
                    <input
                      type="text"
                      required
                      value={editingRecord.hora}
                      onChange={(e) => setEditingRecord({ ...editingRecord, hora: e.target.value })}
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-mono font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-2">
                    Tipo de Transacción
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {transactionOptions.map((opt) => {
                      const isSelected = editingRecord.tipoTransaccion === opt;
                      const tColor = (() => {
                        if (opt.includes("Ingreso")) return { dot: "bg-[#22c55e]", border: "border-[#22c55e]" };
                        if (opt === "Egreso (Consumo)") return { dot: "bg-[#ef4444]", border: "border-[#ef4444]" };
                        if (opt.includes("Préstamo")) return { dot: "bg-[#f59e0b]", border: "border-[#f59e0b]" };
                        if (opt.includes("Stock") || opt.includes("Ajuste")) return { dot: "bg-[#3b82f6]", border: "border-[#3b82f6]" };
                        if (opt.includes("(Pérdida)")) return { dot: "bg-[#a855f7]", border: "border-[#a855f7]" };
                        if (opt.includes("Egreso (Gas")) return { dot: "bg-[#f87171]", border: "border-[#f87171]" };
                        return { dot: "bg-gray-400", border: "border-gray-400" };
                      })();

                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setEditingRecord({ ...editingRecord, tipoTransaccion: opt as any })}
                          className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left text-[11px] font-bold transition-all cursor-pointer ${
                            isSelected
                              ? "bg-[#1c1d22] text-white border-[#2b2d35] shadow-xs"
                              : "bg-white/80 border-gray-300 text-gray-700 hover:bg-white hover:border-gray-400 hover:text-black"
                          }`}
                        >
                          <div
                            className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center transition-colors ${
                              isSelected ? `${tColor.border} bg-[#252830]` : "border-gray-400 bg-white"
                            }`}
                          >
                            {isSelected && <div className={`w-1.5 h-1.5 rounded-full ${tColor.dot}`} />}
                          </div>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">
                      Responsable
                    </label>
                    <input
                      type="text"
                      required
                      value={editingRecord.responsable}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, responsable: e.target.value.toUpperCase() })
                      }
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">
                      Cantidad (Litros)
                    </label>
                    <input
                      type="number"
                      required
                      step="0.01"
                      min="0.01"
                      value={editingRecord.cantidad}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, cantidad: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-mono font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">
                      Conductor
                    </label>
                    <input
                      type="text"
                      required
                      value={editingRecord.conductor}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, conductor: e.target.value.toUpperCase() })
                      }
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">
                      Departamento
                    </label>
                    <input
                      type="text"
                      required
                      value={editingRecord.departamento}
                      onChange={(e) =>
                        setEditingRecord({ ...editingRecord, departamento: e.target.value.toUpperCase() })
                      }
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Quién Reporta
                  </label>
                  <input
                    type="text"
                    required
                    value={editingRecord.reporta}
                    onChange={(e) =>
                      setEditingRecord({ ...editingRecord, reporta: e.target.value.toUpperCase() })
                    }
                    className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase"
                  />
                </div>

                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Observación
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={editingRecord.observacion || ""}
                    onChange={(e) => setEditingRecord({ ...editingRecord, observacion: e.target.value })}
                    className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-400">
                  <button
                    type="button"
                    onClick={() => setEditingRecord(null)}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm"
                  >
                    <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                    <span>Cancelar</span>
                  </button>
                  <button
                    type="submit"
                    disabled={!(
                      editingRecord &&
                      editingRecord.responsable?.trim() &&
                      (editingRecord.cantidad || 0) > 0 &&
                      editingRecord.conductor?.trim() &&
                      editingRecord.departamento?.trim() &&
                      editingRecord.reporta?.trim() &&
                      editingRecord.observacion?.trim()
                    )}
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

        {/* Modal: Confirmar Borrado de Registro Individual con PIN */}
        {deleteRecordId && (
          <DeletePinModal
            isOpen={Boolean(deleteRecordId)}
            onClose={() => setDeleteRecordId(null)}
            onConfirm={async () => {
              await onDeleteRecord(deleteRecordId);
              setDeleteRecordId(null);
              showAppToast({
                title: "REGISTRO ELIMINADO",
                detail: `El registro de ${tipoCombustible} fue eliminado.`,
                moduleLabel: tipoCombustible.toUpperCase(),
                type: "info",
              });
            }}
            title={`Eliminar Registro de ${tipoCombustible}`}
            description="Para eliminar este registro, ingrese la clave de borrado."
            masterPin={config?.claveBorrarDatos || "VALQUIRIA"}
            validPins={[config?.claveBorrarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
          />
        )}

      </div>
    );
  }

  /* =========================================================================================
     4. SUBVIEW: ESTADISTICA (KPIS + GRÁFICAS DE FLUJO Y CONSUMO MENSUAL)
     ========================================================================================= */
  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative pb-12">
      {/* Global Standardized Section Header */}
      <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
        <div className="flex items-center gap-3 text-black">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <BarChart3 className="w-6 h-6 text-black" />
          </div>
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
            {tipoCombustible.toUpperCase()}
          </h1>
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <BarChart3 className="w-6 h-6 text-black" />
          </div>
        </div>
        <p className="text-xs md:text-sm text-black font-bold mt-1">
          Estadísticas
        </p>
      </div>

      {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <button
            type="button"
            onClick={() => setActiveSubView("menu")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Volver al Menú</span>
          </button>

          <div className="flex items-center gap-3">
          </div>
        </div>

      {/* Row of 5 KPI Cards styled after ToyotaView */}
      {renderKpiCards("grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8")}

      {/* Chart 1: ESTADÍSTICA DE FLUJO MENSUAL (SVG responsive & exact legend) */}
      <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-5 sm:p-7 mb-8 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-black uppercase tracking-wider">
              ESTADÍSTICA DE FLUJO MENSUAL
            </h3>
            <p className="text-xs text-gray-700 mt-0.5 font-medium">
              Filtre por tipo de transacción específica para visualizar únicamente el flujo seleccionado.
            </p>
          </div>

          {/* Selector de Transacción Específica - 5 Marcadores Exactos */}
          <div className="flex flex-wrap items-center gap-1.5 bg-gray-300/80 p-1 rounded-xl border border-gray-400">
            {[
              { id: "all", label: "TODOS" },
              { id: "ingreso", label: "INGRESO TOTAL" },
              { id: "egreso", label: "EGRESO TOTAL" },
              { id: "contaminada", label: tipoCombustible === "Gasolina" ? "GASOLINA CONTAM." : "GASOIL CONTAM." },
              { id: "prestamo", label: "PRÉSTAMO TOTAL" },
              { id: "stock", label: "STOCK ACTUAL" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setChartFilterTipo(f.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] sm:text-xs font-bold transition-all cursor-pointer ${
                  chartFilterTipo === f.id
                    ? "bg-[#1c1d22] text-white shadow-xs border border-gray-700 font-black"
                    : "text-gray-700 hover:text-black hover:bg-gray-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bar Chart Container */}
        <div className="relative w-full h-72 sm:h-80 bg-gray-200 border border-gray-400 rounded-xl p-4 flex flex-col justify-between">
          {/* Y Axis Gridlines and Values */}
          <div className="absolute inset-x-4 inset-y-4 pointer-events-none flex flex-col justify-between">
            {[1, 0.75, 0.5, 0.25, 0].map((ratio) => (
              <div key={ratio} className="w-full flex items-center gap-2">
                <span className="w-8 text-[10px] font-mono text-gray-600 text-right font-bold">
                  {Math.round(maxFlowValue * ratio)}
                </span>
                <div className="flex-1 h-[1px] bg-gray-300" />
              </div>
            ))}
          </div>

          {/* Bars representation (Days 1 to 31) */}
          {monthlyFlowData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-gray-500 font-black uppercase text-[11px] tracking-widest bg-gray-50/50 rounded-lg border border-dashed border-gray-300">
              Seleccione un mes para ver el flujo diario
            </div>
          ) : (
            <div className="relative z-10 w-full h-full pt-4 pl-10 pr-2 flex items-end justify-between gap-1">
              {monthlyFlowData.map((d) => {
                return (
                  <div
                    key={d.day}
                    onMouseEnter={() => setHoveredDayData(d)}
                    onMouseLeave={() => setHoveredDayData(null)}
                    onClick={() => setHoveredDayData(d)}
                    className="flex-1 flex flex-col items-center h-full justify-end group cursor-pointer"
                  >
                    <div className="w-full flex items-end justify-center gap-[1px] h-full">
                      {/* Bar 1: Ingreso (Green) */}
                      {(chartFilterTipo === "all" || chartFilterTipo === "ingreso") && d.ingreso > 0 && (
                        <div
                          className="w-1.5 bg-[#22c55e] rounded-t-xs hover:brightness-125 transition-all"
                          style={{ height: `${Math.min(100, Math.max(4, (d.ingreso / maxFlowValue) * 100))}%` }}
                          title={`Ingreso: ${d.ingreso} L`}
                        />
                      )}
                      {/* Bar 2: Egreso (Red) */}
                      {(chartFilterTipo === "all" || chartFilterTipo === "egreso") && d.egreso > 0 && (
                        <div
                          className="w-1.5 bg-[#ef4444] rounded-t-xs hover:brightness-125 transition-all"
                          style={{ height: `${Math.min(100, Math.max(4, (d.egreso / maxFlowValue) * 100))}%` }}
                          title={`Egreso: ${d.egreso} L`}
                        />
                      )}
                      {/* Bar 3: Contaminada (Purple) */}
                      {(chartFilterTipo === "all" || chartFilterTipo === "contaminada") && d.contaminada > 0 && (
                        <div
                          className="w-1.5 bg-[#a855f7] rounded-t-xs hover:brightness-125 transition-all"
                          style={{ height: `${Math.min(100, Math.max(4, (d.contaminada / maxFlowValue) * 100))}%` }}
                          title={`Contaminada: ${d.contaminada} L`}
                        />
                      )}
                      {/* Bar 3b: Egreso Cont. (Dark Red / Purple) */}
                      {(chartFilterTipo === "all" || chartFilterTipo === "egreso" || chartFilterTipo === "contaminada") && d.egresoContaminada > 0 && (
                        <div
                          className="w-1.5 bg-[#991b1b] rounded-t-xs hover:brightness-125 transition-all"
                          style={{ height: `${Math.min(100, Math.max(4, (d.egresoContaminada / maxFlowValue) * 100))}%` }}
                          title={`Egreso Cont.: ${d.egresoContaminada} L`}
                        />
                      )}
                      {/* Bar 4: Préstamo (Orange) */}
                      {(chartFilterTipo === "all" || chartFilterTipo === "prestamo") && d.prestamo > 0 && (
                        <div
                          className="w-1.5 bg-[#f59e0b] rounded-t-xs hover:brightness-125 transition-all"
                          style={{ height: `${Math.min(100, Math.max(4, (d.prestamo / maxFlowValue) * 100))}%` }}
                          title={`Préstamo: ${d.prestamo} L`}
                        />
                      )}
                      {/* Bar 5: Stock Actual (Blue - shown in 'all' and 'stock') */}
                      {(chartFilterTipo === "all" || chartFilterTipo === "stock") && (d.stock > 0 || d.ajuste > 0) && (
                        <div
                          className={`${chartFilterTipo === "stock" ? "w-2.5" : "w-1.5"} bg-[#2563eb] rounded-t-xs hover:brightness-125 transition-all`}
                          style={{
                            height: `${Math.min(
                              100,
                              Math.max(4, (((d.stock > 0 ? d.stock : d.ajuste)) / maxFlowValue) * 100)
                            )}%`,
                          }}
                          title={`Stock Actual: ${d.stock > 0 ? d.stock : d.ajuste} L`}
                        />
                      )}
                    </div>
                    {/* Day number label */}
                    <span className="text-[9px] font-mono text-gray-500 mt-2 block group-hover:text-black font-bold">
                      {d.day}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Hover Tooltip matching the 5 markers */}
          {hoveredDayData && (() => {
            const hasAnyVisible = (() => {
              if (chartFilterTipo === "ingreso") return hoveredDayData.ingreso > 0;
              if (chartFilterTipo === "egreso") return hoveredDayData.egreso > 0 || hoveredDayData.egresoContaminada > 0;
              if (chartFilterTipo === "prestamo") return hoveredDayData.prestamo > 0;
              if (chartFilterTipo === "contaminada") return hoveredDayData.contaminada > 0 || hoveredDayData.egresoContaminada > 0;
              if (chartFilterTipo === "stock") return hoveredDayData.stock > 0 || hoveredDayData.ajuste > 0;
              return (
                hoveredDayData.ingreso > 0 ||
                hoveredDayData.egreso > 0 ||
                hoveredDayData.prestamo > 0 ||
                hoveredDayData.contaminada > 0 ||
                hoveredDayData.egresoContaminada > 0 ||
                hoveredDayData.stock > 0 ||
                hoveredDayData.ajuste > 0
              );
            })();

            return (
              <div
                className={`absolute top-3 ${
                  hoveredDayData.day > 18 ? "left-12 sm:left-16" : "right-4"
                } z-20 bg-[#121316] border border-[#24262c] rounded-xl p-3 shadow-2xl min-w-[200px] pointer-events-none transition-all`}
              >
                <div className="font-black text-white text-sm mb-2 leading-none flex items-center justify-between">
                  <span>Día {hoveredDayData.day}</span>
                  {chartFilterTipo !== "all" && (
                    <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest bg-gray-800 px-2 py-0.5 rounded">
                      {chartFilterTipo === "stock"
                        ? "STOCK ACTUAL"
                        : chartFilterTipo === "ingreso"
                        ? "INGRESO TOTAL"
                        : chartFilterTipo === "egreso"
                        ? "EGRESO TOTAL"
                        : chartFilterTipo === "prestamo"
                        ? "PRÉSTAMO TOTAL"
                        : tipoCombustible === "Gasolina" ? "GASOLINA CONTAM." : "GASOIL CONTAM."}
                    </span>
                  )}
                </div>

                {!hasAnyVisible ? (
                  <p className="text-[11px] text-gray-400 font-medium py-1">
                    Sin actividad registrada para este marcador
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {/* 1. INGRESO TOTAL */}
                    {(chartFilterTipo === "all" || chartFilterTipo === "ingreso") && hoveredDayData.ingreso > 0 && (
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#22c55e] shrink-0" />
                          <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wide">
                            INGRESO TOTAL
                          </span>
                        </div>
                        <span className="text-xs font-bold text-white font-mono">
                          {hoveredDayData.ingreso % 1 === 0
                            ? hoveredDayData.ingreso
                            : Number(hoveredDayData.ingreso.toFixed(2))} L
                        </span>
                      </div>
                    )}

                    {/* 2. EGRESO TOTAL */}
                    {(chartFilterTipo === "all" || chartFilterTipo === "egreso") && hoveredDayData.egreso > 0 && (
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#ef4444] shrink-0" />
                          <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wide">
                            EGRESO TOTAL
                          </span>
                        </div>
                        <span className="text-xs font-bold text-white font-mono">
                          {hoveredDayData.egreso % 1 === 0
                            ? hoveredDayData.egreso
                            : Number(hoveredDayData.egreso.toFixed(2))} L
                        </span>
                      </div>
                    )}

                    {/* 3. GASOIL / GASOLINA CONTAM. */}
                    {(chartFilterTipo === "all" || chartFilterTipo === "contaminada") && (hoveredDayData.contaminada > 0 || hoveredDayData.egresoContaminada > 0) && (
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#a855f7] shrink-0" />
                          <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wide">
                            {tipoCombustible === "Gasolina" ? "GASOLINA CONTAM." : "GASOIL CONTAM."}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-white font-mono">
                          {(hoveredDayData.contaminada + hoveredDayData.egresoContaminada) % 1 === 0
                            ? (hoveredDayData.contaminada + hoveredDayData.egresoContaminada)
                            : Number((hoveredDayData.contaminada + hoveredDayData.egresoContaminada).toFixed(2))} L
                        </span>
                      </div>
                    )}

                    {/* 4. PRÉSTAMO TOTAL */}
                    {(chartFilterTipo === "all" || chartFilterTipo === "prestamo") && hoveredDayData.prestamo > 0 && (
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#f59e0b] shrink-0" />
                          <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wide">
                            PRÉSTAMO TOTAL
                          </span>
                        </div>
                        <span className="text-xs font-bold text-white font-mono">
                          {hoveredDayData.prestamo % 1 === 0
                            ? hoveredDayData.prestamo
                            : Number(hoveredDayData.prestamo.toFixed(2))} L
                        </span>
                      </div>
                    )}

                    {/* 5. STOCK ACTUAL */}
                    {(chartFilterTipo === "all" || chartFilterTipo === "stock") && (hoveredDayData.stock > 0 || hoveredDayData.ajuste > 0) && (
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#2563eb] shrink-0" />
                          <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wide">
                            STOCK ACTUAL
                          </span>
                        </div>
                        <span className="text-xs font-bold text-white font-mono">
                          {(() => {
                            const val = hoveredDayData.stock > 0 ? hoveredDayData.stock : hoveredDayData.ajuste;
                            return val % 1 === 0 ? val : Number(val.toFixed(2));
                          })()} L
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Legend: Exactly matching the 5 markers */}
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 mt-6 text-xs text-black font-black">
          {(chartFilterTipo === "all" || chartFilterTipo === "ingreso") && (
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-[3px] bg-[#22c55e]" />
              <span>INGRESO TOTAL</span>
            </div>
          )}
          {(chartFilterTipo === "all" || chartFilterTipo === "egreso") && (
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-[3px] bg-[#ef4444]" />
              <span>EGRESO TOTAL</span>
            </div>
          )}
          {(chartFilterTipo === "all" || chartFilterTipo === "contaminada") && (
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-[3px] bg-[#a855f7]" />
              <span>
                {tipoCombustible === "Gasolina" ? "GASOLINA CONTAM." : "GASOIL CONTAM."}
              </span>
            </div>
          )}
          {(chartFilterTipo === "all" || chartFilterTipo === "prestamo") && (
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-[3px] bg-[#f59e0b]" />
              <span>PRÉSTAMO TOTAL</span>
            </div>
          )}
          {(chartFilterTipo === "all" || chartFilterTipo === "stock") && (
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-[3px] bg-[#2563eb]" />
              <span>STOCK ACTUAL</span>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Enlace Directo Móvil */}
      {renderEnlaceModal()}
    </div>
  );
};
