import React, { useMemo, useRef, useState } from 'react';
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
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import ExcelJS from 'exceljs';
import { ActivityPhotos, ActivityRecord, ActivityStatus, MaintenanceType, User } from '../types';
import { PLANT_LINES, isActivityAssignedToUser, isSupervisorUser } from '../data/catalog';
import { exportActivitiesExcel } from '../services/exportExcel';
import { exportActivitiesPdf, exportActivityPhotosPdf } from '../services/exportPdf';

interface ActivitiesPageProps {
  activities: ActivityRecord[];
  users: User[];
  lines: string[];
  currentUser: User;
  onSaveActivities: (next: ActivityRecord[]) => void;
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

const WEEKS = ['TODAS', 'SEMANA N°1', 'SEMANA N°2', 'SEMANA N°3', 'SEMANA N°4', 'SIN FECHA'];

const WEEK_RANGES: Record<string, string> = {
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

  const rawWords = norm.split(' ');
  for (const u of users) {
    const uUser = normalizeNameStr(u.username);
    const uFull = normalizeNameStr(u.fullName);
    const uWords = uFull.split(' ').filter((w) => w.length >= 3);
    if (norm === uFull || norm === uUser) return formatShortUsername(u);
    if (rawWords.length === 1 && rawWords[0].length >= 3) {
      const token = rawWords[0];
      if (uUser === token || uWords.includes(token)) return formatShortUsername(u);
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
  users,
  lines,
  currentUser,
  onSaveActivities,
}) => {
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
  const [progressNote, setProgressNote] = useState<string>('');
  const [progressDate, setProgressDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [photoTargetId, setPhotoTargetId] = useState<string | null>(null);
  const [photoDraft, setPhotoDraft] = useState<ActivityPhotos>({});
  const [photoPendingFinish, setPhotoPendingFinish] = useState(false);
  const [photoUploadingSlot, setPhotoUploadingSlot] = useState<PhotoSlotKey | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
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
    line: 'MARACUYA1',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    assignedPersonnel: [currentUser.fullName] as string[],
    observation: '',
    purchaseService: '',
    purchaseStatus: 'NO APLICA' as ActivityRecord['purchaseStatus'],
    status: 'PROGRAMADO' as ActivityStatus,
    maintenanceType: 'PREVENTIVO' as MaintenanceType,
    week: 'SEMANA N°4',
  });

  const isSup = isSupervisorUser(currentUser);

  const visibleActivities = useMemo(() => {
    if (isSup) return activities;
    return activities.filter((a) => isActivityAssignedToUser(a.assignedPersonnel, currentUser));
  }, [activities, currentUser, isSup]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([getCurrentMonthYM()]);
    visibleActivities.forEach((a) => {
      if (a.month && /^\d{4}-\d{2}$/.test(a.month)) set.add(a.month);
    });
    return Array.from(set).sort().reverse();
  }, [visibleActivities]);

  const monthLabel = formatMonthLabel(selectedMonth);

  const monthScoped = useMemo(() => {
    return visibleActivities.filter((a) => {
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
    monthScoped,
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
      line: 'MARACUYA1',
      startDate: `${selectedMonth === 'ALL' ? '2026-12' : selectedMonth}-01`,
      endDate: `${selectedMonth === 'ALL' ? '2026-12' : selectedMonth}-01`,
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
      startDate: a.startDate,
      endDate: a.endDate,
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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.activity.trim()) return;
    const monthVal = form.startDate ? form.startDate.slice(0, 7) : selectedMonth === 'ALL' ? '2026-12' : selectedMonth;

    if (editingId) {
      onSaveActivities(
        activities.map((a) =>
          a.id === editingId
            ? {
                ...a,
                month: monthVal,
                week: form.week,
                activity: form.activity.trim(),
                startDate: form.startDate,
                endDate: form.endDate,
                line: form.line,
                assignedPersonnel: form.assignedPersonnel.length > 0 ? form.assignedPersonnel : [currentUser.fullName],
                observation: form.observation,
                purchaseService: form.purchaseService,
                purchaseStatus: form.purchaseStatus,
                status: form.status,
                maintenanceType: form.maintenanceType,
              }
            : a
        )
      );
    } else {
      const newItem: ActivityRecord = {
        id: `act-${Date.now()}`,
        month: monthVal,
        week: form.week,
        activity: form.activity.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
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
    setProgressNote('');
    setProgressDate(new Date().toISOString().slice(0, 10));
  };

  const openPhotoModal = (a: ActivityRecord, requireFinish = false) => {
    setPhotoTargetId(a.id);
    setPhotoDraft({ ...(a.photos || {}) });
    setPhotoPendingFinish(requireFinish);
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
    onSaveActivities(
      activities.map((a) => {
        if (a.id !== photoTargetId) return a;
        return {
          ...a,
          photos: { ...photoDraft },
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

    onSaveActivities(
      activities.map((a) => {
        if (a.id !== progressTargetId) return a;
        let nextStatus: ActivityStatus = a.status;
        if (pct >= 100) nextStatus = 'TERMINADO';
        else if (pct > 0 && (a.status === 'PROGRAMADO' || a.status === 'PENDIENTE')) nextStatus = 'PROCESO';
        const nextLog = [
          {
            date: progressDate,
            percent: pct,
            technician: currentUser.fullName,
            note: progressNote.trim() || `Avance actualizado al ${pct}%`,
          },
          ...(a.progressLog || []),
        ];
        return {
          ...a,
          progress: pct,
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
    onSaveActivities(
      activities.map((a) =>
        a.id === id
          ? {
              ...a,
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
              <button
                onClick={handleRemoveDuplicates}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
                title="Elimina actividades repetidas conservando los avances registrados"
              >
                <Sparkles className="h-4 w-4 text-amber-600" /> Quitar Duplicados
              </button>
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

      {/* Month & Week Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <select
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
          </select>
          <div className="flex flex-wrap gap-1">
            {WEEKS.map((w) => (
              <button
                key={w}
                onClick={() => setSelectedWeek(w)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                  selectedWeek === w
                    ? 'bg-[#2E75B6] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar actividad, línea, técnico..."
              className="w-52 rounded-xl border border-slate-200 py-1.5 pl-8 pr-2 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold"
          >
            <option value="ALL">Todos ({monthScoped.length})</option>
            <option value="TERMINADO">TERMINADO</option>
            <option value="PROCESO">PROCESO</option>
            <option value="PENDIENTE">PENDIENTE</option>
            <option value="EMERGENCIA">EMERGENCIA</option>
            <option value="PROGRAMADO">PROGRAMADO</option>
          </select>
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                placeholder="Ej: Cambio de sellos rotativos del pasteurizador Contherm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">SEMANA</label>
              <select
                value={form.week}
                onChange={(e) => setForm({ ...form, week: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                {WEEKS.filter((w) => w !== 'TODAS').map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">LÍNEA</label>
              <select
                value={form.line}
                onChange={(e) => setForm({ ...form, line: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                {lines.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">FECHA INICIO</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">FECHA FIN</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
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
              <select
                value={form.purchaseStatus}
                onChange={(e) => setForm({ ...form, purchaseStatus: e.target.value as any })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                <option value="NO APLICA">NO APLICA</option>
                <option value="PENDIENTE">PENDIENTE</option>
                <option value="EN COTIZACION">EN COTIZACIÓN</option>
                <option value="COMPRADO">COMPRADO</option>
                <option value="EJECUTADO">EJECUTADO</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">ESTADO DE TAREA</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ActivityStatus })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                <option value="PROGRAMADO">PROGRAMADO</option>
                <option value="PROCESO">PROCESO</option>
                <option value="PENDIENTE">PENDIENTE</option>
                <option value="TERMINADO">TERMINADO</option>
                <option value="EMERGENCIA">EMERGENCIA</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">TIPO</label>
              <select
                value={form.maintenanceType}
                onChange={(e) => setForm({ ...form, maintenanceType: e.target.value as MaintenanceType })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                <option value="PREVENTIVO">PREVENTIVO</option>
                <option value="CORRECTIVO">CORRECTIVO</option>
                <option value="EMERGENCIA">EMERGENCIA</option>
                <option value="PREDICTIVO">PREDICTIVO</option>
              </select>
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
              className="rounded-xl bg-agromar-700 px-5 py-2 text-xs font-bold text-white hover:bg-agromar-800"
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
        <div className="bg-[#2E75B6] px-4 py-1.5 text-xs font-extrabold text-white">
          {WEEK_RANGES[selectedWeek] || selectedWeek}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-[#305496] text-[11px] uppercase text-white">
              <tr>
                <th className="border border-slate-300 px-2 py-2.5 text-center">N°</th>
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
                  <select
                    value={effectiveDateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="mt-1 w-full rounded bg-white/95 px-1 py-0.5 text-[10px] font-bold text-slate-900"
                  >
                    <option value="ALL">Todas</option>
                    {availableDates.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                    <option value="NONE">Sin fecha (-)</option>
                  </select>
                </th>
                <th className="border border-slate-300 px-2 py-2 text-center">
                  <div>LÍNEA</div>
                  <select
                    value={effectiveLineFilter}
                    onChange={(e) => setLineFilter(e.target.value)}
                    className="mt-1 w-full rounded bg-white/95 px-1 py-0.5 text-[10px] font-bold text-slate-900"
                  >
                    <option value="ALL">Todas</option>
                    {availableLines.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-center">FECHA FIN</th>
                <th className="border border-slate-300 px-2 py-2">
                  <div>PERSONAL ASIGNADO</div>
                  {isSup && (
                    <select
                      value={effectivePersonFilter}
                      onChange={(e) => setPersonFilter(e.target.value)}
                      className="mt-1 w-full rounded bg-white/95 px-1 py-0.5 text-[10px] font-bold text-slate-900"
                    >
                      <option value="ALL">Todos</option>
                      {availablePersons.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  )}
                </th>
                <th className="border border-slate-300 px-2.5 py-2.5">OBSERVACIÓN</th>
                <th className="border border-slate-300 px-2.5 py-2.5 text-center">ESTADO COMPRA/SERV.</th>
                <th className="min-w-[108px] border border-slate-300 px-1.5 py-2.5 text-center">% AVANCE</th>
                <th className="min-w-[126px] border border-slate-300 px-1.5 py-2 text-center">
                  <div>ESTADO DE TAREA</div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="mt-1 w-full rounded bg-white/95 px-1 py-0.5 text-[10px] font-bold text-slate-900"
                  >
                    <option value="ALL">Todos ({monthScoped.length})</option>
                    <option value="TERMINADO">TERMINADO</option>
                    <option value="PROCESO">PROCESO</option>
                    <option value="PENDIENTE">PENDIENTE</option>
                    <option value="EMERGENCIA">EMERGENCIA</option>
                    <option value="PROGRAMADO">PROGRAMADO</option>
                  </select>
                </th>
                <th className="min-w-[132px] border border-slate-300 px-2 py-2.5 text-center">FOTOS / ACC.</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a, idx) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="border border-slate-200 px-2 py-2 text-center font-bold text-slate-500">{idx + 1}</td>
                  <td className="border border-slate-200 px-3 py-2 font-medium text-slate-900">{a.activity}</td>
                  <td className="whitespace-nowrap border border-slate-200 px-2 py-2 text-center text-slate-700">
                    {a.startDate || '-'}
                  </td>
                  <td className="whitespace-nowrap border border-slate-200 px-2 py-2 text-center font-extrabold text-red-700">
                    {a.line}
                  </td>
                  <td className="whitespace-nowrap border border-slate-200 px-2 py-2 text-center text-slate-700">
                    {a.endDate || '-'}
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
                      if (isLockedForTech) {
                        return (
                          <div className="flex w-full flex-col gap-1 p-1 text-left">
                            <div className="flex items-center justify-between text-[11px] font-extrabold">
                              <span className={textColor}>{pct}%</span>
                              <span className="text-[9px] font-bold text-slate-400">Cerrado</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                            </div>
                            {a.progressLog && a.progressLog.length > 0 && (
                              <span className="text-[9px] text-slate-400">
                                {a.progressLog.length} reg. • últ. {a.progressLog[0].date}
                              </span>
                            )}
                          </div>
                        );
                      }
                      return (
                        <button
                          type="button"
                          onClick={() => openProgressModal(a)}
                          className="group flex w-full flex-col gap-1 rounded-lg p-1 text-left transition hover:bg-agromar-50"
                          title="Clic para registrar avance del día"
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
                          {a.progressLog && a.progressLog.length > 0 && (
                            <span className="text-[9px] text-slate-400">
                              {a.progressLog.length} reg. • últ. {a.progressLog[0].date}
                            </span>
                          )}
                        </button>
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
                        onChange={(e) => updateStatus(a.id, e.target.value as ActivityStatus)}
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
                  <td colSpan={11} className="py-10 text-center text-xs text-slate-400">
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

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">Fecha</label>
                    <input
                      type="date"
                      value={progressDate}
                      onChange={(e) => setProgressDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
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
                        <span className="shrink-0 rounded bg-blue-100 px-2 py-0.5 font-extrabold text-blue-800">
                          {entry.percent}%
                        </span>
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
