import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  BedDouble,
  FileSpreadsheet,
  History,
  ArrowLeft,
  Download,
  Trash2,
  Copy,
  Check,
  X,
  Edit2,
  FileText,
  AlertCircle,
  Calendar,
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
  HabitacionRecord,
  HabitacionItemDetail,
  MasterConfig,
  DirectoryItem,
} from "../types";
import { formatMonthSpanish, matchDateFilter } from "../utils/dateUtils";
import { exportToExcel } from "../utils/exportUtils";
import { showAppToast } from "./SuccessToast";
import { DeletePinModal } from "./DeletePinModal";
import { AccessPinModal } from "./AccessPinModal";
import { SectionHeader } from "./SectionHeader";
import {
  HabitacionesQrModal,
  HABITACION_ROOMS,
  HABITACION_FLOORS,
  getFloorColorStyle,
  getHabitacionQrValue,
  parseHabitacionQr,
} from "./HabitacionesQrModal";
import { RecorridosCameraModal } from "./RecorridosCameraModal";
import { CameraScannerModal } from "./CameraScannerModal";
import { createPhotoCollageBlob } from "../utils/photoCollageUtils";
import {
  formatTimeHrs,
  normalizeWhatsAppReportText,
  fallbackCopyText,
} from "./RecorridosView";
import {
  HabitacionDraftOrigin,
  HabitacionDraftMeta,
  HabitacionFormItemState,
  loadHabitacionesDraftMeta,
  loadHabitacionesDraft,
  saveHabitacionesDraft,
  saveHabitacionesDraftMeta,
  clearHabitacionesDraft,
  cacheHabitacionesDirectory,
  loadCachedHabitacionesDirectory,
  enqueuePendingHabitacion,
} from "../utils/habitacionesDraftStorage";
import { isNetworkOfflineError } from "../utils/recorridosDraftStorage";

export const HABITACION_ITEMS: string[] = [
  "DECODIFICADOR",
  "DOMÓTICA",
  "BALCÓN",
  "TELEVISOR",
  "CAFETERA",
  "LÁMPARA ESCRITORIO",
  "LÁMPARA MESA",
  "RELÓJ DESPERTADOR",
  "TELÉFONO",
  "AIRE ACONDICIONADO",
  "BÓVEDA",
  "TABLA DE PLANCHAR",
  "MINI BAR",
  "CONTROL REMOTO",
  "SENSOR",
  "BATAS DE BAÑO",
  "RUANA",
  "VASOS",
  "TAZAS",
  "LLAVES MAGNETICAS DE HABITACION",
  "LOST AND FOUND",
  "NOTA",
];

const isLostAndFoundItem = (itemName: string) =>
  itemName.trim().toUpperCase() === "LOST AND FOUND";

const isNotaItem = (itemName: string) =>
  itemName.trim().toUpperCase() === "NOTA";

const getItemMaxPhotos = (_itemName: string) => 1;

const buildInitialFormItems = (): Record<string, HabitacionFormItemState> => {
  const initial: Record<string, HabitacionFormItemState> = {};
  HABITACION_ITEMS.forEach((item) => {
    if (isNotaItem(item)) {
      initial[item] = {
        hasNovedad: false,
        hasObservacion: false,
        novedadTexto: "",
        observacionTexto: "",
      };
    } else {
      initial[item] = {
        existencia: isLostAndFoundItem(item) ? "NO" : "SI",
        hasNovedad: false,
        hasObservacion: false,
        novedadTexto: "",
        observacionTexto: "",
      };
    }
  });
  return initial;
};

const flattenRecordPhotos = (
  itemPhotos: Record<string, (string | null)[]>
): string[] => {
  const result: string[] = [];
  HABITACION_ITEMS.forEach((itemName) => {
    const slots = itemPhotos[itemName];
    if (Array.isArray(slots)) {
      slots.forEach((p) => {
        if (typeof p === "string" && p.trim().length > 0) {
          result.push(p);
        }
      });
    }
  });
  return result;
};

export const generateHabitacionWhatsAppText = (
  habitacion: string,
  piso: number,
  responsable: string,
  fecha: string,
  hora: string,
  detalles: HabitacionItemDetail[],
  startTime?: string,
  photos?: (string | null)[],
  responsableAmaDeLlaves?: string
): string => {
  const cleanFecha = (fecha || "").split(" - ")[0].split(" – ")[0].trim();
  const startH = formatTimeHrs(startTime) || formatTimeHrs(hora);
  const respSeg = (responsable || "").trim().toUpperCase();
  const respAma = (responsableAmaDeLlaves || "").trim().toUpperCase();

  const lines: string[] = [
    `*Reporte de Inspección de Habitación*`,
    `*Habitación:* ${habitacion} (Piso ${piso})`,
    `*Responsable Seguridad:* ${respSeg}`,
    ...(respAma ? [`*Responsable Ama de Llaves:* ${respAma}`] : []),
    `*Fecha:* ${cleanFecha}`,
    `*Hora Inicio:* ${startH}`,
    ``,
    `*Detalles de la Inspección:*`,
  ];

  (detalles || []).forEach((item) => {
    const itemName = (item.nombre || "").trim();
    const nota = isNotaItem(itemName);
    const hasNov =
      !!item.hasNovedad ||
      item.estado === "NOVEDAD" ||
      item.estado === "NOVEDAD Y OBSERVACIÓN" ||
      !!item.novedadTexto;
    const hasObs =
      !!item.hasObservacion ||
      item.estado === "OBSERVACIÓN" ||
      (item.estado as string) === "OBSERVACION" ||
      item.estado === "NOVEDAD Y OBSERVACIÓN" ||
      !!item.observacionTexto;

    const rawNov = (item.novedadTexto || (item.estado === "NOVEDAD" ? item.observacion : "") || "")
      .replace(/\\r\\n/g, " ")
      .replace(/\\n/g, " ")
      .replace(/[\r\n]+/g, " ")
      .trim();

    const rawObs = (
      item.observacionTexto ||
      (item.estado === "OBSERVACIÓN" || (item.estado as string) === "OBSERVACION"
        ? item.observacion
        : "") ||
      ""
    )
      .replace(/\\r\\n/g, " ")
      .replace(/\\n/g, " ")
      .replace(/[\r\n]+/g, " ")
      .trim();

    if (nota) {
      if (hasNov && hasObs) {
        lines.push(`- *${itemName}:* Novedad: ${rawNov} | Observación: ${rawObs}`);
      } else if (hasNov) {
        lines.push(`- *${itemName}:* Novedad: ${rawNov}`);
      } else if (hasObs) {
        lines.push(`- *${itemName}:* Observación: ${rawObs}`);
      } else {
        lines.push(`- *${itemName}:* Sin Novedad`);
      }
    } else {
      const exLabel = item.existencia === "NO" ? "NO" : "SÍ";
      const extras: string[] = [exLabel];
      if (hasNov) extras.push(`Novedad: ${rawNov}`);
      if (hasObs) extras.push(`Observación: ${rawObs}`);
      lines.push(`- *${itemName}:* ${extras.join(" | ")}`);
    }
  });

  const validPhotos = (photos || []).filter(Boolean);
  if (validPhotos.length > 0) {
    lines.push(``, `*Evidencias Fotográficas:* ${validPhotos.length} foto(s) adjunta(s)`);
  }

  return lines.join("\n");
};

interface HabitacionesViewProps {
  records: HabitacionRecord[];
  directory: DirectoryItem[];
  config?: MasterConfig;
  selectedMonth: string;
  onAddRecord: (rec: Omit<HabitacionRecord, "id">) => Promise<void>;
  onUpdateRecord: (id: string, updates: Partial<HabitacionRecord>) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
  onDeleteAll: () => void;
  onOpenDateSettings: () => void;
  standaloneFormOnly?: boolean;
  directScannerSession?: {
    habitacion: string;
    piso: number;
    startTime: string;
    sessionId?: number;
  } | null;
  onExitDirectScannerSession?: () => void;
  draftOrigin?: HabitacionDraftOrigin;
}

type SubView = "menu" | "formulario" | "historial";

export const HabitacionesView: React.FC<HabitacionesViewProps> = ({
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
  const resolvedOrigin: HabitacionDraftOrigin =
    draftOrigin ||
    (directScannerSession
      ? "scanner_habitaciones"
      : standaloneFormOnly
      ? "standalone_habitaciones"
      : "main_habitaciones");

  const initialDraftMetaRef = useRef<HabitacionDraftMeta | null | undefined>(undefined);
  if (initialDraftMetaRef.current === undefined) {
    const loaded = loadHabitacionesDraftMeta();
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
    loadCachedHabitacionesDirectory()
  );

  useEffect(() => {
    if (directory && directory.length > 0) {
      cacheHabitacionesDirectory(directory);
      setCachedDirectory(directory);
    }
  }, [directory]);

  const effectiveDirectory = directory.length > 0 ? directory : cachedDirectory;

  const [activeSubView, setActiveSubView] = useState<SubView>(
    standaloneFormOnly || directScannerSession || initialDraft ? "formulario" : "menu"
  );

  // Form state
  const [startedHabitacion, setStartedHabitacion] = useState<string | null>(() => {
    if (initialDraft?.startedHabitacion) return initialDraft.startedHabitacion;
    if (directScannerSession) return directScannerSession.habitacion;
    return null;
  });
  const [startedPiso, setStartedPiso] = useState<number | null>(() => {
    if (typeof initialDraft?.startedPiso === "number") return initialDraft.startedPiso;
    if (directScannerSession) return directScannerSession.piso;
    return null;
  });
  const [startTime, setStartTime] = useState<string>(() => {
    if (initialDraft?.startTime) return initialDraft.startTime;
    if (directScannerSession) return directScannerSession.startTime;
    return "";
  });
  const [isExpanded, setIsExpanded] = useState<boolean>(() => {
    if (initialDraft) return initialDraft.isExpanded;
    if (directScannerSession) return true;
    return false;
  });
  const [formResponsable, setFormResponsable] = useState<string>(
    () => initialDraft?.formResponsable || ""
  );
  const [formResponsableAmaDeLlaves, setFormResponsableAmaDeLlaves] = useState<string>(
    () => initialDraft?.formResponsableAmaDeLlaves || ""
  );
  const [formItems, setFormItems] = useState<Record<string, HabitacionFormItemState>>(
    () => initialDraft?.formItems || buildInitialFormItems()
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [itemPhotos, setItemPhotos] = useState<Record<string, (string | null)[]>>({});
  const [activeCameraTarget, setActiveCameraTarget] = useState<{
    itemName: string;
    slotIndex: number;
  } | null>(null);
  const [expandedFormPhoto, setExpandedFormPhoto] = useState<{
    url: string;
    itemName: string;
    slotIndex: number;
    label: string;
  } | null>(null);
  const [formPhotoZoom, setFormPhotoZoom] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isQrAuthOpen, setIsQrAuthOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Historial state
  const [searchTerm, setSearchTerm] = useState("");
  const [viewingRecord, setViewingRecord] = useState<HabitacionRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<HabitacionRecord | null>(null);
  const [pendingEditRecord, setPendingEditRecord] = useState<HabitacionRecord | null>(null);
  const [deleteSingleId, setDeleteSingleId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);

  // Draft hydration guards
  const photosHydratedRef = useRef(false);
  const dirtyPhotoItemsRef = useRef<Set<string>>(new Set());
  const handledScannerSessionIdRef = useRef<number | null>(
    initialDraft?.directScannerSession?.sessionId ?? null
  );
  const draftClearedRef = useRef(false);

  const isSessionActive = Boolean(directScannerSession || startedHabitacion);

  const latestDraftRef = useRef({
    origin: resolvedOrigin,
    isExpanded,
    startedHabitacion,
    startedPiso,
    startTime,
    formResponsable,
    formResponsableAmaDeLlaves,
    formItems,
    itemPhotos,
    directScannerSession: directScannerSession
      ? {
          habitacion: directScannerSession.habitacion,
          piso: directScannerSession.piso,
          startTime: directScannerSession.startTime,
          sessionId: directScannerSession.sessionId || Date.now(),
        }
      : null,
    isActive: isSessionActive,
  });

  useEffect(() => {
    latestDraftRef.current = {
      origin: resolvedOrigin,
      isExpanded,
      startedHabitacion,
      startedPiso,
      startTime,
      formResponsable,
      formResponsableAmaDeLlaves,
      formItems,
      itemPhotos,
      directScannerSession: directScannerSession
        ? {
            habitacion: directScannerSession.habitacion,
            piso: directScannerSession.piso,
            startTime: directScannerSession.startTime,
            sessionId:
              directScannerSession.sessionId ||
              latestDraftRef.current.directScannerSession?.sessionId ||
              Date.now(),
          }
        : null,
      isActive: isSessionActive,
    };
  }, [
    resolvedOrigin,
    isExpanded,
    startedHabitacion,
    startedPiso,
    startTime,
    formResponsable,
    formResponsableAmaDeLlaves,
    formItems,
    itemPhotos,
    directScannerSession,
    isSessionActive,
  ]);

  const flushDraftToStorage = useCallback((includePhotos = true) => {
    if (draftClearedRef.current) return;
    const snap = latestDraftRef.current;
    if (!snap.isActive) return;
    const metaPayload: HabitacionDraftMeta = {
      id: "active",
      origin: snap.origin,
      isExpanded: snap.isExpanded,
      startedHabitacion: snap.startedHabitacion,
      startedPiso: snap.startedPiso,
      startTime: snap.startTime,
      formResponsable: snap.formResponsable,
      formResponsableAmaDeLlaves: snap.formResponsableAmaDeLlaves,
      formItems: snap.formItems,
      directScannerSession: snap.directScannerSession,
      updatedAt: Date.now(),
    };
    saveHabitacionesDraftMeta(metaPayload);
    if (includePhotos && photosHydratedRef.current) {
      saveHabitacionesDraft({
        ...metaPayload,
        itemPhotos: snap.itemPhotos,
      }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loadedDraftMatched = false;
      try {
        const idbDraft = await loadHabitacionesDraft();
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
            setStartedHabitacion(
              idbDraft.startedHabitacion || idbDraft.directScannerSession?.habitacion || null
            );
            setStartedPiso(
              typeof idbDraft.startedPiso === "number"
                ? idbDraft.startedPiso
                : idbDraft.directScannerSession?.piso ?? null
            );
            setStartTime(idbDraft.startTime || idbDraft.directScannerSession?.startTime || "");
            setIsExpanded(true);
            setFormResponsable(idbDraft.formResponsable || "");
            setFormResponsableAmaDeLlaves(idbDraft.formResponsableAmaDeLlaves || "");
            setFormItems(idbDraft.formItems || buildInitialFormItems());
          }
          const loadedItemPhotos: Record<string, (string | null)[]> =
            idbDraft.itemPhotos && typeof idbDraft.itemPhotos === "object"
              ? idbDraft.itemPhotos
              : {};
          const mergedItemPhotos: Record<string, (string | null)[]> = { ...loadedItemPhotos };
          dirtyPhotoItemsRef.current.forEach((itemName) => {
            mergedItemPhotos[itemName] = latestDraftRef.current.itemPhotos[itemName] || [];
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

  useEffect(() => {
    if (draftClearedRef.current || !isSessionActive) return;
    flushDraftToStorage(photosHydratedRef.current);
  }, [
    isSessionActive,
    isExpanded,
    startedHabitacion,
    startedPiso,
    startTime,
    formResponsable,
    formResponsableAmaDeLlaves,
    formItems,
    itemPhotos,
    flushDraftToStorage,
  ]);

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

  useEffect(() => {
    if (!directScannerSession) return;
    const sessionId = directScannerSession.sessionId ?? 0;
    if (handledScannerSessionIdRef.current === sessionId) return;
    handledScannerSessionIdRef.current = sessionId;
    draftClearedRef.current = false;
    dirtyPhotoItemsRef.current.clear();

    const initial = buildInitialFormItems();
    setActiveSubView("formulario");
    setStartedHabitacion(directScannerSession.habitacion);
    setStartedPiso(directScannerSession.piso);
    setStartTime(directScannerSession.startTime);
    setIsExpanded(true);
    setFormItems(initial);
    setFormError(null);
    setFormResponsable("");
    setFormResponsableAmaDeLlaves("");
    setItemPhotos({});
    setViewingRecord(null);

    photosHydratedRef.current = true;
    saveHabitacionesDraft({
      id: "active",
      origin: resolvedOrigin,
      isExpanded: true,
      startedHabitacion: directScannerSession.habitacion,
      startedPiso: directScannerSession.piso,
      startTime: directScannerSession.startTime,
      formResponsable: "",
      formResponsableAmaDeLlaves: "",
      formItems: initial,
      itemPhotos: {},
      directScannerSession: {
        habitacion: directScannerSession.habitacion,
        piso: directScannerSession.piso,
        startTime: directScannerSession.startTime,
        sessionId: sessionId || Date.now(),
      },
      updatedAt: Date.now(),
    }).catch(() => {});
  }, [directScannerSession, resolvedOrigin]);

  const updateItemPhotoSlot = useCallback(
    (itemName: string, slotIndex: number, dataUrl: string | null) => {
      dirtyPhotoItemsRef.current.add(itemName);
      draftClearedRef.current = false;
      const maxSlots = getItemMaxPhotos(itemName);
      setItemPhotos((prev) => {
        const next = { ...prev };
        const arr = Array.from({ length: maxSlots }, (_, idx) =>
          Array.isArray(prev[itemName]) ? prev[itemName][idx] || null : null
        );
        arr[slotIndex] = dataUrl;
        if (arr.some(Boolean)) {
          next[itemName] = arr;
        } else {
          delete next[itemName];
        }
        latestDraftRef.current.itemPhotos = next;
        if (latestDraftRef.current.isActive && photosHydratedRef.current) {
          const snap = latestDraftRef.current;
          saveHabitacionesDraft({
            id: "active",
            origin: snap.origin,
            isExpanded: snap.isExpanded,
            startedHabitacion: snap.startedHabitacion,
            startedPiso: snap.startedPiso,
            startTime: snap.startTime,
            formResponsable: snap.formResponsable,
            formResponsableAmaDeLlaves: snap.formResponsableAmaDeLlaves,
            formItems: snap.formItems,
            directScannerSession: snap.directScannerSession,
            itemPhotos: next,
            updatedAt: Date.now(),
          }).catch(() => {});
        }
        return next;
      });
    },
    []
  );

  const handleScanResult = (decodedText: string) => {
    const parsed = parseHabitacionQr(decodedText);
    if (!parsed) {
      showAppToast({
        title: "CÓDIGO QR INCORRECTO",
        message: "El código escaneado no corresponde a un QR de inicio de habitación (1405 a 101).",
        moduleLabel: "HABITACIONES",
        type: "error",
      });
      return;
    }

    if (startedHabitacion) {
      setIsScannerOpen(false);
      setIsExpanded(true);
      showAppToast({
        title: "HABITACIÓN EN CURSO",
        message: `Ya existe una inspección abierta para la habitación ${startedHabitacion}. Presione 'Reiniciar' o registre para iniciar otra.`,
        moduleLabel: "HABITACIONES",
        type: "warning",
      });
      return;
    }

    const nowStr = `${String(new Date().getHours()).padStart(2, "0")}:${String(
      new Date().getMinutes()
    ).padStart(2, "0")} Hrs.`;
    const initial = buildInitialFormItems();
    draftClearedRef.current = false;
    photosHydratedRef.current = true;
    dirtyPhotoItemsRef.current.clear();

    setStartedHabitacion(parsed.habitacion);
    setStartedPiso(parsed.piso);
    setStartTime(nowStr);
    setIsExpanded(true);
    setFormItems(initial);
    setItemPhotos({});
    setFormError(null);
    setIsScannerOpen(false);

    saveHabitacionesDraft({
      id: "active",
      origin: resolvedOrigin,
      isExpanded: true,
      startedHabitacion: parsed.habitacion,
      startedPiso: parsed.piso,
      startTime: nowStr,
      formResponsable,
      formResponsableAmaDeLlaves,
      formItems: initial,
      itemPhotos: {},
      directScannerSession: null,
      updatedAt: Date.now(),
    }).catch(() => {});

    showAppToast({
      title: `HABITACIÓN ${parsed.habitacion} INICIADA`,
      message: `QR de inicio válido (${nowStr}). Piso ${parsed.piso}. Formulario desplegado.`,
      moduleLabel: "HABITACIONES",
      type: "success",
    });
  };

  const handleSetExistencia = (itemName: string, val: "SI" | "NO") => {
    if (isNotaItem(itemName)) return;
    setFormItems((prev) => {
      const cur = prev[itemName] || {
        existencia: isLostAndFoundItem(itemName) ? "NO" : "SI",
        hasNovedad: false,
        hasObservacion: false,
        novedadTexto: "",
        observacionTexto: "",
      };
      return {
        ...prev,
        [itemName]: {
          ...cur,
          existencia: val,
        },
      };
    });
    if (formError) setFormError(null);
  };

  const handleToggleNovedad = (itemName: string) => {
    setFormItems((prev) => {
      const cur = prev[itemName] || {
        existencia: isNotaItem(itemName) ? undefined : isLostAndFoundItem(itemName) ? "NO" : "SI",
        hasNovedad: false,
        hasObservacion: false,
        novedadTexto: "",
        observacionTexto: "",
      };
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
      const cur = prev[itemName] || {
        existencia: isNotaItem(itemName) ? undefined : isLostAndFoundItem(itemName) ? "NO" : "SI",
        hasNovedad: false,
        hasObservacion: false,
        novedadTexto: "",
        observacionTexto: "",
      };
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
    const nota = isNotaItem(itemName);
    setFormItems((prev) => ({
      ...prev,
      [itemName]: {
        ...(nota
          ? {}
          : {
              existencia:
                prev[itemName]?.existencia ||
                (isLostAndFoundItem(itemName) ? "NO" : "SI"),
            }),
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
      const cur = prev[itemName] || {
        existencia: isNotaItem(itemName) ? undefined : isLostAndFoundItem(itemName) ? "NO" : "SI",
        hasNovedad: true,
        hasObservacion: false,
        novedadTexto: "",
        observacionTexto: "",
      };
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
      const cur = prev[itemName] || {
        existencia: isNotaItem(itemName) ? undefined : isLostAndFoundItem(itemName) ? "NO" : "SI",
        hasNovedad: false,
        hasObservacion: true,
        novedadTexto: "",
        observacionTexto: "",
      };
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

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !startedHabitacion) return;

    if (!formResponsable.trim()) {
      setFormError("Debe seleccionar o indicar el Responsable Seguridad.");
      showAppToast({
        title: "RESPONSABLE REQUERIDO",
        message: "Por favor indique el Responsable Seguridad de la inspección.",
        moduleLabel: "HABITACIONES",
        type: "error",
      });
      return;
    }

    if (!formResponsableAmaDeLlaves.trim()) {
      setFormError("Debe seleccionar o indicar el Responsable Ama de Llaves.");
      showAppToast({
        title: "RESPONSABLE REQUERIDO",
        message: "Por favor indique el Responsable Ama de Llaves de la inspección.",
        moduleLabel: "HABITACIONES",
        type: "error",
      });
      return;
    }

    for (const itemName of HABITACION_ITEMS) {
      const current = formItems[itemName] || {
        hasNovedad: false,
        hasObservacion: false,
        novedadTexto: "",
        observacionTexto: "",
      };
      if (current.hasNovedad && !(current.novedadTexto || "").trim()) {
        const errorMsg = `Debe ingresar el detalle obligatorio de la Novedad en "${itemName}".`;
        setFormError(errorMsg);
        showAppToast({
          title: "NOVEDAD (OBLIGATORIA)",
          message: errorMsg,
          moduleLabel: "HABITACIONES",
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
          moduleLabel: "HABITACIONES",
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

    const detalles: HabitacionItemDetail[] = HABITACION_ITEMS.map((itemName) => {
      const nota = isNotaItem(itemName);
      const cur = formItems[itemName] || {
        existencia: nota ? undefined : isLostAndFoundItem(itemName) ? "NO" : "SI",
        hasNovedad: false,
        hasObservacion: false,
        novedadTexto: "",
        observacionTexto: "",
      };
      const novTrim = (cur.novedadTexto || "").trim();
      const obsTrim = (cur.observacionTexto || "").trim();

      let estado = "SIN NOVEDAD";
      let combinedObs = "";
      if (cur.hasNovedad && cur.hasObservacion) {
        estado = "NOVEDAD Y OBSERVACIÓN";
        combinedObs = `Novedad: ${novTrim} | Observación: ${obsTrim}`;
      } else if (cur.hasNovedad) {
        estado = "NOVEDAD";
        combinedObs = novTrim;
      } else if (cur.hasObservacion) {
        estado = "OBSERVACIÓN";
        combinedObs = obsTrim;
      }

      const validItemPhotos = (itemPhotos[itemName] || []).filter(
        (p): p is string => typeof p === "string" && p.trim().length > 0
      );

      return {
        nombre: itemName,
        ...(nota ? {} : { existencia: cur.existencia === "NO" ? "NO" : "SI" }),
        estado,
        observacion: combinedObs,
        hasNovedad: !!cur.hasNovedad,
        hasObservacion: !!cur.hasObservacion,
        novedadTexto: novTrim,
        observacionTexto: obsTrim,
        fotoUrl: validItemPhotos[0] || undefined,
        ...(validItemPhotos.length > 0 ? { fotos: validItemPhotos } : {}),
      };
    });

    const roomPiso = startedPiso || parseInt(startedHabitacion.slice(0, -2), 10) || 1;
    const effectiveStartTime = startTime || hora;
    const photosList = flattenRecordPhotos(itemPhotos);

    const whatsappText = generateHabitacionWhatsAppText(
      startedHabitacion,
      roomPiso,
      formResponsable,
      fecha,
      hora,
      detalles,
      effectiveStartTime,
      photosList,
      formResponsableAmaDeLlaves
    );

    const timestamp = now.getTime();
    const generatedId = `HAB-${timestamp.toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    const completeRecord: HabitacionRecord = {
      id: generatedId,
      habitacion: startedHabitacion,
      piso: roomPiso,
      responsable: formResponsable.trim().toUpperCase(),
      responsableAmaDeLlaves: formResponsableAmaDeLlaves.trim().toUpperCase(),
      fecha,
      hora,
      fechaHora,
      detalles,
      whatsappText,
      startTime: effectiveStartTime,
      photos: photosList,
      timestamp,
    };

    const clearFormAfterCompletion = async () => {
      draftClearedRef.current = true;
      dirtyPhotoItemsRef.current.clear();
      await clearHabitacionesDraft();
      setViewingRecord(completeRecord);
      setStartedHabitacion(null);
      setStartedPiso(null);
      setStartTime("");
      setIsExpanded(false);
      setFormResponsable("");
      setFormResponsableAmaDeLlaves("");
      setFormItems(buildInitialFormItems());
      setFormError(null);
      setItemPhotos({});
    };

    setIsSubmitting(true);
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueuePendingHabitacion(completeRecord);
        await clearFormAfterCompletion();
        showAppToast({
          title: "GUARDADO SIN CONEXIÓN",
          message: `Inspección de la habitación ${completeRecord.habitacion} guardada localmente. Se sincronizará al recuperar internet.`,
          moduleLabel: "HABITACIONES",
          type: "info",
        });
        return;
      }

      await onAddRecord(completeRecord as any);
      await clearFormAfterCompletion();

      showAppToast({
        title: "HABITACIÓN REGISTRADA",
        message: `Inspección de la habitación ${completeRecord.habitacion} guardada y sincronizada.`,
        moduleLabel: "HABITACIONES",
        type: "success",
      });
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        try {
          await enqueuePendingHabitacion(completeRecord);
          await clearFormAfterCompletion();
          showAppToast({
            title: "GUARDADO SIN CONEXIÓN",
            message: `Inspección de la habitación ${completeRecord.habitacion} guardada localmente. Se sincronizará al recuperar internet.`,
            moduleLabel: "HABITACIONES",
            type: "info",
          });
          return;
        } catch (offlineErr) {
          console.error("Error saving habitacion offline:", offlineErr);
        }
      }
      console.error("Error saving habitacion record:", err);
      showAppToast({
        title: "ERROR AL REGISTRAR",
        message: "No se pudo guardar la inspección. Los datos permanecen en el formulario para que intente nuevamente.",
        moduleLabel: "HABITACIONES",
        type: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Historial filtering
  const filteredRecords = useMemo(() => {
    const isAll = selectedMonth === "all";
    return records.filter((r) => {
      if (r.isDeleted) return false;
      if (!isAll && !matchDateFilter(r.fecha, selectedMonth)) return false;
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const inHab = (r.habitacion || "").toLowerCase().includes(term) || `piso ${r.piso}`.includes(term);
        const inResp =
          (r.responsable || "").toLowerCase().includes(term) ||
          (r.responsableAmaDeLlaves || "").toLowerCase().includes(term);
        const inFecha =
          (r.fecha || "").toLowerCase().includes(term) ||
          (r.fechaHora || "").toLowerCase().includes(term);
        const inItems = (r.detalles || []).some(
          (d) =>
            d.nombre.toLowerCase().includes(term) ||
            (d.observacion || "").toLowerCase().includes(term) ||
            (d.novedadTexto || "").toLowerCase().includes(term) ||
            (d.observacionTexto || "").toLowerCase().includes(term)
        );
        if (!inHab && !inResp && !inFecha && !inItems) return false;
      }
      return true;
    });
  }, [records, selectedMonth, searchTerm]);

  const historialTotalGeneral = filteredRecords.length;

  const countsByFloor = useMemo(() => {
    const counts: Record<number, number> = {};
    HABITACION_FLOORS.forEach((piso) => {
      counts[piso] = 0;
    });
    filteredRecords.forEach((r) => {
      let piso = Number(r.piso);
      if (!piso || Number.isNaN(piso)) {
        const habNum = parseInt(String(r.habitacion || "").replace(/\D/g, ""), 10);
        if (!Number.isNaN(habNum) && habNum >= 100) {
          piso = Math.floor(habNum / 100);
        }
      }
      if (piso >= 1 && piso <= 14) {
        counts[piso] = (counts[piso] || 0) + 1;
      }
    });
    return counts;
  }, [filteredRecords]);

  const activeRecordsCount = useMemo(
    () => records.filter((r) => !r.isDeleted).length,
    [records]
  );

  const isActionDisabled = activeRecordsCount === 0 || filteredRecords.length === 0;

  // Excel Export
  const handleDownloadExcel = async () => {
    const recordsToExport =
      filteredRecords.length > 0 ? filteredRecords : records.filter((r) => !r.isDeleted);

    const dataToExport = recordsToExport.map((r) => {
      const novedades = (r.detalles || []).filter(
        (d) =>
          d.hasNovedad ||
          d.estado === "NOVEDAD" ||
          d.estado === "NOVEDAD Y OBSERVACIÓN" ||
          !!d.novedadTexto
      );
      const observaciones = (r.detalles || []).filter(
        (d) =>
          d.hasObservacion ||
          d.estado === "OBSERVACIÓN" ||
          (d.estado as string) === "OBSERVACION" ||
          d.estado === "NOVEDAD Y OBSERVACIÓN" ||
          !!d.observacionTexto
      );
      const faltantes = (r.detalles || []).filter(
        (d) => !isNotaItem(d.nombre) && !isLostAndFoundItem(d.nombre) && d.existencia === "NO"
      );
      const lostFound = (r.detalles || []).find((d) => isLostAndFoundItem(d.nombre));

      return {
        "Fecha y Hora": r.fechaHora || `${r.fecha} - ${r.hora}`,
        "Habitación": r.habitacion || "-",
        "Piso": r.piso || "-",
        "Responsable Seguridad": r.responsable || "-",
        "Responsable Ama de Llaves": r.responsableAmaDeLlaves || "-",
        "Artículos Ausentes (NO)": faltantes.map((f) => f.nombre).join(", ") || "Ninguno",
        "Lost and Found": lostFound?.existencia || "NO",
        "Total Novedades": novedades.length,
        "Detalles Novedades":
          novedades.map((n) => `${n.nombre}: ${n.novedadTexto || n.observacion}`).join(" | ") ||
          "Sin novedades",
        "Total Observaciones": observaciones.length,
        "Detalles Observaciones":
          observaciones
            .map((o) => `${o.nombre}: ${o.observacionTexto || o.observacion}`)
            .join(" | ") || "Sin observaciones",
        photos: (r.photos || []).filter(
          (p): p is string => typeof p === "string" && p.trim().length > 0
        ),
      };
    });

    await exportToExcel(dataToExport, "Historial_Habitaciones", "Habitaciones");
  };

  /* ========================================================================= */
  /* SUBVIEW 1: MENU PRINCIPAL                                                  */
  /* ========================================================================= */
  if (activeSubView === "menu") {
    return (
      <div className="min-h-[82vh] flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
          <div className="flex items-center gap-3 text-black">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <BedDouble className="w-6 h-6 text-black" />
            </div>
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
              HABITACIONES
            </h1>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <BedDouble className="w-6 h-6 text-black" />
            </div>
          </div>
          <p className="text-xs md:text-sm text-black font-bold mt-1">Menú Principal</p>
        </div>

        <div className="w-full max-w-lg bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col gap-4">
            <button
              id="btn-menu-formulario-habitaciones"
              type="button"
              onClick={() => setActiveSubView("formulario")}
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
                  Chequeo individual de habitaciones (Piso 14 al 1 • 1405 hasta 101)
                </div>
              </div>
              <div className="text-black group-hover:text-white transition-colors font-black text-lg">
                ➔
              </div>
            </button>

            <button
              id="btn-menu-historial-habitaciones"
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
                  Visualizar bitácora de inspecciones de habitaciones y reportes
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
  /* SUBVIEW 2: FORMULARIO (1 sola línea de escaneo, solo QR Inicio)           */
  /* ========================================================================= */
  if (activeSubView === "formulario") {
    const sampleRoom = HABITACION_ROOMS[0]; // 1405 for simulation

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
          {/* Standardized Header */}
          <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
            <div className="flex items-center gap-3 text-black">
              <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
                <FileSpreadsheet className="w-6 h-6 text-black" />
              </div>
              <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
                HABITACIONES
              </h1>
              <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
                <FileSpreadsheet className="w-6 h-6 text-black" />
              </div>
            </div>
            <p className="text-xs md:text-sm text-black font-bold mt-1">Formulario</p>
          </div>

          {/* Top Bar */}
          {!standaloneFormOnly && !directScannerSession && (
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <button
                type="button"
                onClick={() => setActiveSubView("menu")}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-red-500 stroke-[2.5]" />
                <span>Volver al Menú</span>
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  id="btn-habitaciones-qr"
                  onClick={() => setIsQrAuthOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] hover:border-cyan-500/60 text-white text-xs md:text-sm font-black transition-all shadow-2xs cursor-pointer group"
                  title="Ver Códigos QR de Habitaciones (1405 a 101)"
                >
                  <QrCode className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform stroke-[2.5]" />
                  <span className="tracking-wider uppercase">QR</span>
                </button>
              </div>
            </div>
          )}

          {/* Single Scan Line Accordion */}
          <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 sm:p-8 shadow-xl space-y-4">
            <div
              className={`rounded-2xl border transition-all duration-300 overflow-hidden shadow-xs ${
                isExpanded && startedHabitacion
                  ? "bg-[#cbd5e1] border-gray-400/80"
                  : "bg-[#dde5ed]/70 hover:bg-black border-gray-400/60 hover:border-black text-black hover:text-white"
              }`}
            >
              {/* Single Row Header */}
              <div
                className={`group w-full px-6 py-4.5 flex items-center justify-between gap-3 text-left transition-colors ${
                  isExpanded && startedHabitacion
                    ? "bg-black text-white"
                    : "bg-transparent text-black group-hover:text-white"
                }`}
              >
                <span
                  onClick={() => {
                    if (directScannerSession) return;
                    if (startedHabitacion) {
                      setIsExpanded(!isExpanded);
                    } else {
                      setIsScannerOpen(true);
                    }
                  }}
                  className={`text-base sm:text-lg font-black uppercase tracking-wide transition-colors flex-1 ${
                    directScannerSession ? "cursor-default" : "cursor-pointer"
                  } ${
                    isExpanded && startedHabitacion
                      ? "text-white"
                      : "text-black group-hover:text-white"
                  }`}
                >
                  {startedHabitacion ? (
                    <>
                      HABITACIÓN {startedHabitacion}
                      <span className={`text-xs font-extrabold ml-2 transition-colors ${isExpanded && startedHabitacion ? "text-emerald-400" : "text-emerald-700 group-hover:text-emerald-400"}`}>
                        (PISO {startedPiso} • INICIADA)
                      </span>
                    </>
                  ) : (
                    "HABITACIÓN"
                  )}
                </span>

                {!startedHabitacion && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsScannerOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-black hover:bg-gray-900 text-white border border-gray-700 font-bold text-xs shadow-md flex items-center gap-2 transition-all shrink-0 cursor-pointer"
                    title="Escanear Código QR de Inicio de Habitación"
                  >
                    <Camera className="w-4 h-4 text-white stroke-[2.5]" />
                    <span>Escanear QR Inicio</span>
                  </button>
                )}
              </div>

              {/* Expanded Room Form */}
              {isExpanded && startedHabitacion && (
                <form
                  onSubmit={handleSubmitForm}
                  noValidate
                  className="p-6 pt-4 border-t border-gray-800 space-y-5 bg-[#cbd5e1] text-black"
                >
                  <div className="border-b border-gray-400/60 pb-3">
                    <h3 className="text-base sm:text-lg font-black text-black uppercase tracking-wider">
                      FORMULARIO DE HABITACIÓN {startedHabitacion}
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-700 font-medium">
                      Seleccione SÍ o NO para confirmar la existencia de cada artículo y registre novedades u observaciones si aplica.
                    </p>
                  </div>

                  {formError && (
                    <div className="p-3 bg-red-950/80 border border-red-500 rounded-xl text-red-200 text-xs font-semibold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {/* Responsable Seguridad & Responsable Ama de Llaves */}
                  <div className="space-y-3">
                    <div className="group bg-[#dde5ed]/70 hover:bg-black border border-gray-400/60 hover:border-black p-4 rounded-xl space-y-2 transition-all duration-200">
                      <label className="block text-xs font-black text-black group-hover:text-white uppercase tracking-wider transition-colors">
                        RESPONSABLE SEGURIDAD
                      </label>
                      <input
                        type="text"
                        required
                        list="habitaciones-colaboradores-list"
                        value={formResponsable}
                        onChange={(e) => {
                          setFormResponsable(e.target.value.toUpperCase());
                          if (formError) setFormError(null);
                        }}
                        placeholder="Seleccione o escriba el responsable de seguridad..."
                        className="w-full bg-white border border-gray-400 rounded-xl px-4 py-3 text-sm text-black font-bold focus:outline-none focus:border-black transition-colors uppercase placeholder-gray-500"
                      />
                    </div>

                    <div className="group bg-[#dde5ed]/70 hover:bg-black border border-gray-400/60 hover:border-black p-4 rounded-xl space-y-2 transition-all duration-200">
                      <label className="block text-xs font-black text-black group-hover:text-white uppercase tracking-wider transition-colors">
                        RESPONSABLE AMA DE LLAVES
                      </label>
                      <input
                        type="text"
                        required
                        list="habitaciones-colaboradores-list"
                        value={formResponsableAmaDeLlaves}
                        onChange={(e) => {
                          setFormResponsableAmaDeLlaves(e.target.value.toUpperCase());
                          if (formError) setFormError(null);
                        }}
                        placeholder="Seleccione o escriba el responsable de ama de llaves..."
                        className="w-full bg-white border border-gray-400 rounded-xl px-4 py-3 text-sm text-black font-bold focus:outline-none focus:border-black transition-colors uppercase placeholder-gray-500"
                      />
                    </div>

                    <datalist id="habitaciones-colaboradores-list">
                      {effectiveDirectory.map((item) => (
                        <option key={item.id} value={item.nombre} />
                      ))}
                    </datalist>
                  </div>

                  {/* 22 Exact Items */}
                  <div className="space-y-3">
                    {HABITACION_ITEMS.map((itemName) => {
                      const nota = isNotaItem(itemName);
                      const lostFound = isLostAndFoundItem(itemName);
                      const maxPhotos = getItemMaxPhotos(itemName);
                      const itemState: HabitacionFormItemState = formItems[itemName] || {
                        existencia: nota ? undefined : lostFound ? "NO" : "SI",
                        hasNovedad: false,
                        hasObservacion: false,
                        novedadTexto: "",
                        observacionTexto: "",
                      };
                      const isNovedad = !!itemState.hasNovedad;
                      const isObservacion = !!itemState.hasObservacion;
                      const isSinNovedad = !isNovedad && !isObservacion;
                      const isNo = !nota && itemState.existencia === "NO";
                      const isSi = !nota && !isNo;
                      const hasDetail = isNovedad || isObservacion;
                      const slots = Array.from({ length: maxPhotos }, (_, idx) =>
                        Array.isArray(itemPhotos[itemName])
                          ? itemPhotos[itemName][idx] || null
                          : null
                      );

                      return (
                        <div
                          key={itemName}
                          className={`p-4 rounded-xl border transition-all duration-200 group ${
                            hasDetail
                              ? "bg-black text-white border-black shadow-md"
                              : "bg-[#dde5ed]/70 hover:bg-black border-gray-400/60 hover:border-black text-black hover:text-white"
                          }`}
                        >
                          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                            <span
                              className={`text-xs sm:text-sm font-black uppercase tracking-wide transition-colors flex-1 min-w-0 ${
                                hasDetail ? "text-white" : "text-black group-hover:text-white"
                              }`}
                            >
                              {itemName}
                            </span>

                            <div className="flex items-start justify-between md:items-center md:justify-end gap-3 shrink-0">
                              {/* Single photo slot for every item */}
                              <div className="order-2 md:order-1 shrink-0">
                                <div
                                  onClick={() => {
                                    const photo = slots[0];
                                    if (photo) {
                                      setExpandedFormPhoto({
                                        url: photo,
                                        itemName,
                                        slotIndex: 0,
                                        label: itemName,
                                      });
                                      setFormPhotoZoom(1);
                                    } else {
                                      setActiveCameraTarget({ itemName, slotIndex: 0 });
                                    }
                                  }}
                                  title={
                                    slots[0]
                                      ? `Ampliar foto de ${itemName}`
                                      : `Tomar o cargar foto de ${itemName}`
                                  }
                                  className={`relative w-[76px] h-[76px] md:h-[44px] rounded-lg border border-dashed overflow-hidden flex items-center justify-center cursor-pointer transition-all group/photo ${
                                    slots[0]
                                      ? "border-gray-500 bg-black shadow-xs"
                                      : hasDetail
                                      ? "border-gray-600 hover:border-white bg-black text-gray-300 hover:text-white"
                                      : "border-gray-500/70 bg-white/40 group-hover:bg-black group-hover:border-gray-500 hover:border-white! text-gray-700 group-hover:text-gray-300 hover:text-white!"
                                  }`}
                                >
                                  {slots[0] ? (
                                    <>
                                      <img
                                        src={slots[0]}
                                        alt={`Foto ${itemName}`}
                                        className="w-full h-full object-cover"
                                      />
                                      <div className="hidden sm:flex absolute inset-0 bg-black/0 group-hover/photo:bg-black/45 transition-colors items-center justify-center pointer-events-none">
                                        <ZoomIn className="w-4 h-4 text-cyan-400 opacity-0 group-hover/photo:opacity-100 transition-opacity" />
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          updateItemPhotoSlot(itemName, 0, null);
                                        }}
                                        className="absolute top-0.5 right-0.5 w-4 h-4 bg-red-600 hover:bg-red-700 text-white rounded-full flex items-center justify-center shadow-md cursor-pointer transition-transform hover:scale-110 z-10"
                                        title="Eliminar foto"
                                      >
                                        <X className="w-2.5 h-2.5 stroke-[3]" />
                                      </button>
                                    </>
                                  ) : (
                                    <Camera className="w-5 h-5 md:w-4 md:h-4 stroke-[2] transition-transform group-hover/photo:scale-110" />
                                  )}
                                </div>
                              </div>

                              {/* Right controls */}
                              <div className="flex flex-col items-start gap-2 md:flex-row md:flex-wrap md:items-center md:justify-end md:gap-3 order-1 md:order-2 min-w-0">
                                {!nota && (
                                  /* Items 1–21 keep SÍ / NO selector */
                                  <div className="flex items-center gap-1 bg-black/10 group-hover:bg-white/10 p-1 rounded-xl border border-black/15 group-hover:border-white/20">
                                    <button
                                      type="button"
                                      onClick={() => handleSetExistencia(itemName, "SI")}
                                      className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition-all ${
                                        isSi
                                          ? "bg-emerald-700 text-white shadow-xs"
                                          : hasDetail
                                          ? "text-gray-300 hover:text-white"
                                          : "text-gray-700 group-hover:text-gray-200 hover:text-black"
                                      }`}
                                    >
                                      SÍ
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSetExistencia(itemName, "NO")}
                                      className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition-all ${
                                        isNo
                                          ? "bg-red-600 text-white shadow-xs"
                                          : hasDetail
                                          ? "text-gray-300 hover:text-white"
                                          : "text-gray-700 group-hover:text-gray-200 hover:text-black"
                                      }`}
                                    >
                                      NO
                                    </button>
                                  </div>
                                )}

                                {/* SIN NOVEDAD */}
                                <button
                                  type="button"
                                  onClick={() => handleSetSinNovedad(itemName)}
                                  className="flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none py-1 px-1.5 rounded-lg hover:bg-white/10 transition-colors"
                                >
                                  <span
                                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all ${
                                      isSinNovedad
                                        ? "border-black group-hover:border-white bg-transparent"
                                        : hasDetail
                                        ? "border-gray-500 bg-transparent"
                                        : "border-gray-400 bg-transparent opacity-60"
                                    }`}
                                  >
                                    {isSinNovedad && (
                                      <span className="w-2 h-2 rounded-full bg-black group-hover:bg-white" />
                                    )}
                                  </span>
                                  <span
                                    className={`transition-colors whitespace-nowrap ${
                                      isSinNovedad
                                        ? hasDetail
                                          ? "text-white font-black"
                                          : "text-black font-black group-hover:text-white"
                                        : hasDetail
                                        ? "text-white"
                                        : "text-black group-hover:text-white"
                                    }`}
                                  >
                                    SIN NOVEDAD
                                  </span>
                                </button>

                                {/* NOVEDAD */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleNovedad(itemName)}
                                  className="flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none py-1 px-1.5 rounded-lg hover:bg-rose-500/10 transition-colors"
                                >
                                  <span
                                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all ${
                                      isNovedad
                                        ? "border-rose-500 bg-transparent"
                                        : "border-gray-400 bg-transparent opacity-60"
                                    }`}
                                  >
                                    {isNovedad && (
                                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                                    )}
                                  </span>
                                  <span
                                    className={`transition-colors whitespace-nowrap ${
                                      isNovedad
                                        ? "text-rose-400 font-black"
                                        : hasDetail
                                        ? "text-white"
                                        : "text-black group-hover:text-rose-400"
                                    }`}
                                  >
                                    NOVEDAD
                                  </span>
                                </button>

                                {/* OBSERVACIÓN */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleObservacion(itemName)}
                                  className="flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none py-1 px-1.5 rounded-lg hover:bg-amber-500/10 transition-colors"
                                >
                                  <span
                                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all ${
                                      isObservacion
                                        ? "border-amber-500 bg-transparent"
                                        : "border-gray-400 bg-transparent opacity-60"
                                    }`}
                                  >
                                    {isObservacion && (
                                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                                    )}
                                  </span>
                                  <span
                                    className={`transition-colors whitespace-nowrap ${
                                      isObservacion
                                        ? "text-amber-400 font-black"
                                        : hasDetail
                                        ? "text-white"
                                        : "text-black group-hover:text-amber-400"
                                    }`}
                                  >
                                    OBSERVACIÓN
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Mandatory NOVEDAD textarea */}
                          {isNovedad && (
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

                          {/* Mandatory OBSERVACIÓN textarea */}
                          {isObservacion && (
                            <div className="mt-3.5 pt-3 border-t border-gray-800 space-y-1.5 animate-in fade-in duration-150">
                              <label className="block text-[11px] font-black text-amber-400 uppercase tracking-wider">
                                OBSERVACIÓN (OBLIGATORIA)
                              </label>
                              <textarea
                                required
                                rows={2}
                                value={itemState.observacionTexto}
                                onChange={(e) =>
                                  handleObservacionTextChange(itemName, e.target.value)
                                }
                                placeholder="Describa la observación detalladamente..."
                                className="w-full bg-[#121318] border border-amber-500/80 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-400 transition-colors placeholder-gray-400 resize-none font-sans"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom Buttons: ONLY Reiniciar & Registrar (NO closing QR) */}
                  <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-gray-400/60">
                    <button
                      type="button"
                      onClick={() => {
                        draftClearedRef.current = true;
                        dirtyPhotoItemsRef.current.clear();
                        clearHabitacionesDraft().catch(() => {});
                        setStartedHabitacion(null);
                        setStartedPiso(null);
                        setStartTime("");
                        setIsExpanded(false);
                        setFormResponsable("");
                        setFormResponsableAmaDeLlaves("");
                        setFormItems(buildInitialFormItems());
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
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* QR Modal (70 rooms: 1405..101, INICIO only) */}
          <HabitacionesQrModal
            isOpen={isQrModalOpen}
            onClose={() => setIsQrModalOpen(false)}
          />

          {/* Camera Modal for Item Photos */}
          <RecorridosCameraModal
            isOpen={activeCameraTarget !== null}
            onClose={() => setActiveCameraTarget(null)}
            onCapture={(dataUrl) => {
              if (activeCameraTarget !== null) {
                updateItemPhotoSlot(
                  activeCameraTarget.itemName,
                  activeCameraTarget.slotIndex,
                  dataUrl
                );
                setActiveCameraTarget(null);
              }
            }}
            title={
              activeCameraTarget
                ? `Tomar Foto - ${activeCameraTarget.itemName}`
                : "Tomar Foto"
            }
          />

          {/* Lightbox for Form Photos */}
          {expandedFormPhoto &&
            (() => {
              const takenList: { url: string; itemName: string; slotIndex: number; label: string }[] = [];
              HABITACION_ITEMS.forEach((name) => {
                const slots = itemPhotos[name];
                if (Array.isArray(slots)) {
                  const taken = slots.filter(Boolean);
                  slots.forEach((url, idx) => {
                    if (url) {
                      takenList.push({
                        url,
                        itemName: name,
                        slotIndex: idx,
                        label: taken.length > 1 ? `${name} (Foto ${idx + 1})` : name,
                      });
                    }
                  });
                }
              });
              const currentPos = takenList.findIndex(
                (it) =>
                  it.itemName === expandedFormPhoto.itemName &&
                  it.slotIndex === expandedFormPhoto.slotIndex
              );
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
                          {expandedFormPhoto.label} • HAB. {startedHabitacion || ""}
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
                        >
                          <ZoomOut className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormPhotoZoom(1)}
                          className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-mono font-bold transition-all cursor-pointer min-w-[54px]"
                        >
                          {Math.round(formPhotoZoom * 100)}%
                        </button>
                        <button
                          type="button"
                          disabled={formPhotoZoom >= 3}
                          onClick={() => setFormPhotoZoom((z) => Math.min(3, +(z + 0.5).toFixed(2)))}
                          className="p-2 bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:pointer-events-none text-white rounded-xl transition-all cursor-pointer"
                        >
                          <ZoomIn className="w-4 h-4 text-cyan-400" />
                        </button>
                      </div>
                    </div>

                    <div className="overflow-auto max-h-[70vh] w-full rounded-xl bg-black/70 p-2">
                      <div className="min-w-full min-h-full flex items-center justify-center">
                        <img
                          src={expandedFormPhoto.url}
                          alt={expandedFormPhoto.label}
                          onClick={() => setFormPhotoZoom((z) => (z > 1 ? 1 : 2))}
                          style={
                            formPhotoZoom > 1
                              ? { width: `${formPhotoZoom * 100}%`, maxWidth: "none" }
                              : undefined
                          }
                          className={
                            formPhotoZoom > 1
                              ? "h-auto rounded-lg shadow-lg cursor-zoom-out select-none"
                              : "max-w-full max-h-[68vh] object-contain rounded-lg shadow-lg cursor-zoom-in select-none"
                          }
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

          {/* Access PIN for Room QR Codes */}
          <AccessPinModal
            isOpen={isQrAuthOpen}
            onClose={() => setIsQrAuthOpen(false)}
            onSuccess={() => setIsQrModalOpen(true)}
            title="Acceso a Códigos QR – Habitaciones"
            description="Ingrese la clave autorizada para visualizar los códigos QR de habitaciones (1405 a 101)."
            validPins={[
              config?.claveQrRecorridos || "VALQUIRIA",
              config?.claveMaster || "VALQUIRIA",
            ]}
          />

          {/* Camera Scanner Modal for INICIO Room QR */}
          <CameraScannerModal
            isOpen={isScannerOpen}
            onClose={() => setIsScannerOpen(false)}
            onScanQR={handleScanResult}
            title="Escanear QR de Inicio - Habitación"
            simulationData={getHabitacionQrValue(sampleRoom)}
          />

          {/* Post-Registration Report Modal */}
          {viewingRecord && (
            <HabitacionReportModal
              record={viewingRecord}
              onClose={() => {
                setViewingRecord(null);
                if (directScannerSession) {
                  onExitDirectScannerSession?.();
                }
              }}
              hideEdit={true}
            />
          )}
        </div>
      </div>
    );
  }

  /* ========================================================================= */
  /* SUBVIEW 3: HISTORIAL                                                       */
  /* ========================================================================= */
  if (activeSubView === "historial") {
    return (
      <div className="space-y-6 animate-in fade-in duration-200 relative pb-12">
        <div className="hidden md:flex absolute top-0 right-0 z-20 items-center gap-3">
          <button
            type="button"
            onClick={onOpenDateSettings}
            disabled={activeRecordsCount === 0}
            title={
              activeRecordsCount === 0
                ? "No hay datos en el historial"
                : formatMonthSpanish(selectedMonth)
            }
            className="px-4 py-2.5 text-xs md:text-sm rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-black flex items-center gap-2 transition-all cursor-pointer shadow-2xs hover:scale-[1.02] disabled:opacity-40 disabled:pointer-events-none group"
          >
            <Calendar className="w-4 h-4 text-amber-600 shrink-0 stroke-[2.5]" />
            <span>Calendario</span>
          </button>
        </div>

        <div className="md:hidden mb-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onOpenDateSettings}
            disabled={activeRecordsCount === 0}
            title={
              activeRecordsCount === 0
                ? "No hay datos en el historial"
                : formatMonthSpanish(selectedMonth)
            }
            className="px-4 py-2.5 text-xs md:text-sm rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-black flex items-center gap-2 transition-all cursor-pointer shadow-2xs hover:scale-[1.02] disabled:opacity-40 disabled:pointer-events-none group"
          >
            <Calendar className="w-4 h-4 text-amber-600 shrink-0 stroke-[2.5]" />
            <span>Calendario</span>
          </button>
        </div>

        <div className="flex flex-col items-center justify-center pt-2 pb-6 text-center">
          <div className="flex items-center gap-3 text-black">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <History className="w-6 h-6 text-black" />
            </div>
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide text-black uppercase">
              HABITACIONES
            </h1>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gray-200 border border-gray-400 rounded-2xl flex items-center justify-center text-black shrink-0 shadow-xs">
              <History className="w-6 h-6 text-black" />
            </div>
          </div>
          <p className="text-xs md:text-sm text-black font-bold mt-1">Historial</p>
        </div>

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

        <div className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl p-6 md:p-8 mb-5 shadow-xs">
          <SectionHeader
            title="REGISTRO DE HISTORIAL"
            subtitle="Busca y visualiza todos los registros."
            records={filteredRecords}
            fileName="Habitaciones"
            onNew={() => setActiveSubView("formulario")}
            hideNewButton={true}
            onDownload={() => setIsDownloadModalOpen(true)}
            onDeleteAll={() => setIsDeleteAllModalOpen(true)}
            isDeleteDisabled={isActionDisabled}
            isDownloadDisabled={isActionDisabled}
          />

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-5">
            <div className="flex-1">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por habitación, piso, responsable o fecha (DD/MM/YY)..."
                className="w-full bg-gray-400 border border-gray-500 text-slate-800 rounded-xl px-4 py-3 text-xs md:text-sm focus:outline-none focus:border-gray-500 placeholder-slate-600 font-semibold uppercase"
              />
            </div>
          </div>

          {/* Ordered per-floor counter cards (TOTAL GENERAL + Piso 14 down to Piso 1 = 15 cards -> symmetric 3x5 desktop, 5x3 tablet, 1+7x2 mobile) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 md:gap-3 mb-5">
            <div className="col-span-2 sm:col-span-1 bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-3.5 md:p-4 flex flex-col justify-between shadow-md">
              <div className="flex items-center justify-between gap-2 text-gray-300 text-xs md:text-sm font-bold tracking-wide uppercase">
                <span className="truncate">TOTAL GENERAL</span>
                <BedDouble className="w-5 h-5 text-white shrink-0" />
              </div>
              <div className="text-3xl md:text-4xl leading-none font-black text-gray-100 mt-2 font-mono">
                {historialTotalGeneral}
              </div>
            </div>

            {HABITACION_FLOORS.map((piso) => {
              const floorStyle = getFloorColorStyle(piso);
              return (
                <div
                  key={piso}
                  className="bg-[#1c1d22] border border-[#2b2d35] rounded-2xl p-3.5 md:p-4 flex flex-col justify-between shadow-md"
                >
                  <div className="flex items-center justify-between gap-2 text-gray-300 text-xs md:text-sm font-bold tracking-wide uppercase">
                    <span className="inline-flex items-center gap-2 truncate">
                      <span className={`w-3 h-3 rounded-full shrink-0 ${floorStyle.dot}`} />
                      <span>PISO {piso}</span>
                    </span>
                  </div>
                  <div className="text-3xl md:text-4xl leading-none font-black text-gray-100 mt-2 font-mono">
                    {countsByFloor[piso] || 0}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="overflow-x-auto bg-gray-200 p-4 rounded-xl shadow-sm">
            <table className="w-full text-left text-xs md:text-sm">
              <thead className="text-black border-b-2 border-gray-900 text-xs md:text-sm font-black">
                <tr>
                  <th className="py-3.5 px-4">Fecha y Hora</th>
                  <th className="py-3.5 px-4">Habitación</th>
                  <th className="py-3.5 px-4">Resp. Seguridad</th>
                  <th className="py-3.5 px-4">Resp. Ama de Llaves</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-400/60 text-black font-medium">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-gray-600 font-bold">
                      No se encontraron registros de habitaciones.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-gray-300 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold whitespace-nowrap text-black">
                        {rec.fechaHora || `${rec.fecha} - ${rec.hora}`}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#14281d] text-[#22c55e] border border-[#22c55e]/50 shadow-2xs">
                          <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
                          HAB. {rec.habitacion} (PISO {rec.piso})
                        </span>
                      </td>
                      <td className="py-3 px-4 font-black text-black uppercase whitespace-nowrap">
                        {rec.responsable || "---"}
                      </td>
                      <td className="py-3 px-4 font-black text-black uppercase whitespace-nowrap">
                        {rec.responsableAmaDeLlaves || "---"}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setViewingRecord(rec)}
                            className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                            title="Reporte de inspección"
                          >
                            <FileText className="w-4 h-4 text-blue-400 stroke-[2.5]" />
                          </button>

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
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {viewingRecord && (
          <HabitacionReportModal
            record={viewingRecord}
            onClose={() => setViewingRecord(null)}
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
          description="Para editar este registro de habitación, ingrese la clave de edición."
          confirmText="Continuar"
          confirmVariant="dark"
          masterPin={config?.claveEditar || "VALQUIRIA"}
          validPins={[config?.claveEditar || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
          icon={<Edit2 className="w-4 h-4 text-orange-500" />}
        />

        {editingRecord && (
          <EditHabitacionModal
            record={editingRecord}
            directory={directory}
            onClose={() => setEditingRecord(null)}
            onSave={async (id, updates) => {
              await onUpdateRecord(id, updates);
              setEditingRecord(null);
              showAppToast({
                title: "REGISTRO ACTUALIZADO",
                message: "Inspección de habitación actualizada correctamente.",
                moduleLabel: "HABITACIONES",
                type: "success",
              });
            }}
          />
        )}

        <DeletePinModal
          isOpen={!!deleteSingleId}
          onClose={() => setDeleteSingleId(null)}
          onConfirm={async () => {
            if (deleteSingleId) {
              await onDeleteRecord(deleteSingleId);
              setDeleteSingleId(null);
              showAppToast({
                title: "REGISTRO ELIMINADO",
                message: "La inspección de habitación ha sido eliminada.",
                moduleLabel: "HABITACIONES",
                type: "info",
              });
            }
          }}
          title="Eliminar Inspección de Habitación"
          description="Para eliminar este registro de habitación, ingrese la clave autorizada."
          masterPin={config?.claveBorrarDatos || "VALQUIRIA"}
          validPins={[
            config?.claveBorrarDatos || "VALQUIRIA",
            config?.claveMaster || "VALQUIRIA",
          ]}
        />

        <DeletePinModal
          isOpen={isDeleteAllModalOpen}
          onClose={() => setIsDeleteAllModalOpen(false)}
          onConfirm={() => {
            onDeleteAll();
            setIsDeleteAllModalOpen(false);
          }}
          title="Eliminar Todo el Historial de Habitaciones"
          description="Esta acción eliminará permanentemente todas las inspecciones de habitaciones. Ingrese la clave de seguridad."
          masterPin={config?.claveBorrarDatos || "VALQUIRIA"}
          validPins={[config?.claveBorrarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
        />

        <DeletePinModal
          isOpen={isDownloadModalOpen}
          onClose={() => setIsDownloadModalOpen(false)}
          onConfirm={() => {
            handleDownloadExcel();
            setIsDownloadModalOpen(false);
          }}
          title="Confirmar Descarga de Historial"
          description="Ingrese la clave autorizada para descargar la bitácora de habitaciones en formato Excel."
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

  return null;
};

/* ========================================================================= */
/* MODAL: REPORTE DE INSPECCIÓN DE HABITACIÓN                                 */
/* ========================================================================= */
interface HabitacionReportModalProps {
  record: HabitacionRecord;
  onClose: () => void;
  onEdit?: () => void;
  hideEdit?: boolean;
}

const HabitacionReportModal: React.FC<HabitacionReportModalProps> = ({
  record,
  onClose,
  onEdit,
  hideEdit = false,
}) => {
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [expandedPhoto, setExpandedPhoto] = useState<{ url: string; label: string } | null>(null);
  const [copiedTextSuccess, setCopiedTextSuccess] = useState(false);
  const [copiedCollageSuccess, setCopiedCollageSuccess] = useState(false);

  const galleryPhotos = useMemo(() => {
    const out: { url: string; label: string }[] = [];
    (record.detalles || []).forEach((d) => {
      const list = Array.isArray(d.fotos) && d.fotos.length > 0
        ? d.fotos
        : d.fotoUrl
        ? [d.fotoUrl]
        : [];
      list.forEach((url, idx) => {
        if (typeof url === "string" && url.trim()) {
          out.push({
            url,
            label: list.length > 1 ? `${d.nombre} (Foto ${idx + 1})` : d.nombre,
          });
        }
      });
    });
    if (out.length === 0 && Array.isArray(record.photos)) {
      record.photos.forEach((url, idx) => {
        if (typeof url === "string" && url.trim()) {
          out.push({ url, label: `Foto ${idx + 1}` });
        }
      });
    }
    return out;
  }, [record]);

  const whatsappContent = useMemo(() => {
    if (record.detalles && record.detalles.length > 0) {
      return generateHabitacionWhatsAppText(
        record.habitacion,
        record.piso,
        record.responsable,
        record.fecha,
        record.hora,
        record.detalles,
        record.startTime,
        galleryPhotos.map((g) => g.url),
        record.responsableAmaDeLlaves
      );
    }
    return normalizeWhatsAppReportText(record.whatsappText || "");
  }, [record, galleryPhotos]);

  const handleCopyText = async () => {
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
  };

  const handleCopyCollage = async () => {
    const validPhotos = galleryPhotos.map((g) => g.url);
    const blob = await createPhotoCollageBlob(validPhotos, record);
    if (blob && typeof (window as any).ClipboardItem !== "undefined") {
      try {
        const item = new (window as any).ClipboardItem({
          [blob.type || "image/png"]: blob,
        });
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
  };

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
        <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between gap-3 bg-[#cbd5e1]">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-black text-gray-900 uppercase tracking-wide">
              REPORTE DE INSPECCIÓN
            </h3>
            <p className="text-[11px] font-mono text-gray-700 truncate">
              GENERADO EL {record.fechaHora || `${record.fecha} A LAS ${record.hora}`} • HABITACIÓN{" "}
              {record.habitacion} (PISO {record.piso})
            </p>
          </div>
          {!hideEdit && galleryPhotos.length > 0 && (
            <button
              type="button"
              onClick={() => setIsGalleryOpen(true)}
              title={`Ver fotografías adjuntas (${galleryPhotos.length})`}
              className="relative shrink-0 w-11 h-11 rounded-xl bg-black hover:bg-gray-800 text-white border border-gray-700 flex items-center justify-center shadow-md transition-all cursor-pointer group"
            >
              <ImageIcon className="w-5 h-5 text-cyan-400 group-hover:scale-110 transition-transform stroke-[2.2]" />
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-amber-400 text-black text-[10px] font-black flex items-center justify-center shadow-sm border border-black/20">
                {galleryPhotos.length}
              </span>
            </button>
          )}
        </div>

        {hideEdit ? (
          <div className="p-6 bg-[#cbd5e1] flex flex-col items-center justify-center">
            <div
              className={`w-full grid gap-3 ${
                galleryPhotos.length > 0 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
              }`}
            >
              <button
                type="button"
                onClick={handleCopyText}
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
                  onClick={handleCopyCollage}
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
          <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden p-6 grid grid-cols-1 md:grid-cols-2 gap-6 bg-[#cbd5e1]">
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
              <div
                className={`grid gap-3 pt-2 shrink-0 ${
                  galleryPhotos.length > 0 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
                }`}
              >
                <button
                  type="button"
                  onClick={handleCopyText}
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
                    onClick={handleCopyCollage}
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

            <div className="flex flex-col space-y-3 min-h-0">
              <div className="flex items-center justify-between shrink-0">
                <span className="text-xs font-black text-black uppercase tracking-wider">
                  DETALLES DE LA INSPECCIÓN
                </span>
                <span className="text-[11px] font-mono font-bold text-black">
                  {(record.detalles || []).length} artículos evaluados
                </span>
              </div>

              <div className="flex-1 min-h-[300px] md:min-h-0 md:max-h-[65vh] overflow-y-auto space-y-2 pr-1">
                {(record.detalles || []).map((det, idx) => {
                  const nota = isNotaItem(det.nombre);
                  const hasNov =
                    !!det.hasNovedad ||
                    det.estado === "NOVEDAD" ||
                    det.estado === "NOVEDAD Y OBSERVACIÓN" ||
                    !!det.novedadTexto;
                  const hasObs =
                    !!det.hasObservacion ||
                    det.estado === "OBSERVACIÓN" ||
                    (det.estado as string) === "OBSERVACION" ||
                    det.estado === "NOVEDAD Y OBSERVACIÓN" ||
                    !!det.observacionTexto;
                  const isSinNovedad = nota && !hasNov && !hasObs;
                  const novText = (
                    det.novedadTexto ||
                    (det.estado === "NOVEDAD" ? det.observacion : "") ||
                    ""
                  ).trim();
                  const obsText = (
                    det.observacionTexto ||
                    (det.estado === "OBSERVACIÓN" || (det.estado as string) === "OBSERVACION"
                      ? det.observacion
                      : "") ||
                    ""
                  ).trim();

                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-gray-300 bg-gray-100 shadow-xs text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-black uppercase">{det.nombre}</span>
                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          {!nota && (
                            <span
                              className={`text-[10px] font-black px-1.5 py-0.5 rounded-md uppercase tracking-wider border ${
                                det.existencia === "NO"
                                  ? "bg-red-100 text-red-900 border-red-300"
                                  : "bg-emerald-100 text-emerald-900 border-emerald-300"
                              }`}
                            >
                              {det.existencia === "NO" ? "NO" : "SÍ"}
                            </span>
                          )}
                          {hasNov && (
                            <span className="text-[10px] font-black text-rose-900 bg-rose-100 border border-rose-300 px-1.5 py-0.5 rounded-md uppercase tracking-wider">
                              NOVEDAD
                            </span>
                          )}
                          {hasObs && (
                            <span className="text-[10px] font-black text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded-md uppercase tracking-wider">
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
                      {hasNov && novText && (
                        <div className="text-[11px] text-black bg-gray-300 p-2 rounded-lg border border-gray-400">
                          <strong className="text-black font-black">Novedad:</strong> {novText}
                        </div>
                      )}
                      {hasObs && obsText && (
                        <div className="text-[11px] text-black bg-gray-300 p-2 rounded-lg border border-gray-400">
                          <strong className="text-black font-black">Observación:</strong> {obsText}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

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

      {/* Photo Gallery Modal */}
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
                  <h4 className="text-sm sm:text-base font-black uppercase tracking-wide text-gray-900 truncate">
                    FOTOGRAFÍAS ADJUNTAS ({galleryPhotos.length})
                  </h4>
                  <p className="text-[11px] font-mono text-gray-700 truncate">
                    HABITACIÓN {record.habitacion} • {record.fechaHora}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGalleryOpen(false)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white text-xs font-bold cursor-pointer border border-[#2b2d35]"
              >
                <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                <span>Cerrar</span>
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 bg-[#cbd5e1]">
              {galleryPhotos.map((p, idx) => (
                <div
                  key={idx}
                  onClick={() => setExpandedPhoto(p)}
                  className="bg-white rounded-xl border border-gray-300 overflow-hidden shadow-xs cursor-pointer hover:shadow-md transition-all group"
                >
                  <div className="aspect-square bg-black overflow-hidden relative">
                    <img
                      src={p.url}
                      alt={p.label}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                  <div className="p-2 text-[10px] font-black text-gray-900 uppercase truncate text-center">
                    {p.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {expandedPhoto && (
        <div
          className="fixed inset-0 z-80 bg-black/92 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setExpandedPhoto(null)}
        >
          <div
            className="max-w-3xl w-full bg-[#1c1d22] border border-gray-700 rounded-2xl p-4 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white">
              <span className="text-xs sm:text-sm font-black uppercase">{expandedPhoto.label}</span>
              <button
                type="button"
                onClick={() => setExpandedPhoto(null)}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <X className="w-4 h-4 text-red-500" />
                <span>Cerrar</span>
              </button>
            </div>
            <img
              src={expandedPhoto.url}
              alt={expandedPhoto.label}
              className="max-h-[75vh] w-full object-contain rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};

/* ========================================================================= */
/* MODAL: EDITAR INSPECCIÓN DE HABITACIÓN                                     */
/* ========================================================================= */
interface EditHabitacionModalProps {
  record: HabitacionRecord;
  directory: DirectoryItem[];
  onClose: () => void;
  onSave: (id: string, updates: Partial<HabitacionRecord>) => Promise<void>;
}

const EditHabitacionModal: React.FC<EditHabitacionModalProps> = ({
  record,
  directory,
  onClose,
  onSave,
}) => {
  const [responsable, setResponsable] = useState(record.responsable || "");
  const [responsableAmaDeLlaves, setResponsableAmaDeLlaves] = useState(
    record.responsableAmaDeLlaves || ""
  );
  const [items, setItems] = useState<HabitacionItemDetail[]>(
    () => (record.detalles || []).map((d) => ({ ...d }))
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record.id || isSaving) return;

    const cleanItems = items.map((d) => {
      const nota = isNotaItem(d.nombre);
      const hasNov = !!d.hasNovedad;
      const hasObs = !!d.hasObservacion;
      const novTrim = hasNov ? (d.novedadTexto || "").trim() : "";
      const obsTrim = hasObs ? (d.observacionTexto || "").trim() : "";
      let estado = "SIN NOVEDAD";
      let combinedObs = "";
      if (hasNov && hasObs) {
        estado = "NOVEDAD Y OBSERVACIÓN";
        combinedObs = `Novedad: ${novTrim} | Observación: ${obsTrim}`;
      } else if (hasNov) {
        estado = "NOVEDAD";
        combinedObs = novTrim;
      } else if (hasObs) {
        estado = "OBSERVACIÓN";
        combinedObs = obsTrim;
      }
      return {
        ...d,
        ...(nota ? {} : { existencia: d.existencia === "NO" ? "NO" : "SI" }),
        estado,
        observacion: combinedObs,
        hasNovedad: hasNov,
        hasObservacion: hasObs,
        novedadTexto: novTrim,
        observacionTexto: obsTrim,
      } as HabitacionItemDetail;
    });

    const whatsappText = generateHabitacionWhatsAppText(
      record.habitacion,
      record.piso,
      responsable,
      record.fecha,
      record.hora,
      cleanItems,
      record.startTime,
      record.photos,
      responsableAmaDeLlaves
    );

    setIsSaving(true);
    try {
      await onSave(record.id, {
        responsable: responsable.trim().toUpperCase(),
        responsableAmaDeLlaves: responsableAmaDeLlaves.trim().toUpperCase(),
        detalles: cleanItems,
        whatsappText,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-70 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#cbd5e1] border border-gray-400/80 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-gray-900"
      >
        <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between">
          <div>
            <h3 className="text-base sm:text-lg font-black uppercase tracking-wide">
              EDITAR HABITACIÓN {record.habitacion}
            </h3>
            <p className="text-xs text-gray-700 font-medium">
              Piso {record.piso} • {record.fechaHora}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-[#1c1d22] text-white cursor-pointer"
          >
            <X className="w-4 h-4 text-red-500" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-black uppercase">Responsable Seguridad</label>
              <input
                type="text"
                required
                list="edit-hab-resp-list"
                value={responsable}
                onChange={(e) => setResponsable(e.target.value.toUpperCase())}
                className="w-full bg-white border border-gray-400 rounded-xl px-4 py-2.5 text-sm font-bold uppercase focus:outline-none focus:border-black"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-black uppercase">Responsable Ama de Llaves</label>
              <input
                type="text"
                required
                list="edit-hab-resp-list"
                value={responsableAmaDeLlaves}
                onChange={(e) => setResponsableAmaDeLlaves(e.target.value.toUpperCase())}
                className="w-full bg-white border border-gray-400 rounded-xl px-4 py-2.5 text-sm font-bold uppercase focus:outline-none focus:border-black"
              />
            </div>

            <datalist id="edit-hab-resp-list">
              {directory.map((d) => (
                <option key={d.id} value={d.nombre} />
              ))}
            </datalist>
          </div>

          <div className="space-y-2.5">
            {items.map((det, idx) => {
              const nota = isNotaItem(det.nombre);
              return (
                <div
                  key={det.nombre}
                  className="bg-white rounded-xl border border-gray-300 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase">{det.nombre}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {!nota && (
                        <div className="flex items-center gap-1 bg-gray-100 p-0.5 rounded-lg border border-gray-300">
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, existencia: "SI" } : it))
                              )
                            }
                            className={`px-2.5 py-0.5 rounded text-[10px] font-black cursor-pointer ${
                              det.existencia !== "NO" ? "bg-emerald-700 text-white" : "text-gray-600"
                            }`}
                          >
                            SÍ
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, existencia: "NO" } : it))
                              )
                            }
                            className={`px-2.5 py-0.5 rounded text-[10px] font-black cursor-pointer ${
                              det.existencia === "NO" ? "bg-red-600 text-white" : "text-gray-600"
                            }`}
                          >
                            NO
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? {
                                    ...it,
                                    hasNovedad: false,
                                    hasObservacion: false,
                                    novedadTexto: "",
                                    observacionTexto: "",
                                  }
                                : it
                            )
                          )
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-black border cursor-pointer ${
                          !det.hasNovedad && !det.hasObservacion
                            ? "bg-black text-white border-black"
                            : "bg-gray-100 text-gray-700 border-gray-300"
                        }`}
                      >
                        SIN NOVEDAD
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, hasNovedad: !it.hasNovedad } : it
                            )
                          )
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-black border cursor-pointer ${
                          det.hasNovedad
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-gray-100 text-gray-700 border-gray-300"
                        }`}
                      >
                        NOVEDAD
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, hasObservacion: !it.hasObservacion } : it
                            )
                          )
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-black border cursor-pointer ${
                          det.hasObservacion
                            ? "bg-amber-500 text-white border-amber-500"
                            : "bg-gray-100 text-gray-700 border-gray-300"
                        }`}
                      >
                        OBSERVACIÓN
                      </button>
                    </div>
                  </div>
                  {det.hasNovedad && (
                    <input
                      type="text"
                      value={det.novedadTexto || ""}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, novedadTexto: e.target.value } : it
                          )
                        )
                      }
                      placeholder="Detalle de la novedad..."
                      className="w-full border border-rose-400 rounded-lg px-3 py-1.5 text-xs"
                    />
                  )}
                  {det.hasObservacion && (
                    <input
                      type="text"
                      value={det.observacionTexto || ""}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, observacionTexto: e.target.value } : it
                          )
                        )
                      }
                      placeholder="Detalle de la observación..."
                      className="w-full border border-amber-400 rounded-lg px-3 py-1.5 text-xs"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-gray-300 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#1c1d22] text-white text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold cursor-pointer flex items-center gap-2"
          >
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{isSaving ? "Guardando..." : "Guardar Cambios"}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
