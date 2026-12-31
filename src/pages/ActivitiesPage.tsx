import { FilterSelect } from '../components/FilterSelect';
import { apiUrl } from '../services/apiUrl';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  FileSpreadsheet,
  FileText,
  Trash2,
  Search,
  Check,
  Upload,
  Pencil,
  X,
  TrendingUp,
  Sparkles,
  Camera,
  Download,
  MessageCircle,
  Send,
  Settings,
  Bell,
  ArrowRightCircle,
  Play,
  Pause,
  Package,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import ExcelJS from 'exceljs';
import { ActivityPhotos, ActivityRecord, ActivityStatus, EquipmentItem, MaintenanceType, MaterialRequest, SparePartItem, SparePartUsage, User, WhatsAppNotifyConfig, WorkOrderPriority } from '../types';
import { PLANT_LINES, isActivityAssignedToUser, isSupervisorUser } from '../data/catalog';
import { exportActivitiesExcel } from '../services/exportExcel';
import { exportActivitiesPdf, exportActivityPhotosPdf } from '../services/exportPdf';
import { SparePartPicker } from '../components/SparePartPicker';
import { UnitOfMeasureInput } from '../components/UnitOfMeasureInput';

interface ActivitiesPageProps {
  activities: ActivityRecord[];
  forms: { id: string; code: string; correlative: string }[];
  users: User[];
  lines: string[];
  equipment?: EquipmentItem[];
  spareParts?: SparePartItem[];
  currentUser: User;
  whatsappConfig?: WhatsAppNotifyConfig;
  onSaveActivities: (next: ActivityRecord[]) => void;
  onSaveWhatsAppConfig?: (cfg: WhatsAppNotifyConfig) => void;
  onOpenActivityFormat?: (activity: ActivityRecord, code: 'PH-R-505' | 'PH-R-502') => void;
  onCreateMaterialRequest?: (req: MaterialRequest) => void;
}

const MONTHS_ES_SHORT: Record<string, string> = {
  '01': 'ENERO', '02': 'FEBRERO', '03': 'MARZO', '04': 'ABRIL',
  '05': 'MAYO', '06': 'JUNIO', '07': 'JULIO', '08': 'AGOSTO',
  '09': 'SETIEMBRE', '10': 'OCTUBRE', '11': 'NOVIEMBRE', '12': 'DICIEMBRE',
};

function formatMonthLabel(ym: string): string {
  if (!ym || ym === 'ALL') return 'TODOS LOS MESES';
  const [y, m] = ym.split('-');
  return `${MONTHS_ES_SHORT[m] || m} ${y}`;
}

function getNextMonthYM(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  let y = Number(yStr) || new Date().getFullYear();
  let m = (Number(mStr) || 1) + 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function getCellText(cell: ExcelJS.Cell): string {
  const v: any = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v).trim();
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (v.result !== undefined) return String(v.result).trim();
    if (Array.isArray(v.richText)) return v.richText.map((t: any) => t.text || '').join('').trim();
    if (v.text) return String(v.text).trim();
  }
  return String(cell.text || '').trim();
}

function formatTimerHMS(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getActivityElapsedSec(a: ActivityRecord, nowMs: number): number {
  const base = a.timerElapsedSeconds || 0;
  if (!a.timerRunningSince) return base;
  const started = new Date(a.timerRunningSince).getTime();
  if (isNaN(started)) return base;
  return base + Math.max(0, Math.floor((nowMs - started) / 1000));
}

function finalizeTimerFields(a: ActivityRecord, nowMs: number, pauseReason?: string): Partial<ActivityRecord> {
  const totalSec = getActivityElapsedSec(a, nowMs);
  const techCount = Math.max(1, (a.assignedPersonnel || []).length);
  const timerHours = Math.round(((totalSec / 3600) * techCount) * 10) / 10;
  const nextHours = Math.max(a.hoursWorked || 0, timerHours);
  return {
    timerRunningSince: undefined,
    timerElapsedSeconds: totalSec,
    timerPauseReason: pauseReason,
    hoursWorked: nextHours > 0 ? nextHours : a.hoursWorked,
  };
}

function getTodayLocalISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getTodayLocalES(): string {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
}

const WEEKS = ['TODAS', 'HOY', 'SEMANA N°1', 'SEMANA N°2', 'SEMANA N°3', 'SEMANA N°4', 'SIN FECHA'];

const WEEK_RANGES: Record<string, string> = {
  HOY: `ACTIVIDADES DE HOY (${getTodayLocalES()})`,
  'SEMANA N°1': 'SEMANA N°1 (Días 01 - 07)',
  'SEMANA N°2': 'SEMANA N°2 (Días 08 - 14)',
  'SEMANA N°3': 'SEMANA N°3 (Días 15 - 21)',
  'SEMANA N°4': 'SEMANA N°4 (Días 22 - 31)',
  'SIN FECHA': 'PENDIENTES SIN FECHA',
  TODAS: 'TODAS LAS SEMANAS',
};

function getCurrentMonthYM(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getWeekFromDate(dateStr?: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return 'SIN FECHA';
  const day = Number(dateStr.slice(8, 10));
  if (day <= 7) return 'SEMANA N°1';
  if (day <= 14) return 'SEMANA N°2';
  if (day <= 21) return 'SEMANA N°3';
  return 'SEMANA N°4';
}

function getCurrentWeekLabel(): string {
  const now = new Date();
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return getWeekFromDate(iso);
}

const STATUS_CELL_CLASS: Record<ActivityStatus, string> = {
  TERMINADO: 'bg-[#E2F0D9] text-emerald-900 border-emerald-300',
  PROCESO: 'bg-[#FFFF00] text-slate-900 border-amber-400',
  PENDIENTE: 'bg-purple-200 text-purple-950 border-purple-400',
  EMERGENCIA: 'bg-[#CC4125] text-white border-red-800',
  PROGRAMADO: 'bg-[#9BC2E6] text-blue-950 border-blue-400',
};

const PIE_COLORS: Record<ActivityStatus, string> = {
  TERMINADO: '#a9d18e',
  PROCESO: '#ffff00',
  PENDIENTE: '#9333ea',
  EMERGENCIA: '#cc4125',
  PROGRAMADO: '#2e75b6',
};

function parseExcelDate(val: any): string {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (!s || s === '-') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parts = s.split(/[\/\-]/);
  if (parts.length === 3) {
    const a = Number(parts[0]);
    const b = Number(parts[1]);
    const c = Number(parts[2]);
    if (c > 1900) {
      // Excel US M/D/YYYY or D/M/YYYY
      const month = a <= 12 ? a : b;
      const day = a <= 12 ? b : a;
      return `${c}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return '';
}

function buildActivityKey(a: { activity: string; startDate?: string; line?: string }): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  return `${norm(a.activity)}|${(a.startDate || '').trim()}|${norm(a.line || '')}`;
}

function normalizeNameStr(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatShortUsername(u: { username: string }): string {
  const s = u.username.trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function resolveCanonicalPerson(raw: string, users: User[]): string {
  const norm = normalizeNameStr(raw);
  if (!norm) return '';
  if (norm === 'mantenimiento' || norm === 'mtto') return 'MANTENIMIENTO';

  // Pass 1: Exact username or exact fullName match across ALL users first
  // (prevents "Anthony" from matching "Anthony Palma Collantes" before "Antony Farfan" whose username is "anthony")
  for (const u of users) {
    const uUser = normalizeNameStr(u.username);
    const uFull = normalizeNameStr(u.fullName);
    if (norm === uUser || norm === uFull) return formatShortUsername(u);
  }

  const rawWords = norm.split(' ');
  if (rawWords.length === 1 && rawWords[0].length >= 3) {
    const token = rawWords[0];
    // Pass 2: Exact word match in fullName
    for (const u of users) {
      const uWords = normalizeNameStr(u.fullName).split(' ').filter((w) => w.length >= 3);
      if (uWords.includes(token)) return formatShortUsername(u);
    }
    // Pass 3: Prefix / minor typo fallback (e.g. "tomy" -> "tommy")
    for (const u of users) {
      const uWords = normalizeNameStr(u.fullName).split(' ').filter((w) => w.length >= 3);
      if (token.length >= 4 && uWords.some((uw) => uw.startsWith(token.slice(0, 4)) || token.startsWith(uw.slice(0, 4)))) {
        return formatShortUsername(u);
      }
    }
  }

  // Title-case unmatched external/legacy names so "romero" and "Romero" merge
  return raw
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function normalizeStatus(raw: any): ActivityStatus {
  const s = String(raw || '').trim().toUpperCase();
  if (s.includes('TERM')) return 'TERMINADO';
  if (s.includes('PROC')) return 'PROCESO';
  if (s.includes('EMER')) return 'EMERGENCIA';
  if (s.includes('PROG')) return 'PROGRAMADO';
  return 'PENDIENTE';
}

type PhotoSlotKey = 'inicio' | 'intermedio' | 'final';

const PHOTO_SLOTS: { key: PhotoSlotKey; label: string; subtitle: string }[] = [
  { key: 'inicio', label: '1. Foto Inicio', subtitle: 'Cómo se encontró / inicio del trabajo' },
  { key: 'intermedio', label: '2. Foto Intermedio', subtitle: 'Durante la ejecución del trabajo' },
  { key: 'final', label: '3. Foto Final', subtitle: 'Trabajo culminado y ordenado' },
];

function countActivityPhotos(photos?: ActivityPhotos): number {
  if (!photos) return 0;
  let n = 0;
  if (photos.inicio?.dataUrl) n++;
  if (photos.intermedio?.dataUrl) n++;
  if (photos.final?.dataUrl) n++;
  return n;
}

function compressActivityPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        const ratio = Math.min(maxSide / img.width, maxSide / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No canvas'));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = () => reject(new Error('Imagen no válida'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Error leyendo archivo'));
    reader.readAsDataURL(file);
  });
}

function downloadPhotoFile(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export const ActivitiesPage: React.FC<ActivitiesPageProps> = ({
  activities,
  forms,
  users,
  lines,
  equipment = [],
  spareParts = [],
  currentUser,
  whatsappConfig,
  onSaveActivities,
  onSaveWhatsAppConfig,
  onOpenActivityFormat,
  onCreateMaterialRequest,
}) => {
  const otNumbers = useMemo(() => new Map(
    forms.filter(f => f.code === 'PH-R-505').map(f => [f.id, f.correlative])
  ), [forms]);
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthYM);
  const [selectedWeek, setSelectedWeek] = useState<string>(getCurrentWeekLabel);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [lineFilter, setLineFilter] = useState<string>('ALL');
  const [personFilter, setPersonFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [dateSortDir, setDateSortDir] = useState<'asc' | 'desc'>('asc');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customPerson, setCustomPerson] = useState('');
  const [progressTargetId, setProgressTargetId] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressHours, setProgressHours] = useState<string>('');
  const [progressNote, setProgressNote] = useState<string>('');
  const [progressDate, setProgressDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [progressStoppedProd, setProgressStoppedProd] = useState<boolean>(false);
  const [progressDowntimeMin, setProgressDowntimeMin] = useState<number>(0);
  const [progressEquipment, setProgressEquipment] = useState<string>('');
  const [pauseTargetId, setPauseTargetId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [photoTargetId, setPhotoTargetId] = useState<string | null>(null);
  const [photoDraft, setPhotoDraft] = useState<ActivityPhotos>({});
  const [photoPendingFinish, setPhotoPendingFinish] = useState(false);
  const [photoStoppedProd, setPhotoStoppedProd] = useState<boolean>(false);
  const [photoDowntimeMin, setPhotoDowntimeMin] = useState<number>(0);
  const [photoEquipment, setPhotoEquipment] = useState<string>('');
  const [photoUploadingSlot, setPhotoUploadingSlot] = useState<PhotoSlotKey | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [partsTargetId, setPartsTargetId] = useState<string | null>(null);
  const [partsDraft, setPartsDraft] = useState<SparePartUsage[]>([]);
  const [partsReqSent, setPartsReqSent] = useState(false);
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waTab, setWaTab] = useState<'today' | 'config'>('today');
  const [waDate, setWaDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [waCfgDraft, setWaCfgDraft] = useState<WhatsAppNotifyConfig>({
    enabled: whatsappConfig?.enabled ?? false,
    sendHour: whatsappConfig?.sendHour || '07:00',
    provider: whatsappConfig?.provider || 'wasender',
    countryCode: whatsappConfig?.countryCode || '51',
    wasenderApiKey: whatsappConfig?.wasenderApiKey || '',
    wasenderUrl: whatsappConfig?.wasenderUrl || 'https://www.wasenderapi.com/api/send-message',
    wasenderGroupId: whatsappConfig?.wasenderGroupId || '',
    wasenderGroupName: whatsappConfig?.wasenderGroupName || 'Mtto Huacho',
    ultramsgInstanceId: whatsappConfig?.ultramsgInstanceId || '',
    ultramsgToken: whatsappConfig?.ultramsgToken || '',
    metaPhoneNumberId: whatsappConfig?.metaPhoneNumberId || '',
    metaAccessToken: whatsappConfig?.metaAccessToken || '',
    lastRunDate: whatsappConfig?.lastRunDate,
    lastRunSummary: whatsappConfig?.lastRunSummary,
  });
  const [waTestStatus, setWaTestStatus] = useState<string>('');
  const [waTestDetails, setWaTestDetails] = useState<{ user: string; phone?: string; status: string; tasks?: number; error?: string }[]>([]);
  const [waTesting, setWaTesting] = useState(false);
  const [waGroups, setWaGroups] = useState<{ id: string; name: string }[]>([]);
  const [waGroupsLoading, setWaGroupsLoading] = useState(false);
  const [waGroupsMsg, setWaGroupsMsg] = useState('');
  const [configMenuOpen, setConfigMenuOpen] = useState(false);
  const [importMsg, setImportMsg] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const activityInputRef = useRef<HTMLInputElement | null>(null);

  const scrollToForm = () => {
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      activityInputRef.current?.focus();
    }, 50);
  };

  const [form, setForm] = useState({
    activity: '',
    line: 'LINEA PULPAS/CONCENTRADOS 1',
    equipmentName: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    priority: 'MEDIA' as WorkOrderPriority,
    assignedPersonnel: [currentUser.fullName] as string[],
    observation: '',
    purchaseService: '',
    purchaseStatus: 'NO APLICA' as ActivityRecord['purchaseStatus'],
    status: 'PROGRAMADO' as ActivityStatus,
    maintenanceType: 'PREVENTIVO' as MaintenanceType,
    week: 'SEMANA N°4',
  });

  const isSup = isSupervisorUser(currentUser);

  // Live 1-second timer tick only while at least one activity has a running stopwatch
  const hasRunningTimer = useMemo(
    () => activities.some((a) => Boolean(a.timerRunningSince)),
    [activities]
  );
  useEffect(() => {
    if (!hasRunningTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRunningTimer]);

  const getLocalDateTime = (d = new Date()) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  };

  const handleStartTimer = (a: ActivityRecord) => {
    if (!isSup && a.status === 'TERMINADO') return;
    const nowDate = new Date();
    const { date: nowDay, time: nowTime } = getLocalDateTime(nowDate);
    onSaveActivities(
      activities.map((item) => {
        if (item.id !== a.id) return item;
        const nextStatus: ActivityStatus =
          item.status === 'PROGRAMADO' || item.status === 'PENDIENTE' ? 'PROCESO' : item.status;
        return {
          ...item,
          status: nextStatus,
          startDate: item.startDate || nowDay,
          startTime: item.startTime || nowTime,
          timerStartedAt: item.timerStartedAt || nowDate.toISOString(),
          timerRunningSince: nowDate.toISOString(),
          timerPauseReason: undefined,
        };
      })
    );
  };

  const handleConfirmPause = (id: string, reason: string) => {
    const now = Date.now();
    onSaveActivities(
      activities.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          ...finalizeTimerFields(item, now, reason),
        };
      })
    );
    setPauseTargetId(null);
  };

  const scheduledForWaDate = useMemo(() => {
    const activeTechs = users.filter((u) => u.active && !isSupervisorUser(u));
    const dayActs = activities.filter((a) => {
      if (a.status === 'TERMINADO') return false;
      const s = (a.startDate || '').slice(0, 10);
      const e = (a.endDate || '').slice(0, 10);
      if (!s) return false;
      if (s === waDate) return true;
      if (e && s <= waDate && e >= waDate) return true;
      return false;
    });

    const [yyyy, mm, dd] = waDate.split('-');
    const dateEs = dd && mm && yyyy ? `${dd}/${mm}/${yyyy}` : waDate;

    return activeTechs
      .map((u) => {
        const tasks = dayActs.filter((a) => isActivityAssignedToUser(a.assignedPersonnel, u, users));
        if (tasks.length === 0) return null;
        const firstName = u.fullName.trim().split(/\s+/)[0] || u.username;
        const linesMsg = [
          '*AGROMAR INDUSTRIAL - MTTO PLANTA HUACHO*',
          `Buenos días *${firstName}*, tienes *${tasks.length}* actividad(es) programada(s) para hoy (${dateEs}):`,
          '',
          ...tasks.flatMap((t, i) => {
            const assigned = Array.from(new Set((t.assignedPersonnel || []).map((person) => person.trim()).filter(Boolean)));
            return [
              `${i + 1}. [${t.status}] ${t.activity} (Línea: ${t.line || '-'})`,
              ...(assigned.length > 0 ? [`   Asignados: ${assigned.join(' / ')}`] : []),
            ];
          }),
          '',
          'Ingresa al sistema para registrar tu avance y fotos.',
        ];
        const cc = (whatsappConfig?.countryCode || waCfgDraft.countryCode || '51').replace(/\D+/g, '');
        const rawDigits = (u.phone || '').replace(/\D+/g, '');
        const fullPhone = rawDigits
          ? rawDigits.startsWith(cc) && rawDigits.length >= cc.length + 8
            ? rawDigits
            : `${cc}${rawDigits}`
          : '';
        return {
          user: u,
          tasks,
          fullPhone,
          message: linesMsg.join('\n'),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [activities, users, waDate, whatsappConfig?.countryCode, waCfgDraft.countryCode]);

  const openWaModal = () => {
    setWaCfgDraft({
      enabled: whatsappConfig?.enabled ?? false,
      sendHour: whatsappConfig?.sendHour || '07:00',
      provider: whatsappConfig?.provider || 'wasender',
      countryCode: whatsappConfig?.countryCode || '51',
      wasenderApiKey: whatsappConfig?.wasenderApiKey || '',
      wasenderUrl: whatsappConfig?.wasenderUrl || 'https://www.wasenderapi.com/api/send-message',
      wasenderGroupId: whatsappConfig?.wasenderGroupId || '',
      wasenderGroupName: whatsappConfig?.wasenderGroupName || 'Mtto Huacho',
      ultramsgInstanceId: whatsappConfig?.ultramsgInstanceId || '',
      ultramsgToken: whatsappConfig?.ultramsgToken || '',
      metaPhoneNumberId: whatsappConfig?.metaPhoneNumberId || '',
      metaAccessToken: whatsappConfig?.metaAccessToken || '',
      lastRunDate: whatsappConfig?.lastRunDate,
      lastRunSummary: whatsappConfig?.lastRunSummary,
    });
    setWaTestStatus('');
    setWaTestDetails([]);
    setWaModalOpen(true);
  };

  const handleSaveWaConfig = () => {
    onSaveWhatsAppConfig?.(waCfgDraft);
    setWaTestStatus('✓ Configuración de avisos 7:00 AM guardada correctamente.');
  };

  const handleTriggerAutoSendNow = async () => {
    setWaTesting(true);
    setWaTestStatus('');
    setWaTestDetails([]);
    try {
      const res = await fetch(apiUrl(`/api/mtto-whatsapp-cron.php?force=1&date=${encodeURIComponent(waDate)}`));
      const data = await res.json();
      if (data.ok) {
        const errTxt = Array.isArray(data.errors) && data.errors.length > 0 ? ` | Errores: ${data.errors.join('; ')}` : '';
        setWaTestStatus(`✓ ${data.summary || `Enviados: ${data.sent}`}${errTxt}`);
        if (Array.isArray(data.details)) setWaTestDetails(data.details);
      } else {
        setWaTestStatus(`⚠️ ${data.error || 'No se pudo ejecutar el envío automático.'}`);
      }
    } catch {
      setWaTestStatus('⚠️ No se encontró /api/mtto-whatsapp-cron.php en el servidor. Sube ese archivo a la carpeta api/ de cPanel.');
    } finally {
      setWaTesting(false);
    }
  };

  const visibleActivities = useMemo(() => {
    if (isSup) return activities;
    return activities.filter((a) => isActivityAssignedToUser(a.assignedPersonnel, currentUser, users));
  }, [activities, currentUser, isSup, users]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([getCurrentMonthYM()]);
    visibleActivities.forEach((a) => {
      if (a.month && /^\d{4}-\d{2}$/.test(a.month)) set.add(a.month);
    });
    return Array.from(set).sort().reverse();
  }, [visibleActivities]);

  const monthLabel = formatMonthLabel(selectedMonth);

  const monthScoped = useMemo(() => {
    const todayIso = getTodayLocalISO();
    return visibleActivities.filter((a) => {
      if (selectedWeek === 'HOY') {
        const s = (a.startDate || '').slice(0, 10);
        const e = (a.endDate || '').slice(0, 10);
        if (!s && !e) return false;
        if (s === todayIso || e === todayIso) return true;
        if (s && e && s <= todayIso && e >= todayIso) return true;
        return false;
      }
      const mMatch = selectedMonth === 'ALL' || a.month === selectedMonth;
      if (!mMatch) return false;
      if (selectedWeek === 'TODAS') return true;
      const computedWeek = getWeekFromDate(a.startDate || a.endDate);
      return computedWeek === selectedWeek;
    });
  }, [visibleActivities, selectedMonth, selectedWeek]);

  const availableLines = useMemo(() => {
    const set = new Set<string>();
    monthScoped.forEach((a) => {
      if (a.line) set.add(a.line);
    });
    return Array.from(set).sort();
  }, [monthScoped]);

  const availablePersons = useMemo(() => {
    const set = new Set<string>();
    monthScoped.forEach((a) => {
      a.assignedPersonnel.forEach((p) => {
        const canonical = resolveCanonicalPerson(p, users);
        if (canonical) set.add(canonical);
      });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [monthScoped, users]);

  const availableDates = useMemo(() => {
    const set = new Set<string>();
    monthScoped.forEach((a) => {
      if (a.startDate) set.add(a.startDate);
    });
    return Array.from(set).sort();
  }, [monthScoped]);

  const effectiveLineFilter =
    lineFilter === 'ALL' || availableLines.includes(lineFilter) ? lineFilter : 'ALL';
  const effectivePersonFilter =
    personFilter === 'ALL' || availablePersons.includes(personFilter) ? personFilter : 'ALL';
  const effectiveDateFilter =
    dateFilter === 'ALL' || dateFilter === 'NONE' || availableDates.includes(dateFilter)
      ? dateFilter
      : 'ALL';

  const filtered = useMemo(() => {
    const list = monthScoped.filter((a) => {
      const q = search.toLowerCase();
      const canonicalList = (a.assignedPersonnel || []).map((p) => resolveCanonicalPerson(p, users));
      const matchesSearch =
        !q ||
        (otNumbers.get(a.linked505Id || '') || '').toLowerCase().includes(q) ||
        (a.activity || '').toLowerCase().includes(q) ||
        (a.line || '').toLowerCase().includes(q) ||
        (a.assignedPersonnel || []).join(' ').toLowerCase().includes(q) ||
        canonicalList.join(' ').toLowerCase().includes(q) ||
        (a.observation || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || a.status === statusFilter;
      const matchesLine = effectiveLineFilter === 'ALL' || a.line === effectiveLineFilter;
      const matchesPerson =
        effectivePersonFilter === 'ALL' || canonicalList.includes(effectivePersonFilter);
      const matchesDate =
        effectiveDateFilter === 'ALL'
          ? true
          : effectiveDateFilter === 'NONE'
          ? !a.startDate
          : a.startDate === effectiveDateFilter;
      return matchesSearch && matchesStatus && matchesLine && matchesPerson && matchesDate;
    });

    // Sort by startDate, ALWAYS keeping activities without a date at the bottom
    return [...list].sort((a, b) => {
      const aDate = String(a.startDate || '');
      const bDate = String(b.startDate || '');
      const aHas = Boolean(aDate);
      const bHas = Boolean(bDate);
      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;
      if (!aHas && !bHas) return 0;
      return dateSortDir === 'asc'
        ? aDate.localeCompare(bDate)
        : bDate.localeCompare(aDate);
    });
  }, [
    isSup,
    monthScoped,
    otNumbers,
    search,
    statusFilter,
    effectiveLineFilter,
    effectivePersonFilter,
    effectiveDateFilter,
    dateSortDir,
    users,
  ]);

  const summaryStats = useMemo(() => {
    const statuses: ActivityStatus[] = ['TERMINADO', 'PROCESO', 'PENDIENTE', 'EMERGENCIA', 'PROGRAMADO'];
    const total = monthScoped.length;
    return {
      total,
      rows: statuses.map((st) => {
        const count = monthScoped.filter((a) => a.status === st).length;
        return {
          status: st,
          count,
          pct: total > 0 ? Math.round((count / total) * 100) : 0,
        };
      }),
    };
  }, [monthScoped]);

  const pieData = summaryStats.rows.filter((r) => r.count > 0).map((r) => ({ name: r.status, value: r.count }));

  const togglePerson = (name: string) => {
    setForm((prev) => ({
      ...prev,
      assignedPersonnel: prev.assignedPersonnel.includes(name)
        ? prev.assignedPersonnel.filter((p) => p !== name)
        : [...prev.assignedPersonnel, name],
    }));
  };

  const openNewForm = () => {
    setEditingId(null);
    setForm({
      activity: '',
      line: 'LINEA PULPAS/CONCENTRADOS 1',
      equipmentName: '',
      startDate: `${selectedMonth === 'ALL' ? '2026-12' : selectedMonth}-01`,
      endDate: `${selectedMonth === 'ALL' ? '2026-12' : selectedMonth}-01`,
      priority: 'MEDIA',
      assignedPersonnel: [currentUser.fullName],
      observation: '',
      purchaseService: '',
      purchaseStatus: 'NO APLICA',
      status: 'PROGRAMADO',
      maintenanceType: 'PREVENTIVO',
      week: selectedWeek === 'TODAS' ? 'SEMANA N°4' : selectedWeek,
    });
    setShowForm(true);
    scrollToForm();
  };

  const openEditForm = (a: ActivityRecord) => {
    setEditingId(a.id);
    const shortList = Array.from(
      new Set(a.assignedPersonnel.map((p) => resolveCanonicalPerson(p, users)).filter(Boolean))
    );
    setForm({
      activity: a.activity,
      line: a.line,
      equipmentName: a.equipmentName || '',
      startDate: a.startDate,
      endDate: a.endDate,
      priority: a.priority || (a.status === 'EMERGENCIA' || a.maintenanceType === 'EMERGENCIA' ? 'CRITICA' : 'MEDIA'),
      assignedPersonnel: shortList,
      observation: a.observation || '',
      purchaseService: a.purchaseService || '',
      purchaseStatus: a.purchaseStatus || 'NO APLICA',
      status: a.status,
      maintenanceType: a.maintenanceType || 'PREVENTIVO',
      week: a.week || 'SEMANA N°4',
    });
    setShowForm(true);
    scrollToForm();
  };

  const duplicateActivity = useMemo(() => {
    if (!showForm || !form.activity.trim()) return null;
    const candidateKey = buildActivityKey({
      activity: form.activity,
      startDate: form.startDate,
      line: form.line,
    });
    return (
      activities.find((a) => a.id !== editingId && buildActivityKey(a) === candidateKey) || null
    );
  }, [showForm, form.activity, form.startDate, form.line, activities, editingId]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.activity.trim()) return;
    if (duplicateActivity) return;
    const monthVal = form.startDate ? form.startDate.slice(0, 7) : selectedMonth === 'ALL' ? '2026-12' : selectedMonth;
    const todayIso = getTodayLocalISO();
    const isTaskForToday = (act: { startDate?: string; endDate?: string; status: ActivityStatus }) => {
      if (act.status === 'TERMINADO') return false;
      const sDate = (act.startDate || '').slice(0, 10);
      const eDate = (act.endDate || '').slice(0, 10);
      return sDate === todayIso || (sDate !== '' && eDate !== '' && sDate <= todayIso && eDate >= todayIso);
    };

    const triggerInstantWhatsApp = (actPayload: ActivityRecord) => {
      if (!whatsappConfig?.enabled || whatsappConfig.provider === 'manual') return;
      if (!actPayload.assignedPersonnel || actPayload.assignedPersonnel.length === 0) return;

      // Solo enviar al instante si ya pasó la hora del envío automático diario (por defecto 07:00)
      const sendHour = /^\d{2}:\d{2}$/.test(whatsappConfig.sendHour || '') ? whatsappConfig.sendHour : '07:00';
      const nowDate = new Date();
      const nowHHMM = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
      if (nowHHMM < sendHour) {
        setImportMsg(
          `✓ Actividad para hoy guardada — Aún no pasan las ${sendHour}; el aviso saldrá automáticamente a las ${sendHour}.`
        );
        setTimeout(() => setImportMsg(''), 7000);
        return;
      }

      fetch(apiUrl('/api/mtto-whatsapp-cron.php'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'notify_single',
          activity: actPayload,
          users,
          whatsappConfig,
        }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data?.ok && !data.skipped) {
            const parts: string[] = [];
            const sentNames = Array.isArray(data.details)
              ? data.details.filter((d: any) => d.status === 'enviado').map((d: any) => d.user)
              : [];
            if (sentNames.length > 0) {
              parts.push(`WhatsApp enviado a: ${sentNames.join(', ')}`);
            } else if (data.sent > 0) {
              parts.push(`WhatsApp enviado a ${data.sent} técnico(s)`);
            }
            if (data.skippedNoPhone > 0) parts.push(`${data.skippedNoPhone} sin celular`);
            if (Array.isArray(data.errors) && data.errors.length > 0) {
              parts.push(`Errores: ${data.errors.join('; ')}`);
            }
            if (parts.length > 0) {
              setImportMsg(`✓ Actividad para hoy guardada — ${parts.join(' | ')}`);
              setTimeout(() => setImportMsg(''), 8000);
            }
          }
        })
        .catch(() => {
          // Silencioso si está en modo local sin PHP
        });
    };

    if (editingId) {
      const prevAct = activities.find((a) => a.id === editingId);
      const nextAssigned = form.assignedPersonnel.length > 0 ? form.assignedPersonnel : [currentUser.fullName];
      let updatedItem: ActivityRecord | null = null;
      const nextList = activities.map((a) => {
        if (a.id !== editingId) return a;
        updatedItem = {
          ...a,
          month: monthVal,
          week: form.week,
          activity: form.activity.trim(),
          equipmentName: form.equipmentName.trim() || a.equipmentName,
          startDate: form.startDate,
          endDate: form.endDate,
          priority: form.priority,
          line: form.line,
          assignedPersonnel: nextAssigned,
          observation: form.observation,
          purchaseService: form.purchaseService,
          purchaseStatus: form.purchaseStatus,
          status: form.status,
          maintenanceType: form.maintenanceType,
        };
        return updatedItem;
      });
      onSaveActivities(nextList);

      // Si al editar la actividad corresponde a HOY y cambió fecha, personal, descripción u observación, notificar a todos los asignados
      if (updatedItem && isTaskForToday(updatedItem)) {
        const wasForToday = prevAct ? isTaskForToday(prevAct) : false;
        const prevKey = (prevAct?.assignedPersonnel || [])
          .map((p) => resolveCanonicalPerson(p, users))
          .sort()
          .join('|');
        const nextKey = nextAssigned
          .map((p) => resolveCanonicalPerson(p, users))
          .sort()
          .join('|');
        const detailsChanged =
          !wasForToday ||
          prevKey !== nextKey ||
          (prevAct?.activity || '').trim() !== form.activity.trim() ||
          (prevAct?.observation || '').trim() !== form.observation.trim();

        if (detailsChanged) {
          triggerInstantWhatsApp(updatedItem);
        }
      }
    } else {
      const newItem: ActivityRecord = {
        id: `act-${Date.now()}`,
        month: monthVal,
        week: form.week,
        activity: form.activity.trim(),
        equipmentName: form.equipmentName.trim() || undefined,
        startDate: form.startDate,
        endDate: form.endDate,
        priority: form.priority,
        line: form.line,
        assignedPersonnel: form.assignedPersonnel.length > 0 ? form.assignedPersonnel : [currentUser.fullName],
        observation: form.observation,
        purchaseService: form.purchaseService,
        purchaseStatus: form.purchaseStatus,
        status: form.status,
        maintenanceType: form.maintenanceType,
        createdBy: currentUser.fullName,
        createdAt: new Date().toISOString(),
      };
      onSaveActivities([newItem, ...activities]);

      if (isTaskForToday(newItem)) {
        triggerInstantWhatsApp(newItem);
      }
    }
    setShowForm(false);
    setEditingId(null);
  };

  const getProgress = (a: ActivityRecord): number => {
    if (typeof a.progress === 'number') return a.progress;
    return a.status === 'TERMINADO' ? 100 : 0;
  };

  const openProgressModal = (a: ActivityRecord) => {
    setProgressTargetId(a.id);
    setProgressPercent(getProgress(a));
    setProgressHours('');
    setProgressNote('');
    setProgressDate(new Date().toISOString().slice(0, 10));
    setProgressStoppedProd(Boolean(a.stoppedProduction));
    setProgressDowntimeMin(a.downtimeMinutes || 0);
    setProgressEquipment(a.equipmentName || '');
  };

  const openPhotoModal = (a: ActivityRecord, requireFinish = false) => {
    setPhotoTargetId(a.id);
    setPhotoDraft({ ...(a.photos || {}) });
    setPhotoPendingFinish(requireFinish);
    setPhotoStoppedProd(Boolean(a.stoppedProduction));
    setPhotoDowntimeMin(a.downtimeMinutes || 0);
    setPhotoEquipment(a.equipmentName || '');
    setPhotoUploadingSlot(null);
    setPhotoPreviewUrl(null);
  };

  const handleUploadPhotoSlot = async (slot: PhotoSlotKey, file?: File) => {
    if (!file) return;
    setPhotoUploadingSlot(slot);
    try {
      const dataUrl = await compressActivityPhoto(file);
      setPhotoDraft((prev) => ({
        ...prev,
        [slot]: {
          dataUrl,
          uploadedBy: currentUser.fullName,
          uploadedAt: new Date().toISOString(),
        },
      }));
    } catch {
      alert('No se pudo procesar la foto. Intenta con otra imagen JPG o PNG.');
    } finally {
      setPhotoUploadingSlot(null);
    }
  };

  const handleRemovePhotoSlot = (slot: PhotoSlotKey) => {
    setPhotoDraft((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  };

  const handleSavePhotos = (markFinished: boolean) => {
    if (!photoTargetId) return;
    const target = activities.find((a) => a.id === photoTargetId);
    if (!isSup && target?.status === 'TERMINADO') return;
    if (markFinished && countActivityPhotos(photoDraft) < 3) {
      alert('Debes subir las 3 fotos (Inicio, Intermedio y Final) para marcar la tarea como TERMINADO.');
      return;
    }
    const now = Date.now();
    const { date: nowDay, time: nowTime } = getLocalDateTime(new Date(now));
    onSaveActivities(
      activities.map((a) => {
        if (a.id !== photoTargetId) return a;
        const timerUpdates = markFinished && a.timerRunningSince ? finalizeTimerFields(a, now) : {};
        const finishTimeUpdates =
          markFinished && (a.status !== 'TERMINADO' || !a.endTime)
            ? { endDate: nowDay, endTime: nowTime }
            : {};
        return {
          ...a,
          ...timerUpdates,
          ...finishTimeUpdates,
          photos: { ...photoDraft },
          stoppedProduction: photoStoppedProd,
          downtimeMinutes: photoStoppedProd ? Math.max(0, photoDowntimeMin) : 0,
          equipmentName: photoEquipment.trim() || a.equipmentName,
          ...(markFinished ? { status: 'TERMINADO' as ActivityStatus, progress: 100 } : {}),
        };
      })
    );
    setPhotoTargetId(null);
    setPhotoPendingFinish(false);
  };

  const saveProgressUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!progressTargetId) return;
    const target = activities.find((a) => a.id === progressTargetId);
    if (!isSup && target?.status === 'TERMINADO') return;
    const pct = Math.max(0, Math.min(100, Math.round(progressPercent)));

    // Technicians must upload all 3 photos before finishing (100% -> TERMINADO)
    if (pct >= 100 && !isSup && target && countActivityPhotos(target.photos) < 3) {
      setProgressTargetId(null);
      openPhotoModal(target, true);
      return;
    }

    const now = Date.now();
    const { date: nowDay, time: nowTime } = getLocalDateTime(new Date(now));
    onSaveActivities(
      activities.map((a) => {
        if (a.id !== progressTargetId) return a;
        let nextStatus: ActivityStatus = a.status;
        if (pct >= 100) nextStatus = 'TERMINADO';
        else if (pct > 0 && (a.status === 'PROGRAMADO' || a.status === 'PENDIENTE')) nextStatus = 'PROCESO';
        const addedHours = progressHours !== '' ? Math.max(0, Number(progressHours) || 0) : 0;
        const timerUpdates = nextStatus === 'TERMINADO' && a.timerRunningSince ? finalizeTimerFields(a, now) : {};
        const finishTimeUpdates =
          nextStatus === 'TERMINADO' && (a.status !== 'TERMINADO' || !a.endTime)
            ? { endDate: nowDay, endTime: nowTime }
            : {};
        const baseHours = timerUpdates.hoursWorked ?? a.hoursWorked ?? 0;
        const nextTotalHours = Math.round((baseHours + addedHours) * 10) / 10;
        const nextLog = [
          {
            date: progressDate,
            percent: pct,
            hours: addedHours > 0 ? addedHours : undefined,
            technician: currentUser.fullName,
            note: progressNote.trim() || `Avance actualizado al ${pct}%`,
          },
          ...(a.progressLog || []),
        ];
        return {
          ...a,
          ...timerUpdates,
          ...finishTimeUpdates,
          progress: pct,
          hoursWorked: nextTotalHours > 0 ? nextTotalHours : a.hoursWorked,
          stoppedProduction: progressStoppedProd,
          downtimeMinutes: progressStoppedProd ? Math.max(0, progressDowntimeMin) : 0,
          equipmentName: progressEquipment.trim() || a.equipmentName,
          status: nextStatus,
          progressLog: nextLog,
          observation: progressNote.trim() ? `[${progressDate} - ${pct}%] ${progressNote.trim()}` : a.observation,
        };
      })
    );
    setProgressTargetId(null);
  };

  const updateStatus = (id: string, status: ActivityStatus) => {
    const target = activities.find((a) => a.id === id);
    if (!isSup && target?.status === 'TERMINADO') return;
    if (status === 'TERMINADO' && !isSup && target && countActivityPhotos(target.photos) < 3) {
      openPhotoModal(target, true);
      return;
    }
    const now = Date.now();
    const { date: nowDay, time: nowTime } = getLocalDateTime(new Date(now));
    onSaveActivities(
      activities.map((a) =>
        a.id === id
          ? {
              ...a,
              ...(status === 'TERMINADO' && a.timerRunningSince ? finalizeTimerFields(a, now) : {}),
              ...(status === 'TERMINADO' && (a.status !== 'TERMINADO' || !a.endTime)
                ? { endDate: nowDay, endTime: nowTime }
                : {}),
              status,
              progress: status === 'TERMINADO' ? 100 : a.progress,
            }
          : a
      )
    );
  };

  const handleDelete = (id: string) => {
    if (confirm('¿Eliminar esta actividad del programa?')) {
      onSaveActivities(activities.filter((a) => a.id !== id));
    }
  };

  // Import directly from Agromar's real Excel (PROGRAMA_DE_ACTIVIDADES_MES_DICIEMBRE.xlsx)
  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const wb = new ExcelJS.Workbook();
      const buf = await file.arrayBuffer();
      await wb.xlsx.load(buf);

      const imported: ActivityRecord[] = [];
      wb.worksheets.forEach((ws) => {
        const sName = ws.name.toUpperCase();
        if (sName.startsWith('HOJA')) return;

        let inferredMonth = selectedMonth === 'ALL' ? '2026-12' : selectedMonth;
        if (sName.includes('NOV')) inferredMonth = '2026-11';
        else if (sName.includes('DIC')) inferredMonth = '2026-12';
        else if (sName.includes('ENE')) inferredMonth = '2026-01';
        else if (sName.includes('FEB')) inferredMonth = '2026-02';
        else if (sName.includes('MAR')) inferredMonth = '2026-03';

        const weekText = String(ws.getCell('A2').value || 'SEMANA N°4').trim().toUpperCase();
        let weekLabel = 'SEMANA N°4';
        if (weekText.includes('1')) weekLabel = 'SEMANA N°1';
        else if (weekText.includes('2')) weekLabel = 'SEMANA N°2';
        else if (weekText.includes('3')) weekLabel = 'SEMANA N°3';

        ws.eachRow((row, rowNumber) => {
          if (rowNumber < 4) return;
          const actText = getCellText(row.getCell(2));
          if (!actText) return;

          const startDate = parseExcelDate(row.getCell(3).value);
          const line = (getCellText(row.getCell(4)) || 'PLANTA').toUpperCase();
          const endDate = parseExcelDate(row.getCell(5).value) || startDate;
          const personnelRaw = getCellText(row.getCell(6));
          const personnel = personnelRaw
            ? personnelRaw.split('/').map((p) => p.trim()).filter(Boolean)
            : ['MANTENIMIENTO'];
          const obs = getCellText(row.getCell(7));
          const compStatusRaw = getCellText(row.getCell(8)).toUpperCase();
          const status = normalizeStatus(getCellText(row.getCell(9)));

          imported.push({
            id: `imp-${ws.name}-${rowNumber}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            month: startDate ? startDate.slice(0, 7) : inferredMonth,
            week: startDate ? getWeekFromDate(startDate) : 'SIN FECHA',
            activity: actText,
            startDate,
            endDate,
            line,
            assignedPersonnel: personnel,
            observation: obs,
            purchaseService: compStatusRaw,
            purchaseStatus: compStatusRaw ? 'PENDIENTE' : 'NO APLICA',
            status,
            maintenanceType: status === 'EMERGENCIA' ? 'CORRECTIVO' : 'PREVENTIVO',
            createdBy: currentUser.fullName,
            createdAt: new Date().toISOString(),
          });
        });
      });

      if (imported.length === 0) {
        setImportMsg('No se encontraron filas válidas en el Excel.');
      } else {
        const existingKeys = new Set(activities.map((a) => buildActivityKey(a)));
        const onlyNew: ActivityRecord[] = [];
        let skipped = 0;

        for (const item of imported) {
          const k = buildActivityKey(item);
          if (existingKeys.has(k)) {
            skipped++;
          } else {
            existingKeys.add(k);
            onlyNew.push(item);
          }
        }

        if (onlyNew.length > 0) {
          onSaveActivities([...onlyNew, ...activities]);
        }
        setSelectedMonth('ALL');
        setSelectedWeek('TODAS');
        setStatusFilter('ALL');
        setSearch('');
        setImportMsg(
          `✓ Importación inteligente lista: ${onlyNew.length} actividades nuevas agregadas (${skipped} ya existían y se omitieron sin duplicar).`
        );
      }
    } catch {
      setImportMsg('Error al leer el archivo Excel (.xlsx).');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
      setTimeout(() => setImportMsg(''), 5000);
    }
  };

  const handleRemoveDuplicates = () => {
    const map = new Map<string, ActivityRecord>();
    for (const act of activities) {
      const key = buildActivityKey(act);
      const prev = map.get(key);
      if (!prev) {
        map.set(key, act);
      } else {
        // Keep the one that has progress logs or higher progress
        const prevScore = (prev.progressLog?.length || 0) * 100 + (prev.progress || 0);
        const curScore = (act.progressLog?.length || 0) * 100 + (act.progress || 0);
        if (curScore > prevScore) {
          map.set(key, act);
        }
      }
    }
    const cleaned = Array.from(map.values());
    const removed = activities.length - cleaned.length;
    if (removed === 0) {
      setImportMsg('✓ No se encontraron actividades duplicadas.');
      setTimeout(() => setImportMsg(''), 4000);
      return;
    }
    if (confirm(`Se encontraron ${removed} actividades duplicadas. ¿Deseas eliminarlas ahora y dejar ${cleaned.length} registros únicos?`)) {
      onSaveActivities(cleaned);
      setImportMsg(`✓ Se eliminaron ${removed} duplicados. Quedaron ${cleaned.length} actividades únicas.`);
      setTimeout(() => setImportMsg(''), 5000);
    }
  };

  const handleCloseMonth = () => {
    if (selectedMonth === 'ALL') return;
    const nextYM = getNextMonthYM(selectedMonth);
    const inMonth = activities.filter((a) => {
      const m = (a.month || (a.startDate ? a.startDate.slice(0, 7) : '')).slice(0, 7);
      return m === selectedMonth;
    });
    const progCount = inMonth.filter((a) => a.status === 'PROGRAMADO').length;
    const pendCount = inMonth.filter((a) => a.status === 'PENDIENTE').length;

    if (progCount === 0 && pendCount === 0) {
      setImportMsg(`✓ No hay tareas en PROGRAMADO ni PENDIENTE para trasladar desde ${formatMonthLabel(selectedMonth)}.`);
      setTimeout(() => setImportMsg(''), 4500);
      return;
    }

    const msg =
      `¿Cerrar ${formatMonthLabel(selectedMonth)} y pasar al siguiente mes (${formatMonthLabel(nextYM)})?\n\n` +
      `• ${progCount} tarea(s) en PROGRAMADO → pasarán a PENDIENTE (eliminando fecha inicio y fin) en ${formatMonthLabel(nextYM)}.\n` +
      `• ${pendCount} tarea(s) en PENDIENTE → pasarán a ${formatMonthLabel(nextYM)}.\n\n` +
      `(Las tareas en TERMINADO, PROCESO y EMERGENCIA se quedan igual).`;

    if (!confirm(msg)) return;

    const updated = activities.map((a) => {
      const m = (a.month || (a.startDate ? a.startDate.slice(0, 7) : '')).slice(0, 7);
      if (m !== selectedMonth) return a;
      if (a.status === 'PROGRAMADO') {
        return { ...a, status: 'PENDIENTE' as ActivityStatus, startDate: '', endDate: '', month: nextYM };
      }
      if (a.status === 'PENDIENTE') {
        return { ...a, month: nextYM };
      }
      return a;
    });

    onSaveActivities(updated);
    setSelectedMonth(nextYM);
    setImportMsg(
      `✓ Cierre de ${formatMonthLabel(selectedMonth)} completado: ${progCount} PROGRAMADO → PENDIENTE (sin fechas) y ${pendCount} PENDIENTE trasladados a ${formatMonthLabel(nextYM)}.`
    );
    setTimeout(() => setImportMsg(''), 6000);
  };

  return (
    <div className="space-y-4">
      {/* Header Actions */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            {isSup ? 'Programa de Actividades de Mantenimiento' : 'Mis Actividades Asignadas'}
          </h2>
          <p className="text-xs text-slate-500">
            {isSup
              ? 'Formato exacto de control mensual/semanal con estados, compras/observaciones y gráfico circular'
              : `Mostrando únicamente las tareas asignadas a ${currentUser.fullName}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isSup && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                onChange={handleImportExcel}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Upload className="h-4 w-4 text-agromar-700" /> Importar Excel
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setConfigMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  title="Configuración de avisos WhatsApp, cierre de mes y limpieza de duplicados"
                >
                  <Settings className="h-4 w-4 text-slate-600" />
                  <span>Configuración</span>
                  {scheduledForWaDate.length > 0 && (
                    <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      {scheduledForWaDate.length}
                    </span>
                  )}
                </button>
                {configMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setConfigMenuOpen(false)}
                    />
                    <div className="absolute right-0 z-40 mt-1.5 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setConfigMenuOpen(false);
                          openWaModal();
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"
                      >
                        <span className="inline-flex items-center gap-2">
                          <MessageCircle className="h-4 w-4 text-emerald-600" />
                          Avisos 7:00 AM (WhatsApp)
                        </span>
                        {scheduledForWaDate.length > 0 && (
                          <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            {scheduledForWaDate.length}
                          </span>
                        )}
                      </button>
                      {selectedMonth !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => {
                            setConfigMenuOpen(false);
                            handleCloseMonth();
                          }}
                          className="flex w-full items-center gap-2 border-t border-slate-100 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-purple-50 hover:text-purple-900"
                        >
                          <ArrowRightCircle className="h-4 w-4 text-purple-600" />
                          <span>Cerrar Mes ({monthLabel})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setConfigMenuOpen(false);
                          handleRemoveDuplicates();
                        }}
                        className="flex w-full items-center gap-2 border-t border-slate-100 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-amber-50 hover:text-amber-900"
                      >
                        <Sparkles className="h-4 w-4 text-amber-600" />
                        <span>Quitar Duplicados</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
          {isSup && (
            <button
              onClick={() =>
                exportActivitiesExcel(
                  filtered,
                  monthLabel,
                  selectedWeek === 'TODAS' ? 'SEMANA N°4' : selectedWeek
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </button>
          )}
          <button
            onClick={() => exportActivitiesPdf(filtered, monthLabel)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            <FileText className="h-4 w-4" /> PDF
          </button>
          {isSup && (
            <button
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-agromar-800"
            >
              <Plus className="h-4 w-4" /> Nueva Actividad
            </button>
          )}
        </div>
      </div>

      {importMsg && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          {importMsg}
        </div>
      )}

      {/* Friendly Technician Motivation Strip */}
      {!isSup && (() => {
        const myDone = monthScoped.filter((a) => a.status === 'TERMINADO').length;
        const myTotal = monthScoped.length;
        const myHours = Math.round(monthScoped.reduce((s, a) => s + (a.hoursWorked || 0), 0) * 10) / 10;
        const firstName = currentUser.fullName.trim().split(/\s+/)[0] || currentUser.username;
        return (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-2.5 text-xs">
            <span className="font-extrabold text-emerald-900">
              👋 ¡Buen trabajo {firstName}! Llevas <span className="text-emerald-700">{myDone} de {myTotal}</span> tareas terminadas
              {myHours > 0 ? ` • ${myHours} h registradas` : ''}.
            </span>
            <span className="text-[11px] font-semibold text-emerald-800">
              Usa <strong>▶ Iniciar</strong> al empezar una tarea para contar tus horas automáticamente.
            </span>
          </div>
        );
      })()}

      {/* Month & Week Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border border-slate-300 bg-[#92D050]/30 px-3 py-1.5 text-xs font-extrabold text-slate-900"
          >
            <option value="ALL">TODOS LOS MESES ({visibleActivities.length})</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
              </option>
            ))}
          </FilterSelect>
          <div className="flex flex-wrap gap-1">
            {WEEKS.map((w) => (
              <button
                key={w}
                onClick={() => {
                  setSelectedWeek(w);
                  if (w === 'HOY') setSelectedMonth(getCurrentMonthYM());
                }}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                  selectedWeek === w
                    ? w === 'HOY'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-[#2E75B6] text-white shadow-sm'
                    : w === 'HOY'
                    ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {w === 'HOY' ? `HOY (${getTodayLocalES().slice(0, 5)})` : w}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          ref={formRef}
          onSubmit={handleSave}
          className="scroll-mt-20 space-y-4 rounded-2xl border border-agromar-300 bg-white p-4 shadow-md"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-agromar-800">
              {editingId ? 'Editar Actividad' : 'Registrar Nueva Actividad'}
            </h3>
            <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-xs font-bold text-slate-600">ACTIVIDAD A REALIZAR *</label>
              <input
                ref={activityInputRef}
                type="text"
                required
                value={form.activity}
                onChange={(e) => setForm({ ...form, activity: e.target.value })}
                className={`w-full rounded-xl border px-3 py-2 text-sm ${
                  duplicateActivity ? 'border-rose-500 bg-rose-50/50 text-rose-900' : 'border-slate-300'
                }`}
                placeholder="Ej: Cambio de sellos rotativos del pasteurizador Contherm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">SEMANA</label>
              <FilterSelect
                value={form.week}
                onChange={(e) => setForm({ ...form, week: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                {WEEKS.filter((w) => w !== 'TODAS' && w !== 'HOY' && w !== 'SIN FECHA').map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </FilterSelect>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">LÍNEA</label>
              <FilterSelect
                value={form.line}
                onChange={(e) => setForm({ ...form, line: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                {lines.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </FilterSelect>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">FECHA INICIO (PROGRAMADA)</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">FECHA FIN (PROGRAMADA)</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">PRIORIDAD</label>
              <FilterSelect
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as WorkOrderPriority })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                <option value="BAJA">🟢 BAJA</option>
                <option value="MEDIA">🔵 MEDIA</option>
                <option value="ALTA">🟠 ALTA</option>
                <option value="CRITICA">🔴 CRÍTICA</option>
              </FilterSelect>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">EQUIPO INVOLUCRADO</label>
              <input
                type="text"
                list="equipment-master-list"
                value={form.equipmentName}
                onChange={(e) => setForm({ ...form, equipmentName: e.target.value })}
                placeholder="Buscar del maestro o escribir equipo..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <datalist id="equipment-master-list">
                {equipment.map((eq) => (
                  <option key={eq.id} value={`${eq.code} - ${eq.name}`}>
                    {eq.line} • {eq.zone}
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">OBSERVACIÓN / COMPRA</label>
              <input
                type="text"
                value={form.observation}
                onChange={(e) => setForm({ ...form, observation: e.target.value })}
                placeholder="Ej: Espera de repuestos / proceso kion"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">ESTADO COMPRA/SERVICIO</label>
              <FilterSelect
                value={form.purchaseStatus}
                onChange={(e) => setForm({ ...form, purchaseStatus: e.target.value as any })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                <option value="NO APLICA">NO APLICA</option>
                <option value="PENDIENTE">PENDIENTE</option>
                <option value="EN COTIZACION">EN COTIZACIÓN</option>
                <option value="COMPRADO">COMPRADO</option>
                <option value="EJECUTADO">EJECUTADO</option>
              </FilterSelect>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">ESTADO DE TAREA</label>
              <FilterSelect
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ActivityStatus })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                <option value="PROGRAMADO">PROGRAMADO</option>
                <option value="PROCESO">PROCESO</option>
                <option value="PENDIENTE">PENDIENTE</option>
                <option value="TERMINADO">TERMINADO</option>
                <option value="EMERGENCIA">EMERGENCIA</option>
              </FilterSelect>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">TIPO</label>
              <FilterSelect
                value={form.maintenanceType}
                onChange={(e) => setForm({ ...form, maintenanceType: e.target.value as MaintenanceType })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                <option value="PREVENTIVO">PREVENTIVO</option>
                <option value="CORRECTIVO">CORRECTIVO</option>
                <option value="EMERGENCIA">EMERGENCIA</option>
                <option value="PREDICTIVO">PREDICTIVO</option>
              </FilterSelect>
            </div>

            <div className="sm:col-span-2 lg:col-span-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">
                  PERSONAL ASIGNADO ACTUAL ({form.assignedPersonnel.length})
                </label>
                {form.assignedPersonnel.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, assignedPersonnel: [] })}
                    className="text-[11px] font-bold text-rose-600 hover:underline"
                  >
                    Quitar todos
                  </button>
                )}
              </div>

              {/* Removable pills for every currently assigned name (including imported/legacy names) */}
              <div className="flex flex-wrap gap-1.5">
                {form.assignedPersonnel.length === 0 ? (
                  <span className="text-xs italic text-slate-400">Ningún técnico asignado. Selecciona abajo:</span>
                ) : (
                  form.assignedPersonnel.map((person) => (
                    <span
                      key={person}
                      className="inline-flex items-center gap-1 rounded-full bg-agromar-700 px-2.5 py-1 text-xs font-bold text-white shadow-sm"
                    >
                      {person}
                      <button
                        type="button"
                        onClick={() => togglePerson(person)}
                        className="ml-0.5 rounded-full p-0.5 hover:bg-agromar-900"
                        title={`Quitar a ${person}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              {/* Active technicians selector */}
              <div className="border-t border-slate-200 pt-2">
                <p className="mb-1.5 text-[11px] font-semibold text-slate-500">Agregar / quitar técnicos:</p>
                <div className="flex flex-wrap gap-1.5">
                  {users.filter((u) => u.active && !isSupervisorUser(u)).map((u) => {
                    const shortName = formatShortUsername(u);
                    const selected = form.assignedPersonnel.some(
                      (p) => resolveCanonicalPerson(p, users) === shortName
                    );
                    return (
                      <button
                        type="button"
                        key={u.id}
                        title={u.fullName}
                        onClick={() => togglePerson(shortName)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          selected
                            ? 'border-agromar-600 bg-agromar-100 text-agromar-900 font-bold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {selected && <Check className="h-3 w-3" />} {shortName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional manual / third-party technician input */}
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={customPerson}
                  onChange={(e) => setCustomPerson(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const val = customPerson.trim();
                      if (val && !form.assignedPersonnel.includes(val)) {
                        setForm({ ...form, assignedPersonnel: [...form.assignedPersonnel, val] });
                      }
                      setCustomPerson('');
                    }
                  }}
                  placeholder="Agregar otro nombre o servicio tercero..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = customPerson.trim();
                    if (val && !form.assignedPersonnel.includes(val)) {
                      setForm({ ...form, assignedPersonnel: [...form.assignedPersonnel, val] });
                    }
                    setCustomPerson('');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  + Añadir
                </button>
              </div>
            </div>
          </div>

          {duplicateActivity && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800">
              ⚠️ Esta actividad ya existe en <strong>{duplicateActivity.line}</strong> para la fecha{' '}
              <strong>{duplicateActivity.startDate || 'sin fecha'}</strong> (Estado: {duplicateActivity.status}).
              No se permiten duplicados; cambia la fecha/línea o edita la actividad existente.
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={Boolean(duplicateActivity)}
              className="rounded-xl bg-agromar-700 px-5 py-2 text-xs font-bold text-white hover:bg-agromar-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {editingId ? 'Guardar Cambios' : 'Guardar Actividad'}
            </button>
          </div>
        </form>
      )}

      {/* Summary & Pie Chart matching exact Excel layout */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-2 text-xs font-extrabold uppercase text-slate-700">
            Resumen de Estados — {monthLabel}
          </h3>
          <table className="w-full text-xs">
            <tbody className="divide-y divide-slate-100">
              {summaryStats.rows.map((r) => (
                <tr
                  key={r.status}
                  onClick={() => setStatusFilter(statusFilter === r.status ? 'ALL' : r.status)}
                  className={`cursor-pointer transition hover:bg-slate-50 ${
                    statusFilter === r.status ? 'bg-agromar-50 ring-1 ring-inset ring-agromar-500' : ''
                  }`}
                  title="Clic para filtrar por este estado"
                >
                  <td className="py-1.5 pl-1">
                    <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-extrabold ${STATUS_CELL_CLASS[r.status]}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="py-1.5 text-right font-extrabold text-slate-800">{r.count}</td>
                  <td className="py-1.5 pr-1 text-right text-slate-500">{r.pct}%</td>
                </tr>
              ))}
              <tr
                onClick={() => setStatusFilter('ALL')}
                className="cursor-pointer bg-slate-50 font-black hover:bg-slate-100"
                title="Clic para ver todos los estados"
              >
                <td className="py-2 pl-2 text-slate-900">TOTAL (VER TODOS)</td>
                <td className="py-2 text-right text-slate-900">{summaryStats.total}</td>
                <td className="py-2 pr-1 text-right text-slate-700">100%</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
          <h3 className="mb-1 text-xs font-extrabold uppercase text-slate-700">
            Distribución de Tareas ({selectedWeek === 'TODAS' ? 'Mes Completo' : selectedWeek})
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="45%" cy="50%" outerRadius={62} label={({ percent }) => `${Math.round((percent || 0) * 100)}%`}>
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={PIE_COLORS[entry.name as ActivityStatus]} stroke="#ffffff" />
                  ))}
                </Pie>
                <Tooltip />
                <Legend layout="vertical" align="right" verticalAlign="middle" wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Exact Excel-style Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
        <div className="bg-[#92D050] px-4 py-2 text-center text-sm font-black tracking-wide text-slate-900">
          {selectedMonth === 'ALL' ? 'PROGRAMA DE ACTIVIDADES (TODOS LOS MESES)' : monthLabel}
        </div>
        <div className="grid grid-cols-1 items-center gap-2 bg-[#2E75B6] px-4 py-2 text-xs font-extrabold text-white md:grid-cols-[1fr_auto_1fr]">
          <div>{WEEK_RANGES[selectedWeek] || selectedWeek}</div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="relative w-full sm:w-80 md:w-96">
              <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar OT, actividad, línea, técnico..."
                className="w-full rounded-xl border border-white/30 bg-white py-1.5 pl-9 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-white/60"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-white/30 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              <option value="ALL">Todos ({filtered.length} / {monthScoped.length})</option>
              <option value="TERMINADO">TERMINADO</option>
              <option value="PROCESO">PROCESO</option>
              <option value="PENDIENTE">PENDIENTE</option>
              <option value="EMERGENCIA">EMERGENCIA</option>
              <option value="PROGRAMADO">PROGRAMADO</option>
            </select>
          </div>
          <div className="hidden md:block" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-[#305496] text-[11px] uppercase text-white">
              <tr>
                <th className="border border-slate-300 px-2 py-2.5 text-center">N°</th>
                <th className="border border-slate-300 px-2 py-2.5 text-center whitespace-nowrap">N° OT</th>
                <th className="min-w-[210px] border border-slate-300 px-2.5 py-2.5">ACTIVIDAD A REALIZAR</th>
                <th className="min-w-[106px] border border-slate-300 px-1.5 py-2 text-center">
                  <button
                    type="button"
                    onClick={() => setDateSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                    className="inline-flex items-center gap-1 hover:underline"
                    title="Clic para invertir orden por fecha (sin fecha siempre abajo)"
                  >
                    FECHA INICIO {dateSortDir === 'asc' ? '↑' : '↓'}
                  </button>
                  <FilterSelect
                    value={effectiveDateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="mt-1 w-full rounded bg-white/95 px-1 py-0.5 text-[10px] font-bold text-slate-900"
                  >
                    <option value="ALL">Todas</option>
                    {availableDates.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                    <option value="NONE">Sin fecha (-)</option>
                  </FilterSelect>
                </th>
                <th className="border border-slate-300 px-2 py-2 text-center">
                  <div>LÍNEA</div>
                  <FilterSelect
                    value={effectiveLineFilter}
                    onChange={(e) => setLineFilter(e.target.value)}
                    className="mt-1 w-full rounded bg-white/95 px-1 py-0.5 text-[10px] font-bold text-slate-900"
                  >
                    <option value="ALL">Todas</option>
                    {availableLines.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </FilterSelect>
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-center">FECHA FIN</th>
                <th className="border border-slate-300 px-2 py-2">
                  <div>PERSONAL ASIGNADO</div>
                  {isSup && (
                    <FilterSelect
                      value={effectivePersonFilter}
                      onChange={(e) => setPersonFilter(e.target.value)}
                      className="mt-1 w-full rounded bg-white/95 px-1 py-0.5 text-[10px] font-bold text-slate-900"
                    >
                      <option value="ALL">Todos</option>
                      {availablePersons.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </FilterSelect>
                  )}
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5">OBSERVACIÓN</th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-center">ESTADO COMPRA/SERV.</th>
                <th className="min-w-[108px] border border-slate-300 px-1.5 py-2.5 text-center">% AVANCE</th>
                <th className="min-w-[126px] border border-slate-300 px-1.5 py-2.5 text-center">ESTADO DE TAREA</th>
                <th className="min-w-[132px] border border-slate-300 px-2 py-2.5 text-center">FOTOS / ACC.</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a, idx) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="border border-slate-200 px-2 py-2 text-center font-bold text-slate-500">{idx + 1}</td>
                  <td className="border border-slate-200 px-2 py-2 text-center whitespace-nowrap">
                    {a.linked505Id && otNumbers.has(a.linked505Id) ? (
                      <button type="button" disabled={a.status !== 'TERMINADO'}
                        className={`font-bold ${a.status === 'TERMINADO' ? 'text-agromar-800 underline underline-offset-2' : 'cursor-not-allowed text-slate-400'}`}
                        title={a.status === 'TERMINADO' ? 'Ver orden de trabajo PH-R-505 y descargar PDF' : 'Disponible cuando la tarea esté TERMINADO'}
                        onClick={() => onOpenActivityFormat?.(a, 'PH-R-505')}>
                        {otNumbers.get(a.linked505Id)}
                      </button>
                    ) : (
                      <span className="text-slate-500">{a.linked505Id ? 'No encontrada' : 'Sin generar'}</span>
                    )}
                  </td>
                  <td className="border border-slate-200 px-3 py-2 font-medium text-slate-900">
                    <div>{a.activity}</div>
                    {(a.priority || a.equipmentName) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {a.priority && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                              a.priority === 'CRITICA'
                                ? 'bg-red-100 text-red-800'
                                : a.priority === 'ALTA'
                                ? 'bg-amber-100 text-amber-800'
                                : a.priority === 'MEDIA'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {a.priority === 'CRITICA' ? 'CRÍTICA' : a.priority}
                          </span>
                        )}
                        {a.equipmentName && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                            {a.equipmentName}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap border border-slate-200 px-2 py-2 text-center text-slate-700">
                    <div>{a.startDate || '-'}</div>
                    {a.startTime && <div className="text-[10px] font-semibold text-slate-400">{a.startTime}</div>}
                  </td>
                  <td className="whitespace-nowrap border border-slate-200 px-2 py-2 text-center font-extrabold text-red-700">
                    {a.line}
                  </td>
                  <td className="whitespace-nowrap border border-slate-200 px-2 py-2 text-center text-slate-700">
                    <div>{a.endDate || '-'}</div>
                    {a.endTime && <div className="text-[10px] font-semibold text-slate-400">{a.endTime}</div>}
                  </td>
                  <td className="border border-slate-200 px-2 py-2 text-slate-800">
                    {Array.from(
                      new Set(a.assignedPersonnel.map((p) => resolveCanonicalPerson(p, users)).filter(Boolean))
                    ).join(' / ')}
                  </td>
                  <td className="border border-slate-200 px-2 py-2 text-slate-600">{a.observation || ''}</td>
                  <td className="whitespace-nowrap border border-slate-200 px-2 py-2 text-center text-[11px] font-semibold text-slate-600">
                    {a.purchaseStatus === 'NO APLICA' ? '' : a.purchaseStatus}
                  </td>
                  <td className="border border-slate-200 px-2 py-1.5">
                    {(() => {
                      const pct = getProgress(a);
                      const isLockedForTech = !isSup && a.status === 'TERMINADO';
                      const barColor =
                        a.status === 'TERMINADO'
                          ? 'bg-emerald-600'
                          : a.status === 'PROCESO'
                          ? 'bg-amber-400'
                          : a.status === 'EMERGENCIA'
                          ? 'bg-red-600'
                          : a.status === 'PENDIENTE'
                          ? 'bg-purple-600'
                          : 'bg-blue-600';
                      const textColor =
                        a.status === 'TERMINADO'
                          ? 'text-emerald-800'
                          : a.status === 'PROCESO'
                          ? 'text-amber-800'
                          : a.status === 'EMERGENCIA'
                          ? 'text-red-700'
                          : a.status === 'PENDIENTE'
                          ? 'text-purple-800'
                          : 'text-blue-800';
                      const elapsedSec = getActivityElapsedSec(a, nowMs);
                      const isRunning = Boolean(a.timerRunningSince);
                      if (isLockedForTech) {
                        return (
                          <div className="flex w-full flex-col gap-1 p-1 text-left">
                            <div className="flex items-center justify-between text-[11px] font-extrabold">
                              <span className={textColor}>{pct}%</span>
                              <span className="text-[9px] font-bold text-slate-400">
                                {a.hoursWorked ? `${a.hoursWorked}h` : 'Cerrado'}
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                            </div>
                            {a.stoppedProduction && (a.downtimeMinutes || 0) > 0 && (
                              <span className="text-[9px] font-bold text-rose-600">
                                🔴 Parada {a.downtimeMinutes}m
                              </span>
                            )}
                          </div>
                        );
                      }
                      return (
                        <div className="flex w-full flex-col gap-1">
                          <button
                            type="button"
                            onClick={() => openProgressModal(a)}
                            className="group flex w-full flex-col gap-1 rounded-lg p-1 text-left transition hover:bg-agromar-50"
                            title="Clic para registrar avance, horas o parada de línea"
                          >
                            <div className="flex items-center justify-between text-[11px] font-extrabold">
                              <span className={textColor}>{pct}%</span>
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-agromar-700 group-hover:underline">
                                <TrendingUp className="h-3 w-3" /> Avance
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className={`h-full rounded-full transition-all ${barColor}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>

                          {/* 1-Tap Didactic Stopwatch (Iniciar / Pausar) + Badges */}
                          <div className="flex flex-wrap items-center justify-between gap-1 px-0.5">
                            {a.status !== 'TERMINADO' &&
                              (isRunning ? (
                                <button
                                  type="button"
                                  onClick={() => setPauseTargetId(a.id)}
                                  className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-200"
                                  title="Trabajo en curso — Clic para pausar"
                                >
                                  <Pause className="h-2.5 w-2.5 animate-pulse text-amber-700" />
                                  {formatTimerHMS(elapsedSec)}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleStartTimer(a)}
                                  className="inline-flex items-center gap-0.5 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                                  title="Iniciar cronómetro y pasar a PROCESO"
                                >
                                  <Play className="h-2.5 w-2.5 fill-emerald-700" />
                                  {elapsedSec > 0 ? 'Reanudar' : 'Iniciar'}
                                </button>
                              ))}
                            {a.hoursWorked && a.hoursWorked > 0 && !isRunning && (
                              <span className="text-[9px] font-extrabold text-teal-700">
                                {a.hoursWorked}h
                              </span>
                            )}
                            {a.stoppedProduction && (a.downtimeMinutes || 0) > 0 && (
                              <span className="text-[9px] font-extrabold text-rose-600">
                                🔴 {a.downtimeMinutes}m
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </td>
                  <td className={`border border-slate-200 p-1 text-center ${STATUS_CELL_CLASS[a.status]}`}>
                    {!isSup && a.status === 'TERMINADO' ? (
                      <div
                        className="px-1 py-1 text-center text-[11px] font-extrabold text-slate-900"
                        title="Tarea terminada — Solo el supervisor puede modificarla"
                      >
                        TERMINADO
                      </div>
                    ) : (
                      <select
                        value={a.status}
                        onChange={(e) => {
                          const nextStatus = e.currentTarget.value as ActivityStatus;
                          if (nextStatus === 'TERMINADO' && !isSup && countActivityPhotos(a.photos) < 3) {
                            e.currentTarget.value = a.status;
                          }
                          updateStatus(a.id, nextStatus);
                        }}
                        className={`w-full cursor-pointer rounded border-0 bg-transparent px-1 py-1 text-center text-[11px] font-extrabold focus:outline-none ${
                          a.status === 'EMERGENCIA' ? 'text-white [&>option]:text-slate-900' : 'text-slate-900'
                        }`}
                      >
                        <option value="TERMINADO">TERMINADO</option>
                        <option value="PROCESO">PROCESO</option>
                        <option value="PENDIENTE">PENDIENTE</option>
                        <option value="EMERGENCIA">EMERGENCIA</option>
                        <option value="PROGRAMADO">PROGRAMADO</option>
                      </select>
                    )}
                  </td>
                  <td className="whitespace-nowrap border border-slate-200 px-1.5 py-2 text-center">
                    {(() => {
                      const pCount = countActivityPhotos(a.photos);
                      const canOpenPhotos = isSup || a.status === 'PROCESO' || a.status === 'TERMINADO' || pCount > 0;
                      const photoBtnClass = !canOpenPhotos
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-50'
                        : pCount >= 3
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : pCount > 0
                        ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100';
                      return (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!canOpenPhotos}
                            onClick={() => openPhotoModal(a, false)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${photoBtnClass}`}
                            title={
                              canOpenPhotos
                                ? 'Ver / subir fotos de evidencia (1, 2 o 3 fotos)'
                                : 'Se habilita cuando el estado de la tarea está en PROCESO'
                            }
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <span>{pCount}/3</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPartsTargetId(a.id);
                              setPartsDraft(Array.isArray(a.usedParts) ? a.usedParts.map((p) => ({ ...p })) : []);
                              setPartsReqSent(false);
                            }}
                            className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-1 text-[10px] font-extrabold transition ${
                              (a.usedParts?.length || 0) > 0
                                ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-amber-400 hover:bg-amber-50'
                            }`}
                            title="Repuestos utilizados en esta actividad / Solicitar material"
                          >
                            <Package className="h-3 w-3" />
                            <span>{a.usedParts?.length || 0}</span>
                          </button>
                          {onOpenActivityFormat && (
                            <>
                              <button
                                type="button"
                                disabled={a.status !== 'TERMINADO'}
                                onClick={() => onOpenActivityFormat(a, 'PH-R-505')}
                                className={`rounded-md border px-1.5 py-1 text-[10px] font-extrabold transition ${
                                  a.status === 'TERMINADO'
                                    ? a.linked505Id
                                      ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                                      : 'border-amber-400 bg-amber-100 text-amber-900 ring-1 ring-amber-300 hover:bg-amber-200'
                                    : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                                }`}
                                title={
                                  a.status !== 'TERMINADO'
                                    ? 'Disponible cuando la tarea esté TERMINADO'
                                    : a.linked505Id
                                    ? 'Ver OT PH-R-505 guardada y descargar PDF (solo lectura para técnicos)'
                                    : 'Generar OT PH-R-505 pre-llenada para esta tarea'
                                }
                              >
                                505{a.linked505Id ? '✓' : ''}
                              </button>
                              <button
                                type="button"
                                disabled={a.status !== 'TERMINADO'}
                                onClick={() => onOpenActivityFormat(a, 'PH-R-502')}
                                className={`rounded-md border px-1.5 py-1 text-[10px] font-extrabold transition ${
                                  a.status === 'TERMINADO'
                                    ? a.linked502Id
                                      ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                                      : 'border-amber-400 bg-amber-100 text-amber-900 ring-1 ring-amber-300 hover:bg-amber-200'
                                    : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                                }`}
                                title={
                                  a.status !== 'TERMINADO'
                                    ? 'Disponible cuando la tarea esté TERMINADO'
                                    : a.linked502Id
                                    ? 'Ver PH-R-502 guardado y descargar PDF (solo lectura para técnicos)'
                                    : 'Generar Limpieza Post-Mtto PH-R-502 pre-llenada para esta tarea'
                                }
                              >
                                502{a.linked502Id ? '✓' : ''}
                              </button>
                            </>
                          )}
                          {isSup && (
                            <>
                              <button
                                onClick={() => openEditForm(a)}
                                className="rounded p-1 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                                title="Editar"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDelete(a.id)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Eliminar"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-xs text-slate-400">
                    No hay actividades en este filtro. Usa <strong>+ Nueva Actividad</strong> o <strong>Importar Excel</strong> para cargar tu archivo de Diciembre/Noviembre.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily Progress Modal */}
      {progressTargetId && (() => {
        const target = activities.find((a) => a.id === progressTargetId);
        if (!target) return null;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            onClick={() => setProgressTargetId(null)}
          >
            <div
              className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <span className="rounded bg-agromar-100 px-2 py-0.5 text-[10px] font-extrabold text-agromar-800">
                    REGISTRAR AVANCE DIARIO
                  </span>
                  <h3 className="mt-1 text-sm font-extrabold text-slate-900">{target.activity}</h3>
                  <p className="text-[11px] text-slate-500">
                    <strong className="text-red-700">{target.line}</strong> • {target.startDate || '-'} → {target.endDate || '-'}
                  </p>
                </div>
                <button
                  onClick={() => setProgressTargetId(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={saveProgressUpdate} className="space-y-4">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">Porcentaje de avance acumulado</label>
                    <span className="text-lg font-black text-agromar-700">{progressPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={progressPercent}
                    onChange={(e) => setProgressPercent(Number(e.target.value))}
                    className="w-full accent-agromar-700"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[0, 20, 40, 50, 60, 80, 100].map((v) => (
                      <button
                        type="button"
                        key={v}
                        onClick={() => setProgressPercent(v)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                          progressPercent === v
                            ? 'border-agromar-700 bg-agromar-700 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {v}%
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {progressPercent >= 100
                      ? 'Al guardar 100%, la tarea pasará automáticamente a TERMINADO.'
                      : progressPercent > 0
                      ? 'La tarea se marcará automáticamente en PROCESO.'
                      : 'Indica cuánto avanzaste hoy en este trabajo.'}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">Fecha</label>
                    <input
                      type="date"
                      value={progressDate}
                      onChange={(e) => setProgressDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">Horas hoy (H-H)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={progressHours}
                      onChange={(e) => setProgressHours(e.target.value)}
                      placeholder="Ej: 2.5"
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-slate-600">¿Qué se avanzó hoy?</label>
                    <input
                      type="text"
                      value={progressNote}
                      onChange={(e) => setProgressNote(e.target.value)}
                      placeholder="Ej: Se montó estructura y ejes, falta cableado mañana"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* ¿Detuvo producción? (2-second visual buttons) */}
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <label className="block text-xs font-extrabold text-slate-700">
                    ¿Este trabajo detuvo producción?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setProgressStoppedProd(false);
                        setProgressDowntimeMin(0);
                      }}
                      className={`rounded-xl border py-2 text-xs font-extrabold transition ${
                        !progressStoppedProd
                          ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      🟢 NO detuvo producción
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProgressStoppedProd(true);
                        if (progressDowntimeMin === 0) setProgressDowntimeMin(30);
                      }}
                      className={`rounded-xl border py-2 text-xs font-extrabold transition ${
                        progressStoppedProd
                          ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      🔴 SÍ detuvo producción
                    </button>
                  </div>
                  {progressStoppedProd && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[15, 30, 45, 60, 120].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setProgressDowntimeMin(m)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                              progressDowntimeMin === m
                                ? 'border-rose-600 bg-rose-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-rose-50'
                            }`}
                          >
                            {m >= 60 ? `${m / 60} h (${m}m)` : `${m} min`}
                          </button>
                        ))}
                        <input
                          type="number"
                          min={0}
                          value={progressDowntimeMin || ''}
                          onChange={(e) => setProgressDowntimeMin(Math.max(0, Number(e.target.value) || 0))}
                          placeholder="Minutos"
                          className="w-20 rounded-lg border border-rose-300 bg-white px-2 py-1 text-xs font-bold text-rose-900"
                        />
                        <span className="text-[11px] font-semibold text-slate-500">min</span>
                      </div>
                      <input
                        type="text"
                        value={progressEquipment}
                        onChange={(e) => setProgressEquipment(e.target.value)}
                        placeholder="Equipo afectado (ej: Votator, Pulpeadora, Contherm) — para MTTR/MTBF"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setProgressTargetId(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-agromar-700 px-5 py-2 text-xs font-bold text-white hover:bg-agromar-800"
                  >
                    Guardar Avance ({progressPercent}%)
                  </button>
                </div>
              </form>

              {/* Daily Progress History */}
              {target.progressLog && target.progressLog.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="mb-2 text-[11px] font-extrabold uppercase text-slate-600">
                    Historial de Avances por Día ({target.progressLog.length})
                  </p>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto">
                    {target.progressLog.map((entry, i) => (
                      <div key={i} className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                        <div>
                          <span className="font-bold text-slate-800">{entry.date}</span> •{' '}
                          <span className="font-semibold text-agromar-700">{entry.technician}</span>
                          <p className="text-slate-600">{entry.note}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {entry.hours && entry.hours > 0 && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-extrabold text-emerald-800">
                              {entry.hours}h
                            </span>
                          )}
                          <span className="rounded bg-blue-100 px-2 py-0.5 font-extrabold text-blue-800">
                            {entry.percent}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Evidence Photos Modal (Inicio / Intermedio / Final) */}
      {photoTargetId && (() => {
        const target = activities.find((a) => a.id === photoTargetId);
        if (!target) return null;
        const draftCount = countActivityPhotos(photoDraft);
        const safeBase = (target.line || 'tarea').replace(/[^a-zA-Z0-9_-]/g, '_');
        const isPhotoReadOnly = !isSup && target.status === 'TERMINADO';

        return (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 pt-4 backdrop-blur-xs sm:p-6 sm:pt-8"
            onClick={() => {
              setPhotoTargetId(null);
              setPhotoPendingFinish(false);
            }}
          >
            <div
              className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-agromar-700 px-2.5 py-0.5 text-xs font-extrabold text-white">
                      <Camera className="h-3.5 w-3.5" /> Evidencia Fotográfica ({draftCount}/3)
                    </span>
                    <span className="rounded bg-red-50 px-2 py-0.5 text-xs font-extrabold text-red-700">
                      {target.line}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-extrabold text-slate-900">{target.activity}</h3>
                  <p className="text-[11px] text-slate-500">
                    En <strong>PROCESO</strong> puedes ir subiendo 1 o 2 fotos y guardar. Para marcar <strong>TERMINADO</strong> son obligatorias las <strong>3 fotos</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoTargetId(null);
                    setPhotoPendingFinish(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" /> Cerrar
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                {isPhotoReadOnly && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-900">
                    Tarea <strong>TERMINADA</strong> — Modo solo lectura. Puedes ver y descargar las evidencias fotográficas.
                  </div>
                )}
                {!isPhotoReadOnly && photoPendingFinish && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900">
                    Para dar por <strong>TERMINADO</strong> esta tarea debes subir las <strong>3 fotos obligatorias</strong>: Inicio, Intermedio y Final.
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-3">
                  {PHOTO_SLOTS.map((slot) => {
                    const item = photoDraft[slot.key];
                    const isBusy = photoUploadingSlot === slot.key;
                    return (
                      <div
                        key={slot.key}
                        className={`flex flex-col justify-between rounded-2xl border p-3 ${
                          item?.dataUrl ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div>
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-extrabold text-slate-900">{slot.label}</p>
                              <p className="text-[10px] text-slate-500">{slot.subtitle}</p>
                            </div>
                            {item?.dataUrl && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                                Lista ✓
                              </span>
                            )}
                          </div>

                          {item?.dataUrl ? (
                            <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white">
                              <img
                                src={item.dataUrl}
                                alt={slot.label}
                                onClick={() => setPhotoPreviewUrl(item.dataUrl)}
                                className="h-48 w-full cursor-zoom-in object-cover transition hover:opacity-95"
                                title="Clic para ampliar"
                              />
                            </div>
                          ) : isPhotoReadOnly ? (
                            <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-400">
                              Sin foto registrada
                            </div>
                          ) : (
                            <label className="flex h-48 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-4 text-center transition hover:border-agromar-500 hover:bg-agromar-50/30">
                              <Camera className="mb-2 h-8 w-8 text-slate-400" />
                              <span className="text-xs font-bold text-slate-700">
                                {isBusy ? 'Procesando foto...' : 'Tomar o Subir Foto'}
                              </span>
                              <span className="mt-1 text-[10px] text-slate-400">JPG / PNG desde celular o PC</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={isBusy}
                                onChange={(e) => {
                                  handleUploadPhotoSlot(slot.key, e.target.files?.[0]);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          )}
                        </div>

                        {item?.dataUrl && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                downloadPhotoFile(
                                  item.dataUrl,
                                  `${safeBase}_${slot.key}_${target.startDate || 'foto'}.jpg`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-agromar-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-agromar-800"
                            >
                              <Download className="h-3.5 w-3.5" /> Descargar
                            </button>
                            {!isPhotoReadOnly && (
                              <div className="flex items-center gap-1">
                                <label className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100">
                                  Cambiar
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      handleUploadPhotoSlot(slot.key, e.target.files?.[0]);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleRemovePhotoSlot(slot.key)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  title="Quitar foto"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {/* ¿Detuvo producción? inside Photos/Finish Modal */}
                {!isPhotoReadOnly && (photoPendingFinish || target.status !== 'TERMINADO') && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-700">
                        ¿Este trabajo detuvo producción?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoStoppedProd(false);
                            setPhotoDowntimeMin(0);
                          }}
                          className={`rounded-lg border px-3 py-1 text-xs font-extrabold ${
                            !photoStoppedProd
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          🟢 NO
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoStoppedProd(true);
                            if (photoDowntimeMin === 0) setPhotoDowntimeMin(30);
                          }}
                          className={`rounded-lg border px-3 py-1 text-xs font-extrabold ${
                            photoStoppedProd
                              ? 'border-rose-600 bg-rose-600 text-white'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          🔴 SÍ detuvo
                        </button>
                      </div>
                    </div>
                    {photoStoppedProd && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {[15, 30, 45, 60, 120].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPhotoDowntimeMin(m)}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                              photoDowntimeMin === m
                                ? 'border-rose-600 bg-rose-600 text-white'
                                : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            {m >= 60 ? `${m / 60}h` : `${m}m`}
                          </button>
                        ))}
                        <input
                          type="number"
                          min={0}
                          value={photoDowntimeMin || ''}
                          onChange={(e) => setPhotoDowntimeMin(Math.max(0, Number(e.target.value) || 0))}
                          placeholder="Min"
                          className="w-16 rounded-lg border border-rose-300 bg-white px-2 py-1 text-xs font-bold text-rose-900"
                        />
                        <input
                          type="text"
                          value={photoEquipment}
                          onChange={(e) => setPhotoEquipment(e.target.value)}
                          placeholder="Equipo afectado (para MTTR/MTBF)"
                          className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
                <div>
                  {draftCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        exportActivityPhotosPdf({
                          ...target,
                          photos: photoDraft,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      <FileText className="h-4 w-4" /> Descargar Evidencia PDF
                    </button>
                  )}
                </div>

                {!isPhotoReadOnly && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSavePhotos(false)}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      Guardar Fotos
                    </button>
                    {(photoPendingFinish || target.status !== 'TERMINADO') && (
                      <button
                        type="button"
                        disabled={draftCount < 3}
                        onClick={() => handleSavePhotos(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-700 px-4 py-2 text-xs font-bold text-white hover:bg-agromar-800 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Check className="h-4 w-4" />
                        {draftCount < 3
                          ? `Faltan ${3 - draftCount} foto(s) para Terminar`
                          : 'Guardar Fotos (3/3) y Marcar TERMINADO'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* WhatsApp 7:00 AM Automatic & Manual Notifications Modal */}
      {waModalOpen && isSup && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 pt-4 backdrop-blur-xs sm:p-6 sm:pt-8"
          onClick={() => setWaModalOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                    <Bell className="h-3.5 w-3.5" /> Avisos Automáticos 7:00 AM (WhatsApp)
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      whatsappConfig?.enabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {whatsappConfig?.enabled ? 'Automático ACTIVO (07:00 AM)' : 'Automático pausado'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Envía WhatsApp solo a los técnicos que tengan actividades programadas o en proceso ese día.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaModalOpen(false)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" /> Cerrar
              </button>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-5 py-2.5">
              <button
                type="button"
                onClick={() => setWaTab('today')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                  waTab === 'today' ? 'bg-agromar-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Send className="h-3.5 w-3.5" /> Programados del Día ({scheduledForWaDate.length} técnicos)
              </button>
              <button
                type="button"
                onClick={() => setWaTab('config')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold ${
                  waTab === 'config' ? 'bg-agromar-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Settings className="h-3.5 w-3.5" /> Configurar Envío Automático 7:00 AM
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {waTestStatus && (
                <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
                  <div>{waTestStatus}</div>
                  {waTestDetails.length > 0 && (
                    <div className="space-y-1 border-t border-emerald-200 pt-2 text-[11px] font-medium">
                      {waTestDetails.map((d, i) => (
                        <div key={i} className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <strong>{d.user}</strong> {d.phone ? `(+${d.phone})` : ''}
                          </span>
                          <span
                            className={
                              d.status === 'enviado'
                                ? 'font-bold text-emerald-700'
                                : d.status === 'error'
                                ? 'font-bold text-rose-700'
                                : 'text-amber-700'
                            }
                          >
                            {d.status === 'enviado'
                              ? '✓ Enviado'
                              : d.status === 'error'
                              ? `✗ Error: ${d.error}`
                              : 'Sin celular en servidor'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {waTab === 'today' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">
                        Consultar fecha de actividades
                      </label>
                      <input
                        type="date"
                        value={waDate}
                        onChange={(e) => setWaDate(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={waTesting || scheduledForWaDate.length === 0}
                      onClick={handleTriggerAutoSendNow}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-700 px-4 py-2 text-xs font-bold text-white hover:bg-agromar-800 disabled:opacity-45"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {waTesting ? 'Enviando vía API...' : 'Ejecutar Envío Automático Ahora (API)'}
                    </button>
                  </div>

                  {scheduledForWaDate.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500">
                      Ningún técnico tiene actividades pendientes/programadas para el <strong>{waDate}</strong>. No se enviará ningún mensaje ese día.
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {scheduledForWaDate.map((entry) => (
                        <div
                          key={entry.user.id}
                          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-extrabold text-slate-900">{entry.user.fullName}</p>
                                <p className="text-[11px] text-slate-500">
                                  {entry.tasks.length} actividad(es) programada(s)
                                </p>
                              </div>
                              {entry.fullPhone ? (
                                <span className="rounded-lg bg-emerald-50 px-2 py-1 font-mono text-[11px] font-bold text-emerald-800">
                                  +{entry.fullPhone}
                                </span>
                              ) : (
                                <span className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700">
                                  Sin celular (regístralo en Personal)
                                </span>
                              )}
                            </div>

                            <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50 p-2.5 font-sans text-[11px] leading-relaxed text-slate-700">
                              {entry.message}
                            </pre>
                          </div>

                          <div className="mt-3 flex justify-end">
                            {entry.fullPhone ? (
                              <a
                                href={`https://wa.me/${entry.fullPhone}?text=${encodeURIComponent(entry.message)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                              >
                                <MessageCircle className="h-3.5 w-3.5" /> Enviar por WhatsApp (1 clic)
                              </a>
                            ) : (
                              <span className="text-[11px] italic text-slate-400">
                                Ve a Personal y Equipos → Personal para agregar su celular
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
                    <label className="flex items-center gap-2 text-xs font-extrabold text-slate-800 sm:col-span-3">
                      <input
                        type="checkbox"
                        checked={waCfgDraft.enabled}
                        onChange={(e) => setWaCfgDraft({ ...waCfgDraft, enabled: e.target.checked })}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      Activar envío automático diario a las 7:00 AM (solo si el técnico tiene actividades ese día)
                    </label>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">Proveedor WhatsApp API</label>
                      <FilterSelect
                        value={waCfgDraft.provider}
                        onChange={(e) =>
                          setWaCfgDraft({ ...waCfgDraft, provider: e.target.value as WhatsAppNotifyConfig['provider'] })
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                      >
                        <option value="wasender">WaSenderAPI (Recomendado — tu API)</option>
                        <option value="ultramsg">UltraMsg</option>
                        <option value="meta_cloud">Meta WhatsApp Cloud API (Oficial)</option>
                        <option value="callmebot">CallMeBot (Gratis — 1 key por celular)</option>
                        <option value="manual">Solo envío manual (1 clic)</option>
                      </FilterSelect>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">Código País</label>
                      <input
                        value={waCfgDraft.countryCode}
                        onChange={(e) => setWaCfgDraft({ ...waCfgDraft, countryCode: e.target.value.replace(/\D+/g, '') })}
                        placeholder="51"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-600">Hora de Envío</label>
                      <input
                        type="time"
                        value={waCfgDraft.sendHour}
                        onChange={(e) => setWaCfgDraft({ ...waCfgDraft, sendHour: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                      />
                    </div>

                    {waCfgDraft.provider === 'wasender' && (
                      <>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">
                            WaSenderAPI Key (Bearer Token) *
                          </label>
                          <input
                            type="password"
                            value={waCfgDraft.wasenderApiKey || ''}
                            onChange={(e) => setWaCfgDraft({ ...waCfgDraft, wasenderApiKey: e.target.value })}
                            placeholder="Pega aquí tu API Key de WaSenderAPI"
                            className="w-full rounded-xl border border-emerald-400 bg-white px-3 py-2 font-mono text-xs"
                          />
                        </div>
                        <div className="sm:col-span-1">
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">Endpoint URL</label>
                          <input
                            value={waCfgDraft.wasenderUrl || 'https://www.wasenderapi.com/api/send-message'}
                            onChange={(e) => setWaCfgDraft({ ...waCfgDraft, wasenderUrl: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-[11px]"
                          />
                        </div>
                        <div className="sm:col-span-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] font-extrabold text-emerald-900">
                              Grupo WhatsApp para Solicitudes de Material (ej: Mtto Huacho)
                            </p>
                            <button
                              type="button"
                              disabled={waGroupsLoading}
                              onClick={async () => {
                                setWaGroupsLoading(true);
                                setWaGroupsMsg('');
                                try {
                                  const res = await fetch(apiUrl('/api/mtto-whatsapp-cron.php'), {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      action: 'list_groups',
                                      whatsappConfig: waCfgDraft,
                                    }),
                                  });
                                  const data = await res.json();
                                  if (data?.ok && Array.isArray(data.groups)) {
                                    setWaGroups(data.groups);
                                    const targetName = (waCfgDraft.wasenderGroupName || 'Mtto Huacho').toLowerCase();
                                    const match = data.groups.find((g: { id: string; name: string }) =>
                                      g.name.toLowerCase().includes(targetName)
                                    );
                                    if (match) {
                                      setWaCfgDraft((prev) => ({
                                        ...prev,
                                        wasenderGroupId: match.id,
                                        wasenderGroupName: match.name,
                                      }));
                                      setWaGroupsMsg(`✓ Grupo detectado: ${match.name}`);
                                    } else {
                                      setWaGroupsMsg(`Se encontraron ${data.groups.length} grupo(s). Elige uno abajo:`);
                                    }
                                  } else {
                                    setWaGroupsMsg(`⚠️ ${data?.error || 'No se pudieron obtener los grupos.'}`);
                                  }
                                } catch {
                                  setWaGroupsMsg('⚠️ No se pudo conectar con /api/mtto-whatsapp-cron.php.');
                                } finally {
                                  setWaGroupsLoading(false);
                                }
                              }}
                              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              {waGroupsLoading ? 'Buscando...' : 'Buscar Grupo (API)'}
                            </button>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[10px] font-bold text-slate-600">Nombre del Grupo</label>
                              <input
                                value={waCfgDraft.wasenderGroupName || ''}
                                onChange={(e) => setWaCfgDraft({ ...waCfgDraft, wasenderGroupName: e.target.value })}
                                placeholder="Mtto Huacho"
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] font-bold text-slate-600">Group JID (@g.us)</label>
                              <input
                                value={waCfgDraft.wasenderGroupId || ''}
                                onChange={(e) => setWaCfgDraft({ ...waCfgDraft, wasenderGroupId: e.target.value.trim() })}
                                placeholder="120363XXXXXXXXXX@g.us (opcional si usas Buscar)"
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                              />
                            </div>
                          </div>
                          {waGroups.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {waGroups.map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  onClick={() =>
                                    setWaCfgDraft((prev) => ({
                                      ...prev,
                                      wasenderGroupId: g.id,
                                      wasenderGroupName: g.name,
                                    }))
                                  }
                                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                                    waCfgDraft.wasenderGroupId === g.id
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400'
                                  }`}
                                >
                                  {g.name}
                                </button>
                              ))}
                            </div>
                          )}
                          {waGroupsMsg && <p className="text-[11px] font-semibold text-emerald-800">{waGroupsMsg}</p>}
                        </div>
                      </>
                    )}

                    {waCfgDraft.provider === 'ultramsg' && (
                      <>
                        <div className="sm:col-span-1">
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">UltraMsg Instance ID</label>
                          <input
                            value={waCfgDraft.ultramsgInstanceId || ''}
                            onChange={(e) => setWaCfgDraft({ ...waCfgDraft, ultramsgInstanceId: e.target.value })}
                            placeholder="Ej: instance12345"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">UltraMsg Token</label>
                          <input
                            type="password"
                            value={waCfgDraft.ultramsgToken || ''}
                            onChange={(e) => setWaCfgDraft({ ...waCfgDraft, ultramsgToken: e.target.value })}
                            placeholder="Token de tu instancia en ultramsg.com"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                          />
                        </div>
                      </>
                    )}

                    {waCfgDraft.provider === 'meta_cloud' && (
                      <>
                        <div className="sm:col-span-1">
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">Meta Phone Number ID</label>
                          <input
                            value={waCfgDraft.metaPhoneNumberId || ''}
                            onChange={(e) => setWaCfgDraft({ ...waCfgDraft, metaPhoneNumberId: e.target.value })}
                            placeholder="Ej: 105432198765432"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">Meta Permanent Access Token</label>
                          <input
                            type="password"
                            value={waCfgDraft.metaAccessToken || ''}
                            onChange={(e) => setWaCfgDraft({ ...waCfgDraft, metaAccessToken: e.target.value })}
                            placeholder="EAAG..."
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                          />
                        </div>
                      </>
                    )}

                    {waCfgDraft.provider === 'callmebot' && (
                      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-[11px] text-blue-900 sm:col-span-3">
                        <strong>Cómo activar CallMeBot (Gratis):</strong> Cada técnico debe enviar el mensaje{' '}
                        <code>I allow callmebot to send me messages</code> por WhatsApp al <code>+34 644 71 98 38</code>;
                        recibirá su <strong>API Key</strong> y la colocas en <strong>Personal y Equipos → Editar usuario</strong>.
                      </div>
                    )}
                  </div>

                  {/* cPanel Cron Instructions */}
                  <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-xs text-slate-100">
                    <p className="font-extrabold text-emerald-400">Comando Cron para cPanel (Todos los días a las 7:00 AM)</p>
                    <p className="mt-1 text-[11px] text-slate-300">
                      En cPanel → <strong>Trabajos Cron (Cron Jobs)</strong>: Minuto <code>0</code>, Hora <code>7</code>, Día <code>*</code>, Mes <code>*</code>, Día semana <code>*</code>:
                    </p>
                    <code className="mt-2 block overflow-x-auto rounded-lg bg-slate-800 p-2.5 font-mono text-[11px] text-amber-300">
                      /usr/local/bin/php /home/dadtvpla/public_html/mtto/api/mtto-whatsapp-cron.php &gt;/dev/null 2&gt;&amp;1
                    </code>
                    {whatsappConfig?.lastRunSummary && (
                      <p className="mt-2 text-[11px] text-emerald-300">
                        Última ejecución registrada: <strong>{whatsappConfig.lastRunSummary}</strong>
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveWaConfig}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-agromar-800"
                    >
                      <Check className="h-4 w-4" /> Guardar Configuración
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pause Reason Quick Modal (1-tap) */}
      {pauseTargetId && (() => {
        const target = activities.find((a) => a.id === pauseTargetId);
        if (!target) return null;
        const elapsed = getActivityElapsedSec(target, nowMs);
        return (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 pt-12"
            onClick={() => setPauseTargetId(null)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                    PAUSAR CRONÓMETRO • {formatTimerHMS(elapsed)}
                  </span>
                  <h3 className="mt-1 text-sm font-extrabold text-slate-900 line-clamp-2">{target.activity}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPauseTargetId(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mb-2.5 text-xs text-slate-500">Elige el motivo de la pausa (1 toque):</p>
              <div className="grid grid-cols-2 gap-2">
                {['Espera repuesto', 'Producción', 'Almuerzo', 'Fin de turno'].map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => handleConfirmPause(target.id, reason)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 hover:border-amber-400 hover:bg-amber-50"
                  >
                    ⏸ {reason}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Spare Parts Used per Activity Modal */}
      {partsTargetId && (() => {
        const target = activities.find((a) => a.id === partsTargetId);
        if (!target) return null;
        const isLocked = !isSup && target.status === 'TERMINADO';
        const totalCost = partsDraft.reduce((s, p) => s + (p.quantity || 0) * (p.unitCost || 0), 0);

        const handleSaveActivityParts = () => {
          const cleaned = partsDraft.filter((p) => p.name.trim() && p.quantity > 0);
          onSaveActivities(
            activities.map((a) => (a.id === target.id ? { ...a, usedParts: cleaned } : a))
          );
          setPartsTargetId(null);
        };

        const handleSendMaterialReq = () => {
          const cleaned = partsDraft.filter((p) => p.name.trim() && p.quantity > 0);
          onSaveActivities(
            activities.map((a) => (a.id === target.id ? { ...a, usedParts: cleaned } : a))
          );
          if (onCreateMaterialRequest && cleaned.length > 0) {
            const todayIso = new Date().toISOString().slice(0, 10);
            const matReq = {
              id: `sol-${Date.now()}`,
              code: `SOL-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
              date: todayIso,
              requestedBy: currentUser.fullName,
              line: target.line,
              equipmentName: target.equipmentName,
              activityId: target.id,
              activityTitle: target.activity,
              priority: target.priority || 'MEDIA',
              status: 'PENDIENTE' as const,
              items: cleaned.map((p) => ({
                sparePartId: p.sparePartId,
                nisiraCode: p.nisiraCode,
                name: p.name,
                quantity: p.quantity,
                unit: p.unit || 'UND',
                estimatedCost: p.unitCost,
              })),
              notes: `Solicitado desde actividad: ${target.activity}`,
              updatedAt: new Date().toISOString(),
            };
            onCreateMaterialRequest(matReq);
            setPartsReqSent(true);

            // Enviar notificación automática al grupo de WhatsApp "Mtto Huacho"
            if (whatsappConfig?.provider !== 'manual') {
              fetch(apiUrl('/api/mtto-whatsapp-cron.php'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'notify_material_request',
                  request: matReq,
                  whatsappConfig: {
                    ...whatsappConfig,
                    wasenderGroupName: whatsappConfig?.wasenderGroupName || 'Mtto Huacho',
                  },
                }),
              })
                .then((r) => r.json())
                .then((data) => {
                  if (data?.ok) {
                    setImportMsg(`✓ Solicitud ${matReq.code} guardada y enviada al grupo "${data.groupName || 'Mtto Huacho'}" por WhatsApp.`);
                  } else if (data?.error) {
                    setImportMsg(`✓ Solicitud ${matReq.code} guardada. WhatsApp grupo: ${data.error}`);
                  }
                  setTimeout(() => setImportMsg(''), 8000);
                })
                .catch(() => {
                  // Silencioso en modo local sin PHP
                });
            }
          }
          setPartsTargetId(null);
        };

        return (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-3 pt-8 backdrop-blur-xs"
            onClick={() => setPartsTargetId(null)}
          >
            <div
              className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                    REPUESTOS Y MATERIALES DE LA ACTIVIDAD
                  </span>
                  <h3 className="mt-1 text-sm font-extrabold text-slate-900">{target.activity}</h3>
                  <p className="text-[11px] text-slate-500">
                    {target.line} {target.equipmentName ? `• ${target.equipmentName}` : ''} • Al guardar se descuenta automáticamente del stock NISIRA.
                  </p>
                </div>
                <button type="button" onClick={() => setPartsTargetId(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {partsReqSent && (
                <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                  ✓ Solicitud de materiales enviada al módulo Equipos y Repuestos → Solicitudes.
                </div>
              )}

              {!isLocked && (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  {spareParts.length > 0 && (
                    <SparePartPicker
                      items={spareParts}
                      onSelect={(sel) => {
                        setPartsDraft((prev) => [
                          ...prev,
                          {
                            sparePartId: sel.id,
                            nisiraCode: sel.nisiraCode,
                            name: `${sel.nisiraCode} - ${sel.name}`,
                            quantity: 1,
                            unit: sel.unit || 'UND',
                            unitCost: sel.unitCost,
                            date: new Date().toISOString().slice(0, 10),
                            recordedBy: currentUser.fullName,
                            notes: '',
                          },
                        ]);
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPartsDraft((prev) => [
                        ...prev,
                        {
                          name: '',
                          quantity: 1,
                          unit: 'UND',
                          date: new Date().toISOString().slice(0, 10),
                          recordedBy: currentUser.fullName,
                          notes: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-agromar-700 px-3 py-2 text-xs font-bold text-white hover:bg-agromar-800"
                  >
                    <Plus className="h-3.5 w-3.5" /> Agregar Manual
                  </button>
                </div>
              )}

              {partsDraft.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 py-6 text-center text-xs text-slate-400">
                  No hay repuestos registrados para esta actividad.
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {partsDraft.map((sp, idx) => (
                    <div key={idx} className="grid grid-cols-12 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2">
                      <input
                        disabled={isLocked}
                        value={sp.name}
                        onChange={(e) => {
                          const next = [...partsDraft];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setPartsDraft(next);
                        }}
                        placeholder="Descripción / Código repuesto"
                        className="col-span-5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                      <input
                        disabled={isLocked || sp.stockDeducted}
                        type="number"
                        min="0"
                        step="0.5"
                        value={sp.quantity}
                        onChange={(e) => {
                          const next = [...partsDraft];
                          next[idx] = { ...next[idx], quantity: Math.max(0, Number(e.target.value) || 0) };
                          setPartsDraft(next);
                        }}
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-bold"
                      />
                      <UnitOfMeasureInput
                        disabled={isLocked}
                        value={sp.unit}
                        spareParts={spareParts}
                        onChange={(unit) => {
                          const next = [...partsDraft];
                          next[idx] = { ...next[idx], unit };
                          setPartsDraft(next);
                        }}
                        className="col-span-2"
                      />
                      <input
                        disabled={isLocked}
                        type="number"
                        min="0"
                        step="0.01"
                        value={sp.unitCost ?? ''}
                        onChange={(e) => {
                          const next = [...partsDraft];
                          next[idx] = { ...next[idx], unitCost: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value) || 0) };
                          setPartsDraft(next);
                        }}
                        placeholder="S/ u."
                        title="Costo unitario (S/)"
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-right text-xs"
                      />
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => setPartsDraft(partsDraft.filter((_, i) => i !== idx))}
                          className="col-span-1 flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 py-1.5 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="text-xs font-bold text-slate-700">
                  Costo estimado: <span className="text-agromar-800">S/ {totalCost.toFixed(2)}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPartsTargetId(null)}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    Cerrar
                  </button>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={onCreateMaterialRequest && partsDraft.length > 0 ? handleSendMaterialReq : handleSaveActivityParts}
                      className="rounded-xl bg-agromar-700 px-4 py-2 text-xs font-bold text-white hover:bg-agromar-800"
                    >
                      Solicitar Material y Guardar
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Fullscreen Photo Zoom Lightbox */}
      {photoPreviewUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setPhotoPreviewUrl(null)}
        >
          <img
            src={photoPreviewUrl}
            alt="Vista ampliada"
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
          <button
            type="button"
            onClick={() => setPhotoPreviewUrl(null)}
            className="fixed right-5 top-5 rounded-full bg-white/90 p-2 text-slate-900 shadow-lg hover:bg-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
};
