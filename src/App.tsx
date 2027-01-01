import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  doc,
  setDoc,
  getDoc,
  getDocs,
  writeBatch,
  query,
  limit,
  orderBy,
} from "firebase/firestore";
import { onAuthStateChanged, signInWithPopup, signOut, User } from "firebase/auth";
import {
  db,
  auth,
  googleProvider,
  OperationType,
  handleFirestoreError,
  sanitizeForFirestore,
  isPermissionDeniedError,
  isQuotaExceededError,
} from "./firebase";
import { formatDateTime } from "./utils/dateUtils";
import { normalizeSearchText } from "./utils/searchUtils";
import {
  CatalogId,
  CATALOG_LOCAL_STORAGE_KEYS,
  applyCloudCatalogToLocal,
  readLocalCatalog,
} from "./utils/catalogSync";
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
import { MasterView, AuthorizedUserEntry } from "./components/MasterView";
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
import { Check, Trash2 } from "lucide-react";

const BOOTSTRAP_ADMIN_EMAIL = "bereck93@gmail.com";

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

export default function App() {
  const getLocalDateString = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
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

  // Firebase Auth Readiness State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAuthorizedOperator, setIsAuthorizedOperator] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authorizedUsers, setAuthorizedUsers] = useState<AuthorizedUserEntry[]>([]);
  const [fatalFirestoreError, setFatalFirestoreError] = useState<Error | null>(null);

  if (fatalFirestoreError) {
    throw fatalFirestoreError;
  }

  const reportSnapshotError = useCallback(
    (err: unknown, op: OperationType, path: string) => {
      if (isQuotaExceededError(err)) {
        showAppToast({
          title: "Límite diario de Firebase alcanzado",
          detail: "La cuota gratuita diaria se restablecerá a medianoche (hora del Pacífico).",
          moduleLabel: "FIREBASE",
          type: "error",
        });
      }
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        if (isPermissionDeniedError(err) || isQuotaExceededError(err)) {
          setFatalFirestoreError(wrapped as Error);
        }
      }
    },
    []
  );

  // Subscribe to Firebase Authentication state & verify operator authorization
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);

      if (!user || !user.email || !user.emailVerified) {
        setIsAuthorizedOperator(false);
        setIsAdminUser(false);
        setCheckingAccess(false);
        setAuthReady(true);
        return;
      }

      const emailLower = user.email.toLowerCase();
      setCheckingAccess(true);
      try {
        let adminFlag = emailLower === BOOTSTRAP_ADMIN_EMAIL;
        if (!adminFlag) {
          try {
            const adminSnap = await getDoc(doc(db, "admins", user.uid));
            adminFlag = adminSnap.exists();
          } catch (e) {
            if (isPermissionDeniedError(e)) {
              adminFlag = false;
            }
          }
        }
        setIsAdminUser(adminFlag);

        if (adminFlag) {
          setIsAuthorizedOperator(true);
        } else {
          try {
            const authUserSnap = await getDoc(doc(db, "authorized_users", emailLower));
            setIsAuthorizedOperator(authUserSnap.exists());
          } catch (e) {
            if (isPermissionDeniedError(e)) {
              setIsAuthorizedOperator(false);
            } else {
              throw e;
            }
          }
        }
      } catch (err) {
        console.error("Error verifying operator access:", err);
        setIsAuthorizedOperator(false);
        setAuthError("No se pudo verificar el acceso en Firestore.");
      } finally {
        setCheckingAccess(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleSignInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      const code = err?.code || "";
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        setAuthError(err?.message || "No se pudo completar el inicio de sesión con Google.");
      }
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    setAuthError(null);
    setIsAppUnlocked(false);
    await signOut(auth);
  }, []);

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
    collectionName: "dir_colaboradores",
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
        return parsed;
      }
    } catch {
      // ignore storage error
    }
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
  const [recorridosRecords, setRecorridosRecords] = useState<RecorridoRecord[]>([]);
  const [habitacionesRecords, setHabitacionesRecords] = useState<HabitacionRecord[]>([]);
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

  const catalogSeededRef = useRef(false);

  const personPhotoMap = useMemo(() => {
    const map = new Map<string, string>();
    const addEntry = (name?: string, fotoUrl?: string) => {
      if (!name || !fotoUrl) return;
      const key = normalizeSearchText(name).replace(/\s+/g, " ");
      if (key && !map.has(key)) {
        map.set(key, fotoUrl);
      }
    };
    dirColaboradores.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    dirContratistas.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    dirExtras.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    colaboradores.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombreApellido, d.fotoUrl));
    contratistas.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombreApellido, d.fotoUrl));
    extras.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombreApellido, d.fotoUrl));
    dirVirdCard.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    dirRadios.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    dirCandados.filter((r) => !r.isDeleted).forEach((d) => addEntry(d.nombre, d.fotoUrl));
    return map;
  }, [
    dirColaboradores,
    dirContratistas,
    dirExtras,
    colaboradores,
    contratistas,
    extras,
    dirVirdCard,
    dirRadios,
    dirCandados,
  ]);

  const getActiveModuleRecords = (mod: string) => {
    switch (mod) {
      case "colaboradores":
        return colaboradores.filter((r) => !r.isDeleted);
      case "contratistas":
        return contratistas.filter((r) => !r.isDeleted);
      case "extras":
        return extras.filter((r) => !r.isDeleted);
      case "toyota":
        return toyota.filter((r) => !r.isDeleted);
      case "vird_card":
        return virdCard.filter((r) => !r.isDeleted);
      case "planta_electrica":
        return plantaElectrica.filter((r) => !r.isDeleted);
      case "gestion_materiales":
        return gestionMateriales.filter((r) => !r.isDeleted);
      case "gasolina":
        return gasolinaRecords.filter((r) => !r.isDeleted);
      case "gasoil":
        return gasoilRecords.filter((r) => !r.isDeleted);
      case "recorridos":
        return recorridosRecords.filter((r) => !r.isDeleted);
      case "habitaciones":
        return habitacionesRecords.filter((r) => !r.isDeleted);
      case "radios":
        return radios.filter((r) => !r.isDeleted);
      case "candados":
        return candados.filter((r) => !r.isDeleted);
      default:
        return [];
    }
  };

  // One-time catalog migration if device had localStorage catalogs before Firebase was enabled
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAuthorizedOperator || catalogSeededRef.current) return;
    catalogSeededRef.current = true;
    const seedMissingCatalogs = async () => {
      try {
        const snap = await getDocs(query(collection(db, "catalog_lists"), limit(20)));
        const existingIds = new Set(snap.docs.map((d) => d.id));
        const catalogIds = Object.keys(CATALOG_LOCAL_STORAGE_KEYS) as CatalogId[];
        for (const catId of catalogIds) {
          if (!existingIds.has(catId)) {
            const localItems = readLocalCatalog(catId);
            if (localItems.length > 0) {
              await setDoc(
                doc(db, "catalog_lists", catId),
                sanitizeForFirestore({
                  id: catId,
                  items: localItems.slice(0, 500),
                  updatedAt: Date.now(),
                  updatedByUid: firebaseUser.uid,
                })
              );
            }
          }
        }
      } catch (err) {
        console.warn("Catalog initial sync check skipped:", err);
      }
    };
    seedMissingCatalogs();
  }, [authReady, firebaseUser, isAuthorizedOperator]);

  // Auth-gated & Bounded Firestore Realtime Subscriptions
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAuthorizedOperator) {
      return;
    }

    const unsubscribers: (() => void)[] = [];

    const subCol = <T,>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxDocs = 500,
      stripInternalId = false
    ) => {
      const q = query(collection(db, colName), orderBy("timestamp", "desc"), limit(maxDocs));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const list: T[] = [];
          snap.docs.forEach((d) => {
            const data = d.data() as Record<string, any>;
            if (
              colName === "dir_colaboradores" &&
              data.cargo === "PERSONAL REGISTRADO" &&
              data.departamento === "GENERAL"
            ) {
              return;
            }
            if (stripInternalId) {
              delete data.id;
            }
            list.push({ ...data, id: d.id } as T);
          });
          list.sort(
            (a: any, b: any) =>
              (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0)
          );
          setter(list);
        },
        (error) => {
          reportSnapshotError(error, OperationType.LIST, colName);
        }
      );
      unsubscribers.push(unsub);
    };

    // Always subscribe to global master config
    const unsubConfig = onSnapshot(
      doc(db, "master_settings", "global"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as MasterConfig;
          const normalized: MasterConfig = {
            ...data,
            claveMaster:
              !data.claveMaster || data.claveMaster === "TETRAGRAMATON"
                ? "VALQUIRIA"
                : data.claveMaster,
            claveAccesoApp: data.claveAccesoApp || "CECOM",
          };
          setMasterConfig(normalized);
          try {
            localStorage.setItem("control_acceso_master_config", JSON.stringify(normalized));
          } catch {
            // ignore
          }
        }
      },
      (error) => {
        reportSnapshotError(error, OperationType.GET, "master_settings/global");
      }
    );
    unsubscribers.push(unsubConfig);

    // Always subscribe to shared catalog_lists so departments, companies, dependencias & material descriptions stay synced
    const unsubCatalogs = onSnapshot(
      query(collection(db, "catalog_lists"), limit(20)),
      (snap) => {
        snap.docs.forEach((d) => {
          const data = d.data() as { items?: { id: string; nombre: string }[] };
          if (
            d.id === "departamentos" ||
            d.id === "contratistas_empresas" ||
            d.id === "extras_dependencias" ||
            d.id === "materiales_descripciones"
          ) {
            applyCloudCatalogToLocal(d.id as CatalogId, data.items || []);
          }
        });
      },
      (error) => {
        reportSnapshotError(error, OperationType.LIST, "catalog_lists");
      }
    );
    unsubscribers.push(unsubCatalogs);

    if (isAnyStandaloneView) {
      if (isStandaloneRecorridosForm || isStandaloneHabitacionesForm) {
        subCol<DirectoryItem>("dir_colaboradores", setDirColaboradores, 500, true);
      } else if (isStandaloneToyotaRegistro) {
        subCol<ToyotaRecord>("toyota", setToyota, 300);
        subCol<ColaboradorRecord>("colaboradores", setColaboradores, 500);
        subCol<ContratistaRecord>("contratistas", setContratistas, 500);
        subCol<ExtraRecord>("extras", setExtras, 500);
        subCol<DirectoryItem>("dir_colaboradores", setDirColaboradores, 500, true);
        subCol<DirectoryItem>("dir_contratistas", setDirContratistas, 500, true);
        subCol<DirectoryItem>("dir_extras", setDirExtras, 500, true);
      } else if (isStandaloneGasolinaRegistro) {
        subCol<CombustibleRecord>("gasolina", setGasolinaRecords, 500);
      } else if (isStandaloneGasoilRegistro) {
        subCol<CombustibleRecord>("gasoil", setGasoilRecords, 500);
      } else if (isStandaloneMaterialesRegistro) {
        subCol<GestionMaterialesRecord>("gestion_materiales", setGestionMateriales, 300);
      } else if (isStandalonePlantaRegistro) {
        subCol<PlantaElectricaRecord>("planta_electrica", setPlantaElectrica, 300);
      } else if (isStandaloneColaboradoresRegistro) {
        subCol<ColaboradorRecord>("colaboradores", setColaboradores, 500);
        subCol<DirectoryItem>("dir_colaboradores", setDirColaboradores, 500, true);
      } else if (isStandaloneContratistasRegistro) {
        subCol<ContratistaRecord>("contratistas", setContratistas, 500);
        subCol<DirectoryItem>("dir_contratistas", setDirContratistas, 500, true);
      } else if (isStandaloneExtrasRegistro) {
        subCol<ExtraRecord>("extras", setExtras, 500);
        subCol<DirectoryItem>("dir_extras", setDirExtras, 500, true);
      } else if (isStandaloneVirdCardRegistro) {
        subCol<VirdCardRecord>("vird_card", setVirdCard, 500);
        subCol<DirectoryItem>("dir_virdcard", setDirVirdCard, 500, true);
      } else if (isStandaloneCandadosRegistro) {
        subCol<CandadoRecord>("candados", setCandados, 500);
        subCol<DirectoryItem>("dir_candados", setDirCandados, 500, true);
      } else if (isStandaloneRadiosRegistro) {
        subCol<RadioRecord>("radios", setRadios, 500);
        subCol<DirectoryItem>("dir_radios", setDirRadios, 500, true);
      } else if (isStandaloneUniversalScanner) {
        subCol<ColaboradorRecord>("colaboradores", setColaboradores, 500);
        subCol<ContratistaRecord>("contratistas", setContratistas, 500);
        subCol<ExtraRecord>("extras", setExtras, 500);
        subCol<RadioRecord>("radios", setRadios, 500);
        subCol<VirdCardRecord>("vird_card", setVirdCard, 500);
        subCol<CandadoRecord>("candados", setCandados, 500);
        subCol<DirectoryItem>("dir_colaboradores", setDirColaboradores, 500, true);
        subCol<DirectoryItem>("dir_contratistas", setDirContratistas, 500, true);
        subCol<DirectoryItem>("dir_extras", setDirExtras, 500, true);
        subCol<DirectoryItem>("dir_radios", setDirRadios, 500, true);
        subCol<DirectoryItem>("dir_virdcard", setDirVirdCard, 500, true);
        subCol<DirectoryItem>("dir_candados", setDirCandados, 500, true);
      }

      return () => {
        unsubscribers.forEach((u) => u());
      };
    }

    // Main Application Subscriptions (bounded)
    subCol<ColaboradorRecord>("colaboradores", setColaboradores, 500);
    subCol<ContratistaRecord>("contratistas", setContratistas, 500);
    subCol<ExtraRecord>("extras", setExtras, 500);
    subCol<ToyotaRecord>("toyota", setToyota, 500);
    subCol<VirdCardRecord>("vird_card", setVirdCard, 500);
    subCol<PlantaElectricaRecord>("planta_electrica", setPlantaElectrica, 500);
    subCol<GestionMaterialesRecord>("gestion_materiales", setGestionMateriales, 500);
    subCol<CombustibleRecord>("gasolina", setGasolinaRecords, 500);
    subCol<CombustibleRecord>("gasoil", setGasoilRecords, 500);
    subCol<RecorridoRecord>("recorridos", setRecorridosRecords, 500);
    subCol<HabitacionRecord>("habitaciones", setHabitacionesRecords, 500);
    subCol<RadioRecord>("radios", setRadios, 500);
    subCol<CandadoRecord>("candados", setCandados, 500);
    subCol<AuditoriaRecord>("auditoria", setAuditoria, 200);

    subCol<DirectoryItem>("dir_colaboradores", setDirColaboradores, 500, true);
    subCol<DirectoryItem>("dir_contratistas", setDirContratistas, 500, true);
    subCol<DirectoryItem>("dir_extras", setDirExtras, 500, true);
    subCol<DirectoryItem>("dir_virdcard", setDirVirdCard, 500, true);
    subCol<DirectoryItem>("dir_radios", setDirRadios, 500, true);
    subCol<DirectoryItem>("dir_candados", setDirCandados, 500, true);

    if (isAdminUser) {
      const unsubAuthUsers = onSnapshot(
        query(collection(db, "authorized_users"), limit(100)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            ...(d.data() as AuthorizedUserEntry),
            email: d.id,
          }));
          list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
          setAuthorizedUsers(list);
        },
        (error) => {
          reportSnapshotError(error, OperationType.LIST, "authorized_users");
        }
      );
      unsubscribers.push(unsubAuthUsers);
    }

    return () => {
      unsubscribers.forEach((u) => u());
    };
  }, [
    authReady,
    firebaseUser,
    isAuthorizedOperator,
    isAdminUser,
    isAnyStandaloneView,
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
    reportSnapshotError,
  ]);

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
    if (mod !== currentModule) {
      setModuleDateFilters({});
    }
    setCurrentModule(mod);
  };

  // Helper CRUD Methods backed directly by Firestore
  const addRecord = async (colName: string, data: any) => {
    const now = Date.now();
    const raw = sanitizeForFirestore({ ...data });
    const requestedId =
      typeof raw.id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(raw.id)
        ? raw.id
        : null;
    delete raw.id;
    delete raw.createdByUid;
    delete raw.createdAt;

    const payload = sanitizeForFirestore({
      ...raw,
      timestamp: typeof raw.timestamp === "number" ? raw.timestamp : now,
      createdAt: now,
      updatedAt: now,
      ...(auth.currentUser?.uid ? { createdByUid: auth.currentUser.uid } : {}),
    });

    try {
      if (requestedId) {
        await setDoc(doc(db, colName, requestedId), { ...payload, id: requestedId });
      } else {
        await addDoc(collection(db, colName), payload);
      }
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.CREATE, colName);
      }
      throw err;
    }
  };

  const addRecordRef = useRef(addRecord);
  addRecordRef.current = addRecord;

  // Automatically sync any offline-saved Recorridos/Habitaciones once authenticated & online
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAuthorizedOperator) return;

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
  }, [authReady, firebaseUser, isAuthorizedOperator]);

  const updateRecord = async (colName: string, id: string, updates: any) => {
    const cleanUpdates = sanitizeForFirestore({ ...updates });
    delete cleanUpdates.id;
    delete cleanUpdates.createdAt;
    delete cleanUpdates.createdByUid;
    cleanUpdates.updatedAt = Date.now();

    const path = `${colName}/${id}`;
    try {
      await updateDoc(doc(db, colName, id), cleanUpdates);
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      throw err;
    }
  };

  const deleteRecord = async (colName: string, id: string) => {
    const path = `${colName}/${id}`;
    try {
      await deleteDoc(doc(db, colName, id));
      showAppToast({
        title: "OPERACIÓN EXITOSA",
        message: "Registro Eliminado Exitosamente",
        detail: `El registro fue eliminado de ${getModuleFriendlyName(colName)}`,
        moduleLabel: getModuleFriendlyName(colName),
        type: "success",
      });
    } catch (err: any) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
      console.error("Error deleting document:", err);
      showAppToast({
        title: "Error al eliminar",
        detail: err?.message || "No se pudo eliminar el registro.",
        moduleLabel: getModuleFriendlyName(colName),
        type: "error",
      });
    }
  };

  const softDeleteDirectoryItem = async (colName: string, id: string) => {
    const formattedDate = formatDateTime();
    const path = `${colName}/${id}`;
    try {
      await updateDoc(doc(db, colName, id), {
        isDeleted: true,
        deletedAt: formattedDate,
        updatedAt: Date.now(),
      });
      showAppToast({
        title: "Registro archivado",
        detail: "Movido a la base de datos residual",
        moduleLabel: getModuleFriendlyName(colName),
        type: "success",
      });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      throw err;
    }
  };

  const permanentDeleteDirectoryItem = async (colName: string, id: string) => {
    const path = `${colName}/${id}`;
    try {
      await deleteDoc(doc(db, colName, id));
      showAppToast({
        title: "Eliminado permanentemente",
        detail: "Registro eliminado de forma definitiva",
        moduleLabel: getModuleFriendlyName(colName),
        type: "success",
      });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
      throw err;
    }
  };

  const restoreDirectoryItem = async (colName: string, id: string) => {
    const path = `${colName}/${id}`;
    try {
      await updateDoc(doc(db, colName, id), {
        isDeleted: false,
        deletedAt: deleteField(),
        updatedAt: Date.now(),
      });
      showAppToast({
        title: "Registro restaurado",
        detail: "Restaurado a la base de datos activa",
        moduleLabel: getModuleFriendlyName(colName),
        type: "success",
      });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
      throw err;
    }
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

      const snapshot = await getDocs(collection(db, colName));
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

      if (count > 0) {
        await addDoc(
          collection(db, "auditoria"),
          sanitizeForFirestore({
            fechaHora: formattedDate,
            accionRealizada: `Eliminación total definitiva de ${count} registros en ${moduleName}`,
            usuario: auth.currentUser?.email || undefined,
            timestamp: Date.now(),
            createdAt: Date.now(),
            ...(auth.currentUser?.uid ? { createdByUid: auth.currentUser.uid } : {}),
          })
        );
        showAppToast({
          title: "Vaciado y eliminación definitiva",
          detail: `Se eliminaron permanentemente ${count} registros`,
          moduleLabel: moduleName,
          type: "success",
        });
      } else {
        showAppToast({
          title: "Sin registros para vaciar",
          detail: "No hay registros para eliminar",
          moduleLabel: moduleName,
          type: "info",
        });
      }
    } catch (err: any) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.DELETE, colName);
      }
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
        return dirColaboradores.filter(filterFn);
      case "dir_contratistas":
        return dirContratistas.filter(filterFn);
      case "dir_extras":
        return dirExtras.filter(filterFn);
      case "dir_virdcard":
        return dirVirdCard.filter(filterFn);
      case "dir_radios":
        return dirRadios.filter(filterFn);
      case "dir_candados":
        return dirCandados.filter(filterFn);
      default:
        return [];
    }
  };

  const handleSaveMasterConfig = async (cfg: MasterConfig, actionDesc?: string) => {
    const finalCfg = sanitizeForFirestore({
      ...cfg,
      claveMaster: "VALQUIRIA",
      claveAccesoApp: (cfg.claveAccesoApp || "CECOM").trim().toUpperCase(),
      updatedAt: Date.now(),
      ...(auth.currentUser?.uid ? { updatedByUid: auth.currentUser.uid } : {}),
    });
    setMasterConfig(finalCfg);
    try {
      localStorage.setItem("control_acceso_master_config", JSON.stringify(finalCfg));
    } catch {
      // ignore
    }

    try {
      await setDoc(doc(db, "master_settings", "global"), finalCfg);
      const formattedDate = formatDateTime();
      await addDoc(
        collection(db, "auditoria"),
        sanitizeForFirestore({
          fechaHora: formattedDate,
          accionRealizada: actionDesc || "Actualización de Contraseñas y Claves de Acceso Master",
          usuario: auth.currentUser?.email || undefined,
          timestamp: Date.now(),
          createdAt: Date.now(),
          ...(auth.currentUser?.uid ? { createdByUid: auth.currentUser.uid } : {}),
        })
      );
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.WRITE, "master_settings/global");
      }
      throw err;
    }
  };

  const handleAddAuthorizedUser = async (email: string, etiqueta?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanLabel = (etiqueta || "").trim().slice(0, 80);
    const path = `authorized_users/${cleanEmail}`;
    try {
      await setDoc(
        doc(db, "authorized_users", cleanEmail),
        sanitizeForFirestore({
          email: cleanEmail,
          ...(cleanLabel ? { etiqueta: cleanLabel } : {}),
          addedBy: auth.currentUser?.email || BOOTSTRAP_ADMIN_EMAIL,
          timestamp: Date.now(),
        })
      );
      showAppToast({
        title: "Cuenta autorizada",
        detail: cleanLabel
          ? `${cleanLabel} (${cleanEmail}) ya puede ingresar desde cualquier dispositivo`
          : `${cleanEmail} ya puede ingresar desde cualquier dispositivo`,
        moduleLabel: "MASTER",
        type: "success",
      });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
      throw err;
    }
  };

  const handleUpdateAuthorizedUserLabel = async (email: string, etiqueta: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanLabel = etiqueta.trim().slice(0, 80);
    const path = `authorized_users/${cleanEmail}`;
    const existingEntry = authorizedUsers.find((u) => u.email.toLowerCase() === cleanEmail);
    try {
      await setDoc(
        doc(db, "authorized_users", cleanEmail),
        sanitizeForFirestore({
          email: cleanEmail,
          ...(cleanLabel ? { etiqueta: cleanLabel } : {}),
          addedBy: existingEntry?.addedBy || auth.currentUser?.email || BOOTSTRAP_ADMIN_EMAIL,
          timestamp: existingEntry?.timestamp || Date.now(),
        })
      );
      showAppToast({
        title: cleanLabel ? "Etiqueta actualizada" : "Etiqueta eliminada",
        detail: cleanLabel ? `${cleanEmail} → ${cleanLabel}` : `Se quitó la etiqueta de ${cleanEmail}`,
        moduleLabel: "MASTER",
        type: "success",
      });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
      throw err;
    }
  };

  const handleRemoveAuthorizedUser = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail === BOOTSTRAP_ADMIN_EMAIL) return;
    const path = `authorized_users/${cleanEmail}`;
    try {
      await deleteDoc(doc(db, "authorized_users", cleanEmail));
      showAppToast({
        title: "Acceso revocado",
        detail: `Se revocó el acceso de ${cleanEmail}`,
        moduleLabel: "MASTER",
        type: "success",
      });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
      throw err;
    }
  };

  // Extract current records for Gemini AI context
  const getCurrentRecords = () => {
    switch (currentModule) {
      case "colaboradores":
        return colaboradores;
      case "contratistas":
        return contratistas;
      case "extras":
        return extras;
      case "toyota":
        return toyota;
      case "vird_card":
        return virdCard;
      case "planta_electrica":
        return plantaElectrica;
      case "gestion_materiales":
        return gestionMateriales;
      case "gasolina":
        return gasolinaRecords;
      case "gasoil":
        return gasoilRecords;
      case "recorridos":
        return recorridosRecords;
      case "habitaciones":
        return habitacionesRecords;
      case "radios":
        return radios;
      case "candados":
        return candados;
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

  // Auth Readiness Gate for standalone QR links (multi-device access requires verified authorized Google user)
  if (isAnyStandaloneView && (!authReady || !firebaseUser || !isAuthorizedOperator)) {
    return (
      <>
        <AppAccessGate
          config={masterConfig}
          firebaseUser={firebaseUser}
          authReady={authReady}
          isAuthorizedOperator={isAuthorizedOperator}
          checkingAccess={checkingAccess}
          authError={authError}
          standaloneMode={true}
          onSignInWithGoogle={handleSignInWithGoogle}
          onSignOut={handleSignOutGoogle}
          onUnlock={() => {}}
        />
        <SuccessToastContainer />
      </>
    );
  }

  if (isStandaloneRecorridosForm) {
    return (
      <div className="min-h-screen bg-[#e2e8f0] text-black antialiased font-sans">
        <main className="p-3 sm:p-6 md:p-8 max-w-4xl mx-auto w-full relative">
          <RecorridosView
            records={[]}
            directory={dirColaboradores.filter((r) => !r.isDeleted)}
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
            directory={dirColaboradores.filter((r) => !r.isDeleted)}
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
            colaboradores={colaboradores.filter((r) => !r.isDeleted)}
            contratistas={contratistas.filter((r) => !r.isDeleted)}
            extras={extras.filter((r) => !r.isDeleted)}
            radios={radios.filter((r) => !r.isDeleted)}
            candados={candados.filter((r) => !r.isDeleted)}
            virdCard={virdCard.filter((r) => !r.isDeleted)}
            toyota={[]}
            gestionMateriales={[]}
            dirColaboradores={dirColaboradores.filter((r) => !r.isDeleted)}
            dirContratistas={dirContratistas.filter((r) => !r.isDeleted)}
            dirExtras={dirExtras.filter((r) => !r.isDeleted)}
            dirRadios={dirRadios.filter((r) => !r.isDeleted)}
            dirCandados={dirCandados.filter((r) => !r.isDeleted)}
            dirVirdCard={dirVirdCard.filter((r) => !r.isDeleted)}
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
            colaboradores={colaboradores.filter((r) => !r.isDeleted)}
            contratistas={contratistas.filter((r) => !r.isDeleted)}
            extras={extras.filter((r) => !r.isDeleted)}
            dirColaboradores={dirColaboradores.filter((r) => !r.isDeleted)}
            dirContratistas={dirContratistas.filter((r) => !r.isDeleted)}
            dirExtras={dirExtras.filter((r) => !r.isDeleted)}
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
            records={gasolinaRecords.filter((r) => !r.isDeleted)}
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
            records={gasoilRecords.filter((r) => !r.isDeleted)}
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
            records={colaboradores.filter((r) => !r.isDeleted)}
            directory={dirColaboradores.filter((r) => !r.isDeleted)}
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
            records={contratistas.filter((r) => !r.isDeleted)}
            directory={dirContratistas.filter((r) => !r.isDeleted)}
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
            records={extras.filter((r) => !r.isDeleted)}
            directory={dirExtras.filter((r) => !r.isDeleted)}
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
            records={virdCard.filter((r) => !r.isDeleted)}
            directory={dirVirdCard.filter((r) => !r.isDeleted)}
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
            records={candados.filter((r) => !r.isDeleted)}
            directory={dirCandados.filter((r) => !r.isDeleted)}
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
            records={radios.filter((r) => !r.isDeleted)}
            directory={dirRadios.filter((r) => !r.isDeleted)}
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

  if (!authReady || !firebaseUser || !isAuthorizedOperator || !isAppUnlocked) {
    return (
      <>
        <AppAccessGate
          config={masterConfig}
          firebaseUser={firebaseUser}
          authReady={authReady}
          isAuthorizedOperator={isAuthorizedOperator}
          checkingAccess={checkingAccess}
          authError={authError}
          onSignInWithGoogle={handleSignInWithGoogle}
          onSignOut={handleSignOutGoogle}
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
            colaboradores={colaboradores.filter((r) => !r.isDeleted)}
            contratistas={contratistas.filter((r) => !r.isDeleted)}
            extras={extras.filter((r) => !r.isDeleted)}
            radios={radios.filter((r) => !r.isDeleted)}
            candados={candados.filter((r) => !r.isDeleted)}
            virdCard={virdCard.filter((r) => !r.isDeleted)}
            toyota={toyota.filter((r) => !r.isDeleted)}
            gestionMateriales={gestionMateriales.filter((r) => !r.isDeleted)}
            dirColaboradores={dirColaboradores.filter((r) => !r.isDeleted)}
            dirContratistas={dirContratistas.filter((r) => !r.isDeleted)}
            dirExtras={dirExtras.filter((r) => !r.isDeleted)}
            dirRadios={dirRadios.filter((r) => !r.isDeleted)}
            dirCandados={dirCandados.filter((r) => !r.isDeleted)}
            dirVirdCard={dirVirdCard.filter((r) => !r.isDeleted)}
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
            records={colaboradores.filter((r) => !r.isDeleted)}
            directory={dirColaboradores.filter((r) => !r.isDeleted)}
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
            records={contratistas.filter((r) => !r.isDeleted)}
            directory={dirContratistas.filter((r) => !r.isDeleted)}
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
            records={extras.filter((r) => !r.isDeleted)}
            directory={dirExtras.filter((r) => !r.isDeleted)}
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
            records={toyota.filter((r) => !r.isDeleted)}
            config={masterConfig}
            selectedMonth={getModuleDate("toyota")}
            colaboradores={colaboradores.filter((r) => !r.isDeleted)}
            contratistas={contratistas.filter((r) => !r.isDeleted)}
            extras={extras.filter((r) => !r.isDeleted)}
            dirColaboradores={dirColaboradores.filter((r) => !r.isDeleted)}
            dirContratistas={dirContratistas.filter((r) => !r.isDeleted)}
            dirExtras={dirExtras.filter((r) => !r.isDeleted)}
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
            records={virdCard.filter((r) => !r.isDeleted)}
            directory={dirVirdCard.filter((r) => !r.isDeleted)}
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
            records={plantaElectrica.filter((r) => !r.isDeleted)}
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
            records={gestionMateriales.filter((r) => !r.isDeleted)}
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
            records={gasolinaRecords.filter((r) => !r.isDeleted)}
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
            records={gasoilRecords.filter((r) => !r.isDeleted)}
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
            directory={dirColaboradores.filter((r) => !r.isDeleted)}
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
            directory={dirColaboradores.filter((r) => !r.isDeleted)}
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
            records={radios.filter((r) => !r.isDeleted)}
            directory={dirRadios.filter((r) => !r.isDeleted)}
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
            records={candados.filter((r) => !r.isDeleted)}
            directory={dirCandados.filter((r) => !r.isDeleted)}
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

        {currentModule === "master" &&
          (!unlockedModules.master ? (
            <SectionAccessGate
              module="master"
              config={masterConfig}
              onUnlock={() => setUnlockedModules((prev) => ({ ...prev, master: true }))}
            />
          ) : (
            <MasterView
              config={masterConfig}
              onSaveConfig={handleSaveMasterConfig}
              isAdminUser={isAdminUser}
              currentUserEmail={firebaseUser?.email}
              authorizedUsers={authorizedUsers}
              onAddAuthorizedUser={handleAddAuthorizedUser}
              onUpdateAuthorizedUserLabel={handleUpdateAuthorizedUserLabel}
              onRemoveAuthorizedUser={handleRemoveAuthorizedUser}
            />
          ))}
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
          const cleanItem = sanitizeForFirestore({ ...item });
          delete cleanItem.id;
          delete cleanItem.createdAt;
          delete cleanItem.createdByUid;

          const coll = directoryModalState.collectionName;
          if (!coll) return;

          const newDocRef = doc(collection(db, coll));
          const payload = sanitizeForFirestore({
            ...cleanItem,
            id: newDocRef.id,
            timestamp: now,
            createdAt: now,
            updatedAt: now,
            ...(auth.currentUser?.uid ? { createdByUid: auth.currentUser.uid } : {}),
          });

          try {
            await setDoc(newDocRef, payload);
          } catch (err) {
            if (isPermissionDeniedError(err)) {
              handleFirestoreError(err, OperationType.CREATE, coll);
            }
            throw err;
          }

          const itemName =
            cleanItem.nombre || cleanItem.numCandado || cleanItem.serialRadio || cleanItem.codigo || "";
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
          const cleanUpdates = sanitizeForFirestore({ ...updates });
          delete cleanUpdates.id;
          delete cleanUpdates.createdAt;
          delete cleanUpdates.createdByUid;

          const coll = directoryModalState.collectionName;
          if (!coll) return;

          const path = `${coll}/${id}`;
          try {
            await updateDoc(doc(db, coll, id), {
              ...cleanUpdates,
              timestamp: now,
              updatedAt: now,
            });
          } catch (err) {
            if (isPermissionDeniedError(err)) {
              handleFirestoreError(err, OperationType.UPDATE, path);
            }
            throw err;
          }

          const itemName =
            cleanUpdates.nombre || cleanUpdates.numCandado || cleanUpdates.serialRadio || cleanUpdates.codigo || "";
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
        title={
          pendingDirectoryTarget?.title
            ? `Acceso a Base de Datos – ${pendingDirectoryTarget.title}`
            : "Acceso a Base de Datos"
        }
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
          dirColaboradores={dirColaboradores.filter((r) => r.isDeleted)}
          dirContratistas={dirContratistas.filter((r) => r.isDeleted)}
          dirExtras={dirExtras.filter((r) => r.isDeleted)}
          dirVirdCard={dirVirdCard.filter((r) => r.isDeleted)}
          dirRadios={dirRadios.filter((r) => r.isDeleted)}
          dirCandados={dirCandados.filter((r) => r.isDeleted)}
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
