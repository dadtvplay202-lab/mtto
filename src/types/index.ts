export type UserRole =
  | 'ADMIN'
  | 'JEFE_PLANTA'
  | 'JEFE_PRODUCCION'
  | 'JEFE_MTTO'
  | 'SUPERVISOR_MTTO'
  | 'SUPERVISOR_PROYECTOS'
  | 'PLANNER'
  | 'ING_ELECTRONICO'
  | 'INSTRUMENTISTA'
  | 'MECANICO'
  | 'ELECTRICISTA'
  | 'ELECTRONICO'
  | 'FRIGORISTA'
  | 'MAQUINISTA'
  | 'CALDERISTA'
  | 'MONTACARGUISTA'
  | 'CALIDAD';

export interface User {
  id: string;
  username: string;
  password?: string;
  fullName: string;
  role: UserRole;
  specialty: string;
  dni?: string;
  phone?: string;
  active: boolean;
  savedSignature?: string; // base64 PNG
  allowedFormats?: OfficialFormatCode[]; // custom per-user format permissions
  callmebotKey?: string; // optional free CallMeBot WhatsApp key
}

export type ActivityStatus = 'TERMINADO' | 'PROCESO' | 'PENDIENTE' | 'EMERGENCIA' | 'PROGRAMADO';
export type MaintenanceType = 'PREVENTIVO' | 'CORRECTIVO' | 'EMERGENCIA' | 'PREDICTIVO';
export type WorkOrderPriority = 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';

export interface SparePartUsage {
  sparePartId?: string;
  nisiraCode?: string;
  name: string;
  quantity: number;
  unit: string;
  unitCost?: number;
  date?: string;
  recordedBy?: string;
  stockDeducted?: boolean;
  notes?: string;
}

export type MaterialRequestStatus = 'PENDIENTE' | 'APROBADO' | 'EN_COMPRA' | 'ENTREGADO' | 'RECHAZADO';

export interface MaterialRequestItem {
  sparePartId?: string;
  nisiraCode?: string;
  name: string;
  quantity: number;
  unit: string;
  estimatedCost?: number;
}

export interface MaterialRequest {
  id: string;
  code: string; // e.g. SOL-2026-0001
  date: string; // YYYY-MM-DD
  requestedBy: string;
  line?: string;
  equipmentName?: string;
  activityId?: string;
  activityTitle?: string;
  priority: WorkOrderPriority;
  status: MaterialRequestStatus;
  items: MaterialRequestItem[];
  notes?: string;
  approvedBy?: string;
  updatedAt?: string;
}

export type EquipmentCategory =
  | 'EVAPORADOR'
  | 'PASTEURIZADOR'
  | 'CENTRIFUGA'
  | 'EXTRACTORA'
  | 'BOMBA'
  | 'MOTOR_ELECTRICO'
  | 'COMPRESOR'
  | 'TABLERO_ELECTRICO'
  | 'CALDERO'
  | 'INTERCAMBIADOR'
  | 'FAJA_TRANSP'
  | 'OTRO'
  | (string & {});

export interface EquipmentCategoryItem {
  key: string;
  label: string;
}

export interface SparePartItem {
  id: string;
  nisiraCode: string;
  name: string;
  category?: string;
  unit: string;
  stock: number;
  minStock?: number;
  warehouseLocation?: string;
  warehouseId?: string;
  storageLocation?: string;
  subcategory?: string;
  unitCost?: number;
  brand?: string;
  active: boolean;
  updatedAt?: string;
}

export interface ActivityProgressEntry {
  date: string;
  percent: number;
  hours?: number;
  technician: string;
  note: string;
}

export interface ActivityPhotoItem {
  dataUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ActivityPhotos {
  inicio?: ActivityPhotoItem;
  intermedio?: ActivityPhotoItem;
  final?: ActivityPhotoItem;
}

export interface ActivityRecord {
  id: string;
  month: string; // e.g. '2026-12'
  week: string;  // e.g. 'SEMANA N°4'
  activity: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string;   // HH:mm
  priority?: WorkOrderPriority;
  line: string;
  assignedPersonnel: string[]; // multiple technicians
  observation: string;
  purchaseService: string;
  purchaseStatus: 'NO APLICA' | 'PENDIENTE' | 'EN COTIZACION' | 'COMPRADO' | 'EJECUTADO';
  status: ActivityStatus;
  maintenanceType: MaintenanceType;
  progress?: number; // 0..100
  hoursWorked?: number; // total man-hours (H-H)
  timerStartedAt?: string; // ISO timestamp of the first timer start
  timerRunningSince?: string; // ISO timestamp when live timer started
  timerElapsedSeconds?: number; // accumulated timer seconds
  timerPauseReason?: string; // Repuesto | Producción | Almuerzo
  stoppedProduction?: boolean; // ¿Detuvo producción?
  downtimeMinutes?: number; // Minutos de parada de línea
  equipmentName?: string; // Equipo para cálculo de MTTR / MTBF
  progressLog?: ActivityProgressEntry[];
  photos?: ActivityPhotos;
  usedParts?: SparePartUsage[];
  linkedFormId?: string;
  linked505Id?: string;
  linked502Id?: string;
  createdBy: string;
  createdAt: string;
}

export interface Plan519Item {
  id: string;
  year: number;
  month: number; // 1-12
  activity: string;
  line: string;
  preventiveDays: number[]; // days 1..31
  correctiveDays: number[]; // days 1..31
  plannedCount: number;
  sourceWorkOrderId?: string;
}

export type SignatureStatus = 'BORRADOR' | 'PENDIENTE_FIRMA' | 'APROBADO' | 'OBSERVADO';

export interface DigitalSignature {
  name: string;
  roleLabel: string;
  dataUrl: string; // base64 PNG
  signedAt: string;
}

export interface OfficialFormMeta {
  code: OfficialFormatCode;
  name: string;
  shortName: string;
  docOrigin: string;
  version: string;
  editionDate: string;
  approvedBy: string;
  category: 'OPERACION' | 'INSPECCION_BRC' | 'ACTIVOS_PERSONAL';
  frequency: string;
  description: string;
  signatureSlots: { key: 'realizado' | 'revisado' | 'calidad' | 'jefeProduccion' | 'gerenteAdmin'; label: string }[];
}

export type OfficialFormatCode =
  | 'PH-R-505'
  | 'PH-R-502'
  | 'PH-R-503'
  | 'PH-R-516'
  | 'PH-R-509'
  | 'PH-R-041'
  | 'PH-R-513'
  | 'PH-R-508'
  | 'PH-R-504'
  | 'PH-R-506'
  | 'PH-R-518'
  | 'PH-R-514'
  | 'PH-R-515'
  | 'PH-R-510'
  | 'PH-R-511'
  | 'PH-R-512'
  | 'PH-R-001';

export interface OfficialFormRecord {
  id: string;
  code: OfficialFormatCode;
  correlative: string; // e.g. PH-R-505-2026-0001
  date: string; // YYYY-MM-DD
  line?: string;
  equipment?: string;
  title: string;
  status: SignatureStatus;
  createdById: string;
  createdByName: string;
  assignedUserIds?: string[];
  assignedUserNames?: string[];
  createdAt: string;
  updatedAt: string;
  payload: Record<string, any>; // format-specific structured fields
  signatures: Partial<Record<'realizado' | 'revisado' | 'calidad' | 'jefeProduccion' | 'gerenteAdmin', DigitalSignature>>;
}

export interface PredictiveReading {
  id: string;
  date: string;
  line: string;
  equipment: string;
  technicianName: string;
  ampR?: number;
  ampS?: number;
  ampT?: number;
  voltageRS?: number;
  meggerMOhm?: number;
  temperatureC?: number;
  vibrationMmS?: number;
  operatingHours?: number;
  condition: 'NORMAL' | 'ALERTA' | 'CRITICO';
  notes: string;
}

export interface EquipmentItem {
  id: string;
  code: string;
  nisiraCode?: string;
  name: string;
  category?: EquipmentCategory;
  subcategory?: string;
  line: string;
  zone: string;
  location?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  powerHp?: string;
  quantity?: number;
  installedPowerKw?: number;
  demandFactor?: number;
  simultaneityFactor?: number;
  maxDemandKw?: number;
  voltage?: string;
  amperage?: string;
  rpm?: string;
  year?: string;
  techSheetNotes?: string;
  techSheetUrl?: string;
  photoDataUrl?: string;
  criticality: 'ALTA' | 'MEDIA' | 'BAJA';
  active: boolean;
}

export interface FormatMetaOverride {
  docOrigin?: string;
  version?: string;
  editionDate?: string;
  elaboratedBy?: string;
  reviewedBy?: string;
  approvedBy?: string;
}

export interface WhatsAppNotifyConfig {
  enabled: boolean;
  sendHour: string; // e.g. '07:00'
  provider: 'wasender' | 'ultramsg' | 'meta_cloud' | 'callmebot' | 'manual';
  countryCode: string; // default '51'
  wasenderApiKey?: string;
  wasenderUrl?: string;
  wasenderGroupId?: string;
  wasenderGroupName?: string;
  ultramsgInstanceId?: string;
  ultramsgToken?: string;
  metaPhoneNumberId?: string;
  metaAccessToken?: string;
  lastRunDate?: string;
  lastRunSummary?: string;
}

export type PreventiveFrequency =
  | 'DIARIA'
  | 'SEMANAL'
  | 'QUINCENAL'
  | 'MENSUAL'
  | 'BIMESTRAL'
  | 'TRIMESTRAL'
  | 'SEMESTRAL'
  | 'ANUAL';

export interface PreventivePlan {
  id: string;
  equipmentId?: string;
  equipmentName: string;
  line: string;
  taskName: string;
  frequency: PreventiveFrequency;
  assignedPersonnel: string[];
  estimatedHours?: number;
  lastDoneDate?: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM-DD
  alertDaysBefore: number; // default 3
  active: boolean;
  notes?: string;
}

export interface Tool505 {
  name: string;
  category?: 'Herramienta' | 'Insumo';
  active: boolean;
}

export interface AppDatabase {
  tools505?: Tool505[];
  cleaningEquipment502?: string[];
  cleaningParts502?: string[];
  cleaningMaterials502?: string[];
  users: User[];
  equipment: EquipmentItem[];
  equipmentCategories?: EquipmentCategoryItem[];
  spareParts?: SparePartItem[];
  materialRequests?: MaterialRequest[];
  lines?: string[];
  formatOverrides?: Record<string, FormatMetaOverride>;
  whatsappConfig?: WhatsAppNotifyConfig;
  preventivePlans?: PreventivePlan[];
  activities: ActivityRecord[];
  plan519: Plan519Item[];
  forms: OfficialFormRecord[];
  predictive: PredictiveReading[];
}
