import React, { useState, useEffect, useRef, useMemo } from "react";
import { formatDateTime } from "../utils/dateUtils";
import {
  Camera,
  QrCode,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Radio,
  CreditCard,
  Lock,
  IdCard,
  Building2,
  PlusCircle,
  Car,
  FileText,
  Smartphone,
  History,
  Sparkles,
  Plus,
  X,
  Check,
  Copy,
  Link2,
  ExternalLink,
  Loader2,
  User,
  LogOut,
  Route,
  BedDouble,
  Flashlight,
  FlashlightOff,
  Trash2,
} from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import { SuccessToast, showAppToast } from "./SuccessToast";
import {
  getVideoTrackFromContainer,
  getVideoTrackFromStream,
  setTrackTorch,
  turnOffTrackTorchQuietly,
} from "../utils/cameraTorch";
import { CATALOG_SYNC_EVENT } from "../utils/catalogSync";
import {
  ColaboradorRecord,
  ContratistaRecord,
  ExtraRecord,
  RadioRecord,
  CandadoRecord,
  VirdCardRecord,
  ToyotaRecord,
  GestionMaterialesRecord,
  DirectoryItem,
  ModuleType,
  RecorridoCategoria,
} from "../types";
import { RecorridosView } from "./RecorridosView";
import { HabitacionesView } from "./HabitacionesView";
import { parseHabitacionQr } from "./HabitacionesQrModal";
import { RecorridosCameraModal } from "./RecorridosCameraModal";
import { EvidenciaPreviewModal, EvidenciaPreviewTarget } from "./EvidenciaCell";
import {
  HabitacionDraftOrigin,
  loadHabitacionesDraftMeta,
  loadHabitacionesDraft,
  saveHabitacionesDraftMeta,
} from "../utils/habitacionesDraftStorage";

import { scanQrFromImageFile } from "../utils/qrFileScanner";
import { cleanCedulaDigits, isSameCedula, isSamePersonName, isSamePerson } from "../utils/searchUtils";
import {
  RecorridoDraftOrigin,
  loadRecorridosDraftMeta,
  loadRecorridosDraft,
  saveRecorridosDraftMeta,
  EMPTY_CATEGORIES_BOOL,
  EMPTY_CATEGORIES_STR,
} from "../utils/recorridosDraftStorage";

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

interface UniversalScannerViewProps {
  colaboradores: ColaboradorRecord[];
  contratistas: ContratistaRecord[];
  extras: ExtraRecord[];
  radios: RadioRecord[];
  candados: CandadoRecord[];
  virdCard: VirdCardRecord[];
  toyota: ToyotaRecord[];
  gestionMateriales: GestionMaterialesRecord[];
  dirColaboradores: DirectoryItem[];
  dirContratistas: DirectoryItem[];
  dirRadios: DirectoryItem[];
  dirCandados: DirectoryItem[];
  dirVirdCard: DirectoryItem[];
  dirExtras?: DirectoryItem[];
  onAddRecord: (colName: string, data: any) => Promise<void>;
  onUpdateRecord: (colName: string, id: string, updates: any) => Promise<void>;
  onNavigateToModule: (mod: ModuleType) => void;
  onOpenDirectory: () => void;
  standaloneMobileOnly?: boolean;
}

interface ScanResult {
  id: string;
  timestamp: string;
  module: ModuleType;
  moduleLabel: string;
  actionType: "ingreso" | "egreso" | "entregado" | "recibido" | "procesado";
  title: string;
  details: string;
  extraInfo?: string;
  badgeColor: string;
  icon: React.ComponentType<{ className?: string }>;
  success: boolean;
  message: string;
}

export const UniversalScannerView: React.FC<UniversalScannerViewProps> = ({
  colaboradores,
  contratistas,
  extras,
  radios,
  candados,
  virdCard,
  toyota,
  gestionMateriales,
  dirColaboradores,
  dirContratistas,
  dirRadios,
  dirCandados,
  dirVirdCard,
  dirExtras = [],
  onAddRecord,
  onUpdateRecord,
  onNavigateToModule,
  onOpenDirectory,
  standaloneMobileOnly = false,
}) => {
  const scannerDraftOrigin: RecorridoDraftOrigin = standaloneMobileOnly
    ? "standalone_scanner_recorridos"
    : "scanner_recorridos";

  const initialRestoredSessionRef = useRef<{
    category: RecorridoCategoria;
    startTime: string;
    sessionId: number;
  } | null | undefined>(undefined);
  if (initialRestoredSessionRef.current === undefined) {
    const meta = loadRecorridosDraftMeta();
    if (meta && meta.directScannerSession && meta.origin === scannerDraftOrigin) {
      initialRestoredSessionRef.current = meta.directScannerSession;
    } else {
      initialRestoredSessionRef.current = null;
    }
  }
  const restoredRecorridoSession = initialRestoredSessionRef.current;

  const scannerHabitacionDraftOrigin: HabitacionDraftOrigin = standaloneMobileOnly
    ? "standalone_scanner_habitaciones"
    : "scanner_habitaciones";

  const initialRestoredHabitacionRef = useRef<{
    habitacion: string;
    piso: number;
    startTime: string;
    sessionId: number;
  } | null | undefined>(undefined);
  if (initialRestoredHabitacionRef.current === undefined) {
    const habMeta = loadHabitacionesDraftMeta();
    if (habMeta && habMeta.directScannerSession && habMeta.origin === scannerHabitacionDraftOrigin) {
      initialRestoredHabitacionRef.current = habMeta.directScannerSession;
    } else {
      initialRestoredHabitacionRef.current = null;
    }
  }
  const restoredHabitacionSession = initialRestoredHabitacionRef.current;

  const [selectedScannerMode, setSelectedScannerMode] = useState<
    "control_acceso" | "dispositivos" | "recorridos" | "habitaciones" | null
  >(() =>
    restoredHabitacionSession
      ? "habitaciones"
      : restoredRecorridoSession
      ? "recorridos"
      : null
  );
  const [isScanning, setIsScanning] = useState(false);
  const [isEnlaceModalOpen, setIsEnlaceModalOpen] = useState(false);
  const [copiedEnlaceSuccess, setCopiedEnlaceSuccess] = useState(false);

  const enlaceScannerUrl = useMemo(() => {
    if (typeof window === "undefined") return "/?vista=escaner-universal";
    return `${window.location.origin}/?vista=escaner-universal`;
  }, []);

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
    } catch (err) {
      console.error("Fallback copy error:", err);
    }
  };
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
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastScanResult, setLastScanResult] = useState<ScanResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);

  // Error feedback state for "+ Nuevo" modal
  const [nuevoModalError, setNuevoModalError] = useState<string | null>(null);
  const [nuevoErrorField, setNuevoErrorField] = useState<string | null>(null);

  // Toast / Mensaje de proceso exitoso en pantalla
  const [toastState, setToastState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    detail: string;
    moduleLabel: string;
    type: "success" | "error";
  }>({
    isOpen: false,
    title: "CARGA EXITOSA",
    message: "",
    detail: "",
    moduleLabel: "",
    type: "success",
  });

  const triggerSuccessToast = (
    title: string,
    message: string,
    detail: string,
    moduleLabel: string,
    type: "success" | "error" = "success"
  ) => {
    showAppToast({
      title,
      message,
      detail,
      moduleLabel,
      type,
    });
  };

  // Modal "+ Nuevo" / Cédula ID manual entry state
  const [showNuevoModal, setShowNuevoModal] = useState(false);
  const [nuevoType, setNuevoType] = useState<"colaboradores" | "contratistas" | "extras">("colaboradores");
  const [scannerMode, setScannerMode] = useState<"qr" | "id">("qr");
  const [idCameraActive, setIdCameraActive] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [idCameraError, setIdCameraError] = useState<string | null>(null);
  const [isExtractingCedula, setIsExtractingCedula] = useState(false);
  const [capturedFotoUrl, setCapturedFotoUrl] = useState("");
  const [isFromCedulaCapture, setIsFromCedulaCapture] = useState(false);
  const [evidenciaFotoUrl, setEvidenciaFotoUrl] = useState("");
  const [evidenciaDocumentoUrl, setEvidenciaDocumentoUrl] = useState("");
  const [isEvidenciaCameraOpen, setIsEvidenciaCameraOpen] = useState(false);
  const [isDocCameraOpen, setIsDocCameraOpen] = useState(false);
  const [evidenciaPreview, setEvidenciaPreview] = useState<EvidenciaPreviewTarget | null>(null);
  const [existingCedulaMatch, setExistingCedulaMatch] = useState<{
    module: "colaboradores" | "contratistas" | "extras";
    moduleLabel: string;
    record: ColaboradorRecord | ContratistaRecord | ExtraRecord;
    capturedFotoUrl: string;
    extractedNombre: string;
    extractedCedula: string;
    sourceLabel?: string;
  } | null>(null);
  const [isProcessingEgreso, setIsProcessingEgreso] = useState(false);
  const [evidenciaEgresoFotoUrl, setEvidenciaEgresoFotoUrl] = useState("");
  const [evidenciaEgresoDocumentoUrl, setEvidenciaEgresoDocumentoUrl] = useState("");
  const [isEgresoFotoCameraOpen, setIsEgresoFotoCameraOpen] = useState(false);
  const [isEgresoDocCameraOpen, setIsEgresoDocCameraOpen] = useState(false);
  const [pendingDbIngreso, setPendingDbIngreso] = useState<{
    module: "colaboradores" | "contratistas" | "extras";
    moduleLabel: string;
    categoriaLabel: string;
    source: "qr" | "cedula";
    nombreApellido: string;
    cedula: string;
    cargo?: string;
    departamento?: string;
    telefono?: string;
    fechaIngreso?: string;
    empresa?: string;
    dependencia?: string;
    fotoUrl: string;
    recordKey: string;
  } | null>(null);
  const [isProcessingDbIngreso, setIsProcessingDbIngreso] = useState(false);
  const [activeRecorridoSession, setActiveRecorridoSession] = useState<{
    category: RecorridoCategoria;
    startTime: string;
    sessionId: number;
  } | null>(() => restoredRecorridoSession);
  const [activeHabitacionSession, setActiveHabitacionSession] = useState<{
    habitacion: string;
    piso: number;
    startTime: string;
    sessionId: number;
  } | null>(() => restoredHabitacionSession);

  // Fallback: restore unfinished scanner recorrido/habitacion session from IndexedDB if localStorage was empty
  useEffect(() => {
    if (restoredRecorridoSession || restoredHabitacionSession) return;
    let cancelled = false;
    (async () => {
      const idbDraft = await loadRecorridosDraft();
      if (!cancelled && idbDraft?.directScannerSession && idbDraft.origin === scannerDraftOrigin) {
        setSelectedScannerMode("recorridos");
        setActiveRecorridoSession(idbDraft.directScannerSession);
        return;
      }
      const habDraft = await loadHabitacionesDraft();
      if (!cancelled && habDraft?.directScannerSession && habDraft.origin === scannerHabitacionDraftOrigin) {
        setSelectedScannerMode("habitaciones");
        setActiveHabitacionSession(habDraft.directScannerSession);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    restoredRecorridoSession,
    restoredHabitacionSession,
    scannerDraftOrigin,
    scannerHabitacionDraftOrigin,
  ]);

  // Viewport size for proportional horizontal/vertical ID card outer guide
  const [idViewportSize, setIdViewportSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [isLandscapeViewport, setIsLandscapeViewport] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth > window.innerHeight : false
  );

  // Recargar bases de datos frescas de localStorage al abrir el modal o cambiar categoría
  useEffect(() => {
    if (showNuevoModal) {
      setDepartamentos(getInitialDepartamentos());
      setEmpresas(getInitialContratistasEmpresas());
      setDependencias(getInitialExtrasDependencias());
    } else if (!existingCedulaMatch && scannerMode === "id" && idCameraActive && idVideoRef.current?.paused) {
      idVideoRef.current.play().catch(() => {});
    }
  }, [showNuevoModal, existingCedulaMatch, nuevoType, scannerMode, idCameraActive]);

  // Colaboradores manual fields
  const [colabNombre, setColabNombre] = useState("");
  const [colabCedula, setColabCedula] = useState("");
  const [colabCargo, setColabCargo] = useState("");
  const [colabDepto, setColabDepto] = useState("");

  // Contratistas manual fields
  const [contNombre, setContNombre] = useState("");
  const [contCedula, setContCedula] = useState("");
  const [contEmpresa, setContEmpresa] = useState("");
  const [contObservacion, setContObservacion] = useState("");

  // Extras manual fields
  const [extraNombre, setExtraNombre] = useState("");
  const [extraCedula, setExtraCedula] = useState("");
  const [extraDependencia, setExtraDependencia] = useState("");
  const [extraObservacion, setExtraObservacion] = useState("");

  // Handle autocomplete matching for Colaboradores
  const handleColabNombreChange = (val: string) => {
    setColabNombre(val);
    const normalizedVal = val.trim().toUpperCase();
    const match = dirColaboradores.find(item => item.nombre.trim().toUpperCase() === normalizedVal);
    if (match) {
      if (match.cargo) setColabCargo(match.cargo.toUpperCase());
      if (match.departamento) setColabDepto(match.departamento.toUpperCase());
    }
  };

  // Handle autocomplete matching for Contratistas
  const handleContNombreChange = (val: string) => {
    setContNombre(val);
    const normalizedVal = val.trim().toUpperCase();
    const match = dirContratistas.find(item => item.nombre.trim().toUpperCase() === normalizedVal);
    if (match) {
      if (match.cedula) setContCedula(match.cedula.toUpperCase());
      if (match.empresa) setContEmpresa(match.empresa.toUpperCase());
      if (match.observacion) setContObservacion(match.observacion.toUpperCase());
    }
  };

  // Handle autocomplete matching for Extras
  const handleExtraNombreChange = (val: string) => {
    setExtraNombre(val);
    const normalizedVal = val.trim().toUpperCase();
    const match = dirExtras.find(item => item.nombre.trim().toUpperCase() === normalizedVal);
    if (match) {
      if (match.cedula) setExtraCedula(match.cedula.toUpperCase());
      if (match.dependencia) setExtraDependencia(match.dependencia.toUpperCase());
      if (match.observacion) setExtraObservacion(match.observacion.toUpperCase());
    }
  };

  const qrHtml5Ref = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const idVideoRef = useRef<HTMLVideoElement | null>(null);
  const idStreamRef = useRef<MediaStream | null>(null);
  const idViewportRef = useRef<HTMLDivElement | null>(null);
  const idGuideBoxRef = useRef<HTMLDivElement | null>(null);
  const isExtractingCedulaRef = useRef<boolean>(false);
  const lastHorizontalRef = useRef<boolean>(false);
  const lastScannedCodeRef = useRef<string>("");
  const lastScannedTimeRef = useRef<number>(0);
  const isProcessingRef = useRef<boolean>(false);
  const cooldownUntilRef = useRef<number>(0);
  // Cache de registros procesados recientemente para evitar duplicados inmediatos o alternancias involuntarias
  const recentProcessedRef = useRef<Map<string, { status: string; timestamp: number; id?: string }>>(new Map());
  const handleDetectedCodeRef = useRef<(rawCode: string, isFromFile?: boolean) => Promise<void> | void>(() => {});

  // Tasa de refrescamiento paulatina: 3.0 segundos
  const SCAN_REFRESH_RATE_MS = 3000;
  // Bloqueo para el mismo código idéntico alineado con la barra de refresco (3.0 segundos)
  const SAME_CODE_LOCK_MS = 3000;

  // Sound beep utility
  const playBeep = (isSuccess: boolean = true) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      if (isSuccess) {
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } else {
        osc.type = "square";
        osc.frequency.setValueAtTime(250, ctx.currentTime);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
      }
    } catch (e) {
      // AudioContext could be blocked by browser policy
    }
  };

  // Haptic feedback
  const triggerHaptic = () => {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate([60, 40, 60]);
      } catch (e) {
        // ignore
      }
    }
  };

  // Cooldown countdown timer: calcula con precisión el tiempo restante en base a cooldownUntilRef
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const remaining = Math.max(0, cooldownUntilRef.current - now);
      setCooldownRemaining(remaining);
    }, 50);
    return () => clearInterval(interval);
  }, []);

  // Track viewport size for responsive rotated video & proportional horizontal/vertical ID card guide
  useEffect(() => {
    const el = idViewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setIdViewportSize({ width: rect.width, height: rect.height });
    };
    updateSize();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, [scannerMode, isLandscapeViewport]);

  // Track device horizontal / landscape orientation changes
  useEffect(() => {
    const handleOrientationOrResize = () => {
      const landscapeNow = window.innerWidth > window.innerHeight;
      setIsLandscapeViewport(landscapeNow);
    };
    handleOrientationOrResize();
    window.addEventListener("resize", handleOrientationOrResize);
    window.addEventListener("orientationchange", handleOrientationOrResize);
    return () => {
      window.removeEventListener("resize", handleOrientationOrResize);
      window.removeEventListener("orientationchange", handleOrientationOrResize);
    };
  }, []);

  // Manage camera mode switching between QR scanner and Cédula ID identifier (paused when Recorrido fullscreen form or modal is active)
  const hasBlockingScannerModal =
    showNuevoModal || Boolean(pendingDbIngreso) || Boolean(existingCedulaMatch);

  useEffect(() => {
    let cancelled = false;
    if (
      activeRecorridoSession ||
      activeHabitacionSession ||
      !selectedScannerMode ||
      hasBlockingScannerModal
    ) {
      stopScanner();
      stopIdCamera();
      return () => {
        cancelled = true;
      };
    }
    if (scannerMode === "qr") {
      stopIdCamera();
      if (!cancelled) {
        startScanner();
      }
    } else {
      stopScanner().then(() => {
        if (!cancelled) {
          startIdCamera();
        }
      });
    }
    return () => {
      cancelled = true;
      stopScanner();
      stopIdCamera();
    };
  }, [
    scannerMode,
    activeRecorridoSession,
    activeHabitacionSession,
    selectedScannerMode,
    hasBlockingScannerModal,
  ]);

  // Restart QR scanner cleanly when switching between vertical and horizontal layout so camera stream & qrbox match
  useEffect(() => {
    const isHoriz = isLandscapeViewport;
    if (lastHorizontalRef.current === isHoriz) return;
    lastHorizontalRef.current = isHoriz;

    if (
      scannerMode === "qr" &&
      isScanning &&
      !activeRecorridoSession &&
      !activeHabitacionSession &&
      selectedScannerMode
    ) {
      const timer = setTimeout(() => {
        startScanner();
      }, 320);
      return () => clearTimeout(timer);
    }
  }, [isLandscapeViewport, activeRecorridoSession, activeHabitacionSession, selectedScannerMode]);

  const startScanner = async () => {
    setCameraError(null);
    setIsScanning(true);

    try {
      setTimeout(async () => {
        try {
          const container = document.getElementById("universal-qr-reader-container");
          if (!container) return;

          if (!qrHtml5Ref.current) {
            qrHtml5Ref.current = new Html5Qrcode("universal-qr-reader-container");
          }
          const html5QrCode = qrHtml5Ref.current;
          if (html5QrCode.isScanning) {
            await html5QrCode.stop().catch(() => {});
          }

          let cameraConfig: any = { facingMode: "environment" };
          try {
            const cameras = await Html5Qrcode.getCameras();
            if (cameras && cameras.length > 0) {
              const rearCam = cameras.find(
                (c) =>
                  /back|rear|trasera|posterior|environment|extern/i.test(c.label) ||
                  /back/i.test(c.id)
              );
              if (rearCam) {
                cameraConfig = rearCam.id;
              }
            }
          } catch {
            cameraConfig = { facingMode: "environment" };
          }

          const qrBoxConfig = (viewfinderWidth: number, viewfinderHeight: number) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const qrboxSize = Math.max(180, Math.floor(minEdge * 0.86));
            return { width: qrboxSize, height: qrboxSize };
          };

          try {
            await html5QrCode.start(
              cameraConfig,
              {
                fps: 10,
                qrbox: qrBoxConfig,
              },
              (decodedText) => {
                handleDetectedCodeRef.current(decodedText);
              },
              () => {
                // Frame scan error - ignore frame by frame
              }
            );
          } catch (startErr) {
            if (typeof cameraConfig === "string") {
              await html5QrCode.start(
                { facingMode: "environment" },
                {
                  fps: 10,
                  qrbox: qrBoxConfig,
                },
                (decodedText) => {
                  handleDetectedCodeRef.current(decodedText);
                },
                () => {}
              );
            } else {
              throw startErr;
            }
          }
        } catch (err: any) {
          console.warn("Error starting universal QR scanner:", err);
          setCameraError(
            "No se pudo acceder a la cámara trasera. Por favor verifica los permisos de cámara en tu navegador o dispositivo."
          );
          setIsScanning(false);
        }
      }, 300);
    } catch (err: any) {
      console.warn("Scanner initialization failed:", err);
      setCameraError("Error al inicializar la cámara.");
      setIsScanning(false);
    }
  };

  const stopScanner = async () => {
    turnOffTrackTorchQuietly(getVideoTrackFromContainer("universal-qr-reader-container"));
    setTorchOn(false);
    if (qrHtml5Ref.current) {
      try {
        if (qrHtml5Ref.current.isScanning) {
          await qrHtml5Ref.current.stop();
        }
      } catch (e) {
        // ignore
      }
    }
    setIsScanning(false);
  };

  const stopIdCamera = () => {
    if (idStreamRef.current) {
      turnOffTrackTorchQuietly(getVideoTrackFromStream(idStreamRef.current));
      idStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      idStreamRef.current = null;
    }
    setTorchOn(false);
    if (idVideoRef.current) {
      idVideoRef.current.srcObject = null;
    }
    setIdCameraActive(false);
  };

  const handleToggleTorch = async () => {
    const track =
      scannerMode === "id"
        ? getVideoTrackFromStream(idStreamRef.current)
        : getVideoTrackFromContainer("universal-qr-reader-container");
    const nextState = !torchOn;
    const ok = await setTrackTorch(track, nextState);
    if (ok) {
      setTorchOn(nextState);
    } else {
      setTorchOn(false);
      showAppToast({
        title: "LÁMPARA NO DISPONIBLE",
        message: "Esta cámara o navegador no permite controlar la linterna.",
        moduleLabel: "ESCÁNER",
        type: "warning",
      });
    }
  };

  const startIdCamera = async () => {
    setIdCameraError(null);
    stopIdCamera();
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Tu navegador no soporta acceso a la cámara.");
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      }

      idStreamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        // Solicitar enfoque y exposición automática continua si el dispositivo lo soporta para evitar desenfoque en cédulas
        try {
          const caps = (track.getCapabilities?.() || {}) as any;
          const adv: any[] = [];
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
            adv.push({ focusMode: "continuous" });
          }
          if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes("continuous")) {
            adv.push({ exposureMode: "continuous" });
          }
          if (adv.length > 0) {
            await track.applyConstraints({ advanced: adv });
          }
        } catch {
          // Algunos navegadores ignoran o rechazan focusMode; continuar normalmente
        }
      }
      if (idVideoRef.current) {
        idVideoRef.current.srcObject = stream;
        await idVideoRef.current.play().catch(() => {});
      }
      setIdCameraActive(true);
    } catch (err: any) {
      console.warn("Error starting ID camera:", err);
      setIdCameraError(
        "No se pudo acceder a la cámara trasera. Verifica los permisos o sube una foto de la cédula."
      );
      setIdCameraActive(false);
    }
  };

  // Helper text normalizer
  const normalize = (str: string = "") =>
    str
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();

  // Core processor: routes scanned code to appropriate module
  const handleDetectedCode = async (rawCode: string, isFromFile = false) => {
    const text = rawCode.trim();
    if (!text) return;

    const now = Date.now();

    if (!isFromFile) {
      // 1. Si ya se está procesando activamente una operación de base de datos, ignorar
      if (isProcessingRef.current) {
        return;
      }

      // 2. TASA DE REFRESCO DE 3 SEGUNDOS: Ignorar cualquier lectura de la cámara hasta cumplir 3000ms
      if (now < cooldownUntilRef.current) {
        return;
      }

      // 3. PROTECCIÓN PARA EL MISMO CÓDIGO QR (5 SEGUNDOS):
      // Si la persona sostiene el carnet frente al lente, no volver a disparar el mismo código por 5 segundos
      if (
        text === lastScannedCodeRef.current &&
        now - lastScannedTimeRef.current < SAME_CODE_LOCK_MS
      ) {
        return;
      }
    }

    // Bloquear inmediatamente para evitar fotogramas concurrentes
    isProcessingRef.current = true;
    lastScannedCodeRef.current = text;
    lastScannedTimeRef.current = now;
    cooldownUntilRef.current = now + SCAN_REFRESH_RATE_MS;
    setCooldownRemaining(SCAN_REFRESH_RATE_MS);

    setIsProcessing(true);
    playBeep(true);
    triggerHaptic();

    const formattedDate = `${new Date().getDate()}/${new Date().getMonth() + 1}/${new Date().getFullYear()}, ${formatDateTime().split(",")[1].trim()}`;

    let processedResult: ScanResult | null = null;

    try {
      // 1. Check if it's JSON encoded
      let parsedJson: any = null;
      try {
        parsedJson = JSON.parse(text);
      } catch (e) {
        // Not JSON
      }

      // Check explicit module in JSON
      const jsonModule = parsedJson?.modulo || parsedJson?.module || parsedJson?.type;
      const normalizedJsonMod = typeof jsonModule === "string" ? jsonModule.trim().toLowerCase() : "";

      const upperText = text.toUpperCase();

      // 0. RECORRIDOS: Permitir escanear códigos QR de INICIO de cada tipo de recorrido
      const isRecorridoQr =
        normalizedJsonMod === "recorridos" ||
        normalizedJsonMod === "recorridos_formulario" ||
        upperText.includes("REC-TORRE-") ||
        upperText.includes("REC-SALONES-") ||
        upperText.includes("REC-AREAS_COMUNES-") ||
        upperText.includes("REC-EXTERNO-") ||
        (upperText.includes("RECORRIDOS") &&
          (upperText.includes("INICIO") || upperText.includes("CIERRE")));

      // 0a. HABITACIONES: Permitir escanear códigos QR de INICIO de habitaciones (1405 a 101)
      const parsedHabQr = parseHabitacionQr(text);
      const isHabitacionQr = Boolean(parsedHabQr) || normalizedJsonMod === "habitaciones";

      if (selectedScannerMode === "habitaciones") {
        if (parsedHabQr) {
          const nowStr = `${String(new Date().getHours()).padStart(2, "0")}:${String(
            new Date().getMinutes()
          ).padStart(2, "0")} Hrs.`;
          const newHabSession = {
            habitacion: parsedHabQr.habitacion,
            piso: parsedHabQr.piso,
            startTime: nowStr,
            sessionId: Date.now(),
          };
          saveHabitacionesDraftMeta({
            id: "active",
            origin: scannerHabitacionDraftOrigin,
            isExpanded: true,
            startedHabitacion: parsedHabQr.habitacion,
            startedPiso: parsedHabQr.piso,
            startTime: nowStr,
            formResponsable: "",
            formResponsableAmaDeLlaves: "",
            formItems: {},
            directScannerSession: newHabSession,
            updatedAt: Date.now(),
          });
          await stopScanner();
          stopIdCamera();
          setActiveHabitacionSession(newHabSession);
          setIsProcessing(false);
          isProcessingRef.current = false;
          return;
        }
        playBeep(false);
        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "colaboradores",
          moduleLabel: "NO PERMITIDO",
          actionType: "procesado",
          title: "CÓDIGO NO PERMITIDO",
          details: "El modo actual es HABITACIONES. Solo se permite escanear el QR de inicio de habitaciones (1405 a 101).",
          badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
          icon: AlertTriangle,
          success: false,
          message: "Modo actual: HABITACIONES",
        };
        return;
      }

      if (isHabitacionQr) {
        playBeep(false);
        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "colaboradores",
          moduleLabel: "NO PERMITIDO",
          actionType: "procesado",
          title: "CÓDIGO NO PERMITIDO",
          details: "Este QR pertenece al módulo HABITACIONES. Cambie al modo HABITACIONES para escanearlo.",
          badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
          icon: AlertTriangle,
          success: false,
          message: "QR exclusivo de HABITACIONES",
        };
        return;
      }

      if (selectedScannerMode === "recorridos" && !isRecorridoQr) {
        playBeep(false);
        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "colaboradores",
          moduleLabel: "NO PERMITIDO",
          actionType: "procesado",
          title: "CÓDIGO NO PERMITIDO",
          details: "El modo actual es RECORRIDOS. Solo se permite escanear el QR de inicio de recorridos.",
          badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
          icon: AlertTriangle,
          success: false,
          message: "Modo actual: RECORRIDOS",
        };
        return;
      }
      if (selectedScannerMode === "control_acceso" && isRecorridoQr) {
        playBeep(false);
        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "colaboradores",
          moduleLabel: "NO PERMITIDO",
          actionType: "procesado",
          title: "CÓDIGO NO PERMITIDO",
          details: "El modo actual es CONTROL DE ACCESO. Solo se permiten QR de Colaboradores, Extras y Contratistas.",
          badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
          icon: AlertTriangle,
          success: false,
          message: "Modo actual: CONTROL DE ACCESO",
        };
        return;
      }
      if (selectedScannerMode === "dispositivos" && isRecorridoQr) {
        playBeep(false);
        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "candados",
          moduleLabel: "NO PERMITIDO",
          actionType: "procesado",
          title: "CÓDIGO NO PERMITIDO",
          details: "El modo actual es DISPOSITIVOS. Solo se permiten QR de Candados, Vird Card y Radios.",
          badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
          icon: AlertTriangle,
          success: false,
          message: "Modo actual: DISPOSITIVOS",
        };
        return;
      }

      if (isRecorridoQr) {
        const rawCat = typeof parsedJson?.categoria === "string" ? normalize(parsedJson.categoria) : "";
        let matchedCat: RecorridoCategoria | null = null;
        if (rawCat === "torre" || upperText.includes("REC-TORRE-")) {
          matchedCat = "TORRE";
        } else if (rawCat === "salones" || upperText.includes("REC-SALONES-")) {
          matchedCat = "SALONES";
        } else if (
          rawCat === "areas comunes" ||
          upperText.includes("REC-AREAS_COMUNES-") ||
          upperText.includes("AREAS COMUNES")
        ) {
          matchedCat = "AREAS COMUNES";
        } else if (rawCat === "externo" || upperText.includes("REC-EXTERNO-")) {
          matchedCat = "EXTERNO";
        }

        const rawPos = typeof parsedJson?.posicion === "string" ? parsedJson.posicion.trim().toUpperCase() : "";
        const isInicioQr = rawPos === "INICIO" || upperText.includes("-INICIO");

        if (matchedCat && isInicioQr) {
          const nowStr = `${String(new Date().getHours()).padStart(2, "0")}:${String(
            new Date().getMinutes()
          ).padStart(2, "0")} Hrs.`;
          const newSession = {
            category: matchedCat,
            startTime: nowStr,
            sessionId: Date.now(),
          };
          saveRecorridosDraftMeta({
            id: "active",
            origin: scannerDraftOrigin,
            expandedCategory: matchedCat,
            categoryStarted: { ...EMPTY_CATEGORIES_BOOL, [matchedCat]: true },
            categoryClosed: { ...EMPTY_CATEGORIES_BOOL },
            categoryStartTimes: { ...EMPTY_CATEGORIES_STR, [matchedCat]: nowStr },
            categoryCloseTimes: { ...EMPTY_CATEGORIES_STR },
            formResponsable: "",
            formItems: {},
            directScannerSession: newSession,
            updatedAt: Date.now(),
          });
          await stopScanner();
          stopIdCamera();
          setActiveRecorridoSession(newSession);
          setIsProcessing(false);
          isProcessingRef.current = false;
          return;
        } else {
          playBeep(false);
          processedResult = {
            id: `scan-${now}`,
            timestamp: formattedDate,
            module: "colaboradores",
            moduleLabel: "NO PERMITIDO",
            actionType: "procesado",
            title: "QR NO VÁLIDO",
            details: "En modo RECORRIDOS solo se permite escanear el QR de INICIO de cada recorrido.",
            badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
            icon: AlertTriangle,
            success: false,
            message: "Solo se permite QR de inicio",
          };
          return;
        }
      }


      // 0b. In standalone mobile scanner mode, strictly allow ONLY Colaboradores, Contratistas, Extras, Radios, Vird Card, and Candados (además de Recorridos Inicio)
      const isBlockedMobileModule =
        standaloneMobileOnly &&
        (["toyota", "gestion_materiales", "materiales"].includes(normalizedJsonMod) ||
          upperText.startsWith("TOYOTA-") ||
          upperText.startsWith("TICKET-") ||
          upperText.startsWith("GUIA-") ||
          upperText.startsWith("PASE-") ||
          Boolean(parsedJson?.guiaPase) ||
          Boolean(parsedJson?.conductor && (parsedJson?.ticket || parsedJson?.vehiculo)));

      if (isBlockedMobileModule) {
        playBeep(false);
        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "colaboradores",
          moduleLabel: "NO PERMITIDO",
          actionType: "procesado",
          title: "CÓDIGO NO PERMITIDO",
          details: "Este enlace móvil solo permite escanear QR de Colaboradores, Contratistas, Extras, Radios, Vird Card y Candados.",
          badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
          icon: AlertTriangle,
          success: false,
          message: "Módulo no habilitado en el enlace móvil",
        };
        return;
      }

      const allowPersonas = selectedScannerMode === "control_acceso";
      const allowDispositivos = selectedScannerMode === "dispositivos";

      // ----------------------------------------------------------------------
      // MATCH A: COLABORADORES
      // ----------------------------------------------------------------------
      const colabDirItem = dirColaboradores.find(
        (d) =>
          d.id === text ||
          (d.nombre && normalize(d.nombre) === normalize(text)) ||
          (d.cedula && (d.cedula === text || isSameCedula(d.cedula, text))) ||
          (parsedJson?.id && d.id === parsedJson.id) ||
          (parsedJson?.nombre && normalize(d.nombre) === normalize(parsedJson.nombre)) ||
          (parsedJson?.cedula && d.cedula && isSameCedula(d.cedula, parsedJson.cedula))
      );

      const existingColabRecord = colaboradores.find(
        (r) =>
          r.id === text ||
          (r.cedula && isSameCedula(r.cedula, text)) ||
          (r.nombreApellido && normalize(r.nombreApellido) === normalize(text))
      );

      const isExplicitOtherModule = [
        "radio",
        "radios",
        "candado",
        "candados",
        "vird_card",
        "virdcard",
        "contratista",
        "contratistas",
        "extra",
        "extras",
        "toyota",
        "gestion_materiales",
        "materiales",
      ].includes(normalizedJsonMod);

      if (
        allowPersonas &&
        (colabDirItem ||
          (existingColabRecord && !isExplicitOtherModule) ||
          normalizedJsonMod === "colaborador" ||
          normalizedJsonMod === "colaboradores")
      ) {
        const nombre = (
          colabDirItem?.nombre ||
          existingColabRecord?.nombreApellido ||
          parsedJson?.nombre ||
          text
        )
          .trim()
          .toUpperCase();
        const cedula = (
          colabDirItem?.cedula ||
          existingColabRecord?.cedula ||
          parsedJson?.cedula ||
          ""
        )
          .trim()
          .toUpperCase();
        const cargo = (
          colabDirItem?.cargo ||
          existingColabRecord?.cargo ||
          parsedJson?.cargo ||
          "COLABORADOR"
        )
          .trim()
          .toUpperCase();
        const depto = (
          colabDirItem?.departamento ||
          existingColabRecord?.departamento ||
          parsedJson?.departamento ||
          "GENERAL"
        )
          .trim()
          .toUpperCase();
        const fotoUrl = colabDirItem?.fotoUrl || existingColabRecord?.fotoUrl || "";

        const colabKey = `colab_${normalize(nombre)}`;
        const recentColab = recentProcessedRef.current.get(colabKey);
        const isRecentlyActive =
          recentColab?.status === "Activo" && now - recentColab.timestamp < 15000;
        const isRecentlyEgresado =
          recentColab?.status === "Egresado" && now - recentColab.timestamp < 15000;

        // Check if currently active
        const activeRecord = colaboradores.find(
          (r) =>
            (r.estatus === "Activo" || r.estatus === "Pernocta") &&
            (normalize(r.nombreApellido) === normalize(nombre) ||
              (cedula &&
                r.cedula &&
                (normalize(r.cedula) === normalize(cedula) || isSameCedula(r.cedula, cedula))) ||
              (recentColab?.id && r.id === recentColab.id))
        );

        if (activeRecord && !isRecentlyEgresado) {
          setEvidenciaEgresoFotoUrl("");
          setEvidenciaEgresoDocumentoUrl("");
          setExistingCedulaMatch({
            module: "colaboradores",
            moduleLabel: "COLABORADORES",
            record: activeRecord,
            capturedFotoUrl: activeRecord.fotoUrl || fotoUrl || "",
            extractedNombre: nombre,
            extractedCedula: cedula,
          });
          return;
        }

        if (isRecentlyActive) {
          triggerSuccessToast(
            "INGRESO YA PROCESADO",
            nombre,
            `${cargo} • ${depto} • El ingreso acaba de ser procesado.`,
            "COLABORADORES",
            "success"
          );
          return;
        }

        setEvidenciaFotoUrl("");
        setEvidenciaDocumentoUrl("");
        setPendingDbIngreso({
          module: "colaboradores",
          moduleLabel: "COLABORADORES",
          categoriaLabel: "COLABORADOR",
          source: "qr",
          nombreApellido: nombre,
          cedula,
          cargo,
          departamento: depto,
          telefono: colabDirItem?.telefono || existingColabRecord?.telefono || "",
          fechaIngreso: colabDirItem?.fechaIngreso || existingColabRecord?.fechaIngreso || "",
          fotoUrl,
          recordKey: colabKey,
        });
        return;
      }

      // ----------------------------------------------------------------------
      // MATCH B: RADIOS
      // ----------------------------------------------------------------------
      if (!processedResult && allowDispositivos) {
        const radioDirItem = dirRadios.find(
          (d) =>
            d.id === text ||
            (d.serialRadio && normalize(d.serialRadio) === normalize(text)) ||
            (d.numeroRadio && normalize(d.numeroRadio) === normalize(text)) ||
            (parsedJson?.serialRadio && d.serialRadio && normalize(d.serialRadio) === normalize(parsedJson.serialRadio))
        );

        const isRadioPattern =
          text.toUpperCase().startsWith("RAD-") ||
          text.toUpperCase().startsWith("RADIO") ||
          normalizedJsonMod === "radio" ||
          normalizedJsonMod === "radios";

        if (radioDirItem || isRadioPattern) {
          const serial =
            radioDirItem?.serialRadio ||
            radioDirItem?.numeroRadio ||
            radioDirItem?.codigo ||
            parsedJson?.serialRadio ||
            text.toUpperCase();
          const numeroRadio = radioDirItem?.numeroRadio || parsedJson?.numeroRadio || "";
          const asignadoA =
            radioDirItem?.nombre ||
            parsedJson?.nombre ||
            "PERSONAL ASIGNADO";
          const depto = radioDirItem?.departamento || "OPERACIONES";

          const radioKey = `radio_${normalize(radioDirItem?.id || serial)}`;
          const recentRadio = recentProcessedRef.current.get(radioKey);
          const isRecentlyEntregado =
            recentRadio?.status === "Entregado" && now - recentRadio.timestamp < 15000;
          const isRecentlyRecibido =
            recentRadio?.status === "Recibido" && now - recentRadio.timestamp < 15000;

          // Check if currently "Entregado"
          const activeRadio = radios.find(
            (r) =>
              r.estatus === "Entregado" &&
              ((r.serialRadio && normalize(r.serialRadio) === normalize(serial)) ||
                (numeroRadio && r.numeroRadio && normalize(r.numeroRadio) === normalize(numeroRadio)) ||
                (recentRadio?.id && r.id === recentRadio.id))
          );

          const isEntregado = (Boolean(activeRadio) && !isRecentlyRecibido) || isRecentlyEntregado;

          if (isEntregado) {
            // MARCAR RECIBIDO (DEVUELTO)
            const recId = activeRadio?.id || recentRadio?.id;
            if (recId) {
              await onUpdateRecord("radios", recId, {
                estatus: "Recibido",
                fechaRecepcion: formattedDate,
                responsableRecepcion: "SEGURIDAD",
              });
            }
            recentProcessedRef.current.set(radioKey, {
              status: "Recibido",
              timestamp: now,
              id: recId,
            });

            processedResult = {
              id: `scan-${now}`,
              timestamp: formattedDate,
              module: "radios",
              moduleLabel: "RADIOS",
              actionType: "recibido",
              title: `RADIO RECIBIDO: ${numeroRadio ? `N° ${numeroRadio}` : serial}`,
              details: `Devuelto por: ${activeRadio?.nombreApellido || asignadoA}`,
              extraInfo: `Recepción confirmada a las ${formatDateTime().split(",")[1].trim()}`,
              badgeColor: "bg-sky-500/20 text-sky-300 border-sky-500/40",
              icon: Radio,
              success: true,
              message: "Radio devuelto y marcado como Recibido",
            };
          } else {
            // MARCAR ENTREGADO
            const newRecId = `rad_${now}_${Math.random().toString(36).slice(2, 8)}`;
            recentProcessedRef.current.set(radioKey, {
              status: "Entregado",
              timestamp: now,
              id: newRecId,
            });

            await onAddRecord("radios", {
              id: newRecId,
              responsableEntrega: "SEGURIDAD",
              serialRadio: serial,
              numeroRadio: numeroRadio,
              nombreApellido: asignadoA.toUpperCase(),
              departamento: depto.toUpperCase(),
              fechaHora: formattedDate,
              estatus: "Entregado",
              timestamp: now,
            });

            processedResult = {
              id: `scan-${now}`,
              timestamp: formattedDate,
              module: "radios",
              moduleLabel: "RADIOS",
              actionType: "entregado",
              title: `RADIO ENTREGADO: ${numeroRadio ? `N° ${numeroRadio}` : serial}`,
              details: `Entregado a: ${asignadoA.toUpperCase()} (${depto})`,
              extraInfo: `Salida de equipo a las ${formatDateTime().split(",")[1].trim()}`,
              badgeColor: "bg-yellow-500/20 text-yellow-300 border-yellow-500/40",
              icon: Radio,
              success: true,
              message: "Radio asignado y marcado como Entregado",
            };
          }
        }
      }

      // ----------------------------------------------------------------------
      // MATCH C: VIRD CARD
      // ----------------------------------------------------------------------
      if (!processedResult && allowDispositivos) {
        const virdDirItem = dirVirdCard.find(
          (d) =>
            d.id === text ||
            (d.codigo && normalize(d.codigo) === normalize(text)) ||
            (parsedJson?.codigo && d.codigo && normalize(d.codigo) === normalize(parsedJson.codigo))
        );

        const isVirdPattern =
          text.toUpperCase().startsWith("VC-") ||
          text.toUpperCase().startsWith("VIRD") ||
          normalizedJsonMod === "vird_card" ||
          normalizedJsonMod === "virdcard";

        if (virdDirItem || isVirdPattern) {
          const codigo =
            virdDirItem?.codigo ||
            parsedJson?.codigo ||
            text.toUpperCase();
          const asignadoA =
            virdDirItem?.nombre ||
            parsedJson?.nombre ||
            "PERSONAL ASIGNADO";
          const depto = virdDirItem?.departamento || "OPERACIONES";

          const virdKey = `vird_${normalize(virdDirItem?.id || codigo)}`;
          const recentVird = recentProcessedRef.current.get(virdKey);
          const isRecentlyEntregado =
            recentVird?.status === "Entregado" && now - recentVird.timestamp < 15000;
          const isRecentlyRecibido =
            recentVird?.status === "Recibido" && now - recentVird.timestamp < 15000;

          const activeCard = virdCard.find(
            (r) =>
              r.estatus === "Entregado" &&
              ((r.codigo && normalize(r.codigo) === normalize(codigo)) ||
                (recentVird?.id && r.id === recentVird.id))
          );

          const isCardEntregada = (Boolean(activeCard) && !isRecentlyRecibido) || isRecentlyEntregado;

          if (isCardEntregada) {
            // MARCAR RECIBIDO
            const recId = activeCard?.id || recentVird?.id;
            if (recId) {
              await onUpdateRecord("vird_card", recId, {
                estatus: "Recibido",
                fechaRecepcion: formattedDate,
                responsableRecepcion: "SEGURIDAD",
              });
            }
            recentProcessedRef.current.set(virdKey, {
              status: "Recibido",
              timestamp: now,
              id: recId,
            });

            processedResult = {
              id: `scan-${now}`,
              timestamp: formattedDate,
              module: "vird_card",
              moduleLabel: "VIRD CARD",
              actionType: "recibido",
              title: `VIRD CARD RECIBIDA: ${codigo}`,
              details: `Devuelta por: ${activeCard?.nombreApellido || asignadoA}`,
              extraInfo: `Recepción confirmada a las ${formatDateTime().split(",")[1].trim()}`,
              badgeColor: "bg-sky-500/20 text-sky-300 border-sky-500/40",
              icon: CreditCard,
              success: true,
              message: "Vird Card devuelta y marcada como Recibida",
            };
          } else {
            // MARCAR ENTREGADO
            const newRecId = `vir_${now}_${Math.random().toString(36).slice(2, 8)}`;
            recentProcessedRef.current.set(virdKey, {
              status: "Entregado",
              timestamp: now,
              id: newRecId,
            });

            await onAddRecord("vird_card", {
              id: newRecId,
              responsableEntrega: "SEGURIDAD",
              codigo: codigo,
              nombreApellido: asignadoA.toUpperCase(),
              departamento: depto.toUpperCase(),
              fechaHora: formattedDate,
              estatus: "Entregado",
              timestamp: now,
            });

            processedResult = {
              id: `scan-${now}`,
              timestamp: formattedDate,
              module: "vird_card",
              moduleLabel: "VIRD CARD",
              actionType: "entregado",
              title: `VIRD CARD ENTREGADA: ${codigo}`,
              details: `Entregada a: ${asignadoA.toUpperCase()} (${depto})`,
              extraInfo: `Entrega registrada a las ${formatDateTime().split(",")[1].trim()}`,
              badgeColor: "bg-yellow-500/20 text-yellow-300 border-yellow-500/40",
              icon: CreditCard,
              success: true,
              message: "Vird Card entregada exitosamente",
            };
          }
        }
      }

      // ----------------------------------------------------------------------
      // MATCH D: CANDADOS
      // ----------------------------------------------------------------------
      if (!processedResult && allowDispositivos) {
        const candDirItem = dirCandados.find(
          (d) =>
            d.id === text ||
            (d.numCandado && normalize(d.numCandado) === normalize(text)) ||
            (parsedJson?.numCandado && d.numCandado && normalize(d.numCandado) === normalize(parsedJson.numCandado))
        );

        const isCandPattern =
          text.toUpperCase().startsWith("CAND-") ||
          text.toUpperCase().startsWith("CANDADO") ||
          normalizedJsonMod === "candados" ||
          normalizedJsonMod === "candado";

        if (candDirItem || isCandPattern) {
          const numCandado =
            candDirItem?.numCandado ||
            candDirItem?.codigo ||
            parsedJson?.numCandado ||
            text.toUpperCase();
          const asignadoA =
            candDirItem?.nombre ||
            parsedJson?.nombre ||
            "PERSONAL MANTENIMIENTO";
          const depto = candDirItem?.departamento || "MANTENIMIENTO";

          const candKey = `cand_${normalize(candDirItem?.id || numCandado)}`;
          const recentCand = recentProcessedRef.current.get(candKey);
          const isRecentlyEntregado =
            recentCand?.status === "Entregado" && now - recentCand.timestamp < 15000;
          const isRecentlyRecibido =
            recentCand?.status === "Recibido" && now - recentCand.timestamp < 15000;

          const activeCandado = candados.find(
            (r) =>
              r.estatus === "Entregado" &&
              ((r.numCandado && normalize(r.numCandado) === normalize(numCandado)) ||
                (recentCand?.id && r.id === recentCand.id))
          );

          const isCandEntregado = (Boolean(activeCandado) && !isRecentlyRecibido) || isRecentlyEntregado;

          if (isCandEntregado) {
            // MARCAR RECIBIDO
            const recId = activeCandado?.id || recentCand?.id;
            if (recId) {
              await onUpdateRecord("candados", recId, {
                estatus: "Recibido",
                fechaRecepcion: formattedDate,
                responsableRecepcion: "SEGURIDAD",
              });
            }
            recentProcessedRef.current.set(candKey, {
              status: "Recibido",
              timestamp: now,
              id: recId,
            });

            processedResult = {
              id: `scan-${now}`,
              timestamp: formattedDate,
              module: "candados",
              moduleLabel: "CANDADOS",
              actionType: "recibido",
              title: `CANDADO RECIBIDO: ${numCandado}`,
              details: `Devuelto por: ${activeCandado?.nombreApellido || asignadoA}`,
              extraInfo: `Candado liberado a las ${formatDateTime().split(",")[1].trim()}`,
              badgeColor: "bg-sky-500/20 text-sky-300 border-sky-500/40",
              icon: Lock,
              success: true,
              message: "Candado devuelto y registrado como Recibido",
            };
          } else {
            // MARCAR ENTREGADO
            const newRecId = `can_${now}_${Math.random().toString(36).slice(2, 8)}`;
            recentProcessedRef.current.set(candKey, {
              status: "Entregado",
              timestamp: now,
              id: newRecId,
            });

            await onAddRecord("candados", {
              id: newRecId,
              responsableEntrega: "SEGURIDAD",
              numCandado: numCandado,
              nombreApellido: asignadoA.toUpperCase(),
              departamento: depto.toUpperCase(),
              fechaHora: formattedDate,
              estatus: "Entregado",
              timestamp: now,
            });

            processedResult = {
              id: `scan-${now}`,
              timestamp: formattedDate,
              module: "candados",
              moduleLabel: "CANDADOS",
              actionType: "entregado",
              title: `CANDADO ENTREGADO: ${numCandado}`,
              details: `Entregado a: ${asignadoA.toUpperCase()} (${depto})`,
              extraInfo: `Bloqueo activo desde ${formatDateTime().split(",")[1].trim()}`,
              badgeColor: "bg-yellow-500/20 text-yellow-300 border-yellow-500/40",
              icon: Lock,
              success: true,
              message: "Candado asignado y registrado como Entregado",
            };
          }
        }
      }

      // ----------------------------------------------------------------------
      // MATCH E: CONTRATISTAS (Base de Datos)
      // ----------------------------------------------------------------------
      if (!processedResult && allowPersonas) {
        const contratistaDirItem = dirContratistas.find(
          (d) =>
            d.id === text ||
            (d.nombre && normalize(d.nombre) === normalize(text)) ||
            (d.cedula && (d.cedula === text || isSameCedula(d.cedula, text))) ||
            (parsedJson?.id && d.id === parsedJson.id) ||
            (parsedJson?.nombre && d.nombre && normalize(d.nombre) === normalize(parsedJson.nombre)) ||
            (parsedJson?.cedula && d.cedula && isSameCedula(d.cedula, parsedJson.cedula))
        );

        const existingContratistaRecord = contratistas.find(
          (c) =>
            c.id === text ||
            (c.cedula && (c.cedula === text || isSameCedula(c.cedula, text))) ||
            (c.nombreApellido && normalize(c.nombreApellido) === normalize(text))
        );

        if (
          contratistaDirItem ||
          existingContratistaRecord ||
          normalizedJsonMod === "contratista" ||
          normalizedJsonMod === "contratistas"
        ) {
          const nombre = (
            contratistaDirItem?.nombre ||
            existingContratistaRecord?.nombreApellido ||
            parsedJson?.nombre ||
            parsedJson?.nombreApellido ||
            text
          )
            .trim()
            .toUpperCase();
          const cedula = (
            contratistaDirItem?.cedula ||
            existingContratistaRecord?.cedula ||
            parsedJson?.cedula ||
            "N/A"
          )
            .trim()
            .toUpperCase();
          const empresa = (
            contratistaDirItem?.empresa ||
            existingContratistaRecord?.empresa ||
            parsedJson?.empresa ||
            "CONTRATISTA"
          )
            .trim()
            .toUpperCase();
          const fotoUrl =
            contratistaDirItem?.fotoUrl ||
            existingContratistaRecord?.fotoUrl ||
            "";

          const contKey = `cont_${normalize(nombre)}_${normalize(cedula)}`;
          const recentCont = recentProcessedRef.current.get(contKey);
          const isRecentlyActiveCont =
            recentCont?.status === "Activo" && now - recentCont.timestamp < 15000;
          const isRecentlyEgresadoCont =
            recentCont?.status === "Egresado" && now - recentCont.timestamp < 15000;

          const activeContratista = contratistas.find(
            (c) =>
              (c.estatus === "Activo" || c.estatus === "Pernocta") &&
              (normalize(c.nombreApellido) === normalize(nombre) ||
                (c.cedula &&
                  cedula !== "N/A" &&
                  (normalize(c.cedula) === normalize(cedula) || isSameCedula(c.cedula, cedula))) ||
                (recentCont?.id && c.id === recentCont.id))
          );

          if (activeContratista && !isRecentlyEgresadoCont) {
            setEvidenciaEgresoFotoUrl("");
            setEvidenciaEgresoDocumentoUrl("");
            setExistingCedulaMatch({
              module: "contratistas",
              moduleLabel: "CONTRATISTAS",
              record: activeContratista,
              capturedFotoUrl: activeContratista.fotoUrl || fotoUrl || "",
              extractedNombre: nombre,
              extractedCedula: cedula,
            });
            return;
          }

          if (isRecentlyActiveCont) {
            triggerSuccessToast(
              "INGRESO YA PROCESADO",
              nombre,
              `C.I: ${cedula} • Empresa: ${empresa}`,
              "CONTRATISTAS",
              "success"
            );
            return;
          }

          setEvidenciaFotoUrl("");
          setEvidenciaDocumentoUrl("");
          setPendingDbIngreso({
            module: "contratistas",
            moduleLabel: "CONTRATISTAS",
            categoriaLabel: "CONTRATISTA",
            source: "qr",
            nombreApellido: nombre,
            cedula,
            empresa,
            fotoUrl,
            recordKey: contKey,
          });
          return;
        }
      }

      // ----------------------------------------------------------------------
      // MATCH F: EXTRAS
      // ----------------------------------------------------------------------
      if (!processedResult && allowPersonas) {
        const extraDirItem = dirExtras.find(
          (d) =>
            d.id === text ||
            (d.nombre && normalize(d.nombre) === normalize(text)) ||
            (d.cedula && (d.cedula === text || isSameCedula(d.cedula, text))) ||
            (parsedJson?.id && d.id === parsedJson.id) ||
            (parsedJson?.nombre && d.nombre && normalize(d.nombre) === normalize(parsedJson.nombre)) ||
            (parsedJson?.cedula && d.cedula && isSameCedula(d.cedula, parsedJson.cedula))
        );

        const extraMatch = extras.find(
          (e) =>
            e.id === text ||
            (e.cedula && (e.cedula === text || isSameCedula(e.cedula, text))) ||
            normalize(e.nombreApellido) === normalize(text)
        );

        if (extraDirItem || extraMatch || normalizedJsonMod === "extras" || normalizedJsonMod === "extra") {
          const nombre = (
            extraDirItem?.nombre ||
            extraMatch?.nombreApellido ||
            parsedJson?.nombreApellido ||
            parsedJson?.nombre ||
            text
          )
            .trim()
            .toUpperCase();
          const cedula = (
            extraDirItem?.cedula ||
            extraMatch?.cedula ||
            parsedJson?.cedula ||
            "N/A"
          )
            .trim()
            .toUpperCase();
          const dependencia = (
            extraDirItem?.dependencia ||
            extraDirItem?.departamento ||
            extraMatch?.dependencia ||
            parsedJson?.dependencia ||
            "GENERAL"
          )
            .trim()
            .toUpperCase();
          const fotoUrl = extraDirItem?.fotoUrl || extraMatch?.fotoUrl || "";

          const extraKey = `extra_${normalize(nombre)}_${normalize(cedula)}`;
          const recentExtra = recentProcessedRef.current.get(extraKey);
          const isRecentlyActiveExtra =
            recentExtra?.status === "Activo" && now - recentExtra.timestamp < 15000;
          const isRecentlyEgresadoExtra =
            recentExtra?.status === "Egresado" && now - recentExtra.timestamp < 15000;

          const activeExtra = extras.find(
            (e) =>
              (e.estatus === "Activo" || e.estatus === "Pernocta") &&
              (normalize(e.nombreApellido) === normalize(nombre) ||
                (e.cedula &&
                  cedula !== "N/A" &&
                  (normalize(e.cedula) === normalize(cedula) || isSameCedula(e.cedula, cedula))) ||
                (recentExtra?.id && e.id === recentExtra.id))
          );

          if (activeExtra && !isRecentlyEgresadoExtra) {
            setEvidenciaEgresoFotoUrl("");
            setEvidenciaEgresoDocumentoUrl("");
            setExistingCedulaMatch({
              module: "extras",
              moduleLabel: "EXTRAS",
              record: activeExtra,
              capturedFotoUrl: activeExtra.fotoUrl || fotoUrl || "",
              extractedNombre: nombre,
              extractedCedula: cedula,
            });
            return;
          }

          if (isRecentlyActiveExtra) {
            triggerSuccessToast(
              "INGRESO YA PROCESADO",
              nombre,
              `C.I: ${cedula} • Dependencia: ${dependencia}`,
              "EXTRAS",
              "success"
            );
            return;
          }

          setEvidenciaFotoUrl("");
          setEvidenciaDocumentoUrl("");
          setPendingDbIngreso({
            module: "extras",
            moduleLabel: "EXTRAS",
            categoriaLabel: "EXTRA",
            source: "qr",
            nombreApellido: nombre,
            cedula,
            dependencia,
            fotoUrl,
            recordKey: extraKey,
          });
          return;
        }
      }

      // ----------------------------------------------------------------------
      // MATCH G: TOYOTA
      // ----------------------------------------------------------------------
      if (
        !processedResult &&
        !standaloneMobileOnly &&
        !selectedScannerMode &&
        (normalizedJsonMod === "toyota" || text.toUpperCase().startsWith("TOYOTA-") || text.toUpperCase().startsWith("TICKET-"))
      ) {
        const conductor = parsedJson?.conductor || "CONDUCTOR DE TURNO";
        const sentido = parsedJson?.sentido || "Traslado General";
        const pax = parsedJson?.pax || "1";
        const ticket = parsedJson?.ticket || text;

        await onAddRecord("toyota", {
          conductor: conductor.toUpperCase(),
          sentido: sentido,
          pax: pax,
          ticket: ticket,
          observacion: "Registrado por Escáner QR Universal",
          fechaHora: formattedDate,
          timestamp: now,
        });

        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "toyota",
          moduleLabel: "TOYOTAS",
          actionType: "procesado",
          title: `TRASLADO TOYOTA: ${ticket}`,
          details: `Conductor: ${conductor} • Sentido: ${sentido} • Pasajeros: ${pax}`,
          badgeColor: "bg-purple-500/20 text-purple-300 border-purple-500/40",
          icon: Car,
          success: true,
          message: "Viaje de Toyota procesado",
        };
      }

      // ----------------------------------------------------------------------
      // MATCH H: GESTION DE MATERIALES
      // ----------------------------------------------------------------------
      if (
        !processedResult &&
        !standaloneMobileOnly &&
        !selectedScannerMode &&
        (normalizedJsonMod === "gestion_materiales" || normalizedJsonMod === "materiales" || text.toUpperCase().startsWith("GUIA-") || text.toUpperCase().startsWith("PASE-"))
      ) {
        const conductor = parsedJson?.conductor || "TRANSPORTE";
        const vehiculo = parsedJson?.vehiculo || "VEHICULO DE CARGA";
        const sentido = parsedJson?.sentido || "Egreso";
        const guiaPase = parsedJson?.guiaPase || text;
        const descripcion = parsedJson?.descripcion || "Materiales verificados por QR";

        await onAddRecord("gestion_materiales", {
          conductor: conductor.toUpperCase(),
          vehiculo: vehiculo.toUpperCase(),
          sentido: sentido,
          descripcion: descripcion,
          guiaPase: guiaPase,
          fechaHora: formattedDate,
          timestamp: now,
        });

        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "gestion_materiales",
          moduleLabel: "GESTION DE MATERIALES",
          actionType: "procesado",
          title: `PASE MATERIALES: ${guiaPase}`,
          details: `${sentido} • ${conductor} • ${vehiculo}`,
          badgeColor: "bg-blue-500/20 text-blue-300 border-blue-500/40",
          icon: FileText,
          success: true,
          message: "Pase de materiales registrado",
        };
      }

      // ----------------------------------------------------------------------
      // FALLBACK: DISALLOWED FOR CURRENT MODE OR NO MATCH FOUND
      // ----------------------------------------------------------------------
      if (!processedResult) {
        const isDeviceModuleQr =
          ["radio", "radios", "candado", "candados", "vird_card", "virdcard"].includes(normalizedJsonMod) ||
          upperText.startsWith("RAD-") ||
          upperText.startsWith("RADIO") ||
          upperText.startsWith("VC-") ||
          upperText.startsWith("VIRD") ||
          upperText.startsWith("CAND-") ||
          upperText.startsWith("CANDADO") ||
          dirRadios.some(
            (d) =>
              d.id === text ||
              (d.serialRadio && normalize(d.serialRadio) === normalize(text)) ||
              (d.numeroRadio && normalize(d.numeroRadio) === normalize(text)) ||
              (parsedJson?.serialRadio && d.serialRadio && normalize(d.serialRadio) === normalize(parsedJson.serialRadio))
          ) ||
          dirVirdCard.some(
            (d) =>
              d.id === text ||
              (d.codigo && normalize(d.codigo) === normalize(text)) ||
              (parsedJson?.codigo && d.codigo && normalize(d.codigo) === normalize(parsedJson.codigo))
          ) ||
          dirCandados.some(
            (d) =>
              d.id === text ||
              (d.numCandado && normalize(d.numCandado) === normalize(text)) ||
              (parsedJson?.numCandado && d.numCandado && normalize(d.numCandado) === normalize(parsedJson.numCandado))
          );

        const isPersonModuleQr =
          ["colaborador", "colaboradores", "contratista", "contratistas", "extra", "extras"].includes(normalizedJsonMod) ||
          Boolean(colabDirItem) ||
          dirContratistas.some(
            (d) =>
              d.id === text ||
              (d.nombre && normalize(d.nombre) === normalize(text)) ||
              (d.cedula && d.cedula === text) ||
              (parsedJson?.id && d.id === parsedJson.id) ||
              (parsedJson?.nombre && d.nombre && normalize(d.nombre) === normalize(parsedJson.nombre)) ||
              (parsedJson?.cedula && d.cedula === parsedJson.cedula)
          ) ||
          dirExtras.some(
            (d) =>
              d.id === text ||
              (d.nombre && normalize(d.nombre) === normalize(text)) ||
              (d.cedula && d.cedula === text) ||
              (parsedJson?.id && d.id === parsedJson.id) ||
              (parsedJson?.nombre && d.nombre && normalize(d.nombre) === normalize(parsedJson.nombre))
          );

        playBeep(false);

        if (selectedScannerMode === "control_acceso" && isDeviceModuleQr) {
          processedResult = {
            id: `scan-${now}`,
            timestamp: formattedDate,
            module: "colaboradores",
            moduleLabel: "NO PERMITIDO",
            actionType: "procesado",
            title: "CÓDIGO NO PERMITIDO",
            details: "El modo actual es CONTROL DE ACCESO. Solo se permiten QR de Colaboradores, Extras y Contratistas.",
            extraInfo: "Para escanear Candados, Vird Card o Radios, cambie al modo DISPOSITIVOS.",
            badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
            icon: AlertTriangle,
            success: false,
            message: "Modo actual: CONTROL DE ACCESO",
          };
        } else if (selectedScannerMode === "dispositivos" && isPersonModuleQr) {
          processedResult = {
            id: `scan-${now}`,
            timestamp: formattedDate,
            module: "candados",
            moduleLabel: "NO PERMITIDO",
            actionType: "procesado",
            title: "CÓDIGO NO PERMITIDO",
            details: "El modo actual es DISPOSITIVOS. Solo se permiten QR de Candados, Vird Card y Radios.",
            extraInfo: "Para escanear Colaboradores, Extras o Contratistas, cambie al modo CONTROL DE ACCESO.",
            badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
            icon: AlertTriangle,
            success: false,
            message: "Modo actual: DISPOSITIVOS",
          };
        } else {
          processedResult = {
            id: `scan-${now}`,
            timestamp: formattedDate,
            module: selectedScannerMode === "dispositivos" ? "candados" : "colaboradores",
            moduleLabel: "NO RECONOCIDO",
            actionType: "procesado",
            title: `CÓDIGO NO ASIGNADO`,
            details: `Texto leído: "${text.length > 35 ? text.substring(0, 35) + "..." : text}"`,
            extraInfo:
              selectedScannerMode === "dispositivos"
                ? "Solo se permiten códigos QR registrados de Candados, Vird Card y Radios."
                : selectedScannerMode === "control_acceso"
                ? "Solo se permiten códigos QR registrados de Colaboradores, Extras y Contratistas."
                : standaloneMobileOnly
                ? "Solo se permiten códigos QR registrados de Colaboradores, Contratistas, Extras, Radios, Vird Card y Candados."
                : "Este código QR no coincide con registros de la Base de Datos. Puedes agregarlo desde la base de datos correspondiente.",
            badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
            icon: AlertTriangle,
            success: false,
            message: "Código QR no registrado en el sistema",
          };
        }
      }
    } catch (err) {
      console.error("Error processing scanned QR code:", err);
      playBeep(false);
      processedResult = {
        id: `scan-${now}`,
        timestamp: formattedDate,
        module: "colaboradores",
        moduleLabel: "ERROR",
        actionType: "procesado",
        title: "ERROR AL PROCESAR",
        details: "Ocurrió un problema al registrar la información en el sistema.",
        badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
        icon: AlertTriangle,
        success: false,
        message: "No se pudo completar el registro",
      };
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
      if (processedResult) {
        setLastScanResult(processedResult);
        if (processedResult.success) {
          triggerSuccessToast(
            "¡PROCESO EXITOSO!",
            processedResult.message,
            `${processedResult.title}${processedResult.details ? ` • ${processedResult.details}` : ""}`,
            processedResult.moduleLabel,
            "success"
          );
        } else {
          triggerSuccessToast(
            "ATENCIÓN",
            processedResult.title,
            processedResult.details || processedResult.message,
            processedResult.moduleLabel,
            "error"
          );
        }
      }
    }
  };
  handleDetectedCodeRef.current = handleDetectedCode;

  const buildFastOcrDataUrl = (sourceCanvas: HTMLCanvasElement, maxSide = 768): string => {
    let w = sourceCanvas.width;
    let h = sourceCanvas.height;
    if (w > maxSide || h > maxSide) {
      if (w >= h) {
        h = Math.round((h * maxSide) / w);
        w = maxSide;
      } else {
        w = Math.round((w * maxSide) / h);
        h = maxSide;
      }
    }

    const ocrCanvas = document.createElement("canvas");
    ocrCanvas.width = w;
    ocrCanvas.height = h;
    const ctx = ocrCanvas.getContext("2d");
    if (!ctx) return sourceCanvas.toDataURL("image/jpeg", 0.75);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sourceCanvas, 0, 0, w, h);
    return ocrCanvas.toDataURL("image/jpeg", 0.75);
  };

  const scaleImageFileToDataUrls = (
    file: File
  ): Promise<{ ocrDataUrl: string; portraitDataUrl: string }> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxFullSide = 1150;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) {
            throw new Error("Dimensiones de imagen inválidas");
          }
          if (w > maxFullSide || h > maxFullSide) {
            if (w >= h) {
              h = Math.round((h * maxFullSide) / w);
              w = maxFullSide;
            } else {
              w = Math.round((w * maxFullSide) / h);
              h = maxFullSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            throw new Error("Contexto 2D no disponible");
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, w, h);
          const portraitDataUrl = canvas.toDataURL("image/jpeg", 0.86);
          const ocrDataUrl = buildFastOcrDataUrl(canvas, 768);
          URL.revokeObjectURL(objectUrl);
          resolve({ ocrDataUrl, portraitDataUrl });
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      };
      img.src = objectUrl;
    });
  };

  const normalizeFullCedulaDataUrl = (
    fullImageDataUrl: string,
    orientacionGrados: 0 | 90 | 180 | 270 = 0
  ): Promise<string> => {
    if (orientacionGrados === 0) {
      return Promise.resolve(fullImageDataUrl);
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.src = fullImageDataUrl;
      img.onload = () => {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (!iw || !ih) {
          resolve(fullImageDataUrl);
          return;
        }

        const quarterTurn = orientacionGrados === 90 || orientacionGrados === 270;
        const canvas = document.createElement("canvas");
        canvas.width = quarterTurn ? ih : iw;
        canvas.height = quarterTurn ? iw : ih;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(fullImageDataUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((-orientacionGrados * Math.PI) / 180);
        ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      };
      img.onerror = () => resolve(fullImageDataUrl);
    });
  };

  const findActiveHistoryRecordByCedulaOrName = (nombre: string, cedula: string) => {
    const targetDigits = cleanCedulaDigits(cedula);
    const targetUpperCedula = (cedula || "").trim().toUpperCase();
    const targetNormName = normalize(nombre);

    const isActiveStatus = (estatus?: string) => estatus === "Activo" || estatus === "Pernocta";

    const matchesByCedula = (rec: { cedula?: string }) => {
      if (isSameCedula(rec.cedula, cedula)) return true;
      if (targetDigits.length >= 5 && cleanCedulaDigits(rec.cedula) === targetDigits) return true;
      if (targetUpperCedula && rec.cedula && rec.cedula.trim().toUpperCase() === targetUpperCedula) {
        return true;
      }
      return false;
    };

    const matchesByName = (rec: { nombreApellido?: string }) =>
      targetNormName.length >= 4 && Boolean(rec.nombreApellido) && normalize(rec.nombreApellido) === targetNormName;

    const matchesByPerson = (rec: { nombreApellido?: string; cedula?: string }) =>
      isSamePerson(
        { nombre, cedula },
        { nombre: rec.nombreApellido, cedula: rec.cedula },
        { allowOneDigitOcrDiff: true }
      );

    // 1. Priorizar coincidencia exacta por número de cédula en registros Activos / Pernocta
    const activeColabCed = colaboradores.find((r) => isActiveStatus(r.estatus) && matchesByCedula(r));
    if (activeColabCed) {
      return { module: "colaboradores" as const, moduleLabel: "COLABORADORES", record: activeColabCed };
    }
    const activeContCed = contratistas.find((r) => isActiveStatus(r.estatus) && matchesByCedula(r));
    if (activeContCed) {
      return { module: "contratistas" as const, moduleLabel: "CONTRATISTAS", record: activeContCed };
    }
    const activeExtraCed = extras.find((r) => isActiveStatus(r.estatus) && matchesByCedula(r));
    if (activeExtraCed) {
      return { module: "extras" as const, moduleLabel: "EXTRAS", record: activeExtraCed };
    }

    // 2. Coincidencia por nombre exacto en registros Activos / Pernocta
    const activeColabName = colaboradores.find((r) => isActiveStatus(r.estatus) && matchesByName(r));
    if (activeColabName) {
      return { module: "colaboradores" as const, moduleLabel: "COLABORADORES", record: activeColabName };
    }
    const activeContName = contratistas.find((r) => isActiveStatus(r.estatus) && matchesByName(r));
    if (activeContName) {
      return { module: "contratistas" as const, moduleLabel: "CONTRATISTAS", record: activeContName };
    }
    const activeExtraName = extras.find((r) => isActiveStatus(r.estatus) && matchesByName(r));
    if (activeExtraName) {
      return { module: "extras" as const, moduleLabel: "EXTRAS", record: activeExtraName };
    }

    // 3. Respaldo: coincidencia por nombre completo/corto (sin conflicto de cédula o con tolerancia de 1 dígito OCR)
    const activeColabPerson = colaboradores.find((r) => isActiveStatus(r.estatus) && matchesByPerson(r));
    if (activeColabPerson) {
      return { module: "colaboradores" as const, moduleLabel: "COLABORADORES", record: activeColabPerson };
    }
    const activeContPerson = contratistas.find((r) => isActiveStatus(r.estatus) && matchesByPerson(r));
    if (activeContPerson) {
      return { module: "contratistas" as const, moduleLabel: "CONTRATISTAS", record: activeContPerson };
    }
    const activeExtraPerson = extras.find((r) => isActiveStatus(r.estatus) && matchesByPerson(r));
    if (activeExtraPerson) {
      return { module: "extras" as const, moduleLabel: "EXTRAS", record: activeExtraPerson };
    }

    return null;
  };

  const findActiveManualMatch = (
    tab: "colaboradores" | "contratistas" | "extras",
    rawNombre: string,
    rawCedula: string
  ) => {
    const nombre = (rawNombre || "").trim().toUpperCase();
    const cedula = (rawCedula || "").trim().toUpperCase();
    const targetDigits = cleanCedulaDigits(cedula);
    const targetNormName = normalize(nombre);
    if (!targetNormName && targetDigits.length < 5) return null;

    const isActiveStatus = (estatus?: string) => estatus === "Activo" || estatus === "Pernocta";

    const hasCedulaConflict = (recCedula?: string) => {
      if (targetDigits.length < 5) return false;
      const recDigits = cleanCedulaDigits(recCedula);
      return recDigits.length >= 5 && recDigits !== targetDigits;
    };

    const matchesByCedula = (rec: { cedula?: string }) => {
      if (isSameCedula(rec.cedula, cedula)) return true;
      if (targetDigits.length >= 5 && cleanCedulaDigits(rec.cedula) === targetDigits) return true;
      if (
        cedula &&
        cedula !== "N/A" &&
        rec.cedula &&
        rec.cedula.trim().toUpperCase() === cedula
      ) {
        return true;
      }
      return false;
    };

    const matchesByExactName = (rec: { nombreApellido?: string; cedula?: string }) =>
      targetNormName.length >= 3 &&
      Boolean(rec.nombreApellido) &&
      normalize(rec.nombreApellido) === targetNormName &&
      !hasCedulaConflict(rec.cedula);

    const matchesByPerson = (rec: { nombreApellido?: string; cedula?: string }) =>
      targetNormName.length >= 3 &&
      isSamePerson(
        { nombre, cedula },
        { nombre: rec.nombreApellido, cedula: rec.cedula },
        { allowOneDigitOcrDiff: isFromCedulaCapture }
      );

    const pools: {
      module: "colaboradores" | "contratistas" | "extras";
      moduleLabel: string;
      records: Array<ColaboradorRecord | ContratistaRecord | ExtraRecord>;
    }[] = [
      { module: "colaboradores", moduleLabel: "COLABORADORES", records: colaboradores },
      { module: "contratistas", moduleLabel: "CONTRATISTAS", records: contratistas },
      { module: "extras", moduleLabel: "EXTRAS", records: extras },
    ];

    const prioritizedPools = [
      ...pools.filter((p) => p.module === tab),
      ...pools.filter((p) => p.module !== tab),
    ];

    // 1. Coincidencia por cédula en registros activos (priorizando categoría seleccionada)
    for (const pool of prioritizedPools) {
      const hit = pool.records.find((r) => isActiveStatus(r.estatus) && matchesByCedula(r));
      if (hit) {
        return { module: pool.module, moduleLabel: pool.moduleLabel, record: hit };
      }
    }

    // 2. Coincidencia por nombre exacto sin conflicto de cédula (priorizando categoría seleccionada)
    for (const pool of prioritizedPools) {
      const hit = pool.records.find((r) => isActiveStatus(r.estatus) && matchesByExactName(r));
      if (hit) {
        return { module: pool.module, moduleLabel: pool.moduleLabel, record: hit };
      }
    }

    // 3. Coincidencia por tokens/persona en la categoría seleccionada
    const selectedPool = pools.find((p) => p.module === tab);
    if (selectedPool) {
      const hit = selectedPool.records.find((r) => isActiveStatus(r.estatus) && matchesByPerson(r));
      if (hit) {
        return { module: selectedPool.module, moduleLabel: selectedPool.moduleLabel, record: hit };
      }
    }

    return null;
  };

  const activeManualMatch = useMemo(() => {
    if (!showNuevoModal) return null;
    if (nuevoType === "colaboradores") {
      return findActiveManualMatch("colaboradores", colabNombre, colabCedula);
    }
    if (nuevoType === "contratistas") {
      return findActiveManualMatch("contratistas", contNombre, contCedula);
    }
    return findActiveManualMatch("extras", extraNombre, extraCedula);
  }, [
    showNuevoModal,
    nuevoType,
    colabNombre,
    colabCedula,
    contNombre,
    contCedula,
    extraNombre,
    extraCedula,
    colaboradores,
    contratistas,
    extras,
    isFromCedulaCapture,
  ]);

  const executeEgresoCedula = async (matchData: {
    module: "colaboradores" | "contratistas" | "extras";
    moduleLabel: string;
    record: ColaboradorRecord | ContratistaRecord | ExtraRecord;
    extractedNombre?: string;
    extractedCedula?: string;
    sourceLabel?: string;
  }) => {
    if (isProcessingEgreso) return;
    const { module, moduleLabel, record } = matchData;
    if (!record.id) {
      triggerSuccessToast(
        "ERROR DE REGISTRO",
        "No se encontró el identificador del registro activo",
        "Intenta registrar el egreso directamente desde el módulo correspondiente.",
        moduleLabel,
        "error"
      );
      return;
    }

    setIsProcessingEgreso(true);
    const now = Date.now();
    const formattedDate = `${new Date().getDate()}/${new Date().getMonth() + 1}/${new Date().getFullYear()}, ${formatDateTime().split(",")[1].trim()}`;

    try {
      await onUpdateRecord(module, record.id, {
        estatus: "Egresado",
        fechaHoraIngreso: record.fechaHoraIngreso || record.fechaHora || formattedDate,
        fechaHoraEgreso: formattedDate,
        ...(evidenciaEgresoFotoUrl ? { evidenciaEgresoFotoUrl } : {}),
        ...(evidenciaEgresoDocumentoUrl ? { evidenciaEgresoDocumentoUrl } : {}),
      });

      const nombre = (record.nombreApellido || matchData.extractedNombre || "").toUpperCase();
      const cedula = (record.cedula || matchData.extractedCedula || "").toUpperCase();

      if (module === "colaboradores") {
        recentProcessedRef.current.set(`colab_${normalize(nombre)}`, {
          status: "Egresado",
          timestamp: now,
          id: record.id,
        });
      } else if (module === "contratistas") {
        recentProcessedRef.current.set(`cont_${normalize(nombre)}_${normalize(cedula)}`, {
          status: "Egresado",
          timestamp: now,
          id: record.id,
        });
      } else {
        recentProcessedRef.current.set(`extra_${normalize(nombre)}_${normalize(cedula)}`, {
          status: "Egresado",
          timestamp: now,
          id: record.id,
        });
      }

      const details =
        module === "colaboradores"
          ? `${(record as ColaboradorRecord).cargo || "COLABORADOR"} • ${(record as ColaboradorRecord).departamento || "GENERAL"}`
          : module === "contratistas"
          ? `${cedula ? `C.I: ${cedula} • ` : ""}Empresa: ${(record as ContratistaRecord).empresa || ""}`
          : `${cedula ? `C.I: ${cedula} • ` : ""}Dependencia: ${(record as ExtraRecord).dependencia || ""}`;

      const iconComp =
        module === "colaboradores" ? IdCard : module === "contratistas" ? Building2 : PlusCircle;

      const egresoResult: ScanResult = {
        id: `egreso-cedula-${now}`,
        timestamp: formattedDate,
        module,
        moduleLabel,
        actionType: "egreso",
        title:
          module === "colaboradores"
            ? `EGRESO: ${nombre}`
            : module === "contratistas"
            ? `EGRESO CONTRATISTA: ${nombre}`
            : `EGRESO EXTRA: ${nombre}`,
        details,
        extraInfo: `Salida por ${matchData.sourceLabel || "Escáner de Cédula"} registrada a las ${formatDateTime().split(",")[1].trim()}`,
        badgeColor: "bg-amber-500/20 text-amber-300 border-amber-500/40",
        icon: iconComp,
        success: true,
        message: `Egreso de ${moduleLabel.toLowerCase()} registrado exitosamente`,
      };

      playBeep(true);
      triggerHaptic();
      setLastScanResult(egresoResult);
      setEvidenciaEgresoFotoUrl("");
      setEvidenciaEgresoDocumentoUrl("");
      setExistingCedulaMatch(null);
      triggerSuccessToast(
        "EGRESO REGISTRADO",
        nombre || cedula,
        `${details} • Salida registrada correctamente.`,
        moduleLabel,
        "success"
      );
    } catch (err: any) {
      console.error("Error registering egreso from cedula:", err);
      playBeep(false);
      triggerSuccessToast(
        "ERROR AL DAR EGRESO",
        "No se pudo registrar el egreso",
        err?.message || "Intenta nuevamente.",
        moduleLabel,
        "error"
      );
    } finally {
      setIsProcessingEgreso(false);
    }
  };

  const handleConfirmEgresoCedula = async () => {
    if (!existingCedulaMatch || isProcessingEgreso) return;
    await executeEgresoCedula(existingCedulaMatch);
  };

  const handleConfirmDbIngreso = async () => {
    if (!pendingDbIngreso || isProcessingDbIngreso) return;
    setIsProcessingDbIngreso(true);

    const now = Date.now();
    const formattedDate = `${new Date().getDate()}/${new Date().getMonth() + 1}/${new Date().getFullYear()}, ${formatDateTime().split(",")[1].trim()}`;
    const horaCorta = formatDateTime().split(",")[1].trim();
    const {
      module,
      moduleLabel,
      source,
      nombreApellido,
      cedula,
      cargo,
      departamento,
      telefono,
      fechaIngreso,
      empresa,
      dependencia,
      fotoUrl,
      recordKey,
    } = pendingDbIngreso;

    try {
      let processedResult: ScanResult;

      if (module === "colaboradores") {
        const newRecId = `col_${now}_${Math.random().toString(36).slice(2, 8)}`;
        const resolvedCargo = (cargo || "COLABORADOR").trim().toUpperCase();
        const resolvedDepto = (departamento || "GENERAL").trim().toUpperCase();

        await onAddRecord("colaboradores", {
          id: newRecId,
          nombreApellido,
          cedula,
          cargo: resolvedCargo,
          departamento: resolvedDepto,
          telefono: telefono || "",
          fechaIngreso: fechaIngreso || "",
          fechaHora: formattedDate,
          fechaHoraIngreso: formattedDate,
          fechaHoraEgreso: "",
          estatus: "Activo",
          fotoUrl: fotoUrl || "",
          evidenciaFotoUrl: evidenciaFotoUrl || "",
          evidenciaDocumentoUrl: evidenciaDocumentoUrl || "",
          timestamp: now,
        });

        recentProcessedRef.current.set(recordKey, {
          status: "Activo",
          timestamp: now,
          id: newRecId,
        });

        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "colaboradores",
          moduleLabel: "COLABORADORES",
          actionType: "ingreso",
          title: `INGRESO: ${nombreApellido}`,
          details: `${cedula ? `C.I: ${cedula} • ` : ""}${resolvedCargo} • ${resolvedDepto}`,
          extraInfo: `Entrada activa registrada a las ${horaCorta}`,
          badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
          icon: IdCard,
          success: true,
          message: "Ingreso de colaborador registrado exitosamente",
        };
      } else if (module === "contratistas") {
        const newRecId = `con_${now}_${Math.random().toString(36).slice(2, 8)}`;
        const resolvedEmpresa = (empresa || "CONTRATISTA").trim().toUpperCase();

        await onAddRecord("contratistas", {
          id: newRecId,
          nombreApellido,
          cedula: cedula || "N/A",
          empresa: resolvedEmpresa,
          observacion:
            source === "qr" ? "Ingreso por Escáner QR Universal" : "INGRESO POR ESCÁNER DE CÉDULA",
          fechaHora: formattedDate,
          fechaHoraIngreso: formattedDate,
          fechaHoraEgreso: "",
          estatus: "Activo",
          fotoUrl: fotoUrl || "",
          evidenciaFotoUrl: evidenciaFotoUrl || "",
          evidenciaDocumentoUrl: evidenciaDocumentoUrl || "",
          timestamp: now,
        });

        recentProcessedRef.current.set(recordKey, {
          status: "Activo",
          timestamp: now,
          id: newRecId,
        });

        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "contratistas",
          moduleLabel: "CONTRATISTAS",
          actionType: "ingreso",
          title: `INGRESO CONTRATISTA: ${nombreApellido}`,
          details: `C.I: ${cedula || "N/D"} • Empresa: ${resolvedEmpresa}`,
          extraInfo: `Entrada registrada a las ${horaCorta}`,
          badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
          icon: Building2,
          success: true,
          message: "Ingreso de contratista registrado exitosamente",
        };
      } else {
        const newRecId = `ext_${now}_${Math.random().toString(36).slice(2, 8)}`;
        const resolvedDependencia = (dependencia || "GENERAL").trim().toUpperCase();

        await onAddRecord("extras", {
          id: newRecId,
          nombreApellido,
          cedula: cedula || "N/A",
          dependencia: resolvedDependencia,
          observacion:
            source === "qr" ? "Ingreso por Escáner QR Universal" : "INGRESO POR ESCÁNER DE CÉDULA",
          fechaHora: formattedDate,
          fechaHoraIngreso: formattedDate,
          fechaHoraEgreso: "",
          estatus: "Activo",
          fotoUrl: fotoUrl || "",
          evidenciaFotoUrl: evidenciaFotoUrl || "",
          evidenciaDocumentoUrl: evidenciaDocumentoUrl || "",
          timestamp: now,
        });

        recentProcessedRef.current.set(recordKey, {
          status: "Activo",
          timestamp: now,
          id: newRecId,
        });

        processedResult = {
          id: `scan-${now}`,
          timestamp: formattedDate,
          module: "extras",
          moduleLabel: "EXTRAS",
          actionType: "ingreso",
          title: `EXTRA: ${nombreApellido}`,
          details: `C.I: ${cedula || "N/D"} • Dependencia: ${resolvedDependencia}`,
          extraInfo: `Entrada registrada a las ${horaCorta}`,
          badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
          icon: PlusCircle,
          success: true,
          message: "Ingreso de personal extra registrado exitosamente",
        };
      }

      playBeep(true);
      triggerHaptic();
      setLastScanResult(processedResult);
      setEvidenciaFotoUrl("");
      setEvidenciaDocumentoUrl("");
      setPendingDbIngreso(null);
      triggerSuccessToast(
        "INGRESO REGISTRADO",
        processedResult.title,
        `${processedResult.details} • ${processedResult.message}`,
        moduleLabel,
        "success"
      );
    } catch (err: any) {
      console.error("Error confirming DB ingreso:", err);
      playBeep(false);
      triggerSuccessToast(
        "ERROR AL REGISTRAR",
        "No se pudo completar el ingreso",
        err?.message || "Intenta nuevamente.",
        moduleLabel,
        "error"
      );
    } finally {
      setIsProcessingDbIngreso(false);
    }
  };

  const processCedulaImage = async (
    ocrImageDataUrl: string,
    fullCedulaDataUrl?: string,
    skipGuard = false
  ) => {
    if (!skipGuard) {
      if (isExtractingCedulaRef.current) return;
      isExtractingCedulaRef.current = true;
      setIsExtractingCedula(true);
    }

    let openedModal = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch("/api/gemini/extract-cedula", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: ocrImageDataUrl,
          mimeType: "image/jpeg",
        }),
      });
      const json = await response.json();

      if (!response.ok || !json.success) {
        playBeep(false);
        triggerSuccessToast(
          "ERROR DE LECTURA",
          "No se pudo transcribir la imagen de la cédula",
          json?.error || "Verifica la iluminación e intenta nuevamente.",
          "IDENTIFICADOR ID",
          "error"
        );
        return;
      }

      const extracted = json.data;
      if (!extracted?.valido || (!extracted.nombreCompleto && !extracted.cedula)) {
        playBeep(false);
        triggerSuccessToast(
          "CÉDULA NO DETECTADA",
          "No se logró identificar una cédula legible",
          extracted?.motivoError || "Encuadra toda la cédula dentro de los límites y vuelve a capturar.",
          "IDENTIFICADOR ID",
          "error"
        );
        return;
      }

      const detectedOrientation: 0 | 90 | 180 | 270 =
        extracted.orientacionGrados === 90 ||
        extracted.orientacionGrados === 180 ||
        extracted.orientacionGrados === 270
          ? extracted.orientacionGrados
          : 0;

      const fullCedulaUrl = await normalizeFullCedulaDataUrl(
        fullCedulaDataUrl || ocrImageDataUrl,
        detectedOrientation
      );

      playBeep(true);
      triggerHaptic();

      const rawNombre = String(extracted.nombreCompleto || "").trim().toUpperCase();
      const rawCedula = String(extracted.cedula || "").trim().toUpperCase();

      // 1. Buscar coincidencia en Bases de Datos (prioridad estricta por cédula; respaldo solo si no hay conflicto de cédula)
      const normRawName = normalize(rawNombre);

      const matchesByCedula = (r: { cedula?: string }) => isSameCedula(r.cedula, rawCedula);
      const matchesByNameNoConflict = (r: { nombreApellido?: string; nombre?: string; cedula?: string }) => {
        const rName = r.nombreApellido || r.nombre || "";
        if (normRawName.length < 4 || !rName || normalize(rName) !== normRawName) return false;
        const rDigits = cleanCedulaDigits(r.cedula);
        const targetDigits = cleanCedulaDigits(rawCedula);
        if (rDigits.length >= 5 && targetDigits.length >= 5 && rDigits !== targetDigits) return false;
        return true;
      };
      const matchesByPersonOcr = (r: { nombreApellido?: string; nombre?: string; cedula?: string }) =>
        isSamePerson(
          { nombre: rawNombre, cedula: rawCedula },
          { nombre: r.nombreApellido || r.nombre, cedula: r.cedula },
          { allowOneDigitOcrDiff: true }
        );

      const colabDirByCed = dirColaboradores.find(matchesByCedula);
      const contDirByCed = dirContratistas.find(matchesByCedula);
      const extraDirByCed = dirExtras.find(matchesByCedula);

      const colabDirByName = dirColaboradores.find(matchesByNameNoConflict);
      const contDirByName = dirContratistas.find(matchesByNameNoConflict);
      const extraDirByName = dirExtras.find(matchesByNameNoConflict);

      // Coincidencia única por tokens (ej. "SILVIA MERINO" en BD vs "SILVIA ASCENCION MERINO FERNANDEZ" en cédula) sin conflicto de cédula
      const tokenMatchesAll: { type: "colaboradores" | "contratistas" | "extras"; item: DirectoryItem }[] = [];
      if (!colabDirByCed && !contDirByCed && !extraDirByCed && !colabDirByName && !contDirByName && !extraDirByName) {
        dirColaboradores.forEach((d) => {
          if (matchesByPersonOcr(d) && isSamePersonName(d.nombre, rawNombre)) {
            tokenMatchesAll.push({ type: "colaboradores", item: d });
          }
        });
        dirContratistas.forEach((d) => {
          if (matchesByPersonOcr(d) && isSamePersonName(d.nombre, rawNombre)) {
            tokenMatchesAll.push({ type: "contratistas", item: d });
          }
        });
        dirExtras.forEach((d) => {
          if (matchesByPersonOcr(d) && isSamePersonName(d.nombre, rawNombre)) {
            tokenMatchesAll.push({ type: "extras", item: d });
          }
        });
      }
      const uniqueTokenMatch = tokenMatchesAll.length === 1 ? tokenMatchesAll[0] : null;

      let matchedDirType: "colaboradores" | "contratistas" | "extras" | null = null;
      let matchedDir: DirectoryItem | undefined;
      if (colabDirByCed) {
        matchedDirType = "colaboradores";
        matchedDir = colabDirByCed;
      } else if (contDirByCed) {
        matchedDirType = "contratistas";
        matchedDir = contDirByCed;
      } else if (extraDirByCed) {
        matchedDirType = "extras";
        matchedDir = extraDirByCed;
      } else if (colabDirByName) {
        matchedDirType = "colaboradores";
        matchedDir = colabDirByName;
      } else if (contDirByName) {
        matchedDirType = "contratistas";
        matchedDir = contDirByName;
      } else if (extraDirByName) {
        matchedDirType = "extras";
        matchedDir = extraDirByName;
      } else if (uniqueTokenMatch) {
        matchedDirType = uniqueTokenMatch.type;
        matchedDir = uniqueTokenMatch.item;
      }

      const resolvedNombre = (matchedDir?.nombre || rawNombre).trim().toUpperCase();
      const resolvedCedula = (matchedDir?.cedula || rawCedula).trim().toUpperCase();

      // 2. Verificar si la cédula/persona ya tiene un ingreso activo en el Registro de Historial
      //    Siempre abrir ventana de confirmación con evidencias y botón Dar Egreso
      const activeMatch =
        findActiveHistoryRecordByCedulaOrName(resolvedNombre, resolvedCedula) ||
        findActiveHistoryRecordByCedulaOrName(rawNombre, rawCedula);
      if (activeMatch) {
        openedModal = true;
        setEvidenciaEgresoFotoUrl("");
        setEvidenciaEgresoDocumentoUrl("");
        setExistingCedulaMatch({
          ...activeMatch,
          capturedFotoUrl: activeMatch.record.fotoUrl || matchedDir?.fotoUrl || fullCedulaUrl,
          extractedNombre: resolvedNombre,
          extractedCedula: resolvedCedula,
        });
        return;
      }

      // 3. Si existe en alguna Base de Datos (Colaboradores, Contratistas o Extras),
      //    abrir ficha fija de registro (sin edición) con las 2 casillas de fotos y botones Dar Ingreso / Cerrar
      if (matchedDir && matchedDirType) {
        const now = Date.now();
        const fotoUrl = matchedDir.fotoUrl || fullCedulaUrl || "";
        const recKey =
          matchedDirType === "colaboradores"
            ? `colab_${normalize(resolvedNombre)}`
            : matchedDirType === "contratistas"
            ? `cont_${normalize(resolvedNombre)}_${normalize(resolvedCedula)}`
            : `extra_${normalize(resolvedNombre)}_${normalize(resolvedCedula)}`;

        const recentEntry = recentProcessedRef.current.get(recKey);
        if (recentEntry && now - recentEntry.timestamp < 15000 && recentEntry.status === "Activo") {
          triggerSuccessToast(
            "INGRESO YA PROCESADO",
            resolvedNombre,
            `C.I: ${resolvedCedula || "N/D"} • El registro acaba de ser procesado.`,
            matchedDirType.toUpperCase(),
            "success"
          );
          return;
        }

        openedModal = true;
        setEvidenciaFotoUrl("");
        setEvidenciaDocumentoUrl("");

        if (matchedDirType === "colaboradores") {
          setPendingDbIngreso({
            module: "colaboradores",
            moduleLabel: "COLABORADORES",
            categoriaLabel: "COLABORADOR",
            source: "cedula",
            nombreApellido: resolvedNombre,
            cedula: resolvedCedula,
            cargo: (matchedDir.cargo || "COLABORADOR").trim().toUpperCase(),
            departamento: (matchedDir.departamento || "GENERAL").trim().toUpperCase(),
            telefono: matchedDir.telefono || "",
            fechaIngreso: matchedDir.fechaIngreso || "",
            fotoUrl,
            recordKey: recKey,
          });
        } else if (matchedDirType === "contratistas") {
          setPendingDbIngreso({
            module: "contratistas",
            moduleLabel: "CONTRATISTAS",
            categoriaLabel: "CONTRATISTA",
            source: "cedula",
            nombreApellido: resolvedNombre,
            cedula: resolvedCedula,
            empresa: (matchedDir.empresa || "CONTRATISTA").trim().toUpperCase(),
            fotoUrl,
            recordKey: recKey,
          });
        } else {
          setPendingDbIngreso({
            module: "extras",
            moduleLabel: "EXTRAS",
            categoriaLabel: "EXTRA",
            source: "cedula",
            nombreApellido: resolvedNombre,
            cedula: resolvedCedula,
            dependencia: (matchedDir.dependencia || matchedDir.departamento || "GENERAL")
              .trim()
              .toUpperCase(),
            fotoUrl,
            recordKey: recKey,
          });
        }
        return;
      }

      // 4. Solo si NO existe en ninguna Base de Datos, abrir la ventana REGISTRO GENERAL
      const matchesHistory = (r: { cedula?: string; nombreApellido?: string; nombre?: string }) =>
        matchesByCedula(r) || matchesByNameNoConflict(r);
      const prevColab = colaboradores.find(matchesHistory);
      const prevCont = contratistas.find(matchesHistory);
      const prevExtra = extras.find(matchesHistory);

      if (prevColab) {
        setNuevoType("colaboradores");
      } else if (prevCont) {
        setNuevoType("contratistas");
      } else if (prevExtra) {
        setNuevoType("extras");
      }

      setCapturedFotoUrl(fullCedulaUrl);
      setIsFromCedulaCapture(true);
      setEvidenciaFotoUrl("");
      setEvidenciaDocumentoUrl("");

      setColabNombre((prevColab?.nombreApellido || rawNombre).trim().toUpperCase());
      setColabCedula((prevColab?.cedula || rawCedula).trim().toUpperCase());
      setColabCargo((prevColab?.cargo || "").trim().toUpperCase());
      setColabDepto((prevColab?.departamento || "").trim().toUpperCase());

      setContNombre((prevCont?.nombreApellido || rawNombre).trim().toUpperCase());
      setContCedula((prevCont?.cedula || rawCedula).trim().toUpperCase());
      setContEmpresa((prevCont?.empresa || "").trim().toUpperCase());
      setContObservacion("");

      setExtraNombre((prevExtra?.nombreApellido || rawNombre).trim().toUpperCase());
      setExtraCedula((prevExtra?.cedula || rawCedula).trim().toUpperCase());
      setExtraDependencia((prevExtra?.dependencia || "").trim().toUpperCase());
      setExtraObservacion("");

      setNuevoModalError(null);
      setNuevoErrorField(null);
      openedModal = true;
      setShowNuevoModal(true);

      triggerSuccessToast(
        "CÉDULA TRANSCRITA",
        rawNombre || rawCedula,
        `C.I: ${rawCedula || "No leída"} • Selecciona la categoría y departamento/empresa.`,
        "IDENTIFICADOR ID",
        "success"
      );
    } catch (err: any) {
      console.error("Error processing cedula image:", err);
      playBeep(false);
      const isTimeout = err?.name === "AbortError";
      triggerSuccessToast(
        isTimeout ? "TIEMPO DE ESPERA AGOTADO" : "ERROR DE CONEXIÓN",
        isTimeout
          ? "La transcripción tardó demasiado"
          : "No se pudo procesar la imagen de la cédula",
        isTimeout
          ? "Verifica tu conexión móvil e intenta capturar nuevamente."
          : err?.message || "Error inesperado al analizar la imagen.",
        "IDENTIFICADOR ID",
        "error"
      );
    } finally {
      window.clearTimeout(timeoutId);
      isExtractingCedulaRef.current = false;
      setIsExtractingCedula(false);
      if (!openedModal && idVideoRef.current?.paused) {
        idVideoRef.current.play().catch(() => {});
      }
    }
  };

  const handleCaptureCedulaFromVideo = async () => {
    if (isExtractingCedulaRef.current) return;

    const video = idVideoRef.current;
    if (!video || !idCameraActive || video.videoWidth === 0 || video.videoHeight === 0) {
      triggerSuccessToast(
        "CÁMARA NO LISTA",
        "Espera a que la cámara esté activa o sube una imagen",
        "No hay imagen disponible para capturar.",
        "IDENTIFICADOR ID",
        "error"
      );
      return;
    }

    // Bloquear doble toque y mostrar spinner inmediatamente mientras se congela el video
    isExtractingCedulaRef.current = true;
    setIsExtractingCedula(true);

    const rw = video.videoWidth;
    const rh = video.videoHeight;

    let sx = 0;
    let sy = 0;
    let sw = rw;
    let sh = rh;

    const viewportEl = idViewportRef.current;
    const guideEl = idGuideBoxRef.current;

    if (viewportEl && guideEl) {
      const vpRect = viewportEl.getBoundingClientRect();
      const gdRect = guideEl.getBoundingClientRect();
      if (vpRect.width > 20 && vpRect.height > 20 && gdRect.width > 20 && gdRect.height > 20) {
        const scale = Math.max(vpRect.width / rw, vpRect.height / rh);
        const dispW = rw * scale;
        const dispH = rh * scale;
        const offsetX = (vpRect.width - dispW) / 2;
        const offsetY = (vpRect.height - dispH) / 2;

        const gx = gdRect.left - vpRect.left;
        const gy = gdRect.top - vpRect.top;
        const gw = gdRect.width;
        const gh = gdRect.height;

        // Margen preciso (7%) alrededor del recuadro para aislar la cédula sin ruido de fondo
        const padX = gw * 0.07;
        const padY = gh * 0.07;

        const candSx = Math.max(0, Math.floor((gx - padX - offsetX) / scale));
        const candSy = Math.max(0, Math.floor((gy - padY - offsetY) / scale));
        const candEx = Math.min(rw, Math.ceil((gx + gw + padX - offsetX) / scale));
        const candEy = Math.min(rh, Math.ceil((gy + gh + padY - offsetY) / scale));
        const candSw = candEx - candSx;
        const candSh = candEy - candSy;
        if (candSw >= 40 && candSh >= 40) {
          sx = candSx;
          sy = candSy;
          sw = candSw;
          sh = candSh;
        }
      }
    }

    // Ceder 1 frame para que el navegador pinte el estado de carga al instante
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const maxOut = 920;
    let outW = sw;
    let outH = sh;
    if (outW > maxOut || outH > maxOut) {
      if (outW >= outH) {
        outH = Math.round((outH * maxOut) / outW);
        outW = maxOut;
      } else {
        outW = Math.round((outW * maxOut) / outH);
        outH = maxOut;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      isExtractingCedulaRef.current = false;
      setIsExtractingCedula(false);
      return;
    }

    // Capturar el cuadro activo primero (evita fotogramas vacíos en Safari/Android) y luego pausar el stream
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
    try {
      video.pause();
    } catch {
      // Ignorar si el navegador no permite pausar el stream
    }

    // Una sola codificación JPEG ligera (~60 KB): rápida de subir y totalmente legible al expandir
    const capturedDataUrl = canvas.toDataURL("image/jpeg", 0.80);
    await processCedulaImage(capturedDataUrl, capturedDataUrl, true);
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (scannerMode === "id") {
      try {
        const { ocrDataUrl, portraitDataUrl } = await scaleImageFileToDataUrls(file);
        await processCedulaImage(ocrDataUrl, portraitDataUrl);
      } catch (err) {
        console.error("Error processing uploaded cedula image:", err);
        triggerSuccessToast(
          "ERROR DE IMAGEN",
          "No se pudo cargar la fotografía de la cédula",
          "Selecciona una imagen válida (JPG, PNG o WEBP).",
          "IDENTIFICADOR ID",
          "error"
        );
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    try {
      const result = await scanQrFromImageFile(file);
      if (result) {
        await handleDetectedCode(result, true);
      } else {
        triggerSuccessToast(
          "ERROR DE ESCANEO",
          "No se detectó un código QR válido en la imagen",
          "Por favor seleccione una imagen nítida que contenga un código QR.",
          "ESCÁNER",
          "error"
        );
      }
    } catch (err) {
      console.error("Error scanning QR image file:", err);
      triggerSuccessToast(
        "ERROR DE ESCANEO",
        "No se pudo procesar la imagen seleccionada",
        "Asegúrese de subir un archivo de imagen válido con un código QR legible.",
        "ESCÁNER",
        "error"
      );
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const resetNuevoForms = () => {
    setCapturedFotoUrl("");
    setIsFromCedulaCapture(false);
    setEvidenciaFotoUrl("");
    setEvidenciaDocumentoUrl("");
    setColabNombre("");
    setColabCedula("");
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
    setNuevoModalError(null);
    setNuevoErrorField(null);
  };

  const handleSaveNuevo = (e: React.FormEvent) => {
    e.preventDefault();
    setNuevoModalError(null);
    setNuevoErrorField(null);

    const currentNombreInput =
      nuevoType === "colaboradores"
        ? colabNombre
        : nuevoType === "contratistas"
        ? contNombre
        : extraNombre;
    const currentCedulaInput =
      nuevoType === "colaboradores"
        ? colabCedula
        : nuevoType === "contratistas"
        ? contCedula
        : extraCedula;

    const activeMatch = findActiveManualMatch(nuevoType, currentNombreInput, currentCedulaInput);
    if (activeMatch) {
      const carriedEgresoFoto = evidenciaFotoUrl || "";
      const carriedEgresoDocumento = evidenciaDocumentoUrl || "";
      const fallbackCapturedFoto = capturedFotoUrl || "";
      const manualSourceLabel = isFromCedulaCapture
        ? "Escáner de Cédula"
        : "Registro Manual (+ Nuevo)";

      resetNuevoForms();
      setShowNuevoModal(false);
      setEvidenciaEgresoFotoUrl(carriedEgresoFoto);
      setEvidenciaEgresoDocumentoUrl(carriedEgresoDocumento);
      setExistingCedulaMatch({
        module: activeMatch.module,
        moduleLabel: activeMatch.moduleLabel,
        record: activeMatch.record,
        capturedFotoUrl: activeMatch.record.fotoUrl || fallbackCapturedFoto,
        extractedNombre:
          activeMatch.record.nombreApellido || currentNombreInput.trim().toUpperCase(),
        extractedCedula:
          activeMatch.record.cedula || currentCedulaInput.trim().toUpperCase(),
        sourceLabel: manualSourceLabel,
      });
      playBeep(true);
      triggerHaptic();
      return;
    }

    const now = Date.now();
    const formattedDate = `${new Date().getDate()}/${new Date().getMonth() + 1}/${new Date().getFullYear()}, ${formatDateTime().split(",")[1].trim()}`;
    
    let result: ScanResult | null = null;

    if (nuevoType === "colaboradores") {
      if (!colabNombre.trim()) {
        setNuevoModalError("El campo Nombre y Apellido no puede estar en blanco.");
        setNuevoErrorField("colabNombre");
        triggerSuccessToast(
          "CAMPO REQUERIDO",
          "Debe ingresar el Nombre y Apellido del colaborador.",
          "ERROR DE VALIDACIÓN",
          "COLABORADORES",
          "error"
        );
        return;
      }
      if (!colabCargo.trim()) {
        setNuevoModalError("El campo Cargo no puede estar en blanco.");
        setNuevoErrorField("colabCargo");
        triggerSuccessToast(
          "CAMPO REQUERIDO",
          "Debe ingresar el Cargo del colaborador.",
          "ERROR DE VALIDACIÓN",
          "COLABORADORES",
          "error"
        );
        return;
      }
      if (!colabDepto.trim()) {
        setNuevoModalError("El campo Departamento no puede estar en blanco.");
        setNuevoErrorField("colabDepto");
        triggerSuccessToast(
          "CAMPO REQUERIDO",
          "Debe ingresar o seleccionar un departamento autorizado.",
          "ERROR DE VALIDACIÓN",
          "COLABORADORES",
          "error"
        );
        return;
      }
      const nombre = colabNombre.trim().toUpperCase();
      const cedula = colabCedula.trim().toUpperCase();
      const cargo = colabCargo.trim().toUpperCase();
      const depto = colabDepto.trim().toUpperCase();

      // Validation for Departamento when database list is populated
      if (departamentos.length > 0) {
        const deptoExists = departamentos.some(d => d.nombre.toUpperCase() === depto.toUpperCase());
        if (!deptoExists) {
          setNuevoModalError(`El departamento "${depto}" no existe en la Base de Datos – Departamentos (Colaboradores). Únicamente puede ingresar departamentos autorizados.`);
          setNuevoErrorField("colabDepto");
          triggerSuccessToast(
            "DEPARTAMENTO NO AUTORIZADO",
            `"${depto}" no está registrado en la Base de Datos – Departamentos (Colaboradores). Debe registrarlo primero en Base de Datos.`,
            "ERROR DE VALIDACIÓN",
            "COLABORADORES",
            "error"
          );
          return;
        }
      }

      // Duplicate check: Same as in ColaboradoresView (por cédula o nombre)
      const isAlreadyActive = colaboradores.some(
        (r) =>
          (r.estatus === "Activo" || r.estatus === "Pernocta") &&
          isSamePerson(
            { nombre, cedula },
            { nombre: r.nombreApellido, cedula: r.cedula },
            { allowOneDigitOcrDiff: isFromCedulaCapture }
          )
      );

      if (isAlreadyActive) {
        setNuevoModalError(`El colaborador "${nombre}" ya se encuentra actualmente registrado como Activo o en Pernocta.`);
        setNuevoErrorField("colabNombre");
        triggerSuccessToast(
          "REGISTRO DUPLICADO",
          `EL COLABORADOR ${nombre} YA SE ENCUENTRA ACTIVO`,
          "No se puede procesar un ingreso si ya existe una sesión abierta.",
          "COLABORADORES",
          "error"
        );
        return;
      }

      onAddRecord("colaboradores", {
        nombreApellido: nombre,
        cedula,
        cargo,
        departamento: depto,
        fechaHora: formattedDate,
        fechaHoraIngreso: formattedDate,
        fechaHoraEgreso: "",
        estatus: "Activo",
        fotoUrl: capturedFotoUrl || "",
        evidenciaFotoUrl: evidenciaFotoUrl || "",
        evidenciaDocumentoUrl: evidenciaDocumentoUrl || "",
        timestamp: now,
      }).catch((err) => console.error("Error saving colaborador record:", err));

      result = {
        id: `nuevo-${now}`,
        timestamp: formattedDate,
        module: "colaboradores",
        moduleLabel: "COLABORADORES",
        actionType: "ingreso",
        title: `INGRESO NUEVO: ${nombre}`,
        details: `${cedula ? `C.I: ${cedula} • ` : ""}${cargo} • ${depto}`,
        extraInfo: isFromCedulaCapture
          ? "Ingreso automático por Escáner de Cédula"
          : "Registro manual procesado (sin base de datos previa)",
        badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
        icon: IdCard,
        success: true,
        message: "Colaborador registrado exitosamente",
      };
    } else if (nuevoType === "contratistas") {
      if (!contNombre.trim()) {
        setNuevoModalError("El campo Nombre y Apellido no puede estar en blanco.");
        setNuevoErrorField("contNombre");
        triggerSuccessToast(
          "CAMPO REQUERIDO",
          "Debe ingresar el Nombre y Apellido del contratista.",
          "ERROR DE VALIDACIÓN",
          "CONTRATISTAS",
          "error"
        );
        return;
      }
      if (!contCedula.trim()) {
        setNuevoModalError("El campo Cédula no puede estar en blanco.");
        setNuevoErrorField("contCedula");
        triggerSuccessToast(
          "CAMPO REQUERIDO",
          "Debe ingresar el número de cédula del contratista.",
          "ERROR DE VALIDACIÓN",
          "CONTRATISTAS",
          "error"
        );
        return;
      }
      const nombre = contNombre.trim().toUpperCase();
      const cedula = contCedula.trim().toUpperCase();
      const empresa = contEmpresa.trim().toUpperCase();
      const observacion =
        contObservacion.trim().toUpperCase() ||
        (isFromCedulaCapture ? "INGRESO POR ESCÁNER DE CÉDULA" : "SIN OBSERVACION");

      if (!empresa) {
        setNuevoModalError("El campo Empresa es obligatorio. Debe ingresar una empresa autorizada.");
        setNuevoErrorField("contEmpresa");
        triggerSuccessToast(
          "CAMPO REQUERIDO",
          "Debe ingresar o seleccionar una empresa autorizada.",
          "ERROR DE VALIDACIÓN",
          "CONTRATISTAS",
          "error"
        );
        return;
      }

      // Validation for Empresa in database when database list is populated
      if (empresas.length > 0) {
        const empresaExists = empresas.some(d => d.nombre.toUpperCase() === empresa);
        if (!empresaExists) {
          setNuevoModalError(`La empresa "${empresa}" no existe en la Base de Datos – Empresas (Contratistas). Solo puede ingresar empresas autorizadas y registradas previamente.`);
          setNuevoErrorField("contEmpresa");
          triggerSuccessToast(
            "EMPRESA NO AUTORIZADA",
            `"${empresa}" no está registrada en la Base de Datos – Empresas (Contratistas). Debe registrarla primero en Base de Datos.`,
            "ERROR DE VALIDACIÓN",
            "CONTRATISTAS",
            "error"
          );
          return;
        }
      }

      // Duplicate check: Same as in ContratistasView (por cédula normalizada o nombre)
      const isAlreadyActive = contratistas.some(
        (r) =>
          (r.estatus === "Activo" || r.estatus === "Pernocta") &&
          isSamePerson(
            { nombre, cedula },
            { nombre: r.nombreApellido, cedula: r.cedula },
            { allowOneDigitOcrDiff: isFromCedulaCapture }
          )
      );

      if (isAlreadyActive) {
        setNuevoModalError(`El contratista "${nombre}" ya se encuentra actualmente registrado con ingreso Activo o Pernocta.`);
        setNuevoErrorField("contNombre");
        triggerSuccessToast(
          "REGISTRO DUPLICADO",
          `EL CONTRATISTA ${nombre} YA SE ENCUENTRA ACTIVO`,
          "Ya existe una sesión abierta para esta persona o cédula.",
          "CONTRATISTAS",
          "error"
        );
        return;
      }

      onAddRecord("contratistas", {
        nombreApellido: nombre,
        cedula,
        empresa,
        observacion,
        fechaHora: formattedDate,
        fechaHoraIngreso: formattedDate,
        fechaHoraEgreso: "",
        estatus: "Activo",
        fotoUrl: capturedFotoUrl || "",
        evidenciaFotoUrl: evidenciaFotoUrl || "",
        evidenciaDocumentoUrl: evidenciaDocumentoUrl || "",
        timestamp: now,
      }).catch((err) => console.error("Error saving contratista record:", err));

      result = {
        id: `nuevo-${now}`,
        timestamp: formattedDate,
        module: "contratistas",
        moduleLabel: "CONTRATISTAS",
        actionType: "ingreso",
        title: `INGRESO CONTRATISTA: ${nombre}`,
        details: `C.I: ${cedula} • Empresa: ${empresa}`,
        extraInfo: isFromCedulaCapture
          ? `Observación: ${observacion}`
          : `Observación: ${observacion} (Registro manual sin base de datos previa)`,
        badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
        icon: Building2,
        success: true,
        message: "Contratista registrado exitosamente",
      };
    } else if (nuevoType === "extras") {
      if (!extraNombre.trim()) {
        setNuevoModalError("El campo Nombre y Apellido no puede estar en blanco.");
        setNuevoErrorField("extraNombre");
        triggerSuccessToast(
          "CAMPO REQUERIDO",
          "Debe ingresar el Nombre y Apellido del personal extra.",
          "ERROR DE VALIDACIÓN",
          "EXTRAS",
          "error"
        );
        return;
      }
      if (!extraCedula.trim()) {
        setNuevoModalError("El campo Cédula no puede estar en blanco.");
        setNuevoErrorField("extraCedula");
        triggerSuccessToast(
          "CAMPO REQUERIDO",
          "Debe ingresar el número de cédula del personal extra.",
          "ERROR DE VALIDACIÓN",
          "EXTRAS",
          "error"
        );
        return;
      }
      if (!extraDependencia.trim()) {
        setNuevoModalError("El campo Dependencia no puede estar en blanco.");
        setNuevoErrorField("extraDependencia");
        triggerSuccessToast(
          "CAMPO REQUERIDO",
          "Debe ingresar o seleccionar una dependencia autorizada.",
          "ERROR DE VALIDACIÓN",
          "EXTRAS",
          "error"
        );
        return;
      }
      const nombre = extraNombre.trim().toUpperCase();
      const cedula = extraCedula.trim().toUpperCase();
      const dependencia = extraDependencia.trim().toUpperCase();
      const observacion =
        extraObservacion.trim().toUpperCase() ||
        (isFromCedulaCapture ? "INGRESO POR ESCÁNER DE CÉDULA" : "SIN OBSERVACION");

      // Validation for Dependencia (matching strictly Dependencias database)
      if (dependencias.length > 0) {
        const depExists = dependencias.some(d => d.nombre.toUpperCase() === dependencia);
        if (!depExists) {
          setNuevoModalError(`La dependencia "${dependencia}" no existe en la Base de Datos - Dependencias (Extras). Solo puede ingresar dependencias autorizadas y registradas previamente.`);
          setNuevoErrorField("extraDependencia");
          triggerSuccessToast(
            "DEPENDENCIA NO AUTORIZADA",
            `"${dependencia}" no está registrada en la Base de Datos - Dependencias (Extras). Debe registrarla primero en Base de Datos - Dependencias (Extras).`,
            "ERROR DE VALIDACIÓN",
            "EXTRAS",
            "error"
          );
          return;
        }
      }

      // Duplicate check: Same as in ExtrasView (por cédula normalizada o nombre)
      const isAlreadyActive = extras.some(
        (r) =>
          (r.estatus === "Activo" || r.estatus === "Pernocta") &&
          isSamePerson(
            { nombre, cedula },
            { nombre: r.nombreApellido, cedula: r.cedula },
            { allowOneDigitOcrDiff: isFromCedulaCapture }
          )
      );

      if (isAlreadyActive) {
        setNuevoModalError(`El personal extra "${nombre}" ya se encuentra actualmente registrado como Activo o en Pernocta.`);
        setNuevoErrorField("extraNombre");
        triggerSuccessToast(
          "REGISTRO DUPLICADO",
          `EL PERSONAL ${nombre} YA SE ENCUENTRA ACTIVO`,
          "Ya existe un ingreso activo para este personal extra.",
          "EXTRAS",
          "error"
        );
        return;
      }

      onAddRecord("extras", {
        nombreApellido: nombre,
        cedula,
        dependencia,
        observacion,
        fechaHora: formattedDate,
        fechaHoraIngreso: formattedDate,
        fechaHoraEgreso: "",
        estatus: "Activo",
        fotoUrl: capturedFotoUrl || "",
        evidenciaFotoUrl: evidenciaFotoUrl || "",
        evidenciaDocumentoUrl: evidenciaDocumentoUrl || "",
        timestamp: now,
      }).catch((err) => console.error("Error saving extra record:", err));

      result = {
        id: `nuevo-${now}`,
        timestamp: formattedDate,
        module: "extras",
        moduleLabel: "EXTRAS",
        actionType: "ingreso",
        title: `EXTRA: ${nombre}`,
        details: `C.I: ${cedula} • Dependencia: ${dependencia}`,
        extraInfo: isFromCedulaCapture
          ? `Observación: ${observacion}`
          : `Observación: ${observacion} (Registro manual sin base de datos previa)`,
        badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
        icon: PlusCircle,
        success: true,
        message: "Personal extra registrado exitosamente",
      };
    }

    if (result) {
      playBeep(true);
      setLastScanResult(result);
      triggerSuccessToast(
        "CARGA EXITOSA",
        result.title,
        `${result.details} • ${result.message}`,
        result.moduleLabel,
        "success"
      );
    }

    resetNuevoForms();
    setShowNuevoModal(false);
  };

  const isHorizontalLayout = isLandscapeViewport;
  const computedIdGuideSize = useMemo(() => {
    if (idViewportSize.width <= 0 || idViewportSize.height <= 0) return null;
    const reservedVert = isHorizontalLayout ? 28 : 38;
    const maxH = Math.max(150, idViewportSize.height - reservedVert);
    const maxW = Math.min(
      idViewportSize.width * 0.94,
      isHorizontalLayout ? 680 : 620
    );
    const cardW = Math.floor(Math.min(maxW, maxH * 1.58));
    const cardH = Math.floor(cardW / 1.58);
    return { width: cardW, height: cardH };
  }, [idViewportSize, isHorizontalLayout]);

  if (!selectedScannerMode) {
    return (
      <div className="min-h-[82vh] flex flex-col items-center justify-center p-4 animate-in fade-in duration-200">
        {/* Global standardized section header */}
        <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
          <div className="flex items-center gap-3 text-black">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <Smartphone className="w-6 h-6 text-black" />
            </div>
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
              ESCÁNER
            </h1>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <Smartphone className="w-6 h-6 text-black" />
            </div>
          </div>
          <p className="text-xs md:text-sm text-black font-bold mt-1">
            Modo
          </p>
        </div>

        <div className="w-full max-w-lg bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col gap-4">
            {/* BOTON 1: CONTROL DE ACCESO */}
            <button
              id="btn-modo-control-acceso"
              type="button"
              onClick={() => {
                setSelectedScannerMode("control_acceso");
                setScannerMode("qr");
              }}
              className="group relative w-full flex items-center gap-4 p-4 sm:p-5 rounded-xl bg-transparent hover:bg-black border border-gray-400/40 hover:border-black transition-all duration-300 text-left cursor-pointer hover:shadow-lg"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-transparent border border-gray-500/30 text-black flex items-center justify-center group-hover:bg-black group-hover:text-white transition-all">
                <CheckCircle2 className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="flex-1">
                <div className="text-base sm:text-lg font-black text-black tracking-wider group-hover:text-white transition-colors uppercase">
                  CONTROL DE ACCESO
                </div>
                <div className="text-xs text-gray-700 font-medium mt-0.5 group-hover:text-gray-400 transition-colors">
                  Trabajando únicamente con el escaneo de Colaboradores, Extras y Contratistas.
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>

            {/* BOTON 2: DISPOSITIVOS */}
            <button
              id="btn-modo-dispositivos"
              type="button"
              onClick={() => {
                setSelectedScannerMode("dispositivos");
                setScannerMode("qr");
              }}
              className="group relative w-full flex items-center gap-4 p-4 sm:p-5 rounded-xl bg-transparent hover:bg-black border border-gray-400/40 hover:border-black transition-all duration-300 text-left cursor-pointer hover:shadow-lg"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-transparent border border-gray-500/30 text-black flex items-center justify-center group-hover:bg-black group-hover:text-white transition-all">
                <Radio className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="flex-1">
                <div className="text-base sm:text-lg font-black text-black tracking-wider group-hover:text-white transition-colors uppercase">
                  DISPOSITIVOS
                </div>
                <div className="text-xs text-gray-700 font-medium mt-0.5 group-hover:text-gray-400 transition-colors">
                  Trabajando únicamente con el escaneo de Candados, Vird Card y Radios.
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>

            {/* BOTON 3: RECORRIDOS */}
            <button
              id="btn-modo-recorridos"
              type="button"
              onClick={() => {
                setSelectedScannerMode("recorridos");
                setScannerMode("qr");
              }}
              className="group relative w-full flex items-center gap-4 p-4 sm:p-5 rounded-xl bg-transparent hover:bg-black border border-gray-400/40 hover:border-black transition-all duration-300 text-left cursor-pointer hover:shadow-lg"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-transparent border border-gray-500/30 text-black flex items-center justify-center group-hover:bg-black group-hover:text-white transition-all">
                <Route className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="flex-1">
                <div className="text-base sm:text-lg font-black text-black tracking-wider group-hover:text-white transition-colors uppercase">
                  RECORRIDOS
                </div>
                <div className="text-xs text-gray-700 font-medium mt-0.5 group-hover:text-gray-400 transition-colors">
                  Permitiendo únicamente que se escanee los QR de inicio de recorridos.
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>

            {/* BOTON 4: HABITACIONES */}
            <button
              id="btn-modo-habitaciones"
              type="button"
              onClick={() => {
                setSelectedScannerMode("habitaciones");
                setScannerMode("qr");
              }}
              className="group relative w-full flex items-center gap-4 p-4 sm:p-5 rounded-xl bg-transparent hover:bg-black border border-gray-400/40 hover:border-black transition-all duration-300 text-left cursor-pointer hover:shadow-lg"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-transparent border border-gray-500/30 text-black flex items-center justify-center group-hover:bg-black group-hover:text-white transition-all">
                <BedDouble className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="flex-1">
                <div className="text-base sm:text-lg font-black text-black tracking-wider group-hover:text-white transition-colors uppercase">
                  HABITACIONES
                </div>
                <div className="text-xs text-gray-700 font-medium mt-0.5 group-hover:text-gray-400 transition-colors">
                  Permitiendo únicamente que se escanee los QR de inicio de habitaciones (1405 a 101).
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`w-full mx-auto animate-in fade-in duration-200 ${
        isHorizontalLayout ? "max-w-5xl space-y-3" : "max-w-4xl space-y-6"
      }`}
    >
      {/* Top Banner Header */}
      <div
        id="header-universal-scanner"
        className="flex flex-col items-center justify-center pt-2 pb-3"
      >
        <div className="flex items-center gap-3 text-black">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Smartphone className="w-6 h-6 text-black" />
          </div>
          <h1
            id="title-universal-scanner"
            className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase text-center"
          >
            ESCÁNER
          </h1>
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
            <Smartphone className="w-6 h-6 text-black" />
          </div>
        </div>

        <p className="text-xs md:text-sm text-black font-bold mt-1">
          {selectedScannerMode === "habitaciones"
            ? "HABITACIONES"
            : selectedScannerMode === "recorridos"
            ? "RECORRIDOS"
            : selectedScannerMode === "dispositivos"
            ? "DISPOSITIVOS"
            : "CONTROL DE ACCESO"}
        </p>

        {/* Botones de acción centrados horizontalmente debajo del título */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          {/* Cédula ID y + Nuevo: Solo deben aparecer si el modo es Control de Acceso */}
          {selectedScannerMode === "control_acceso" && (
            <>
              <button
                type="button"
                id="btn-toggle-scanner-mode"
                disabled={isExtractingCedula}
                onClick={() => setScannerMode((prev) => (prev === "qr" ? "id" : "qr"))}
                className="px-4 py-2.5 text-xs md:text-sm rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold flex items-center gap-2 transition-all cursor-pointer shadow-2xs hover:scale-[1.02] disabled:opacity-50"
                title={
                  scannerMode === "qr"
                    ? "Cambiar a Identificador de Imágenes (Cédulas)"
                    : "Cambiar a Escáner de QR"
                }
              >
                {scannerMode === "qr" ? (
                  <>
                    <IdCard className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>Cédula ID</span>
                  </>
                ) : (
                  <>
                    <QrCode className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>Escáner QR</span>
                  </>
                )}
              </button>

              <button
                type="button"
                id="btn-nuevo-manual"
                onClick={() => {
                  resetNuevoForms();
                  setNuevoType("colaboradores");
                  setShowNuevoModal(true);
                }}
                className="px-4 py-2.5 text-xs md:text-sm rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold flex items-center gap-2 transition-all cursor-pointer shadow-2xs hover:scale-[1.02]"
                title="Registrar ingreso manual sin escanear cédula"
              >
                <Plus className="w-4 h-4 text-yellow-300 shrink-0 stroke-[2.5]" />
                <span>Nuevo</span>
              </button>
            </>
          )}

          {!standaloneMobileOnly && (
            <button
              type="button"
              id="btn-escaner-enlace"
              onClick={() => setIsEnlaceModalOpen(true)}
              className="px-4 py-2.5 text-xs md:text-sm rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] hover:border-cyan-500/60 font-black flex items-center gap-2 transition-all cursor-pointer shadow-2xs hover:scale-[1.02] group"
              title="Obtener enlace directo del escáner para dispositivos móviles"
            >
              <Link2 className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform stroke-[2.5]" />
              <span>Enlace</span>
            </button>
          )}
        </div>
      </div>

      {/* Top bar with back button (same position as Recorridos) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            stopScanner();
            stopIdCamera();
            setSelectedScannerMode(null);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-red-500 stroke-[2.5]" />
          <span>Volver al Menú</span>
        </button>
      </div>

      {/* Main Scanner Section */}
      <div
        className={`bg-[#cbd5e1] border border-gray-400/80 rounded-2xl shadow-xs ${
          isLandscapeViewport ? "p-2 sm:p-3" : "p-3 sm:p-4 md:p-5"
        }`}
      >
        {/* Viewfinder Window */}
        <div
          ref={idViewportRef}
          className={`relative rounded-2xl overflow-hidden bg-black border-2 border-[#1c1d22] shadow-2xl flex flex-col items-center justify-center ${
            isLandscapeViewport
              ? "h-[calc(100vh-110px)] min-h-[270px] max-h-[520px]"
              : "min-h-[370px] md:min-h-[470px]"
          }`}
        >
          {/* HTML5 QR Container (kept in DOM, hidden when in ID mode) */}
          <div
            id="universal-qr-reader-container"
            className={`w-full h-full flex items-center justify-center overflow-hidden ${
              isLandscapeViewport
                ? "min-h-[270px]"
                : "min-h-[370px] md:min-h-[470px]"
            } ${scannerMode === "id" ? "hidden" : ""}`}
          ></div>

          {/* ID Camera Video Feed (visible when in ID mode) */}
          {scannerMode === "id" && (
            <video
              ref={idVideoRef}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover ${
                idCameraError ? "hidden" : ""
              }`}
            />
          )}

          {/* Torch / Flashlight Toggle Button (QR & ID Camera) */}
          {((scannerMode === "qr" && isScanning && !cameraError) ||
            (scannerMode === "id" && idCameraActive && !idCameraError)) && (
            <button
              type="button"
              onClick={handleToggleTorch}
              className={`absolute top-3 right-3 z-20 p-2.5 rounded-xl backdrop-blur-md transition-all cursor-pointer shadow-md flex items-center gap-1.5 text-xs font-bold border ${
                torchOn
                  ? "bg-yellow-400 hover:bg-yellow-300 text-black border-yellow-200 shadow-[0_0_16px_rgba(250,204,21,0.6)]"
                  : "bg-black/65 hover:bg-black text-white border-white/25"
              }`}
              title={torchOn ? "Apagar lámpara" : "Encender lámpara"}
            >
              {torchOn ? (
                <Flashlight className="w-4 h-4 stroke-[2.5]" />
              ) : (
                <FlashlightOff className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">{torchOn ? "Lámpara ON" : "Lámpara"}</span>
            </button>
          )}

          {/* QR Mode Overlay Elements (Enlarged targeting frame without inner overlay bars) */}
          {scannerMode === "qr" && isScanning && !cameraError && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-3 sm:p-4">
              <div
                className={`relative rounded-2xl flex items-center justify-center transition-all ${
                  isLandscapeViewport
                    ? "h-[84%] max-w-[86%] aspect-square"
                    : "w-[86%] max-w-[330px] sm:max-w-[380px] md:max-w-[410px] aspect-square"
                } ${
                  cooldownRemaining > 0
                    ? "border-2 border-emerald-400/70 bg-emerald-950/25 shadow-[0_0_25px_rgba(52,211,153,0.25)]"
                    : "border-2 border-dashed border-white/60"
                }`}
              >
                {/* Corner accents */}
                <div
                  className={`absolute -top-1 -left-1 w-7 h-7 border-t-4 border-l-4 rounded-tl-lg transition-colors ${
                    cooldownRemaining > 0 ? "border-emerald-400" : "border-yellow-400"
                  }`}
                ></div>
                <div
                  className={`absolute -top-1 -right-1 w-7 h-7 border-t-4 border-r-4 rounded-tr-lg transition-colors ${
                    cooldownRemaining > 0 ? "border-emerald-400" : "border-yellow-400"
                  }`}
                ></div>
                <div
                  className={`absolute -bottom-1 -left-1 w-7 h-7 border-b-4 border-l-4 rounded-bl-lg transition-colors ${
                    cooldownRemaining > 0 ? "border-emerald-400" : "border-yellow-400"
                  }`}
                ></div>
                <div
                  className={`absolute -bottom-1 -right-1 w-7 h-7 border-b-4 border-r-4 rounded-br-lg transition-colors ${
                    cooldownRemaining > 0 ? "border-emerald-400" : "border-yellow-400"
                  }`}
                ></div>

                {/* Visual feedback inside targeting guide */}
                {cooldownRemaining > 0 ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-black/85 backdrop-blur-md border border-emerald-400/50 shadow-2xl text-center animate-in fade-in">
                    <div className="w-11 h-11 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-300 font-black text-sm shadow-inner">
                      {(cooldownRemaining / 1000).toFixed(1)}s
                    </div>
                    <span className="text-[11px] font-black text-emerald-300 uppercase tracking-wide">
                      Pausa Preventiva (3s)
                    </span>
                    <span className="text-[10px] text-gray-300 font-medium">
                      Retira o cambia el código QR
                    </span>
                  </div>
                ) : (
                  <div className="absolute left-2 right-2 h-0.5 bg-yellow-400/90 shadow-[0_0_12px_#facc15] animate-pulse"></div>
                )}
              </div>
            </div>
          )}

          {/* ID Mode Overlay Elements (Enlarged Cédula de Identidad outer boundary) */}
          {scannerMode === "id" && idCameraActive && !idCameraError && (
            <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-2.5 sm:p-4">
              <div
                ref={idGuideBoxRef}
                style={
                  computedIdGuideSize
                    ? {
                        width: `${computedIdGuideSize.width}px`,
                        height: `${computedIdGuideSize.height}px`,
                      }
                    : undefined
                }
                className={`relative rounded-2xl border-2 border-dashed border-cyan-300/85 bg-transparent shadow-[0_0_24px_rgba(34,211,238,0.16)] ${
                  computedIdGuideSize ? "" : "w-[94%] max-w-[620px] aspect-[1.58/1]"
                }`}
              >
                {/* Corner brackets */}
                <div className="absolute -top-1 -left-1 w-7 h-7 border-t-4 border-l-4 border-cyan-400 rounded-tl-lg"></div>
                <div className="absolute -top-1 -right-1 w-7 h-7 border-t-4 border-r-4 border-cyan-400 rounded-tr-lg"></div>
                <div className="absolute -bottom-1 -left-1 w-7 h-7 border-b-4 border-l-4 border-cyan-400 rounded-bl-lg"></div>
                <div className="absolute -bottom-1 -right-1 w-7 h-7 border-b-4 border-r-4 border-cyan-400 rounded-br-lg"></div>

                {/* Subtle bottom focus tip */}
                <div className="absolute -bottom-6 inset-x-0 flex justify-center">
                  <span className="px-2.5 py-0.5 rounded-full bg-black/75 text-[10px] font-semibold text-gray-200 border border-white/15 whitespace-nowrap">
                    Encuadra toda la cédula nítida (~15 cm)
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Processing OCR Overlay */}
          {isExtractingCedula && (
            <div className="absolute inset-0 z-40 bg-black/85 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <Loader2 className="w-9 h-9 text-cyan-400 animate-spin" />
              <div className="space-y-1">
                <p className="text-sm font-black text-white uppercase tracking-wide">
                  Transcribiendo Cédula...
                </p>
                <p className="text-xs text-gray-300">
                  Escaneando cédula completa, nombre y número de cédula
                </p>
              </div>
            </div>
          )}

          {/* Camera Error Message */}
          {((scannerMode === "qr" && cameraError) || (scannerMode === "id" && idCameraError)) && (
            <div className="p-6 text-center max-w-md z-10">
              <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto mb-3" />
              <p className="text-sm font-semibold text-white mb-4">
                {scannerMode === "qr" ? cameraError : idCameraError}
              </p>
              <button
                type="button"
                onClick={() => (scannerMode === "qr" ? startScanner() : startIdCamera())}
                className="px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold border border-white/20 inline-flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <RefreshCw className="w-4 h-4 text-yellow-300" />
                <span>Reintentar Iniciar Cámara</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Capture Action Button (Outside and centered below the scanner card in Cédula ID mode) */}
      {scannerMode === "id" && (
        <div className="flex items-center justify-center">
          <button
            type="button"
            id="btn-capturar-cedula"
            onClick={handleCaptureCedulaFromVideo}
            disabled={isExtractingCedula || !idCameraActive || Boolean(idCameraError)}
            className="px-6 py-3 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-black text-xs md:text-sm flex items-center gap-2.5 shadow-xl cursor-pointer transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-50"
          >
            <Camera className="w-4 h-4 text-yellow-300 stroke-[2.5]" />
            <span>Capturar Cédula</span>
          </button>
        </div>
      )}

      {/* Prominent Last Scan Feedback Banner */}
      {lastScanResult && (
        <div
          className={`border rounded-2xl p-5 md:p-6 shadow-md transition-all animate-in fade-in slide-in-from-top-2 duration-300 ${
            lastScanResult.success
              ? "bg-[#181a20] border-[#2d3240] text-white"
              : "bg-[#251b1b] border-red-800/60 text-white"
          }`}
        >
          <div className="flex items-center gap-2 pb-3 mb-4 border-b border-[#2d3240]">
            <History className="w-4 h-4 text-yellow-300" />
            <h3 className="text-xs md:text-sm font-bold text-white uppercase tracking-wider">
              Historial de Escaneos Recientes
            </h3>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`p-3 rounded-2xl shrink-0 border ${
                  lastScanResult.success
                    ? "bg-[#242834] border-[#363b4d]"
                    : "bg-red-950/80 border-red-800/50"
                }`}
              >
                <lastScanResult.icon className="w-6 h-6 text-yellow-300" />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  {lastScanResult.success ? (
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black tracking-wider uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      PROCESO EXITOSO
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black tracking-wider uppercase bg-red-500/20 text-red-300 border border-red-500/40 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 text-red-400" />
                      ERROR DE PROCESO
                    </span>
                  )}
                  <span className="text-[11px] font-bold text-gray-400">
                    {lastScanResult.timestamp}
                  </span>
                </div>

                <h3 className="text-base md:text-lg font-black tracking-wide text-white">
                  {lastScanResult.title}
                </h3>
                <p className="text-xs md:text-sm text-gray-300 font-medium">
                  {lastScanResult.details}
                </p>
                {lastScanResult.extraInfo && (
                  <p className="text-[11px] text-gray-400 mt-1">
                    {lastScanResult.extraInfo}
                  </p>
                )}
              </div>
            </div>

            {/* Quick Action Button: Navigate to that module */}
            {!standaloneMobileOnly && lastScanResult.success && (
              <button
                type="button"
                onClick={() => onNavigateToModule(lastScanResult.module)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#282c38] hover:bg-[#343a4a] text-white border border-[#3e4559] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs shrink-0"
              >
                <span>Ver en {lastScanResult.moduleLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 text-yellow-300" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Modal "+ Nuevo" para Ingreso Manual (Colaboradores, Contratistas, Extras) */}
      {showNuevoModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-gray-100 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 shadow-2xl space-y-4 text-black border border-gray-300 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-300 pb-3">
              <div className="flex items-center gap-2.5">
                <div>
                  <h3 className="text-sm font-bold text-black uppercase tracking-wide">
                    REGISTRO GENERAL
                  </h3>
                </div>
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
                  onClick={() => setNuevoType("colaboradores")}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    nuevoType === "colaboradores"
                      ? "bg-[#1c1d22] text-white shadow-xs"
                      : "text-gray-700 hover:bg-gray-300"
                  }`}
                >
                  <IdCard
                    className={`w-4 h-4 ${
                      nuevoType === "colaboradores" ? "text-yellow-300" : "text-gray-600"
                    }`}
                  />
                  <span className="truncate">Colaboradores</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNuevoType("contratistas")}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    nuevoType === "contratistas"
                      ? "bg-[#1c1d22] text-white shadow-xs"
                      : "text-gray-700 hover:bg-gray-300"
                  }`}
                >
                  <Building2
                    className={`w-4 h-4 ${
                      nuevoType === "contratistas" ? "text-yellow-300" : "text-gray-600"
                    }`}
                  />
                  <span className="truncate">Contratistas</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNuevoType("extras")}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    nuevoType === "extras"
                      ? "bg-[#1c1d22] text-white shadow-xs"
                      : "text-gray-700 hover:bg-gray-300"
                  }`}
                >
                  <PlusCircle
                    className={`w-4 h-4 ${
                      nuevoType === "extras" ? "text-yellow-300" : "text-gray-600"
                    }`}
                  />
                  <span className="truncate">Extras</span>
                </button>
              </div>
            </div>

            {/* Error Banner inside Nuevo Modal */}
            {nuevoModalError && (
              <div className="bg-red-50 border border-red-400 text-red-800 px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 text-xs font-semibold animate-in fade-in">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{nuevoModalError}</div>
                <button
                  type="button"
                  onClick={() => {
                    setNuevoModalError(null);
                    setNuevoErrorField(null);
                  }}
                  className="text-red-700 hover:text-red-900 cursor-pointer p-0.5"
                  title="Cerrar alerta"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Preview de Cédula Capturada (Foto, Nombre, Cédula) */}
            {isFromCedulaCapture && (
              <div className="flex items-center gap-3.5 p-3 rounded-xl bg-gray-200 border border-gray-300 shadow-inner">
                {capturedFotoUrl ? (
                  <img
                    src={capturedFotoUrl}
                    alt="Cédula de identidad escaneada"
                    className="w-24 h-16 rounded-xl object-contain bg-white border-2 border-cyan-500 shrink-0 shadow-xs"
                  />
                ) : (
                  <div className="w-24 h-16 rounded-xl bg-gray-300 border border-gray-400 flex items-center justify-center shrink-0">
                    <User className="w-6 h-6 text-gray-600" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <span className="inline-block text-[10px] font-black uppercase tracking-wider text-cyan-800 bg-cyan-100 border border-cyan-300 px-2 py-0.5 rounded mb-1">
                    Cédula transcrita automáticamente
                  </span>
                  <p className="text-xs font-black text-black uppercase truncate">
                    {colabNombre || contNombre || extraNombre || "SIN NOMBRE"}
                  </p>
                  <p className="text-[11px] font-mono font-bold text-gray-700">
                    C.I: {colabCedula || contCedula || extraCedula || "N/A"}
                  </p>
                </div>
              </div>
            )}

            {/* Formulario Dinámico */}
            <form onSubmit={handleSaveNuevo} autoComplete="off" className="space-y-3.5 pt-1">
              {/* Form Colaboradores */}
              {nuevoType === "colaboradores" && (
                <div className="space-y-3">
                  {!(isFromCedulaCapture && colabNombre.trim() && colabCedula.trim()) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        Nombre y Apellido
                      </label>
                      <input
                        type="text"
                        required={!activeManualMatch}
                        autoComplete="off"
                        spellCheck={false}
                        list="scanner-colab-nombres-list"
                        value={colabNombre}
                        onChange={(e) => {
                          handleColabNombreChange(e.target.value.toUpperCase());
                          if (nuevoErrorField === "colabNombre") {
                            setNuevoErrorField(null);
                            setNuevoModalError(null);
                          }
                        }}
                        placeholder="Ej: Jhon Cardenas"
                        className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                          nuevoErrorField === "colabNombre"
                            ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                            : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                        }`}
                      />
                      <datalist id="scanner-colab-nombres-list">
                        {dirColaboradores.map((item) => (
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
                        value={colabCedula}
                        onChange={(e) => setColabCedula(e.target.value.toUpperCase())}
                        placeholder="Ej: 13.420.288"
                        className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
                      />
                    </div>
                  </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        Cargo
                      </label>
                      <input
                        type="text"
                        required={!activeManualMatch}
                        autoComplete="off"
                        spellCheck={false}
                        value={colabCargo}
                        onChange={(e) => {
                          setColabCargo(e.target.value.toUpperCase());
                          if (nuevoErrorField === "colabCargo") {
                            setNuevoErrorField(null);
                            setNuevoModalError(null);
                          }
                        }}
                        placeholder="Ej: Coordinador de seguridad"
                        className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                          nuevoErrorField === "colabCargo"
                            ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                            : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                        }`}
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
                              if (nuevoErrorField === "colabDepto") {
                                setNuevoErrorField(null);
                                setNuevoModalError(null);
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
                        list="scanner-colab-deptos-list"
                        value={colabDepto}
                        onChange={(e) => {
                          setColabDepto(e.target.value.toUpperCase());
                          if (nuevoErrorField === "colabDepto") {
                            setNuevoErrorField(null);
                            setNuevoModalError(null);
                          }
                        }}
                        placeholder="Ej: SEGURIDAD Y PREVENCION"
                        className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                          nuevoErrorField === "colabDepto"
                            ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                            : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                        }`}
                      />
                      <datalist id="scanner-colab-deptos-list">
                        {departamentos.map((item) => (
                          <option key={item.id} value={item.nombre} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                </div>
              )}

              {/* Form Contratistas */}
              {nuevoType === "contratistas" && (
                <div className="space-y-3">
                  {!(isFromCedulaCapture && contNombre.trim() && contCedula.trim()) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        Nombre y Apellido
                      </label>
                      <input
                        type="text"
                        required={!activeManualMatch}
                        autoComplete="off"
                        spellCheck={false}
                        list="scanner-cont-nombres-list"
                        value={contNombre}
                        onChange={(e) => {
                          handleContNombreChange(e.target.value.toUpperCase());
                          if (nuevoErrorField === "contNombre") {
                            setNuevoErrorField(null);
                            setNuevoModalError(null);
                          }
                        }}
                        placeholder="Ej: Pedro Perez"
                        className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                          nuevoErrorField === "contNombre"
                            ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                            : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                        }`}
                      />
                      <datalist id="scanner-cont-nombres-list">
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
                        required={!activeManualMatch}
                        autoComplete="off"
                        spellCheck={false}
                        value={contCedula}
                        onChange={(e) => {
                          setContCedula(e.target.value.toUpperCase());
                          if (nuevoErrorField === "contCedula") {
                            setNuevoErrorField(null);
                            setNuevoModalError(null);
                          }
                        }}
                        placeholder="Ej: 12.345.678"
                        className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                          nuevoErrorField === "contCedula"
                            ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                            : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                        }`}
                      />
                    </div>
                  </div>
                  )}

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
                            if (nuevoErrorField === "contEmpresa") {
                              setNuevoErrorField(null);
                              setNuevoModalError(null);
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
                      list="scanner-cont-empresas-list"
                      value={contEmpresa}
                      onChange={(e) => {
                        setContEmpresa(e.target.value.toUpperCase());
                        if (nuevoErrorField === "contEmpresa") {
                          setNuevoErrorField(null);
                          setNuevoModalError(null);
                        }
                      }}
                      placeholder="Ej: Electricos del Centro C.A."
                      className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                        nuevoErrorField === "contEmpresa"
                          ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                          : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      }`}
                    />
                    <datalist id="scanner-cont-empresas-list">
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
                      placeholder="Ej: Mantenimiento en area B"
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
                    />
                  </div>
                </div>
              )}

              {/* Form Extras */}
              {nuevoType === "extras" && (
                <div className="space-y-3">
                  {!(isFromCedulaCapture && extraNombre.trim() && extraCedula.trim()) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        Nombre y Apellido
                      </label>
                      <input
                        type="text"
                        required={!activeManualMatch}
                        autoComplete="off"
                        spellCheck={false}
                        list="scanner-extra-nombres-list"
                        value={extraNombre}
                        onChange={(e) => {
                          handleExtraNombreChange(e.target.value.toUpperCase());
                          if (nuevoErrorField === "extraNombre") {
                            setNuevoErrorField(null);
                            setNuevoModalError(null);
                          }
                        }}
                        placeholder="Ej: Carlos Mendez"
                        className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                          nuevoErrorField === "extraNombre"
                            ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                            : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                        }`}
                      />
                      <datalist id="scanner-extra-nombres-list">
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
                        required={!activeManualMatch}
                        autoComplete="off"
                        spellCheck={false}
                        value={extraCedula}
                        onChange={(e) => {
                          setExtraCedula(e.target.value.toUpperCase());
                          if (nuevoErrorField === "extraCedula") {
                            setNuevoErrorField(null);
                            setNuevoModalError(null);
                          }
                        }}
                        placeholder="Ej: 18.990.123"
                        className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                          nuevoErrorField === "extraCedula"
                            ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                            : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                        }`}
                      />
                    </div>
                  </div>
                  )}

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
                            if (nuevoErrorField === "extraDependencia") {
                              setNuevoErrorField(null);
                              setNuevoModalError(null);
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
                      list="scanner-extra-dependencias-list"
                      value={extraDependencia}
                      onChange={(e) => {
                        setExtraDependencia(e.target.value.toUpperCase());
                        if (nuevoErrorField === "extraDependencia") {
                          setNuevoErrorField(null);
                          setNuevoModalError(null);
                        }
                      }}
                      placeholder="Ej: Planta de alimentos"
                      className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none uppercase placeholder-slate-500 ${
                        nuevoErrorField === "extraDependencia"
                          ? "border-red-500 ring-2 ring-red-400/40 focus:border-red-600 focus:ring-red-500"
                          : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"
                      }`}
                    />
                    <datalist id="scanner-extra-dependencias-list">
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
                      className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 uppercase placeholder-slate-500"
                    />
                  </div>
                </div>
              )}

              {/* Casillas de Evidencia: Fotografía y Fotografía de Documento */}
              <div className="pt-2 border-t border-gray-300/80 space-y-2">
                <label className="text-xs md:text-sm font-bold text-black block">
                  Evidencia <span className="text-[11px] font-semibold text-gray-600">(Opcional)</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {/* Casilla 1: Tomar Foto (estilo Recorridos) */}
                  <div className="flex flex-col space-y-1.5">
                    {evidenciaFotoUrl ? (
                      <div className="relative h-28 rounded-xl overflow-hidden border-2 border-gray-400 bg-black group">
                        <img
                          src={evidenciaFotoUrl}
                          alt="Foto de evidencia"
                          onClick={() =>
                            setEvidenciaPreview({
                              name: colabNombre || contNombre || extraNombre || "NUEVO REGISTRO",
                              fotoUrl: evidenciaFotoUrl,
                              documentoUrl: evidenciaDocumentoUrl || undefined,
                              initialTab: "foto",
                            })
                          }
                          className="w-full h-full object-cover cursor-pointer"
                        />
                        <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-amber-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded border border-amber-400/40 pointer-events-none">
                          Foto
                        </span>
                        <button
                          type="button"
                          onClick={() => setEvidenciaFotoUrl("")}
                          className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/80 hover:bg-red-600 text-white border border-white/20 cursor-pointer transition-colors"
                          title="Eliminar foto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsEvidenciaCameraOpen(true)}
                        className="h-28 rounded-xl border-2 border-dashed border-gray-400 hover:border-gray-700 bg-gray-200 hover:bg-gray-300/80 flex flex-col items-center justify-center gap-1.5 p-2 text-center cursor-pointer transition-all"
                      >
                        <div className="w-9 h-9 rounded-xl bg-[#1c1d22] flex items-center justify-center shadow-xs">
                          <Camera className="w-4 h-4 text-amber-400" />
                        </div>
                        <span className="text-[11px] font-black text-gray-900 leading-tight uppercase">
                          Tomar Foto
                        </span>
                        <span className="text-[10px] font-semibold text-gray-600 leading-none">
                          Cámara estándar
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Casilla 2: Tomar Foto de Documento (Cámara estándar) */}
                  <div className="flex flex-col space-y-1.5">
                    {evidenciaDocumentoUrl ? (
                      <div className="relative h-28 rounded-xl overflow-hidden border-2 border-cyan-600 bg-black group">
                        <img
                          src={evidenciaDocumentoUrl}
                          alt="Fotografía de documento"
                          onClick={() =>
                            setEvidenciaPreview({
                              name: colabNombre || contNombre || extraNombre || "NUEVO REGISTRO",
                              fotoUrl: evidenciaFotoUrl || undefined,
                              documentoUrl: evidenciaDocumentoUrl,
                              initialTab: "documento",
                            })
                          }
                          className="w-full h-full object-cover cursor-pointer"
                        />
                        <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-cyan-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded border border-cyan-400/50 pointer-events-none">
                          Documento
                        </span>
                        <button
                          type="button"
                          onClick={() => setEvidenciaDocumentoUrl("")}
                          className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/80 hover:bg-red-600 text-white border border-white/20 cursor-pointer transition-colors"
                          title="Eliminar fotografía de documento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsDocCameraOpen(true)}
                        className="h-28 rounded-xl border-2 border-dashed border-cyan-600/70 hover:border-cyan-700 bg-cyan-50/70 hover:bg-cyan-100/80 flex flex-col items-center justify-center gap-1.5 p-2 text-center cursor-pointer transition-all"
                      >
                        <div className="w-9 h-9 rounded-xl bg-[#1c1d22] flex items-center justify-center shadow-xs">
                          <Camera className="w-4 h-4 text-cyan-400" />
                        </div>
                        <span className="text-[11px] font-black text-gray-900 leading-tight uppercase">
                          Foto Documento
                        </span>
                        <span className="text-[10px] font-semibold text-cyan-800 leading-none">
                          Cámara estándar
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Botones de acción */}
              <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-300">
                <button
                  type="button"
                  onClick={() => {
                    setShowNuevoModal(false);
                    resetNuevoForms();
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm"
                >
                  <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                  <span>Cancelar</span>
                </button>
                {(() => {
                  const isNuevoFormValid =
                    Boolean(activeManualMatch) ||
                    (nuevoType === "colaboradores"
                      ? Boolean(colabNombre.trim() && colabCargo.trim() && colabDepto.trim())
                      : nuevoType === "contratistas"
                      ? Boolean(contNombre.trim() && contCedula.trim() && contEmpresa.trim())
                      : Boolean(extraNombre.trim() && extraCedula.trim() && extraDependencia.trim()));

                  return (
                    <button
                      type="submit"
                      disabled={!isNuevoFormValid}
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

      {/* Modal Cámara de Evidencia (estilo Recorridos) */}
      <RecorridosCameraModal
        isOpen={isEvidenciaCameraOpen}
        onClose={() => setIsEvidenciaCameraOpen(false)}
        onCapture={(dataUrl) => setEvidenciaFotoUrl(dataUrl)}
        title="Tomar Foto de Evidencia"
      />

      {/* Modal Cámara para Fotografía de Documento */}
      <RecorridosCameraModal
        isOpen={isDocCameraOpen}
        onClose={() => setIsDocCameraOpen(false)}
        onCapture={(dataUrl) => setEvidenciaDocumentoUrl(dataUrl)}
        title="Tomar Foto de Documento"
      />

      {/* Modal Cámara de Evidencia de Egreso */}
      <RecorridosCameraModal
        isOpen={isEgresoFotoCameraOpen}
        onClose={() => setIsEgresoFotoCameraOpen(false)}
        onCapture={(dataUrl) => setEvidenciaEgresoFotoUrl(dataUrl)}
        title="Tomar Foto de Evidencia (Egreso)"
      />

      {/* Modal Cámara para Fotografía de Documento de Egreso */}
      <RecorridosCameraModal
        isOpen={isEgresoDocCameraOpen}
        onClose={() => setIsEgresoDocCameraOpen(false)}
        onCapture={(dataUrl) => setEvidenciaEgresoDocumentoUrl(dataUrl)}
        title="Tomar Foto de Documento (Egreso)"
      />

      {/* Vista ampliada de Evidencia antes de guardar */}
      <EvidenciaPreviewModal
        target={evidenciaPreview}
        onClose={() => setEvidenciaPreview(null)}
      />

      {/* Modal de Cédula Ya Registrada en Historial -> Permitir Dar Egreso */}
      {existingCedulaMatch && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-gray-100 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 shadow-2xl space-y-4 text-black border border-gray-300 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center gap-2.5 border-b border-gray-300 pb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/50 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="text-sm font-black text-black uppercase tracking-wide">
                  YA EXISTE EN REGISTRO DE HISTORIAL
                </h3>
                <p className="text-[11px] font-semibold text-gray-600">
                  Esta persona tiene un ingreso activo en {existingCedulaMatch.moduleLabel}
                </p>
              </div>
            </div>

            {/* Datos del registro existente */}
            <div className="bg-gray-200 border border-gray-300 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center gap-3.5">
                {(existingCedulaMatch.record.fotoUrl || existingCedulaMatch.capturedFotoUrl) ? (
                  <img
                    src={existingCedulaMatch.record.fotoUrl || existingCedulaMatch.capturedFotoUrl}
                    alt="Cédula registrada"
                    className="w-24 h-16 rounded-xl object-contain bg-white border-2 border-amber-500 shrink-0 shadow-xs"
                  />
                ) : (
                  <div className="w-24 h-16 rounded-xl bg-gray-300 border border-gray-400 flex items-center justify-center shrink-0">
                    <User className="w-6 h-6 text-gray-600" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <span className="inline-block px-2.5 py-1 rounded bg-[#1c1d22] text-yellow-300 text-[10px] font-black tracking-wider uppercase">
                    {existingCedulaMatch.moduleLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2.5 border-t border-gray-300 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-gray-600 uppercase block">
                    Nombre y Apellido
                  </span>
                  <span className="font-black text-black">
                    {existingCedulaMatch.record.nombreApellido || existingCedulaMatch.extractedNombre || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-gray-600 uppercase block">
                    Cédula de Identidad
                  </span>
                  <span className="font-bold text-black font-mono">
                    {existingCedulaMatch.record.cedula || existingCedulaMatch.extractedCedula || "N/A"}
                  </span>
                </div>
                {existingCedulaMatch.module === "colaboradores" && (
                  <>
                    <div>
                      <span className="text-[10px] font-bold text-gray-600 uppercase block">Cargo</span>
                      <span className="font-bold text-black">
                        {(existingCedulaMatch.record as ColaboradorRecord).cargo || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-gray-600 uppercase block">Departamento</span>
                      <span className="font-bold text-black">
                        {(existingCedulaMatch.record as ColaboradorRecord).departamento || "—"}
                      </span>
                    </div>
                  </>
                )}
                {existingCedulaMatch.module === "contratistas" && (
                  <div>
                    <span className="text-[10px] font-bold text-gray-600 uppercase block">Empresa</span>
                    <span className="font-bold text-black">
                      {(existingCedulaMatch.record as ContratistaRecord).empresa || "—"}
                    </span>
                  </div>
                )}
                {existingCedulaMatch.module === "extras" && (
                  <div>
                    <span className="text-[10px] font-bold text-gray-600 uppercase block">Dependencia</span>
                    <span className="font-bold text-black">
                      {(existingCedulaMatch.record as ExtraRecord).dependencia || "—"}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-[10px] font-bold text-gray-600 uppercase block">Ingreso Registrado</span>
                  <span className="font-bold text-black">
                    {existingCedulaMatch.record.fechaHoraIngreso || existingCedulaMatch.record.fechaHora || "—"}
                  </span>
                </div>

                {(existingCedulaMatch.record.evidenciaFotoUrl ||
                  existingCedulaMatch.record.evidenciaDocumentoUrl) && (
                  <div className="pt-2 border-t border-gray-300 space-y-1.5">
                    <span className="text-[10px] font-bold text-gray-600 uppercase block">
                      Evidencia de Ingreso
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {existingCedulaMatch.record.evidenciaFotoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setEvidenciaPreview({
                              name:
                                existingCedulaMatch.record.nombreApellido ||
                                existingCedulaMatch.extractedNombre ||
                                "REGISTRO",
                              fotoUrl: existingCedulaMatch.record.evidenciaFotoUrl,
                              documentoUrl: existingCedulaMatch.record.evidenciaDocumentoUrl || undefined,
                              initialTab: "foto",
                            })
                          }
                          className="relative h-28 rounded-xl overflow-hidden border-2 border-gray-400 bg-black cursor-pointer group"
                          title="Ver fotografía de evidencia de ingreso"
                        >
                          <img
                            src={existingCedulaMatch.record.evidenciaFotoUrl}
                            alt="Fotografía de evidencia de ingreso"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-amber-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded border border-amber-400/40 pointer-events-none">
                            Foto
                          </span>
                        </button>
                      )}
                      {existingCedulaMatch.record.evidenciaDocumentoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setEvidenciaPreview({
                              name:
                                existingCedulaMatch.record.nombreApellido ||
                                existingCedulaMatch.extractedNombre ||
                                "REGISTRO",
                              fotoUrl: existingCedulaMatch.record.evidenciaFotoUrl || undefined,
                              documentoUrl: existingCedulaMatch.record.evidenciaDocumentoUrl,
                              initialTab: "documento",
                            })
                          }
                          className="relative h-28 rounded-xl overflow-hidden border-2 border-cyan-600 bg-black cursor-pointer group"
                          title="Ver fotografía de documento de ingreso"
                        >
                          <img
                            src={existingCedulaMatch.record.evidenciaDocumentoUrl}
                            alt="Fotografía de documento de ingreso"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-cyan-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded border border-cyan-400/50 pointer-events-none">
                            Documento
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Casillas de Evidencia de Egreso (2 fotos opcionales al salir) */}
                <div className="pt-2 border-t border-gray-300 space-y-1.5">
                  <span className="text-[10px] font-bold text-gray-600 uppercase block">
                    Evidencia de Egreso <span className="font-semibold text-gray-500">(Opcional)</span>
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {/* Casilla 1: Tomar Foto (Egreso) */}
                    <div>
                      {evidenciaEgresoFotoUrl ? (
                        <div className="relative h-28 rounded-xl overflow-hidden border-2 border-gray-400 bg-black group">
                          <img
                            src={evidenciaEgresoFotoUrl}
                            alt="Foto de evidencia de egreso"
                            onClick={() =>
                              setEvidenciaPreview({
                                name:
                                  existingCedulaMatch.record.nombreApellido ||
                                  existingCedulaMatch.extractedNombre ||
                                  "EGRESO",
                                fotoUrl: evidenciaEgresoFotoUrl,
                                documentoUrl: evidenciaEgresoDocumentoUrl || undefined,
                                initialTab: "foto",
                              })
                            }
                            className="w-full h-full object-cover cursor-pointer"
                          />
                          <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-amber-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded border border-amber-400/40 pointer-events-none">
                            Foto
                          </span>
                          <button
                            type="button"
                            onClick={() => setEvidenciaEgresoFotoUrl("")}
                            className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/80 hover:bg-red-600 text-white border border-white/20 cursor-pointer transition-colors"
                            title="Eliminar foto de egreso"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsEgresoFotoCameraOpen(true)}
                          className="w-full h-28 rounded-xl border-2 border-dashed border-gray-400 hover:border-gray-700 bg-gray-100 hover:bg-gray-300/70 flex flex-col items-center justify-center gap-1.5 p-2 text-center cursor-pointer transition-all"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#1c1d22] flex items-center justify-center shadow-xs">
                            <Camera className="w-4 h-4 text-amber-400" />
                          </div>
                          <span className="text-[11px] font-black text-gray-900 leading-tight uppercase">
                            Tomar Foto
                          </span>
                          <span className="text-[10px] font-semibold text-gray-600 leading-none">
                            Cámara estándar
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Casilla 2: Foto Documento (Egreso) */}
                    <div>
                      {evidenciaEgresoDocumentoUrl ? (
                        <div className="relative h-28 rounded-xl overflow-hidden border-2 border-cyan-600 bg-black group">
                          <img
                            src={evidenciaEgresoDocumentoUrl}
                            alt="Fotografía de documento de egreso"
                            onClick={() =>
                              setEvidenciaPreview({
                                name:
                                  existingCedulaMatch.record.nombreApellido ||
                                  existingCedulaMatch.extractedNombre ||
                                  "EGRESO",
                                fotoUrl: evidenciaEgresoFotoUrl || undefined,
                                documentoUrl: evidenciaEgresoDocumentoUrl,
                                initialTab: "documento",
                              })
                            }
                            className="w-full h-full object-cover cursor-pointer"
                          />
                          <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-cyan-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded border border-cyan-400/50 pointer-events-none">
                            Documento
                          </span>
                          <button
                            type="button"
                            onClick={() => setEvidenciaEgresoDocumentoUrl("")}
                            className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/80 hover:bg-red-600 text-white border border-white/20 cursor-pointer transition-colors"
                            title="Eliminar fotografía de documento de egreso"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsEgresoDocCameraOpen(true)}
                          className="w-full h-28 rounded-xl border-2 border-dashed border-cyan-600/70 hover:border-cyan-700 bg-cyan-50/70 hover:bg-cyan-100/80 flex flex-col items-center justify-center gap-1.5 p-2 text-center cursor-pointer transition-all"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#1c1d22] flex items-center justify-center shadow-xs">
                            <Camera className="w-4 h-4 text-cyan-400" />
                          </div>
                          <span className="text-[11px] font-black text-gray-900 leading-tight uppercase">
                            Foto Documento
                          </span>
                          <span className="text-[10px] font-semibold text-cyan-800 leading-none">
                            Cámara estándar
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Botones de acción */}
            <div className="flex justify-end gap-2.5 pt-2 border-t border-gray-300">
              <button
                type="button"
                disabled={isProcessingEgreso}
                onClick={() => {
                  lastScannedCodeRef.current = "";
                  cooldownUntilRef.current = 0;
                  setEvidenciaEgresoFotoUrl("");
                  setEvidenciaEgresoDocumentoUrl("");
                  setExistingCedulaMatch(null);
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-50"
              >
                <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                <span>Cerrar</span>
              </button>
              <button
                type="button"
                disabled={isProcessingEgreso}
                onClick={handleConfirmEgresoCedula}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-50"
              >
                {isProcessingEgreso ? (
                  <Loader2 className="w-4 h-4 animate-spin text-green-500" />
                ) : (
                  <LogOut className="w-4 h-4 text-green-500 stroke-[2.5]" />
                )}
                <span>Dar Egreso</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Ingreso Pre-Registrado (QR o Cédula en Base de Datos) - Solo lectura + 2 Fotos de Evidencia */}
      {pendingDbIngreso && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-gray-100 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 shadow-2xl space-y-4 text-black border border-gray-300 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between gap-2.5 border-b border-gray-300 pb-3">
              <div>
                <h3 className="text-sm font-black text-black uppercase tracking-wide">
                  REGISTRO GENERAL • {pendingDbIngreso.moduleLabel}
                </h3>
                <p className="text-[11px] font-semibold text-gray-600">
                  Ficha registrada en Base de Datos (sin edición)
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1c1d22] text-yellow-300 text-[10px] font-black tracking-wider uppercase shrink-0">
                {pendingDbIngreso.module === "colaboradores" ? (
                  <IdCard className="w-3.5 h-3.5" />
                ) : pendingDbIngreso.module === "contratistas" ? (
                  <Building2 className="w-3.5 h-3.5" />
                ) : (
                  <PlusCircle className="w-3.5 h-3.5" />
                )}
                <span>{pendingDbIngreso.categoriaLabel}</span>
              </span>
            </div>

            {/* Datos de solo lectura de Base de Datos */}
            <div className="bg-gray-200 border border-gray-300 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center gap-3.5">
                {pendingDbIngreso.fotoUrl ? (
                  <img
                    src={pendingDbIngreso.fotoUrl}
                    alt={pendingDbIngreso.nombreApellido}
                    className="w-24 h-20 rounded-xl object-contain bg-white border-2 border-[#1c1d22] shrink-0 shadow-xs"
                  />
                ) : (
                  <div className="w-24 h-20 rounded-xl bg-gray-300 border border-gray-400 flex items-center justify-center shrink-0">
                    <User className="w-7 h-7 text-gray-600" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div>
                    <span className="text-[10px] font-bold text-gray-600 uppercase block">
                      Nombre y Apellido
                    </span>
                    <span className="text-sm font-black text-black uppercase block wrap-break-word">
                      {pendingDbIngreso.nombreApellido || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-600 uppercase block">
                      Cédula de Identidad
                    </span>
                    <span className="text-xs font-bold text-black font-mono">
                      {pendingDbIngreso.cedula || "N/A"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t border-gray-300 text-xs">
                {pendingDbIngreso.module === "colaboradores" && (
                  <>
                    <div className="bg-gray-300/70 border border-gray-400/60 rounded-lg px-3 py-2">
                      <span className="text-[10px] font-bold text-gray-600 uppercase block">Cargo</span>
                      <span className="font-bold text-black uppercase">
                        {pendingDbIngreso.cargo || "—"}
                      </span>
                    </div>
                    <div className="bg-gray-300/70 border border-gray-400/60 rounded-lg px-3 py-2">
                      <span className="text-[10px] font-bold text-gray-600 uppercase block">
                        Departamento
                      </span>
                      <span className="font-bold text-black uppercase">
                        {pendingDbIngreso.departamento || "—"}
                      </span>
                    </div>
                  </>
                )}
                {pendingDbIngreso.module === "contratistas" && (
                  <div className="sm:col-span-2 bg-gray-300/70 border border-gray-400/60 rounded-lg px-3 py-2">
                    <span className="text-[10px] font-bold text-gray-600 uppercase block">Empresa</span>
                    <span className="font-bold text-black uppercase">
                      {pendingDbIngreso.empresa || "—"}
                    </span>
                  </div>
                )}
                {pendingDbIngreso.module === "extras" && (
                  <div className="sm:col-span-2 bg-gray-300/70 border border-gray-400/60 rounded-lg px-3 py-2">
                    <span className="text-[10px] font-bold text-gray-600 uppercase block">
                      Dependencia
                    </span>
                    <span className="font-bold text-black uppercase">
                      {pendingDbIngreso.dependencia || "—"}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Casillas de Evidencia: Fotografía y Fotografía de Documento */}
            <div className="pt-2 border-t border-gray-300/80 space-y-2">
              <label className="text-xs md:text-sm font-bold text-black block">
                Evidencia <span className="text-[11px] font-semibold text-gray-600">(Opcional)</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                {/* Casilla 1: Tomar Foto */}
                <div className="flex flex-col space-y-1.5">
                  {evidenciaFotoUrl ? (
                    <div className="relative h-28 rounded-xl overflow-hidden border-2 border-gray-400 bg-black group">
                      <img
                        src={evidenciaFotoUrl}
                        alt="Foto de evidencia"
                        onClick={() =>
                          setEvidenciaPreview({
                            name: pendingDbIngreso.nombreApellido,
                            fotoUrl: evidenciaFotoUrl,
                            documentoUrl: evidenciaDocumentoUrl || undefined,
                            initialTab: "foto",
                          })
                        }
                        className="w-full h-full object-cover cursor-pointer"
                      />
                      <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-amber-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded border border-amber-400/40 pointer-events-none">
                        Foto
                      </span>
                      <button
                        type="button"
                        onClick={() => setEvidenciaFotoUrl("")}
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/80 hover:bg-red-600 text-white border border-white/20 cursor-pointer transition-colors"
                        title="Eliminar foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsEvidenciaCameraOpen(true)}
                      className="h-28 rounded-xl border-2 border-dashed border-gray-400 hover:border-gray-700 bg-gray-200 hover:bg-gray-300/80 flex flex-col items-center justify-center gap-1.5 p-2 text-center cursor-pointer transition-all"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#1c1d22] flex items-center justify-center shadow-xs">
                        <Camera className="w-4 h-4 text-amber-400" />
                      </div>
                      <span className="text-[11px] font-black text-gray-900 leading-tight uppercase">
                        Tomar Foto
                      </span>
                      <span className="text-[10px] font-semibold text-gray-600 leading-none">
                        Cámara estándar
                      </span>
                    </button>
                  )}
                </div>

                {/* Casilla 2: Tomar Foto de Documento */}
                <div className="flex flex-col space-y-1.5">
                  {evidenciaDocumentoUrl ? (
                    <div className="relative h-28 rounded-xl overflow-hidden border-2 border-cyan-600 bg-black group">
                      <img
                        src={evidenciaDocumentoUrl}
                        alt="Fotografía de documento"
                        onClick={() =>
                          setEvidenciaPreview({
                            name: pendingDbIngreso.nombreApellido,
                            fotoUrl: evidenciaFotoUrl || undefined,
                            documentoUrl: evidenciaDocumentoUrl,
                            initialTab: "documento",
                          })
                        }
                        className="w-full h-full object-cover cursor-pointer"
                      />
                      <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-cyan-300 text-[9px] font-black uppercase px-1.5 py-0.5 rounded border border-cyan-400/50 pointer-events-none">
                        Documento
                      </span>
                      <button
                        type="button"
                        onClick={() => setEvidenciaDocumentoUrl("")}
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/80 hover:bg-red-600 text-white border border-white/20 cursor-pointer transition-colors"
                        title="Eliminar fotografía de documento"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsDocCameraOpen(true)}
                      className="h-28 rounded-xl border-2 border-dashed border-cyan-600/70 hover:border-cyan-700 bg-cyan-50/70 hover:bg-cyan-100/80 flex flex-col items-center justify-center gap-1.5 p-2 text-center cursor-pointer transition-all"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#1c1d22] flex items-center justify-center shadow-xs">
                        <Camera className="w-4 h-4 text-cyan-400" />
                      </div>
                      <span className="text-[11px] font-black text-gray-900 leading-tight uppercase">
                        Foto Documento
                      </span>
                      <span className="text-[10px] font-semibold text-cyan-800 leading-none">
                        Cámara estándar
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Botones de acción: Cerrar / Dar Ingreso */}
            <div className="flex justify-end gap-2.5 pt-2 border-t border-gray-300">
              <button
                type="button"
                disabled={isProcessingDbIngreso}
                onClick={() => {
                  lastScannedCodeRef.current = "";
                  cooldownUntilRef.current = 0;
                  setEvidenciaFotoUrl("");
                  setEvidenciaDocumentoUrl("");
                  setPendingDbIngreso(null);
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-50"
              >
                <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                <span>Cerrar</span>
              </button>
              <button
                type="button"
                disabled={isProcessingDbIngreso}
                onClick={handleConfirmDbIngreso}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs sm:text-sm cursor-pointer transition-all shadow-sm disabled:opacity-50"
              >
                {isProcessingDbIngreso ? (
                  <Loader2 className="w-4 h-4 animate-spin text-green-500" />
                ) : (
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                )}
                <span>Dar Ingreso</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Enlace Directo Móvil (Solo Escáner Universal) */}
      {isEnlaceModalOpen && (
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
                    ENLACE DE ESCÁNER UNIVERSAL
                  </h3>
                  <p className="text-[11px] text-gray-700 font-medium">
                    Extensión exclusiva para escaneo desde teléfonos móviles
                  </p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5 bg-[#cbd5e1]">
              {/* URL Box */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-black text-gray-800 uppercase tracking-wider">
                  URL DE EXTENSIÓN DEL ESCÁNER
                </label>
                <input
                  type="text"
                  readOnly
                  value={enlaceScannerUrl}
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
                        await navigator.clipboard.writeText(enlaceScannerUrl);
                      } else {
                        fallbackCopyText(enlaceScannerUrl);
                      }
                    } catch {
                      fallbackCopyText(enlaceScannerUrl);
                    }
                    setCopiedEnlaceSuccess(true);
                    showAppToast({
                      title: "ENLACE COPIADO",
                      message: "Enlace del escáner copiado al portapapeles.",
                      moduleLabel: "ESCÁNER UNIVERSAL",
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
                  href={enlaceScannerUrl}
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

      {/* Formulario Completo en Pantalla Completa para Recorridos iniciados desde Escáner Universal */}
      {activeRecorridoSession && (
        <RecorridosView
          key={activeRecorridoSession.sessionId}
          records={[]}
          directory={dirColaboradores}
          selectedMonth="all"
          onAddRecord={(rec) => onAddRecord("recorridos", rec)}
          onUpdateRecord={async () => {}}
          onDeleteRecord={async () => {}}
          onDeleteAll={() => {}}
          onOpenDateSettings={() => {}}
          standaloneFormOnly={true}
          draftOrigin={scannerDraftOrigin}
          directScannerSession={activeRecorridoSession}
          onExitDirectScannerSession={() => {
            cooldownUntilRef.current = 0;
            lastScannedCodeRef.current = "";
            lastScannedTimeRef.current = 0;
            setCooldownRemaining(0);
            setActiveRecorridoSession(null);
          }}
        />
      )}

      {/* Formulario Completo en Pantalla Completa para Habitaciones iniciadas desde Escáner Universal */}
      {activeHabitacionSession && (
        <HabitacionesView
          key={activeHabitacionSession.sessionId}
          records={[]}
          directory={dirColaboradores}
          selectedMonth="all"
          onAddRecord={(rec) => onAddRecord("habitaciones", rec)}
          onUpdateRecord={async () => {}}
          onDeleteRecord={async () => {}}
          onDeleteAll={() => {}}
          onOpenDateSettings={() => {}}
          standaloneFormOnly={true}
          draftOrigin={scannerHabitacionDraftOrigin}
          directScannerSession={activeHabitacionSession}
          onExitDirectScannerSession={() => {
            cooldownUntilRef.current = 0;
            lastScannedCodeRef.current = "";
            lastScannedTimeRef.current = 0;
            setCooldownRemaining(0);
            setActiveHabitacionSession(null);
          }}
        />
      )}

      {/* Mensaje de proceso exitoso en pantalla */}
      <SuccessToast
        isOpen={toastState.isOpen}
        onClose={() => setToastState((prev) => ({ ...prev, isOpen: false }))}
        title={toastState.title}
        message={toastState.message}
        detail={toastState.detail}
        moduleLabel={toastState.moduleLabel}
        type={toastState.type}
      />
    </div>
  );
};
