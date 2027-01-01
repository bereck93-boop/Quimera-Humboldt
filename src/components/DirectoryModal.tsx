import React, { useState, useRef, useEffect } from "react";
import {
  Plus,
  Trash2,
  X,
  Upload,
  Camera,
  User,
  Edit2,
  Check,
  ZoomIn,
  RefreshCw,
  CheckCircle2,
  RotateCcw,
  QrCode,
  Database,
  Download,
  BookOpen,
  Search,
  AlertTriangle,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { DirectoryItem, MasterConfig } from "../types";
import { DeletePinModal } from "./DeletePinModal";
import { AccessPinModal } from "./AccessPinModal";
import { exportToExcel } from "../utils/exportUtils";
import { ColaboradorFichaModal } from "./ColaboradorFichaModal";
import { showAppToast } from "./SuccessToast";
import { normalizeSearchText } from "../utils/searchUtils";
import { CATALOG_SYNC_EVENT, saveCatalogListToCloud } from "../utils/catalogSync";

// Helper to format numbers with thousands/millions separators (e.g. 6.742.951)
export const formatCedulaNumber = (val: string): string => {
  const digits = (val || "").replace(/\D/g, "").slice(0, 9);
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

// Helper to parse cedula prefix and number
const parseCedula = (cedulaStr: string): { prefix: "V-" | "E-"; number: string } => {
  const trimmed = (cedulaStr || "").trim().toUpperCase();
  if (trimmed.startsWith("E-") || trimmed.startsWith("E")) {
    const rawNum = trimmed.replace(/^E-?/, "").trim();
    return { prefix: "E-", number: formatCedulaNumber(rawNum) };
  }
  const rawNum = trimmed.replace(/^V-?/, "").trim();
  return { prefix: "V-", number: formatCedulaNumber(rawNum) };
};

// Helper for phone format 0000-0000000
const formatTelefonoInput = (val: string): string => {
  const digits = val.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 4) {
    return digits;
  }
  return `${digits.slice(0, 4)}-${digits.slice(4, 11)}`;
};

// Helper for date with / separators (DD/MM/AAAA)
const formatFechaSeparators = (val: string): string => {
  const digits = val.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  } else if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  } else {
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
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
        // Filter out the old hardcoded items that were pre-populated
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

interface DirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  collectionName?: string;
  items: DirectoryItem[];
  fields: { key: keyof DirectoryItem; label: string; placeholder: string }[];
  onAddItem: (item: any) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onUpdateItem?: (id: string, updates: any) => Promise<void>;
  allowPhotoUpload?: boolean;
  config?: MasterConfig;
  personPhotoMap?: Map<string, string>;
}

// Client-side lightweight image compression helper (fast, 10-20KB payload)
const compressImageFile = (file: File): Promise<string> => {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const maxWidth = 260;
          const maxHeight = 260;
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
          const dataUrl = canvas.toDataURL("image/jpeg", 0.70);
          resolve(dataUrl);
        };
        img.onerror = () => resolve("");
      };
      reader.onerror = () => resolve("");
    } catch (e) {
      resolve("");
    }
  });
};

export const DirectoryModal: React.FC<DirectoryModalProps> = ({
  isOpen,
  onClose,
  title,
  collectionName,
  items,
  fields,
  onAddItem,
  onDeleteItem,
  onUpdateItem,
  allowPhotoUpload = true,
  config,
  personPhotoMap,
}) => {
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");
  const [photoRemovedManually, setPhotoRemovedManually] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [recentlySavedName, setRecentlySavedName] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [viewingColaborador, setViewingColaborador] = useState<DirectoryItem | null>(null);
  const [previewModalImg, setPreviewModalImg] = useState<{
    url: string;
    title: string;
    type: "photo" | "qr";
    subtitle?: string;
  } | null>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [deleteModalId, setDeleteModalId] = useState<string | null>(null);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);

  // In-modal validation error states
  const [modalError, setModalError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [deptoSubError, setDeptoSubError] = useState<string | null>(null);
  const [contEmpresaSubError, setContEmpresaSubError] = useState<string | null>(null);
  const [extraDeptoSubError, setExtraDeptoSubError] = useState<string | null>(null);

  // Departments Database state
  const [departamentos, setDepartamentos] = useState<DepartmentItem[]>(getInitialDepartamentos);
  const [showDeptoDbModal, setShowDeptoDbModal] = useState(false);
  const [isDeptoDbPinModalOpen, setIsDeptoDbPinModalOpen] = useState(false);
  const [newDeptoTexto, setNewDeptoTexto] = useState("");
  const [searchDeptoTerm, setSearchDeptoTerm] = useState("");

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

  const handleAddDeptoItem = (e: React.FormEvent) => {
    e.preventDefault();
    setDeptoSubError(null);
    const textUpper = newDeptoTexto.trim().toUpperCase();
    if (!textUpper) {
      setDeptoSubError("Debe escribir el nombre del departamento.");
      showAppToast({ title: "CAMPO REQUERIDO", message: "Ingrese el nombre del departamento.", moduleLabel: "BASE DE DATOS", type: "error" });
      return;
    }
    if (departamentos.some((d) => d.nombre === textUpper)) {
      setDeptoSubError(`El departamento "${textUpper}" ya existe en la Base de Datos.`);
      showAppToast({ title: "DEPARTAMENTO YA EXISTE", message: `El departamento "${textUpper}" ya se encuentra registrado.`, moduleLabel: "BASE DE DATOS", type: "error" });
      return;
    }
    const newItem: DepartmentItem = {
      id: Date.now().toString(),
      nombre: textUpper,
    };
    const nextList = [newItem, ...departamentos];
    setDepartamentos(nextList);
    void saveCatalogListToCloud("departamentos", nextList);
    setNewDeptoTexto("");
    showAppToast({ title: "DEPARTAMENTO AGREGADO", message: `"${textUpper}" agregado exitosamente.`, moduleLabel: "BASE DE DATOS", type: "success" });
  };

  const handleDeleteDeptoItem = (id: string) => {
    const nextList = departamentos.filter((d) => d.id !== id);
    setDepartamentos(nextList);
    void saveCatalogListToCloud("departamentos", nextList);
  };

  const filteredDeptoDbItems = departamentos.filter((d) =>
    d.nombre.toLowerCase().includes(searchDeptoTerm.toLowerCase())
  );

  // Contratistas Empresas Database state
  const [contratistasEmpresas, setContratistasEmpresas] = useState<DepartmentItem[]>(getInitialContratistasEmpresas);
  const [showContEmpresaDbModal, setShowContEmpresaDbModal] = useState(false);
  const [isContEmpresaDbPinModalOpen, setIsContEmpresaDbPinModalOpen] = useState(false);
  const [newContEmpresaTexto, setNewContEmpresaTexto] = useState("");
  const [searchContEmpresaTerm, setSearchContEmpresaTerm] = useState("");

  useEffect(() => {
    const handleSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ catalogId: string; items: DepartmentItem[] }>).detail;
      if (detail?.catalogId === "contratistas_empresas" && Array.isArray(detail.items)) {
        setContratistasEmpresas(detail.items);
      }
    };
    window.addEventListener(CATALOG_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(CATALOG_SYNC_EVENT, handleSync);
  }, []);

  const handleAddContEmpresaItem = (e: React.FormEvent) => {
    e.preventDefault();
    setContEmpresaSubError(null);
    const textUpper = newContEmpresaTexto.trim().toUpperCase();
    if (!textUpper) {
      setContEmpresaSubError("Debe escribir el nombre de la empresa.");
      showAppToast({ title: "CAMPO REQUERIDO", message: "Ingrese el nombre de la empresa.", moduleLabel: "BASE DE DATOS", type: "error" });
      return;
    }
    if (contratistasEmpresas.some((d) => d.nombre === textUpper)) {
      setContEmpresaSubError(`La empresa "${textUpper}" ya existe en la Base de Datos.`);
      showAppToast({ title: "EMPRESA YA EXISTE", message: `La empresa "${textUpper}" ya se encuentra registrada.`, moduleLabel: "BASE DE DATOS", type: "error" });
      return;
    }
    const newItem: DepartmentItem = {
      id: Date.now().toString(),
      nombre: textUpper,
    };
    const nextList = [newItem, ...contratistasEmpresas];
    setContratistasEmpresas(nextList);
    void saveCatalogListToCloud("contratistas_empresas", nextList);
    setNewContEmpresaTexto("");
    showAppToast({ title: "EMPRESA AGREGADA", message: `"${textUpper}" agregada exitosamente.`, moduleLabel: "BASE DE DATOS", type: "success" });
  };

  const handleDeleteContEmpresaItem = (id: string) => {
    const nextList = contratistasEmpresas.filter((d) => d.id !== id);
    setContratistasEmpresas(nextList);
    void saveCatalogListToCloud("contratistas_empresas", nextList);
  };

  const filteredContEmpresaDbItems = contratistasEmpresas.filter((d) =>
    d.nombre.toLowerCase().includes(searchContEmpresaTerm.toLowerCase())
  );

  // Extras Dependencias Database state
  const [extrasDependencias, setExtrasDependencias] = useState<DepartmentItem[]>(getInitialExtrasDependencias);
  const [showExtraDeptoDbModal, setShowExtraDeptoDbModal] = useState(false);
  const [isExtraDeptoDbPinModalOpen, setIsExtraDeptoDbPinModalOpen] = useState(false);
  const [newExtraDeptoTexto, setNewExtraDeptoTexto] = useState("");
  const [searchExtraDeptoTerm, setSearchExtraDeptoTerm] = useState("");

  useEffect(() => {
    const handleSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ catalogId: string; items: DepartmentItem[] }>).detail;
      if (detail?.catalogId === "extras_dependencias" && Array.isArray(detail.items)) {
        setExtrasDependencias(detail.items);
      }
    };
    window.addEventListener(CATALOG_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(CATALOG_SYNC_EVENT, handleSync);
  }, []);

  const handleAddExtraDeptoItem = (e: React.FormEvent) => {
    e.preventDefault();
    setExtraDeptoSubError(null);
    const textUpper = newExtraDeptoTexto.trim().toUpperCase();
    if (!textUpper) {
      setExtraDeptoSubError("Debe escribir el nombre de la dependencia.");
      showAppToast({ title: "CAMPO REQUERIDO", message: "Ingrese el nombre de la dependencia.", moduleLabel: "BASE DE DATOS", type: "error" });
      return;
    }
    if (extrasDependencias.some((d) => d.nombre === textUpper)) {
      setExtraDeptoSubError(`La dependencia "${textUpper}" ya existe en la Base de Datos.`);
      showAppToast({ title: "DEPENDENCIA YA EXISTE", message: `La dependencia "${textUpper}" ya se encuentra registrada.`, moduleLabel: "BASE DE DATOS", type: "error" });
      return;
    }
    const newItem: DepartmentItem = {
      id: Date.now().toString(),
      nombre: textUpper,
    };
    const nextList = [newItem, ...extrasDependencias];
    setExtrasDependencias(nextList);
    void saveCatalogListToCloud("extras_dependencias", nextList);
    setNewExtraDeptoTexto("");
    showAppToast({ title: "DEPENDENCIA AGREGADA", message: `"${textUpper}" agregada exitosamente.`, moduleLabel: "BASE DE DATOS", type: "success" });
  };

  const handleDeleteExtraDeptoItem = (id: string) => {
    const nextList = extrasDependencias.filter((d) => d.id !== id);
    setExtrasDependencias(nextList);
    void saveCatalogListToCloud("extras_dependencias", nextList);
  };

  const filteredExtraDeptoDbItems = extrasDependencias.filter((d) =>
    d.nombre.toLowerCase().includes(searchExtraDeptoTerm.toLowerCase())
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const isColaboradores = collectionName === "dir_colaboradores" || title.toLowerCase().includes("colaborador");
  const isContratistas = collectionName === "dir_contratistas" || title.toLowerCase().includes("contratista");
  const isExtras = collectionName === "dir_extras" || title.toLowerCase().includes("extra");
  const hasFicha = isColaboradores || isContratistas || isExtras;
  const fichaCategory: "colaboradores" | "contratistas" | "extras" = isContratistas
    ? "contratistas"
    : isExtras
    ? "extras"
    : "colaboradores";
  const displayTableFields = isColaboradores
    ? fields.filter((f) => f.key !== "telefono" && f.key !== "fechaIngreso")
    : fields;

  // Clear toast after 4 seconds
  useEffect(() => {
    if (successToast) {
      const timer = setTimeout(() => {
        setSuccessToast(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [successToast]);

  // Auto-reset isSaving state after maximum 1200ms to guarantee button restores automatically
  useEffect(() => {
    let timer: NodeJS.Timeout | undefined;
    if (isSaving) {
      timer = setTimeout(() => {
        setIsSaving(false);
      }, 1200);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isSaving]);

  // Safety: Reset form state and ensure sub-modals start closed when modal opens/closes
  useEffect(() => {
    try {
      localStorage.removeItem("directory_initial_tab");
    } catch (e) {}
    setShowDeptoDbModal(false);
    setShowContEmpresaDbModal(false);
    setShowExtraDeptoDbModal(false);
    if (!isOpen) {
      setFormData({});
      setEditingId(null);
      setPhotoPreview("");
      setIsSaving(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImageFile(file);
        setPhotoPreview(compressed);
        setPhotoRemovedManually(false);
      } catch (err) {
        console.error("Error al procesar la imagen:", err);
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
        setPhotoPreview(compressed);
        setPhotoRemovedManually(false);
      } catch (err) {
        console.error("Error al procesar la imagen arrastrada:", err);
      }
    }
  };

  const handleRemovePhoto = () => {
    setPhotoPreview("");
    setPhotoRemovedManually(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleEditClick = (item: DirectoryItem) => {
    setEditingId(item.id || null);
    const newForm: Record<string, string> = {};
    fields.forEach((f) => {
      newForm[f.key] = (item[f.key] || "").toString();
    });
    setFormData(newForm);
    setPhotoPreview(allowPhotoUpload ? (item.fotoUrl || "") : "");
    setPhotoRemovedManually(false);
  };

  const handleResetForm = () => {
    setEditingId(null);
    setFormData({});
    setPhotoPreview("");
    setPhotoRemovedManually(false);
    setIsSaving(false);
    setModalError(null);
    setErrorField(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDownload = async () => {
    const dataToExport = items.map((item) => {
      const row: Record<string, any> = {};
      fields.forEach((f) => {
        const val = item[f.key];
        row[f.label] = val !== undefined && val !== null && String(val).trim() !== "" ? String(val) : "-";
      });
      if (isColaboradores) {
        if (!fields.some((f) => f.key === "telefono")) {
          row["Número de Teléfono"] =
            item.telefono !== undefined && item.telefono !== null && String(item.telefono).trim() !== ""
              ? String(item.telefono)
              : "-";
        }
        if (!fields.some((f) => f.key === "fechaIngreso")) {
          row["Fecha de Ingreso a la Organización"] =
            item.fechaIngreso !== undefined && item.fechaIngreso !== null && String(item.fechaIngreso).trim() !== ""
              ? String(item.fechaIngreso)
              : "-";
        }
      }
      const resolvedPhoto =
        item.fotoUrl ||
        (item.nombre
          ? personPhotoMap?.get(normalizeSearchText(item.nombre).replace(/\s+/g, " "))
          : undefined);
      if (allowPhotoUpload && resolvedPhoto) {
        row.fotoUrl = resolvedPhoto;
      }
      return row;
    });
    setIsDownloadModalOpen(false);
    setSuccessToast("¡Descarga de Base de Datos iniciada con éxito!");
    await exportToExcel(dataToExport, `Base_Datos_${title.replace(/\s+/g, "_")}`, title);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setModalError(null);
    setErrorField(null);

    // Dynamically validate required primary field
    const primaryKey = fields[0]?.key || "nombre";
    const primaryValue = (formData[primaryKey] || formData.nombre || formData.codigo || formData.numeroRadio || formData.serialRadio || formData.numCandado || "").toString().trim();
    if (!primaryValue) {
      setModalError("Por favor ingresa la información requerida en los campos obligatorios.");
      setErrorField(primaryKey);
      showAppToast({
        title: "CAMPO REQUERIDO",
        message: "Por favor ingresa la información requerida en los campos.",
        moduleLabel: "BASE DE DATOS",
        type: "error",
      });
      return;
    }

    setIsSaving(true);
    
    try {
      const savedName = primaryValue.toUpperCase();

      // Prepare clean payload
      const cleanPayload: Record<string, any> = {};
      fields.forEach((f) => {
        const val = (formData[f.key] || "").toString().trim();
        cleanPayload[f.key] = f.key === "telefono" ? val : val.toUpperCase();
      });

      // Validation for blank fields - mandatory fields except optional metadata
      const optionalFieldKeys = new Set(["observacion", "clave"]);
      const missingLabels: string[] = [];
      fields.forEach(f => {
        if (!optionalFieldKeys.has(f.key) && !cleanPayload[f.key]) {
          missingLabels.push(f.label);
        }
      });

      if (missingLabels.length > 0) {
        setModalError(`Los siguientes campos son obligatorios y no pueden estar en blanco: ${missingLabels.join(", ")}`);
        const firstMissing = fields.find(f => !cleanPayload[f.key]);
        if (firstMissing) setErrorField(firstMissing.key);
        showAppToast({
          title: "CAMPOS REQUERIDOS",
          message: "Debe completar todos los campos obligatorios.",
          detail: missingLabels.join(", "),
          moduleLabel: "BASE DE DATOS",
          type: "error",
        });
        setIsSaving(false);
        return;
      }

      if (cleanPayload.cedula === "V-" || cleanPayload.cedula === "E-") {
        setModalError("Por favor ingrese un número de cédula válido.");
        setErrorField("cedula");
        showAppToast({
          title: "CÉDULA INVÁLIDA",
          message: "Por favor ingrese un número de cédula válido.",
          moduleLabel: "BASE DE DATOS",
          type: "error",
        });
        setIsSaving(false);
        return;
      }

      if (allowPhotoUpload) {
        cleanPayload.fotoUrl = photoPreview || "";
      }

      // Validation for Departamento if it exists in payload (e.g. adding a Colaborador)
      if (cleanPayload.departamento && (title.toLowerCase().includes("colaborador") || collectionName === "dir_colaboradores")) {
        const deptoExists = departamentos.some(d => d.nombre.toUpperCase() === cleanPayload.departamento.toUpperCase());
        if (!deptoExists) {
          setModalError(`El departamento "${cleanPayload.departamento}" no existe en la base de datos de Departamentos. Únicamente puede ingresar departamentos autorizados.`);
          setErrorField("departamento");
          showAppToast({
            title: "DEPARTAMENTO NO AUTORIZADO",
            message: `El departamento "${cleanPayload.departamento}" no existe en la Base de Datos.`,
            detail: "Debe registrar primero el departamento en la Base de Datos correspondiente.",
            moduleLabel: "BASE DE DATOS",
            type: "error",
          });
          setIsSaving(false);
          return;
        }
      }

      // Validation for Contratistas Empresas if it exists in payload
      if (cleanPayload.empresa && (collectionName === "dir_contratistas" || title.toLowerCase().includes("contratista"))) {
        const empresaExists = contratistasEmpresas.some(d => d.nombre.toUpperCase() === cleanPayload.empresa.toUpperCase());
        if (!empresaExists) {
          setModalError(`La empresa "${cleanPayload.empresa}" no existe en la base de datos de Empresas de Contratistas. Únicamente puede ingresar empresas autorizadas.`);
          setErrorField("empresa");
          showAppToast({
            title: "EMPRESA NO AUTORIZADA",
            message: `La empresa "${cleanPayload.empresa}" no existe en la Base de Datos.`,
            detail: "Debe registrar primero la empresa en la Base de Datos correspondiente.",
            moduleLabel: "BASE DE DATOS",
            type: "error",
          });
          setIsSaving(false);
          return;
        }
      }

      // Validation for Extras Dependencias if it exists in payload
      if (cleanPayload.dependencia && (collectionName === "dir_extras" || title.toLowerCase().includes("extra"))) {
        const deptoExists = extrasDependencias.some(d => d.nombre.toUpperCase() === cleanPayload.dependencia.toUpperCase());
        if (!deptoExists) {
          setModalError(`La dependencia "${cleanPayload.dependencia}" no existe en la base de datos de Dependencias. Únicamente puede ingresar dependencias autorizadas.`);
          setErrorField("dependencia");
          showAppToast({
            title: "DEPENDENCIA NO AUTORIZADA",
            message: `La dependencia "${cleanPayload.dependencia}" no existe en la Base de Datos.`,
            detail: "Debe registrar primero la dependencia en la Base de Datos correspondiente.",
            moduleLabel: "BASE DE DATOS",
            type: "error",
          });
          setIsSaving(false);
          return;
        }
      }

      // Validation for Descripciones
      if (title.toLowerCase().includes("descripciones") && cleanPayload.texto) {
        if (!editingId) {
          const alreadyExists = items.some(it => it.texto?.toString().toUpperCase() === cleanPayload.texto.toUpperCase());
          if (alreadyExists) {
            setModalError("Esta descripción ya existe en la base de datos.");
            setErrorField("texto");
            showAppToast({
              title: "DESCRIPCIÓN DUPLICADA",
              message: "Esta descripción ya existe en la Base de Datos.",
              moduleLabel: "BASE DE DATOS",
              type: "error",
            });
            setIsSaving(false);
            return;
          }
        }
      }

      // Reset UI fields immediately
      const currentEditingId = editingId;
      setFormData({});
      setPhotoPreview("");
      setEditingId(null);
      if (fileInputRef.current) fileInputRef.current.value = "";

      const saveAction = currentEditingId && onUpdateItem
        ? onUpdateItem(currentEditingId, cleanPayload)
        : onAddItem(cleanPayload);

      // Race with a 900ms timeout so the button automatically restores and never hangs waiting for network
      try {
        await Promise.race([
          saveAction,
          new Promise((resolve) => setTimeout(resolve, 900)),
        ]);
      } catch (saveErr) {
        console.warn("Save operation error:", saveErr);
      }

      if (currentEditingId) {
        setSuccessToast(`¡Registro de "${savedName}" actualizado con éxito!`);
      } else {
        setSuccessToast(`¡"${savedName}" agregado exitosamente a la Base de Datos!`);
      }

      setRecentlySavedName(savedName);
      setSearchTerm("");

      if (tableContainerRef.current) {
        tableContainerRef.current.scrollTop = 0;
      }
    } catch (err: any) {
      console.error("Error al guardar registro:", err);
      setModalError("Error al procesar la información: " + (err.message || "Error desconocido"));
      showAppToast({
        title: "ERROR AL GUARDAR",
        message: "Error al procesar la información",
        detail: err.message || "Error desconocido",
        moduleLabel: "BASE DE DATOS",
        type: "error",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const filtered = items.filter((it) => {
    const text = Object.values(it).join(" ").toLowerCase();
    const searchLower = searchTerm.toLowerCase().trim();
    if (text.includes(searchLower)) return true;
    const cleanSearch = searchLower.replace(/[.\-]/g, "");
    if (cleanSearch && text.replace(/[.\-]/g, "").includes(cleanSearch)) return true;
    return false;
  });

  const optionalFormKeys = new Set(["observacion", "clave"]);
  const isFormComplete = fields.length > 0 && fields.every((f) => {
    if (optionalFormKeys.has(f.key)) return true;
    const rawVal = (formData[f.key] || "").toString().trim();
    if (f.key === "cedula") {
      const { number } = parseCedula(rawVal);
      return number.trim().length > 0;
    }
    return rawVal.length > 0;
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in">
      <div
        id="modal-directory-base"
        className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-black"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-gray-100">
          <div>
            <h2 className="text-base font-bold text-black uppercase tracking-wide flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-500 stroke-[2.5]" />
              <span>BASE DE DATOS - {title.toUpperCase()}</span>
            </h2>
            <p className="text-xs text-gray-900">
              {collectionName === "dir_colaboradores" 
                ? "Registra y gestiona el personal, fotografías y datos."
                : collectionName === "dir_contratistas"
                ? "Registra y gestiona las empresas de contratistas autorizadas."
                : collectionName === "dir_extras"
                ? "Registra y gestiona las dependencias para personal extra."
                : collectionName === "dir_virdcard"
                ? "Gestiona los códigos y departamentos de tarjetas Vird Card."
                : collectionName === "dir_radios"
                ? "Registra y gestiona los radios y sus departamentos asociados."
                : collectionName === "dir_candados"
                ? "Gestiona los candados y sus departamentos asociados."
                : `Registra y gestiona los registros de ${title.toLowerCase()}.`}
            </p>
          </div>
        </div>

        {/* Success Alert Banner */}
        {successToast && (
          <div className="bg-emerald-100 border-b border-emerald-300 px-6 py-2.5 flex items-center justify-between animate-in fade-in slide-in-from-top-1">
            <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successToast}</span>
            </div>
          </div>
        )}

        {/* Error Alert Banner */}
        {modalError && (
          <div className="bg-red-50 border-b border-red-300 px-6 py-3 flex items-start justify-between gap-3 animate-in fade-in slide-in-from-top-1 text-red-900">
            <div className="flex items-start gap-2.5 text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{modalError}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setErrorField(null);
              }}
              className="text-red-700 hover:text-red-900 cursor-pointer p-0.5 shrink-0"
              title="Cerrar alerta"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Add / Edit form */}
          <form
            onSubmit={handleSubmit}
            className="p-4 bg-gray-100 border border-gray-300 rounded-xl space-y-4 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-black uppercase tracking-wider flex items-center gap-2">
                {editingId ? (
                  <>
                    <Edit2 className="w-3.5 h-3.5 text-blue-500" />
                    <span>Modificar Registro en Base de Datos</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Agregar Nuevo Registro a la Base de Datos</span>
                  </>
                )}
              </h3>
              <div className="flex items-center gap-2">
                {!editingId && (Object.values(formData).some((v) => typeof v === "string" && v.trim().length > 0) || photoPreview || modalError) && (
                  <button
                    type="button"
                    onClick={handleResetForm}
                    className="text-xs text-gray-900 hover:text-black flex items-center gap-1 cursor-pointer bg-gray-100 hover:bg-gray-300 border border-gray-400 px-2.5 py-1 rounded-lg transition-colors font-medium"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Limpiar campos</span>
                  </button>
                )}
              </div>
            </div>

            {/* In-form Error Banner */}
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

            <div className="flex flex-col md:flex-row gap-4 items-start">
              {/* Photo Upload Section for Collaborators */}
              {allowPhotoUpload && (
                <div className="flex flex-col items-center gap-2 shrink-0">
                  <span className="text-[11px] font-semibold text-black">Fotografía</span>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`w-28 h-28 rounded-xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all relative overflow-hidden group ${
                      isDragging
                        ? "border-blue-500 bg-gray-100lue-100"
                        : photoPreview
                        ? "border-blue-500/70 bg-gray-300"
                        : "border-gray-400 hover:border-gray-500 bg-gray-300"
                    }`}
                  >
                    {photoPreview ? (
                      <>
                        <img
                          src={photoPreview}
                          alt="Foto colaborador"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover rounded-lg"
                        />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity text-white text-[10px] font-semibold">
                          <Camera className="w-4 h-4 mb-1" />
                          <span>Cambiar</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center text-center p-2 text-gray-900 group-hover:text-black">
                        <Upload className="w-6 h-6 mb-1 text-black group-hover:text-blue-500 transition-colors" />
                        <span className="text-[10px] font-medium leading-tight text-gray-900">Subir Foto</span>
                        <span className="text-[8.5px] text-gray-900 mt-0.5">JPG, PNG</span>
                      </div>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {photoPreview && (
                    <div className="flex flex-col gap-1 w-full">
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="text-[10px] text-red-500 hover:text-red-600 flex items-center justify-center gap-1 cursor-pointer font-medium"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Quitar foto</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Text Fields */}
              <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {fields.map((f, index) => {
                  if (f.key === "cedula") {
                    const { prefix, number } = parseCedula(formData[f.key] || "");
                    const isErr = errorField === f.key;
                    return (
                      <div key={f.key}>
                        <label className="text-xs md:text-sm font-bold text-black block mb-1">
                          {f.label}
                        </label>
                        <div className={`flex rounded-lg overflow-hidden border ${isErr ? "border-red-500 ring-2 ring-red-400/40" : "border-gray-400 focus-within:border-gray-500 focus-within:ring-1 focus-within:ring-gray-500"} bg-gray-300`}>
                          <select
                            value={prefix}
                            onChange={(e) => {
                              const newPrefix = e.target.value as "V-" | "E-";
                              if (isErr) {
                                setErrorField(null);
                                setModalError(null);
                              }
                              setFormData((prev) => ({
                                ...prev,
                                [f.key]: number ? `${newPrefix}${number}` : newPrefix,
                              }));
                            }}
                            className="bg-gray-400/70 hover:bg-gray-400 text-slate-800 font-semibold text-xs px-2.5 py-2 border-r border-gray-400 focus:outline-none cursor-pointer select-none"
                            title="Seleccione V- o E-"
                          >
                            <option value="V-">V-</option>
                            <option value="E-">E-</option>
                          </select>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={number}
                            onChange={(e) => {
                              if (isErr) {
                                setErrorField(null);
                                setModalError(null);
                              }
                              const formattedNum = formatCedulaNumber(e.target.value);
                              setFormData((prev) => ({
                                ...prev,
                                [f.key]: formattedNum ? `${prefix}${formattedNum}` : prefix,
                              }));
                            }}
                            placeholder="0.000.000"
                            className="flex-1 bg-transparent px-3 py-2 text-xs md:text-sm text-slate-800 font-semibold font-mono focus:outline-none placeholder-slate-500"
                          />
                        </div>
                      </div>
                    );
                  }

                  if (f.key === "telefono") {
                    const isErr = errorField === f.key;
                    return (
                      <div key={f.key}>
                        <label className="text-xs md:text-sm font-bold text-black block mb-1">
                          {f.label}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData[f.key] || ""}
                          onChange={(e) => {
                            if (isErr) {
                              setErrorField(null);
                              setModalError(null);
                            }
                            const formatted = formatTelefonoInput(e.target.value);
                            setFormData((prev) => ({ ...prev, [f.key]: formatted }));
                          }}
                          placeholder="0000-0000000"
                          maxLength={12}
                          className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold font-mono focus:outline-none placeholder-slate-500 ${isErr ? "border-red-500 ring-2 ring-red-400/40" : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"}`}
                        />
                      </div>
                    );
                  }

                  if (f.key === "fechaIngreso" || f.key.toLowerCase().includes("fecha")) {
                    const isErr = errorField === f.key;
                    return (
                      <div key={f.key}>
                        <label className="text-xs md:text-sm font-bold text-black block mb-1">
                          {f.label}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          spellCheck={false}
                          value={formData[f.key] || ""}
                          onChange={(e) => {
                            if (isErr) {
                              setErrorField(null);
                              setModalError(null);
                            }
                            const formatted = formatFechaSeparators(e.target.value);
                            setFormData((prev) => ({ ...prev, [f.key]: formatted }));
                          }}
                          placeholder="dd/mm/aaaa"
                          maxLength={10}
                          className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold font-mono focus:outline-none placeholder-slate-500 ${isErr ? "border-red-500 ring-2 ring-red-400/40" : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"}`}
                        />
                      </div>
                    );
                  }

                  if (isColaboradores && f.key === "departamento") {
                    const deptoVal = formData[f.key] || "";
                    const isErr = errorField === f.key;
                    return (
                      <div key={f.key}>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs md:text-sm font-bold text-black block">
                            {f.label}
                          </label>
                          {deptoVal && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isErr) {
                                  setErrorField(null);
                                  setModalError(null);
                                }
                                setFormData((prev) => ({ ...prev, [f.key]: "" }));
                              }}
                              className="px-2.5 py-1 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                              title="Borrar departamento seleccionado"
                            >
                              <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                              <span>Borrar</span>
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <input
                              type="text"
                              spellCheck={false}
                              required={index === 0}
                              list="directory-deptos-list"
                              value={deptoVal}
                              onChange={(e) => {
                                if (isErr) {
                                  setErrorField(null);
                                  setModalError(null);
                                }
                                setFormData((prev) => ({
                                  ...prev,
                                  [f.key]: e.target.value.toUpperCase(),
                                }));
                              }}
                              placeholder={f.placeholder}
                              className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold uppercase focus:outline-none placeholder-slate-500 ${isErr ? "border-red-500 ring-2 ring-red-400/40" : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"}`}
                            />
                            <datalist id="directory-deptos-list">
                              {departamentos.map((item) => (
                                <option key={item.id} value={item.nombre} />
                              ))}
                            </datalist>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsDeptoDbPinModalOpen(true)}
                            className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-yellow-300 border border-gray-400/40 rounded-lg shadow-xs cursor-pointer transition-colors flex items-center justify-center shrink-0"
                            title="Base de Datos - Departamentos"
                          >
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  if (collectionName === "dir_contratistas" && f.key === "empresa") {
                    const empresaVal = formData[f.key] || "";
                    const isErr = errorField === f.key;
                    return (
                      <div key={f.key}>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs md:text-sm font-bold text-black block">
                            {f.label}
                          </label>
                          {empresaVal && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isErr) {
                                  setErrorField(null);
                                  setModalError(null);
                                }
                                setFormData((prev) => ({ ...prev, [f.key]: "" }));
                              }}
                              className="px-2.5 py-1 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                              title="Borrar empresa seleccionada"
                            >
                              <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                              <span>Borrar</span>
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <input
                              type="text"
                              spellCheck={false}
                              required={index === 0}
                              list="directory-empresas-list"
                              value={empresaVal}
                              onChange={(e) => {
                                if (isErr) {
                                  setErrorField(null);
                                  setModalError(null);
                                }
                                setFormData((prev) => ({
                                  ...prev,
                                  [f.key]: e.target.value.toUpperCase(),
                                }));
                              }}
                              placeholder={f.placeholder}
                              className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold uppercase focus:outline-none placeholder-slate-500 ${isErr ? "border-red-500 ring-2 ring-red-400/40" : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"}`}
                            />
                            <datalist id="directory-empresas-list">
                              {contratistasEmpresas.map((item) => (
                                <option key={item.id} value={item.nombre} />
                              ))}
                            </datalist>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsContEmpresaDbPinModalOpen(true)}
                            className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-yellow-300 border border-gray-400/40 rounded-lg shadow-xs cursor-pointer transition-colors flex items-center justify-center shrink-0"
                            title="Base de Datos - Empresas"
                          >
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  if (collectionName === "dir_extras" && f.key === "dependencia") {
                    const deptoVal = formData[f.key] || "";
                    const isErr = errorField === f.key;
                    return (
                      <div key={f.key}>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs md:text-sm font-bold text-black block">
                            {f.label}
                          </label>
                          {deptoVal && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isErr) {
                                  setErrorField(null);
                                  setModalError(null);
                                }
                                setFormData((prev) => ({ ...prev, [f.key]: "" }));
                              }}
                              className="px-2.5 py-1 bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                              title="Borrar dependencia seleccionada"
                            >
                              <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                              <span>Borrar</span>
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <input
                              type="text"
                              spellCheck={false}
                              required={index === 0}
                              list="directory-extras-deptos-list"
                              value={deptoVal}
                              onChange={(e) => {
                                if (isErr) {
                                  setErrorField(null);
                                  setModalError(null);
                                }
                                setFormData((prev) => ({
                                  ...prev,
                                  [f.key]: e.target.value.toUpperCase(),
                                }));
                              }}
                              placeholder={f.placeholder}
                              className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold uppercase focus:outline-none placeholder-slate-500 ${isErr ? "border-red-500 ring-2 ring-red-400/40" : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"}`}
                            />
                            <datalist id="directory-extras-deptos-list">
                              {extrasDependencias.map((item) => (
                                <option key={item.id} value={item.nombre} />
                              ))}
                            </datalist>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsExtraDeptoDbPinModalOpen(true)}
                            className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-yellow-300 border border-gray-400/40 rounded-lg shadow-xs cursor-pointer transition-colors flex items-center justify-center shrink-0"
                            title="Base de Datos - Dependencias"
                          >
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  const isErr = errorField === f.key;
                  return (
                    <div key={f.key}>
                      <label className="text-xs md:text-sm font-bold text-black block mb-1">
                        {f.label}
                      </label>
                      <input
                        type="text"
                        spellCheck={false}
                        required={index === 0}
                        value={formData[f.key] || ""}
                        onChange={(e) => {
                          if (isErr) {
                            setErrorField(null);
                            setModalError(null);
                          }
                          setFormData((prev) => ({
                            ...prev,
                            [f.key]: e.target.value.toUpperCase(),
                          }));
                        }}
                        placeholder={f.placeholder}
                        className={`w-full bg-gray-300 border rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold uppercase focus:outline-none placeholder-slate-500 ${isErr ? "border-red-500 ring-2 ring-red-400/40" : "border-gray-400 focus:border-gray-500 focus:ring-1 focus:ring-gray-500"}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-200">
              {editingId && (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] font-bold text-xs cursor-pointer transition-all shadow-sm"
                >
                  <X className="w-4 h-4 text-red-500 stroke-[2.5]" />
                  <span>Cancelar</span>
                </button>
              )}
              <button
                type="submit"
                disabled={isSaving || !isFormComplete}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1c1d22] hover:bg-[#252830] border border-[#2b2d35] text-white font-bold text-xs cursor-pointer transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
              >
                <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                <span>{isSaving ? "Guardando..." : "Guardar"}</span>
              </button>

              {!editingId && (
                <button
                  type="button"
                  onClick={() => setIsDownloadModalOpen(true)}
                  disabled={items.length === 0}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border bg-[#1c1d22] hover:bg-[#252830] text-white border-[#2b2d35] cursor-pointer shadow-sm disabled:opacity-40 disabled:pointer-events-none transition-all"
                  title={items.length === 0 ? "No hay datos para descargar" : "Descargar Base de Datos (.xlsx)"}
                >
                  <Download className="w-3.5 h-3.5 text-orange-500 stroke-[2.5]" />
                  <span>Descargar Datos</span>
                </button>
              )}
            </div>
          </form>

          {/* List existing: Registros Guardados */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-black uppercase">
                  REGISTROS GUARDADOS ({items.length})
                </span>
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar en la base de datos..."
                className="bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-1.5 text-xs text-slate-800 font-semibold w-full sm:w-72 focus:outline-none focus:border-gray-500 focus:ring-1 focus:ring-gray-500 placeholder-slate-500"
              />
            </div>

            <div
              ref={tableContainerRef}
              className="border border-gray-300 rounded-xl overflow-hidden max-h-72 overflow-y-auto bg-gray-200"
            >
              <table className="w-full text-left text-xs text-black">
                <thead className="bg-gray-300 text-black uppercase text-[11px] font-semibold tracking-wider sticky top-0 border-b border-gray-300">
                  <tr>
                    {allowPhotoUpload && (
                      <th className="px-3 py-2.5 w-14 text-center">Foto</th>
                    )}
                    {displayTableFields.map((f) => (
                      <th key={f.key} className="px-3 py-2.5">
                        {f.label}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-center">QR</th>
                    <th className="px-3 py-2.5 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={displayTableFields.length + (allowPhotoUpload ? 3 : 2)}
                        className="px-4 py-8 text-center text-gray-900"
                      >
                        No hay registros en la base de datos.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((it) => {
                      const isRecentlySaved =
                        recentlySavedName &&
                        (it.nombre || "").toUpperCase() === recentlySavedName;

                      const displayPhoto =
                        it.fotoUrl ||
                        (it.nombre
                          ? personPhotoMap?.get(normalizeSearchText(it.nombre).replace(/\s+/g, " "))
                          : undefined);

                      return (
                        <tr
                          key={it.id}
                          className={`transition-colors ${
                            isRecentlySaved
                              ? "bg-gray-100lue-50 hover:bg-gray-300lue-100"
                              : "hover:bg-gray-300"
                          }`}
                        >
                          {allowPhotoUpload && (
                            <td className="px-3 py-2 text-center">
                              {(() => {
                                return displayPhoto ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewModalImg({
                                        url: displayPhoto,
                                        title: it.nombre,
                                        type: "photo",
                                        subtitle: `Fotografía de ${title.replace(/^dir_/i, "").replace(/es$/i, "").replace(/s$/i, "") || "Registro"}`,
                                      })
                                    }
                                    className="relative group inline-block focus:outline-none cursor-pointer"
                                    title="Ver fotografía ampliada"
                                  >
                                    <img
                                      src={displayPhoto}
                                      alt={it.nombre}
                                      referrerPolicy="no-referrer"
                                      className="w-8 h-8 rounded-full object-cover border border-blue-300 group-hover:ring-2 group-hover:ring-blue-500 transition-all"
                                    />
                                    <div className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white">
                                      <ZoomIn className="w-3 h-3" />
                                    </div>
                                  </button>
                                ) : (
                                  <div className="w-8 h-8 rounded-full bg-gray-100 border border-gray-300 flex items-center justify-center text-black mx-auto">
                                    <User className="w-4 h-4" />
                                  </div>
                                );
                              })()}
                            </td>
                          )}
                          {displayTableFields.map((f) => (
                            <td key={f.key} className="px-3 py-2.5 font-medium text-black">
                              <span className="flex items-center gap-1.5">
                                {it[f.key] || "-"}
                                {f.key === "nombre" && isRecentlySaved && (
                                  <span className="text-[9px] bg-gray-100lue-600 text-black px-1.5 py-0.2 rounded font-bold uppercase animate-pulse">
                                    Nuevo
                                  </span>
                                )}
                              </span>
                            </td>
                          ))}
                          <td className="px-3 py-2.5 text-center">
                            <div className="flex justify-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewModalImg({
                                    url: `data:image/svg+xml;base64,${btoa(new XMLSerializer().serializeToString(document.querySelector(`#qr-${it.id}`)!))}`,
                                    title: `QR: ${it.nombre}`,
                                    type: "qr",
                                    subtitle: `Código QR de ${title.replace(/^dir_/i, "").replace(/es$/i, "").replace(/s$/i, "") || "Registro"}`,
                                  })
                                }
                                className="focus:outline-none cursor-pointer hover:ring-2 hover:ring-blue-500 rounded p-0.5 transition-all bg-gray-100 border border-gray-200"
                                title="Ver QR ampliado"
                              >
                                <QRCodeSVG 
                                  id={`qr-${it.id}`}
                                  value={it.id || "unknown"} 
                                  size={40} 
                                  level="M"
                                  bgColor="#ffffff"
                                  fgColor="#000000"
                                />
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {hasFicha && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewingColaborador(
                                      displayPhoto && !it.fotoUrl
                                        ? { ...it, fotoUrl: displayPhoto }
                                        : it
                                    )
                                  }
                                  className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                  title="Ficha informativa"
                                >
                                  <BookOpen className="w-4 h-4 text-white" />
                                </button>
                              )}
                              <button
                                onClick={() => handleEditClick(it)}
                                className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                title={allowPhotoUpload ? "Editar registro y foto" : "Editar registro"}
                              >
                                <Edit2 className="w-4 h-4 text-yellow-400" />
                              </button>
                              <button
                                onClick={() => {
                                  it.id && setDeleteModalId(it.id);
                                }}
                                className="p-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl transition-colors cursor-pointer shadow-2xs border border-[#2b2d35]"
                                title="Eliminar de la base de datos"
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
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-300 flex items-center justify-end bg-gray-100">
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white border-0 rounded-lg text-xs font-semibold cursor-pointer border border-gray-300 transition-colors"
          >
            <X className="w-3.5 h-3.5 text-red-500" />
            Cerrar
          </button>
        </div>
      </div>

      {/* Image Lightbox Modal */}
      {previewModalImg && (
        <div
          className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewModalImg(null)}
        >
          <div
            className="bg-gray-100 border border-gray-300 rounded-2xl p-5 max-w-sm w-full flex flex-col items-center shadow-2xl space-y-3 text-black"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full border-b border-gray-300 pb-2">
              <h4 className="text-xs font-bold text-black uppercase tracking-wide truncate">
                {previewModalImg.title}
              </h4>
            </div>
            <img
              src={previewModalImg.url}
              alt={previewModalImg.title}
              referrerPolicy="no-referrer"
              className={`w-64 h-64 rounded-xl border border-gray-300 shadow-md ${
                previewModalImg.type === "qr" ? "object-contain p-2 bg-white" : "object-cover"
              }`}
            />
            <p className="text-[11px] text-gray-900 text-center font-mono">
              {previewModalImg.subtitle ||
                (previewModalImg.type === "qr" ? "Código QR" : "Fotografía")}
            </p>
            <div className="w-full flex justify-end pt-2 border-t border-gray-300">
              <button
                type="button"
                onClick={() => setPreviewModalImg(null)}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 text-red-500 stroke-[2.5]" />
                <span>Cerrar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation PIN Modal */}
      <DeletePinModal
        isOpen={!!deleteModalId}
        onClose={() => setDeleteModalId(null)}
        onConfirm={() => {
          if (deleteModalId) {
            onDeleteItem(deleteModalId);
            setDeleteModalId(null);
          }
        }}
        title="Confirmar Eliminación"
        description="Para eliminar este registro de la base de datos, ingrese la clave. Esta acción no se puede deshacer."
        masterPin={config?.claveBorrarDatos || "VALQUIRIA"}
      />

      {/* Download Confirmation PIN Modal */}
      <DeletePinModal
        isOpen={isDownloadModalOpen}
        onClose={() => setIsDownloadModalOpen(false)}
        onConfirm={handleDownload}
        title="Confirmar Descarga"
        description={`Ingrese la clave de seguridad para descargar la base de datos de "${title}" en formato Excel.`}
        confirmText="Descargar"
        masterPin={config?.claveDescargarDatos || "VALQUIRIA"}
        validPins={[config?.claveDescargarDatos || "VALQUIRIA", config?.claveMaster || "VALQUIRIA"]}
      />

      {/* Sub-Modal: Base de Datos de Departamentos */}
      {showDeptoDbModal && (
        <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-black animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-gray-100">
              <div>
                <h2 className="text-base font-bold text-black uppercase tracking-wide flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-500 stroke-[2.5]" />
                  <span>BASE DE DATOS – DEPARTAMENTOS</span>
                </h2>
                <p className="text-xs text-gray-900">
                  Registra y gestiona los departamentos autorizados.
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">

            {/* Error Banner in Departamento Submodal */}
            {deptoSubError && (
              <div className="bg-red-50 border border-red-400 text-red-800 px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 text-xs font-semibold animate-in fade-in">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{deptoSubError}</div>
                <button
                  type="button"
                  onClick={() => setDeptoSubError(null)}
                  className="text-red-700 hover:text-red-900 cursor-pointer p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Add New Department Form */}
            <form onSubmit={handleAddDeptoItem} className="space-y-3 bg-gray-200 border border-gray-300 p-3.5 rounded-xl">
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Nuevo Departamento</label>
                <input
                  type="text"
                  required
                  value={newDeptoTexto}
                  onChange={(e) => {
                    setDeptoSubError(null);
                    setNewDeptoTexto(e.target.value.toUpperCase());
                  }}
                  placeholder="Ej: RECURSOS HUMANOS"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 uppercase placeholder-slate-500"
                />
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="submit"
                  disabled={!newDeptoTexto.trim()}
                  className="bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-2xs cursor-pointer transition-colors w-full sm:w-auto justify-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                  <span>Guardar</span>
                </button>
              </div>
            </form>

            {/* Stored Departments List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-black uppercase">Departamentos Almacenados</h4>
                <span className="text-[11px] text-gray-500 font-semibold">{filteredDeptoDbItems.length} registros</span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-500" />
                <input
                  type="text"
                  value={searchDeptoTerm}
                  onChange={(e) => setSearchDeptoTerm(e.target.value)}
                  placeholder="Buscar departamento..."
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg pl-9 pr-3.5 py-1.5 text-xs text-black focus:outline-none focus:border-gray-500 placeholder-gray-500"
                />
              </div>

              <div className="max-h-56 overflow-y-auto bg-gray-200 border border-gray-300 rounded-xl divide-y divide-gray-300">
                {filteredDeptoDbItems.length === 0 ? (
                  <div className="p-4 text-center text-xs text-gray-600">No se encontraron departamentos almacenados.</div>
                ) : (
                  filteredDeptoDbItems.map((item) => (
                    <div key={item.id} className="p-2.5 flex items-center justify-between hover:bg-gray-300 transition-colors">
                      <div className="text-xs font-bold uppercase text-black">{item.nombre}</div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDeptoItem(item.id)}
                        className="p-1.5 bg-[#1c1d22] hover:bg-rose-900 text-red-400 rounded-lg transition-colors cursor-pointer border border-gray-400/40"
                        title="Eliminar departamento"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-300">
              <button
                type="button"
                onClick={() => setShowDeptoDbModal(false)}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 text-red-500" />
                Cerrar
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Database Department Access PIN Modal */}
      <AccessPinModal
        isOpen={isDeptoDbPinModalOpen}
        onClose={() => setIsDeptoDbPinModalOpen(false)}
        onSuccess={() => setShowDeptoDbModal(true)}
        title="Acceso a Base de Datos – Departamentos"
        description="Ingrese la clave de acceso para gestionar la base de datos de departamentos."
        validPins={[config?.claveBaseDatos || "VALQUIRIA"]}
      />

      {/* Sub-Modal: Base de Datos de Empresas (Contratistas) */}
      {showContEmpresaDbModal && (
        <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-black animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-gray-100">
              <div>
                <h2 className="text-base font-bold text-black uppercase tracking-wide flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-500 stroke-[2.5]" />
                  <span>BASE DE DATOS – EMPRESAS</span>
                </h2>
                <p className="text-xs text-gray-900">
                  Registra y gestiona las empresas de contratistas autorizadas.
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">

            {/* Error Banner in Empresa Submodal */}
            {contEmpresaSubError && (
              <div className="bg-red-50 border border-red-400 text-red-800 px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 text-xs font-semibold animate-in fade-in">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{contEmpresaSubError}</div>
                <button
                  type="button"
                  onClick={() => setContEmpresaSubError(null)}
                  className="text-red-700 hover:text-red-900 cursor-pointer p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Add New Empresa Form */}
            <form onSubmit={handleAddContEmpresaItem} className="space-y-3 bg-gray-200 border border-gray-300 p-3.5 rounded-xl">
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Nueva Empresa</label>
                <input
                  type="text"
                  required
                  value={newContEmpresaTexto}
                  onChange={(e) => {
                    setContEmpresaSubError(null);
                    setNewContEmpresaTexto(e.target.value.toUpperCase());
                  }}
                  placeholder="Ej: ELECTRICOS DEL CENTRO C.A."
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 uppercase placeholder-slate-500"
                />
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="submit"
                  disabled={!newContEmpresaTexto.trim()}
                  className="bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-2xs cursor-pointer transition-colors w-full sm:w-auto justify-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                  <span>Guardar</span>
                </button>
              </div>
            </form>

            {/* Stored Empresas List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-black uppercase">Empresas Almacenadas</h4>
                <span className="text-[11px] text-gray-500 font-semibold">{filteredContEmpresaDbItems.length} registros</span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-500" />
                <input
                  type="text"
                  value={searchContEmpresaTerm}
                  onChange={(e) => setSearchContEmpresaTerm(e.target.value)}
                  placeholder="Buscar empresa..."
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg pl-9 pr-3.5 py-1.5 text-xs text-black focus:outline-none focus:border-gray-500 placeholder-gray-500"
                />
              </div>

              <div className="max-h-56 overflow-y-auto bg-gray-200 border border-gray-300 rounded-xl divide-y divide-gray-300">
                {filteredContEmpresaDbItems.length === 0 ? (
                  <div className="p-4 text-center text-xs text-gray-600">No se encontraron empresas almacenadas.</div>
                ) : (
                  filteredContEmpresaDbItems.map((item) => (
                    <div key={item.id} className="p-2.5 flex items-center justify-between hover:bg-gray-300 transition-colors">
                      <div className="text-xs font-bold uppercase text-black">{item.nombre}</div>
                      <button
                        type="button"
                        onClick={() => handleDeleteContEmpresaItem(item.id)}
                        className="p-1.5 bg-[#1c1d22] hover:bg-rose-900 text-red-400 rounded-lg transition-colors cursor-pointer border border-gray-400/40"
                        title="Eliminar empresa"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-300">
              <button
                type="button"
                onClick={() => setShowContEmpresaDbModal(false)}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 text-red-500" />
                Cerrar
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Database Empresas Access PIN Modal */}
      <AccessPinModal
        isOpen={isContEmpresaDbPinModalOpen}
        onClose={() => setIsContEmpresaDbPinModalOpen(false)}
        onSuccess={() => setShowContEmpresaDbModal(true)}
        title="Acceso a Base de Datos – Empresas"
        description="Ingrese la clave de acceso para gestionar la base de datos de empresas."
        validPins={[config?.claveBaseDatos || "VALQUIRIA"]}
      />

      {/* Sub-Modal: Base de Datos de Dependencias (Extras) */}
      {showExtraDeptoDbModal && (
        <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-gray-100 border border-gray-300 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-black animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-gray-300 flex items-center justify-between bg-gray-100">
              <div>
                <h2 className="text-base font-bold text-black uppercase tracking-wide flex items-center gap-2">
                  <Database className="w-4 h-4 text-blue-500 stroke-[2.5]" />
                  <span>BASE DE DATOS – DEPENDENCIAS</span>
                </h2>
                <p className="text-xs text-gray-900">
                  Registra y gestiona las dependencias para el personal extra.
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">

            {/* Error Banner in Dependencia Submodal */}
            {extraDeptoSubError && (
              <div className="bg-red-50 border border-red-400 text-red-800 px-3.5 py-2.5 rounded-xl flex items-start gap-2.5 text-xs font-semibold animate-in fade-in">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">{extraDeptoSubError}</div>
                <button
                  type="button"
                  onClick={() => setExtraDeptoSubError(null)}
                  className="text-red-700 hover:text-red-900 cursor-pointer p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Add New Dependencia Form */}
            <form onSubmit={handleAddExtraDeptoItem} className="space-y-3 bg-gray-200 border border-gray-300 p-3.5 rounded-xl">
              <div>
                <label className="text-xs md:text-sm font-bold text-black block mb-1">Nueva Dependencia</label>
                <input
                  type="text"
                  required
                  value={newExtraDeptoTexto}
                  onChange={(e) => {
                    setExtraDeptoSubError(null);
                    setNewExtraDeptoTexto(e.target.value.toUpperCase());
                  }}
                  placeholder="Ej: PLANTA ALIMENTOS"
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg px-3.5 py-2 text-xs md:text-sm text-slate-800 font-semibold focus:outline-none focus:border-gray-500 uppercase placeholder-slate-500"
                />
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="submit"
                  disabled={!newExtraDeptoTexto.trim()}
                  className="bg-[#1c1d22] hover:bg-[#252830] text-white border border-[#2b2d35] px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-2xs cursor-pointer transition-colors w-full sm:w-auto justify-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Check className="w-4 h-4 text-green-500 stroke-[2.5]" />
                  <span>Guardar</span>
                </button>
              </div>
            </form>

            {/* Stored Dependencias List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-black uppercase">Dependencias Almacenadas</h4>
                <span className="text-[11px] text-gray-500 font-semibold">{filteredExtraDeptoDbItems.length} registros</span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-500" />
                <input
                  type="text"
                  value={searchExtraDeptoTerm}
                  onChange={(e) => setSearchExtraDeptoTerm(e.target.value)}
                  placeholder="Buscar dependencia..."
                  className="w-full bg-gray-300 border border-gray-400 rounded-lg pl-9 pr-3.5 py-1.5 text-xs text-black focus:outline-none focus:border-gray-500 placeholder-gray-500"
                />
              </div>

              <div className="max-h-56 overflow-y-auto bg-gray-200 border border-gray-300 rounded-xl divide-y divide-gray-300">
                {filteredExtraDeptoDbItems.length === 0 ? (
                  <div className="p-4 text-center text-xs text-gray-600">No se encontraron dependencias almacenadas.</div>
                ) : (
                  filteredExtraDeptoDbItems.map((item) => (
                    <div key={item.id} className="p-2.5 flex items-center justify-between hover:bg-gray-300 transition-colors">
                      <div className="text-xs font-bold uppercase text-black">{item.nombre}</div>
                      <button
                        type="button"
                        onClick={() => handleDeleteExtraDeptoItem(item.id)}
                        className="p-1.5 bg-[#1c1d22] hover:bg-rose-900 text-red-400 rounded-lg transition-colors cursor-pointer border border-gray-400/40"
                        title="Eliminar dependencia"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-300">
              <button
                type="button"
                onClick={() => setShowExtraDeptoDbModal(false)}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#1c1d22] hover:bg-[#252830] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 text-red-500" />
                Cerrar
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Database Dependencias Access PIN Modal */}
      <AccessPinModal
        isOpen={isExtraDeptoDbPinModalOpen}
        onClose={() => setIsExtraDeptoDbPinModalOpen(false)}
        onSuccess={() => setShowExtraDeptoDbModal(true)}
        title="Acceso a Base de Datos – Dependencias"
        description="Ingrese la clave de acceso para gestionar la base de datos de dependencias."
        validPins={[config?.claveBaseDatos || "VALQUIRIA"]}
      />

      {/* Ficha Informativa */}
      <ColaboradorFichaModal
        isOpen={!!viewingColaborador}
        onClose={() => setViewingColaborador(null)}
        colaborador={viewingColaborador}
        category={fichaCategory}
      />
    </div>
  );
};
