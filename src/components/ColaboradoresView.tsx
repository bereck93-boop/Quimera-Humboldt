import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Shield,
  Moon,
  Sun,
  ArrowRight,
  X,
  Trash2,
  Download,
  Edit2,
  MoreHorizontal,
  Upload,
  User,
  ZoomIn,
  Mic,
  MicOff,
  Volume2,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  QrCode,
  Database,
  LogIn,
  LogOut,
  Check,
  Calendar,
  Search,
  AlertTriangle,
  AlertCircle,
  Eye,
} from "lucide-react";
import { formatMonthSpanish, matchDateFilter, formatDateTime } from "../utils/dateUtils";
import { ColaboradorRecord, DirectoryItem, MasterConfig } from "../types";
import { matchesSearchTerm, isSamePerson } from "../utils/searchUtils";
import { SectionHeader } from "./SectionHeader";
import { DeletePinModal } from "./DeletePinModal";
import { exportToExcel } from "../utils/exportUtils";
import { SuccessToast, showAppToast } from "./SuccessToast";
import { EnlaceModal } from "./EnlaceModal";
import { DirectoryViewerModal } from "./DirectoryViewerModal";
import { EvidenciaCell, EvidenciaPreviewModal, EvidenciaPreviewTarget } from "./EvidenciaCell";
import { CATALOG_SYNC_EVENT } from "../utils/catalogSync";

// Helper for compressing uploaded collaborator photo
const compressImageFile = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const maxWidth = 360;
        const maxHeight = 360;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        resolve(dataUrl);
      };
      img.onerror = (error) => reject(error);
    };
    reader.onerror = (error) => reject(error);
  });
};

// Clean and normalize strings for robust speech matching
function normalizeText(text: string): string {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanVoiceCommand(raw: string): string {
  let text = normalizeText(raw);
  const prefixes = [
    "registrar a",
    "registra a",
    "registrar al colaborador",
    "registra al colaborador",
    "registrar al",
    "registra al",
    "registrar",
    "registra",
    "ingreso de",
    "ingreso a",
    "ingreso",
    "colaborador",
    "pase de",
    "entrada de",
    "entrada a",
    "entrada",
    "agrega a",
    "agregar a",
    "anota a",
    "nuevo colaborador",
    "nuevo",
    "pase",
  ];
  for (const prefix of prefixes) {
    if (text.startsWith(prefix + " ")) {
      text = text.slice(prefix.length + 1).trim();
      break;
    }
  }
  return text;
}

// Gentle pleasant audio beep on successful voice match
const playSuccessSound = () => {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const audioCtx = new AudioContextClass();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
    osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.08); // A5
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.28);
  } catch (e) {
    // Ignore audio permission constraint if any
  }
};

export interface DepartmentItem {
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

interface ColaboradoresViewProps {
  records: ColaboradorRecord[];
  directory: DirectoryItem[];
  config?: MasterConfig;
  selectedMonth: string;
  onAddRecord: (rec: Omit<ColaboradorRecord, "id">) => Promise<void>;
  onUpdateRecord: (id: string, updates: Partial<ColaboradorRecord>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onDeleteAll: () => void;
  onOpenDirectory: () => void;
  onOpenAI: () => void;
  onOpenDateSettings: () => void;
  standaloneViewOnly?: boolean;
}

export const ColaboradoresView: React.FC<ColaboradoresViewProps> = ({
  records,
  directory,
  config,
  selectedMonth,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onDeleteAll,
  onOpenDirectory,
  onOpenAI,
  onOpenDateSettings,
  standaloneViewOnly = false,
}) => {
  const [activeTab, setActiveTab] = useState<"activos" | "egresos">("activos");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedDirectoryId, setSelectedDirectoryId] = useState("");
  const [showManualModal, setShowManualModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ColaboradorRecord | null>(null);
  const [pendingEditRecord, setPendingEditRecord] = useState<ColaboradorRecord | null>(null);
  const [statusMenuTarget, setStatusMenuTarget] = useState<{
    record: ColaboradorRecord;
    rect: { top: number; right: number; bottom: number; left: number };
  } | null>(null);
  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [isEnlaceModalOpen, setIsEnlaceModalOpen] = useState(false);
  const [isDbViewerOpen, setIsDbViewerOpen] = useState(false);

  const enlaceUrl =
    typeof window !== "undefined" ? `${window.location.origin}/?vista=colaboradores-registro` : "";

  // Departments list for autocomplete/datalist
  const [departamentos, setDepartamentos] = useState<DepartmentItem[]>(getInitialDepartamentos);

  useEffect(() => {
    const handleSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ catalogId: string; items: DepartmentItem[] }>).detail;
      if (detail?.catalogId === "departamentos" && Array.isArray(detail.items)) {
        setDepartamentos(detail.items);
      }
    };
    window.addEventListener(CATALOG_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(CATALOG_SYNC_EVENT, handleSync);
  }, []);

  // Manual form state
  const [formNombre, setFormNombre] = useState("");
  const [formCargo, setFormCargo] = useState("");
  const [formDepto, setFormDepto] = useState("");
  const [formFotoUrl, setFormFotoUrl] = useState("");
  const [formEstatus, setFormEstatus] = useState<"Pernocta" | "Activo" | "Egresado">("Activo");
  const [modalError, setModalError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lightbox preview for enlarged photo
  const [evidenciaPreview, setEvidenciaPreview] = useState<EvidenciaPreviewTarget | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    name: string;
    cargo?: string;
    depto?: string;
    estatus?: string;
  } | null>(null);

  // Voice recognition state
  const [isListening, setIsListening] = useState(false);
  const [continuousMode, setContinuousMode] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [confirmationList, setConfirmationList] = useState<DirectoryItem[]>([]);
  const [voiceSuccessNotification, setVoiceSuccessNotification] = useState<{
    name: string;
    cargo: string;
    fotoUrl?: string;
  } | null>(null);

  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef(isListening);
  isListeningRef.current = isListening;

  const [toastState, setToastState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    detail?: string;
    type?: "success" | "error";
  }>({
    isOpen: false,
    title: "¡PROCESO EXITOSO!",
    message: "",
  });
  
  const showToast = (
    message: string,
    detail?: string,
    title: string = "¡PROCESO EXITOSO!",
    type: "success" | "error" = "success"
  ) => {
    showAppToast({
      title,
      message,
      detail,
      moduleLabel: "COLABORADORES",
      type,
    });
  };

  const enrichWithDirectoryPhoto = (rec: ColaboradorRecord): ColaboradorRecord => {
    if (rec.fotoUrl && rec.fotoUrl.trim()) return rec;
    const normName = normalizeText(rec.nombreApellido);
    const normCedDigits = (rec.cedula || "").replace(/\D/g, "");
    const match = directory.find(
      (d) =>
        (normName && normalizeText(d.nombre) === normName) ||
        (normCedDigits.length > 0 && (d.cedula || "").replace(/\D/g, "") === normCedDigits)
    );
    return match?.fotoUrl ? { ...rec, fotoUrl: match.fotoUrl } : rec;
  };

  const handleConfirmDownload = async () => {
    const baseList = filteredList.length > 0 ? filteredList : records;
    const isEgresoView = activeTab === "egresos" || baseList.some((r) => Boolean(r.fechaHoraEgreso || r.estatus === "Egresado"));
    const listToExport = baseList.map((raw) => {
      const rec = enrichWithDirectoryPhoto(raw);
      const estatusLabel =
        rec.estatus === "Activo"
          ? "Ingreso"
          : rec.estatus === "Egresado"
            ? "Egreso"
            : rec.estatus || "-";
      const row: Record<string, any> = {
        "Nombre y Apellido": rec.nombreApellido || "-",
        "Cargo": rec.cargo || "-",
        "Departamento": rec.departamento || "-",
      };
      if (isEgresoView) {
        row["Fecha y Hora de Ingreso"] = rec.fechaHoraIngreso || rec.fechaHora || "-";
        row["Fecha y Hora de Egreso"] = rec.fechaHoraEgreso || "-";
      } else {
        row["Fecha y Hora"] = rec.fechaHoraIngreso || rec.fechaHora || "-";
      }
      row["Estatus"] = estatusLabel;
      if (rec.fotoUrl) {
        row.fotoUrl = rec.fotoUrl;
      }
      if (rec.evidenciaFotoUrl) {
        row.evidenciaFotoUrl = rec.evidenciaFotoUrl;
      }
      if (rec.evidenciaDocumentoUrl) {
        row.evidenciaDocumentoUrl = rec.evidenciaDocumentoUrl;
      }
      if (rec.evidenciaEgresoFotoUrl) {
        row.evidenciaEgresoFotoUrl = rec.evidenciaEgresoFotoUrl;
      }
      if (rec.evidenciaEgresoDocumentoUrl) {
        row.evidenciaEgresoDocumentoUrl = rec.evidenciaEgresoDocumentoUrl;
      }
      return row;
    });
    setIsDownloadModalOpen(false);
    await exportToExcel(listToExport, "Colaboradores", "Colaboradores");
  };

  // Filter records
  const activeRecords = records.filter((r) => r.estatus === "Pernocta" || r.estatus === "Activo");
  
  const egressRecords = useMemo(() => {
    if (selectedMonth === "all") {
      return records.filter((r) => r.estatus === "Egresado");
    }
    return records.filter((r) => {
      if (r.estatus !== "Egresado") return false;
      const dateStr = r.fechaHoraEgreso || r.fechaHora || "";
      return matchDateFilter(dateStr, selectedMonth);
    });
  }, [records, selectedMonth]);

  const filteredActiveRecords = activeRecords.filter((r) => matchesSearchTerm(r, searchTerm));
  const filteredEgressRecords = egressRecords.filter((r) => matchesSearchTerm(r, searchTerm));

  const currentList = activeTab === "activos" ? activeRecords : egressRecords;

  const filteredList = activeTab === "activos" ? filteredActiveRecords : filteredEgressRecords;

  // Directorio disponible: excluye colaboradores que ya estén Activo o Pernocta (por nombre, cédula o coincidencia de nombre completo/corto) para evitar duplicados
  const availableDirectory = useMemo(() => {
    const activeList = records.filter((r) => r.estatus === "Activo" || r.estatus === "Pernocta");
    return directory.filter(
      (d) =>
        !activeList.some((r) =>
          isSamePerson(
            { nombre: d.nombre, cedula: d.cedula },
            { nombre: r.nombreApellido, cedula: r.cedula },
            { allowOneDigitOcrDiff: true }
          )
        )
    );
  }, [directory, records]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImageFile(file);
        setFormFotoUrl(compressed);
      } catch (err) {
        console.error("Error al procesar la foto:", err);
      }
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      try {
        const compressed = await compressImageFile(file);
        setFormFotoUrl(compressed);
      } catch (err) {
        console.error("Error al procesar la foto:", err);
      }
    }
  };

  const handleQuickRegister = async () => {
    if (!selectedDirectoryId) return;
    const item = directory.find((d) => d.id === selectedDirectoryId);
    if (!item) return;

    const isAlreadyActive = records.some(
      (r) =>
        (r.estatus === "Activo" || r.estatus === "Pernocta") &&
        isSamePerson(
          { nombre: item.nombre, cedula: item.cedula },
          { nombre: r.nombreApellido, cedula: r.cedula },
          { allowOneDigitOcrDiff: true }
        )
    );

    if (isAlreadyActive) {
      showToast("Registro ya activo", `El colaborador "${item.nombre}" ya se encuentra activo en el sistema.`, "REGISTRO ACTIVO", "error");
      return;
    }

    const now = new Date();
    const formattedDate = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: true })}`;

    showToast(
      "Colaborador registrado exitosamente",
      `${item.nombre} • ${item.cargo || "COLABORADOR"}`
    );
    setSelectedDirectoryId("");

    try {
      await onAddRecord({
        nombreApellido: item.nombre,
        cedula: item.cedula || "",
        cargo: item.cargo || "COLABORADOR",
        departamento: item.departamento || "GENERAL",
        telefono: item.telefono || "",
        fechaIngreso: item.fechaIngreso || "",
        fechaHora: formattedDate,
        fechaHoraIngreso: formattedDate,
        fechaHoraEgreso: "",
        estatus: "Activo",
        fotoUrl: item.fotoUrl || "",
        timestamp: Date.now(),
      });
    } catch (err: any) {
      console.error("Error al registrar colaborador:", err);
      showToast("Error al guardar en base de datos", err?.message, "ERROR", "error");
    }
  };

  // --- Voice Processing and Auto-Registration Logic ---
  const processVoiceResult = useCallback(
    async (spokenPhrase: string) => {
      const cleaned = cleanVoiceCommand(spokenPhrase);
      if (!cleaned || cleaned.length < 2) return;

      setTranscript(spokenPhrase);
      setVoiceStatus(`Procesando: "${spokenPhrase}"...`);

      // 1. Search in directory
      const matches: { item: DirectoryItem; score: number }[] = [];

      for (const item of directory) {
        const normItemName = normalizeText(item.nombre);
        if (!normItemName) continue;

        let score = 0;

        // Exact match
        if (normItemName === cleaned) {
          score = 100;
        } else if (normItemName.includes(cleaned) || cleaned.includes(normItemName)) {
          score = 85;
        } else {
          // Word overlap matching (e.g. "Jhon" or "Cardenas")
          const spokenWords = cleaned.split(" ").filter((w) => w.length >= 3);
          const itemWords = normItemName.split(" ").filter((w) => w.length >= 3);
          if (spokenWords.length > 0 && itemWords.length > 0) {
            const matchedWords = spokenWords.filter((sw) => itemWords.some((iw) => iw.includes(sw) || sw.includes(iw)));
            if (matchedWords.length > 0) {
              score = (matchedWords.length / spokenWords.length) * 75;
            }
          }
        }

        if (score >= 50) {
          matches.push({ item, score });
        }
      }

      matches.sort((a, b) => b.score - a.score);
      const bestMatches = matches.map((m) => m.item);

      const now = new Date();
      const formattedDate = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: true })}`;

      if (bestMatches.length > 0) {
        // Matched in directory
        setConfirmationList(bestMatches);
        setVoiceStatus(`Selecciona el colaborador:`);
      } else {
        // Not in directory
        setVoiceStatus(`No se encontró "${spokenPhrase}".`);
      }
    },
    [directory, onAddRecord]
  );

  // Initialize Speech Recognition
  const startListening = () => {
    const SpeechRecognitionClass =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      showToast(
        "Navegador no compatible",
        "El reconocimiento de voz por navegador requiere Google Chrome o Microsoft Edge.",
        "AVISO DE VOZ",
        "error"
      );
      return;
    }

    try {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }

      const recognition = new SpeechRecognitionClass();
      recognition.lang = "es-ES";
      recognition.continuous = continuousMode;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceStatus("Escuchando... Di el nombre del colaborador");
      };

      recognition.onresult = (event: any) => {
        const lastResultIndex = event.results.length - 1;
        const spoken = event.results[lastResultIndex][0].transcript;
        if (spoken && spoken.trim()) {
          processVoiceResult(spoken.trim());
        }
      };

      recognition.onerror = (event: any) => {
        console.warn("Speech recognition error:", event.error);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceStatus("Permiso de micrófono denegado. Por favor permite el acceso al micrófono.");
          setIsListening(false);
        } else if (event.error === "no-speech") {
          setVoiceStatus("No se detectó voz. Intenta decir el nombre de nuevo.");
        } else {
          setVoiceStatus(`Error de voz: ${event.error}`);
        }
      };

      recognition.onend = () => {
        if (continuousMode && isListeningRef.current) {
          try {
            recognition.start();
          } catch (e) {
            setIsListening(false);
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error("Error iniciando reconocimiento de voz:", err);
      setIsListening(false);
    }
  };

  const stopListening = () => {
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // ignore
      }
    }
    setVoiceStatus(null);
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const closeManualModal = () => {
    setShowManualModal(false);
    setEditingRecord(null);
    setFormNombre("");
    setFormCargo("");
    setFormDepto("");
    setFormFotoUrl("");
    setFormEstatus("Activo");
    setModalError(null);
    setErrorField(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setErrorField(null);

    if (!formNombre.trim()) {
      setModalError("El campo Nombre y Apellido no puede estar en blanco.");
      setErrorField("nombre");
      showToast("Campo requerido", "Debe ingresar el Nombre y Apellido del colaborador.", "ERROR DE VALIDACIÓN", "error");
      return;
    }
    if (!formDepto.trim()) {
      setModalError("El campo Departamento no puede estar en blanco. Debe seleccionar un departamento autorizado.");
      setErrorField("depto");
      showToast("Departamento requerido", "Debe ingresar o seleccionar un departamento autorizado.", "ERROR DE VALIDACIÓN", "error");
      return;
    }

    const now = new Date();
    const formattedDate = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: true })}`;

    const currentEditing = editingRecord;
    // Auto-lookup photo from database directory if available
    let fotoUrl = currentEditing ? (currentEditing.fotoUrl || "") : "";
    if (!fotoUrl) {
      const match = directory.find(
        (d) => normalizeText(d.nombre) === normalizeText(formNombre.toUpperCase())
      );
      if (match && match.fotoUrl) {
        fotoUrl = match.fotoUrl;
      }
    }

    const deptoUpper = formDepto.trim().toUpperCase();
    const deptoExists = departamentos.some(d => d.nombre.toUpperCase() === deptoUpper);
    if (!deptoExists) {
      setModalError(`El departamento "${deptoUpper}" no existe en la Base de Datos. Solo puede ingresar departamentos autorizados y registrados previamente.`);
      setErrorField("depto");
      showToast("Departamento no autorizado", `"${deptoUpper}" no está registrado en la Base de Datos. Debe registrarlo primero en Base de Datos.`, "ERROR DE VALIDACIÓN", "error");
      return;
    }

    const currentForm = {
      nombre: formNombre.toUpperCase(),
      cargo: formCargo.toUpperCase() || "COLABORADOR",
      depto: deptoUpper,
      estatus: currentEditing ? currentEditing.estatus : formEstatus,
      fotoUrl: fotoUrl,
    };

    if (!currentEditing) {
      const isAlreadyActive = records.some(
        (r) =>
          (r.estatus === "Activo" || r.estatus === "Pernocta") &&
          isSamePerson(
            { nombre: currentForm.nombre },
            { nombre: r.nombreApellido, cedula: r.cedula }
          )
      );

      if (isAlreadyActive) {
        setModalError(`El colaborador "${currentForm.nombre}" ya se encuentra registrado actualmente como Activo o en Pernocta.`);
        setErrorField("nombre");
        showToast("Colaborador ya activo", "El colaborador ya se encuentra dentro de las instalaciones.", "ERROR DE VALIDACIÓN", "error");
        return;
      }
    }

    try {
      if (currentEditing && currentEditing.id) {
        const originalIngreso = currentEditing.fechaHoraIngreso || currentEditing.fechaHora || formattedDate;
        const isNowEgresado = currentForm.estatus === "Egresado";
        const wasEgresado = currentEditing.estatus === "Egresado";
        let egresoTime = currentEditing.fechaHoraEgreso || "";

        if (isNowEgresado && !wasEgresado) {
          egresoTime = formattedDate;
        } else if (!isNowEgresado && wasEgresado) {
          egresoTime = "";
        }

        await onUpdateRecord(currentEditing.id, {
          nombreApellido: currentForm.nombre,
          cargo: currentForm.cargo,
          departamento: currentForm.depto,
          estatus: currentForm.estatus,
          fotoUrl: currentForm.fotoUrl,
          fechaHoraIngreso: originalIngreso,
          fechaHoraEgreso: egresoTime,
        });
        closeManualModal();
        showToast(
          "Registro actualizado exitosamente",
          `${currentForm.nombre} • ${currentForm.cargo || "COLABORADOR"}`
        );
      } else {
        const isAlreadyActive = records.some(
          (r) =>
            (r.estatus === "Activo" || r.estatus === "Pernocta") &&
            isSamePerson(
              { nombre: currentForm.nombre },
              { nombre: r.nombreApellido, cedula: r.cedula }
            )
        );

        if (isAlreadyActive) {
          setModalError(`El colaborador "${currentForm.nombre}" ya se encuentra registrado como activo.`);
          setErrorField("nombre");
          showToast("Colaborador ya activo", "El colaborador ya se encuentra registrado como activo.", "ERROR DE VALIDACIÓN", "error");
          return;
        }
        
        const isEgresado = currentForm.estatus === "Egresado";
        await onAddRecord({
          nombreApellido: currentForm.nombre,
          cargo: currentForm.cargo,
          departamento: currentForm.depto,
          fechaHora: formattedDate,
          fechaHoraIngreso: formattedDate,
          fechaHoraEgreso: isEgresado ? formattedDate : "",
          estatus: currentForm.estatus,
          fotoUrl: currentForm.fotoUrl,
          timestamp: Date.now(),
        });
        closeManualModal();
        showToast(
          "Colaborador registrado exitosamente",
          `${currentForm.nombre} • ${currentForm.cargo || "COLABORADOR"}`
        );
      }
    } catch (err: any) {
      console.error("Error al guardar colaborador:", err);
      setModalError(err?.message || "No se pudo guardar el registro.");
      showToast("Error al guardar", err?.message || "No se pudo guardar el registro.", "ERROR DE GUARDADO", "error");
    }
  };

  const handleToggleEgress = async (record: ColaboradorRecord) => {
    if (!record.id) return;
    const isEgressing = record.estatus !== "Egresado";
    const now = new Date();
    const formattedDate = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: true })}`;
    const originalIngreso = record.fechaHoraIngreso || record.fechaHora || formattedDate;

    await onUpdateRecord(record.id, {
      estatus: isEgressing ? "Egresado" : "Pernocta",
      fechaHoraIngreso: originalIngreso,
      fechaHoraEgreso: isEgressing ? formattedDate : "",
    });
    showToast(
      isEgressing ? "Egreso registrado exitosamente" : "Reingreso registrado exitosamente",
      record.nombreApellido
    );
  };

  const handleChangeStatus = async (record: ColaboradorRecord, newStatus: "Pernocta" | "Activo" | "Egresado") => {
    if (!record.id) return;
    const now = new Date();
    const formattedDate = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: true })}`;
    const originalIngreso = record.fechaHoraIngreso || record.fechaHora || formattedDate;

    if (newStatus === "Egresado") {
      await onUpdateRecord(record.id, {
        estatus: "Egresado",
        fechaHoraIngreso: originalIngreso,
        fechaHoraEgreso: formattedDate,
      });
    } else {
      await onUpdateRecord(record.id, {
        estatus: newStatus,
        fechaHoraIngreso: originalIngreso,
        fechaHoraEgreso: "",
      });
    }
    showToast(
      `Estatus actualizado a ${newStatus} exitosamente`,
      record.nombreApellido
    );
  };

  const openEdit = (rec: ColaboradorRecord) => {
    setDepartamentos(getInitialDepartamentos());
    setEditingRecord(rec);
    setFormNombre(rec.nombreApellido);
    setFormCargo(rec.cargo);
    setFormDepto(rec.departamento);
    setFormEstatus(rec.estatus);
    setFormFotoUrl(rec.fotoUrl || "");
    setModalError(null);
    setErrorField(null);
    setShowManualModal(true);
  };

  const openNew = () => {
    setDepartamentos(getInitialDepartamentos());
    closeManualModal();
    setShowManualModal(true);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 relative">
      {/* Global Month Selector - Top Right */}
      {!standaloneViewOnly && (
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
      )}

      {/* Mobile Month Selector */}
      {!standaloneViewOnly && (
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
      )}

      {/* Top Banner Header */}
      <div className="flex flex-col items-center justify-center pt-2 pb-6">
        <div className="flex items-center gap-3 text-black">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Shield className="w-6 h-6 text-black" />
          </div>
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">CONTROL DE ACCESO</h1>
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Shield className="w-6 h-6 text-black" />
          </div>
        </div>
        <p className="text-xs md:text-sm text-black font-bold mt-1">Colaboradores</p>

        {/* Database Directory */}
        {!standaloneViewOnly && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3.5 w-full max-w-2xl">
            <button
              id="btn-colab-database"
              onClick={onOpenDirectory}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white font-bold border border-[#2b2d35] text-xs md:text-sm transition-all shadow-2xs cursor-pointer"
            >
              <Database className="w-4 h-4 text-blue-500 stroke-[2.5]" />
              <span>Base de Datos</span>
            </button>
          </div>
        )}

        {/* Voice Success Toast Notification */}
        {voiceSuccessNotification && (
          <div className="mt-4 w-full max-w-2xl bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex items-center gap-4 shadow-md animate-in fade-in slide-in-from-top-2">
            {voiceSuccessNotification.fotoUrl ? (
              <img
                src={voiceSuccessNotification.fotoUrl}
                alt={voiceSuccessNotification.name}
                className="w-12 h-12 rounded-full object-cover border-2 border-emerald-500 shrink-0 shadow-xs"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-emerald-100 border-2 border-emerald-400 flex items-center justify-center text-emerald-700 font-bold shrink-0">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              </div>
            )}
            <div className="flex-1">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 block">
                ¡Colaborador Registrado por Voz!
              </span>
              <p className="text-sm font-bold text-black uppercase">{voiceSuccessNotification.name}</p>
              <p className="text-xs text-gray-900 uppercase">{voiceSuccessNotification.cargo}</p>
            </div>
            <span className="text-xs md:text-sm px-3 py-1.5 rounded-full bg-[#14281d] text-[#22c55e] border border-[#22c55e]/40 font-bold shadow-2xs">
              Pernocta
            </span>
          </div>
        )}

        {/* Confirmation List Modal */}
        {confirmationList.length > 0 && (
          <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
            <div className="bg-gray-100 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 text-black">
              <h3 className="text-base font-bold text-black uppercase border-b border-gray-300 pb-3">
                Selecciona el Colaborador
              </h3>
              <div className="space-y-2.5">
                {confirmationList.map((item) => (
                  <button
                    key={item.id}
                    onClick={async () => {
                      const now = new Date();
                      const formattedDate = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}, ${now.toLocaleTimeString("es-ES", { hour12: true })}`;
                      await onAddRecord({
                        nombreApellido: item.nombre,
                        cedula: item.cedula || "",
                        cargo: item.cargo || "COLABORADOR",
                        departamento: item.departamento || "GENERAL",
                        telefono: item.telefono || "",
                        fechaIngreso: item.fechaIngreso || "",
                        fechaHora: formattedDate,
                        fechaHoraIngreso: formattedDate,
                        fechaHoraEgreso: "",
                        estatus: "Activo",
                        fotoUrl: item.fotoUrl || "",
                        timestamp: Date.now(),
                      });
                      showToast(
                        "Colaborador registrado exitosamente vía voz",
                        `${item.nombre} • ${item.cargo || "COLABORADOR"}`
                      );
                      setConfirmationList([]);
                      setVoiceStatus(null);
                    }}
                    className="w-full text-left p-3.5 bg-gray-200 hover:bg-[#252830] rounded-xl border border-gray-300 transition-colors cursor-pointer"
                  >
                    <p className="text-sm font-bold text-black uppercase">{item.nombre}</p>
                    <p className="text-xs text-black uppercase">
                      {item.cargo} - {item.departamento}
                    </p>
                  </button>
                ))}
              </div>
              <button
                onClick={() => setConfirmationList([])}
                className="w-full mt-2 px-4 py-2.5 bg-[#1c1d22] hover:bg-[#252830] text-white border border-gray-400/40 rounded-xl text-xs md:text-sm font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4 text-red-500" />
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Quick select registry */}
        <div className="mt-5 flex items-center gap-2.5 w-full max-w-2xl">
          <select
            id="select-colab-directory"
            value={selectedDirectoryId}
            onChange={(e) => setSelectedDirectoryId(e.target.value)}
            className="w-full bg-black text-white border border-[#252830] rounded-xl px-4 py-2.5 text-xs md:text-sm font-medium focus:outline-none focus:border-gray-500"
          >
            <option value="" className="bg-black text-white">
              {availableDirectory.length > 0 ? "Seleccionar Colaborador" : "No hay registros pendientes"}
            </option>
            {availableDirectory.map((d) => (
              <option key={d.id} value={d.id} className="bg-black text-white">
                {d.nombre} - {d.cargo || "Colaborador"} ({d.departamento || "General"}) 📸
              </option>
            ))}
          </select>
          <button
            id="btn-colab-registrar"
            onClick={handleQuickRegister}
            disabled={!selectedDirectoryId || records.some(r => 
              normalizeText(r.nombreApellido) === normalizeText(directory.find(d => d.id === selectedDirectoryId)?.nombre || "") && 
              (r.estatus === "Activo" || r.estatus === "Pernocta")
            )}
            className={`px-5 py-2.5 rounded-xl text-xs md:text-sm font-bold transition-colors shrink-0 shadow-2xs border ${
              selectedDirectoryId && !records.some(r => 
                normalizeText(r.nombreApellido) === normalizeText(directory.find(d => d.id === selectedDirectoryId)?.nombre || "") && 
                (r.estatus === "Activo" || r.estatus === "Pernocta")
              )
                ? "bg-[#1c1d22] hover:bg-[#252830] text-white border-[#333744] cursor-pointer"
                : "bg-[#181920] text-gray-500 border-[#22242c] cursor-not-allowed"
            }`}
          >
            Registrar
          </button>
          {!standaloneViewOnly && (
            <button
              type="button"
              id="btn-colab-ver-bd"
              onClick={() => setIsDbViewerOpen(true)}
              title="Visualizar Base de Datos"
              className="bg-black hover:bg-[#1c1d22] text-white border border-[#252830] rounded-xl px-3.5 py-2.5 flex items-center justify-center shrink-0 shadow-2xs cursor-pointer transition-colors"
            >
              <Eye className="w-4 h-4 md:w-5 md:h-5 text-teal-300 stroke-[2.2]" />
            </button>
          )}
        </div>
      </div>

      {/* Main card exact style matching screenshot */}
      <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 md:p-8 shadow-xs">
        <SectionHeader
          title="REGISTRO DE HISTORIAL"
          subtitle="Busca y visualiza todos los registros."
          records={filteredList}
          fileName="Colaboradores"
          onEnlace={!standaloneViewOnly ? () => setIsEnlaceModalOpen(true) : undefined}
          onNew={openNew}
          onDownload={() => setIsDownloadModalOpen(true)}
          onDeleteAll={onDeleteAll}
          isDeleteDisabled={egressRecords.length === 0}
          isDownloadDisabled={filteredList.length === 0}
          hideNewButton={true}
          hideDeleteButton={standaloneViewOnly}
          hideDownloadButton={standaloneViewOnly}
          onOpenAI={onOpenAI}
        />

        {/* Search bar */}
        <div className="mb-5">
          <input
            type="text"
            id="input-search-colaboradores"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value.toUpperCase())}
            placeholder="Buscar por nombre, cargo, departamento, cédula, estatus o cualquier dato..."
            className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-3 text-xs md:text-sm focus:outline-none focus:border-gray-400 placeholder-slate-500 font-semibold uppercase"
          />
        </div>

        {/* Marcadores interactivos: Activos / Egresados */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
          <button
            type="button"
            id="tab-colab-activos"
            onClick={() => setActiveTab("activos")}
            className={`bg-[#1c1d22] rounded-xl px-5 py-3 flex items-center justify-between shadow-md text-left cursor-pointer transition-all border ${
              activeTab === "activos"
                ? "border-emerald-400/80 ring-2 ring-emerald-400/30"
                : "border-[#2b2d35] opacity-85 hover:opacity-100 hover:border-gray-500"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-white text-xs md:text-sm font-bold tracking-wide">
                ACTIVOS
              </span>
              <span className="text-xl md:text-2xl font-black text-white font-mono leading-none">
                {filteredActiveRecords.length}
              </span>
            </div>
            <LogIn className="w-5 h-5 text-emerald-400 shrink-0" />
          </button>

          <button
            type="button"
            id="tab-colab-egresos"
            onClick={() => setActiveTab("egresos")}
            className={`bg-[#1c1d22] rounded-xl px-5 py-3 flex items-center justify-between shadow-md text-left cursor-pointer transition-all border ${
              activeTab === "egresos"
                ? "border-rose-500/80 ring-2 ring-rose-500/30"
                : "border-[#2b2d35] opacity-85 hover:opacity-100 hover:border-gray-500"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-white text-xs md:text-sm font-bold tracking-wide">
                EGRESADOS
              </span>
              <span className="text-xl md:text-2xl font-black text-white font-mono leading-none">
                {filteredEgressRecords.length}
              </span>
            </div>
            <LogOut className="w-5 h-5 text-rose-500 shrink-0" />
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm">
          <table className="w-full text-left text-xs md:text-sm">
            <thead className="text-black border-b-2 border-gray-900 text-xs md:text-sm font-black">
              {activeTab === "activos" ? (
                <tr>
                  <th className="py-3.5 px-4">Nombre y Apellido</th>
                  <th className="py-3.5 px-4">Cargo</th>
                  <th className="py-3.5 px-4">Departamento</th>
                  <th className="py-3.5 px-4">Fecha y Hora</th>
                  <th className="py-3.5 px-4">Evidencia</th>
                  <th className="py-3.5 px-4">Estatus</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              ) : (
                <tr>
                  <th className="py-3.5 px-4">Nombre y Apellido</th>
                  <th className="py-3.5 px-4">Cargo</th>
                  <th className="py-3.5 px-4">Departamento</th>
                  <th className="py-3.5 px-4">Fecha y Hora de Ingreso</th>
                  <th className="py-3.5 px-4">Evidencia</th>
                  <th className="py-3.5 px-4">Fecha y Hora de Egreso</th>
                  <th className="py-3.5 px-4">Evidencia</th>
                  <th className="py-3.5 px-4">Estatus</th>
                  {!standaloneViewOnly && (
                    <th className="py-3.5 px-4 text-right">Acciones</th>
                  )}
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-gray-400/60 text-black font-medium">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={activeTab === "activos" ? 7 : standaloneViewOnly ? 8 : 9} className="py-10 text-center text-gray-900 font-medium">
                    No se encontraron registros de colaboradores en esta vista.
                  </td>
                </tr>
              ) : (
                filteredList.map((rec, idx) => {
                  const openUpwards = idx >= Math.max(1, filteredList.length - 2) || (filteredList.length <= 4 && idx >= 2);
                  return (
                    <tr key={rec.id} className="hover:bg-gray-300/80 transition-colors">
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3.5">
                          {rec.fotoUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPhoto({
                                  url: rec.fotoUrl!,
                                  name: rec.nombreApellido,
                                  cargo: rec.cargo,
                                  depto: rec.departamento,
                                  estatus: rec.estatus,
                                })
                              }
                              className="relative group shrink-0 focus:outline-none cursor-pointer"
                              title="Ver fotografía ampliada"
                            >
                              <img
                                src={rec.fotoUrl}
                                alt={rec.nombreApellido}
                                referrerPolicy="no-referrer"
                                className="w-11 h-11 rounded-full object-cover border border-blue-400 group-hover:ring-2 group-hover:ring-blue-400 transition-all shadow-2xs"
                              />
                              <div className="absolute inset-0 rounded-full bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white">
                                <ZoomIn className="w-4 h-4" />
                              </div>
                            </button>
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-gray-300 border border-gray-400 flex items-center justify-center text-black shrink-0 font-bold text-sm uppercase">
                              {rec.nombreApellido ? rec.nombreApellido.charAt(0) : <User className="w-5 h-5" />}
                            </div>
                          )}
                          <div>
                            <span className="font-bold uppercase text-black tracking-wide block text-xs md:text-sm">
                              {rec.nombreApellido}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4 uppercase text-black font-medium">{rec.cargo}</td>

                      <td className="py-4 px-4 uppercase text-black font-medium">
                        {rec.departamento}
                      </td>

                      {activeTab === "activos" ? (
                        <>
                          <td className="py-4 px-4 text-gray-900 font-mono text-xs md:text-sm">
                            {rec.fechaHoraIngreso || rec.fechaHora || "-"}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <EvidenciaCell
                              name={rec.nombreApellido}
                              evidenciaFotoUrl={rec.evidenciaFotoUrl}
                              evidenciaDocumentoUrl={rec.evidenciaDocumentoUrl}
                              onPreview={setEvidenciaPreview}
                            />
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-4 px-4 text-gray-900 font-mono text-xs md:text-sm">
                            {rec.fechaHoraIngreso || rec.fechaHora || "-"}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <EvidenciaCell
                              name={`${rec.nombreApellido} • INGRESO`}
                              evidenciaFotoUrl={rec.evidenciaFotoUrl}
                              evidenciaDocumentoUrl={rec.evidenciaDocumentoUrl}
                              onPreview={setEvidenciaPreview}
                            />
                          </td>
                          <td className="py-4 px-4 text-gray-900 font-mono text-xs md:text-sm">
                            {rec.fechaHoraEgreso || "-"}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <EvidenciaCell
                              name={`${rec.nombreApellido} • EGRESO`}
                              evidenciaFotoUrl={rec.evidenciaEgresoFotoUrl}
                              evidenciaDocumentoUrl={rec.evidenciaEgresoDocumentoUrl}
                              onPreview={setEvidenciaPreview}
                            />
                          </td>
                        </>
                      )}

                      {/* Estatus Column (Penúltimo) */}
                      <td className="py-4 px-4">
                        {rec.estatus === "Pernocta" ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#231936] text-[#a855f7] border border-[#a855f7]/40 text-xs font-semibold shadow-2xs">
                            <Moon className="w-3.5 h-3.5 text-[#a855f7]" />
                            <span>Pernocta</span>
                          </span>
                        ) : rec.estatus === "Activo" ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14281d] text-[#22c55e] border border-[#22c55e]/40 text-xs font-semibold shadow-2xs">
                            <LogIn className="w-3.5 h-3.5 text-[#22c55e]" />
                            <span>Ingreso</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#30161a] text-[#ef4444] border border-[#ef4444]/40 text-xs font-semibold shadow-2xs">
                            <LogOut className="w-3.5 h-3.5 text-[#ef4444]" />
                            <span>Egreso</span>
                          </span>
                        )}
                      </td>

                      {/* Acciones Column (Último) */}
                      {(activeTab === "activos" || !standaloneViewOnly) && (
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            {rec.estatus !== "Egresado" && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const isSame = statusMenuTarget?.record && (
                                    (statusMenuTarget.record.id && statusMenuTarget.record.id === rec.id) ||
                                    (statusMenuTarget.record.timestamp && statusMenuTarget.record.timestamp === rec.timestamp) ||
                                    (statusMenuTarget.record === rec)
                                  );
                                  setStatusMenuTarget(
                                    isSame
                                      ? null
                                      : {
                                          record: rec,
                                          rect: { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left },
                                        }
                                  );
                                }}
                                className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                title="Cambiar estatus"
                              >
                                <MoreHorizontal className="w-4 h-4 text-white" />
                              </button>
                            )}

                            {/* Ficha informativa removed from Historial/Registros, only present in Base de Datos */}
                            {!standaloneViewOnly && (
                              <>
                                <button
                                  onClick={() => setPendingEditRecord(rec)}
                                  className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                  title="Editar registro"
                                >
                                  <Edit2 className="w-4 h-4 text-yellow-400" />
                                </button>
                                <button
                                  onClick={() => {
                                    rec.id && setDeleteModalId(rec.id);
                                  }}
                                  className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                  title="Eliminar"
                                >
                                  <Trash2 className="w-4 h-4 text-red-500" />
                                </button>
                              </>
                            )}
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

      {/* Manual Add/Edit Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-gray-100 rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-4 text-black">
            <div className="flex items-center justify-between border-b border-gray-300 pb-3">
              <h3 className="text-sm font-bold text-black uppercase">
                {editingRecord ? "EDITAR COLABORADOR" : "REGISTRO DE COLABORADOR"}
              </h3>
            </div>

            {/* In-modal error banner */}
            {modalError && (
              <div className="bg-red-50 border border-red-400 text-red-800 px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 text-xs font-semibold animate-in fade-in">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{modalError}</div>
                <button
                  type="button"
                  onClick={() => {
                    setModalError(null);
                    setErrorField(null);
                  }}
                  className="text-red-700 hover:text-red-900 cursor-pointer p-0.5"
                  title="Cerrar alerta"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveManual} autoComplete="off" className="space-y-4">
              {editingRecord && (
                <div className="p-3 bg-gray-200 border border-gray-300 rounded-lg text-xs space-y-1.5">
                  <div className="flex justify-between items-center text-black">
                    <span className="font-semibold">Fecha y Hora de Ingreso (Fijada):</span>
                    <span className="font-mono bg-gray-100 text-black px-2 py-0.5 rounded border border-gray-400">
                      {editingRecord.fechaHoraIngreso || editingRecord.fechaHora || "-"}
                    </span>
                  </div>
                  {editingRecord.fechaHoraEgreso && (
                    <div className="flex justify-between items-center text-black">
                      <span className="font-semibold">Fecha y Hora de Egreso:</span>
                      <span className="font-mono bg-gray-100 text-black px-2 py-0.5 rounded border border-gray-400">
                        {editingRecord.fechaHoraEgreso}
                      </span>
                    </div>
                  )}
                </div>
              )}
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Nombre y Apellido</label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={formNombre}
                  onChange={(e) => {
                    setFormNombre(e.target.value.toUpperCase());
                    if (errorField === "nombre") {
                      setErrorField(null);
                      setModalError(null);
                    }
                  }}
                  placeholder="Ej: JHON CARDENAS"
                  className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 transition-colors ${
                    errorField === "nombre"
                      ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                      : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                  }`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs md:text-sm font-bold text-black block mb-1">Cargo</label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={formCargo}
                    onChange={(e) => setFormCargo(e.target.value.toUpperCase())}
                    placeholder="Ej: COORDINADOR DE SEGURIDAD"
                    className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs md:text-sm font-bold text-black block">Departamento</label>
                    {formDepto && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormDepto("");
                          if (errorField === "depto") {
                            setErrorField(null);
                            setModalError(null);
                          }
                        }}
                        className="px-2.5 py-1 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                        title="Borrar departamento seleccionado"
                      >
                        <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                        <span>Borrar</span>
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      autoComplete="off"
                      list="colaboradores-deptos-list"
                      value={formDepto}
                      onChange={(e) => {
                        setFormDepto(e.target.value.toUpperCase());
                        if (errorField === "depto") {
                          setErrorField(null);
                          setModalError(null);
                        }
                      }}
                      placeholder="Ej: SEGURIDAD Y PREVENCION"
                      className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 transition-colors ${
                        errorField === "depto"
                          ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                          : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      }`}
                    />
                    <datalist id="colaboradores-deptos-list">
                      {departamentos.map((item) => (
                        <option key={item.id} value={item.nombre} />
                      ))}
                    </datalist>
                  </div>
                  {errorField === "depto" && (
                    <p className="text-[11px] font-bold text-red-600 flex items-center gap-1 mt-1 animate-in fade-in">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Departamento no registrado en Base de Datos</span>
                    </p>
                  )}
                </div>
              </div>

              {!editingRecord && (
                <input type="hidden" value="Activo" />
              )}

              <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-300">
                <button
                  type="button"
                  onClick={closeManualModal}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm"
                >
                  <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="submit"
                  disabled={!formNombre.trim() || !formCargo.trim() || !formDepto.trim()}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition-all shadow-sm"
                >
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Evidencia Lightbox Modal */}
      <EvidenciaPreviewModal
        target={evidenciaPreview}
        onClose={() => setEvidenciaPreview(null)}
      />

      {/* Enlarged Photo Lightbox Modal */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-gray-100 border border-gray-300 rounded-2xl p-5 max-w-lg w-full flex flex-col items-center shadow-2xl space-y-4 text-black"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full border-b border-gray-300 pb-2">
              <h4 className="text-xs font-bold text-black uppercase tracking-wide truncate">
                {previewPhoto.name}
              </h4>
            </div>

            <img
              src={previewPhoto.url}
              alt={previewPhoto.name}
              referrerPolicy="no-referrer"
              className="w-full max-h-[65vh] object-contain rounded-xl border border-gray-400 shadow-md bg-white"
            />

            <div className="text-center space-y-1 w-full">
              <p className="text-xs font-bold text-black uppercase">
                {previewPhoto.cargo || "COLABORADOR"}
              </p>
              <p className="text-[11px] text-black uppercase">{previewPhoto.depto || "GENERAL"}</p>
              {previewPhoto.estatus && (
                <span className="inline-block mt-1 text-[10.5px] px-2.5 py-0.5 rounded-full bg-[#1c1d22] hover:bg-[#252830] text-white border border-gray-400 font-semibold">
                  Estatus: {previewPhoto.estatus}
                </span>
              )}
            </div>

            <div className="w-full flex justify-end pt-2 border-t border-gray-300">
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Record Delete Confirmation PIN Modal */}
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
        description="Para eliminar este registro, ingrese la clave de borrado."
        confirmText="Eliminar"
        confirmVariant="danger"
        masterPin={config?.claveBorrarDatos || "VALQUIRIA"}
        validPins={[config?.claveBorrarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Trash2 className="w-4 h-4 text-red-900" />}
      />

      {/* Download History PIN Modal */}
      <DeletePinModal
        isOpen={isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
        onConfirm={handleConfirmDownload}
        title="Confirmar Descarga"
        description="Para descargar el historial, ingrese la clave."
        confirmText="Descargar"
        confirmVariant="dark"
        validPins={[config?.claveDescargarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Download className="w-4 h-4 text-orange-500" />}
      />

      {/* Edit Access PIN Modal */}
      <DeletePinModal
        isOpen={!!pendingEditRecord}
        onClose={() => setPendingEditRecord(null)}
        onConfirm={() => {
          if (pendingEditRecord) {
            openEdit(pendingEditRecord);
            setPendingEditRecord(null);
          }
        }}
        title="Confirmar Modificación"
        description="Para editar este registro, ingrese la clave de edición."
        confirmText="Continuar"
        confirmVariant="dark"
        masterPin={config?.claveEditar || "VALQUIRIA"}
        validPins={[config?.claveEditar || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        icon={<Edit2 className="w-4 h-4 text-orange-500" />}
      />

      {/* Floating Status Menu (Black background with white text, no table scrollbars) */}
      {statusMenuTarget && (
        <>
          <div
            className="fixed inset-0 z-50 bg-black/20"
            onClick={() => setStatusMenuTarget(null)}
          />
          <div
            style={{
              position: "fixed",
              top:
                statusMenuTarget.rect.bottom + 6 + 150 > window.innerHeight
                  ? Math.max(10, statusMenuTarget.rect.top - 150)
                  : statusMenuTarget.rect.bottom + 6,
              left: Math.max(12, Math.min(window.innerWidth - 170, statusMenuTarget.rect.right - 150)),
            }}
            className="z-50 bg-gray-100 border border-gray-300 rounded-xl shadow-2xl p-1.5 w-40 space-y-1 text-left text-black animate-in fade-in duration-150"
          >
            <div className="px-2.5 py-1 text-[11px] uppercase font-bold text-black border-b border-gray-300/80 mb-1.5 tracking-wider text-left">
              CAMBIAR ESTATUS
            </div>
            <button
              onClick={() => {
                handleChangeStatus(statusMenuTarget.record, "Activo");
                setStatusMenuTarget(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-200 text-black text-xs font-semibold transition-colors cursor-pointer text-left"
            >
              <LogIn className="w-4 h-4 text-emerald-500 stroke-[2.2]" />
              <span className="text-black">Ingreso</span>
            </button>
            <button
              onClick={() => {
                handleChangeStatus(statusMenuTarget.record, "Pernocta");
                setStatusMenuTarget(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-200 text-black text-xs font-semibold transition-colors cursor-pointer text-left"
            >
              <Moon className="w-4 h-4 text-purple-500 stroke-[2.2]" />
              <span className="text-black">Pernocta</span>
            </button>
            <button
              onClick={() => {
                handleChangeStatus(statusMenuTarget.record, "Egresado");
                setStatusMenuTarget(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-200 text-black text-xs font-semibold transition-colors cursor-pointer text-left"
            >
              <LogOut className="w-4 h-4 text-red-500 stroke-[2.2]" />
              <span className="text-black">Egreso</span>
            </button>
          </div>
        </>
      )}

      {/* Mensaje de proceso exitoso en pantalla */}
      <SuccessToast
        isOpen={toastState.isOpen}
        onClose={() => setToastState((prev) => ({ ...prev, isOpen: false }))}
        title={toastState.title}
        message={toastState.message}
        detail={toastState.detail}
        moduleLabel="COLABORADORES"
        type={toastState.type}
      />

      {!standaloneViewOnly && (
        <EnlaceModal
          isOpen={isEnlaceModalOpen}
          onClose={() => setIsEnlaceModalOpen(false)}
          title="ENLACE DE REGISTRO DE COLABORADORES"
          urlLabel="URL DE EXTENSIÓN DE COLABORADORES"
          url={enlaceUrl}
          toastMessage="Enlace de registro de colaboradores copiado al portapapeles."
          moduleLabel="COLABORADORES"
        />
      )}

      <DirectoryViewerModal
        isOpen={isDbViewerOpen}
        onClose={() => setIsDbViewerOpen(false)}
        title="Colaboradores"
        items={directory}
        allowPhoto={true}
        showFichaButton={true}
        fields={[
          { key: "nombre", label: "Nombre y Apellido" },
          { key: "cedula", label: "Cédula de Identidad" },
          { key: "cargo", label: "Cargo" },
          { key: "departamento", label: "Departamento" },
        ]}
      />
    </div>
  );
};
