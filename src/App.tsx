import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  setDoc,
  getDocs,
  writeBatch,
  query,
  orderBy,
} from "firebase/firestore";
import { db } from "./firebase";
import { formatMonthSpanish, formatDateTime } from "./utils/dateUtils";
import { normalizeSearchText } from "./utils/searchUtils";
import {
  ModuleType,
  ColaboradorRecord,
  ContratistaRecord,
  ExtraRecord,
  ToyotaRecord,
  VirdCardRecord,
  PlantaElectricaRecord,
  GestionMaterialesRecord,
  RadioRecord,
  CandadoRecord,
  MasterConfig,
  AuditoriaRecord,
  DirectoryItem,
  CombustibleRecord,
  RecorridoRecord,
  HabitacionRecord,
} from "./types";
import { Sidebar } from "./components/Sidebar";
import { ColaboradoresView } from "./components/ColaboradoresView";
import { ContratistasView } from "./components/ContratistasView";
import { ExtrasView } from "./components/ExtrasView";
import { ToyotaView } from "./components/ToyotaView";
import { VirdCardView } from "./components/VirdCardView";
import { PlantaElectricaView } from "./components/PlantaElectricaView";
import { GestionMaterialesView } from "./components/GestionMaterialesView";
import { CombustibleSectionView } from "./components/CombustibleSectionView";
import { RecorridosView } from "./components/RecorridosView";
import { HabitacionesView } from "./components/HabitacionesView";
import { RadiosView } from "./components/RadiosView";
import { CandadosView } from "./components/CandadosView";
import { ResidualView } from "./components/ResidualView";
import { MasterView } from "./components/MasterView";
import { UniversalScannerView } from "./components/UniversalScannerView";
import { SectionAccessGate } from "./components/SectionAccessGate";
import { AppAccessGate } from "./components/AppAccessGate";
import { DateSettingsModal } from "./components/DateSettingsModal";
import { DirectoryModal } from "./components/DirectoryModal";
import { GeminiAIModal } from "./components/GeminiAIModal";
import { DeletePinModal } from "./components/DeletePinModal";
import { SuccessToastContainer, showAppToast } from "./components/SuccessToast";
import { loadRecorridosDraftMeta, syncPendingRecorridos } from "./utils/recorridosDraftStorage";
import { loadHabitacionesDraftMeta, syncPendingHabitaciones } from "./utils/habitacionesDraftStorage";
import { Database, Archive, Calendar, ChevronRight, Check, Package, Trash2 } from "lucide-react";

const getModuleFriendlyName = (colName: string): string => {
  switch (colName) {
    case "colaboradores":
    case "dir_colaboradores":
      return "COLABORADORES";
    case "contratistas":
    case "dir_contratistas":
      return "CONTRATISTAS";
    case "extras":
    case "dir_extras":
      return "PERSONAL EXTRA";
    case "toyota":
      return "CONTROL TOYOTA";
    case "vird_card":
    case "dir_virdcard":
      return "VIRD CARD";
    case "planta_electrica":
      return "PLANTA ELÉCTRICA";
    case "gestion_materiales":
      return "GESTIÓN MATERIALES";
    case "gasolina":
      return "GASOLINA";
    case "gasoil":
      return "GASOIL";
    case "recorridos":
      return "RECORRIDOS";
    case "habitaciones":
      return "HABITACIONES";
    case "radios":
    case "dir_radios":
      return "RADIOS";
    case "candados":
    case "dir_candados":
      return "CANDADOS";
    case "auditoria":
      return "AUDITORÍA";
    default:
      return colName.replace(/_/g, " ").toUpperCase();
  }
};

const SERVER_SYNCED_RECORD_COLS = [
  "recorridos",
  "habitaciones",
  "colaboradores",
  "contratistas",
  "extras",
  "radios",
  "vird_card",
  "candados",
  "toyota",
  "gasolina",
  "gasoil",
  "gestion_materiales",
  "planta_electrica",
] as const;

const SERVER_SYNCED_DIR_COLS = [
  "dir_colaboradores",
  "dir_contratistas",
  "dir_extras",
  "dir_radios",
  "dir_virdcard",
  "dir_candados",
] as const;

const isServerRecordCol = (col: string) =>
  (SERVER_SYNCED_RECORD_COLS as readonly string[]).includes(col);

const isServerDirCol = (col: string) =>
  (SERVER_SYNCED_DIR_COLS as readonly string[]).includes(col);

export default function App() {
  const getLocalDateString = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const isStandaloneRecorridosForm = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return (
      vista === "recorridos-formulario" ||
      path === "/recorridos-formulario" ||
      path.endsWith("/recorridos/formulario") ||
      hash.includes("recorridos-formulario")
    );
  })();

  const isStandaloneHabitacionesForm = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return (
      vista === "habitaciones-formulario" ||
      path === "/habitaciones-formulario" ||
      path.endsWith("/habitaciones/formulario") ||
      hash.includes("habitaciones-formulario")
    );
  })();

  const isStandaloneUniversalScanner = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return (
      vista === "escaner-universal" ||
      vista === "scanner-universal" ||
      path === "/escaner-universal" ||
      path.endsWith("/escaner-universal") ||
      hash.includes("escaner-universal")
    );
  })();

  const isStandaloneToyotaRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return (
      vista === "toyota-registro" ||
      vista === "toyota-formulario" ||
      path === "/toyota-registro" ||
      path.endsWith("/toyota-registro") ||
      hash.includes("toyota-registro")
    );
  })();

  const isStandaloneGasolinaRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "gasolina-registro" || path === "/gasolina-registro" || path.endsWith("/gasolina/registro") || hash.includes("gasolina-registro");
  })();

  const isStandaloneGasoilRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "gasoil-registro" || path === "/gasoil-registro" || path.endsWith("/gasoil/registro") || hash.includes("gasoil-registro");
  })();

  const isStandaloneMaterialesRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "materiales-registro" || vista === "gestion-materiales-registro" || path === "/materiales-registro" || path.endsWith("/materiales/registro") || hash.includes("materiales-registro");
  })();

  const isStandalonePlantaRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "planta-registro" || vista === "planta-electrica-registro" || path === "/planta-registro" || path.endsWith("/planta/registro") || hash.includes("planta-registro");
  })();

  const isStandaloneColaboradoresRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "colaboradores-registro" || vista === "colaboradores-formulario" || path === "/colaboradores-registro" || path.endsWith("/colaboradores/registro") || hash.includes("colaboradores-registro");
  })();

  const isStandaloneContratistasRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "contratistas-registro" || vista === "contratistas-formulario" || path === "/contratistas-registro" || path.endsWith("/contratistas/registro") || hash.includes("contratistas-registro");
  })();

  const isStandaloneExtrasRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "extras-registro" || vista === "extras-formulario" || path === "/extras-registro" || path.endsWith("/extras/registro") || hash.includes("extras-registro");
  })();

  const isStandaloneVirdCardRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "virdcard-registro" || vista === "vird-card-registro" || vista === "virdcard-formulario" || path === "/virdcard-registro" || path.endsWith("/virdcard/registro") || hash.includes("virdcard-registro");
  })();

  const isStandaloneCandadosRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "candados-registro" || vista === "candados-formulario" || path === "/candados-registro" || path.endsWith("/candados/registro") || hash.includes("candados-registro");
  })();

  const isStandaloneRadiosRegistro = (() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const vista = (params.get("vista") || params.get("view") || params.get("mode") || "").toLowerCase();
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return vista === "radios-registro" || vista === "radios-formulario" || path === "/radios-registro" || path.endsWith("/radios/registro") || hash.includes("radios-registro");
  })();

  const isAnyStandaloneView =
    isStandaloneRecorridosForm ||
    isStandaloneHabitacionesForm ||
    isStandaloneUniversalScanner ||
    isStandaloneToyotaRegistro ||
    isStandaloneGasolinaRegistro ||
    isStandaloneGasoilRegistro ||
    isStandaloneMaterialesRegistro ||
    isStandalonePlantaRegistro ||
    isStandaloneColaboradoresRegistro ||
    isStandaloneContratistasRegistro ||
    isStandaloneExtrasRegistro ||
    isStandaloneVirdCardRegistro ||
    isStandaloneCandadosRegistro ||
    isStandaloneRadiosRegistro;

  const [currentModule, setCurrentModule] = useState<ModuleType>(() => {
    if (typeof window === "undefined" || isAnyStandaloneView) return "colaboradores";
    const habDraftMeta = loadHabitacionesDraftMeta();
    if (habDraftMeta?.origin === "scanner_habitaciones" && habDraftMeta.directScannerSession) {
      return "scanner";
    }
    if (habDraftMeta?.origin === "main_habitaciones") {
      return "habitaciones";
    }
    const draftMeta = loadRecorridosDraftMeta();
    if (draftMeta?.origin === "scanner_recorridos" && draftMeta.directScannerSession) {
      return "scanner";
    }
    if (draftMeta?.origin === "main_recorridos") {
      return "recorridos";
    }
    return "colaboradores";
  });
  const [moduleDateFilters, setModuleDateFilters] = useState<Record<string, string>>({});
  const [dateFilterTargetModule, setDateFilterTargetModule] = useState<string>("colaboradores");

  const getModuleDate = (mod: string) => {
    return moduleDateFilters[mod] || "all";
  };

  const getModuleFilterTitle = (mod: string) => {
    const names: Record<string, string> = {
      colaboradores: "COLABORADORES",
      contratistas: "CONTRATISTAS",
      extras: "EXTRAS",
      toyota: "TOYOTA",
      vird_card: "VIRD CARD",
      planta_electrica: "PLANTA ELÉCTRICA",
      gestion_materiales: "GESTIÓN DE MATERIALES",
      gasolina: "GASOLINA",
      gasoil: "GASOIL",
      recorridos: "RECORRIDOS",
      habitaciones: "HABITACIONES",
      radios: "RADIOS",
      candados: "CANDADOS",
    };
    const sectionName = names[mod] || mod.toUpperCase().replace(/_/g, " ");
    return `FILTRO ${sectionName}`;
  };

  const handleOpenDateSettingsForModule = (mod: string) => {
    setDateFilterTargetModule(mod);
    setIsDateSettingsOpen(true);
  };

  const handleSaveDateFilter = (date: string) => {
    setModuleDateFilters((prev) => ({
      ...prev,
      [dateFilterTargetModule]: date,
    }));
  };

  const [isDateSettingsAuthOpen, setIsDateSettingsAuthOpen] = useState(false);
  const [isDateSettingsOpen, setIsDateSettingsOpen] = useState(false);
  const [tempDate, setTempDate] = useState(getLocalDateString(new Date()));

  const [isGeminiOpen, setIsGeminiOpen] = useState(false);
  const [isResidualOpen, setIsResidualOpen] = useState(false);
  const [isResidualAuthOpen, setIsResidualAuthOpen] = useState(false);
  const [directoryModalState, setDirectoryModalState] = useState<{
    isOpen: boolean;
    collectionName: string;
    title: string;
    fields: { key: keyof DirectoryItem; label: string; placeholder: string }[];
  }>({
    isOpen: false,
    collectionName: "directory_colaboradores",
    title: "Colaboradores",
    fields: [],
  });

  const [deleteAllTarget, setDeleteAllTarget] = useState<{
    colName: string;
    moduleName: string;
  } | null>(null);

  const [pendingDirectoryTarget, setPendingDirectoryTarget] = useState<{
    collectionName: string;
    title: string;
    fields: { key: keyof DirectoryItem; label: string; placeholder: string }[];
  } | null>(null);

  const [isAppUnlocked, setIsAppUnlocked] = useState(false);

  // Master security configs
  const [masterConfig, setMasterConfig] = useState<MasterConfig>(() => {
    try {
      const saved = localStorage.getItem("control_acceso_master_config");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.claveMaster === "TETRAGRAMATON" || !parsed.claveMaster) {
          parsed.claveMaster = "VALQUIRIA";
        }
        if (!parsed.claveAccesoApp) {
          parsed.claveAccesoApp = "CECOM";
        }
        Object.keys(parsed).forEach((k) => {
          if (parsed[k] === "TETRAGRAMATON") parsed[k] = "VALQUIRIA";
        });
        localStorage.setItem("control_acceso_master_config", JSON.stringify(parsed));
        return parsed;
      }
    } catch (e) {}
    return {
      claveMaster: "VALQUIRIA",
      claveAccesoApp: "CECOM",
      claveBorrarDatos: "VALQUIRIA",
      claveDescargarDatos: "VALQUIRIA",
      claveEditar: "VALQUIRIA",
      claveBaseDatos: "VALQUIRIA",
      claveResidual: "VALQUIRIA",
      claveHistorial: "VALQUIRIA",
      claveQrRecorridos: "VALQUIRIA",
    };
  });

  const [unlockedModules, setUnlockedModules] = useState<Record<string, boolean>>({
    colaboradores: true,
    contratistas: true,
    extras: true,
    toyota: true,
    vird_card: true,
    planta_electrica: true,
    gestion_materiales: true,
    gasolina: true,
    gasoil: true,
    recorridos: true,
    habitaciones: true,
    radios: true,
    candados: true,
    residual: false,
    master: false,
  });

  // Firestore Realtime Data States
  const [colaboradores, setColaboradores] = useState<ColaboradorRecord[]>([]);
  const [contratistas, setContratistas] = useState<ContratistaRecord[]>([]);
  const [extras, setExtras] = useState<ExtraRecord[]>([]);
  const [toyota, setToyota] = useState<ToyotaRecord[]>([]);
  const [virdCard, setVirdCard] = useState<VirdCardRecord[]>([]);
  const [plantaElectrica, setPlantaElectrica] = useState<PlantaElectricaRecord[]>([]);
  const [gestionMateriales, setGestionMateriales] = useState<GestionMaterialesRecord[]>([]);
  const [gasolinaRecords, setGasolinaRecords] = useState<CombustibleRecord[]>([]);
  const [gasoilRecords, setGasoilRecords] = useState<CombustibleRecord[]>([]);
  const [firestoreRecorridos, setFirestoreRecorridos] = useState<RecorridoRecord[]>([]);
  const [firestoreHabitaciones, setFirestoreHabitaciones] = useState<HabitacionRecord[]>([]);
  const [serverRecords, setServerRecords] = useState<Record<string, any[]>>({
    recorridos: [],
    habitaciones: [],
    colaboradores: [],
    contratistas: [],
    extras: [],
    radios: [],
    vird_card: [],
    candados: [],
    toyota: [],
    gasolina: [],
    gasoil: [],
    gestion_materiales: [],
    planta_electrica: [],
  });
  const [serverLoadedCols, setServerLoadedCols] = useState<Record<string, boolean>>({});
  const deletedIdsByColRef = useRef<Record<string, Set<string>>>({});
  const syncedLegacyColsRef = useRef<Set<string>>(new Set());

  const [radios, setRadios] = useState<RadioRecord[]>([]);
  const [candados, setCandados] = useState<CandadoRecord[]>([]);
  const [auditoria, setAuditoria] = useState<AuditoriaRecord[]>([]);

  // Directory Data States
  const [dirColaboradores, setDirColaboradores] = useState<DirectoryItem[]>([]);
  const [dirContratistas, setDirContratistas] = useState<DirectoryItem[]>([]);
  const [dirExtras, setDirExtras] = useState<DirectoryItem[]>([]);
  const [dirVirdCard, setDirVirdCard] = useState<DirectoryItem[]>([]);
  const [dirRadios, setDirRadios] = useState<DirectoryItem[]>([]);
  const [dirCandados, setDirCandados] = useState<DirectoryItem[]>([]);
  const [serverDirs, setServerDirs] = useState<Record<string, DirectoryItem[]>>({
    dir_colaboradores: [],
    dir_contratistas: [],
    dir_extras: [],
    dir_radios: [],
    dir_virdcard: [],
    dir_candados: [],
  });

  const mergeById = useCallback(<T extends { id?: string; timestamp?: number; createdAt?: number }>(
    col: string,
    firestoreList: T[],
    serverList: T[]
  ): T[] => {
    const deletedSet = deletedIdsByColRef.current[col];
    const map = new Map<string, T>();
    for (const r of firestoreList) {
      if (r.id && (!deletedSet || !deletedSet.has(r.id))) {
        map.set(r.id, r);
      }
    }
    for (const r of serverList) {
      if (r.id && (!deletedSet || !deletedSet.has(r.id))) {
        const existing = map.get(r.id);
        map.set(r.id, existing ? { ...existing, ...r } : r);
      }
    }
    const merged = Array.from(map.values());
    merged.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
    return merged;
  }, []);

  const effectiveColaboradores = useMemo(
    () => mergeById<ColaboradorRecord>("colaboradores", colaboradores, serverRecords.colaboradores || []),
    [colaboradores, serverRecords.colaboradores, mergeById]
  );
  const effectiveContratistas = useMemo(
    () => mergeById<ContratistaRecord>("contratistas", contratistas, serverRecords.contratistas || []),
    [contratistas, serverRecords.contratistas, mergeById]
  );
  const effectiveExtras = useMemo(
    () => mergeById<ExtraRecord>("extras", extras, serverRecords.extras || []),
    [extras, serverRecords.extras, mergeById]
  );
  const effectiveRadios = useMemo(
    () => mergeById<RadioRecord>("radios", radios, serverRecords.radios || []),
    [radios, serverRecords.radios, mergeById]
  );
  const effectiveVirdCard = useMemo(
    () => mergeById<VirdCardRecord>("vird_card", virdCard, serverRecords.vird_card || []),
    [virdCard, serverRecords.vird_card, mergeById]
  );
  const effectiveCandados = useMemo(
    () => mergeById<CandadoRecord>("candados", candados, serverRecords.candados || []),
    [candados, serverRecords.candados, mergeById]
  );
  const effectiveToyota = useMemo(
    () => mergeById<ToyotaRecord>("toyota", toyota, serverRecords.toyota || []),
    [toyota, serverRecords.toyota, mergeById]
  );
  const effectivePlantaElectrica = useMemo(
    () => mergeById<PlantaElectricaRecord>("planta_electrica", plantaElectrica, serverRecords.planta_electrica || []),
    [plantaElectrica, serverRecords.planta_electrica, mergeById]
  );
  const effectiveGestionMateriales = useMemo(
    () => mergeById<GestionMaterialesRecord>("gestion_materiales", gestionMateriales, serverRecords.gestion_materiales || []),
    [gestionMateriales, serverRecords.gestion_materiales, mergeById]
  );
  const effectiveGasolina = useMemo(
    () => mergeById<CombustibleRecord>("gasolina", gasolinaRecords, serverRecords.gasolina || []),
    [gasolinaRecords, serverRecords.gasolina, mergeById]
  );
  const effectiveGasoil = useMemo(
    () => mergeById<CombustibleRecord>("gasoil", gasoilRecords, serverRecords.gasoil || []),
    [gasoilRecords, serverRecords.gasoil, mergeById]
  );
  const recorridosRecords = useMemo(
    () => mergeById<RecorridoRecord>("recorridos", firestoreRecorridos, serverRecords.recorridos || []),
    [firestoreRecorridos, serverRecords.recorridos, mergeById]
  );
  const habitacionesRecords = useMemo(
    () => mergeById<HabitacionRecord>("habitaciones", firestoreHabitaciones, serverRecords.habitaciones || []),
    [firestoreHabitaciones, serverRecords.habitaciones, mergeById]
  );

  const effectiveDirColaboradores = useMemo(
    () => mergeById<DirectoryItem>("dir_colaboradores", dirColaboradores, serverDirs.dir_colaboradores || []),
    [dirColaboradores, serverDirs.dir_colaboradores, mergeById]
  );
  const effectiveDirContratistas = useMemo(
    () => mergeById<DirectoryItem>("dir_contratistas", dirContratistas, serverDirs.dir_contratistas || []),
    [dirContratistas, serverDirs.dir_contratistas, mergeById]
  );
  const effectiveDirExtras = useMemo(
    () => mergeById<DirectoryItem>("dir_extras", dirExtras, serverDirs.dir_extras || []),
    [dirExtras, serverDirs.dir_extras, mergeById]
  );
  const effectiveDirRadios = useMemo(
    () => mergeById<DirectoryItem>("dir_radios", dirRadios, serverDirs.dir_radios || []),
    [dirRadios, serverDirs.dir_radios, mergeById]
  );
  const effectiveDirVirdCard = useMemo(
    () => mergeById<DirectoryItem>("dir_virdcard", dirVirdCard, serverDirs.dir_virdcard || []),
    [dirVirdCard, serverDirs.dir_virdcard, mergeById]
  );
  const effectiveDirCandados = useMemo(
    () => mergeById<DirectoryItem>("dir_candados", dirCandados, serverDirs.dir_candados || []),
    [dirCandados, serverDirs.dir_candados, mergeById]
  );

  const personPhotoMap = useMemo(() => {
    const map = new Map<string, string>();
    const addEntry = (name?: string, fotoUrl?: string) => {
      if (!name || !fotoUrl) return;
      const key = normalizeSearchText(name).replace(/\s+/g, " ");
      if (key && !map.has(key)) {
        map.set(key, fotoUrl);
      }
    };
    effectiveDirColaboradores.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    effectiveDirContratistas.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    effectiveDirExtras.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    effectiveColaboradores.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombreApellido, d.fotoUrl));
    effectiveContratistas.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombreApellido, d.fotoUrl));
    effectiveExtras.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombreApellido, d.fotoUrl));
    effectiveDirVirdCard.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    effectiveDirRadios.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    effectiveDirCandados.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    return map;
  }, [
    effectiveDirColaboradores,
    effectiveDirContratistas,
    effectiveDirExtras,
    effectiveColaboradores,
    effectiveContratistas,
    effectiveExtras,
    effectiveDirVirdCard,
    effectiveDirRadios,
    effectiveDirCandados,
  ]);

  const getActiveModuleRecords = (mod: string) => {
    switch (mod) {
      case "colaboradores":
        return effectiveColaboradores.filter((r) => !r.isDeleted);
      case "contratistas":
        return effectiveContratistas.filter((r) => !r.isDeleted);
      case "extras":
        return effectiveExtras.filter((r) => !r.isDeleted);
      case "toyota":
        return effectiveToyota.filter((r) => !r.isDeleted);
      case "vird_card":
        return effectiveVirdCard.filter((r) => !r.isDeleted);
      case "planta_electrica":
        return effectivePlantaElectrica.filter((r) => !r.isDeleted);
      case "gestion_materiales":
        return effectiveGestionMateriales.filter((r) => !r.isDeleted);
      case "gasolina":
        return effectiveGasolina.filter((r) => !r.isDeleted);
      case "gasoil":
        return effectiveGasoil.filter((r) => !r.isDeleted);
      case "recorridos":
        return recorridosRecords.filter((r) => !r.isDeleted);
      case "habitaciones":
        return habitacionesRecords.filter((r) => !r.isDeleted);
      case "radios":
        return effectiveRadios.filter((r) => !r.isDeleted);
      case "candados":
        return effectiveCandados.filter((r) => !r.isDeleted);
      default:
        return [];
    }
  };

  const fetchServerCollection = useCallback(async (col: string) => {
    try {
      const res = await fetch(`/api/collections/${encodeURIComponent(col)}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.records)) {
        if (isServerDirCol(col)) {
          setServerDirs((prev) => ({ ...prev, [col]: data.records }));
        } else {
          setServerRecords((prev) => ({ ...prev, [col]: data.records }));
          setServerLoadedCols((prev) => (prev[col] ? prev : { ...prev, [col]: true }));
        }
      }
    } catch (err) {
      console.warn(`Could not fetch server collection ${col}:`, err);
    }
  }, []);

  const fetchRelevantServerCollections = useCallback(async () => {
    if (isStandaloneRecorridosForm || isStandaloneHabitacionesForm) {
      await fetchServerCollection("dir_colaboradores");
      return;
    }
    if (isStandaloneToyotaRegistro) {
      await Promise.all([
        fetchServerCollection("toyota"),
        fetchServerCollection("colaboradores"),
        fetchServerCollection("contratistas"),
        fetchServerCollection("extras"),
        fetchServerCollection("dir_colaboradores"),
        fetchServerCollection("dir_contratistas"),
        fetchServerCollection("dir_extras"),
      ]);
      return;
    }
    if (isStandaloneGasolinaRegistro) {
      await fetchServerCollection("gasolina");
      return;
    }
    if (isStandaloneGasoilRegistro) {
      await fetchServerCollection("gasoil");
      return;
    }
    if (isStandaloneMaterialesRegistro) {
      await fetchServerCollection("gestion_materiales");
      return;
    }
    if (isStandalonePlantaRegistro) {
      await fetchServerCollection("planta_electrica");
      return;
    }
    if (isStandaloneColaboradoresRegistro) {
      await Promise.all([fetchServerCollection("colaboradores"), fetchServerCollection("dir_colaboradores")]);
      return;
    }
    if (isStandaloneContratistasRegistro) {
      await Promise.all([fetchServerCollection("contratistas"), fetchServerCollection("dir_contratistas")]);
      return;
    }
    if (isStandaloneExtrasRegistro) {
      await Promise.all([fetchServerCollection("extras"), fetchServerCollection("dir_extras")]);
      return;
    }
    if (isStandaloneVirdCardRegistro) {
      await Promise.all([fetchServerCollection("vird_card"), fetchServerCollection("dir_virdcard")]);
      return;
    }
    if (isStandaloneCandadosRegistro) {
      await Promise.all([fetchServerCollection("candados"), fetchServerCollection("dir_candados")]);
      return;
    }
    if (isStandaloneRadiosRegistro) {
      await Promise.all([fetchServerCollection("radios"), fetchServerCollection("dir_radios")]);
      return;
    }
    const recordCols = isStandaloneUniversalScanner
      ? ["colaboradores", "contratistas", "extras", "radios", "vird_card", "candados"]
      : [...SERVER_SYNCED_RECORD_COLS];
    const dirCols = [...SERVER_SYNCED_DIR_COLS];
    await Promise.all([
      ...recordCols.map((c) => fetchServerCollection(c)),
      ...dirCols.map((c) => fetchServerCollection(c)),
    ]);
  }, [
    isStandaloneRecorridosForm,
    isStandaloneHabitacionesForm,
    isStandaloneUniversalScanner,
    isStandaloneToyotaRegistro,
    isStandaloneGasolinaRegistro,
    isStandaloneGasoilRegistro,
    isStandaloneMaterialesRegistro,
    isStandalonePlantaRegistro,
    isStandaloneColaboradoresRegistro,
    isStandaloneContratistasRegistro,
    isStandaloneExtrasRegistro,
    isStandaloneVirdCardRegistro,
    isStandaloneCandadosRegistro,
    isStandaloneRadiosRegistro,
    fetchServerCollection,
  ]);

  // Sync server collections & SSE real-time updates (works across phones, tabs, iframes)
  useEffect(() => {
    fetchRelevantServerCollections();

    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource("/api/events");
      eventSource.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          const col: string | undefined = payload?.collection;
          if (!col) return;

          if ((isStandaloneRecorridosForm || isStandaloneHabitacionesForm) && col !== "dir_colaboradores") return;
          if (
            isStandaloneUniversalScanner &&
            col !== "colaboradores" &&
            col !== "contratistas" &&
            col !== "extras" &&
            col !== "radios" &&
            col !== "vird_card" &&
            col !== "candados" &&
            !isServerDirCol(col)
          ) {
            return;
          }
          if (
            isStandaloneToyotaRegistro &&
            col !== "toyota" &&
            col !== "colaboradores" &&
            col !== "contratistas" &&
            col !== "extras" &&
            col !== "dir_colaboradores" &&
            col !== "dir_contratistas" &&
            col !== "dir_extras"
          ) {
            return;
          }
          if (isStandaloneGasolinaRegistro && col !== "gasolina") return;
          if (isStandaloneGasoilRegistro && col !== "gasoil") return;
          if (isStandaloneMaterialesRegistro && col !== "gestion_materiales") return;
          if (isStandalonePlantaRegistro && col !== "planta_electrica") return;
          if (isStandaloneColaboradoresRegistro && col !== "colaboradores" && col !== "dir_colaboradores") return;
          if (isStandaloneContratistasRegistro && col !== "contratistas" && col !== "dir_contratistas") return;
          if (isStandaloneExtrasRegistro && col !== "extras" && col !== "dir_extras") return;
          if (isStandaloneVirdCardRegistro && col !== "vird_card" && col !== "dir_virdcard") return;
          if (isStandaloneCandadosRegistro && col !== "candados" && col !== "dir_candados") return;
          if (isStandaloneRadiosRegistro && col !== "radios" && col !== "dir_radios") return;

          if (payload.type === "upsert" && payload.record) {
            if (deletedIdsByColRef.current[col]) {
              deletedIdsByColRef.current[col].delete(payload.record.id);
            }
            if (isServerDirCol(col)) {
              setServerDirs((prev) => {
                const list = prev[col] || [];
                const filtered = list.filter((r) => r.id !== payload.record.id);
                return {
                  ...prev,
                  [col]: [payload.record, ...filtered].sort(
                    (a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0)
                  ),
                };
              });
            } else if (isServerRecordCol(col)) {
              setServerRecords((prev) => {
                const list = prev[col] || [];
                const filtered = list.filter((r) => r.id !== payload.record.id);
                return {
                  ...prev,
                  [col]: [payload.record, ...filtered].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)),
                };
              });
            }
          } else if (payload.type === "delete" && payload.id) {
            if (!deletedIdsByColRef.current[col]) {
              deletedIdsByColRef.current[col] = new Set();
            }
            deletedIdsByColRef.current[col].add(payload.id);
            if (isServerDirCol(col)) {
              setServerDirs((prev) => ({
                ...prev,
                [col]: (prev[col] || []).filter((r) => r.id !== payload.id),
              }));
              if (col === "dir_colaboradores") setDirColaboradores((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "dir_contratistas") setDirContratistas((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "dir_extras") setDirExtras((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "dir_radios") setDirRadios((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "dir_virdcard") setDirVirdCard((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "dir_candados") setDirCandados((prev) => prev.filter((r) => r.id !== payload.id));
            } else if (isServerRecordCol(col)) {
              setServerRecords((prev) => ({
                ...prev,
                [col]: (prev[col] || []).filter((r) => r.id !== payload.id),
              }));
              if (col === "recorridos") setFirestoreRecorridos((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "habitaciones") setFirestoreHabitaciones((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "colaboradores") setColaboradores((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "contratistas") setContratistas((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "extras") setExtras((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "radios") setRadios((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "vird_card") setVirdCard((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "candados") setCandados((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "toyota") setToyota((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "planta_electrica") setPlantaElectrica((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "gestion_materiales") setGestionMateriales((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "gasolina") setGasolinaRecords((prev) => prev.filter((r) => r.id !== payload.id));
              if (col === "gasoil") setGasoilRecords((prev) => prev.filter((r) => r.id !== payload.id));
            }
          } else if (payload.type === "clear") {
            if (!deletedIdsByColRef.current[col]) {
              deletedIdsByColRef.current[col] = new Set();
            }
            if (isServerDirCol(col)) {
              setServerDirs((prev) => ({ ...prev, [col]: [] }));
              if (col === "dir_colaboradores") setDirColaboradores([]);
              if (col === "dir_contratistas") setDirContratistas([]);
              if (col === "dir_extras") setDirExtras([]);
              if (col === "dir_radios") setDirRadios([]);
              if (col === "dir_virdcard") setDirVirdCard([]);
              if (col === "dir_candados") setDirCandados([]);
            } else if (isServerRecordCol(col)) {
              setServerRecords((prev) => {
                (prev[col] || []).forEach((r: any) => {
                  if (r?.id) deletedIdsByColRef.current[col].add(r.id);
                });
                return { ...prev, [col]: [] };
              });
              const markCleared = (items: any[]) => {
                items.forEach((r) => {
                  if (r?.id) deletedIdsByColRef.current[col].add(r.id);
                });
              };
              if (col === "recorridos") {
                setFirestoreRecorridos((prev) => { markCleared(prev); return []; });
              }
              if (col === "habitaciones") {
                setFirestoreHabitaciones((prev) => { markCleared(prev); return []; });
              }
              if (col === "colaboradores") {
                setColaboradores((prev) => { markCleared(prev); return []; });
              }
              if (col === "contratistas") {
                setContratistas((prev) => { markCleared(prev); return []; });
              }
              if (col === "extras") {
                setExtras((prev) => { markCleared(prev); return []; });
              }
              if (col === "radios") {
                setRadios((prev) => { markCleared(prev); return []; });
              }
              if (col === "vird_card") {
                setVirdCard((prev) => { markCleared(prev); return []; });
              }
              if (col === "candados") {
                setCandados((prev) => { markCleared(prev); return []; });
              }
              if (col === "toyota") {
                setToyota((prev) => { markCleared(prev); return []; });
              }
              if (col === "planta_electrica") {
                setPlantaElectrica((prev) => { markCleared(prev); return []; });
              }
              if (col === "gestion_materiales") {
                setGestionMateriales((prev) => { markCleared(prev); return []; });
              }
              if (col === "gasolina") {
                setGasolinaRecords((prev) => { markCleared(prev); return []; });
              }
              if (col === "gasoil") {
                setGasoilRecords((prev) => { markCleared(prev); return []; });
              }
            }
          } else if (payload.type === "refresh") {
            fetchServerCollection(col);
          }
        } catch {
          // ignore malformed SSE event
        }
      };
    } catch {
      // EventSource unsupported fallback handled by polling
    }

    const pollInterval = setInterval(fetchRelevantServerCollections, 8000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        fetchRelevantServerCollections();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      eventSource?.close();
      clearInterval(pollInterval);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [
    isStandaloneRecorridosForm,
    isStandaloneUniversalScanner,
    isStandaloneToyotaRegistro,
    isStandaloneGasolinaRegistro,
    isStandaloneGasoilRegistro,
    isStandaloneMaterialesRegistro,
    isStandalonePlantaRegistro,
    isStandaloneColaboradoresRegistro,
    isStandaloneContratistasRegistro,
    isStandaloneExtrasRegistro,
    isStandaloneVirdCardRegistro,
    isStandaloneCandadosRegistro,
    isStandaloneRadiosRegistro,
    fetchRelevantServerCollections,
    fetchServerCollection,
  ]);

  // Share directories from main app cache to server so standalone mobile links always have latest QR directories
  useEffect(() => {
    if (isAnyStandaloneView) return;
    const dirMap: [string, DirectoryItem[]][] = [
      ["dir_colaboradores", dirColaboradores],
      ["dir_contratistas", dirContratistas],
      ["dir_extras", dirExtras],
      ["dir_radios", dirRadios],
      ["dir_virdcard", dirVirdCard],
      ["dir_candados", dirCandados],
    ];
    dirMap.forEach(([col, items]) => {
      if (items.length > 0) {
        const active = items.filter((r) => !r.isDeleted);
        const existingServer = serverDirs[col] || [];
        const missing = active.filter((item) => item.id && !existingServer.some((s) => s.id === item.id));
        if (missing.length > 0) {
          fetch(`/api/collections/${encodeURIComponent(col)}/sync`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ records: missing }),
          }).catch(() => {});
        }
      }
    });
  }, [
    isAnyStandaloneView,
    dirColaboradores,
    dirContratistas,
    dirExtras,
    dirRadios,
    dirVirdCard,
    dirCandados,
    serverDirs,
  ]);

  // Migrate any browser-local Firestore records once per synced collection so mobile standalone scanner sees active sessions
  useEffect(() => {
    if (isAnyStandaloneView) return;
    const recordSources: [string, any[]][] = [
      ["recorridos", firestoreRecorridos],
      ["habitaciones", firestoreHabitaciones],
      ["colaboradores", colaboradores],
      ["contratistas", contratistas],
      ["extras", extras],
      ["radios", radios],
      ["vird_card", virdCard],
      ["candados", candados],
      ["toyota", toyota],
    ];
    recordSources.forEach(([col, firestoreList]) => {
      if (!serverLoadedCols[col] || syncedLegacyColsRef.current.has(col)) return;
      if (firestoreList.length === 0) return;
      syncedLegacyColsRef.current.add(col);
      const serverList = serverRecords[col] || [];
      const deletedSet = deletedIdsByColRef.current[col];
      const toSync = firestoreList.filter(
        (r) =>
          r.id &&
          (!deletedSet || !deletedSet.has(r.id)) &&
          !serverList.some((s) => s.id === r.id)
      );
      if (toSync.length > 0) {
        fetch(`/api/collections/${encodeURIComponent(col)}/sync`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ records: toSync }),
        }).catch(() => {});
      }
    });
  }, [
    isAnyStandaloneView,
    serverLoadedCols,
    serverRecords,
    firestoreRecorridos,
    firestoreHabitaciones,
    colaboradores,
    contratistas,
    extras,
    radios,
    virdCard,
    candados,
    toyota,
  ]);

  // Firestore Realtime Subscriptions
  useEffect(() => {
    // In standalone links, data flows via server REST + SSE; keep master_settings synced so PINs work
    if (isAnyStandaloneView && !isStandaloneRecorridosForm && !isStandaloneHabitacionesForm) {
      const unsubConfig = onSnapshot(doc(db, "master_settings", "global"), (snap) => {
        if (snap.exists()) {
          const data = snap.data() as MasterConfig;
          setMasterConfig(data);
        }
      });
      return () => {
        unsubConfig();
      };
    }

    // In standalone mobile form mode, only subscribe to colaboradores directory and global config
    if (isStandaloneRecorridosForm || isStandaloneHabitacionesForm) {
      const unsubConfig = onSnapshot(doc(db, "master_settings", "global"), (snap) => {
        if (snap.exists()) {
          const data = snap.data() as MasterConfig;
          setMasterConfig(data);
        }
      });
      const unsubDirColab = onSnapshot(collection(db, "dir_colaboradores"), (snap) => {
        const list: DirectoryItem[] = [];
        snap.docs.forEach((d) => {
          const data = d.data();
          if (data.cargo === "PERSONAL REGISTRADO" && data.departamento === "GENERAL") {
            return;
          }
          delete (data as any).id;
          list.push({ id: d.id, ...data } as DirectoryItem);
        });
        list.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
        setDirColaboradores(list);
      });
      return () => {
        unsubConfig();
        unsubDirColab();
      };
    }

    // 1. Colaboradores
    const unsubColab = onSnapshot(collection(db, "colaboradores"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ColaboradorRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setColaboradores(list);
    });

    // 2. Contratistas
    const unsubContr = onSnapshot(collection(db, "contratistas"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ContratistaRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setContratistas(list);
    });

    // 3. Extras
    const unsubExtras = onSnapshot(collection(db, "extras"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ExtraRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setExtras(list);
    });

    // 4. Toyota
    const unsubToyota = onSnapshot(collection(db, "toyota"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ToyotaRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setToyota(list);
    });

    // 5. Vird Card
    const unsubVird = onSnapshot(collection(db, "vird_card"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as VirdCardRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setVirdCard(list);
    });

    // 6. Planta Eléctrica
    const unsubPlanta = onSnapshot(collection(db, "planta_electrica"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as PlantaElectricaRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setPlantaElectrica(list);
    });

    // 7. Gestión Materiales
    const unsubMateriales = onSnapshot(collection(db, "gestion_materiales"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as GestionMaterialesRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setGestionMateriales(list);
    });

    // 7b. Gasolina
    const unsubGasolina = onSnapshot(collection(db, "gasolina"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CombustibleRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setGasolinaRecords(list);
    });

    // 7c. Gasoil
    const unsubGasoil = onSnapshot(collection(db, "gasoil"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CombustibleRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setGasoilRecords(list);
    });

    // 7d. Recorridos
    const unsubRecorridos = onSnapshot(collection(db, "recorridos"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as RecorridoRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setFirestoreRecorridos(list);
    });

    // 7e. Habitaciones
    const unsubHabitaciones = onSnapshot(collection(db, "habitaciones"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as HabitacionRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setFirestoreHabitaciones(list);
    });

    // 8. Radios
    const unsubRadios = onSnapshot(collection(db, "radios"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as RadioRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setRadios(list);
    });

    // 9. Candados
    const unsubCandados = onSnapshot(collection(db, "candados"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CandadoRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setCandados(list);
    });

    // 10. Auditoría
    const unsubAudit = onSnapshot(collection(db, "auditoria"), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditoriaRecord));
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setAuditoria(list);
    });

    // Master Config
    const unsubConfig = onSnapshot(doc(db, "master_settings", "global"), (snap) => {
      if (snap.exists()) {
        const data = snap.data() as MasterConfig;
        if (data.claveMaster === "TETRAGRAMATON" || !data.claveMaster) {
          data.claveMaster = "VALQUIRIA";
          setDoc(doc(db, "master_settings", "global"), { ...data, claveMaster: "VALQUIRIA" }).catch(() => {});
        }
        if (!data.claveAccesoApp) {
          data.claveAccesoApp = "CECOM";
        }
        setMasterConfig(data);
      }
    });

    // Directories
    const unsubDirColab = onSnapshot(collection(db, "dir_colaboradores"), (snap) => {
      const list: DirectoryItem[] = [];
      snap.docs.forEach((d) => {
        const data = d.data();
        if (data.cargo === "PERSONAL REGISTRADO" && data.departamento === "GENERAL") {
          deleteDoc(d.ref).catch(() => {});
          return;
        }
        delete (data as any).id;
        list.push({ id: d.id, ...data } as DirectoryItem);
      });
      list.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
      setDirColaboradores(list);
    });
    const unsubDirContr = onSnapshot(collection(db, "dir_contratistas"), (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        delete (data as any).id;
        return { id: d.id, ...data } as DirectoryItem;
      });
      list.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
      setDirContratistas(list);
    });
    const unsubDirExtras = onSnapshot(collection(db, "dir_extras"), (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        delete (data as any).id;
        return { id: d.id, ...data } as DirectoryItem;
      });
      list.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
      setDirExtras(list);
    });
    const unsubDirVird = onSnapshot(collection(db, "dir_virdcard"), (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        delete (data as any).id;
        return { id: d.id, ...data } as DirectoryItem;
      });
      list.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
      setDirVirdCard(list);
    });
    const unsubDirRad = onSnapshot(collection(db, "dir_radios"), (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        delete (data as any).id;
        return { id: d.id, ...data } as DirectoryItem;
      });
      list.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
      setDirRadios(list);
    });
    const unsubDirCand = onSnapshot(collection(db, "dir_candados"), (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        delete (data as any).id;
        return { id: d.id, ...data } as DirectoryItem;
      });
      list.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));
      setDirCandados(list);
    });

    return () => {
      unsubColab();
      unsubContr();
      unsubExtras();
      unsubToyota();
      unsubVird();
      unsubPlanta();
      unsubMateriales();
      unsubGasolina();
      unsubGasoil();
      unsubRecorridos();
      unsubHabitaciones();
      unsubRadios();
      unsubCandados();
      unsubAudit();
      unsubConfig();
      unsubDirColab();
      unsubDirContr();
      unsubDirExtras();
      unsubDirVird();
      unsubDirRad();
      unsubDirCand();
    };
  }, []);

  // Handle module click
  const handleSelectModule = (mod: ModuleType) => {
    if (mod === "residual") {
      if (unlockedModules.residual) {
        setIsResidualOpen(true);
      } else {
        setIsResidualAuthOpen(true);
      }
      return;
    }
    // Al cambiar de sección, se limpian los filtros temporales para que al entrar o volver
    // aparezcan todos los registros del historial nuevamente
    if (mod !== currentModule) {
      setModuleDateFilters({});
    }
    setCurrentModule(mod);
  };

  // Helper CRUD Methods
  const addRecord = async (colName: string, data: any) => {
    const now = Date.now();
    if (isServerRecordCol(colName)) {
      const id = String(data.id || `${colName.slice(0, 3)}_${now}_${Math.random().toString(36).slice(2, 8)}`);
      const payload = {
        ...data,
        id,
        timestamp: typeof data.timestamp === "number" ? data.timestamp : now,
      };
      const res = await fetch(`/api/collections/${encodeURIComponent(colName)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error || `No se pudo guardar el registro en ${colName}`);
      }
      const json = await res.json();
      const saved = json?.record || payload;
      if (deletedIdsByColRef.current[colName]) {
        deletedIdsByColRef.current[colName].delete(id);
      }
      setServerRecords((prev) => {
        const list = prev[colName] || [];
        const filtered = list.filter((r) => r.id !== id);
        return {
          ...prev,
          [colName]: [saved, ...filtered].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)),
        };
      });
      // Best-effort Firestore sync (non-blocking if Firestore backend is unprovisioned/offline)
      setDoc(doc(db, colName, id), saved).catch(() => {});
      return;
    }

    await addDoc(collection(db, colName), {
      ...data,
      timestamp: now,
    });
  };

  const addRecordRef = useRef(addRecord);
  addRecordRef.current = addRecord;

  // Automatically sync any offline-saved Recorridos when connectivity is available/restored
  useEffect(() => {
    const runPendingSync = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      try {
        const synced = await syncPendingRecorridos((rec) =>
          addRecordRef.current("recorridos", rec)
        );
        if (synced > 0) {
          showAppToast({
            title: "SINCRONIZACIÓN COMPLETA",
            message:
              synced === 1
                ? "1 recorrido guardado sin conexión fue sincronizado con el historial."
                : `${synced} recorridos guardados sin conexión fueron sincronizados con el historial.`,
            moduleLabel: "RECORRIDOS",
            type: "success",
          });
        }
        const syncedHab = await syncPendingHabitaciones((rec) =>
          addRecordRef.current("habitaciones", rec)
        );
        if (syncedHab > 0) {
          showAppToast({
            title: "SINCRONIZACIÓN COMPLETA",
            message:
              syncedHab === 1
                ? "1 inspección de habitación guardada sin conexión fue sincronizada con el historial."
                : `${syncedHab} inspecciones de habitaciones guardadas sin conexión fueron sincronizadas con el historial.`,
            moduleLabel: "HABITACIONES",
            type: "success",
          });
        }
      } catch (err) {
        console.warn("Pending recorridos/habitaciones sync error:", err);
      }
    };

    runPendingSync();
    window.addEventListener("online", runPendingSync);
    return () => {
      window.removeEventListener("online", runPendingSync);
    };
  }, []);

  const updateRecord = async (colName: string, id: string, updates: any) => {
    if (isServerRecordCol(colName)) {
      const res = await fetch(`/api/collections/${encodeURIComponent(colName)}/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!res.ok) {
        throw new Error(`No se pudo actualizar el registro en ${colName}`);
      }
      const json = await res.json().catch(() => ({}));
      const updated = json?.record;
      setServerRecords((prev) => ({
        ...prev,
        [colName]: (prev[colName] || []).map((r) => (r.id === id ? updated || { ...r, ...updates } : r)),
      }));
      setDoc(doc(db, colName, id), updates, { merge: true }).catch(() => {});
      return;
    }
    await updateDoc(doc(db, colName, id), updates);
  };

  const deleteRecord = async (colName: string, id: string) => {
    if (isServerRecordCol(colName)) {
      if (!deletedIdsByColRef.current[colName]) {
        deletedIdsByColRef.current[colName] = new Set();
      }
      deletedIdsByColRef.current[colName].add(id);
      try {
        await fetch(`/api/collections/${encodeURIComponent(colName)}/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
      } catch (e) {
        console.error(`Error deleting ${colName} on server:`, e);
      }
      setServerRecords((prev) => ({
        ...prev,
        [colName]: (prev[colName] || []).filter((r) => r.id !== id),
      }));
      if (colName === "recorridos") setFirestoreRecorridos((prev) => prev.filter((r) => r.id !== id));
      if (colName === "habitaciones") setFirestoreHabitaciones((prev) => prev.filter((r) => r.id !== id));
      if (colName === "colaboradores") setColaboradores((prev) => prev.filter((r) => r.id !== id));
      if (colName === "contratistas") setContratistas((prev) => prev.filter((r) => r.id !== id));
      if (colName === "extras") setExtras((prev) => prev.filter((r) => r.id !== id));
      if (colName === "radios") setRadios((prev) => prev.filter((r) => r.id !== id));
      if (colName === "vird_card") setVirdCard((prev) => prev.filter((r) => r.id !== id));
      if (colName === "candados") setCandados((prev) => prev.filter((r) => r.id !== id));
      if (colName === "toyota") setToyota((prev) => prev.filter((r) => r.id !== id));
      if (colName === "planta_electrica") setPlantaElectrica((prev) => prev.filter((r) => r.id !== id));
      if (colName === "gestion_materiales") setGestionMateriales((prev) => prev.filter((r) => r.id !== id));
      if (colName === "gasolina") setGasolinaRecords((prev) => prev.filter((r) => r.id !== id));
      if (colName === "gasoil") setGasoilRecords((prev) => prev.filter((r) => r.id !== id));
      deleteDoc(doc(db, colName, id)).catch((e) => {
        console.error("Error deleting document:", e);
      });
    } else {
      try {
        await deleteDoc(doc(db, colName, id));
      } catch (e) {
        console.error("Error deleting document:", e);
      }
    }
    showAppToast({
      title: "OPERACIÓN EXITOSA",
      message: "Registro Eliminado Exitosamente",
      detail: `El registro fue eliminado de ${getModuleFriendlyName(colName)}`,
      moduleLabel: getModuleFriendlyName(colName),
      type: "success",
    });
  };

  const softDeleteDirectoryItem = async (colName: string, id: string) => {
    const formattedDate = formatDateTime();
    if (isServerDirCol(colName)) {
      fetch(`/api/collections/${encodeURIComponent(colName)}/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: true, deletedAt: formattedDate }),
      }).catch(() => {});
      setServerDirs((prev) => ({
        ...prev,
        [colName]: (prev[colName] || []).map((r) =>
          r.id === id ? { ...r, isDeleted: true, deletedAt: formattedDate } : r
        ),
      }));
    }
    await updateDoc(doc(db, colName, id), {
      isDeleted: true,
      deletedAt: formattedDate,
    });
    showAppToast({
      title: "Registro archivado",
      detail: `Movido a la base de datos residual`,
      moduleLabel: getModuleFriendlyName(colName),
      type: "success",
    });
  };

  const permanentDeleteDirectoryItem = async (colName: string, id: string) => {
    if (isServerDirCol(colName)) {
      if (!deletedIdsByColRef.current[colName]) {
        deletedIdsByColRef.current[colName] = new Set();
      }
      deletedIdsByColRef.current[colName].add(id);
      fetch(`/api/collections/${encodeURIComponent(colName)}/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }).catch(() => {});
      setServerDirs((prev) => ({
        ...prev,
        [colName]: (prev[colName] || []).filter((r) => r.id !== id),
      }));
    }
    await deleteDoc(doc(db, colName, id));
    showAppToast({
      title: "Eliminado permanentemente",
      detail: `Registro eliminado de forma definitiva`,
      moduleLabel: getModuleFriendlyName(colName),
      type: "success",
    });
  };

  const restoreDirectoryItem = async (colName: string, id: string) => {
    if (isServerDirCol(colName)) {
      fetch(`/api/collections/${encodeURIComponent(colName)}/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: false, deletedAt: null }),
      }).catch(() => {});
      setServerDirs((prev) => ({
        ...prev,
        [colName]: (prev[colName] || []).map((r) =>
          r.id === id ? { ...r, isDeleted: false, deletedAt: null as any } : r
        ),
      }));
    }
    await updateDoc(doc(db, colName, id), {
      isDeleted: false,
      deletedAt: null,
    });
    showAppToast({
      title: "Registro restaurado",
      detail: `Restaurado a la base de datos activa`,
      moduleLabel: getModuleFriendlyName(colName),
      type: "success",
    });
  };

  const deleteAllRecords = (colName: string, moduleName: string) => {
    setDeleteAllTarget({ colName, moduleName });
  };

  const handleConfirmDeleteAll = async () => {
    if (!deleteAllTarget) return;
    const target = deleteAllTarget;
    setDeleteAllTarget(null);
    const { colName, moduleName } = target;
    try {
      const formattedDate = formatDateTime();
      let count = 0;

      if (isServerRecordCol(colName)) {
        const currentRecords = getActiveModuleRecords(colName);
        count = currentRecords.length;
        if (!deletedIdsByColRef.current[colName]) {
          deletedIdsByColRef.current[colName] = new Set();
        }
        currentRecords.forEach((r: any) => {
          if (r.id) deletedIdsByColRef.current[colName].add(r.id);
        });
        await fetch(`/api/collections/${encodeURIComponent(colName)}`, { method: "DELETE" });
        setServerRecords((prev) => ({ ...prev, [colName]: [] }));
        if (colName === "recorridos") setFirestoreRecorridos([]);
        if (colName === "habitaciones") setFirestoreHabitaciones([]);
        if (colName === "colaboradores") setColaboradores([]);
        if (colName === "contratistas") setContratistas([]);
        if (colName === "extras") setExtras([]);
        if (colName === "radios") setRadios([]);
        if (colName === "vird_card") setVirdCard([]);
        if (colName === "candados") setCandados([]);
        if (colName === "toyota") setToyota([]);
        if (colName === "planta_electrica") setPlantaElectrica([]);
        if (colName === "gestion_materiales") setGestionMateriales([]);
        if (colName === "gasolina") setGasolinaRecords([]);
        if (colName === "gasoil") setGasoilRecords([]);

        // Also clear local Firestore cache non-blockingly
        Promise.resolve().then(async () => {
          const snapshot = await getDocs(collection(db, colName));
          const batch = writeBatch(db);
          snapshot.docs.forEach((d) => batch.delete(d.ref));
          await Promise.race([batch.commit(), new Promise((r) => setTimeout(r, 1000))]);
        }).catch(() => {});
      } else {
        const q = collection(db, colName);
        const snapshot = await getDocs(q);

        let batch = writeBatch(db);
        let batchCount = 0;

        for (const d of snapshot.docs) {
          batch.delete(d.ref);
          count++;
          batchCount++;
          if (batchCount >= 450) {
            await batch.commit();
            batch = writeBatch(db);
            batchCount = 0;
          }
        }

        if (batchCount > 0) {
          await batch.commit();
        }
      }

      if (count > 0) {
        if (!isServerRecordCol(colName)) {
          const auditRef = collection(db, "auditoria");
          await addDoc(auditRef, {
            fechaHora: formattedDate,
            accionRealizada: `Eliminación total definitiva de ${count} registros en ${moduleName}`,
            timestamp: Date.now(),
          });
        } else {
          addDoc(collection(db, "auditoria"), {
            fechaHora: formattedDate,
            accionRealizada: `Eliminación total definitiva de ${count} registros en ${moduleName}`,
            timestamp: Date.now(),
          }).catch(() => {});
        }
        showAppToast({
          title: "Vaciado y eliminación definitiva",
          detail: `Se eliminaron permanentemente ${count} registros`,
          moduleLabel: moduleName,
          type: "success",
        });
      } else {
        showAppToast({
          title: "Sin registros para vaciar",
          detail: `No hay registros para eliminar`,
          moduleLabel: moduleName,
          type: "info",
        });
      }
    } catch (err: any) {
      console.error("Error en borrado masivo:", err);
      showAppToast({
        title: "Error al borrar",
        detail: err.message,
        moduleLabel: moduleName,
        type: "error",
      });
    }
  };

  // Directory handlers
  const handleOpenDir = (
    colName: string,
    title: string,
    fields: { key: keyof DirectoryItem; label: string; placeholder: string }[]
  ) => {
    setDirectoryModalState({
      isOpen: true,
      collectionName: colName,
      title,
      fields,
    });
  };

  const getActiveDirectoryItems = (): DirectoryItem[] => {
    const filterFn = (r: DirectoryItem) => !r.isDeleted;
    switch (directoryModalState.collectionName) {
      case "dir_colaboradores":
        return effectiveDirColaboradores.filter(filterFn);
      case "dir_contratistas":
        return effectiveDirContratistas.filter(filterFn);
      case "dir_extras":
        return effectiveDirExtras.filter(filterFn);
      case "dir_virdcard":
        return effectiveDirVirdCard.filter(filterFn);
      case "dir_radios":
        return effectiveDirRadios.filter(filterFn);
      case "dir_candados":
        return effectiveDirCandados.filter(filterFn);
      default:
        return [];
    }
  };

  const handleSaveMasterConfig = async (cfg: MasterConfig, actionDesc?: string) => {
    const finalCfg = {
      ...cfg,
      claveMaster: "VALQUIRIA",
      claveAccesoApp: (cfg.claveAccesoApp || "CECOM").trim().toUpperCase(),
    };
    setMasterConfig(finalCfg);
    try {
      localStorage.setItem("control_acceso_master_config", JSON.stringify(finalCfg));
    } catch (e) {}

    try {
      await setDoc(doc(db, "master_settings", "global"), finalCfg);
      const formattedDate = formatDateTime();
      await addDoc(collection(db, "auditoria"), {
        fechaHora: formattedDate,
        accionRealizada: actionDesc || "Actualización de Contraseñas y Claves de Acceso Master",
        timestamp: Date.now(),
      });
    } catch (err) {
      console.warn("Firestore sync offline/delayed for master config:", err);
    }
  };

  // Extract current records for Gemini AI context
  const getCurrentRecords = () => {
    switch (currentModule) {
      case "colaboradores":
        return effectiveColaboradores;
      case "contratistas":
        return effectiveContratistas;
      case "extras":
        return effectiveExtras;
      case "toyota":
        return effectiveToyota;
      case "vird_card":
        return effectiveVirdCard;
      case "planta_electrica":
        return effectivePlantaElectrica;
      case "gestion_materiales":
        return effectiveGestionMateriales;
      case "gasolina":
        return effectiveGasolina;
      case "gasoil":
        return effectiveGasoil;
      case "recorridos":
        return recorridosRecords;
      case "habitaciones":
        return habitacionesRecords;
      case "radios":
        return effectiveRadios;
      case "candados":
        return effectiveCandados;
      default:
        return [];
    }
  };

  const renderBulkDeleteModal = () => (
    <DeletePinModal
      isOpen={!!deleteAllTarget}
      onClose={() => setDeleteAllTarget(null)}
      onConfirm={handleConfirmDeleteAll}
      title="Confirmar Eliminación"
      description={`Para eliminar todos los registros de ${deleteAllTarget?.moduleName || ""}, ingrese la clave de borrado. Esta acción no se puede deshacer.`}
      confirmText="Eliminar"
      confirmVariant="danger"
      masterPin={masterConfig.claveBorrarDatos || "VALQUIRIA"}
      validPins={[
        masterConfig.claveBorrarDatos || "VALQUIRIA",
        masterConfig.claveMaster || "VALQUIRIA",
      ]}
      icon={<Trash2 className="w-4 h-4 text-red-500" />}
    />
  );

  if (isStandaloneRecorridosForm) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-3 sm:p-6 md:p-8 max-w-4xl mx-auto w-full relative">
          <RecorridosView
            records={[]}
            directory={effectiveDirColaboradores.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("recorridos", rec)}
            onUpdateRecord={async () => {}}
            onDeleteRecord={async () => {}}
            onDeleteAll={() => {}}
            onOpenDateSettings={() => {}}
            standaloneFormOnly={true}
            draftOrigin="standalone_recorridos"
          />
        </main>
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneHabitacionesForm) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-3 sm:p-6 md:p-8 max-w-4xl mx-auto w-full relative">
          <HabitacionesView
            records={[]}
            directory={effectiveDirColaboradores.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("habitaciones", rec)}
            onUpdateRecord={async () => {}}
            onDeleteRecord={async () => {}}
            onDeleteAll={() => {}}
            onOpenDateSettings={() => {}}
            standaloneFormOnly={true}
            draftOrigin="standalone_habitaciones"
          />
        </main>
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneUniversalScanner) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-3 sm:p-6 md:p-8 max-w-4xl mx-auto w-full relative">
          <UniversalScannerView
            colaboradores={effectiveColaboradores.filter((r) => !r.isDeleted)}
            contratistas={effectiveContratistas.filter((r) => !r.isDeleted)}
            extras={effectiveExtras.filter((r) => !r.isDeleted)}
            radios={effectiveRadios.filter((r) => !r.isDeleted)}
            candados={effectiveCandados.filter((r) => !r.isDeleted)}
            virdCard={effectiveVirdCard.filter((r) => !r.isDeleted)}
            toyota={[]}
            gestionMateriales={[]}
            dirColaboradores={effectiveDirColaboradores.filter((r) => !r.isDeleted)}
            dirContratistas={effectiveDirContratistas.filter((r) => !r.isDeleted)}
            dirExtras={effectiveDirExtras.filter((r) => !r.isDeleted)}
            dirRadios={effectiveDirRadios.filter((r) => !r.isDeleted)}
            dirCandados={effectiveDirCandados.filter((r) => !r.isDeleted)}
            dirVirdCard={effectiveDirVirdCard.filter((r) => !r.isDeleted)}
            onAddRecord={addRecord}
            onUpdateRecord={updateRecord}
            onNavigateToModule={() => {}}
            onOpenDirectory={() => {}}
            standaloneMobileOnly={true}
          />
        </main>
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneToyotaRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-3 sm:p-6 md:p-8 max-w-3xl mx-auto w-full relative">
          <ToyotaView
            records={[]}
            config={masterConfig}
            selectedMonth="all"
            colaboradores={effectiveColaboradores.filter((r) => !r.isDeleted)}
            contratistas={effectiveContratistas.filter((r) => !r.isDeleted)}
            extras={effectiveExtras.filter((r) => !r.isDeleted)}
            dirColaboradores={effectiveDirColaboradores.filter((r) => !r.isDeleted)}
            dirContratistas={effectiveDirContratistas.filter((r) => !r.isDeleted)}
            dirExtras={effectiveDirExtras.filter((r) => !r.isDeleted)}
            onAddRecord={(rec) => addRecord("toyota", rec)}
            onUpdateRecord={async () => {}}
            onDeleteRecord={async () => {}}
            onDeleteAll={() => {}}
            onOpenAI={() => {}}
            onOpenDateSettings={() => {}}
            standaloneFormOnly={true}
          />
        </main>
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneGasolinaRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans flex items-center justify-center py-4 sm:py-8">
        <main className="p-3 sm:p-6 md:p-8 max-w-5xl mx-auto w-full relative">
          <CombustibleSectionView
            tipoCombustible="Gasolina"
            records={effectiveGasolina.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("gasolina", rec)}
            onUpdateRecord={async () => {}}
            onDeleteRecord={async () => {}}
            onDeleteAll={() => {}}
            onOpenDateSettings={() => {}}
            standaloneFormOnly={true}
          />
        </main>
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneGasoilRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans flex items-center justify-center py-4 sm:py-8">
        <main className="p-3 sm:p-6 md:p-8 max-w-5xl mx-auto w-full relative">
          <CombustibleSectionView
            tipoCombustible="Gasoil"
            records={effectiveGasoil.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("gasoil", rec)}
            onUpdateRecord={async () => {}}
            onDeleteRecord={async () => {}}
            onDeleteAll={() => {}}
            onOpenDateSettings={() => {}}
            standaloneFormOnly={true}
          />
        </main>
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneMaterialesRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans flex items-center justify-center py-4 sm:py-8">
        <main className="p-3 sm:p-6 md:p-8 max-w-lg mx-auto w-full relative">
          <GestionMaterialesView
            records={[]}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("gestion_materiales", rec)}
            onUpdateRecord={async () => {}}
            onDeleteRecord={async () => {}}
            onDeleteAll={() => {}}
            onOpenAI={() => {}}
            onOpenDateSettings={() => {}}
            standaloneFormOnly={true}
          />
        </main>
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandalonePlantaRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans flex items-center justify-center py-4 sm:py-8">
        <main className="p-3 sm:p-6 md:p-8 max-w-md mx-auto w-full relative">
          <PlantaElectricaView
            records={[]}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("planta_electrica", rec)}
            onUpdateRecord={async () => {}}
            onDeleteRecord={async () => {}}
            onDeleteAll={() => {}}
            onOpenAI={() => {}}
            onOpenDateSettings={() => {}}
            standaloneFormOnly={true}
          />
        </main>
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneColaboradoresRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-4 md:p-8 lg:p-10 max-w-[1750px] mx-auto w-full relative">
          <ColaboradoresView
            records={effectiveColaboradores.filter((r) => !r.isDeleted)}
            directory={effectiveDirColaboradores.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("colaboradores", rec)}
            onUpdateRecord={(id, updates) => updateRecord("colaboradores", id, updates)}
            onDeleteRecord={(id) => deleteRecord("colaboradores", id)}
            onDeleteAll={() => deleteAllRecords("colaboradores", "Colaboradores")}
            onOpenDirectory={() => {}}
            onOpenAI={() => {}}
            onOpenDateSettings={() => {}}
            standaloneViewOnly={true}
          />
        </main>
        {renderBulkDeleteModal()}
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneContratistasRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-4 md:p-8 lg:p-10 max-w-[1750px] mx-auto w-full relative">
          <ContratistasView
            records={effectiveContratistas.filter((r) => !r.isDeleted)}
            directory={effectiveDirContratistas.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("contratistas", rec)}
            onUpdateRecord={(id, updates) => updateRecord("contratistas", id, updates)}
            onDeleteRecord={(id) => deleteRecord("contratistas", id)}
            onDeleteAll={() => deleteAllRecords("contratistas", "Contratistas")}
            onOpenDirectory={() => {}}
            onOpenAI={() => {}}
            onOpenDateSettings={() => {}}
            standaloneViewOnly={true}
          />
        </main>
        {renderBulkDeleteModal()}
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneExtrasRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-4 md:p-8 lg:p-10 max-w-[1750px] mx-auto w-full relative">
          <ExtrasView
            records={effectiveExtras.filter((r) => !r.isDeleted)}
            directory={effectiveDirExtras.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("extras", rec)}
            onUpdateRecord={(id, updates) => updateRecord("extras", id, updates)}
            onDeleteRecord={(id) => deleteRecord("extras", id)}
            onDeleteAll={() => deleteAllRecords("extras", "Extras")}
            onOpenDirectory={() => {}}
            onOpenAI={() => {}}
            onOpenDateSettings={() => {}}
            standaloneViewOnly={true}
          />
        </main>
        {renderBulkDeleteModal()}
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneVirdCardRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-4 md:p-8 lg:p-10 max-w-[1750px] mx-auto w-full relative">
          <VirdCardView
            records={effectiveVirdCard.filter((r) => !r.isDeleted)}
            directory={effectiveDirVirdCard.filter((r) => !r.isDeleted)}
            personPhotoMap={personPhotoMap}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("vird_card", rec)}
            onUpdateRecord={(id, updates) => updateRecord("vird_card", id, updates)}
            onDeleteRecord={(id) => deleteRecord("vird_card", id)}
            onDeleteAll={() => deleteAllRecords("vird_card", "Vird Card")}
            onOpenDirectory={() => {}}
            onOpenAI={() => {}}
            onOpenDateSettings={() => {}}
            standaloneViewOnly={true}
          />
        </main>
        {renderBulkDeleteModal()}
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneCandadosRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-4 md:p-8 lg:p-10 max-w-[1750px] mx-auto w-full relative">
          <CandadosView
            records={effectiveCandados.filter((r) => !r.isDeleted)}
            directory={effectiveDirCandados.filter((r) => !r.isDeleted)}
            personPhotoMap={personPhotoMap}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("candados", rec)}
            onUpdateRecord={(id, updates) => updateRecord("candados", id, updates)}
            onDeleteRecord={(id) => deleteRecord("candados", id)}
            onDeleteAll={() => deleteAllRecords("candados", "Candados")}
            onOpenDirectory={() => {}}
            onOpenAI={() => {}}
            onOpenDateSettings={() => {}}
            standaloneViewOnly={true}
          />
        </main>
        {renderBulkDeleteModal()}
        <SuccessToastContainer />
      </div>
    );
  }

  if (isStandaloneRadiosRegistro) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-4 md:p-8 lg:p-10 max-w-[1750px] mx-auto w-full relative">
          <RadiosView
            records={effectiveRadios.filter((r) => !r.isDeleted)}
            directory={effectiveDirRadios.filter((r) => !r.isDeleted)}
            personPhotoMap={personPhotoMap}
            config={masterConfig}
            selectedMonth="all"
            onAddRecord={(rec) => addRecord("radios", rec)}
            onUpdateRecord={(id, updates) => updateRecord("radios", id, updates)}
            onDeleteRecord={(id) => deleteRecord("radios", id)}
            onDeleteAll={() => deleteAllRecords("radios", "Radios")}
            onOpenDirectory={() => {}}
            onOpenAI={() => {}}
            onOpenDateSettings={() => {}}
            standaloneViewOnly={true}
          />
        </main>
        {renderBulkDeleteModal()}
        <SuccessToastContainer />
      </div>
    );
  }

  if (!isAppUnlocked) {
    return (
      <>
        <AppAccessGate
          config={masterConfig}
          onUnlock={() => setIsAppUnlocked(true)}
        />
        <SuccessToastContainer />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#e2e8f0] text-black flex flex-col md:flex-row antialiased font-sans">
      {/* Sidebar with exact tabs */}
      <Sidebar
        currentModule={currentModule}
        onSelectModule={handleSelectModule}
        onOpenGeminiAI={() => setIsGeminiOpen(true)}
        isResidualOpen={isResidualOpen}
      />

      {/* Main Content Area */}
      <main className="flex-1 p-4 md:p-8 lg:p-10 overflow-y-auto max-w-[1750px] mx-auto w-full relative">

        {currentModule === "scanner" && (
          <UniversalScannerView
            colaboradores={effectiveColaboradores.filter(r => !r.isDeleted)}
            contratistas={effectiveContratistas.filter(r => !r.isDeleted)}
            extras={effectiveExtras.filter(r => !r.isDeleted)}
            radios={effectiveRadios.filter(r => !r.isDeleted)}
            candados={effectiveCandados.filter(r => !r.isDeleted)}
            virdCard={effectiveVirdCard.filter(r => !r.isDeleted)}
            toyota={effectiveToyota.filter(r => !r.isDeleted)}
            gestionMateriales={gestionMateriales.filter(r => !r.isDeleted)}
            dirColaboradores={effectiveDirColaboradores.filter(r => !r.isDeleted)}
            dirContratistas={effectiveDirContratistas.filter(r => !r.isDeleted)}
            dirExtras={effectiveDirExtras.filter(r => !r.isDeleted)}
            dirRadios={effectiveDirRadios.filter(r => !r.isDeleted)}
            dirCandados={effectiveDirCandados.filter(r => !r.isDeleted)}
            dirVirdCard={effectiveDirVirdCard.filter(r => !r.isDeleted)}
            onAddRecord={addRecord}
            onUpdateRecord={updateRecord}
            onNavigateToModule={(mod) => handleSelectModule(mod)}
            onOpenDirectory={() =>
              setPendingDirectoryTarget({
                collectionName: "dir_colaboradores",
                title: "Colaboradores",
                fields: [
                  { key: "nombre", label: "Nombre y Apellido", placeholder: "ej: jhon cardenas" },
                  { key: "cedula", label: "Cédula de Identidad", placeholder: "0.000.000" },
                  { key: "cargo", label: "Cargo", placeholder: "ej: coordinador de seguridad" },
                  { key: "departamento", label: "Departamento", placeholder: "ej: seguridad y prevencion" },
                  { key: "telefono", label: "Número de Teléfono", placeholder: "0000-0000000" },
                  { key: "fechaIngreso", label: "Fecha de Ingreso a la Organización", placeholder: "dd/mm/aaaa" },
                ],
              })
            }
          />
        )}

        {currentModule === "colaboradores" && (
          <ColaboradoresView
            records={effectiveColaboradores.filter(r => !r.isDeleted)}
            directory={effectiveDirColaboradores.filter(r => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("colaboradores")}
            onAddRecord={(rec) => addRecord("colaboradores", rec)}
            onUpdateRecord={(id, updates) => updateRecord("colaboradores", id, updates)}
            onDeleteRecord={(id) => deleteRecord("colaboradores", id)}
            onDeleteAll={() => deleteAllRecords("colaboradores", "Colaboradores")}
            onOpenDirectory={() =>
              setPendingDirectoryTarget({
                collectionName: "dir_colaboradores",
                title: "Colaboradores",
                fields: [
                  { key: "nombre", label: "Nombre y Apellido", placeholder: "ej: jhon cardenas" },
                  { key: "cedula", label: "Cédula de Identidad", placeholder: "0.000.000" },
                  { key: "cargo", label: "Cargo", placeholder: "ej: coordinador de seguridad" },
                  { key: "departamento", label: "Departamento", placeholder: "ej: seguridad y prevencion" },
                  { key: "telefono", label: "Número de Teléfono", placeholder: "0000-0000000" },
                  { key: "fechaIngreso", label: "Fecha de Ingreso a la Organización", placeholder: "dd/mm/aaaa" },
                ],
              })
            }
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("colaboradores")}
          />
        )}

        {currentModule === "contratistas" && (
          <ContratistasView
            records={effectiveContratistas.filter(r => !r.isDeleted)}
            directory={effectiveDirContratistas.filter(r => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("contratistas")}
            onAddRecord={(rec) => addRecord("contratistas", rec)}
            onUpdateRecord={(id, updates) => updateRecord("contratistas", id, updates)}
            onDeleteRecord={(id) => deleteRecord("contratistas", id)}
            onDeleteAll={() => deleteAllRecords("contratistas", "Contratistas")}
            onOpenDirectory={() =>
              setPendingDirectoryTarget({
                collectionName: "dir_contratistas",
                title: "Contratistas",
                fields: [
                  { key: "nombre", label: "Nombre y Apellido", placeholder: "ej: pedro perez" },
                  { key: "cedula", label: "Cédula de Identidad", placeholder: "ej: v-18.456.789" },
                  { key: "empresa", label: "Empresa", placeholder: "ej: constructora abc" },
                ],
              })
            }
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("contratistas")}
          />
        )}

        {currentModule === "extras" && (
          <ExtrasView
            records={effectiveExtras.filter(r => !r.isDeleted)}
            directory={effectiveDirExtras.filter(r => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("extras")}
            onAddRecord={(rec) => addRecord("extras", rec)}
            onUpdateRecord={(id, updates) => updateRecord("extras", id, updates)}
            onDeleteRecord={(id) => deleteRecord("extras", id)}
            onDeleteAll={() => deleteAllRecords("extras", "Extras")}
            onOpenDirectory={() =>
              setPendingDirectoryTarget({
                collectionName: "dir_extras",
                title: "Extras",
                fields: [
                  { key: "nombre", label: "Nombre y Apellido", placeholder: "ej: carlos mendez" },
                  { key: "cedula", label: "Cédula de Identidad", placeholder: "ej: v-20.111.222" },
                  { key: "dependencia", label: "Dependencia", placeholder: "ej: planta alimentos" },
                ],
              })
            }
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("extras")}
          />
        )}

        {currentModule === "toyota" && (
          <ToyotaView
            records={effectiveToyota.filter(r => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("toyota")}
            colaboradores={effectiveColaboradores.filter(r => !r.isDeleted)}
            contratistas={effectiveContratistas.filter(r => !r.isDeleted)}
            extras={effectiveExtras.filter(r => !r.isDeleted)}
            dirColaboradores={effectiveDirColaboradores.filter(r => !r.isDeleted)}
            dirContratistas={effectiveDirContratistas.filter(r => !r.isDeleted)}
            dirExtras={effectiveDirExtras.filter(r => !r.isDeleted)}
            onAddRecord={(rec) => addRecord("toyota", rec)}
            onUpdateRecord={(id, updates) => updateRecord("toyota", id, updates)}
            onDeleteRecord={(id) => deleteRecord("toyota", id)}
            onDeleteAll={() => deleteAllRecords("toyota", "Toyota")}
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("toyota")}
          />
        )}

        {currentModule === "vird_card" && (
          <VirdCardView
            records={effectiveVirdCard.filter(r => !r.isDeleted)}
            directory={effectiveDirVirdCard.filter(r => !r.isDeleted)}
            personPhotoMap={personPhotoMap}
            config={masterConfig}
            selectedMonth={getModuleDate("vird_card")}
            onAddRecord={(rec) => addRecord("vird_card", rec)}
            onUpdateRecord={(id, updates) => updateRecord("vird_card", id, updates)}
            onDeleteRecord={(id) => deleteRecord("vird_card", id)}
            onDeleteAll={() => deleteAllRecords("vird_card", "Vird Card")}
            onOpenDirectory={() =>
              setPendingDirectoryTarget({
                collectionName: "dir_virdcard",
                title: "Vird Card",
                fields: [
                  { key: "codigo", label: "Código Tarjeta", placeholder: "ej: vc-010" },
                  { key: "nombre", label: "Nombre y Apellido", placeholder: "ej: mario silva" },
                  { key: "departamento", label: "Departamento", placeholder: "ej: produccion" },
                ],
              })
            }
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("vird_card")}
          />
        )}

        {currentModule === "planta_electrica" && (
          <PlantaElectricaView
            records={effectivePlantaElectrica.filter(r => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("planta_electrica")}
            onAddRecord={(rec) => addRecord("planta_electrica", rec)}
            onUpdateRecord={(id, updates) => updateRecord("planta_electrica", id, updates)}
            onDeleteRecord={(id) => deleteRecord("planta_electrica", id)}
            onDeleteAll={() => deleteAllRecords("planta_electrica", "Planta Eléctrica")}
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("planta_electrica")}
          />
        )}

        {currentModule === "gestion_materiales" && (
          <GestionMaterialesView
            records={effectiveGestionMateriales.filter(r => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("gestion_materiales")}
            onAddRecord={(rec) => addRecord("gestion_materiales", rec)}
            onUpdateRecord={(id, updates) => updateRecord("gestion_materiales", id, updates)}
            onDeleteRecord={(id) => deleteRecord("gestion_materiales", id)}
            onDeleteAll={() => deleteAllRecords("gestion_materiales", "Gestión de Materiales")}
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("gestion_materiales")}
          />
        )}

        {currentModule === "gasolina" && (
          <CombustibleSectionView
            tipoCombustible="Gasolina"
            records={effectiveGasolina.filter(r => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("gasolina")}
            onAddRecord={(rec) => addRecord("gasolina", rec)}
            onUpdateRecord={(id, updates) => updateRecord("gasolina", id, updates)}
            onDeleteRecord={(id) => deleteRecord("gasolina", id)}
            onDeleteAll={() => deleteAllRecords("gasolina", "Gasolina")}
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("gasolina")}
          />
        )}

        {currentModule === "gasoil" && (
          <CombustibleSectionView
            tipoCombustible="Gasoil"
            records={effectiveGasoil.filter(r => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("gasoil")}
            onAddRecord={(rec) => addRecord("gasoil", rec)}
            onUpdateRecord={(id, updates) => updateRecord("gasoil", id, updates)}
            onDeleteRecord={(id) => deleteRecord("gasoil", id)}
            onDeleteAll={() => deleteAllRecords("gasoil", "Gasoil")}
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("gasoil")}
          />
        )}

        {currentModule === "recorridos" && (
          <RecorridosView
            records={recorridosRecords.filter((r) => !r.isDeleted)}
            directory={effectiveDirColaboradores.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("recorridos")}
            onAddRecord={(rec) => addRecord("recorridos", rec)}
            onUpdateRecord={(id, updates) => updateRecord("recorridos", id, updates)}
            onDeleteRecord={(id) => deleteRecord("recorridos", id)}
            onDeleteAll={() => deleteAllRecords("recorridos", "Recorridos")}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("recorridos")}
          />
        )}

        {currentModule === "habitaciones" && (
          <HabitacionesView
            records={habitacionesRecords.filter((r) => !r.isDeleted)}
            directory={effectiveDirColaboradores.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("habitaciones")}
            onAddRecord={(rec) => addRecord("habitaciones", rec)}
            onUpdateRecord={(id, updates) => updateRecord("habitaciones", id, updates)}
            onDeleteRecord={(id) => deleteRecord("habitaciones", id)}
            onDeleteAll={() => deleteAllRecords("habitaciones", "Habitaciones")}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("habitaciones")}
          />
        )}

        {currentModule === "radios" && (
          <RadiosView
            records={effectiveRadios.filter(r => !r.isDeleted)}
            directory={effectiveDirRadios.filter(r => !r.isDeleted)}
            personPhotoMap={personPhotoMap}
            config={masterConfig}
            selectedMonth={getModuleDate("radios")}
            onAddRecord={(rec) => addRecord("radios", rec)}
            onUpdateRecord={(id, updates) => updateRecord("radios", id, updates)}
            onDeleteRecord={(id) => deleteRecord("radios", id)}
            onDeleteAll={() => deleteAllRecords("radios", "Radios")}
            onOpenDirectory={() =>
              setPendingDirectoryTarget({
                collectionName: "dir_radios",
                title: "Radios",
                fields: [
                  { key: "serialRadio", label: "Serial", placeholder: "ej: sn-98234" },
                  { key: "numeroRadio", label: "Número Radio", placeholder: "ej: rad-04" },
                  { key: "nombre", label: "Nombre y Apellido", placeholder: "ej: hazel gonzalez" },
                  { key: "departamento", label: "Departamento", placeholder: "ej: prevencion" },
                  { key: "observacion", label: "Observación", placeholder: "ej: radio en buen estado" },
                ],
              })
            }
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("radios")}
          />
        )}

        {currentModule === "candados" && (
          <CandadosView
            records={effectiveCandados.filter(r => !r.isDeleted)}
            directory={effectiveDirCandados.filter(r => !r.isDeleted)}
            personPhotoMap={personPhotoMap}
            config={masterConfig}
            selectedMonth={getModuleDate("candados")}
            onAddRecord={(rec) => addRecord("candados", rec)}
            onUpdateRecord={(id, updates) => updateRecord("candados", id, updates)}
            onDeleteRecord={(id) => deleteRecord("candados", id)}
            onDeleteAll={() => deleteAllRecords("candados", "Candados")}
            onOpenDirectory={() =>
              setPendingDirectoryTarget({
                collectionName: "dir_candados",
                title: "Candados",
                fields: [
                  { key: "numCandado", label: "N° Candado", placeholder: "ej: cand-07" },
                  { key: "nombre", label: "Nombre y Apellido", placeholder: "ej: edwin yepez" },
                  { key: "departamento", label: "Departamento", placeholder: "ej: mantenimiento" },
                  { key: "clave", label: "Clave", placeholder: "ej: 1234" },
                  { key: "observacion", label: "Observación", placeholder: "ej: candado zona norte" },
                ],
              })
            }
            onOpenAI={() => setIsGeminiOpen(true)}
            onOpenDateSettings={() => handleOpenDateSettingsForModule("candados")}
          />
        )}

        {currentModule === "master" && (
          !unlockedModules.master ? (
            <SectionAccessGate
              module="master"
              config={masterConfig}
              onUnlock={() => setUnlockedModules((prev) => ({ ...prev, master: true }))}
            />
          ) : (
            <MasterView
              config={masterConfig}
              onSaveConfig={handleSaveMasterConfig}
            />
          )
        )}
      </main>

      {/* Directory Modal for Base de Datos predefined values */}
      <DirectoryModal
        isOpen={directoryModalState.isOpen}
        onClose={() => setDirectoryModalState((prev) => ({ ...prev, isOpen: false }))}
        title={directoryModalState.title}
        collectionName={directoryModalState.collectionName}
        items={getActiveDirectoryItems()}
        fields={directoryModalState.fields}
        config={masterConfig}
        personPhotoMap={personPhotoMap}
        allowPhotoUpload={["dir_colaboradores", "dir_contratistas", "dir_extras"].includes(
          directoryModalState.collectionName
        )}
        onAddItem={async (item) => {
          const now = Date.now();
          const cleanItem: Record<string, any> = {};
          Object.keys(item).forEach((k) => {
            if (k !== "id" && item[k] !== undefined && item[k] !== null) {
              cleanItem[k] = item[k];
            }
          });
          const coll = directoryModalState.collectionName;
          if (!coll) return;

          if (isServerDirCol(coll)) {
            const newDocRef = doc(collection(db, coll));
            const id = newDocRef.id;
            const payload = {
              ...cleanItem,
              id,
              timestamp: now,
              createdAt: now,
              updatedAt: now,
            };
            fetch(`/api/collections/${encodeURIComponent(coll)}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            }).catch(() => {});
            setServerDirs((prev) => ({
              ...prev,
              [coll]: [payload as DirectoryItem, ...(prev[coll] || [])],
            }));
            setDoc(newDocRef, {
              ...cleanItem,
              timestamp: now,
              createdAt: now,
              updatedAt: now,
            }).catch((err) => {
              console.warn("Firestore sync delayed or error on setDoc:", err);
            });
          } else {
            try {
              const addPromise = addDoc(collection(db, coll), {
                ...cleanItem,
                timestamp: now,
                createdAt: now,
                updatedAt: now,
              });
              await Promise.race([
                addPromise,
                new Promise((resolve) => setTimeout(resolve, 800)),
              ]);
            } catch (err) {
              console.warn("Firestore sync delayed or error on addDoc:", err);
            }
          }

          const itemName = cleanItem.nombre || cleanItem.numCandado || cleanItem.serialRadio || cleanItem.codigo || "";
          const friendlyName = getModuleFriendlyName(coll);
          showAppToast({
            title: "Registrado en base de datos",
            detail: itemName ? `${itemName} • ${friendlyName}` : `Nuevo registro en ${friendlyName}`,
            moduleLabel: friendlyName,
            type: "success",
          });
        }}
        onUpdateItem={async (id, updates) => {
          const now = Date.now();
          const cleanUpdates: Record<string, any> = {};
          Object.keys(updates).forEach((k) => {
            if (k !== "id" && updates[k] !== undefined && updates[k] !== null) {
              cleanUpdates[k] = updates[k];
            }
          });
          const coll = directoryModalState.collectionName;
          if (!coll) return;

          if (isServerDirCol(coll)) {
            fetch(`/api/collections/${encodeURIComponent(coll)}/${encodeURIComponent(id)}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ...cleanUpdates,
                timestamp: now,
                updatedAt: now,
              }),
            }).catch(() => {});
            setServerDirs((prev) => ({
              ...prev,
              [coll]: (prev[coll] || []).map((r) =>
                r.id === id ? { ...r, ...cleanUpdates, timestamp: now, updatedAt: now } : r
              ),
            }));
          }

          try {
            const updatePromise = setDoc(
              doc(db, coll, id),
              {
                ...cleanUpdates,
                timestamp: now,
                updatedAt: now,
              },
              { merge: true }
            );
            await Promise.race([
              updatePromise,
              new Promise((resolve) => setTimeout(resolve, 800)),
            ]);
          } catch (err) {
            console.warn("Firestore sync delayed or error on setDoc:", err);
          }

          const itemName = cleanUpdates.nombre || cleanUpdates.numCandado || cleanUpdates.serialRadio || cleanUpdates.codigo || "";
          const friendlyName = getModuleFriendlyName(coll);
          showAppToast({
            title: "Base de datos actualizada",
            detail: itemName ? `${itemName} • ${friendlyName}` : `Registro modificado en ${friendlyName}`,
            moduleLabel: friendlyName,
            type: "success",
          });
        }}
        onDeleteItem={async (id) => {
          await softDeleteDirectoryItem(directoryModalState.collectionName, id);
        }}
      />

      {/* Gemini 2.5 Flash AI Assistant + WhatsApp Modal */}
      <GeminiAIModal
        isOpen={isGeminiOpen}
        onClose={() => setIsGeminiOpen(false)}
        currentRecords={getCurrentRecords()}
        moduleName={currentModule.toUpperCase()}
      />

      {/* Bulk Delete PIN Modal */}
      {renderBulkDeleteModal()}

      {/* Database Access PIN Modal */}
      <DeletePinModal
        isOpen={!!pendingDirectoryTarget}
        onClose={() => setPendingDirectoryTarget(null)}
        onConfirm={() => {
          if (pendingDirectoryTarget) {
            handleOpenDir(
              pendingDirectoryTarget.collectionName,
              pendingDirectoryTarget.title,
              pendingDirectoryTarget.fields
            );
            setPendingDirectoryTarget(null);
          }
        }}
        title={pendingDirectoryTarget?.title ? `Acceso a Base de Datos – ${pendingDirectoryTarget.title}` : "Acceso a Base de Datos"}
        description={
          pendingDirectoryTarget?.title
            ? `Ingrese la clave de acceso para gestionar la base de datos de ${pendingDirectoryTarget.title.toLowerCase()}.`
            : "Ingrese la clave de acceso para gestionar la base de datos."
        }
        confirmText="Ingresar"
        confirmVariant="dark"
        masterPin={masterConfig.claveBaseDatos || "VALQUIRIA"}
        icon={<Check className="w-4 h-4 text-green-500 stroke-[2.5]" />}
      />
      {/* Residual Database Modal */}
      {isResidualOpen && (
        <ResidualView
          dirColaboradores={effectiveDirColaboradores.filter(r => r.isDeleted)}
          dirContratistas={effectiveDirContratistas.filter(r => r.isDeleted)}
          dirExtras={effectiveDirExtras.filter(r => r.isDeleted)}
          dirVirdCard={effectiveDirVirdCard.filter(r => r.isDeleted)}
          dirRadios={effectiveDirRadios.filter(r => r.isDeleted)}
          dirCandados={effectiveDirCandados.filter(r => r.isDeleted)}
          onRestore={restoreDirectoryItem}
          onPermanentDelete={permanentDeleteDirectoryItem}
          onClose={() => setIsResidualOpen(false)}
        />
      )}

      {/* Residual Access PIN Modal */}
      <DeletePinModal
        isOpen={isResidualAuthOpen}
        onClose={() => setIsResidualAuthOpen(false)}
        onConfirm={() => {
          setIsResidualAuthOpen(false);
          setUnlockedModules((prev) => ({ ...prev, residual: true }));
          setIsResidualOpen(true);
        }}
        title="Acceso a Base de Datos – Residual"
        description="Ingrese la clave de acceso para gestionar la base de datos residual."
        confirmText="Ingresar"
        confirmVariant="dark"
        masterPin={masterConfig.claveResidual || "VALQUIRIA"}
        validPins={[masterConfig.claveResidual || "VALQUIRIA", masterConfig.claveMaster || "VALQUIRIA"]}
        icon={<Check className="w-4 h-4 text-green-500 stroke-[2.5]" />}
      />

      {/* Date Settings Access PIN Modal */}
      <DeletePinModal
        isOpen={isDateSettingsAuthOpen}
        onClose={() => setIsDateSettingsAuthOpen(false)}
        onConfirm={() => {
          setIsDateSettingsAuthOpen(false);
          setIsDateSettingsOpen(true);
        }}
        title={getModuleFilterTitle(dateFilterTargetModule)}
        description=""
        confirmText="Autorizar"
        confirmVariant="dark"
        masterPin={masterConfig.claveHistorial || "VALQUIRIA"}
        validPins={[
          masterConfig.claveHistorial || "VALQUIRIA",
          masterConfig.claveMaster || "VALQUIRIA",
        ]}
        icon={<Check className="w-4 h-4 text-green-500 stroke-[2.5]" />}
      />

      {/* Date Settings Selection Modal */}
      <DateSettingsModal
        isOpen={isDateSettingsOpen}
        onClose={() => setIsDateSettingsOpen(false)}
        selectedDate={getModuleDate(dateFilterTargetModule)}
        onSave={handleSaveDateFilter}
        title={getModuleFilterTitle(dateFilterTargetModule)}
        records={getActiveModuleRecords(dateFilterTargetModule)}
      />

      {/* Global Top-Right Toast Notifications */}
      <SuccessToastContainer />
    </div>
  );
}
