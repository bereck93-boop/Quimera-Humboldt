export type ModuleType =
  | 'scanner'
  | 'colaboradores'
  | 'contratistas'
  | 'extras'
  | 'toyota'
  | 'vird_card'
  | 'planta_electrica'
  | 'gestion_materiales'
  | 'gasolina'
  | 'gasoil'
  | 'recorridos'
  | 'habitaciones'
  | 'radios'
  | 'candados'
  | 'residual'
  | 'master';

export interface BaseRecord {
  id?: string;
  createdAt?: string | any;
  timestamp?: number;
  isDeleted?: boolean;
  deletedAt?: string;
  [key: string]: any;
}

export interface ColaboradorRecord extends BaseRecord {
  nombreApellido: string;
  cargo: string;
  departamento: string;
  telefono?: string;
  fechaIngreso?: string;
  fechaHora: string;
  fechaHoraIngreso?: string;
  fechaHoraEgreso?: string;
  estatus: 'Pernocta' | 'Activo' | 'Egresado';
  subEstatus?: string;
  cedula?: string;
  fotoUrl?: string;
  evidenciaFotoUrl?: string;
  evidenciaDocumentoUrl?: string;
  evidenciaEgresoFotoUrl?: string;
  evidenciaEgresoDocumentoUrl?: string;
  tipoRegistro?: 'ingreso' | 'egreso';
}

export interface ContratistaRecord extends BaseRecord {
  nombreApellido: string;
  cedula: string;
  empresa: string;
  observacion: string;
  fechaHora: string;
  fechaHoraIngreso?: string;
  fechaHoraEgreso?: string;
  estatus: 'Pernocta' | 'Activo' | 'Egresado';
  fotoUrl?: string;
  evidenciaFotoUrl?: string;
  evidenciaDocumentoUrl?: string;
  evidenciaEgresoFotoUrl?: string;
  evidenciaEgresoDocumentoUrl?: string;
  tipoRegistro?: 'ingreso' | 'egreso';
}

export interface ExtraRecord extends BaseRecord {
  nombreApellido: string;
  cedula: string;
  dependencia: string;
  observacion: string;
  fechaHora: string;
  fechaHoraIngreso?: string;
  fechaHoraEgreso?: string;
  estatus: 'Pernocta' | 'Activo' | 'Egresado';
  fotoUrl?: string;
  evidenciaFotoUrl?: string;
  evidenciaDocumentoUrl?: string;
  evidenciaEgresoFotoUrl?: string;
  evidenciaEgresoDocumentoUrl?: string;
  tipoRegistro?: 'ingreso' | 'egreso';
}

export interface ToyotaRecord extends BaseRecord {
  fechaHora: string;
  fecha?: string;
  hora?: string;
  conductor: string;
  sentido: 'Subida' | 'Bajada' | 'Traslado General';
  ticket: string;
  pax: number;
  personas?: string[];
  persona1?: string;
  persona2?: string;
  persona3?: string;
  persona4?: string;
  persona5?: string;
  persona6?: string;
  persona7?: string;
  persona8?: string;
  persona9?: string;
  persona10?: string;
  persona11?: string;
  persona12?: string;
  observacion?: string;
}

export interface VirdCardRecord extends BaseRecord {
  responsableEntrega: string;
  codigo: string;
  nombreApellido: string;
  departamento: string;
  fechaHora: string;
  estatus: 'Entregado' | 'Recibido';
  fechaRecepcion?: string;
  responsableRecepcion?: string;
}

export interface PlantaElectricaRecord extends BaseRecord {
  fechaHora: string;
  tipo: 'Encendido de Planta Eléctrica' | 'Apagado de Planta Eléctrica' | 'Flickeo';
  respSeguridad: string;
  respIngenieria: string;
  observacion: string;
}

export interface GestionMaterialesRecord extends BaseRecord {
  fechaHora: string;
  conductor: string;
  vehiculo: string;
  descripcion: string;
  sentido: 'Ingreso' | 'Egreso';
  responsable?: string;
  observacion?: string;
  guiaPase?: string;
  fotoUrl?: string;
}

export interface RadioRecord extends BaseRecord {
  responsableEntrega: string;
  serialRadio: string;
  numeroRadio: string;
  nombreApellido: string;
  departamento: string;
  fechaHora: string;
  estatus: 'Entregado' | 'Recibido';
  fechaRecepcion?: string;
  responsableRecepcion?: string;
}

export interface CandadoRecord extends BaseRecord {
  responsableEntrega: string;
  numCandado: string;
  nombreApellido: string;
  departamento: string;
  fechaHora: string;
  estatus: 'Entregado' | 'Recibido';
  fechaRecepcion?: string;
  responsableRecepcion?: string;
}

export interface CombustibleRecord extends BaseRecord {
  tipoCombustible: 'Gasolina' | 'Gasoil';
  fecha: string;
  hora: string;
  fechaHora: string;
  tipoTransaccion:
    | 'Ingreso (Recarga)'
    | 'Egreso (Consumo)'
    | 'Préstamo'
    | 'Stock'
    | 'Ajuste de Stock'
    | 'Gasolina Contaminada (Pérdida)'
    | 'Egreso (Gasolina Contaminada)'
    | 'Gasoil Contaminado (Pérdida)'
    | 'Egreso (Gasoil Contaminado)';
  responsable: string;
  cantidad: number;
  conductor: string;
  departamento: string;
  reporta: string;
  observacion?: string;
}

export type RecorridoCategoria = 'TORRE' | 'SALONES' | 'AREAS COMUNES' | 'EXTERNO';

export interface RecorridoItemDetail {
  nombre: string;
  estado: 'SIN NOVEDAD' | 'NOVEDAD' | 'OBSERVACIÓN' | 'NOVEDAD Y OBSERVACIÓN' | string;
  observacion?: string;
  novedadTexto?: string;
  observacionTexto?: string;
  hasNovedad?: boolean;
  hasObservacion?: boolean;
  fotoUrl?: string;
}

export interface RecorridoRecord extends BaseRecord {
  categoria: RecorridoCategoria;
  responsable: string;
  fecha: string;
  hora: string;
  fechaHora: string;
  detalles: RecorridoItemDetail[];
  whatsappText?: string;
  startTime?: string;
  closeTime?: string;
  photos?: string[];
}

export interface HabitacionItemDetail {
  nombre: string;
  existencia?: 'SI' | 'NO';
  estado: 'SIN NOVEDAD' | 'NOVEDAD' | 'OBSERVACIÓN' | 'NOVEDAD Y OBSERVACIÓN' | string;
  observacion?: string;
  novedadTexto?: string;
  observacionTexto?: string;
  hasNovedad?: boolean;
  hasObservacion?: boolean;
  fotoUrl?: string;
  fotos?: string[];
}

export interface HabitacionRecord extends BaseRecord {
  habitacion: string;
  piso: number;
  responsable: string;
  responsableAmaDeLlaves?: string;
  fecha: string;
  hora: string;
  fechaHora: string;
  detalles: HabitacionItemDetail[];
  whatsappText?: string;
  startTime?: string;
  photos?: string[];
}

export interface MasterConfig {
  claveMaster: string;
  claveAccesoApp?: string;
  claveBorrarDatos: string;
  claveDescargarDatos: string;
  claveRecorridos?: string;
  claveEditar: string;
  claveBaseDatos: string;
  claveResidual: string;
  claveHistorial?: string;
  claveQrRecorridos?: string;
}

export interface AuditoriaRecord extends BaseRecord {
  fechaHora: string;
  accionRealizada: string;
  usuario?: string;
}

export interface DirectoryItem {
  id?: string;
  nombre: string;
  cedula?: string;
  cargo?: string;
  departamento?: string;
  telefono?: string;
  fechaIngreso?: string;
  empresa?: string;
  dependencia?: string;
  serialRadio?: string;
  numeroRadio?: string;
  numCandado?: string;
  codigo?: string;
  clave?: string;
  fotoUrl?: string;
  observacion?: string;
  timestamp?: number;
  createdAt?: number;
  updatedAt?: number;
  isDeleted?: boolean;
  deletedAt?: string;
}
