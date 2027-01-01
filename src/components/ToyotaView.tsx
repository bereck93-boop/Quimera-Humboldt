import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  Car,
  Users,
  ArrowUp,
  ArrowDown,
  ArrowLeftRight,
  X,
  Trash2,
  Edit2,
  BookOpen,
  Download,
  PlusCircle,
  Clock,
  ChevronsUpDown,
  Search,
  Plus,
  Check,
  AlertCircle,
  Calendar,
  IdCard,
  Building2,
  Link2,
  Copy,
  ExternalLink,
  Smartphone,
} from "lucide-react";
import { formatMonthSpanish, matchDateFilter, formatDateTime, extractDateComponents } from "../utils/dateUtils";
import { exportToExcel } from "../utils/exportUtils";
import {
  ToyotaRecord,
  MasterConfig,
  ColaboradorRecord,
  ContratistaRecord,
  ExtraRecord,
  DirectoryItem,
} from "../types";
import { showAppToast } from "./SuccessToast";
import { SectionHeader } from "./SectionHeader";
import { DeletePinModal } from "./DeletePinModal";
import { CATALOG_SYNC_EVENT } from "../utils/catalogSync";

interface DepartmentItem {
  id: string;
  nombre: string;
}

const getInitialDepartamentos = (): DepartmentItem[] => {
  try {
    const saved = localStorage.getItem("colaboradores_departamentos_db");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter(item => 
          item.id !== "1" && item.id !== "2" && item.id !== "3" && item.id !== "4" && item.id !== "5"
        );
        if (filtered.length > 0) return filtered;
      }
    }
  } catch (e) {
    console.error("Error reading departamentos from localStorage", e);
  }
  return [];
};

const getInitialContratistasEmpresas = (): DepartmentItem[] => {
  try {
    const saved = localStorage.getItem("contratistas_empresas_db") || localStorage.getItem("contratistas_motivos_db");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter(item => 
          item.id !== "1" && item.id !== "2" && item.id !== "3" && item.id !== "4" && item.id !== "5"
        );
        if (filtered.length > 0) return filtered;
      }
    }
  } catch (e) {
    console.error("Error reading contratistas_empresas from localStorage", e);
  }
  return [];
};

const getInitialExtrasDependencias = (): DepartmentItem[] => {
  try {
    const saved = localStorage.getItem("extras_dependencias_db");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter(item => 
          item.id !== "1" && item.id !== "2" && item.id !== "3" && item.id !== "4" && item.id !== "5"
        );
        if (filtered.length > 0) return filtered;
      }
    }
  } catch (e) {
    console.error("Error reading extras_dependencias from localStorage", e);
  }
  return [];
};

interface ToyotaViewProps {
  records: ToyotaRecord[];
  config?: MasterConfig;
  selectedMonth: string;
  colaboradores?: ColaboradorRecord[];
  contratistas?: ContratistaRecord[];
  extras?: ExtraRecord[];
  dirColaboradores?: DirectoryItem[];
  dirContratistas?: DirectoryItem[];
  dirExtras?: DirectoryItem[];
  onAddRecord: (rec: Omit<ToyotaRecord, "id">) => Promise<void>;
  onUpdateRecord: (id: string, updates: Partial<ToyotaRecord>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onDeleteAll: () => void;
  onOpenAI: () => void;
  onOpenDateSettings: () => void;
  standaloneFormOnly?: boolean;
}

interface PersonCandidate {
  nombre: string;
  tipo: "Colaborador" | "Contratista" | "Extra" | "Nuevo";
  cargoOEmpresa?: string;
  departamento?: string;
}

// Format date: e.g. "15/10/2026"
function formatSpanishDate(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

// Ensure any existing date string is returned in numeric format
function toSpanishDate(dateStr?: string): string {
  if (!dateStr) return formatSpanishDate();
  const comp = extractDateComponents(dateStr);
  if (comp) {
    const dayStr = String(comp.day).padStart(2, "0");
    const monthStr = String(comp.month).padStart(2, "0");
    return `${dayStr}/${monthStr}/${comp.year}`;
  }
  return dateStr;
}

function formatCurrentTime(date: Date = new Date()): string {
  return date.toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export const ToyotaView: React.FC<ToyotaViewProps> = ({
  records,
  config,
  selectedMonth,
  colaboradores = [],
  contratistas = [],
  extras = [],
  dirColaboradores = [],
  dirContratistas = [],
  dirExtras = [],
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onDeleteAll,
  onOpenAI,
  onOpenDateSettings,
  standaloneFormOnly = false,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ToyotaRecord | null>(null);
  const [pendingEditRecord, setPendingEditRecord] = useState<ToyotaRecord | null>(null);
  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [isEnlaceModalOpen, setIsEnlaceModalOpen] = useState(false);
  const [copiedEnlaceSuccess, setCopiedEnlaceSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const enlaceToyotaUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?vista=toyota-registro`
      : "/?vista=toyota-registro";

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

  const handleConfirmDownload = async () => {
    const baseList = filteredList.length > 0 ? filteredList : records;
    const listToExport = baseList.map((rec) => {
      const pList = getRecordPersonas(rec);
      const pCount = getRecordPersonasCount(rec);
      const fechaDisplay = toSpanishDate(rec.fecha || rec.fechaHora?.split("•")[0]?.trim());
      const horaDisplay = rec.hora || rec.fechaHora?.split("•")[1]?.trim() || "";
      return {
        "Fecha y Hora": `${fechaDisplay}${horaDisplay ? ` • ${horaDisplay}` : ""}`,
        "Conductor": rec.conductor || "-",
        "Sentido": rec.sentido || "-",
        "Ticket": rec.ticket || "-",
        "Personas (PAX)": `${pCount} PAX`,
        "Pasajeros": pList.join(", ") || "-",
      };
    });
    setIsDownloadModalOpen(false);
    await exportToExcel(listToExport, "Toyota_Traslados", "Toyota Traslados");
  };

  // Detalle del Traslado Modal state & Download PIN state
  const [viewingRecord, setViewingRecord] = useState<ToyotaRecord | null>(null);
  const [isDownloadPinOpen, setIsDownloadPinOpen] = useState(false);

  // Form states
  const [fechaAuto, setFechaAuto] = useState(formatSpanishDate());
  const [horaManual, setHoraManual] = useState(formatCurrentTime());
  const [conductor, setConductor] = useState("");
  const [ticket, setTicket] = useState("");
  const [sentido, setSentido] = useState<"Subida" | "Bajada">("Subida");
  const [personas, setPersonas] = useState<string[]>(Array(12).fill(""));
  const [customAddedPersons, setCustomAddedPersons] = useState<string[]>([]);

  // Person slot autocomplete & addition
  const [activeSlotDropdown, setActiveSlotDropdown] = useState<number | null>(null);
  const [addingPersonSlot, setAddingPersonSlot] = useState<number | null>(null);
  const [slotSearchQuery, setSlotSearchQuery] = useState<{ [key: number]: string }>({});
  const [forceShowAllSlot, setForceShowAllSlot] = useState<number | null>(null);

  // Lists for autocomplete/datalists loaded from cloud + localStorage
  const [departamentos, setDepartamentos] = useState<DepartmentItem[]>(getInitialDepartamentos);
  const [empresas, setEmpresas] = useState<DepartmentItem[]>(getInitialContratistasEmpresas);
  const [dependencias, setDependencias] = useState<DepartmentItem[]>(getInitialExtrasDependencias);

  useEffect(() => {
    const handleSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ catalogId: string; items: DepartmentItem[] }>).detail;
      if (!detail || !Array.isArray(detail.items)) return;
      if (detail.catalogId === "departamentos") setDepartamentos(detail.items);
      if (detail.catalogId === "contratistas_empresas") setEmpresas(detail.items);
      if (detail.catalogId === "extras_dependencias") setDependencias(detail.items);
    };
    window.addEventListener(CATALOG_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(CATALOG_SYNC_EVENT, handleSync);
  }, []);

  // Modal "REGISTRO GENERAL" state for Persona slot
  const [modalCategory, setModalCategory] = useState<"colaboradores" | "contratistas" | "extras">("colaboradores");
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalErrorField, setModalErrorField] = useState<string | null>(null);

  // Colaborador fields
  const [colabNombre, setColabNombre] = useState("");
  const [colabCargo, setColabCargo] = useState("");
  const [colabDepto, setColabDepto] = useState("");

  // Contratista fields
  const [contNombre, setContNombre] = useState("");
  const [contCedula, setContCedula] = useState("");
  const [contEmpresa, setContEmpresa] = useState("");
  const [contObservacion, setContObservacion] = useState("");

  // Extra fields
  const [extraNombre, setExtraNombre] = useState("");
  const [extraCedula, setExtraCedula] = useState("");
  const [extraDependencia, setExtraDependencia] = useState("");
  const [extraObservacion, setExtraObservacion] = useState("");

  // Reload lists when modal opens
  useEffect(() => {
    if (addingPersonSlot !== null) {
      setDepartamentos(getInitialDepartamentos());
      setEmpresas(getInitialContratistasEmpresas());
      setDependencias(getInitialExtrasDependencias());
    }
  }, [addingPersonSlot]);

  const activeSlotRef = useRef<HTMLDivElement | null>(null);

  // Build unified candidates list without duplicates:
  // - Subida: estrictamente desde Bases de Datos (dirColaboradores, dirContratistas, dirExtras) + agregados manualmente en la sesión
  // - Bajada: Bases de Datos + historiales de registros (colaboradores, contratistas, extras) + agregados manualmente en la sesión
  // Deduplica por nombre normalizado (sin tildes, espacios múltiples ni puntuación final) y por cédula (solo dígitos).
  const allCandidates = useMemo(() => {
    const map = new Map<string, PersonCandidate>();
    const seenCedulas = new Set<string>();

    const normalizeNameKey = (raw?: string) =>
      (raw || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\s+/g, " ")
        .replace(/[.,;]+$/g, "")
        .trim()
        .toUpperCase();

    const normalizeCedulaKey = (raw?: string) => {
      const digits = (raw || "").replace(/\D/g, "").replace(/^0+/, "");
      return digits.length >= 5 ? digits : "";
    };

    const addCandidate = (
      rawName: string | undefined,
      rawCedula: string | undefined,
      tipo: PersonCandidate["tipo"],
      cargoOEmpresa: string,
      departamento: string
    ) => {
      const displayName = (rawName || "")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\s+/g, " ")
        .replace(/[.,;]+$/g, "")
        .trim()
        .toUpperCase();
      const nameKey = normalizeNameKey(displayName);
      if (!nameKey) return;

      const ciKey = normalizeCedulaKey(rawCedula);
      if (map.has(nameKey)) return;
      if (ciKey && seenCedulas.has(ciKey)) return;

      map.set(nameKey, {
        nombre: displayName,
        tipo,
        cargoOEmpresa,
        departamento,
      });
      if (ciKey) seenCedulas.add(ciKey);
    };

    // 1. Base de Datos Colaboradores (prioridad más alta)
    dirColaboradores.forEach((d) => {
      addCandidate(d.nombre, d.cedula, "Colaborador", d.cargo || "COLABORADOR", d.departamento || "");
    });

    // 2. Base de Datos Contratistas
    dirContratistas.forEach((d) => {
      addCandidate(d.nombre, d.cedula, "Contratista", d.empresa || "CONTRATISTA", d.departamento || "");
    });

    // 3. Base de Datos Extras
    dirExtras.forEach((d) => {
      addCandidate(d.nombre, d.cedula, "Extra", d.cargo || d.empresa || "EXTRA", d.departamento || "");
    });

    // 4. Historiales de registros (solo en Bajada; nunca duplican lo que ya existe en bases de datos u otro historial)
    if (sentido === "Bajada") {
      colaboradores.forEach((c) => {
        addCandidate(c.nombreApellido, c.cedula, "Colaborador", c.cargo || "COLABORADOR", c.departamento || "");
      });

      contratistas.forEach((c) => {
        addCandidate(c.nombreApellido, c.cedula, "Contratista", c.empresa || "CONTRATISTA", c.departamento || "");
      });

      extras.forEach((e) => {
        addCandidate(
          e.nombreApellido,
          e.cedula,
          "Extra",
          e.cargo || e.dependencia || "PERSONAL EXTRA",
          e.observacion || ""
        );
      });
    }

    return Array.from(map.values()).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [
    sentido,
    dirColaboradores,
    dirContratistas,
    dirExtras,
    colaboradores,
    contratistas,
    extras,
  ]);

  // Set con los nombres normalizados válidos (bases de datos/historiales según sentido + agregados activos en las casillas 1-12)
  const candidateNamesSet = useMemo(() => {
    const names = new Set(allCandidates.map((c) => c.nombre.trim().toUpperCase()));
    customAddedPersons.forEach((name) => {
      const norm = name.trim().toUpperCase();
      if (norm) names.add(norm);
    });
    return names;
  }, [allCandidates, customAddedPersons]);

  // Limpiar automáticamente personas agregadas manualmente con "+" que ya no estén en ninguna casilla (1 a 12)
  const pruneCustomAddedPersons = useCallback((nextPersonas: string[]) => {
    const activeNames = new Set(
      nextPersonas.map((p) => p.trim().toUpperCase()).filter(Boolean)
    );
    setCustomAddedPersons((prev) => {
      const filtered = prev.filter((name) => activeNames.has(name.trim().toUpperCase()));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, []);

  // Validación estricta con rechazo automático si no está en la base de datos de Colaboradores, Contratistas o Extras
  const validateAndCleanSlot = useCallback(
    (slotIndex: number, allowToast = true) => {
      const raw = personas[slotIndex];
      if (!raw || !raw.trim()) {
        return true;
      }
      const norm = raw.trim().toUpperCase();

      // Verificar si existe en la base de datos
      if (!candidateNamesSet.has(norm)) {
        // RECHAZADO AUTOMÁTICAMENTE: limpiar la casilla
        const updated = [...personas];
        updated[slotIndex] = "";
        setPersonas(updated);
        pruneCustomAddedPersons(updated);
        setSlotSearchQuery((prev) => ({ ...prev, [slotIndex]: "" }));

        if (allowToast) {
          showAppToast({
            title: "Carga Rechazada Automáticamente",
            message: `"${norm}" no se encuentra en Colaboradores, Contratistas ni Extras.`,
            detail: "Es obligatorio ingresar a personas no registradas mediante el botón '+ Agregar Persona'.",
            type: "error",
          });
        }
        return false;
      }

      // Validar si la persona está duplicada en otra casilla
      const alreadySlot = personas.findIndex(
        (p, idx) => idx !== slotIndex && p.trim().toUpperCase() === norm
      );
      if (alreadySlot !== -1) {
        const updated = [...personas];
        updated[slotIndex] = "";
        setPersonas(updated);
        pruneCustomAddedPersons(updated);
        setSlotSearchQuery((prev) => ({ ...prev, [slotIndex]: "" }));

        if (allowToast) {
          showAppToast({
            title: "Persona ya Asignada",
            message: `"${norm}" ya se encuentra en la casilla Persona ${alreadySlot + 1}.`,
            detail: "No se permiten personas duplicadas en el mismo viaje.",
            type: "error",
          });
        }
        return false;
      }

      // Asegurar formato estandarizado
      if (raw !== norm) {
        setPersonas((prev) => {
          const updated = [...prev];
          updated[slotIndex] = norm;
          return updated;
        });
      }
      return true;
    },
    [personas, candidateNamesSet, pruneCustomAddedPersons]
  );

  // Cerrar dropdown al hacer click afuera o presionar Escape (validando y limpiando si es inválido)
  useEffect(() => {
    if (activeSlotDropdown === null) return;

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        activeSlotRef.current &&
        !activeSlotRef.current.contains(event.target as Node)
      ) {
        validateAndCleanSlot(activeSlotDropdown);
        setActiveSlotDropdown(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        validateAndCleanSlot(activeSlotDropdown);
        setActiveSlotDropdown(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeSlotDropdown, validateAndCleanSlot]);

  // Helper to count non-empty persons in a record
  const getRecordPersonasCount = (r: ToyotaRecord) => {
    if (r.personas && Array.isArray(r.personas) && r.personas.length > 0) {
      return r.personas.filter((p) => typeof p === "string" && p.trim().length > 0).length;
    }
    const legacyFields = [
      r.persona1, r.persona2, r.persona3, r.persona4,
      r.persona5, r.persona6, r.persona7, r.persona8,
      r.persona9, r.persona10, r.persona11, r.persona12,
    ].filter((p) => typeof p === "string" && p.trim().length > 0);
    if (legacyFields.length > 0) return legacyFields.length;
    return Number(r.pax) || 0;
  };

  // Helper to get array of all persona names for a record
  const getRecordPersonas = (r: ToyotaRecord): string[] => {
    if (r.personas && Array.isArray(r.personas) && r.personas.length > 0) {
      return r.personas.filter((p) => typeof p === "string" && p.trim().length > 0);
    }
    const legacy = [
      r.persona1, r.persona2, r.persona3, r.persona4,
      r.persona5, r.persona6, r.persona7, r.persona8,
      r.persona9, r.persona10, r.persona11, r.persona12,
    ].filter((p): p is string => typeof p === "string" && p.trim().length > 0);
    return legacy;
  };

  // Filtered records synchronized with search term and global month selector
  const filteredList = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    
    // Month Filter Setup
    const isAll = selectedMonth === "all";
    const [yearStr, monthNumStr] = !isAll ? selectedMonth.split("-") : ["", ""];
    const targetYear = !isAll ? parseInt(yearStr, 10) : 0;
    const targetMonth = !isAll ? parseInt(monthNumStr, 10) : 0;
    const monthsEs = [
      "enero", "febrero", "marzo", "abril", "mayo", "junio",
      "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
    ];
    const targetMonthName = !isAll ? monthsEs[targetMonth - 1] : "";

    return records.filter((r) => {
      // 1. Month/Date Filter
      if (!isAll) {
        const matchesRange = matchDateFilter(r.fecha || r.fechaHora, selectedMonth);
        if (!matchesRange) return false;
      }

      // 2. Search Filter
      if (!term) return true;
      const matchesConductor = (r.conductor || "").toLowerCase().includes(term);
      const matchesSentido = (r.sentido || "").toLowerCase().includes(term);
      const matchesTicket = (r.ticket || "").toLowerCase().includes(term);
      const matchesFecha = (r.fechaHora || r.fecha || "").toLowerCase().includes(term);
      const matchesObservacion = (r.observacion || "").toLowerCase().includes(term);
      const personasList = getRecordPersonas(r);
      const matchesPerson = personasList.some((p) => p.toLowerCase().includes(term));

      return (
        matchesConductor ||
        matchesSentido ||
        matchesTicket ||
        matchesFecha ||
        matchesObservacion ||
        matchesPerson
      );
    });
  }, [records, searchTerm, selectedMonth]);

  // Stat calculations synchronized with search filter
  const totalPersonas = useMemo(() => {
    return filteredList.reduce((acc, curr) => acc + getRecordPersonasCount(curr), 0);
  }, [filteredList]);

  const totalSubida = useMemo(() => {
    return filteredList.filter((r) => r.sentido === "Subida").length;
  }, [filteredList]);

  const totalBajada = useMemo(() => {
    return filteredList.filter((r) => r.sentido === "Bajada").length;
  }, [filteredList]);

  const totalTraslados = useMemo(() => {
    return totalSubida + totalBajada;
  }, [totalSubida, totalBajada]);

  const resetMainForm = () => {
    setFechaAuto(formatSpanishDate());
    setHoraManual(formatCurrentTime());
    setConductor("");
    setTicket("");
    setSentido("Subida");
    setPersonas(Array(12).fill(""));
    setCustomAddedPersons([]);
    setSlotSearchQuery({});
    setForceShowAllSlot(null);
    setActiveSlotDropdown(null);
  };

  const openNewModal = () => {
    setEditingRecord(null);
    resetMainForm();
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingRecord(null);
    setCustomAddedPersons([]);
    setActiveSlotDropdown(null);
    setAddingPersonSlot(null);
    setSlotSearchQuery({});
    setForceShowAllSlot(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!conductor.trim()) {
      showAppToast({
        title: "Campo Obligatorio",
        message: "El conductor es obligatorio para registrar el viaje.",
        type: "error",
      });
      return;
    }

    const validPersonas = personas.map((p) => p.trim().toUpperCase());
    
    // Restringir estrictamente a base de datos (Colaboradores, Contratistas o Extras)
    for (let idx = 0; idx < personas.length; idx++) {
      const p = (personas[idx] || "").trim().toUpperCase();
      if (p && !candidateNamesSet.has(p)) {
        const updated = [...personas];
        updated[idx] = "";
        setPersonas(updated);
        showAppToast({
          title: "Carga Rechazada Automáticamente",
          message: `La persona "${p}" en Persona ${idx + 1} no está registrada en Colaboradores, Contratistas ni Extras.`,
          detail: "Es obligatorio ingresarla mediante el botón '+ Agregar Persona'.",
          type: "error",
        });
        return;
      }
    }

    // Validar que no existan personas duplicadas entre las casillas
    const nonBlank = validPersonas.filter(Boolean);

    // Validar que al menos una persona sea registrada (mínimo 1 persona requerida)
    if (nonBlank.length === 0) {
      showAppToast({
        title: "Persona Obligatoria",
        message: "El mínimo de personas para procesar el registro de Toyota es de 1.",
        detail: "Debe ingresar al menos una persona trasladada en las casillas (Persona 1 a 12).",
        type: "error",
      });
      return;
    }

    const duplicates = nonBlank.filter((item, index) => nonBlank.indexOf(item) !== index);
    if (duplicates.length > 0) {
      const dupName = duplicates[0];
      const slotIndexes = personas
        .map((p, idx) => (p.trim().toUpperCase() === dupName ? idx + 1 : null))
        .filter((n): n is number => n !== null);
      showAppToast({
        title: "Persona Duplicada",
        message: `"${dupName}" está asignada más de una vez (Personas ${slotIndexes.join(" y ")}).`,
        detail: "No se permiten duplicados en el mismo viaje.",
        type: "error",
      });
      return;
    }

    const countPax = nonBlank.length;

    const payload: any = {
      conductor: conductor.toUpperCase().trim(),
      sentido,
      ticket: ticket.toUpperCase().trim() || "N/A",
      pax: countPax,
      fecha: fechaAuto,
      hora: horaManual,
      fechaHora: `${fechaAuto} • ${horaManual}`,
      personas: validPersonas,
      persona1: validPersonas[0] || "",
      persona2: validPersonas[1] || "",
      persona3: validPersonas[2] || "",
      persona4: validPersonas[3] || "",
      persona5: validPersonas[4] || "",
      persona6: validPersonas[5] || "",
      persona7: validPersonas[6] || "",
      persona8: validPersonas[7] || "",
      persona9: validPersonas[8] || "",
      persona10: validPersonas[9] || "",
      persona11: validPersonas[10] || "",
      persona12: validPersonas[11] || "",
      timestamp: Date.now(),
    };

    const currentEditing = editingRecord;
    try {
      setIsSubmitting(true);
      if (!standaloneFormOnly && currentEditing && currentEditing.id) {
        await onUpdateRecord(currentEditing.id, payload);
        closeModal();
        showAppToast({
          title: "Registro actualizado",
          detail: `${payload.sentido} • ${payload.conductor}`,
          moduleLabel: "CONTROL TOYOTA",
          type: "success",
        });
      } else {
        await onAddRecord(payload);
        if (standaloneFormOnly) {
          resetMainForm();
        } else {
          closeModal();
        }
        showAppToast({
          title: "Movimiento registrado",
          detail: `${payload.sentido} • ${payload.conductor}`,
          moduleLabel: "CONTROL TOYOTA",
          type: "success",
        });
      }
    } catch (err: any) {
      showAppToast({
        title: "Error al guardar",
        message: err?.message || "No se pudo guardar el traslado de Toyota.",
        moduleLabel: "CONTROL TOYOTA",
        type: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEdit = (rec: ToyotaRecord) => {
    setPendingEditRecord(rec);
  };

  const executeOpenEdit = (rec: ToyotaRecord) => {
    setEditingRecord(rec);
    setConductor(rec.conductor || "");
    setTicket(rec.ticket || "");
    setSentido(rec.sentido === "Bajada" ? "Bajada" : "Subida");
    setFechaAuto(toSpanishDate(rec.fecha || rec.fechaHora?.split("•")[0]?.trim()));
    setHoraManual(rec.hora || rec.fechaHora?.split("•")[1]?.trim() || formatCurrentTime());

    // Load personas
    const loadedPersonas = Array(12).fill("");
    if (rec.personas && Array.isArray(rec.personas)) {
      rec.personas.forEach((p, idx) => {
        if (idx < 12) loadedPersonas[idx] = p || "";
      });
    } else {
      const keys: (keyof ToyotaRecord)[] = [
        "persona1", "persona2", "persona3", "persona4",
        "persona5", "persona6", "persona7", "persona8",
        "persona9", "persona10", "persona11", "persona12",
      ];
      keys.forEach((k, idx) => {
        const val = rec[k];
        if (typeof val === "string") loadedPersonas[idx] = val;
      });
    }
    setPersonas(loadedPersonas);
    setCustomAddedPersons([]);
    setShowModal(true);
  };

  const handlePersonChange = (index: number, value: string) => {
    const updated = [...personas];
    updated[index] = value;
    setPersonas(updated);
    pruneCustomAddedPersons(updated);
  };

  const handleSelectCandidate = (index: number, candidateName: string) => {
    const cleanName = candidateName.trim().toUpperCase();

    // Validar si la persona ya está en otra casilla
    const alreadySlot = personas.findIndex(
      (p, idx) => idx !== index && p.trim().toUpperCase() === cleanName
    );
    if (alreadySlot !== -1) {
      showAppToast({
        title: "Persona ya Asignada",
        message: `"${cleanName}" ya se encuentra en la casilla Persona ${alreadySlot + 1}.`,
        detail: "No se permiten personas duplicadas en el mismo viaje.",
        type: "error",
      });
      return;
    }

    const updated = [...personas];
    updated[index] = cleanName;
    setPersonas(updated);
    pruneCustomAddedPersons(updated);
    setSlotSearchQuery((prev) => ({ ...prev, [index]: "" }));
    setForceShowAllSlot(index);
    setActiveSlotDropdown(null);

    // Explicitly blur any focused element to ensure dropdown stays closed
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const resetRegistroGeneralForm = () => {
    setModalCategory("colaboradores");
    setColabNombre("");
    setColabCargo("");
    setColabDepto("");
    setContNombre("");
    setContCedula("");
    setContEmpresa("");
    setContObservacion("");
    setExtraNombre("");
    setExtraCedula("");
    setExtraDependencia("");
    setExtraObservacion("");
    setModalError(null);
    setModalErrorField(null);
  };

  const handleOpenSlotModal = (slotNum: number) => {
    const curVal = (personas[slotNum - 1] || "").trim().toUpperCase();
    resetRegistroGeneralForm();
    if (curVal) {
      setColabNombre(curVal);
      setContNombre(curVal);
      setExtraNombre(curVal);
    }
    setAddingPersonSlot(slotNum);
    setActiveSlotDropdown(null);
  };

  const handleColabNombreChange = (val: string) => {
    setColabNombre(val);
    const normalizedVal = val.trim().toUpperCase();
    const match = dirColaboradores.find((item) => item.nombre.trim().toUpperCase() === normalizedVal);
    if (match) {
      if (match.cargo) setColabCargo(match.cargo.toUpperCase());
      if (match.departamento) setColabDepto(match.departamento.toUpperCase());
    }
    if (modalError) setModalError(null);
  };

  const handleContNombreChange = (val: string) => {
    setContNombre(val);
    const normalizedVal = val.trim().toUpperCase();
    const match = dirContratistas.find((item) => item.nombre.trim().toUpperCase() === normalizedVal);
    if (match) {
      if (match.cedula) setContCedula(match.cedula.toUpperCase());
      if (match.empresa) setContEmpresa(match.empresa.toUpperCase());
    }
    if (modalError) setModalError(null);
    if (modalErrorField) setModalErrorField(null);
  };

  const handleExtraNombreChange = (val: string) => {
    setExtraNombre(val);
    const normalizedVal = val.trim().toUpperCase();
    const match = dirExtras.find((item) => item.nombre.trim().toUpperCase() === normalizedVal);
    if (match) {
      if (match.cedula) setExtraCedula(match.cedula.toUpperCase());
      if (match.dependencia || match.departamento) {
        setExtraDependencia((match.dependencia || match.departamento || "").toUpperCase());
      }
    }
    if (modalError) setModalError(null);
    if (modalErrorField) setModalErrorField(null);
  };

  const handleConfirmAddNewPerson = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (addingPersonSlot === null) return;
    setModalError(null);
    setModalErrorField(null);

    let chosenName = "";
    if (modalCategory === "colaboradores") {
      if (!colabNombre.trim()) {
        setModalError("El campo Nombre y Apellido no puede estar en blanco.");
        setModalErrorField("colabNombre");
        return;
      }
      const depto = colabDepto.trim().toUpperCase();
      if (!depto) {
        setModalError("El campo Departamento no puede estar en blanco.");
        setModalErrorField("colabDepto");
        showAppToast({
          title: "Campo Requerido",
          message: "Debe ingresar o seleccionar un departamento autorizado.",
          detail: "ERROR DE VALIDACIÓN • COLABORADORES",
          type: "error",
        });
        return;
      }
      if (departamentos.length > 0) {
        const deptoExists = departamentos.some((d) => d.nombre.trim().toUpperCase() === depto);
        if (!deptoExists) {
          setModalError(
            `El departamento "${depto}" no existe en la Base de Datos – Departamentos (Colaboradores). Únicamente puede ingresar departamentos autorizados.`
          );
          setModalErrorField("colabDepto");
          showAppToast({
            title: "Departamento No Autorizado",
            message: `"${depto}" no está registrado en la Base de Datos – Departamentos (Colaboradores).`,
            detail: "Debe registrarlo primero en Base de Datos.",
            type: "error",
          });
          return;
        }
      }
      chosenName = colabNombre.trim().toUpperCase();
    } else if (modalCategory === "contratistas") {
      if (!contNombre.trim()) {
        setModalError("El campo Nombre y Apellido no puede estar en blanco.");
        setModalErrorField("contNombre");
        return;
      }
      const empresa = contEmpresa.trim().toUpperCase();
      if (!empresa) {
        setModalError("El campo Empresa es obligatorio. Debe ingresar una empresa autorizada.");
        setModalErrorField("contEmpresa");
        showAppToast({
          title: "Campo Requerido",
          message: "Debe ingresar o seleccionar una empresa autorizada.",
          detail: "ERROR DE VALIDACIÓN • CONTRATISTAS",
          type: "error",
        });
        return;
      }
      if (empresas.length > 0) {
        const empresaExists = empresas.some((d) => d.nombre.trim().toUpperCase() === empresa);
        if (!empresaExists) {
          setModalError(
            `La empresa "${empresa}" no existe en la Base de Datos – Empresas (Contratistas). Solo puede ingresar empresas autorizadas y registradas previamente.`
          );
          setModalErrorField("contEmpresa");
          showAppToast({
            title: "Empresa No Autorizada",
            message: `"${empresa}" no está registrada en la Base de Datos – Empresas (Contratistas).`,
            detail: "Debe registrarla primero en Base de Datos.",
            type: "error",
          });
          return;
        }
      }
      chosenName = contNombre.trim().toUpperCase();
    } else {
      if (!extraNombre.trim()) {
        setModalError("El campo Nombre y Apellido no puede estar en blanco.");
        setModalErrorField("extraNombre");
        return;
      }
      const dependencia = extraDependencia.trim().toUpperCase();
      if (!dependencia) {
        setModalError("El campo Dependencia no puede estar en blanco.");
        setModalErrorField("extraDependencia");
        showAppToast({
          title: "Campo Requerido",
          message: "Debe ingresar o seleccionar una dependencia autorizada.",
          detail: "ERROR DE VALIDACIÓN • EXTRAS",
          type: "error",
        });
        return;
      }
      if (dependencias.length > 0) {
        const depExists = dependencias.some((d) => d.nombre.trim().toUpperCase() === dependencia);
        if (!depExists) {
          setModalError(
            `La dependencia "${dependencia}" no existe en la Base de Datos - Dependencias (Extras). Solo puede ingresar dependencias autorizadas y registradas previamente.`
          );
          setModalErrorField("extraDependencia");
          showAppToast({
            title: "Dependencia No Autorizada",
            message: `"${dependencia}" no está registrada en la Base de Datos - Dependencias (Extras).`,
            detail: "Debe registrarla primero en Base de Datos - Dependencias (Extras).",
            type: "error",
          });
          return;
        }
      }
      chosenName = extraNombre.trim().toUpperCase();
    }

    chosenName = chosenName
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\s+/g, " ")
      .replace(/[.,;]+$/g, "")
      .trim()
      .toUpperCase();

    const slotIndex = addingPersonSlot - 1;

    // Validar si la persona ya está en otra casilla de este traslado
    const alreadySlot = personas.findIndex(
      (p, idx) => idx !== slotIndex && p.trim().toUpperCase() === chosenName
    );
    if (alreadySlot !== -1) {
      setModalError(`"${chosenName}" ya se encuentra asignada en Persona ${alreadySlot + 1}.`);
      showAppToast({
        title: "Persona ya Asignada",
        message: `"${chosenName}" ya se encuentra en la casilla Persona ${alreadySlot + 1}.`,
        detail: "No se permiten personas duplicadas en el mismo viaje.",
        type: "error",
      });
      return;
    }

    // STRICT: Aplicándose el ingreso directa y únicamente al apartado de Persona correspondiente
    // NO se procesa en la base de datos de Colaborador, Extra o Contratista,
    // ni se agrega a la lista desplegable junto a los registros de las bases de datos.
    const updated = [...personas];
    updated[slotIndex] = chosenName;
    setPersonas(updated);

    const existsInDb = allCandidates.some(
      (c) => c.nombre.trim().toUpperCase() === chosenName
    );
    setCustomAddedPersons((prev) => {
      const activeNames = new Set(
        updated.map((p) => p.trim().toUpperCase()).filter(Boolean)
      );
      const next = prev.filter((name) => activeNames.has(name.trim().toUpperCase()));
      if (!existsInDb && !next.includes(chosenName)) {
        next.push(chosenName);
      }
      return next;
    });

    // Reset search query & force show-all for future openings on this slot
    setSlotSearchQuery((prev) => ({ ...prev, [slotIndex]: "" }));
    setForceShowAllSlot(slotIndex);

    showAppToast({
      title: "Persona Registrada",
      message: `"${chosenName}" asignada a Persona ${addingPersonSlot}.`,
      detail: "Aplicado únicamente al traslado de Toyota.",
      type: "success",
    });

    // Close modal
    resetRegistroGeneralForm();
    setAddingPersonSlot(null);
    setActiveSlotDropdown(null);
  };

  // Download Bloc de Notas (.txt) strictly formatted in Spanish matching Image 4
  const handleDownloadTxt = (rec: ToyotaRecord) => {
    const personasList = getRecordPersonas(rec);
    const fecha = toSpanishDate(rec.fecha || rec.fechaHora?.split("•")[0]?.trim());
    const hora = rec.hora || rec.fechaHora?.split("•")[1]?.trim() || "N/D";

    let content = `Fecha: ${fecha}\n`;
    content += `Hora: ${hora}\n`;
    content += `Conductor: ${rec.conductor}\n`;
    content += `Sentido: ${rec.sentido}\n`;
    content += `Ticket: ${rec.ticket}\n\n`;
    content += `Personas (${personasList.length}):\n`;
    if (personasList.length > 0) {
      personasList.forEach((p) => {
        content += `- ${p}\n`;
      });
    } else {
      content += `- (Sin personas registradas)\n`;
    }

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const cleanTicket = (rec.ticket || "N_A").replace(/[^a-zA-Z0-9_-]/g, "_");
    a.download = `Detalle_Traslado_Ticket_${cleanTicket}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative">
      {!standaloneFormOnly && (
        <>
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

      {/* Top Title Banner */}
      <div className="flex flex-col items-center justify-center pt-2 pb-6">
        <div className="flex items-center gap-3 text-black">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Car className="w-6 h-6 text-black" />
          </div>
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
            TOYOTA
          </h1>
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Car className="w-6 h-6 text-black" />
          </div>
        </div>
      </div>

      {/* KPI Cards / Marcadores Sincronizados */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* TOTAL PERSONAS */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL PERSONAS</span>
            <Users className="w-5 h-5 text-blue-500" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">
            {totalPersonas}
          </div>
        </div>

        {/* TOTAL TRASLADOS */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL TRASLADOS</span>
            <ArrowLeftRight className="w-5 h-5 text-orange-500" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">
            {totalTraslados}
          </div>
        </div>

        {/* TOTAL SUBIDA */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL SUBIDA</span>
            <ArrowUp className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">
            {totalSubida}
          </div>
        </div>

        {/* TOTAL BAJADA */}
        <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-gray-300 text-xs md:text-sm font-bold tracking-wide">
            <span>TOTAL BAJADA</span>
            <ArrowDown className="w-5 h-5 text-rose-400" />
          </div>
          <div className="text-3xl md:text-4xl font-black text-gray-100 mt-3 font-mono">
            {totalBajada}
          </div>
        </div>
      </div>

      {/* Main card */}
      <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 md:p-8 shadow-xs">
        <SectionHeader
          title="REGISTRO DE HISTORIAL"
          subtitle="Busca y visualiza todos los registros."
          records={records}
          fileName="Toyota_Traslados"
          onEnlace={!standaloneFormOnly ? () => setIsEnlaceModalOpen(true) : undefined}
          onNew={openNewModal}
          onDeleteAll={onDeleteAll}
          onDownload={() => setIsDownloadModalOpen(true)}
          isDeleteDisabled={records.length === 0}
          isDownloadDisabled={records.length === 0}
          onOpenAI={onOpenAI}
        />

        {/* Search Bar */}
        <div className="mb-5">
          <div className="relative">
            <input
              type="text"
              id="input-search-toyota"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por fecha, conductor, ticket, sentido o nombre de pasajero..."
              className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl pl-10 pr-4 py-3 text-xs md:text-sm focus:outline-none focus:border-gray-500 placeholder-slate-500 font-semibold"
            />
            <Search className="w-4 h-4 text-gray-700 absolute left-3.5 top-3.5" />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-3.5 top-3 text-gray-700 hover:text-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm">
          <table className="w-full text-left text-xs md:text-sm">
            <thead className="text-black border-b-2 border-gray-900 text-xs md:text-sm font-black">
              <tr>
                <th className="py-3.5 px-4">Fecha y Hora</th>
                <th className="py-3.5 px-4">Conductor</th>
                <th className="py-3.5 px-4">Sentido</th>
                <th className="py-3.5 px-4">Ticket</th>
                <th className="py-3.5 px-4">Personas (PAX)</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-400/60 text-black font-medium">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-gray-900 font-medium">
                    No se han registrado traslados de Toyota.
                  </td>
                </tr>
              ) : (
                filteredList.map((rec) => {
                  const pList = getRecordPersonas(rec);
                  const pCount = getRecordPersonasCount(rec);
                  const fechaDisplay = toSpanishDate(rec.fecha || rec.fechaHora?.split("•")[0]?.trim());
                  const horaDisplay = rec.hora || rec.fechaHora?.split("•")[1]?.trim() || "";

                  return (
                    <tr key={rec.id} className="hover:bg-gray-300 transition-colors">
                      <td className="py-4 px-4 text-gray-900 font-mono text-xs md:text-sm">
                        {fechaDisplay} {horaDisplay && `• ${horaDisplay}`}
                      </td>
                      <td className="py-4 px-4 font-bold uppercase text-black tracking-wide text-xs md:text-sm">
                        {rec.conductor}
                      </td>
                      <td className="py-4 px-4">
                        {rec.sentido === "Subida" ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#14281d] text-[#22c55e] border border-[#22c55e]/40 shadow-2xs">
                            <ArrowUp className="w-3.5 h-3.5 text-[#22c55e]" />
                            <span>Subida</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#30161a] text-[#ef4444] border border-[#ef4444]/40 shadow-2xs">
                            <ArrowDown className="w-3.5 h-3.5 text-[#ef4444]" />
                            <span>Bajada</span>
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4 font-mono text-black font-bold">
                        {rec.ticket}
                      </td>
                      <td className="py-4 px-4">
                        <button
                          onClick={() => setViewingRecord(rec)}
                          className="font-mono font-bold text-black text-sm hover:underline hover:text-blue-900 cursor-pointer"
                          title="Haga clic para ver el detalle del traslado"
                        >
                          {pCount} PAX
                        </button>
                      </td>
                      <td className="py-4 px-4 text-right">
                        {/* 3 Acciones exactas solicitadas e ilustradas en imagen 1 */}
                        <div className="inline-flex items-center gap-2.5">
                          {/* 1. Detalle de traslado (Libro/cuaderno) */}
                          <button
                            onClick={() => setViewingRecord(rec)}
                            className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                            title="Detalle de traslado"
                          >
                            <BookOpen className="w-4 h-4 text-white" />
                          </button>

                          {/* 2. Editar (Lápiz) */}
                          <button
                            onClick={() => openEdit(rec)}
                            className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                            title="Editar traslado"
                          >
                            <Edit2 className="w-4 h-4 text-yellow-400" />
                          </button>

                          {/* 3. Borrar (Papelera en rojo) */}
                          <button
                            onClick={() => {
                              rec.id && setDeleteModalId(rec.id);
                            }}
                            className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                            title="Eliminar traslado"
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Detalle del Traslado (Imagen 3) */}
      {viewingRecord && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 md:p-6 overflow-y-auto">
          <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-xl md:max-w-2xl p-6 shadow-2xl space-y-4 text-black max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-gray-300 pb-3">
              <div>
                <h3 className="text-sm md:text-base font-bold text-black uppercase tracking-wide">
                  Detalle del Traslado
                </h3>
                <p className="text-xs text-gray-700 mt-0.5">
                  Información completa del traslado del{" "}
                  <span className="text-black font-bold">
                    {toSpanishDate(viewingRecord.fecha || viewingRecord.fechaHora?.split("•")[0]?.trim())}
                  </span>{" "}
                  a las{" "}
                  <span className="text-black font-bold">
                    {viewingRecord.hora || viewingRecord.fechaHora?.split("•")[1]?.trim() || "N/D"}
                  </span>
                  .
                </p>
              </div>
            </div>

            {/* Read-only details fields */}
            <div className="space-y-4 pt-1">
              {/* Row 1: Fecha & Hora */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Fecha
                  </label>
                  <div className="w-full bg-gray-200 border border-gray-300 rounded-lg px-3.5 py-2 text-xs md:text-sm text-black font-black">
                    {toSpanishDate(viewingRecord.fecha || viewingRecord.fechaHora?.split("•")[0]?.trim())}
                  </div>
                </div>

                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Hora
                  </label>
                  <div className="w-full bg-gray-200 border border-gray-300 rounded-lg px-3.5 py-2 text-xs md:text-sm text-black font-black font-mono">
                    {viewingRecord.hora || viewingRecord.fechaHora?.split("•")[1]?.trim() || "N/D"}
                  </div>
                </div>
              </div>

              {/* Row 2: Conductor & Ticket */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Conductor
                  </label>
                  <div className="w-full bg-gray-200 border border-gray-300 rounded-lg px-3.5 py-2 text-xs md:text-sm text-black font-black uppercase">
                    {viewingRecord.conductor}
                  </div>
                </div>

                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Ticket
                  </label>
                  <div className="w-full bg-gray-200 border border-gray-300 rounded-lg px-3.5 py-2 text-xs md:text-sm text-black font-black font-mono">
                    {viewingRecord.ticket}
                  </div>
                </div>
              </div>

              {/* Row 3: Sentido */}
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">
                  Sentido
                </label>
                <div className="w-full bg-gray-200 border border-gray-300 rounded-lg px-3.5 py-2 text-xs md:text-sm text-black font-black flex items-center">
                  {viewingRecord.sentido === "Subida" ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#14281d] text-[#22c55e] border border-[#22c55e]/40 shadow-2xs">
                      <ArrowUp className="w-3.5 h-3.5 text-[#22c55e]" />
                      <span>Subida</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#30161a] text-[#ef4444] border border-[#ef4444]/40 shadow-2xs">
                      <ArrowDown className="w-3.5 h-3.5 text-[#ef4444]" />
                      <span>Bajada</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Row 4: Personas cargadas */}
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1.5">
                  Personas ({getRecordPersonas(viewingRecord).length})
                </label>
                <div className="bg-gray-200 border border-gray-300 rounded-xl p-3.5">
                  {getRecordPersonas(viewingRecord).length === 0 ? (
                    <p className="text-xs text-gray-600 italic py-2 text-center">
                      No hay personas registradas para este traslado.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {getRecordPersonas(viewingRecord).map((p, idx) => (
                        <div
                          key={idx}
                          className="bg-gray-100 border border-gray-300 text-black px-3.5 py-2 rounded-lg text-xs md:text-sm font-black uppercase font-mono truncate"
                        >
                          {p}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Buttons: Descargar (pide clave) y Cerrar */}
            <div className="flex items-center justify-between pt-4 border-t border-gray-300">
              <button
                type="button"
                onClick={() => setIsDownloadPinOpen(true)}
                className="bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] px-4 py-2 rounded-xl text-xs md:text-sm font-bold flex items-center gap-2 cursor-pointer shadow-2xs transition-colors"
                title="Descargar en formato bloc de notas (.txt)"
              >
                <Download className="w-4 h-4 text-orange-500 stroke-[2.5]" />
                <span>Descargar</span>
              </button>

              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white border border-gray-400/40 rounded-lg text-xs md:text-sm font-semibold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 text-red-500" />
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {/* Modal Principal / Vista Directa Móvil: Nuevo / Editar Traslado Toyota */}
      {(standaloneFormOnly || showModal) && (
        <div
          className={
            standaloneFormOnly
              ? "w-full"
              : "fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 md:p-6 overflow-y-auto"
          }
        >
          <div
            className={
              standaloneFormOnly
                ? "bg-gray-100 border border-gray-300 rounded-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 text-black"
                : "bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-2xl md:max-w-3xl p-6 shadow-2xl space-y-4 text-black max-h-[92vh] overflow-y-auto"
            }
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-gray-300 pb-3">
              <div>
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="text-sm md:text-base font-bold text-black uppercase tracking-wide">
                    {editingRecord ? "EDITAR TOYOTA" : "REGISTRO DE TOYOTA"}
                  </h3>
                </div>
                {editingRecord ? (
                  <p className="text-xs text-gray-700 mt-0.5">
                    Actualice la información del traslado.
                  </p>
                ) : (
                  <p className="text-xs text-gray-700 mt-0.5">
                    Complete la información para registrar un nuevo traslado.
                  </p>
                )}
              </div>
            </div>

            <form onSubmit={handleSave} autoComplete="off" className="space-y-4">
              {/* Row 1: Fecha (automática fijada en español) & Hora (manual) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Fecha
                  </label>
                  <input
                    type="text"
                    disabled
                    readOnly
                    value={fechaAuto}
                    className="w-full bg-gray-200 border border-gray-300 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold cursor-not-allowed select-none"
                  />
                </div>

                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Hora
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={horaManual}
                      onChange={(e) => setHoraManual(e.target.value)}
                      placeholder="14:25"
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 pr-10 placeholder-slate-500 font-mono"
                    />
                    <Clock className="w-4 h-4 text-gray-600 absolute right-3 top-2.5 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Row 2: Conductor & Ticket */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Conductor
                  </label>
                  <input
                    type="text"
                    required
                    spellCheck={false}
                    value={conductor}
                    onChange={(e) => setConductor(e.target.value.toUpperCase())}
                    placeholder="Ej: Jose Rodriguez"
                    className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 uppercase placeholder-slate-500 focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 font-semibold"
                  />
                </div>

                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">
                    Ticket
                  </label>
                  <input
                    type="text"
                    value={ticket}
                    onChange={(e) => setTicket(e.target.value.toUpperCase())}
                    placeholder="Ej: TK-00928 o 1"
                    className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 uppercase placeholder-slate-500 focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 font-mono font-semibold"
                  />
                </div>
              </div>

              {/* Row 3: Sentido (Subida / Bajada) */}
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1.5">
                  Sentido
                </label>
                <div className="grid grid-cols-2 gap-2 bg-gray-200 border border-gray-300 p-1.5 rounded-xl">
                  {/* Subida */}
                  <button
                    type="button"
                    onClick={() => setSentido("Subida")}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                      sentido === "Subida"
                        ? "bg-[#1c1d22] text-white border-[#2b2d35] shadow-xs"
                        : "bg-white/70 hover:bg-white text-gray-700 hover:text-black border-gray-300"
                    }`}
                  >
                    <ArrowUp
                      className={`w-3.5 h-3.5 stroke-[2.5] ${
                        sentido === "Subida" ? "text-[#22c55e]" : "text-gray-500"
                      }`}
                    />
                    <span>Subida</span>
                  </button>

                  {/* Bajada */}
                  <button
                    type="button"
                    onClick={() => setSentido("Bajada")}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                      sentido === "Bajada"
                        ? "bg-[#1c1d22] text-white border-[#2b2d35] shadow-xs"
                        : "bg-white/70 hover:bg-white text-gray-700 hover:text-black border-gray-300"
                    }`}
                  >
                    <ArrowDown
                      className={`w-3.5 h-3.5 stroke-[2.5] ${
                        sentido === "Bajada" ? "text-[#ef4444]" : "text-gray-500"
                      }`}
                    />
                    <span>Bajada</span>
                  </button>
                </div>
              </div>

              {/* Row 4: 12 Barras de Personas (Persona 1 a Persona 12) */}
              <div className="pt-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3">
                  {Array.from({ length: 12 }).map((_, i) => {
                    const slotNum = i + 1;
                    const currentValue = personas[i] || "";
                    const isOpen = activeSlotDropdown === i;

                    // Set of names assigned to ANY other slot (to strictly prevent duplicates)
                    const assignedInOtherSlots = new Set(
                      personas
                        .filter((p, idx) => idx !== i && p.trim().length > 0)
                        .map((p) => p.trim().toUpperCase())
                    );

                    // Only candidates NOT already assigned to another slot are available
                    const availableCandidates = allCandidates.filter(
                      (c) => !assignedInOtherSlots.has(c.nombre.trim().toUpperCase())
                    );

                    // Search query for this slot if actively typing
                    const query = slotSearchQuery[i] !== undefined ? slotSearchQuery[i].trim().toLowerCase() : "";
                    const isShowingAll = forceShowAllSlot === i || !query;

                    // Filter available candidates by search query
                    const filteredCandidates = availableCandidates.filter((c) => {
                      if (isShowingAll) return true;
                      return c.nombre.toLowerCase().includes(query);
                    });

                    // Check if current typed/saved value is duplicated in another slot
                    const duplicateSlotIndex = personas.findIndex(
                      (p, idx) =>
                        idx !== i &&
                        currentValue.trim().length > 0 &&
                        p.trim().toUpperCase() === currentValue.trim().toUpperCase()
                    );
                    const isDuplicate = duplicateSlotIndex !== -1;

                    return (
                      <div
                        key={slotNum}
                        ref={(el) => {
                          if (isOpen) activeSlotRef.current = el;
                        }}
                        className={`relative ${isOpen ? "z-50" : "z-10"}`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs md:text-sm font-bold text-black block">
                            Persona {slotNum}
                          </label>
                          {isDuplicate && (
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#ef4444] bg-[#1c1d22] border border-[#ef4444]/40 px-2 py-0.5 rounded-lg shadow-2xs">
                              <AlertCircle className="w-3 h-3 text-[#ef4444] shrink-0" />
                              <span>Duplicada en Persona {duplicateSlotIndex + 1}</span>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {/* Searchable input */}
                          <div className="relative flex-1">
                            <input
                              type="text"
                              value={currentValue}
                              onFocus={(e) => {
                                e.target.select();
                                setForceShowAllSlot(i);
                                setSlotSearchQuery((prev) => ({ ...prev, [i]: "" }));
                                setActiveSlotDropdown(i);
                              }}
                              onChange={(e) => {
                                const val = e.target.value.toUpperCase();
                                handlePersonChange(i, val);
                                setForceShowAllSlot(null);
                                setSlotSearchQuery((prev) => ({ ...prev, [i]: val }));
                                setActiveSlotDropdown(i);
                              }}
                              onBlur={() => {
                                setTimeout(() => {
                                  if (addingPersonSlot === null) {
                                    validateAndCleanSlot(i);
                                  }
                                }, 180);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  e.preventDefault();
                                  validateAndCleanSlot(i);
                                  setActiveSlotDropdown(null);
                                } else if (e.key === "Enter") {
                                  e.preventDefault();
                                  if (filteredCandidates.length === 1) {
                                    handleSelectCandidate(i, filteredCandidates[0].nombre);
                                  } else {
                                    validateAndCleanSlot(i);
                                    setActiveSlotDropdown(null);
                                    (e.target as HTMLInputElement).blur();
                                  }
                                }
                              }}
                              placeholder={`Persona ${slotNum}`}
                              className={`w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm uppercase text-slate-800 font-semibold placeholder-slate-500 focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 transition-all ${
                                isDuplicate
                                  ? "bg-red-100/90 border-2 border-red-600 text-red-950 focus:ring-2 focus:ring-red-500"
                                  : ""
                              } ${currentValue ? "pr-14" : "pr-8"}`}
                            />

                            {/* Boton para limpiar valor actual si existe */}
                            {currentValue && (
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePersonChange(i, "");
                                  setSlotSearchQuery((prev) => ({ ...prev, [i]: "" }));
                                }}
                                className="absolute right-8 top-2.5 text-gray-500 hover:text-red-700 cursor-pointer p-0.5"
                                title="Borrar persona seleccionada"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isOpen) {
                                  validateAndCleanSlot(i);
                                  setActiveSlotDropdown(null);
                                } else {
                                  setForceShowAllSlot(i);
                                  setSlotSearchQuery((prev) => ({ ...prev, [i]: "" }));
                                  setActiveSlotDropdown(i);
                                }
                              }}
                              className="absolute right-2 top-2.5 text-gray-600 hover:text-black cursor-pointer p-0.5"
                              title={isOpen ? "Cerrar lista desplegable" : "Ver lista de candidatos"}
                            >
                              <ChevronsUpDown className="w-4 h-4" />
                            </button>

                            {/* Dropdown list for this slot */}
                            {isOpen && (
                              <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-gray-100 border border-gray-400 rounded-lg shadow-2xl max-h-60 overflow-y-auto divide-y divide-gray-200">
                                {/* Header con botón visible de CERRAR */}
                                <div className="p-2 bg-gray-200 border-b border-gray-300 flex items-center justify-between text-xs sticky top-0 z-20">
                                  <div className="flex items-center gap-1.5">
                                    {/* Link de Ver disponibles eliminado */}
                                  </div>

                                  <button
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      validateAndCleanSlot(i);
                                      setActiveSlotDropdown(null);
                                    }}
                                    className="px-2.5 py-1 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs ml-auto"
                                    title="Cerrar lista desplegable"
                                  >
                                    <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                                    <span>Cerrar</span>
                                  </button>
                                </div>

                                {filteredCandidates.length === 0 ? (
                                  <div className="p-3.5 text-xs text-center space-y-2.5">
                                    {query ? (
                                      <div className="bg-red-100/90 border border-red-300 rounded-xl p-3 text-left space-y-1.5 shadow-2xs">
                                        <div className="flex items-center gap-1.5 text-red-700 font-black text-xs">
                                          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                                          <span>PARÁMETRO NO REGISTRADO</span>
                                        </div>
                                        </div>
                                    ) : (
                                      <div className="p-2 text-gray-600">
                                        <p className="text-xs font-semibold">
                                          {availableCandidates.length === 0 && allCandidates.length > 0
                                            ? "Todas las personas registradas ya han sido asignadas a otras casillas de este viaje."
                                            : "No hay personas registradas disponibles en Colaboradores, Contratistas ni Extras."}
                                        </p>
                                      </div>
                                    )}

                                    {/* Botón Obligatorio para Agregar Persona eliminado */}
                                  </div>
                                ) : (
                                  filteredCandidates.map((cand) => {
                                    const isSelected = cand.nombre === currentValue;
                                    return (
                                      <button
                                        key={cand.nombre}
                                        type="button"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          handleSelectCandidate(i, cand.nombre);
                                        }}
                                        onClick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          handleSelectCandidate(i, cand.nombre);
                                        }}
                                        className={`w-full text-left px-3 py-2 transition-colors flex items-center justify-between group cursor-pointer ${
                                          isSelected ? "bg-amber-100/80 hover:bg-amber-100" : "hover:bg-gray-200"
                                        }`}
                                      >
                                        <div>
                                          <p className={`text-xs uppercase group-hover:text-blue-800 flex items-center gap-1.5 ${
                                            isSelected ? "font-black text-blue-900" : "font-bold text-black"
                                          }`}>
                                            <span>{cand.nombre}</span>
                                            {isSelected && (
                                              <span className="text-[10px] text-blue-700 font-bold bg-blue-100 border border-blue-300 rounded px-1">
                                                Seleccionado
                                              </span>
                                            )}
                                          </p>
                                          <p className="text-[10px] text-gray-600 uppercase">
                                            {cand.cargoOEmpresa}{" "}
                                            {cand.departamento && `• ${cand.departamento}`}
                                          </p>
                                        </div>
                                        <span
                                          className={`text-[9px] px-2 py-0.5 rounded font-bold uppercase border ${
                                            cand.tipo === "Colaborador"
                                              ? "bg-[#14281d] text-[#22c55e] border-[#22c55e]/40"
                                              : cand.tipo === "Contratista"
                                              ? "bg-[#231936] text-[#a855f7] border-[#a855f7]/40"
                                              : cand.tipo === "Extra"
                                              ? "bg-[#2b1f14] text-[#f97316] border-[#f97316]/40"
                                              : "bg-[#1c2438] text-[#60a5fa] border-[#60a5fa]/40"
                                          }`}
                                        >
                                          {cand.tipo}
                                        </span>
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>

                          {/* Circulo con + para agregar persona no existente */}
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onClick={() => {
                              handleOpenSlotModal(slotNum);
                            }}
                            className="w-9 h-9 rounded-lg bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] flex items-center justify-center text-white cursor-pointer transition-colors shrink-0 shadow-2xs"
                            title={`Agregar nueva persona para Persona ${slotNum}`}
                          >
                            <PlusCircle className="w-4 h-4 text-yellow-300" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Botones Cancelar / Limpiar y Guardar */}
              <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-300">
                <button
                  type="button"
                  onClick={standaloneFormOnly ? resetMainForm : closeModal}
                  disabled={
                    standaloneFormOnly &&
                    !(
                      conductor.trim() ||
                      ticket.trim() ||
                      sentido !== "Subida" ||
                      personas.some((p) => p.trim().length > 0) ||
                      Object.values(slotSearchQuery).some((q) => String(q || "").trim().length > 0)
                    )
                  }
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
                >
                  <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                  <span>{standaloneFormOnly ? "Limpiar" : "Cancelar"}</span>
                </button>
                <button
                  type="submit"
                  disabled={!conductor.trim() || !personas.some(p => p.trim().length > 0) || isSubmitting}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                  <span>{isSubmitting ? "Guardando..." : "Guardar"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal REGISTRO GENERAL: Agregar Persona para el slot Persona X (Replicado idéntico de Escáner Universal) */}
      {addingPersonSlot !== null && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-gray-100 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 text-black border border-gray-300 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-300 pb-3">
              <div>
                <h3 className="text-sm md:text-base font-bold text-black uppercase tracking-wide">
                  REGISTRO PERSONA {addingPersonSlot}
                </h3>
              </div>
            </div>

            {/* Selector de Sección: Colaboradores, Contratistas, Extras */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-800 block">
                Selecciona la categoría de ingreso:
              </label>
              <div className="grid grid-cols-3 gap-2 p-1.5 bg-gray-200 rounded-xl border border-gray-300">
                <button
                  type="button"
                  onClick={() => {
                    setModalCategory("colaboradores");
                    setModalError(null);
                    setModalErrorField(null);
                  }}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    modalCategory === "colaboradores"
                      ? "bg-[#1c1d22] text-white shadow-xs"
                      : "text-gray-700 hover:bg-gray-300"
                  }`}
                >
                  <IdCard
                    className={`w-4 h-4 ${
                      modalCategory === "colaboradores" ? "text-yellow-300" : "text-gray-600"
                    }`}
                  />
                  <span className="truncate">Colaboradores</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setModalCategory("contratistas");
                    setModalError(null);
                    setModalErrorField(null);
                  }}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    modalCategory === "contratistas"
                      ? "bg-[#1c1d22] text-white shadow-xs"
                      : "text-gray-700 hover:bg-gray-300"
                  }`}
                >
                  <Building2
                    className={`w-4 h-4 ${
                      modalCategory === "contratistas" ? "text-yellow-300" : "text-gray-600"
                    }`}
                  />
                  <span className="truncate">Contratistas</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setModalCategory("extras");
                    setModalError(null);
                    setModalErrorField(null);
                  }}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    modalCategory === "extras"
                      ? "bg-[#1c1d22] text-white shadow-xs"
                      : "text-gray-700 hover:bg-gray-300"
                  }`}
                >
                  <PlusCircle
                    className={`w-4 h-4 ${
                      modalCategory === "extras" ? "text-yellow-300" : "text-gray-600"
                    }`}
                  />
                  <span className="truncate">Extras</span>
                </button>
              </div>
            </div>

            {/* Error Banner inside Modal */}
            {modalError && (
              <div className="bg-red-50 border border-red-400 text-red-800 px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 text-xs font-semibold animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{modalError}</div>
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setModalErrorField(null);
                  }}
                  className="text-red-700 hover:text-red-900 cursor-pointer p-0.5"
                  title="Cerrar alerta"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Formulario Dinámico */}
            <form onSubmit={handleConfirmAddNewPerson} autoComplete="off" className="space-y-3.5 pt-1">
              {/* Form Colaboradores */}
              {modalCategory === "colaboradores" && (
                <div className="space-y-3">
                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">
                      Nombre y Apellido
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      autoComplete="off"
                      spellCheck={false}
                      list="toyota-colab-nombres-list"
                      value={colabNombre}
                      onChange={(e) => handleColabNombreChange(e.target.value.toUpperCase())}
                      placeholder="Ej: Jhon Cardenas"
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    />
                    <datalist id="toyota-colab-nombres-list">
                      {dirColaboradores.map((item) => (
                        <option key={item.id} value={item.nombre} />
                      ))}
                    </datalist>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        Cargo
                      </label>
                      <input
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        value={colabCargo}
                        onChange={(e) => setColabCargo(e.target.value.toUpperCase())}
                        placeholder="Ej: Coordinador de seguridad"
                        className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs md:text-sm font-bold text-black block">
                          Departamento
                        </label>
                        {colabDepto && (
                          <button
                            type="button"
                            onClick={() => {
                              setColabDepto("");
                              if (modalErrorField === "colabDepto") {
                                setModalErrorField(null);
                                setModalError(null);
                              }
                            }}
                            className="px-2 py-0.5 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[10px] font-bold rounded-md flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                            title="Borrar departamento seleccionado"
                          >
                            <X className="w-3 h-3 text-red-500 stroke-[2.5]" />
                            <span>Borrar</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        list="toyota-colab-deptos-list"
                        value={colabDepto}
                        onChange={(e) => {
                          setColabDepto(e.target.value.toUpperCase());
                          if (modalErrorField === "colabDepto") {
                            setModalErrorField(null);
                            setModalError(null);
                          }
                        }}
                        placeholder="Ej: SEGURIDAD Y PREVENCION"
                        className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                          modalErrorField === "colabDepto"
                            ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                            : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                        }`}
                      />
                      <datalist id="toyota-colab-deptos-list">
                        {departamentos.map((item) => (
                          <option key={item.id} value={item.nombre} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                </div>
              )}

              {/* Form Contratistas */}
              {modalCategory === "contratistas" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        Nombre y Apellido
                      </label>
                      <input
                        type="text"
                        required
                        autoFocus
                        autoComplete="off"
                        spellCheck={false}
                        list="toyota-cont-nombres-list"
                        value={contNombre}
                        onChange={(e) => handleContNombreChange(e.target.value.toUpperCase())}
                        placeholder="Ej: Pedro Perez"
                        className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      />
                      <datalist id="toyota-cont-nombres-list">
                        {dirContratistas.map((item) => (
                          <option key={item.id} value={item.nombre} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        Cédula de Identidad
                      </label>
                      <input
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        value={contCedula}
                        onChange={(e) => setContCedula(e.target.value.toUpperCase())}
                        placeholder="Ej: V-12.345.678"
                        className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs md:text-sm font-bold text-black block">
                        Empresa
                      </label>
                      {contEmpresa && (
                        <button
                          type="button"
                          onClick={() => {
                            setContEmpresa("");
                            if (modalErrorField === "contEmpresa") {
                              setModalErrorField(null);
                              setModalError(null);
                            }
                          }}
                          className="px-2 py-0.5 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[10px] font-bold rounded-md flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                          title="Borrar empresa seleccionada"
                        >
                          <X className="w-3 h-3 text-red-500 stroke-[2.5]" />
                          <span>Borrar</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      list="toyota-cont-empresas-list"
                      value={contEmpresa}
                      onChange={(e) => {
                        setContEmpresa(e.target.value.toUpperCase());
                        if (modalErrorField === "contEmpresa") {
                          setModalErrorField(null);
                          setModalError(null);
                        }
                      }}
                      placeholder="Ej: CONTRATISTA C.A."
                      className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                        modalErrorField === "contEmpresa"
                          ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                          : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      }`}
                    />
                    <datalist id="toyota-cont-empresas-list">
                      {empresas.map((item) => (
                        <option key={item.id} value={item.nombre} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">
                      Observación
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      value={contObservacion}
                      onChange={(e) => setContObservacion(e.target.value.toUpperCase())}
                      placeholder="Ej: Mantenimiento correctivo"
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    />
                  </div>
                </div>
              )}

              {/* Form Extras */}
              {modalCategory === "extras" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        Nombre y Apellido
                      </label>
                      <input
                        type="text"
                        required
                        autoFocus
                        autoComplete="off"
                        spellCheck={false}
                        list="toyota-extra-nombres-list"
                        value={extraNombre}
                        onChange={(e) => handleExtraNombreChange(e.target.value.toUpperCase())}
                        placeholder="Ej: Carlos Mendez"
                        className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      />
                      <datalist id="toyota-extra-nombres-list">
                        {dirExtras.map((item) => (
                          <option key={item.id} value={item.nombre} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        Cédula de Identidad
                      </label>
                      <input
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        value={extraCedula}
                        onChange={(e) => setExtraCedula(e.target.value.toUpperCase())}
                        placeholder="Ej: V-18.990.123"
                        className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs md:text-sm font-bold text-black block">
                        Dependencia
                      </label>
                      {extraDependencia && (
                        <button
                          type="button"
                          onClick={() => {
                            setExtraDependencia("");
                            if (modalErrorField === "extraDependencia") {
                              setModalErrorField(null);
                              setModalError(null);
                            }
                          }}
                          className="px-2 py-0.5 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[10px] font-bold rounded-md flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                          title="Borrar dependencia seleccionada"
                        >
                          <X className="w-3 h-3 text-red-500 stroke-[2.5]" />
                          <span>Borrar</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      list="toyota-extra-dependencias-list"
                      value={extraDependencia}
                      onChange={(e) => {
                        setExtraDependencia(e.target.value.toUpperCase());
                        if (modalErrorField === "extraDependencia") {
                          setModalErrorField(null);
                          setModalError(null);
                        }
                      }}
                      placeholder="Ej: Planta de alimentos"
                      className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                        modalErrorField === "extraDependencia"
                          ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                          : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      }`}
                    />
                    <datalist id="toyota-extra-dependencias-list">
                      {dependencias.map((item) => (
                        <option key={item.id} value={item.nombre} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="text-xs md:text-sm font-bold text-black block mb-1">
                      Observación
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      value={extraObservacion}
                      onChange={(e) => setExtraObservacion(e.target.value.toUpperCase())}
                      placeholder="Ej: Reunion directiva"
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                    />
                  </div>
                </div>
              )}

              {/* Botones de acción: Cancelar y Guardar */}
              <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-300">
                <button
                  type="button"
                  onClick={() => {
                    setAddingPersonSlot(null);
                    resetRegistroGeneralForm();
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm"
                >
                  <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                  <span>Cancelar</span>
                </button>
                {(() => {
                  const currentName =
                    modalCategory === "colaboradores"
                      ? colabNombre
                      : modalCategory === "contratistas"
                      ? contNombre
                      : extraNombre;
                  const isValid = Boolean(currentName.trim());

                  return (
                    <button
                      type="submit"
                      disabled={!isValid}
                      className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                      <span>Guardar</span>
                    </button>
                  );
                })()}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Enlace Directo Móvil (Solo Registro de Toyota) */}
      {!standaloneFormOnly && isEnlaceModalOpen && (
        <div
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setIsEnlaceModalOpen(false)}
        >
          <div
            className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl w-full max-w-lg flex flex-col shadow-2xl overflow-hidden text-gray-900"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-[#cbd5e1]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-black border border-gray-700 rounded-xl flex items-center justify-center text-cyan-400 shrink-0 shadow-xs">
                  <Smartphone className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-gray-900 uppercase tracking-wide">
                    ENLACE DE REGISTRO DE TOYOTA
                  </h3>
                  <p className="text-[11px] text-gray-700 font-medium">
                    Extensión exclusiva para registro desde teléfonos móviles
                  </p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5 bg-[#cbd5e1]">
              {/* URL Box */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-black text-gray-800 uppercase tracking-wider">
                  URL DE EXTENSIÓN DE TOYOTA
                </label>
                <input
                  type="text"
                  readOnly
                  value={enlaceToyotaUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="w-full bg-white border border-gray-400 rounded-xl px-3.5 py-2.5 font-mono text-xs text-gray-900 font-semibold select-all normal-case focus:outline-none focus:border-black shadow-inner"
                />
              </div>

              {/* Copy & Open Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(enlaceToyotaUrl);
                      } else {
                        fallbackCopyText(enlaceToyotaUrl);
                      }
                    } catch {
                      fallbackCopyText(enlaceToyotaUrl);
                    }
                    setCopiedEnlaceSuccess(true);
                    showAppToast({
                      title: "ENLACE COPIADO",
                      message: "Enlace de registro de Toyota copiado al portapapeles.",
                      moduleLabel: "CONTROL TOYOTA",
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
                  href={enlaceToyotaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md border bg-[#1c1d22] hover:bg-[#252830] text-white border-[#2b2d35]"
                >
                  <ExternalLink className="w-4 h-4 text-amber-400 stroke-[2.5]" />
                  <span>Abrir Enlace</span>
                </a>
              </div>
            </div>

            {/* Footer */}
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

      {!standaloneFormOnly && (
        <>
      {/* 1. Modal PIN para Eliminar Registro */}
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
        description="Para eliminar este traslado, ingrese la clave de borrado. Esta acción no se puede deshacer."
        confirmText="Eliminar"
        confirmVariant="danger"
        masterPin={config?.claveBorrarDatos || "VALQUIRIA"}
        validPins={[config?.claveBorrarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Trash2 className="w-4 h-4 text-red-500" />}
      />

      {/* 2. Modal PIN para Editar Registro */}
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
        description="Para editar este traslado, ingrese la clave de edición."
        confirmText="Continuar"
        confirmVariant="dark"
        masterPin={config?.claveEditar || "VALQUIRIA"}
        validPins={[config?.claveEditar || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Edit2 className="w-4 h-4 text-yellow-300" />}
      />

      {/* 3. Modal PIN para Descargar Detalle de Traslado (.txt) */}
      <DeletePinModal
        isOpen={isDownloadPinOpen}
        onClose={() => setIsDownloadPinOpen(false)}
        onConfirm={() => {
          if (viewingRecord) {
            handleDownloadTxt(viewingRecord);
            setViewingRecord(null);
          }
          setIsDownloadPinOpen(false);
        }}
        title="Confirmar Descarga"
        description="Para descargar el detalle del traslado en formato bloc de notas (.txt), ingrese la clave de descarga."
        confirmText="Descargar"
        confirmVariant="dark"
        masterPin={config?.claveDescargarDatos || "VALQUIRIA"}
        validPins={[config?.claveDescargarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Download className="w-4 h-4 text-orange-500" />}
      />

      {/* 4. Modal PIN para Descargar Historial Completo (Excel) */}
      <DeletePinModal
        isOpen={isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
        onConfirm={handleConfirmDownload}
        title="Confirmar Descarga"
        description="Para descargar el historial completo de traslados, ingrese la clave de descarga."
        confirmText="Descargar"
        confirmVariant="dark"
        masterPin={config?.claveDescargarDatos || "VALQUIRIA"}
        validPins={[config?.claveDescargarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Download className="w-4 h-4 text-orange-500" />}
      />
        </>
      )}
    </div>
  );
};
