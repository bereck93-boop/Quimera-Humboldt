import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Route,
  FileSpreadsheet,
  History,
  BarChart3,
  ArrowLeft,
  Download,
  Trash2,
  Copy,
  Check,
  X,
  Search,
  Edit2,
  ChevronDown,
  ChevronUp,
  FileText,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Clock,
  User,
  Building,
  Trees,
  DoorOpen,
  CalendarClock,
  Info,
  QrCode,
  Camera,
  Maximize2,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
} from "lucide-react";
import {
  RecorridoRecord,
  RecorridoCategoria,
  RecorridoItemDetail,
  MasterConfig,
  DirectoryItem,
} from "../types";
import { formatMonthSpanish, matchDateFilter, extractDateComponents } from "../utils/dateUtils";
import { exportToExcel } from "../utils/exportUtils";
import { showAppToast } from "./SuccessToast";
import { DeletePinModal } from "./DeletePinModal";
import { AccessPinModal } from "./AccessPinModal";
import { SectionHeader } from "./SectionHeader";
import { RecorridosQrModal } from "./RecorridosQrModal";
import { RecorridosCameraModal } from "./RecorridosCameraModal";
import { CameraScannerModal } from "./CameraScannerModal";
import { createPhotoCollageBlob, compressImageDataUrl } from "../utils/photoCollageUtils";
import {
  RecorridoDraftOrigin,
  RecorridoDraftMeta,
  RecorridoFormItemState,
  EMPTY_CATEGORIES_BOOL,
  EMPTY_CATEGORIES_STR,
  loadRecorridosDraftMeta,
  loadRecorridosDraft,
  saveRecorridosDraft,
  saveRecorridosDraftMeta,
  clearRecorridosDraft,
  cacheRecorridosDirectory,
  loadCachedRecorridosDirectory,
  enqueuePendingRecorrido,
  isNetworkOfflineError,
} from "../utils/recorridosDraftStorage";

export const RECORRIDO_ITEMS: Record<RecorridoCategoria, string[]> = {
  TORRE: [
    "PH",
    "PISO 14",
    "PISO 13",
    "PISO 12",
    "PISO 11",
    "PISO 10",
    "PISO 09",
    "PISO 08",
    "PISO 07",
    "PISO 06",
    "PISO 05",
    "PISO 04",
    "PISO 03",
    "PISO 02",
    "PISO 01",
    "MEZZANINA",
    "NOTA",
  ],
  SALONES: [
    "HALL DE ASCENSORES",
    "DESAYUNADOR",
    "SALÓN REDONDO",
    "ESTAR GENERAL",
    "BAR GAVIOTA",
    "ASCENSOR PANORÁMICO",
    "OFICINA ADMINISTRATIVA DE ALTERNATIVA GASTRONÓMICA",
    "RECEPCIÓN",
    "GRAN ESTACIÓN",
    "ÁREA DE FOYER",
    "OFICINA DE VENTAS",
    "TIENDA DE TURISMO (TRAPOS)",
    "LA BODEGA DE PACO",
    "TABACO BAR",
    "BAÑOS ROJOS",
    "RESTAURANTE LA BOITE",
    "DISCOTECA LA BOITE",
    "COCINA SECUNDARIA",
    "ÁREA DE PIZZERÍA",
    "RESTAURANTE HUMBOLDT",
    "NOTA",
  ],
  "AREAS COMUNES": [
    "COCINA PRINCIPAL",
    "ÁREA DE PASTELERÍA",
    "ASCENSOR DE SERVICIO",
    "PASILLO CECOM",
    "PUERTA DE EMERGENCIA PASILLO CECOM",
    "ÁREA DE GIMNASIO",
    "ÁREA DE PISCINA",
    "SALA DE MÁQUINAS",
    "BAÑOS DE COLABORADORES",
    "OFICINA DE INGENIERÍA",
    "ÁREA DE LAVANDERÍA",
    "PASILLO DE COLABORADORES",
    "ÁREA DE COMEDOR",
    "ÁREA DE DOMÓTICA",
    "OFICINAS ADMINISTRATIVAS",
    "PUERTA DE ALMACÉN",
    "CARNICERÍA",
    "ÁREA DE LOBBY MUSEO",
    "PUERTA DE CONTROL",
    "NOTA",
  ],
  EXTERNO: [
    "ÁREA DE SERVICIO",
    "PUERTA DE PRODUCCIÓN DE PROTEÍNAS",
    "PUERTA DE ALMACÉN",
    "DEPÓSITO DE DESECHOS SÓLIDOS",
    "DEPÓSITO DE GASOLINA",
    "TERRAZA EXTERNA ÁREA DE PISCINA",
    "PUERTA SALIDA Y ENTRADA PLANTA DE TRATAMIENTO",
    "HIDRATANTES Y TUBERÍAS DE AGUA",
    "ÁREA DE CALDERAS",
    "PUERTA SALIDA DE EMERGENCIA DE CECOM",
    "CILINDROS DE GAS COCINA PRINCIPAL",
    "POZO DE AGUA ÁREA PLAZA LOS 04 VIENTOS",
    "PLAZA LOS 04 VIENTOS",
    "VIVERO",
    "REDOMA DE PISO VERDE",
    "CENTRO DE INFORMACIÓN",
    "HIDRANTE PRINCIPAL",
    "ASTA DE LAS 04 BANDERAS",
    "LOBBY MOTOR",
    "DEPÓSITO DE COLABORADORES",
    "ÁREA DE PERNOTA DE LA CANINA",
    "NOTA",
  ],
};

export const formatTimeHrs = (val?: string): string => {
  if (!val) return "";
  const trimmed = val.trim();
  if (!trimmed) return "";
  if (/hrs\.?$/i.test(trimmed)) {
    return trimmed.replace(/hrs\.?$/i, "Hrs.");
  }
  return `${trimmed} Hrs.`;
};

export const normalizeWhatsAppReportText = (text: string): string => {
  if (!text) return "";
  let clean = String(text);
  // Unescape literal escaped backslash-n sequences from JSON/Firebase/database strings
  clean = clean.replace(/\\r\\n/g, "\n");
  clean = clean.replace(/\\n/g, "\n");
  clean = clean.replace(/\\r/g, "\n");
  clean = clean.replace(/\r\n/g, "\n");
  clean = clean.replace(/\r/g, "\n");
  // Remove any redundant triple linebreaks while maintaining standard blank lines
  clean = clean.replace(/\n{3,}/g, "\n\n");
  return clean.trim();
};

export const fallbackCopyText = (text: string) => {
  try {
    const normalized = normalizeWhatsAppReportText(text);
    const textArea = document.createElement("textarea");
    textArea.value = normalized;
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

export const generateWhatsAppReportText = (
  categoria: RecorridoCategoria,
  responsable: string,
  fecha: string,
  hora: string,
  detalles: RecorridoItemDetail[],
  startTime?: string,
  closeTime?: string,
  photos?: (string | null)[]
): string => {
  const cleanFecha = (fecha || "").split(" - ")[0].split(" – ")[0].trim();
  const startH = formatTimeHrs(startTime) || formatTimeHrs(hora);
  const closeH = formatTimeHrs(closeTime) || formatTimeHrs(hora);

  const lines: string[] = [
    `*Reporte de Inspección*`,
    `*Categoría:* ${categoria}`,
    `*Responsable:* ${(responsable || "").trim().toUpperCase()}`,
    `*Fecha:* ${cleanFecha}`,
    `*Hora Inicio:* ${startH}`,
    `*Hora Cierre:* ${closeH}`,
    ``,
    `*Detalles de la Inspección:*`,
  ];

  (detalles || []).forEach((item) => {
    const itemName = (item.nombre || "").trim();
    const hasNov = !!item.hasNovedad || item.estado === "NOVEDAD" || item.estado === "NOVEDAD Y OBSERVACIÓN" || !!item.novedadTexto;
    const hasObs = !!item.hasObservacion || item.estado === "OBSERVACIÓN" || (item.estado as string) === "OBSERVACION" || item.estado === "NOVEDAD Y OBSERVACIÓN" || !!item.observacionTexto;

    const rawNov = (item.novedadTexto || (item.estado === "NOVEDAD" ? item.observacion : "") || "")
      .replace(/\\r\\n/g, " ")
      .replace(/\\n/g, " ")
      .replace(/[\r\n]+/g, " ")
      .trim();

    const rawObs = (item.observacionTexto || (item.estado === "OBSERVACIÓN" || (item.estado as string) === "OBSERVACION" ? item.observacion : "") || "")
      .replace(/\\r\\n/g, " ")
      .replace(/\\n/g, " ")
      .replace(/[\r\n]+/g, " ")
      .trim();

    if (hasNov && hasObs) {
      lines.push(`- *${itemName}:* Novedad: ${rawNov} | Observación: ${rawObs}`);
    } else if (hasNov) {
      lines.push(`- *${itemName}:* Novedad: ${rawNov}`);
    } else if (hasObs) {
      lines.push(`- *${itemName}:* Observación: ${rawObs}`);
    } else {
      lines.push(`- *${itemName}:* Sin Novedad`);
    }
  });

  const validPhotos = (photos || []).filter(Boolean);
  if (validPhotos.length > 0) {
    lines.push(``, `*Evidencias Fotográficas:* ${validPhotos.length} foto(s) adjunta(s)`);
  }

  return lines.join("\n");
};

interface RecorridosViewProps {
  records: RecorridoRecord[];
  directory: DirectoryItem[];
  config?: MasterConfig;
  selectedMonth: string;
  onAddRecord: (rec: Omit<RecorridoRecord, "id">) => Promise<void>;
  onUpdateRecord: (id: string, updates: Partial<RecorridoRecord>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onDeleteAll: () => void;
  onOpenDateSettings: () => void;
  standaloneFormOnly?: boolean;
  directScannerSession?: {
    category: RecorridoCategoria;
    startTime: string;
    sessionId?: number;
  } | null;
  onExitDirectScannerSession?: () => void;
  draftOrigin?: RecorridoDraftOrigin;
}

type SubView = "menu" | "formulario" | "historial" | "estadistica";

export const RecorridosView: React.FC<RecorridosViewProps> = ({
  records,
  directory,
  config,
  selectedMonth,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onDeleteAll,
  onOpenDateSettings,
  standaloneFormOnly = false,
  directScannerSession = null,
  onExitDirectScannerSession,
  draftOrigin,
}) => {
  const resolvedOrigin: RecorridoDraftOrigin =
    draftOrigin ||
    (directScannerSession
      ? "scanner_recorridos"
      : standaloneFormOnly
      ? "standalone_recorridos"
      : "main_recorridos");

  // Synchronous initial draft hydration so refreshes restore text, toggles & QR status instantly
  const initialDraftMetaRef = useRef<RecorridoDraftMeta | null | undefined>(undefined);
  if (initialDraftMetaRef.current === undefined) {
    const loaded = loadRecorridosDraftMeta();
    if (loaded && directScannerSession) {
      initialDraftMetaRef.current =
        loaded.directScannerSession &&
        loaded.directScannerSession.sessionId === directScannerSession.sessionId
          ? loaded
          : null;
    } else if (loaded && !directScannerSession) {
      initialDraftMetaRef.current = loaded.directScannerSession ? null : loaded;
    } else {
      initialDraftMetaRef.current = null;
    }
  }
  const initialDraft = initialDraftMetaRef.current;

  const [cachedDirectory, setCachedDirectory] = useState<DirectoryItem[]>(() =>
    loadCachedRecorridosDirectory()
  );

  useEffect(() => {
    if (directory && directory.length > 0) {
      cacheRecorridosDirectory(directory);
      setCachedDirectory(directory);
    }
  }, [directory]);

  const effectiveDirectory = directory.length > 0 ? directory : cachedDirectory;

  const [activeSubView, setActiveSubView] = useState<SubView>(
    standaloneFormOnly || directScannerSession || initialDraft ? "formulario" : "menu"
  );

  // Form State (restored from persistent draft if present)
  const [expandedCategory, setExpandedCategory] = useState<RecorridoCategoria | null>(() => {
    if (initialDraft?.expandedCategory) return initialDraft.expandedCategory;
    if (directScannerSession) return directScannerSession.category;
    if (initialDraft) {
      const startedCat = (Object.keys(initialDraft.categoryStarted) as RecorridoCategoria[]).find(
        (c) => initialDraft.categoryStarted[c]
      );
      return startedCat || null;
    }
    return null;
  });
  const [formResponsable, setFormResponsable] = useState<string>(
    () => initialDraft?.formResponsable || ""
  );
  const [formItems, setFormItems] = useState<Record<string, RecorridoFormItemState>>(
    () => initialDraft?.formItems || {}
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [itemPhotos, setItemPhotos] = useState<Record<string, string | null>>({});
  const [activeCameraItem, setActiveCameraItem] = useState<string | null>(null);
  const [expandedFormPhoto, setExpandedFormPhoto] = useState<{ url: string; itemName: string } | null>(null);
  const [formPhotoZoom, setFormPhotoZoom] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isQrAuthOpen, setIsQrAuthOpen] = useState(false);

  const [categoryStarted, setCategoryStarted] = useState<Record<RecorridoCategoria, boolean>>(() => {
    if (initialDraft?.categoryStarted) return { ...EMPTY_CATEGORIES_BOOL, ...initialDraft.categoryStarted };
    return {
      TORRE: directScannerSession?.category === "TORRE",
      SALONES: directScannerSession?.category === "SALONES",
      "AREAS COMUNES": directScannerSession?.category === "AREAS COMUNES",
      EXTERNO: directScannerSession?.category === "EXTERNO",
    };
  });
  const [categoryClosed, setCategoryClosed] = useState<Record<RecorridoCategoria, boolean>>(() => {
    if (initialDraft?.categoryClosed) return { ...EMPTY_CATEGORIES_BOOL, ...initialDraft.categoryClosed };
    return { ...EMPTY_CATEGORIES_BOOL };
  });
  const [categoryStartTimes, setCategoryStartTimes] = useState<Record<RecorridoCategoria, string>>(() => {
    if (initialDraft?.categoryStartTimes) return { ...EMPTY_CATEGORIES_STR, ...initialDraft.categoryStartTimes };
    return {
      TORRE: directScannerSession?.category === "TORRE" ? directScannerSession.startTime : "",
      SALONES: directScannerSession?.category === "SALONES" ? directScannerSession.startTime : "",
      "AREAS COMUNES": directScannerSession?.category === "AREAS COMUNES" ? directScannerSession.startTime : "",
      EXTERNO: directScannerSession?.category === "EXTERNO" ? directScannerSession.startTime : "",
    };
  });
  const [categoryCloseTimes, setCategoryCloseTimes] = useState<Record<RecorridoCategoria, string>>(() => {
    if (initialDraft?.categoryCloseTimes) return { ...EMPTY_CATEGORIES_STR, ...initialDraft.categoryCloseTimes };
    return { ...EMPTY_CATEGORIES_STR };
  });

  // Guards to avoid overwriting IndexedDB photos before async hydration completes
  const photosHydratedRef = useRef(false);
  const dirtyPhotoItemsRef = useRef<Set<string>>(new Set());
  const handledScannerSessionIdRef = useRef<number | null>(
    initialDraft?.directScannerSession?.sessionId ?? null
  );
  const draftClearedRef = useRef(false);

  const isAnyCategoryStarted = useMemo(
    () =>
      Boolean(
        directScannerSession ||
          categoryStarted.TORRE ||
          categoryStarted.SALONES ||
          categoryStarted["AREAS COMUNES"] ||
          categoryStarted.EXTERNO
      ),
    [directScannerSession, categoryStarted]
  );

  const latestDraftRef = useRef({
    origin: resolvedOrigin,
    expandedCategory,
    categoryStarted,
    categoryClosed,
    categoryStartTimes,
    categoryCloseTimes,
    formResponsable,
    formItems,
    itemPhotos,
    directScannerSession: directScannerSession
      ? {
          category: directScannerSession.category,
          startTime: directScannerSession.startTime,
          sessionId: directScannerSession.sessionId || Date.now(),
        }
      : null,
    isActive: isAnyCategoryStarted,
  });

  useEffect(() => {
    latestDraftRef.current = {
      origin: resolvedOrigin,
      expandedCategory,
      categoryStarted,
      categoryClosed,
      categoryStartTimes,
      categoryCloseTimes,
      formResponsable,
      formItems,
      itemPhotos,
      directScannerSession: directScannerSession
        ? {
            category: directScannerSession.category,
            startTime: directScannerSession.startTime,
            sessionId:
              directScannerSession.sessionId ||
              latestDraftRef.current.directScannerSession?.sessionId ||
              Date.now(),
          }
        : null,
      isActive: isAnyCategoryStarted,
    };
  }, [
    resolvedOrigin,
    expandedCategory,
    categoryStarted,
    categoryClosed,
    categoryStartTimes,
    categoryCloseTimes,
    formResponsable,
    formItems,
    itemPhotos,
    directScannerSession,
    isAnyCategoryStarted,
  ]);

  const flushDraftToStorage = useCallback((includePhotos = true) => {
    if (draftClearedRef.current) return;
    const snap = latestDraftRef.current;
    if (!snap.isActive) return;
    const metaPayload: RecorridoDraftMeta = {
      id: "active",
      origin: snap.origin,
      expandedCategory: snap.expandedCategory,
      categoryStarted: snap.categoryStarted,
      categoryClosed: snap.categoryClosed,
      categoryStartTimes: snap.categoryStartTimes,
      categoryCloseTimes: snap.categoryCloseTimes,
      formResponsable: snap.formResponsable,
      formItems: snap.formItems,
      directScannerSession: snap.directScannerSession,
      updatedAt: Date.now(),
    };
    saveRecorridosDraftMeta(metaPayload);
    if (includePhotos && photosHydratedRef.current) {
      saveRecorridosDraft({
        ...metaPayload,
        formPhotos: [],
        itemPhotos: snap.itemPhotos,
      }).catch(() => {});
    }
  }, []);

  // Hydrate photos (and fallback metadata if localStorage was empty) from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loadedDraftMatched = false;
      try {
        const idbDraft = await loadRecorridosDraft();
        if (cancelled) return;
        const matchesCurrentSession = Boolean(
          idbDraft &&
            (directScannerSession
              ? idbDraft.directScannerSession &&
                idbDraft.directScannerSession.sessionId === directScannerSession.sessionId
              : !idbDraft.directScannerSession)
        );
        if (idbDraft && matchesCurrentSession) {
          loadedDraftMatched = true;
          if (!initialDraftMetaRef.current) {
            setActiveSubView("formulario");
            setExpandedCategory(idbDraft.expandedCategory || idbDraft.directScannerSession?.category || null);
            setCategoryStarted({ ...EMPTY_CATEGORIES_BOOL, ...idbDraft.categoryStarted });
            setCategoryClosed({ ...EMPTY_CATEGORIES_BOOL, ...idbDraft.categoryClosed });
            setCategoryStartTimes({ ...EMPTY_CATEGORIES_STR, ...idbDraft.categoryStartTimes });
            setCategoryCloseTimes({ ...EMPTY_CATEGORIES_STR, ...idbDraft.categoryCloseTimes });
            setFormResponsable(idbDraft.formResponsable || "");
            setFormItems(idbDraft.formItems || {});
          }
          const loadedItemPhotos: Record<string, string | null> =
            idbDraft.itemPhotos && typeof idbDraft.itemPhotos === "object"
              ? idbDraft.itemPhotos
              : {};
          const mergedItemPhotos: Record<string, string | null> = { ...loadedItemPhotos };
          dirtyPhotoItemsRef.current.forEach((itemName) => {
            mergedItemPhotos[itemName] = latestDraftRef.current.itemPhotos[itemName] ?? null;
          });
          latestDraftRef.current.itemPhotos = mergedItemPhotos;
          setItemPhotos(mergedItemPhotos);
        }
      } finally {
        if (!cancelled) {
          photosHydratedRef.current = true;
          if (
            latestDraftRef.current.isActive &&
            (!loadedDraftMatched || dirtyPhotoItemsRef.current.size > 0)
          ) {
            flushDraftToStorage(true);
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Synchronously persist metadata & persist full draft (with photos) whenever form state changes
  useEffect(() => {
    if (draftClearedRef.current) return;
    if (!isAnyCategoryStarted) return;
    flushDraftToStorage(photosHydratedRef.current);
  }, [
    isAnyCategoryStarted,
    expandedCategory,
    categoryStarted,
    categoryClosed,
    categoryStartTimes,
    categoryCloseTimes,
    formResponsable,
    formItems,
    itemPhotos,
    flushDraftToStorage,
  ]);

  // Extra safeguard: flush immediately when tab goes background, hides, or reloads
  useEffect(() => {
    const handleFlush = () => flushDraftToStorage(true);
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushDraftToStorage(true);
      }
    };
    window.addEventListener("pagehide", handleFlush);
    window.addEventListener("beforeunload", handleFlush);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", handleFlush);
      window.removeEventListener("beforeunload", handleFlush);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [flushDraftToStorage]);

  const updateItemPhoto = useCallback(
    (itemName: string, dataUrl: string | null) => {
      dirtyPhotoItemsRef.current.add(itemName);
      draftClearedRef.current = false;
      setItemPhotos((prev) => {
        const next = { ...prev };
        if (dataUrl) {
          next[itemName] = dataUrl;
        } else {
          delete next[itemName];
        }
        latestDraftRef.current.itemPhotos = next;
        if (latestDraftRef.current.isActive && photosHydratedRef.current) {
          const snap = latestDraftRef.current;
          saveRecorridosDraft({
            id: "active",
            origin: snap.origin,
            expandedCategory: snap.expandedCategory,
            categoryStarted: snap.categoryStarted,
            categoryClosed: snap.categoryClosed,
            categoryStartTimes: snap.categoryStartTimes,
            categoryCloseTimes: snap.categoryCloseTimes,
            formResponsable: snap.formResponsable,
            formItems: snap.formItems,
            directScannerSession: snap.directScannerSession,
            formPhotos: [],
            itemPhotos: next,
            updatedAt: Date.now(),
          }).catch(() => {});
        }
        return next;
      });
    },
    []
  );

  const handleRemoveItemPhoto = (itemName: string) => {
    updateItemPhoto(itemName, null);
  };

  useEffect(() => {
    if (!directScannerSession) return;
    const sessionId = directScannerSession.sessionId ?? 0;
    // Do NOT reset the form when restoring a persisted draft for the same scanner session
    if (handledScannerSessionIdRef.current === sessionId) {
      return;
    }
    handledScannerSessionIdRef.current = sessionId;
    draftClearedRef.current = false;
    dirtyPhotoItemsRef.current.clear();

    const targetCat = directScannerSession.category;
    const nextStarted = {
      TORRE: targetCat === "TORRE",
      SALONES: targetCat === "SALONES",
      "AREAS COMUNES": targetCat === "AREAS COMUNES",
      EXTERNO: targetCat === "EXTERNO",
    };
    const nextClosed = { ...EMPTY_CATEGORIES_BOOL };
    const nextStartTimes = {
      TORRE: targetCat === "TORRE" ? directScannerSession.startTime : "",
      SALONES: targetCat === "SALONES" ? directScannerSession.startTime : "",
      "AREAS COMUNES": targetCat === "AREAS COMUNES" ? directScannerSession.startTime : "",
      EXTERNO: targetCat === "EXTERNO" ? directScannerSession.startTime : "",
    };
    const nextCloseTimes = { ...EMPTY_CATEGORIES_STR };
    const initial: Record<string, RecorridoFormItemState> = {};
    RECORRIDO_ITEMS[targetCat].forEach((item) => {
      initial[item] = { hasNovedad: false, hasObservacion: false, novedadTexto: "", observacionTexto: "" };
    });
    const emptyItemPhotos: Record<string, string | null> = {};

    setActiveSubView("formulario");
    setExpandedCategory(targetCat);
    setCategoryStarted(nextStarted);
    setCategoryClosed(nextClosed);
    setCategoryStartTimes(nextStartTimes);
    setCategoryCloseTimes(nextCloseTimes);
    setFormItems(initial);
    setFormError(null);
    setFormResponsable("");
    setItemPhotos(emptyItemPhotos);
    setViewingRecord(null);

    photosHydratedRef.current = true;
    saveRecorridosDraft({
      id: "active",
      origin: resolvedOrigin,
      expandedCategory: targetCat,
      categoryStarted: nextStarted,
      categoryClosed: nextClosed,
      categoryStartTimes: nextStartTimes,
      categoryCloseTimes: nextCloseTimes,
      formResponsable: "",
      formItems: initial,
      formPhotos: [],
      itemPhotos: emptyItemPhotos,
      directScannerSession: {
        category: targetCat,
        startTime: directScannerSession.startTime,
        sessionId: sessionId || Date.now(),
      },
      updatedAt: Date.now(),
    }).catch(() => {});
  }, [directScannerSession, resolvedOrigin]);
  const [scannerModal, setScannerModal] = useState<{
    isOpen: boolean;
    category: RecorridoCategoria | null;
    type: "INICIO" | "CIERRE" | null;
  }>({
    isOpen: false,
    category: null,
    type: null,
  });

  const handleOpenScanner = (cat: RecorridoCategoria, type: "INICIO" | "CIERRE", e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setScannerModal({
      isOpen: true,
      category: cat,
      type,
    });
  };

  const handleScanResult = (decodedText: string) => {
    if (!scannerModal.category || !scannerModal.type) return;
    const targetCat = scannerModal.category;
    const targetType = scannerModal.type;

    let parsed: any = null;
    try {
      parsed = JSON.parse(decodedText);
    } catch (e) {
      // not JSON
    }

    const jsonMod = parsed?.modulo;
    const jsonCat = parsed?.categoria;
    const jsonPos = parsed?.posicion;

    const expectedCode = `REC-${targetCat.replace(/\s+/g, "_")}-${targetType}`;
    const matchesJson = jsonMod === "RECORRIDOS" && jsonCat === targetCat && jsonPos === targetType;
    const matchesText = decodedText.includes(expectedCode) || (jsonCat === targetCat && jsonPos === targetType);

    if (matchesJson || matchesText) {
      const nowStr = `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")} Hrs.`;
      if (targetType === "INICIO") {
        const activeCat = (Object.keys(categoryStarted) as RecorridoCategoria[]).find((c) => categoryStarted[c]);
        if (activeCat) {
          if (activeCat === targetCat) {
            setExpandedCategory(targetCat);
            setScannerModal({ isOpen: false, category: null, type: null });
            showAppToast({
              title: "RECORRIDO YA INICIADO",
              message: `El recorrido de ${targetCat} ya se encuentra iniciado. Presione 'Reiniciar' o registre el recorrido para volver a escanear.`,
              moduleLabel: "RECORRIDOS",
              type: "info",
            });
            return;
          } else {
            setScannerModal({ isOpen: false, category: null, type: null });
            showAppToast({
              title: "RECORRIDO EN CURSO",
              message: `Ya existe un recorrido en curso (${activeCat}). Debe registrar o reiniciar dicho recorrido antes de iniciar uno nuevo.`,
              moduleLabel: "RECORRIDOS",
              type: "warning",
            });
            return;
          }
        }

        draftClearedRef.current = false;
        photosHydratedRef.current = true;
        const nextStarted = { ...EMPTY_CATEGORIES_BOOL, [targetCat]: true };
        const nextClosed = { ...EMPTY_CATEGORIES_BOOL };
        const nextStartTimes = { ...EMPTY_CATEGORIES_STR, [targetCat]: nowStr };
        const nextCloseTimes = { ...EMPTY_CATEGORIES_STR };
        const initial: Record<string, RecorridoFormItemState> = {};
        RECORRIDO_ITEMS[targetCat].forEach((item) => {
          initial[item] = { hasNovedad: false, hasObservacion: false, novedadTexto: "", observacionTexto: "" };
        });
        const emptyItemPhotos: Record<string, string | null> = {};
        dirtyPhotoItemsRef.current.clear();

        setCategoryStartTimes(nextStartTimes);
        setCategoryCloseTimes(nextCloseTimes);
        setCategoryStarted(nextStarted);
        setCategoryClosed(nextClosed);
        setExpandedCategory(targetCat);
        setFormItems(initial);
        setItemPhotos(emptyItemPhotos);
        setFormError(null);

        saveRecorridosDraft({
          id: "active",
          origin: resolvedOrigin,
          expandedCategory: targetCat,
          categoryStarted: nextStarted,
          categoryClosed: nextClosed,
          categoryStartTimes: nextStartTimes,
          categoryCloseTimes: nextCloseTimes,
          formResponsable,
          formItems: initial,
          formPhotos: [],
          itemPhotos: emptyItemPhotos,
          directScannerSession: null,
          updatedAt: Date.now(),
        }).catch(() => {});

        showAppToast({
          title: "INICIO DE RECORRIDO VÁLIDO",
          message: `Código QR de inicio escaneado (${nowStr}) para ${targetCat}. Formulario desplegado.`,
          moduleLabel: "RECORRIDOS",
          type: "success",
        });
      } else if (targetType === "CIERRE") {
        setCategoryCloseTimes((prev) => ({ ...prev, [targetCat]: nowStr }));
        setCategoryClosed((prev) => ({ ...prev, [targetCat]: true }));
        showAppToast({
          title: "CIERRE DE RECORRIDO VÁLIDO",
          message: `Código QR de cierre escaneado (${nowStr}) para ${targetCat}. Botón Registrar habilitado.`,
          moduleLabel: "RECORRIDOS",
          type: "success",
        });
      }
      setScannerModal({ isOpen: false, category: null, type: null });
    } else {
      showAppToast({
        title: "CÓDIGO QR INCORRECTO",
        message: `El código escaneado no corresponde al punto de ${targetType.toLowerCase()} para ${targetCat}.`,
        moduleLabel: "RECORRIDOS",
        type: "error",
      });
    }
  };

  const getSimulationData = () => {
    if (!scannerModal.category || !scannerModal.type) return undefined;
    const cat = scannerModal.category;
    const type = scannerModal.type;
    const itemNombre = type === "INICIO" ? (
      cat === "TORRE" ? "PH" : cat === "SALONES" ? "HALL DE ASCENSORES" : cat === "AREAS COMUNES" ? "COCINA PRINCIPAL" : "ÁREA DE SERVICIO"
    ) : (
      cat === "TORRE" ? "MEZZANINA" : cat === "SALONES" ? "RESTAURANTE HUMBOLDT" : cat === "AREAS COMUNES" ? "PUERTA DE CONTROL" : "ÁREA DE PERNOTA DE LA CANINA"
    );

    return JSON.stringify({
      modulo: "RECORRIDOS",
      categoria: cat,
      posicion: type,
      item: itemNombre,
      codigo: `REC-${cat.replace(/\s+/g, "_")}-${type}`,
    });
  };

  // Historial State
  const [searchTerm, setSearchTerm] = useState("");
  const [viewingRecord, setViewingRecord] = useState<RecorridoRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<RecorridoRecord | null>(null);
  const [pendingEditRecord, setPendingEditRecord] = useState<RecorridoRecord | null>(null);
  const [deleteSingleId, setDeleteSingleId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [copiedSuccess, setCopiedSuccess] = useState(false);

  // Stats Filter
  const [statsFilter, setStatsFilter] = useState<"TODOS" | RecorridoCategoria>("TODOS");
  const [hoveredDayData, setHoveredDayData] = useState<{ day: number; [key: string]: any } | null>(null);

  // Initialize form items when opening an accordion category
  const handleToggleCategory = (cat: RecorridoCategoria) => {
    if (expandedCategory === cat) {
      setExpandedCategory(null);
    } else {
      setExpandedCategory(cat);
      setFormError(null);
      // Prepopulate all items with clean normal state
      const initial: Record<string, {
        hasNovedad: boolean;
        hasObservacion: boolean;
        novedadTexto: string;
        observacionTexto: string;
      }> = {};
      RECORRIDO_ITEMS[cat].forEach((item) => {
        initial[item] = { hasNovedad: false, hasObservacion: false, novedadTexto: "", observacionTexto: "" };
      });
      setFormItems(initial);
    }
  };

  const handleToggleNovedad = (itemName: string) => {
    if (itemName.trim().toUpperCase() === "NOTA") return;
    setFormItems((prev) => {
      const cur = prev[itemName] || { hasNovedad: false, hasObservacion: false, novedadTexto: "", observacionTexto: "" };
      const nextHasNov = !cur.hasNovedad;
      return {
        ...prev,
        [itemName]: {
          ...cur,
          hasNovedad: nextHasNov,
          novedadTexto: nextHasNov ? cur.novedadTexto : "",
        },
      };
    });
    if (formError) setFormError(null);
  };

  const handleToggleObservacion = (itemName: string) => {
    setFormItems((prev) => {
      const cur = prev[itemName] || { hasNovedad: false, hasObservacion: false, novedadTexto: "", observacionTexto: "" };
      const nextHasObs = !cur.hasObservacion;
      return {
        ...prev,
        [itemName]: {
          ...cur,
          hasObservacion: nextHasObs,
          observacionTexto: nextHasObs ? cur.observacionTexto : "",
        },
      };
    });
    if (formError) setFormError(null);
  };

  const handleSetSinNovedad = (itemName: string) => {
    setFormItems((prev) => ({
      ...prev,
      [itemName]: {
        hasNovedad: false,
        hasObservacion: false,
        novedadTexto: "",
        observacionTexto: "",
      },
    }));
    if (formError) setFormError(null);
  };

  const handleNovedadTextChange = (itemName: string, text: string) => {
    setFormItems((prev) => {
      const cur = prev[itemName] || { hasNovedad: true, hasObservacion: false, novedadTexto: "", observacionTexto: "" };
      return {
        ...prev,
        [itemName]: {
          ...cur,
          hasNovedad: true,
          novedadTexto: text,
        },
      };
    });
    if (formError) setFormError(null);
  };

  const handleObservacionTextChange = (itemName: string, text: string) => {
    setFormItems((prev) => {
      const cur = prev[itemName] || { hasNovedad: false, hasObservacion: true, novedadTexto: "", observacionTexto: "" };
      return {
        ...prev,
        [itemName]: {
          ...cur,
          hasObservacion: true,
          observacionTexto: text,
        },
      };
    });
    if (formError) setFormError(null);
  };

  // Submit new inspection
  const handleSubmitForm = async (e: React.FormEvent, catOverride?: RecorridoCategoria) => {
    e.preventDefault();
    if (isSubmitting) return;
    const currentCat = catOverride || expandedCategory;
    if (!currentCat) return;

    if (!formResponsable.trim()) {
      setFormError("Debe seleccionar o indicar el Responsable de la inspección.");
      showAppToast({
        title: "RESPONSABLE REQUERIDO",
        message: "Por favor indique quién realiza la inspección.",
        moduleLabel: "RECORRIDOS",
        type: "error",
      });
      return;
    }

    // Validate that any item with NOVEDAD or OBSERVACIÓN has text
    const itemsList = RECORRIDO_ITEMS[currentCat] || [];
    for (const itemName of itemsList) {
      const current = formItems[itemName] || { hasNovedad: false, hasObservacion: false, novedadTexto: "", observacionTexto: "" };
      if (current.hasNovedad && !(current.novedadTexto || "").trim()) {
        const errorMsg = `Debe ingresar el detalle obligatorio de la Novedad en "${itemName}".`;
        setFormError(errorMsg);
        showAppToast({
          title: "NOVEDAD (OBLIGATORIA)",
          message: errorMsg,
          moduleLabel: "RECORRIDOS",
          type: "error",
        });
        return;
      }
      if (current.hasObservacion && !(current.observacionTexto || "").trim()) {
        const errorMsg = `Debe ingresar el detalle obligatorio de la Observación en "${itemName}".`;
        setFormError(errorMsg);
        showAppToast({
          title: "OBSERVACIÓN (OBLIGATORIA)",
          message: errorMsg,
          moduleLabel: "RECORRIDOS",
          type: "error",
        });
        return;
      }
    }

    const now = new Date();
    const d = String(now.getDate()).padStart(2, "0");
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const y = now.getFullYear();
    const fecha = `${d}/${m}/${y}`;

    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const hora = `${hh}:${mm}`;
    const fechaHora = `${fecha} - ${hora}`;

    const detalles: RecorridoItemDetail[] = itemsList.map((itemName) => {
      const isNota = itemName.trim().toUpperCase() === "NOTA";
      const cur = formItems[itemName] || { hasNovedad: false, hasObservacion: false, novedadTexto: "", observacionTexto: "" };
      const novTrim = isNota ? "" : (cur.novedadTexto || "").trim();
      const obsTrim = (cur.observacionTexto || "").trim();

      let estado: string = "SIN NOVEDAD";
      let combinedObs = "";

      if (!isNota && cur.hasNovedad && cur.hasObservacion) {
        estado = "NOVEDAD Y OBSERVACIÓN";
        combinedObs = `Novedad: ${novTrim} | Observación: ${obsTrim}`;
      } else if (!isNota && cur.hasNovedad) {
        estado = "NOVEDAD";
        combinedObs = novTrim;
      } else if (cur.hasObservacion) {
        estado = "OBSERVACIÓN";
        combinedObs = obsTrim;
      }

      return {
        nombre: itemName,
        estado,
        observacion: combinedObs,
        hasNovedad: isNota ? false : !!cur.hasNovedad,
        hasObservacion: !!cur.hasObservacion,
        novedadTexto: novTrim,
        observacionTexto: obsTrim,
        fotoUrl: itemPhotos[itemName] || undefined,
      };
    });

    const startTime = categoryStartTimes[currentCat] || hora;
    const closeTime = categoryCloseTimes[currentCat] || hora;

    const photosList = itemsList
      .map((itemName) => itemPhotos[itemName])
      .filter((p): p is string => typeof p === "string" && p.trim().length > 0);

    const whatsappText = generateWhatsAppReportText(
      currentCat,
      formResponsable,
      fecha,
      hora,
      detalles,
      startTime,
      closeTime,
      photosList
    );

    const timestamp = now.getTime();
    const generatedId = `REC-${timestamp.toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const completeRecord: RecorridoRecord = {
      id: generatedId,
      categoria: currentCat,
      responsable: formResponsable.trim().toUpperCase(),
      fecha,
      hora,
      fechaHora,
      detalles,
      whatsappText,
      startTime,
      closeTime,
      photos: photosList,
      timestamp,
    };

    const clearFormAfterCompletion = async () => {
      draftClearedRef.current = true;
      dirtyPhotoItemsRef.current.clear();
      await clearRecorridosDraft();
      setViewingRecord(completeRecord);
      setCategoryStarted((prev) => ({ ...prev, [currentCat]: false }));
      setCategoryClosed((prev) => ({ ...prev, [currentCat]: false }));
      setCategoryStartTimes((prev) => ({ ...prev, [currentCat]: "" }));
      setCategoryCloseTimes((prev) => ({ ...prev, [currentCat]: "" }));
      setExpandedCategory(null);
      setFormResponsable("");
      setFormItems({});
      setFormError(null);
      setItemPhotos({});
    };

    setIsSubmitting(true);
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueuePendingRecorrido(completeRecord);
        await clearFormAfterCompletion();
        showAppToast({
          title: "GUARDADO SIN CONEXIÓN",
          message: `Inspección de ${currentCat} guardada localmente con sus fotos. Se sincronizará automáticamente al recuperar internet.`,
          moduleLabel: "RECORRIDOS",
          type: "info",
        });
        return;
      }

      await onAddRecord(completeRecord as any);
      await clearFormAfterCompletion();

      showAppToast({
        title: "RECORRIDO REGISTRADO",
        message: `Inspección de ${currentCat} guardada y sincronizada con el historial.`,
        moduleLabel: "RECORRIDOS",
        type: "success",
      });
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        try {
          await enqueuePendingRecorrido(completeRecord);
          await clearFormAfterCompletion();
          showAppToast({
            title: "GUARDADO SIN CONEXIÓN",
            message: `Inspección de ${currentCat} guardada localmente con sus fotos. Se sincronizará automáticamente al recuperar internet.`,
            moduleLabel: "RECORRIDOS",
            type: "info",
          });
          return;
        } catch (offlineErr) {
          console.error("Error saving recorrido offline:", offlineErr);
        }
      }
      console.error("Error saving recorrido record:", err);
      showAppToast({
        title: "ERROR AL REGISTRAR",
        message: "No se pudo guardar la inspección. Los datos permanecen en el formulario para que intente nuevamente.",
        moduleLabel: "RECORRIDOS",
        type: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Historial records filtered
  const filteredRecords = useMemo(() => {
    const isAll = selectedMonth === "all";
    return records.filter((r) => {
      if (r.isDeleted) return false;
      if (!isAll && !matchDateFilter(r.fecha, selectedMonth)) return false;
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const inResp = (r.responsable || "").toLowerCase().includes(term);
        const inFecha = (r.fecha || "").toLowerCase().includes(term) || (r.fechaHora || "").toLowerCase().includes(term);
        const inCat = (r.categoria || "").toLowerCase().includes(term);
        const inItems = (r.detalles || []).some(
          (d) =>
            d.nombre.toLowerCase().includes(term) ||
            (d.observacion || "").toLowerCase().includes(term) ||
            (d.novedadTexto || "").toLowerCase().includes(term) ||
            (d.observacionTexto || "").toLowerCase().includes(term)
        );
        if (!inResp && !inFecha && !inCat && !inItems) return false;
      }
      return true;
    });
  }, [records, selectedMonth, searchTerm]);

  // Totals for Historial cards
  const totalGeneral = records.filter((r) => !r.isDeleted && (selectedMonth === "all" || matchDateFilter(r.fecha, selectedMonth))).length;
  const totalTorre = records.filter((r) => !r.isDeleted && r.categoria === "TORRE" && (selectedMonth === "all" || matchDateFilter(r.fecha, selectedMonth))).length;
  const totalSalones = records.filter((r) => !r.isDeleted && r.categoria === "SALONES" && (selectedMonth === "all" || matchDateFilter(r.fecha, selectedMonth))).length;
  const totalAreasComunes = records.filter((r) => !r.isDeleted && r.categoria === "AREAS COMUNES" && (selectedMonth === "all" || matchDateFilter(r.fecha, selectedMonth))).length;
  const totalExterno = records.filter((r) => !r.isDeleted && r.categoria === "EXTERNO" && (selectedMonth === "all" || matchDateFilter(r.fecha, selectedMonth))).length;

  // Dynamic totals for Historial cards (react to both calendar filter and search bar)
  const historialTotalGeneral = filteredRecords.length;
  const historialTotalTorre = useMemo(() => filteredRecords.filter((r) => r.categoria === "TORRE").length, [filteredRecords]);
  const historialTotalSalones = useMemo(() => filteredRecords.filter((r) => r.categoria === "SALONES").length, [filteredRecords]);
  const historialTotalAreasComunes = useMemo(() => filteredRecords.filter((r) => r.categoria === "AREAS COMUNES").length, [filteredRecords]);
  const historialTotalExterno = useMemo(() => filteredRecords.filter((r) => r.categoria === "EXTERNO").length, [filteredRecords]);

  // Check if there are active records for the selected category
  const categoryRecordsCount = useMemo(() => {
    return records.filter((r) => !r.isDeleted).length;
  }, [records]);

  // Action buttons (Borrar Datos, Descargar Datos) are enabled ONLY when there are records
  const isActionDisabled = categoryRecordsCount === 0 || filteredRecords.length === 0;

  // Copy WhatsApp text to clipboard (with support for equitable multi-photo collage attachment)
  const handleCopyWhatsApp = async (text: string, photos?: (string | null)[], customTimestamp?: any) => {
    const normalized = normalizeWhatsAppReportText(text);
    const validPhotos = (photos || []).filter(Boolean) as string[];

    let copiedWithPhoto = false;
    if (validPhotos.length > 0 && typeof (window as any).ClipboardItem !== "undefined") {
      try {
        // Build pure photo collage Blob with single bottom-right watermark
        const imageBlob = await createPhotoCollageBlob(validPhotos, customTimestamp);

        if (imageBlob) {
          const mimeType = imageBlob.type && imageBlob.type.startsWith("image/") ? imageBlob.type : "image/png";
          const item = new (window as any).ClipboardItem({
            "text/plain": new Blob([normalized], { type: "text/plain" }),
            [mimeType]: imageBlob,
          });
          await navigator.clipboard.write([item]);
          copiedWithPhoto = true;
        }
      } catch (err) {
        console.warn("Could not copy with collage image blob, falling back to pure text:", err);
      }
    }

    if (!copiedWithPhoto) {
      fallbackCopyText(normalized);
    }

    setCopiedSuccess(true);
    showAppToast({
      title: "COPIADO PARA WHATSAPP",
      message: validPhotos.length > 0
        ? `Collage de ${validPhotos.length} foto(s) e inspección en texto copiados. Al pegar en WhatsApp, presione Ctrl+V en 'Escribe un mensaje' para la leyenda de texto.`
        : "Reporte con formato uniforme copiado al portapapeles.",
      moduleLabel: "WHATSAPP",
      type: "success",
    });
    setTimeout(() => setCopiedSuccess(false), 2500);
  };

  // Download Excel
  const handleDownloadExcel = async () => {
    const recordsToExport = filteredRecords.length > 0
      ? filteredRecords
      : records.filter((r) => !r.isDeleted);

    const dataToExport = recordsToExport.map((r) => {
      const novedades = (r.detalles || []).filter((d) => d.hasNovedad || d.estado === "NOVEDAD" || d.estado === "NOVEDAD Y OBSERVACIÓN" || !!d.novedadTexto);
      const observaciones = (r.detalles || []).filter((d) => d.hasObservacion || d.estado === "OBSERVACIÓN" || (d.estado as string) === "OBSERVACION" || d.estado === "NOVEDAD Y OBSERVACIÓN" || !!d.observacionTexto);
      return {
        "Fecha y Hora": r.fechaHora || `${r.fecha} - ${r.hora}`,
        "Recorrido": r.categoria || "-",
        "Responsable": r.responsable || "-",
        "Total Puntos": (r.detalles || []).length,
        "Total Novedades": novedades.length,
        "Detalles Novedades": novedades.map((n) => `${n.nombre}: ${n.novedadTexto || n.observacion}`).join(" | ") || "Sin novedades",
        "Total Observaciones": observaciones.length,
        "Detalles Observaciones": observaciones.map((o) => `${o.nombre}: ${o.observacionTexto || o.observacion}`).join(" | ") || "Sin observaciones",
        photos: (r.photos || []).filter((p): p is string => typeof p === "string" && p.trim().length > 0),
      };
    });

    const fileName = "Historial_Recorridos";
    await exportToExcel(dataToExport, fileName, "Recorridos");
  };

  // Helper date parsing for statistics
  const parseDate = (fechaStr: string): { day: number; month: number; year: number } | null => {
    if (!fechaStr) return null;
    const clean = fechaStr.trim().split(" ")[0].split("T")[0];
    const sep = clean.includes("/") ? "/" : clean.includes("-") ? "-" : ".";
    const parts = clean.split(sep);
    if (parts.length === 3) {
      let d = 0, m = 0, y = 0;
      if (parts[0].length === 4) {
        y = parseInt(parts[0], 10);
        m = parseInt(parts[1], 10);
        d = parseInt(parts[2], 10);
      } else {
        d = parseInt(parts[0], 10);
        m = parseInt(parts[1], 10);
        y = parseInt(parts[2], 10);
        if (y < 100) y += 2000;
      }
      if (!isNaN(d) && !isNaN(m) && !isNaN(y)) return { day: d, month: m, year: y };
    }
    return null;
  };

  // Monthly flow data for Stats
  const monthlyStatsData = useMemo(() => {
    let targetYear = new Date().getFullYear();
    let targetMonth = new Date().getMonth() + 1;
    let allowedDays: number[] | null = null;

    if (selectedMonth && selectedMonth !== "all") {
      if (selectedMonth.includes(":")) {
        // Formato varios días: "YYYY-MM:1,2,3" o "YYYY-MM:all"
        const [yearMonth, daysPart] = selectedMonth.split(":");
        const [yStr, mStr] = yearMonth.split("-");
        const y = parseInt(yStr, 10);
        const m = parseInt(mStr, 10);
        if (!isNaN(y)) targetYear = y;
        if (!isNaN(m)) targetMonth = m;

        if (daysPart && daysPart !== "all") {
          allowedDays = daysPart
            .split(",")
            .map((d) => parseInt(d.trim(), 10))
            .filter((d) => !isNaN(d))
            .sort((a, b) => a - b);
        }
      } else if (selectedMonth.length === 10 && selectedMonth.split("-").length === 3) {
        // Formato un solo día: "YYYY-MM-DD"
        const [yStr, mStr, dStr] = selectedMonth.split("-");
        const y = parseInt(yStr, 10);
        const m = parseInt(mStr, 10);
        const d = parseInt(dStr, 10);
        if (!isNaN(y)) targetYear = y;
        if (!isNaN(m)) targetMonth = m;
        if (!isNaN(d)) allowedDays = [d];
      } else if (selectedMonth.includes("-")) {
        // Formato mes completo: "YYYY-MM"
        const parts = selectedMonth.split("-");
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        if (!isNaN(y)) targetYear = y;
        if (!isNaN(m)) targetMonth = m;
      } else {
        const match = selectedMonth.match(/([a-zA-ZáéíóúÁÉÍÓÚ]+)\s+(\d{4})/);
        if (match) {
          const mNames = [
            "enero", "febrero", "marzo", "abril", "mayo", "junio",
            "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
          ];
          const mIdx = mNames.indexOf(match[1].toLowerCase());
          if (mIdx !== -1) {
            targetMonth = mIdx + 1;
            targetYear = parseInt(match[2], 10);
          }
        }
      }
    } else {
      // Si selectedMonth es "all" o está vacío, determinar el mes/año más reciente con registros
      const validRecords = records.filter((r) => !r.isDeleted);
      for (const r of validRecords) {
        const parsed = extractDateComponents(r.fecha) || parseDate(r.fecha);
        if (parsed && parsed.year && parsed.month) {
          targetYear = parsed.year;
          targetMonth = parsed.month;
          break;
        }
      }
    }

    const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();

    // Determinar qué días renderizar en la gráfica:
    // Si el filtro especificó días (ej: del 1 al 3), se muestran EXACTAMENTE esos días seleccionados.
    const dayNumbers = allowedDays && allowedDays.length > 0
      ? allowedDays.filter((d) => d >= 1 && d <= daysInMonth)
      : Array.from({ length: daysInMonth }, (_, i) => i + 1);

    const daysMap = new Map<number, {
      day: number;
      torre: number;
      salones: number;
      areasComunes: number;
      externo: number;
      total: number;
      novedades: number;
      hasActivity: boolean;
    }>();

    dayNumbers.forEach((d) => {
      daysMap.set(d, {
        day: d,
        torre: 0,
        salones: 0,
        areasComunes: 0,
        externo: 0,
        total: 0,
        novedades: 0,
        hasActivity: false,
      });
    });

    records.forEach((r) => {
      if (r.isDeleted) return;
      // Regla de sincronización: solo registros que pasen el filtro de fecha igual que en Historial
      if (selectedMonth && selectedMonth !== "all" && !matchDateFilter(r.fecha, selectedMonth)) {
        return;
      }

      const parsed = extractDateComponents(r.fecha) || parseDate(r.fecha);
      if (parsed) {
        const y = parsed.year;
        const m = parsed.month;
        const d = parsed.day;
        if (y === targetYear && m === targetMonth && daysMap.has(d)) {
          const item = daysMap.get(d)!;
          item.hasActivity = true;
          item.total += 1;
          if (r.categoria === "TORRE") item.torre += 1;
          else if (r.categoria === "SALONES") item.salones += 1;
          else if (r.categoria === "AREAS COMUNES") item.areasComunes += 1;
          else if (r.categoria === "EXTERNO") item.externo += 1;

          const novs = (r.detalles || []).filter((det) => det.hasNovedad || det.estado === "NOVEDAD" || det.estado === "NOVEDAD Y OBSERVACIÓN" || !!det.novedadTexto).length;
          item.novedades += novs;
        }
      }
    });

    return dayNumbers.map((d) => daysMap.get(d)!);
  }, [records, selectedMonth]);

  const maxStatValue = useMemo(() => {
    let max = 5;
    monthlyStatsData.forEach((d) => {
      if (statsFilter === "TODOS") {
        max = Math.max(max, d.total);
      } else if (statsFilter === "TORRE") {
        max = Math.max(max, d.torre);
      } else if (statsFilter === "SALONES") {
        max = Math.max(max, d.salones);
      } else if (statsFilter === "AREAS COMUNES") {
        max = Math.max(max, d.areasComunes);
      } else if (statsFilter === "EXTERNO") {
        max = Math.max(max, d.externo);
      }
    });
    return Math.max(5, Math.ceil(max / 5) * 5);
  }, [monthlyStatsData, statsFilter]);

  // Color badges helper
  const getCategoryColor = (cat: RecorridoCategoria) => {
    switch (cat) {
      case "TORRE":
        return {
          dot: "bg-[#22c55e]",
          text: "text-[#22c55e]",
          border: "border-[#22c55e]/50",
          bg: "bg-[#14281d]",
        };
      case "SALONES":
        return {
          dot: "bg-[#ef4444]",
          text: "text-[#ef4444]",
          border: "border-[#ef4444]/50",
          bg: "bg-[#30161a]",
        };
      case "AREAS COMUNES":
        return {
          dot: "bg-[#a855f7]",
          text: "text-[#a855f7]",
          border: "border-[#a855f7]/50",
          bg: "bg-[#231936]",
        };
      case "EXTERNO":
        return {
          dot: "bg-[#f59e0b]",
          text: "text-[#f59e0b]",
          border: "border-[#f59e0b]/50",
          bg: "bg-[#332210]",
        };
    }
  };

  /* ========================================================================= */
  /* SUBVIEW 1: MENU PRINCIPAL                                                  */
  /* ========================================================================= */
  if (activeSubView === "menu") {
    return (
      <div className="min-h-[82vh] flex flex-col items-center justify-center p-4">
        {/* Global standardized section header */}
        <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
          <div className="flex items-center gap-3 text-black">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <Route className="w-6 h-6 text-black" />
            </div>
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
              RECORRIDOS
            </h1>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <Route className="w-6 h-6 text-black" />
            </div>
          </div>
          <p className="text-xs md:text-sm text-black font-bold mt-1">
            Menú Principal
          </p>
        </div>

        <div className="w-full max-w-lg bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col gap-4">
            {/* BOTON 1: FORMULARIO (Sin clave) */}
            <button
              id="btn-menu-formulario-recorridos"
              type="button"
              onClick={() => {
                setActiveSubView("formulario");
                setExpandedCategory(null);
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
                  Registrar inspección de recorrido (Torre, Salones, Áreas Comunes, Externo)
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>

            {/* BOTON 2: HISTORIAL (Sin clave) */}
            <button
              id="btn-menu-historial-recorridos"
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
                  Visualizar bitácora de inspecciones y reportes para WhatsApp
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>

            {/* BOTON 3: ESTADISTICAS (Sin clave) */}
            <button
              id="btn-menu-estadistica-recorridos"
              type="button"
              onClick={() => setActiveSubView("estadistica")}
              className="group relative w-full flex items-center gap-4 p-4 sm:p-5 rounded-xl bg-transparent hover:bg-black border border-gray-400/40 hover:border-black transition-all duration-300 text-left cursor-pointer hover:shadow-lg"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-transparent border border-gray-500/30 text-black flex items-center justify-center group-hover:bg-black group-hover:text-white transition-all">
                <BarChart3 className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div className="flex-1">
                <div className="text-base sm:text-lg font-black text-black tracking-wider group-hover:text-white transition-colors uppercase">
                  ESTADÍSTICAS
                </div>
                <div className="text-xs text-gray-700 font-medium mt-0.5 group-hover:text-gray-400 transition-colors">
                  Métricas y volumen de inspecciones por recorrido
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

  /* ========================================================================= */
  /* SUBVIEW 2: FORMULARIO DE RECORRIDOS (Accordion por Categoría)            */
  /* ========================================================================= */
  if (activeSubView === "formulario") {
    const categories: RecorridoCategoria[] = directScannerSession
      ? [directScannerSession.category]
      : ["TORRE", "SALONES", "AREAS COMUNES", "EXTERNO"];

    return (
      <div
        className={
          directScannerSession
            ? "fixed inset-0 z-50 bg-[#e2e8f0] text-black overflow-y-auto antialiased font-sans animate-in fade-in duration-200"
            : "space-y-6 animate-in fade-in duration-200 relative pb-12"
        }
      >
        <div
          className={
            directScannerSession
              ? "p-3 sm:p-6 md:p-8 max-w-4xl mx-auto w-full space-y-6 pb-12"
              : "space-y-6"
          }
        >
        {/* Global Standardized Section Header */}
        <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
          <div className="flex items-center gap-3 text-black">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <FileSpreadsheet className="w-6 h-6 text-black" />
            </div>
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
              RECORRIDOS
            </h1>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <FileSpreadsheet className="w-6 h-6 text-black" />
            </div>
          </div>
          <p className="text-xs md:text-sm text-black font-bold mt-1">
            Formulario
          </p>
        </div>

        {/* Top bar with back button on left and QR on right */}
        {!standaloneFormOnly && !directScannerSession && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <button
              type="button"
              onClick={() => {
                setActiveSubView("menu");
                setExpandedCategory(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-red-500 stroke-[2.5]" />
              <span>Volver al Menú</span>
            </button>

            <div className="flex items-center gap-2.5">
              {/* Botón QR */}
              <button
                type="button"
                id="btn-recorridos-qr"
                onClick={() => setIsQrAuthOpen(true)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] hover:border-cyan-500/60 text-white text-xs md:text-sm font-black transition-all shadow-2xs cursor-pointer group"
                title="Ver Códigos QR de Recorridos"
              >
                <QrCode className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform stroke-[2.5]" />
                <span className="tracking-wider uppercase">QR</span>
              </button>
            </div>
          </div>
        )}

        {/* Categories Accordion inside light slate card */}
        <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 sm:p-8 shadow-xl space-y-4">
          {categories.map((cat) => {
            const isExpanded = expandedCategory === cat;
            const itemsList = RECORRIDO_ITEMS[cat];

            return (
              <div
                key={cat}
                className={`rounded-2xl border transition-all duration-300 overflow-hidden shadow-xs ${
                  isExpanded
                    ? "bg-[#cbd5e1] border-gray-400/80"
                    : "bg-[#dde5ed]/70 hover:bg-black border-gray-400/60 hover:border-black text-black hover:text-white"
                }`}
              >
                {/* Accordion Header / Trigger Button */}
                <div
                  className={`group w-full px-6 py-4.5 flex items-center justify-between text-left transition-colors ${
                    isExpanded
                      ? "bg-black text-white"
                      : "bg-transparent text-black group-hover:text-white"
                  }`}
                >
                  <span
                    onClick={() => {
                      if (directScannerSession) return;
                      if (categoryStarted[cat]) {
                        setExpandedCategory(isExpanded ? null : cat);
                      } else {
                        const activeCat = (Object.keys(categoryStarted) as RecorridoCategoria[]).find((c) => categoryStarted[c]);
                        if (activeCat && activeCat !== cat) {
                          showAppToast({
                            title: "RECORRIDO EN CURSO",
                            message: `Ya existe un recorrido en curso (${activeCat}). Debe registrar o reiniciar dicho recorrido para iniciar uno nuevo.`,
                            moduleLabel: "RECORRIDOS",
                            type: "warning",
                          });
                          return;
                        }
                        handleOpenScanner(cat, "INICIO");
                      }
                    }}
                    className={`text-base sm:text-lg font-black uppercase tracking-wide transition-colors flex-1 ${
                      directScannerSession ? "cursor-default" : "cursor-pointer"
                    } ${
                      isExpanded ? "text-white" : "text-black group-hover:text-white"
                    }`}
                  >
                    {cat} {categoryStarted[cat] && <span className={`text-xs font-extrabold ml-2 transition-colors ${isExpanded ? "text-emerald-400" : "text-emerald-700 group-hover:text-emerald-400"}`}>(INICIADO)</span>}
                  </span>

                  {!categoryStarted[cat] && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const activeCat = (Object.keys(categoryStarted) as RecorridoCategoria[]).find((c) => categoryStarted[c]);
                        if (activeCat && activeCat !== cat) {
                          showAppToast({
                            title: "RECORRIDO EN CURSO",
                            message: `Ya existe un recorrido en curso (${activeCat}). Debe registrar o reiniciar dicho recorrido para iniciar uno nuevo.`,
                            moduleLabel: "RECORRIDOS",
                            type: "warning",
                          });
                          return;
                        }
                        handleOpenScanner(cat, "INICIO", e);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-black hover:bg-gray-900 text-white border border-gray-700 font-bold text-xs shadow-md flex items-center gap-2 transition-all shrink-0 cursor-pointer"
                      title="Escanear Código QR de Inicio obligatorio"
                    >
                      <Camera className="w-4 h-4 text-white stroke-[2.5]" />
                      <span>Escanear QR Inicio</span>
                    </button>
                  )}
                </div>

                {/* Expanded Form */}
                {isExpanded && (
                  <form
                    onSubmit={(e) => handleSubmitForm(e, cat)}
                    noValidate
                    className="p-6 pt-4 border-t border-gray-800 space-y-5 bg-[#cbd5e1] text-black"
                  >
                    <div className="border-b border-gray-400/60 pb-3">
                      <h3 className="text-base sm:text-lg font-black text-black uppercase tracking-wider">
                        FORMULARIO DE {cat}
                      </h3>
                      <p className="text-xs sm:text-sm text-gray-700 font-medium">
                        Marque cada punto como Sin Novedad o especifique la novedad observada.
                      </p>
                    </div>

                    {/* Error Banner */}
                    {formError && (
                      <div className="p-3 bg-red-950/80 border border-red-500 rounded-xl text-red-200 text-xs font-semibold flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}

                    {/* Responsable */}
                    <div className="group bg-[#dde5ed]/70 hover:bg-black border border-gray-400/60 hover:border-black p-4 rounded-xl space-y-2 transition-all duration-200">
                      <label className="block text-xs font-black text-black group-hover:text-white uppercase tracking-wider transition-colors">
                        RESPONSABLE
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          list="recorridos-colaboradores-list"
                          value={formResponsable}
                          onChange={(e) => {
                            setFormResponsable(e.target.value.toUpperCase());
                            if (formError) setFormError(null);
                          }}
                          placeholder="Seleccione o escriba un responsable..."
                          className="w-full bg-white border border-gray-400 rounded-xl px-4 py-3 text-sm text-black font-bold focus:outline-none focus:border-black transition-colors uppercase placeholder-gray-500"
                        />
                        <datalist id="recorridos-colaboradores-list">
                          {effectiveDirectory.map((item) => (
                            <option key={item.id} value={item.nombre} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    {/* Items List */}
                    <div className="space-y-3">
                      {itemsList.map((itemName) => {
                        const itemState = formItems[itemName] || { hasNovedad: false, hasObservacion: false, novedadTexto: "", observacionTexto: "" };
                        const isNota = itemName.trim().toUpperCase() === "NOTA";
                        const isNovedad = !isNota && !!itemState.hasNovedad;
                        const isObservacion = !!itemState.hasObservacion;
                        const isSinNovedad = !isNovedad && !isObservacion;
                        const hasDetail = isNovedad || isObservacion;
                        const itemPhoto = itemPhotos[itemName] || null;

                        return (
                          <div
                            key={itemName}
                            className={`p-4 rounded-xl border transition-all duration-200 group ${
                              hasDetail
                                ? "bg-black text-white border-black shadow-md"
                                : "bg-[#dde5ed]/70 hover:bg-black border-gray-400/60 hover:border-black text-black hover:text-white"
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                              <span className={`text-xs sm:text-sm font-black uppercase tracking-wide transition-colors flex-1 min-w-0 ${
                                hasDetail ? "text-white" : "text-black group-hover:text-white"
                              }`}>
                                {itemName}
                              </span>

                              <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0">
                                {/* Choices: SIN NOVEDAD vs NOVEDAD vs OBSERVACIÓN (stacked on mobile left, horizontal on desktop right) */}
                                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1.5 sm:gap-4 order-1 sm:order-2">
                                  <button
                                    type="button"
                                    onClick={() => handleSetSinNovedad(itemName)}
                                    className="flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none py-1 px-1.5 rounded-lg hover:bg-white/10 transition-colors"
                                  >
                                    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all ${
                                      isSinNovedad
                                        ? "border-black group-hover:border-white bg-transparent"
                                        : (hasDetail ? "border-gray-500 bg-transparent" : "border-gray-400 bg-transparent opacity-60")
                                    }`}>
                                      {isSinNovedad && <span className="w-2 h-2 rounded-full bg-black group-hover:bg-white" />}
                                    </span>
                                    <span className={`transition-colors whitespace-nowrap ${
                                      isSinNovedad
                                        ? (hasDetail ? "text-white font-black" : "text-black font-black group-hover:text-white")
                                        : (hasDetail ? "text-white font-black" : "text-black group-hover:text-white")
                                    }`}>
                                      SIN NOVEDAD
                                    </span>
                                  </button>

                                  {!isNota && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleNovedad(itemName)}
                                      className="flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none py-1 px-1.5 rounded-lg hover:bg-rose-500/10 transition-colors"
                                    >
                                      <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all ${
                                        isNovedad
                                          ? "border-rose-500 bg-transparent"
                                          : "border-gray-400 bg-transparent opacity-60"
                                      }`}>
                                        {isNovedad && <span className="w-2 h-2 rounded-full bg-rose-500" />}
                                      </span>
                                      <span className={`transition-colors whitespace-nowrap ${
                                        isNovedad ? "text-rose-400 font-black" : (hasDetail ? "text-white" : "text-black group-hover:text-rose-400")
                                      }`}>
                                        NOVEDAD
                                      </span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleToggleObservacion(itemName)}
                                    className="flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none py-1 px-1.5 rounded-lg hover:bg-amber-500/10 transition-colors"
                                  >
                                    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all ${
                                      isObservacion
                                        ? "border-amber-500 bg-transparent"
                                        : "border-gray-400 bg-transparent opacity-60"
                                    }`}>
                                      {isObservacion && <span className="w-2 h-2 rounded-full bg-amber-500" />}
                                    </span>
                                    <span className={`transition-colors whitespace-nowrap ${
                                      isObservacion ? "text-amber-400 font-black" : (hasDetail ? "text-white" : "text-black group-hover:text-amber-400")
                                    }`}>
                                      OBSERVACIÓN
                                    </span>
                                  </button>
                                </div>

                                {/* Per-item photo slot (right on mobile, left of SIN NOVEDAD on desktop) */}
                                <div className="order-2 sm:order-1 shrink-0">
                                  <div
                                    onClick={() => {
                                      if (itemPhoto) {
                                        setExpandedFormPhoto({ url: itemPhoto, itemName });
                                        setFormPhotoZoom(1);
                                      } else {
                                        setActiveCameraItem(itemName);
                                      }
                                    }}
                                    title={itemPhoto ? `Ampliar foto de ${itemName}` : `Tomar o cargar foto de ${itemName}`}
                                    className={`relative w-[76px] h-[76px] sm:w-[76px] sm:h-[44px] rounded-lg border border-dashed overflow-hidden flex items-center justify-center cursor-pointer transition-all group/photo ${
                                      itemPhoto
                                        ? "border-gray-500 bg-black shadow-xs"
                                        : hasDetail
                                          ? "border-gray-600 hover:border-white bg-black text-gray-300 hover:text-white"
                                          : "border-gray-500/70 bg-white/40 group-hover:bg-black group-hover:border-gray-500 hover:border-white! text-gray-700 group-hover:text-gray-300 hover:text-white!"
                                    }`}
                                  >
                                    {itemPhoto ? (
                                      <>
                                        <img
                                          src={itemPhoto}
                                          alt={`Foto ${itemName}`}
                                          className="w-full h-full object-cover"
                                        />
                                        <div className="hidden sm:flex absolute inset-0 bg-black/0 group-hover/photo:bg-black/45 transition-colors items-center justify-center pointer-events-none">
                                          <ZoomIn className="w-4 h-4 text-cyan-400 opacity-0 group-hover/photo:opacity-100 transition-opacity" />
                                        </div>
                                        <div
                                          className="sm:hidden absolute bottom-1 right-1 bg-black/75 text-white p-0.5 rounded pointer-events-none"
                                          title="Tocar para ampliar"
                                        >
                                          <Maximize2 className="w-2.5 h-2.5" />
                                        </div>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            handleRemoveItemPhoto(itemName);
                                          }}
                                          className="absolute top-0.5 right-0.5 w-4 h-4 bg-red-600 hover:bg-red-700 text-white rounded-full flex items-center justify-center shadow-md cursor-pointer transition-transform hover:scale-110 z-10"
                                          title="Eliminar foto"
                                        >
                                          <X className="w-2.5 h-2.5 stroke-[3]" />
                                        </button>
                                      </>
                                    ) : (
                                      <Camera className="w-5 h-5 sm:w-4 sm:h-4 stroke-[2] transition-transform group-hover/photo:scale-110" />
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Text dialog when NOVEDAD is checked */}
                            {!isNota && isNovedad && (
                              <div className="mt-3.5 pt-3 border-t border-gray-800 space-y-1.5 animate-in fade-in duration-150">
                                <label className="block text-[11px] font-black text-rose-400 uppercase tracking-wider">
                                  NOVEDAD (OBLIGATORIA)
                                </label>
                                <textarea
                                  required
                                  rows={2}
                                  value={itemState.novedadTexto}
                                  onChange={(e) => handleNovedadTextChange(itemName, e.target.value)}
                                  placeholder="Describa la novedad detalladamente..."
                                  className="w-full bg-[#121318] border border-rose-500/80 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-rose-400 transition-colors placeholder-gray-400 resize-none font-sans"
                                />
                              </div>
                            )}

                            {/* Text dialog when OBSERVACIÓN is checked */}
                            {isObservacion && (
                              <div className="mt-3.5 pt-3 border-t border-gray-800 space-y-1.5 animate-in fade-in duration-150">
                                <label className="block text-[11px] font-black text-amber-400 uppercase tracking-wider">
                                  OBSERVACIÓN (OBLIGATORIA)
                                </label>
                                <textarea
                                  required
                                  rows={2}
                                  value={itemState.observacionTexto}
                                  onChange={(e) => handleObservacionTextChange(itemName, e.target.value)}
                                  placeholder="Describa la observación detalladamente..."
                                  className="w-full bg-[#121318] border border-amber-500/80 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-400 transition-colors placeholder-gray-400 resize-none font-sans"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Bottom Action Buttons */}
                    <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-gray-400/60">
                      <button
                        type="button"
                        onClick={() => {
                          draftClearedRef.current = true;
                          dirtyPhotoItemsRef.current.clear();
                          clearRecorridosDraft().catch(() => {});
                          setCategoryStarted((prev) => ({ ...prev, [cat]: false }));
                          setCategoryClosed((prev) => ({ ...prev, [cat]: false }));
                          setCategoryStartTimes((prev) => ({ ...prev, [cat]: "" }));
                          setCategoryCloseTimes((prev) => ({ ...prev, [cat]: "" }));
                          setExpandedCategory(null);
                          setFormResponsable("");
                          setFormItems({});
                          setFormError(null);
                          setItemPhotos({});
                          if (directScannerSession) {
                            onExitDirectScannerSession?.();
                          }
                        }}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs md:text-sm font-bold border bg-[#1c1d22] hover:bg-[#252830] text-white border-[#2b2d35] cursor-pointer shadow-xs transition-all"
                      >
                        <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                        <span>Reiniciar</span>
                      </button>

                      {!categoryClosed[cat] ? (
                        <button
                          type="button"
                          onClick={() => handleOpenScanner(cat, "CIERRE")}
                          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs md:text-sm font-bold bg-black hover:bg-gray-900 text-white border border-gray-700 cursor-pointer shadow-md transition-all"
                        >
                          <Camera className="w-4 h-4 text-white stroke-[2.5]" />
                          <span>Escanear QR de Cierre</span>
                        </button>
                      ) : (
                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs md:text-sm font-bold border border-gray-700 shadow-md transition-all animate-in fade-in ${
                            isSubmitting
                              ? "bg-gray-700 text-gray-300 cursor-not-allowed"
                              : "bg-black hover:bg-gray-800 text-white cursor-pointer"
                          }`}
                        >
                          <Check className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
                          <span>{isSubmitting ? "Guardando..." : "Registrar"}</span>
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>

        {/* Modal de Códigos QR Predeterminados */}
        <RecorridosQrModal
          isOpen={isQrModalOpen}
          onClose={() => setIsQrModalOpen(false)}
        />

        <RecorridosCameraModal
          isOpen={activeCameraItem !== null}
          onClose={() => setActiveCameraItem(null)}
          onCapture={(dataUrl) => {
            if (activeCameraItem !== null) {
              updateItemPhoto(activeCameraItem, dataUrl);
              setActiveCameraItem(null);
            }
          }}
          title={`Tomar Foto - ${activeCameraItem || ""}`}
        />

        {/* Lightbox / Expanded Detail Modal for Taken Form Photos */}
        {expandedFormPhoto && (() => {
          const orderedItems = expandedCategory
            ? RECORRIDO_ITEMS[expandedCategory] || []
            : Object.keys(itemPhotos);
          const takenList = orderedItems
            .map((name) => {
              const url = itemPhotos[name];
              return url ? { url, itemName: name } : null;
            })
            .filter((item): item is { url: string; itemName: string } => item !== null);
          const currentPos = takenList.findIndex((item) => item.itemName === expandedFormPhoto.itemName);
          const hasPrev = currentPos > 0;
          const hasNext = currentPos >= 0 && currentPos < takenList.length - 1;

          return (
            <div
              className="fixed inset-0 z-80 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
              onClick={() => {
                setExpandedFormPhoto(null);
                setFormPhotoZoom(1);
              }}
            >
              <div
                className="relative max-w-4xl max-h-[92vh] w-full flex flex-col bg-[#1c1d22] border border-gray-700 rounded-2xl overflow-hidden shadow-2xl p-3 sm:p-4 text-white"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-full flex flex-wrap items-center justify-between gap-2 pb-3 px-2 border-b border-gray-700/80 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-black text-white uppercase tracking-wider">
                      {expandedFormPhoto.itemName} • {expandedCategory || "EVIDENCIA"}
                    </span>
                    {takenList.length > 1 && (
                      <div className="flex items-center gap-1 ml-1">
                        <button
                          type="button"
                          disabled={!hasPrev}
                          onClick={() => {
                            if (hasPrev) {
                              setExpandedFormPhoto(takenList[currentPos - 1]);
                              setFormPhotoZoom(1);
                            }
                          }}
                          className="p-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:pointer-events-none text-white rounded-lg transition-all cursor-pointer"
                          title="Foto anterior"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={!hasNext}
                          onClick={() => {
                            if (hasNext) {
                              setExpandedFormPhoto(takenList[currentPos + 1]);
                              setFormPhotoZoom(1);
                            }
                          }}
                          className="p-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:pointer-events-none text-white rounded-lg transition-all cursor-pointer"
                          title="Foto siguiente"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      disabled={formPhotoZoom <= 1}
                      onClick={() => setFormPhotoZoom((z) => Math.max(1, +(z - 0.5).toFixed(2)))}
                      className="p-2 bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:pointer-events-none text-white rounded-xl transition-all cursor-pointer"
                      title="Alejar"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormPhotoZoom(1)}
                      className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-mono font-bold transition-all cursor-pointer min-w-[54px]"
                      title="Restablecer zoom"
                    >
                      {Math.round(formPhotoZoom * 100)}%
                    </button>
                    <button
                      type="button"
                      disabled={formPhotoZoom >= 3}
                      onClick={() => setFormPhotoZoom((z) => Math.min(3, +(z + 0.5).toFixed(2)))}
                      className="p-2 bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:pointer-events-none text-white rounded-xl transition-all cursor-pointer"
                      title="Acercar"
                    >
                      <ZoomIn className="w-4 h-4 text-cyan-400" />
                    </button>
                  </div>
                </div>

                <div className="overflow-auto max-h-[70vh] w-full rounded-xl bg-black/70 p-2">
                  <div className="min-w-full min-h-full flex items-center justify-center">
                    <img
                      src={expandedFormPhoto.url}
                      alt={`Evidencia ${expandedFormPhoto.itemName}`}
                      onClick={() => setFormPhotoZoom((z) => (z > 1 ? 1 : 2))}
                      title={formPhotoZoom > 1 ? "Clic para restablecer tamaño" : "Clic para hacer zoom"}
                      style={
                        formPhotoZoom > 1
                          ? { width: `${formPhotoZoom * 100}%`, maxWidth: "none" }
                          : undefined
                      }
                      className={`${
                        formPhotoZoom > 1
                          ? "h-auto rounded-lg shadow-lg cursor-zoom-out select-none"
                          : "max-w-full max-h-[68vh] object-contain rounded-lg shadow-lg cursor-zoom-in select-none"
                      }`}
                    />
                  </div>
                </div>

                <div className="w-full flex justify-end pt-3 mt-3 border-t border-gray-700/80">
                  <button
                    type="button"
                    onClick={() => {
                      setExpandedFormPhoto(null);
                      setFormPhotoZoom(1);
                    }}
                    className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#252830] hover:bg-[#2e323d] text-white text-xs font-bold transition-all cursor-pointer border border-gray-600 shadow-xs"
                  >
                    <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                    <span>Cerrar</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Modal de Clave para Códigos QR de Recorridos */}
        <AccessPinModal
          isOpen={isQrAuthOpen}
          onClose={() => setIsQrAuthOpen(false)}
          onSuccess={() => {
            setIsQrModalOpen(true);
          }}
          title="Acceso a Códigos QR – Recorridos"
          description="Ingrese la clave autorizada para visualizar los códigos QR de recorridos."
          validPins={[
            config?.claveQrRecorridos || "VALQUIRIA",
            config?.claveMaster || "VALQUIRIA",
          ]}
        />

        {/* Scanner Modal for Start & Close QRs */}
        <CameraScannerModal
          isOpen={scannerModal.isOpen}
          onClose={() => setScannerModal({ isOpen: false, category: null, type: null })}
          onScanQR={handleScanResult}
          title={`Escanear QR de ${scannerModal.type || ""} - ${scannerModal.category || ""}`}
          simulationData={getSimulationData()}
        />

        {/* Report Inspection Modal (Immediately displayed when inspection is registered) */}
        {viewingRecord && (
          <InspectionReportModal
            record={viewingRecord}
            onClose={() => {
              setViewingRecord(null);
              if (directScannerSession) {
                onExitDirectScannerSession?.();
              }
            }}
            onCopy={handleCopyWhatsApp}
            copiedSuccess={copiedSuccess}
            hideEdit={true}
          />
        )}
        </div>
      </div>
    );
  }

  /* ========================================================================= */
  /* SUBVIEW 3: HISTORIAL DE RECORRIDOS                                        */
  /* ========================================================================= */
  if (activeSubView === "historial") {
    return (
      <div className="space-y-6 animate-in fade-in duration-200 relative pb-12">
        {/* History Filter Button (ONLY inside Historial) - Todo el Historial / Calendario */}
        <div className="hidden md:flex absolute top-0 right-0 z-20 items-center gap-3">
          <button
            type="button"
            onClick={onOpenDateSettings}
            disabled={categoryRecordsCount === 0}
            title={categoryRecordsCount === 0 ? "No hay datos en el historial" : formatMonthSpanish(selectedMonth)}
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
            disabled={categoryRecordsCount === 0}
            title={categoryRecordsCount === 0 ? "No hay datos en el historial" : formatMonthSpanish(selectedMonth)}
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
              RECORRIDOS
            </h1>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <History className="w-6 h-6 text-black" />
            </div>
          </div>
          <p className="text-xs md:text-sm text-black font-bold mt-1">
            Historial
          </p>
        </div>

        {/* Top bar with back button */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <button
            type="button"
            onClick={() => setActiveSubView("menu")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Volver al Menú</span>
          </button>
        </div>

        {/* History Header & Actions Container (Exact match to Gasoil / Gasolina: bg-[#cbd5e1]) */}
        <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 md:p-8 mb-5 shadow-xs">
          <SectionHeader
            title="REGISTRO DE HISTORIAL"
            subtitle="Busca y visualiza todos los registros."
            records={filteredRecords}
            fileName="Recorridos"
            onNew={() => setActiveSubView("formulario")}
            hideNewButton={true}
            onDownload={() => setIsDownloadModalOpen(true)}
            onDeleteAll={() => setIsDeleteAllModalOpen(true)}
            isDeleteDisabled={isActionDisabled}
            isDownloadDisabled={isActionDisabled}
          />

          {/* Search bar and Category filter (manteniendo el botón/selector intacto como pidió el usuario en cuadro morado) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-5">
            <div className="flex-1">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por responsable, resumen o fecha (DD/MM/YY)..."
                className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-3 text-xs md:text-sm focus:outline-none focus:border-gray-500 placeholder-slate-600 font-semibold uppercase"
              />
            </div>


          </div>

          {/* 5 KPI Metric Cards - Idénticos a Estadística de recorridos (cuadro amarillo) */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4 mb-5">
            {/* 1. TOTAL GENERAL */}
            <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
              <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
                <span>TOTAL GENERAL</span>
                <Route className="w-5 h-5 text-[#f97316]" />
              </div>
              <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
                {historialTotalGeneral}
              </div>
            </div>

            {/* 2. TOTAL TORRE */}
            <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
              <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
                <span>TOTAL TORRE</span>
                <Building className="w-5 h-5 text-[#22c55e]" />
              </div>
              <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
                {historialTotalTorre}
              </div>
            </div>

            {/* 3. TOTAL SALONES */}
            <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
              <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
                <span>TOTAL SALONES</span>
                <DoorOpen className="w-5 h-5 text-[#ef4444]" />
              </div>
              <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
                {historialTotalSalones}
              </div>
            </div>

            {/* 4. TOTAL ÁREAS COMUNES */}
            <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
              <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
                <span>TOTAL ÁREAS COMUNES</span>
                <Building className="w-5 h-5 text-[#a855f7]" />
              </div>
              <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
                {historialTotalAreasComunes}
              </div>
            </div>

            {/* 5. TOTAL EXTERNO */}
            <div className="col-span-2 md:col-span-1 bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
              <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
                <span>TOTAL EXTERNO</span>
                <Trees className="w-5 h-5 text-[#f59e0b]" />
              </div>
              <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
                {historialTotalExterno}
              </div>
            </div>
          </div>

          {/* Table of Records - Exact match to Gasoil / Gasolina */}
          <div className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm">
            <table className="w-full text-left text-xs md:text-sm">
              <thead className="text-black border-b-2 border-gray-900 text-xs md:text-sm font-black">
                <tr>
                  <th className="py-3.5 px-4">Fecha y Hora</th>
                  <th className="py-3.5 px-4">Recorrido</th>
                  <th className="py-3.5 px-4">Responsable</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-400/60 text-black font-medium">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-gray-600 font-bold">
                      No se encontraron registros de recorridos.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec) => {
                    const cColor = getCategoryColor(rec.categoria);
                    const novCount = (rec.detalles || []).filter((d) => d.hasNovedad || d.estado === "NOVEDAD" || d.estado === "NOVEDAD Y OBSERVACIÓN" || !!d.novedadTexto).length;
                    const obsCount = (rec.detalles || []).filter((d) => d.hasObservacion || d.estado === "OBSERVACIÓN" || (d.estado as string) === "OBSERVACION" || d.estado === "NOVEDAD Y OBSERVACIÓN" || !!d.observacionTexto).length;

                    return (
                      <tr key={rec.id} className="hover:bg-gray-300 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold whitespace-nowrap text-black">
                          {rec.fechaHora || `${rec.fecha} - ${rec.hora}`}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${cColor.bg} ${cColor.text} border ${cColor.border} shadow-2xs`}>
                              <span className={`w-2 h-2 rounded-full ${cColor.dot}`} />
                              {rec.categoria}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-black text-black uppercase whitespace-nowrap">
                          {rec.responsable || "---"}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2.5">
                            {/* Action 1: Reporte de Inspección */}
                            <button
                              type="button"
                              onClick={() => setViewingRecord(rec)}
                              className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                              title="Reporte de inspección"
                            >
                              <FileText className="w-4 h-4 text-blue-400 stroke-[2.5]" />
                            </button>

                            {/* Action 2: Eliminar */}
                            <button
                              type="button"
                              onClick={() => setDeleteSingleId(rec.id || null)}
                              className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                              title="Eliminar registro"
                            >
                              <Trash2 className="w-4 h-4 text-red-500 stroke-[2.5]" />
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

        {/* Report Inspection Modal */}
        {viewingRecord && (
          <InspectionReportModal
            record={viewingRecord}
            onClose={() => setViewingRecord(null)}
            onCopy={handleCopyWhatsApp}
            copiedSuccess={copiedSuccess}
            onEdit={() => {
              setPendingEditRecord(viewingRecord);
              setViewingRecord(null);
            }}
          />
        )}

        {/* Edit Access PIN Modal */}
        <DeletePinModal
          isOpen={!!pendingEditRecord}
          onClose={() => setPendingEditRecord(null)}
          onConfirm={() => {
            if (pendingEditRecord) {
              setEditingRecord(pendingEditRecord);
              setPendingEditRecord(null);
            }
          }}
          title="Confirmar Modificación"
          description="Para editar este registro de recorrido, ingrese la clave de edición."
          confirmText="Continuar"
          confirmVariant="dark"
          masterPin={config?.claveEditar || "VALQUIRIA"}
          validPins={[config?.claveEditar || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
          icon={<Edit2 className="w-4 h-4 text-orange-500" />}
        />

        {/* Edit Inspection Record Modal */}
        {editingRecord && (
          <EditInspectionModal
            record={editingRecord}
            directory={directory}
            onClose={() => setEditingRecord(null)}
            onSave={async (id, updates) => {
              await onUpdateRecord(id, updates);
              setEditingRecord(null);
              showAppToast({
                title: "REGISTRO ACTUALIZADO",
                message: "Inspección de recorrido actualizada correctamente.",
                moduleLabel: "RECORRIDOS",
                type: "success",
              });
            }}
          />
        )}

        {/* Delete Single Record PIN Modal */}
        <DeletePinModal
          isOpen={!!deleteSingleId}
          onClose={() => setDeleteSingleId(null)}
          onConfirm={async () => {
            if (deleteSingleId) {
              await onDeleteRecord(deleteSingleId);
              setDeleteSingleId(null);
              showAppToast({
                title: "REGISTRO ELIMINADO",
                message: "La inspección ha sido eliminada.",
                moduleLabel: "RECORRIDOS",
                type: "info",
              });
            }
          }}
          title="Eliminar Inspección de Recorrido"
          description="Para eliminar este registro de recorrido, ingrese la clave autorizada."
          masterPin={config?.claveBorrarDatos || "VALQUIRIA"}
          validPins={[
            config?.claveBorrarDatos || "VALQUIRIA",
            config?.claveMaster || "VALQUIRIA",
          ]}
        />

        {/* Delete All Records PIN Modal */}
        <DeletePinModal
          isOpen={isDeleteAllModalOpen}
          onClose={() => setIsDeleteAllModalOpen(false)}
          onConfirm={() => {
            onDeleteAll();
            setIsDeleteAllModalOpen(false);
          }}
          title="Eliminar Todo el Historial de Recorridos"
          description="Esta acción eliminará permanentemente todas las inspecciones de recorridos. Ingrese la clave de seguridad."
          masterPin={config?.claveBorrarDatos || "VALQUIRIA"}
          validPins={[config?.claveBorrarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        />

        {/* Download Excel PIN Modal */}
        <DeletePinModal
          isOpen={isDownloadModalOpen}
          onClose={() => setIsDownloadModalOpen(false)}
          onConfirm={() => {
            handleDownloadExcel();
            setIsDownloadModalOpen(false);
          }}
          title="Confirmar Descarga de Historial"
          description="Ingrese la clave autorizada para descargar la bitácora de recorridos en formato Excel."
          confirmText="Descargar"
          confirmVariant="dark"
          masterPin={config?.claveDescargarDatos || "VALQUIRIA"}
          validPins={[
            config?.claveDescargarDatos || "VALQUIRIA",
            config?.claveRecorridos || "VALQUIRIA",
            config?.claveMaster || "VALQUIRIA",
          ]}
          icon={<Download className="w-4 h-4 text-orange-500 stroke-[2.5]" />}
        />
      </div>
    );
  }

  /* ========================================================================= */
  /* SUBVIEW 4: ESTADISTICAS                                                   */
  /* ========================================================================= */
  if (activeSubView === "estadistica") {
    return (
      <div className="space-y-6 animate-in fade-in duration-200 relative pb-12">
        {/* Statistics Filter Button - Sincronizado con Historial */}
        <div className="hidden md:flex absolute top-0 right-0 z-20 items-center gap-3">
          <button
            type="button"
            onClick={onOpenDateSettings}
            disabled={categoryRecordsCount === 0}
            title={categoryRecordsCount === 0 ? "No hay datos en el historial" : formatMonthSpanish(selectedMonth)}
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
            disabled={categoryRecordsCount === 0}
            title={categoryRecordsCount === 0 ? "No hay datos en el historial" : formatMonthSpanish(selectedMonth)}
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
              <BarChart3 className="w-6 h-6 text-black" />
            </div>
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
              RECORRIDOS
            </h1>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <BarChart3 className="w-6 h-6 text-black" />
            </div>
          </div>
          <p className="text-xs md:text-sm text-black font-bold mt-1">
            Estadísticas
          </p>
        </div>

        {/* Top Bar with back button */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <button
            type="button"
            onClick={() => setActiveSubView("menu")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Volver al Menú</span>
          </button>
        </div>

        {/* Row of 5 KPI Cards styled after ToyotaView / Gasoil / Gasolina */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          {/* 1. TOTAL GENERAL */}
          <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
            <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
              <span>TOTAL GENERAL</span>
              <Route className="w-5 h-5 text-[#f97316]" />
            </div>
            <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
              {totalGeneral}
            </div>
          </div>

          {/* 2. TOTAL TORRE */}
          <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
            <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
              <span>TOTAL TORRE</span>
              <Building className="w-5 h-5 text-[#22c55e]" />
            </div>
            <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
              {totalTorre}
            </div>
          </div>

          {/* 3. TOTAL SALONES */}
          <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
            <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
              <span>TOTAL SALONES</span>
              <DoorOpen className="w-5 h-5 text-[#ef4444]" />
            </div>
            <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
              {totalSalones}
            </div>
          </div>

          {/* 4. TOTAL ÁREAS COMUNES */}
          <div className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
            <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
              <span>TOTAL ÁREAS COMUNES</span>
              <Building className="w-5 h-5 text-[#a855f7]" />
            </div>
            <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
              {totalAreasComunes}
            </div>
          </div>

          {/* 5. TOTAL EXTERNO */}
          <div className="col-span-2 md:col-span-1 bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-5 flex flex-col justify-between shadow-md">
            <div className="flex items-center justify-between text-gray-300 text-[10px] md:text-[11px] font-bold tracking-wide uppercase">
              <span>TOTAL EXTERNO</span>
              <Trees className="w-5 h-5 text-[#f59e0b]" />
            </div>
            <div className="text-xl md:text-2xl font-black text-gray-100 mt-3 font-mono">
              {totalExterno}
            </div>
          </div>
        </div>

        {/* Chart 1: ESTADÍSTICA DE FLUJO MENSUAL (Exact matching Gasoil/Gasolina) */}
        <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-5 sm:p-7 mb-8 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-lg sm:text-xl font-black text-black uppercase tracking-wider">
                ESTADÍSTICA DE FLUJO MENSUAL
              </h3>
              <p className="text-xs text-gray-700 mt-0.5 font-medium">
                Filtre por categoría específica para visualizar únicamente el flujo seleccionado.
              </p>
            </div>

            {/* Selector de Categoría Específica - 5 Marcadores Exactos */}
            <div className="flex flex-wrap items-center gap-1.5 bg-gray-300/80 p-1 rounded-xl border border-gray-400">
              {[
                { id: "TODOS", label: "TODOS" },
                { id: "TORRE", label: "TOTAL TORRE" },
                { id: "SALONES", label: "TOTAL SALONES" },
                { id: "AREAS COMUNES", label: "TOTAL ÁREAS COMUNES" },
                { id: "EXTERNO", label: "TOTAL EXTERNO" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatsFilter(f.id as any)}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] sm:text-xs font-bold transition-all cursor-pointer ${
                    statsFilter === f.id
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
                    {Math.round(maxStatValue * ratio)}
                  </span>
                  <div className="flex-1 h-[1px] bg-gray-300" />
                </div>
              ))}
            </div>

            {/* Bars representation */}
            {monthlyStatsData.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-gray-500 font-black uppercase text-[11px] tracking-widest bg-gray-50/50 rounded-lg border border-dashed border-gray-300">
                Seleccione un mes para ver el flujo diario
              </div>
            ) : (
              <div
                className={`relative z-10 w-full h-full pt-4 pl-10 pr-2 flex items-end ${
                  monthlyStatsData.length <= 10 ? "justify-center gap-3 sm:gap-6" : "justify-between gap-1"
                }`}
              >
                {monthlyStatsData.map((d) => {
                  const isFewDays = monthlyStatsData.length <= 5;
                  const isMediumDays = monthlyStatsData.length <= 12;
                  const barWidthClass = isFewDays
                    ? statsFilter === "TODOS"
                      ? "w-4 sm:w-6"
                      : "w-6 sm:w-10"
                    : isMediumDays
                    ? statsFilter === "TODOS"
                      ? "w-2.5 sm:w-3.5"
                      : "w-4 sm:w-6"
                    : statsFilter === "TODOS"
                    ? "w-1.5"
                    : "w-2.5";

                  return (
                    <div
                      key={d.day}
                      onMouseEnter={() => setHoveredDayData(d)}
                      onMouseLeave={() => setHoveredDayData(null)}
                      onClick={() => setHoveredDayData(d)}
                      className={`${
                        monthlyStatsData.length <= 10 ? "w-14 sm:w-20" : "flex-1"
                      } flex flex-col items-center h-full justify-end group cursor-pointer`}
                    >
                      <div className="w-full flex items-end justify-center gap-[2px] h-full">
                        {/* Bar 1: TORRE (Emerald) */}
                        {(statsFilter === "TODOS" || statsFilter === "TORRE") && d.torre > 0 && (
                          <div
                            className={`${barWidthClass} bg-[#22c55e] rounded-t-xs hover:brightness-125 transition-all`}
                            style={{ height: `${Math.min(100, Math.max(4, (d.torre / maxStatValue) * 100))}%` }}
                            title={`Torre: ${d.torre}`}
                          />
                        )}
                        {/* Bar 2: SALONES (Red) */}
                        {(statsFilter === "TODOS" || statsFilter === "SALONES") && d.salones > 0 && (
                          <div
                            className={`${barWidthClass} bg-[#ef4444] rounded-t-xs hover:brightness-125 transition-all`}
                            style={{ height: `${Math.min(100, Math.max(4, (d.salones / maxStatValue) * 100))}%` }}
                            title={`Salones: ${d.salones}`}
                          />
                        )}
                        {/* Bar 3: ÁREAS COMUNES (Purple) */}
                        {(statsFilter === "TODOS" || statsFilter === "AREAS COMUNES") && d.areasComunes > 0 && (
                          <div
                            className={`${barWidthClass} bg-[#a855f7] rounded-t-xs hover:brightness-125 transition-all`}
                            style={{ height: `${Math.min(100, Math.max(4, (d.areasComunes / maxStatValue) * 100))}%` }}
                            title={`Áreas Comunes: ${d.areasComunes}`}
                          />
                        )}
                        {/* Bar 4: EXTERNO (Amber) */}
                        {(statsFilter === "TODOS" || statsFilter === "EXTERNO") && d.externo > 0 && (
                          <div
                            className={`${barWidthClass} bg-[#f59e0b] rounded-t-xs hover:brightness-125 transition-all`}
                            style={{ height: `${Math.min(100, Math.max(4, (d.externo / maxStatValue) * 100))}%` }}
                            title={`Externo: ${d.externo}`}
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

            {/* Hover Tooltip matching the 4 markers */}
            {hoveredDayData && (() => {
              const hasAnyVisible = (() => {
                if (statsFilter === "TORRE") return hoveredDayData.torre > 0;
                if (statsFilter === "SALONES") return hoveredDayData.salones > 0;
                if (statsFilter === "AREAS COMUNES") return hoveredDayData.areasComunes > 0;
                if (statsFilter === "EXTERNO") return hoveredDayData.externo > 0;
                return (
                  hoveredDayData.torre > 0 ||
                  hoveredDayData.salones > 0 ||
                  hoveredDayData.areasComunes > 0 ||
                  hoveredDayData.externo > 0
                );
              })();

              return (
                <div
                  className={`absolute top-4 ${
                    monthlyStatsData.findIndex((it) => it.day === hoveredDayData.day) >= monthlyStatsData.length / 2
                      ? "left-12 sm:left-16"
                      : "right-4"
                  } z-20 bg-[#121316] border border-[#24262c] rounded-xl p-3 shadow-2xl min-w-[200px] pointer-events-none transition-all`}
                >
                  <div className="font-black text-white text-sm mb-2 leading-none flex items-center justify-between">
                    <span>Día {hoveredDayData.day}</span>
                    {statsFilter !== "TODOS" && (
                      <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest bg-gray-800 px-2 py-0.5 rounded">
                        TOTAL {statsFilter}
                      </span>
                    )}
                  </div>

                  {!hasAnyVisible ? (
                    <p className="text-[11px] text-gray-400 italic">
                      Sin actividad registrada para este marcador
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {/* 1. TORRE */}
                      {(statsFilter === "TODOS" || statsFilter === "TORRE") && hoveredDayData.torre > 0 && (
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#22c55e] shrink-0" />
                            <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wide">
                              TOTAL TORRE
                            </span>
                          </div>
                          <span className="text-xs font-bold text-white font-mono">
                            {hoveredDayData.torre}
                          </span>
                        </div>
                      )}

                      {/* 2. SALONES */}
                      {(statsFilter === "TODOS" || statsFilter === "SALONES") && hoveredDayData.salones > 0 && (
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#ef4444] shrink-0" />
                            <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wide">
                              TOTAL SALONES
                            </span>
                          </div>
                          <span className="text-xs font-bold text-white font-mono">
                            {hoveredDayData.salones}
                          </span>
                        </div>
                      )}

                      {/* 3. ÁREAS COMUNES */}
                      {(statsFilter === "TODOS" || statsFilter === "AREAS COMUNES") && hoveredDayData.areasComunes > 0 && (
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#a855f7] shrink-0" />
                            <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wide">
                              TOTAL ÁREAS COMUNES
                            </span>
                          </div>
                          <span className="text-xs font-bold text-white font-mono">
                            {hoveredDayData.areasComunes}
                          </span>
                        </div>
                      )}

                      {/* 4. EXTERNO */}
                      {(statsFilter === "TODOS" || statsFilter === "EXTERNO") && hoveredDayData.externo > 0 && (
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#f59e0b] shrink-0" />
                            <span className="text-[11px] font-bold text-gray-200 uppercase tracking-wide">
                              TOTAL EXTERNO
                            </span>
                          </div>
                          <span className="text-xs font-bold text-white font-mono">
                            {hoveredDayData.externo}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Legend: Exactly matching the markers and dynamically filtering when user selects a tab */}
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 mt-6 text-xs text-black font-black">
            {(statsFilter === "TODOS" || statsFilter === "TORRE") && (
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-[3px] bg-[#22c55e]" />
                <span>TOTAL TORRE</span>
              </div>
            )}
            {(statsFilter === "TODOS" || statsFilter === "SALONES") && (
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-[3px] bg-[#ef4444]" />
                <span>TOTAL SALONES</span>
              </div>
            )}
            {(statsFilter === "TODOS" || statsFilter === "AREAS COMUNES") && (
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-[3px] bg-[#a855f7]" />
                <span>TOTAL ÁREAS COMUNES</span>
              </div>
            )}
            {(statsFilter === "TODOS" || statsFilter === "EXTERNO") && (
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-[3px] bg-[#f59e0b]" />
                <span>TOTAL EXTERNO</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
};

/* ========================================================================= */
/* MODAL: REPORTE DE INSPECCIÓN (Whatsapp copy & preview)                    */
/* ========================================================================= */
interface InspectionReportModalProps {
  record: RecorridoRecord;
  onClose: () => void;
  onCopy: (text: string, photos?: (string | null)[]) => void;
  copiedSuccess: boolean;
  onEdit?: () => void;
  hideEdit?: boolean;
}

const InspectionReportModal: React.FC<InspectionReportModalProps> = ({
  record,
  onClose,
  onCopy,
  copiedSuccess,
  onEdit,
  hideEdit = false,
}) => {
  const [expandedPhoto, setExpandedPhoto] = useState<{ url: string; index: number; label: string } | null>(null);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [copiedTextSuccess, setCopiedTextSuccess] = useState(false);
  const [copiedCollageSuccess, setCopiedCollageSuccess] = useState(false);

  const galleryPhotos = useMemo(() => {
    const rawPhotos = (record.photos || []).filter(
      (p): p is string => typeof p === "string" && p.trim().length > 0
    );
    const detailsWithPhoto = (record.detalles || []).filter(
      (d) => typeof d.fotoUrl === "string" && d.fotoUrl.trim().length > 0
    );
    if (detailsWithPhoto.length > 0 && detailsWithPhoto.length >= rawPhotos.length) {
      return detailsWithPhoto.map((d) => ({
        url: d.fotoUrl as string,
        label: d.nombre,
      }));
    }
    return rawPhotos.map((url, idx) => {
      const matched = detailsWithPhoto.find((d) => d.fotoUrl === url);
      return {
        url,
        label: matched?.nombre || `Foto ${idx + 1}`,
      };
    });
  }, [record]);

  // Guarantee the WhatsApp report strictly follows the standard uniform structure
  const whatsappContent = useMemo(() => {
    if (record.detalles && record.detalles.length > 0) {
      return generateWhatsAppReportText(
        record.categoria,
        record.responsable,
        record.fecha,
        record.hora,
        record.detalles,
        record.startTime,
        record.closeTime,
        record.photos
      );
    }
    return normalizeWhatsAppReportText(record.whatsappText || "");
  }, [record]);

  return (
    <div
      className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 md:p-6 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className={`bg-[#cbd5e1] border border-gray-400/80 rounded-2xl w-full ${
          hideEdit ? (galleryPhotos.length > 0 ? "max-w-lg" : "max-w-md") : "max-w-5xl"
        } max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-gray-900`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between gap-3 bg-[#cbd5e1]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-black text-gray-900 uppercase tracking-wide">
                REPORTE DE INSPECCIÓN
              </h3>
            </div>
            <p className="text-[11px] font-mono text-gray-700 truncate">
              GENERADO EL {record.fechaHora || `${record.fecha} A LAS ${record.hora}`} • {record.categoria}
            </p>
          </div>
          {!hideEdit && galleryPhotos.length > 0 && (
            <button
              type="button"
              onClick={() => setIsGalleryOpen(true)}
              title={`Ver fotografías adjuntas (${galleryPhotos.length})`}
              aria-label={`Ver fotografías adjuntas (${galleryPhotos.length})`}
              className="relative shrink-0 w-11 h-11 rounded-xl bg-black hover:bg-gray-800 text-white border border-gray-700 flex items-center justify-center shadow-md transition-all cursor-pointer group"
            >
              <ImageIcon className="w-5 h-5 text-cyan-400 group-hover:scale-110 transition-transform stroke-[2.2]" />
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-amber-400 text-black text-[10px] font-black flex items-center justify-center shadow-sm border border-black/20">
                {galleryPhotos.length}
              </span>
            </button>
          )}
        </div>

        {/* Body */}
        {hideEdit ? (
          /* Post-Registration Form View: Only copy buttons without report text box */
          <div className="p-6 bg-[#cbd5e1] flex flex-col items-center justify-center">
            <div className={`w-full grid gap-3 ${(record.photos || []).filter(Boolean).length > 0 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
              <button
                type="button"
                onClick={async () => {
                  const normalized = normalizeWhatsAppReportText(whatsappContent);
                  try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                      await navigator.clipboard.writeText(normalized);
                    } else {
                      fallbackCopyText(normalized);
                    }
                  } catch {
                    fallbackCopyText(normalized);
                  }
                  setCopiedTextSuccess(true);
                  showAppToast({
                    title: "TEXTO DEL REPORTE COPIADO",
                    message: "Texto del reporte copiado al portapapeles. Listo para pegar en WhatsApp.",
                    moduleLabel: "WHATSAPP",
                    type: "success",
                  });
                  setTimeout(() => setCopiedTextSuccess(false), 2500);
                }}
                className="py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md border bg-black hover:bg-gray-800 text-white border-black"
              >
                {copiedTextSuccess ? (
                  <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
                ) : (
                  <FileText className="w-4 h-4 text-cyan-400 stroke-[2.5]" />
                )}
                <span>Copiar Solo Texto</span>
              </button>

              {record.photos && record.photos.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    const validPhotos = (record.photos || []).filter(Boolean) as string[];
                    const blob = await createPhotoCollageBlob(validPhotos, record);
                    if (blob && typeof (window as any).ClipboardItem !== "undefined") {
                      try {
                        const item = new (window as any).ClipboardItem({ [blob.type || "image/png"]: blob });
                        await navigator.clipboard.write([item]);
                        setCopiedCollageSuccess(true);
                        showAppToast({
                          title: "COLLAGE DE FOTOS COPIADO",
                          message: "Imagen del collage copiada al portapapeles. Lista para pegar en WhatsApp.",
                          moduleLabel: "WHATSAPP",
                          type: "success",
                        });
                        setTimeout(() => setCopiedCollageSuccess(false), 2500);
                      } catch (err) {
                        console.warn(err);
                      }
                    }
                  }}
                  className="py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md border bg-black hover:bg-gray-800 text-white border-black"
                >
                  {copiedCollageSuccess ? (
                    <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
                  ) : (
                    <Camera className="w-4 h-4 text-amber-400 stroke-[2.5]" />
                  )}
                  <span>Copiar Solo Collage</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Historial View: Full two-column view with WhatsApp text and evaluated details */
          <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden p-6 grid grid-cols-1 md:grid-cols-2 gap-6 bg-[#cbd5e1]">
            {/* Left Column: RESUMEN PARA WHATSAPP */}
            <div className="flex flex-col space-y-3 min-h-0">
              <div className="flex items-center justify-between shrink-0">
                <span className="text-xs font-black text-gray-900 uppercase tracking-wider">
                  RESUMEN PARA WHATSAPP
                </span>
                <span className="text-[10px] text-gray-700 font-medium">
                  Listo para copiar y compartir
                </span>
              </div>
              <div className="flex-1 min-h-[300px] md:min-h-0 md:max-h-[58vh] bg-white border border-gray-400 rounded-xl p-4 font-mono text-xs text-gray-900 overflow-y-auto whitespace-pre-wrap select-all shadow-inner leading-relaxed">
                {whatsappContent}
              </div>
              <div className={`grid gap-3 pt-2 shrink-0 ${galleryPhotos.length > 0 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
                <button
                  type="button"
                  onClick={async () => {
                    const normalized = normalizeWhatsAppReportText(whatsappContent);
                    try {
                      if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(normalized);
                      } else {
                        fallbackCopyText(normalized);
                      }
                    } catch {
                      fallbackCopyText(normalized);
                    }
                    setCopiedTextSuccess(true);
                    showAppToast({
                      title: "TEXTO DEL REPORTE COPIADO",
                      message: "Texto del reporte copiado al portapapeles. Listo para pegar en WhatsApp.",
                      moduleLabel: "WHATSAPP",
                      type: "success",
                    });
                    setTimeout(() => setCopiedTextSuccess(false), 2500);
                  }}
                  className="py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md border bg-black hover:bg-gray-800 text-white border-black"
                >
                  {copiedTextSuccess ? (
                    <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
                  ) : (
                    <FileText className="w-4 h-4 text-cyan-400 stroke-[2.5]" />
                  )}
                  <span>Copiar Solo Texto</span>
                </button>

                {galleryPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const validPhotos = galleryPhotos.map((g) => g.url);
                      const blob = await createPhotoCollageBlob(validPhotos, record);
                      if (blob && typeof (window as any).ClipboardItem !== "undefined") {
                        try {
                          const item = new (window as any).ClipboardItem({ [blob.type || "image/png"]: blob });
                          await navigator.clipboard.write([item]);
                          setCopiedCollageSuccess(true);
                          showAppToast({
                            title: "COLLAGE DE FOTOS COPIADO",
                            message: "Imagen del collage copiada al portapapeles. Lista para pegar en WhatsApp.",
                            moduleLabel: "WHATSAPP",
                            type: "success",
                          });
                          setTimeout(() => setCopiedCollageSuccess(false), 2500);
                        } catch (err) {
                          console.warn(err);
                        }
                      }
                    }}
                    className="py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md border bg-black hover:bg-gray-800 text-white border-black"
                  >
                    {copiedCollageSuccess ? (
                      <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
                    ) : (
                      <Camera className="w-4 h-4 text-amber-400 stroke-[2.5]" />
                    )}
                    <span>Copiar Solo Collage</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: DETALLES DE LA INSPECCIÓN */}
            <div className="flex flex-col space-y-3 min-h-0">
              <div className="flex items-center justify-between shrink-0">
                <span className="text-xs font-black text-black uppercase tracking-wider">
                  DETALLES DE LA INSPECCIÓN
                </span>
                <span className="text-[11px] font-mono font-bold text-black">
                  {(record.detalles || []).length} puntos evaluados
                </span>
              </div>

              <div className="flex-1 min-h-[300px] md:min-h-0 md:max-h-[65vh] overflow-y-auto space-y-2 pr-1">
                {(record.detalles || []).map((det, idx) => {
                  const hasNov = !!det.hasNovedad || det.estado === "NOVEDAD" || det.estado === "NOVEDAD Y OBSERVACIÓN" || !!det.novedadTexto;
                  const hasObs = !!det.hasObservacion || det.estado === "OBSERVACIÓN" || (det.estado as string) === "OBSERVACION" || det.estado === "NOVEDAD Y OBSERVACIÓN" || !!det.observacionTexto;
                  const isSinNovedad = !hasNov && !hasObs;

                  const novText = (det.novedadTexto || (det.estado === "NOVEDAD" ? det.observacion : "") || "").trim();
                  const obsText = (det.observacionTexto || (det.estado === "OBSERVACIÓN" || (det.estado as string) === "OBSERVACION" ? det.observacion : "") || "").trim();

                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-gray-300 bg-gray-100 shadow-xs text-xs space-y-2 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-black uppercase">
                          {det.nombre}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          {hasNov && (
                            <span className="text-[10px] font-black text-black bg-gray-300 border border-gray-400 px-1.5 py-0.5 rounded-md uppercase tracking-wider">
                              NOVEDAD
                            </span>
                          )}
                          {hasObs && (
                            <span className="text-[10px] font-black text-black bg-gray-300 border border-gray-400 px-1.5 py-0.5 rounded-md uppercase tracking-wider">
                              OBSERVACIÓN
                            </span>
                          )}
                          {isSinNovedad && (
                            <span className="text-[10px] font-black text-black bg-gray-300 border border-gray-400 px-1.5 py-0.5 rounded-md uppercase tracking-wider">
                              SIN NOVEDAD
                            </span>
                          )}
                        </div>
                      </div>
                      {hasNov && (novText || (hasNov && !hasObs && det.observacion)) && (
                        <div className="text-[11px] text-black bg-gray-300 p-2 rounded-lg border border-gray-400">
                          <strong className="text-black font-black">Novedad:</strong> {novText || det.observacion}
                        </div>
                      )}
                      {hasObs && (obsText || (!hasNov && hasObs && det.observacion)) && (
                        <div className="text-[11px] text-black bg-gray-300 p-2 rounded-lg border border-gray-400">
                          <strong className="text-black font-black">Observación:</strong> {obsText || det.observacion}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-gray-300 flex items-center justify-end gap-3 bg-[#cbd5e1] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white text-xs md:text-sm font-bold transition-all cursor-pointer border border-[#2b2d35] shadow-xs"
          >
            <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
            <span>Cerrar</span>
          </button>
          {!hideEdit && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black hover:bg-gray-800 text-white text-xs md:text-sm font-bold transition-all cursor-pointer border border-black shadow-xs"
            >
              <Edit2 className="w-4 h-4 text-blue-400" />
              <span>Editar Registro</span>
            </button>
          )}
        </div>
      </div>

      {/* Dedicated Attached Photos Gallery Modal */}
      {isGalleryOpen && (
        <div
          className="fixed inset-0 z-70 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150"
          onClick={() => setIsGalleryOpen(false)}
        >
          <div
            className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-gray-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between gap-3 bg-[#cbd5e1] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-black border border-gray-700 flex items-center justify-center shrink-0">
                  <ImageIcon className="w-4 h-4 text-cyan-400 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm sm:text-base font-black text-gray-900 uppercase tracking-wide truncate">
                    FOTOGRAFÍAS ADJUNTAS ({galleryPhotos.length})
                  </h4>
                  <p className="text-[11px] font-mono text-gray-700 truncate">
                    {record.categoria} • {record.fechaHora || `${record.fecha} - ${record.hora}`}
                  </p>
                </div>
              </div>
              <span className="hidden sm:inline text-[10px] text-gray-700 font-medium shrink-0">
                Toque una foto para expandir o descargar
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-[#cbd5e1]">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {galleryPhotos.map((item, pIdx) => (
                  <div
                    key={pIdx}
                    className="flex flex-col rounded-xl overflow-hidden border border-gray-400 bg-white shadow-sm group"
                  >
                    <div className="relative h-32 sm:h-36 overflow-hidden bg-black/5">
                      <img
                        src={item.url}
                        alt={item.label}
                        className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-200"
                        onClick={() => {
                          setExpandedPhoto({ url: item.url, index: pIdx, label: item.label });
                        }}
                      />
                      <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 pointer-events-none group-hover:pointer-events-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedPhoto({ url: item.url, index: pIdx, label: item.label });
                          }}
                          className="p-2 bg-white text-black rounded-lg hover:bg-gray-100 transition-transform hover:scale-110 cursor-pointer shadow-xs"
                          title="Expandir imagen"
                        >
                          <Maximize2 className="w-4 h-4 text-black" />
                        </button>
                        <a
                          href={item.url}
                          download={`Evidencia_${record.categoria}_${item.label.replace(/\s+/g, "_")}.jpg`}
                          className="p-2 bg-white text-black rounded-lg hover:bg-gray-100 transition-transform hover:scale-110 shadow-xs cursor-pointer"
                          title="Descargar foto"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      </div>
                    </div>
                    <div className="px-2.5 py-2 bg-gray-100 border-t border-gray-300 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black text-gray-900 uppercase truncate" title={item.label}>
                        {item.label}
                      </span>
                      <a
                        href={item.url}
                        download={`Evidencia_${record.categoria}_${item.label.replace(/\s+/g, "_")}.jpg`}
                        className="sm:hidden text-gray-700 hover:text-black shrink-0"
                        title="Descargar foto"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-gray-300 flex items-center justify-end bg-[#cbd5e1] shrink-0">
              <button
                type="button"
                onClick={() => setIsGalleryOpen(false)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white text-xs md:text-sm font-bold transition-all cursor-pointer border border-[#2b2d35] shadow-xs"
              >
                <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox / Expanded Photo View Modal */}
      {expandedPhoto && (() => {
        const hasPrev = expandedPhoto.index > 0;
        const hasNext = expandedPhoto.index < galleryPhotos.length - 1;
        return (
          <div
            className="fixed inset-0 z-80 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
            onClick={() => {
              setExpandedPhoto(null);
            }}
          >
            <div
              className="relative max-w-4xl max-h-[92vh] w-full flex flex-col bg-[#1c1d22] border border-gray-700 rounded-2xl overflow-hidden shadow-2xl p-3 sm:p-4 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-full flex flex-wrap items-center justify-between gap-2 pb-3 px-2 border-b border-gray-700/80 mb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-sm font-black text-white uppercase tracking-wider truncate">
                    {expandedPhoto.label} • Foto {expandedPhoto.index + 1} de {galleryPhotos.length} • {record.categoria}
                  </span>
                  {galleryPhotos.length > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={!hasPrev}
                        onClick={() => {
                          if (hasPrev) {
                            const prevItem = galleryPhotos[expandedPhoto.index - 1];
                            setExpandedPhoto({ url: prevItem.url, index: expandedPhoto.index - 1, label: prevItem.label });
                          }
                        }}
                        className="p-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:pointer-events-none text-white rounded-lg transition-all cursor-pointer"
                        title="Foto anterior"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!hasNext}
                        onClick={() => {
                          if (hasNext) {
                            const nextItem = galleryPhotos[expandedPhoto.index + 1];
                            setExpandedPhoto({ url: nextItem.url, index: expandedPhoto.index + 1, label: nextItem.label });
                          }
                        }}
                        className="p-1.5 bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:pointer-events-none text-white rounded-lg transition-all cursor-pointer"
                        title="Foto siguiente"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <a
                    href={expandedPhoto.url}
                    download={`Evidencia_${record.categoria}_${expandedPhoto.label.replace(/\s+/g, "_")}.jpg`}
                    className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-all cursor-pointer flex items-center gap-1.5 text-xs font-bold"
                    title="Descargar foto"
                  >
                    <Download className="w-4 h-4 text-orange-500" />
                    <span className="hidden sm:inline">Descargar</span>
                  </a>
                </div>
              </div>
              <div className="overflow-auto max-h-[70vh] w-full rounded-xl bg-black/60 p-2">
                <div className="min-w-full min-h-full flex items-center justify-center">
                  <img
                    src={expandedPhoto.url}
                    alt={`Evidencia ${expandedPhoto.label}`}
                    className="max-w-full max-h-[68vh] object-contain rounded-lg shadow-lg select-none"
                  />
                </div>
              </div>
              <div className="w-full flex justify-end pt-3 mt-3 border-t border-gray-700/80">
                <button
                  type="button"
                  onClick={() => {
                    setExpandedPhoto(null);
                  }}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#252830] hover:bg-[#2e323d] text-white text-xs font-bold transition-all cursor-pointer border border-gray-600 shadow-xs"
                >
                  <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                  <span>Cerrar</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

/* ========================================================================= */
/* MODAL: EDITAR INSPECCIÓN                                                  */
/* ========================================================================= */
interface EditInspectionModalProps {
  record: RecorridoRecord;
  directory: DirectoryItem[];
  onClose: () => void;
  onSave: (id: string, updates: Partial<RecorridoRecord>) => Promise<void>;
}

const EditInspectionModal: React.FC<EditInspectionModalProps> = ({
  record,
  directory,
  onClose,
  onSave,
}) => {
  const [editFecha, setEditFecha] = useState(record.fecha || "");
  const [editHora, setEditHora] = useState(record.hora || "");
  const [editResponsable, setEditResponsable] = useState(record.responsable || "");
  const [editDetalles, setEditDetalles] = useState<RecorridoItemDetail[]>(() => {
    return (record.detalles || []).map((d) => {
      const hasNov = !!d.hasNovedad || d.estado === "NOVEDAD" || d.estado === "NOVEDAD Y OBSERVACIÓN" || !!d.novedadTexto;
      const hasObs = !!d.hasObservacion || d.estado === "OBSERVACIÓN" || (d.estado as string) === "OBSERVACION" || d.estado === "NOVEDAD Y OBSERVACIÓN" || !!d.observacionTexto;
      return {
        ...d,
        hasNovedad: hasNov,
        hasObservacion: hasObs,
        novedadTexto: d.novedadTexto || (d.estado === "NOVEDAD" ? d.observacion : "") || "",
        observacionTexto: d.observacionTexto || (d.estado === "OBSERVACIÓN" || (d.estado as string) === "OBSERVACION" ? d.observacion : "") || "",
      };
    });
  });
  const [editError, setEditError] = useState<string | null>(null);

  const handleToggleEditNovedad = (idx: number) => {
    setEditDetalles((prev) => {
      const copy = [...prev];
      const cur = copy[idx];
      if (!cur || cur.nombre.trim().toUpperCase() === "NOTA") return prev;
      const nextHasNov = !cur.hasNovedad;
      const nextEstado = nextHasNov && cur.hasObservacion
        ? "NOVEDAD Y OBSERVACIÓN"
        : nextHasNov
        ? "NOVEDAD"
        : cur.hasObservacion
        ? "OBSERVACIÓN"
        : "SIN NOVEDAD";
      copy[idx] = {
        ...cur,
        hasNovedad: nextHasNov,
        estado: nextEstado,
        novedadTexto: nextHasNov ? cur.novedadTexto : "",
      };
      return copy;
    });
    if (editError) setEditError(null);
  };

  const handleToggleEditObservacion = (idx: number) => {
    setEditDetalles((prev) => {
      const copy = [...prev];
      const cur = copy[idx];
      const nextHasObs = !cur.hasObservacion;
      const nextEstado = cur.hasNovedad && nextHasObs
        ? "NOVEDAD Y OBSERVACIÓN"
        : cur.hasNovedad
        ? "NOVEDAD"
        : nextHasObs
        ? "OBSERVACIÓN"
        : "SIN NOVEDAD";
      copy[idx] = {
        ...cur,
        hasObservacion: nextHasObs,
        estado: nextEstado,
        observacionTexto: nextHasObs ? cur.observacionTexto : "",
      };
      return copy;
    });
    if (editError) setEditError(null);
  };

  const handleSetEditSinNovedad = (idx: number) => {
    setEditDetalles((prev) => {
      const copy = [...prev];
      copy[idx] = {
        ...copy[idx],
        hasNovedad: false,
        hasObservacion: false,
        estado: "SIN NOVEDAD",
        novedadTexto: "",
        observacionTexto: "",
        observacion: "",
      };
      return copy;
    });
    if (editError) setEditError(null);
  };

  const handleEditNovedadTextChange = (idx: number, text: string) => {
    setEditDetalles((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], hasNovedad: true, novedadTexto: text };
      return copy;
    });
    if (editError) setEditError(null);
  };

  const handleEditObservacionTextChange = (idx: number, text: string) => {
    setEditDetalles((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], hasObservacion: true, observacionTexto: text };
      return copy;
    });
    if (editError) setEditError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!editResponsable.trim()) {
      setEditError("El responsable es obligatorio.");
      return;
    }

    // Validate observations
    for (const d of editDetalles) {
      if (d.hasNovedad && !d.novedadTexto?.trim()) {
        setEditError(`Debe ingresar una novedad obligatoria en "${d.nombre}".`);
        return;
      }
      if (d.hasObservacion && !d.observacionTexto?.trim()) {
        setEditError(`Debe ingresar una observación obligatoria en "${d.nombre}".`);
        return;
      }
    }

    const finalDetalles: RecorridoItemDetail[] = editDetalles.map((d) => {
      const novTrim = (d.novedadTexto || "").trim();
      const obsTrim = (d.observacionTexto || "").trim();
      let combined = "";
      if (d.hasNovedad && d.hasObservacion) {
        combined = `Novedad: ${novTrim} | Observación: ${obsTrim}`;
      } else if (d.hasNovedad) {
        combined = novTrim;
      } else if (d.hasObservacion) {
        combined = obsTrim;
      }
      return {
        ...d,
        observacion: combined,
      };
    });

    const updatedWhatsapp = generateWhatsAppReportText(
      record.categoria,
      editResponsable,
      editFecha,
      editHora,
      finalDetalles,
      record.startTime,
      record.closeTime,
      record.photos
    );

    await onSave(record.id!, {
      fecha: editFecha,
      hora: editHora,
      fechaHora: `${editFecha} - ${editHora}`,
      responsable: editResponsable.trim().toUpperCase(),
      detalles: finalDetalles,
      whatsappText: updatedWhatsapp,
    });
  };

  return (
    <div
      className="fixed inset-0 z-70 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 md:p-6 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-[#cbd5e1]">
          <div>
            <h3 className="text-base font-black text-gray-900 uppercase tracking-wide">
              EDITAR INSPECCIÓN – {record.categoria}
            </h3>
            <p className="text-[11px] text-gray-700">
              Modifique la fecha, hora, responsable y los estados de cada punto.
            </p>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-4 bg-[#cbd5e1] text-gray-900">
          {editError && (
            <div className="p-3 bg-red-950/60 border border-red-500 rounded-xl text-red-200 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{editError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-300 uppercase mb-1">
                Fecha (DD/MM/AAAA)
              </label>
              <input
                type="text"
                required
                value={editFecha}
                onChange={(e) => setEditFecha(e.target.value)}
                className="w-full bg-white border border-gray-400 rounded-xl px-3.5 py-2 text-xs text-gray-900 font-mono font-semibold focus:outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-300 uppercase mb-1">
                Hora (HH:MM)
              </label>
              <input
                type="text"
                required
                value={editHora}
                onChange={(e) => setEditHora(e.target.value)}
                className="w-full bg-white border border-gray-400 rounded-xl px-3.5 py-2 text-xs text-gray-900 font-mono font-semibold focus:outline-none focus:border-black"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-300 uppercase mb-1">
                Responsable
              </label>
              <input
                type="text"
                required
                list="edit-recorridos-colaboradores-list"
                value={editResponsable}
                onChange={(e) => setEditResponsable(e.target.value.toUpperCase())}
                className="w-full bg-white border border-gray-400 rounded-xl px-3.5 py-2 text-xs text-gray-900 uppercase font-semibold focus:outline-none focus:border-black"
              />
              <datalist id="edit-recorridos-colaboradores-list">
                {directory.map((item) => (
                  <option key={item.id} value={item.nombre} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#2b2d35]">
            <span className="block text-xs font-black text-gray-900 uppercase tracking-wider mb-2">
              PUNTOS DE INSPECCIÓN
            </span>

            {editDetalles.map((det, idx) => {
              const isNota = det.nombre.trim().toUpperCase() === "NOTA";
              const isNovedad = !isNota && !!det.hasNovedad;
              const isObservacion = !!det.hasObservacion;
              const isSinNovedad = !isNovedad && !isObservacion;
              const hasDetail = isNovedad || isObservacion;

              return (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs space-y-2 transition-colors ${
                    hasDetail ? "bg-black text-white border-black" : "bg-white border-gray-400 text-gray-900"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className={`font-bold uppercase ${hasDetail ? "text-white" : "text-gray-900"}`}>{det.nombre}</span>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => handleSetEditSinNovedad(idx)}
                        className={`flex items-center gap-1.5 cursor-pointer text-xs font-bold py-1 px-1.5 rounded-lg hover:bg-white/10 transition-colors ${
                          hasDetail ? "text-gray-300" : "text-black"
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center transition-all ${
                          isSinNovedad
                            ? (hasDetail ? "border-white bg-transparent" : "border-black bg-transparent")
                            : (hasDetail ? "border-gray-500 bg-transparent" : "border-gray-400 opacity-60")
                        }`}>
                          {isSinNovedad && <span className={`w-1.5 h-1.5 rounded-full ${hasDetail ? "bg-white" : "bg-black"}`} />}
                        </span>
                        <span className={isSinNovedad ? (hasDetail ? "text-white font-black" : "text-black font-black") : (hasDetail ? "text-white font-black" : "text-black")}>
                          SIN NOVEDAD
                        </span>
                      </button>

                      {!isNota && (
                        <button
                          type="button"
                          onClick={() => handleToggleEditNovedad(idx)}
                          className={`flex items-center gap-1.5 cursor-pointer text-xs font-bold py-1 px-1.5 rounded-lg hover:bg-rose-500/10 transition-colors ${
                            isNovedad ? "text-rose-400 font-black" : (hasDetail ? "text-white" : "text-black")
                          }`}
                        >
                          <span className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center transition-all ${
                            isNovedad ? "border-rose-500 bg-transparent" : "border-gray-400 opacity-60"
                          }`}>
                            {isNovedad && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
                          </span>
                          <span>NOVEDAD</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleToggleEditObservacion(idx)}
                        className={`flex items-center gap-1.5 cursor-pointer text-xs font-bold py-1 px-1.5 rounded-lg hover:bg-amber-500/10 transition-colors ${
                          isObservacion ? "text-amber-400 font-black" : (hasDetail ? "text-white" : "text-black")
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center transition-all ${
                          isObservacion ? "border-amber-500 bg-transparent" : "border-gray-400 opacity-60"
                        }`}>
                          {isObservacion && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                        </span>
                        <span>OBSERVACIÓN</span>
                      </button>
                    </div>
                  </div>

                  {!isNota && isNovedad && (
                    <div className="space-y-1">
                      <label className="block text-[10px] font-black text-rose-400 uppercase tracking-wider">
                        NOVEDAD (OBLIGATORIA)
                      </label>
                      <textarea
                        rows={2}
                        value={det.novedadTexto || ""}
                        onChange={(e) => handleEditNovedadTextChange(idx, e.target.value)}
                        placeholder="Describa la novedad..."
                        className="w-full bg-[#121318] border border-rose-500 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-rose-400 placeholder-gray-400 resize-none font-sans"
                      />
                    </div>
                  )}

                  {isObservacion && (
                    <div className="space-y-1">
                      <label className="block text-[10px] font-black text-amber-400 uppercase tracking-wider">
                        OBSERVACIÓN (OBLIGATORIA)
                      </label>
                      <textarea
                        rows={2}
                        value={det.observacionTexto || ""}
                        onChange={(e) => handleEditObservacionTextChange(idx, e.target.value)}
                        placeholder="Describa la observación..."
                        className="w-full bg-[#121318] border border-amber-500 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-amber-400 placeholder-gray-400 resize-none font-sans"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-300">
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white text-xs md:text-sm font-bold transition-all cursor-pointer border border-[#2b2d35] shadow-xs"
            >
              <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black hover:bg-gray-800 text-white text-xs md:text-sm font-bold transition-all cursor-pointer border border-black shadow-xs"
            >
              <Check className="w-4 h-4 text-emerald-400 stroke-[3]" />
              <span>Guardar Cambios</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
