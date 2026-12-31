import React, { useState } from 'react';
import { ArrowLeft, Save, FileSpreadsheet, FileText, Plus, Trash2, Check, Camera, Clock, Package, Search } from 'lucide-react';
import { ActivityPhotos, ActivityRecord, EquipmentItem, FormatMetaOverride, OfficialFormRecord, OfficialFormatCode, SparePartItem, SparePartUsage, User, WorkOrderPriority } from '../types';
import {
  FORMAT_BY_CODE,
  PLANT_LINES,
  PH_R_505_TOOLS,
  PH_R_502_EQUIPMENTS,
  PH_R_502_PARTS,
  PH_R_502_MATERIALS,
  PH_R_503_SECTIONS,
  PH_R_509_EVAPORATORS,
  PH_R_509_PARTS,
  PH_R_509_MATERIALS,
  PH_R_041_COLUMNS,
  PH_R_508_ITEMS,
  PH_R_504_GROUPS,
  PH_R_506_ITEMS,
  PH_R_518_ITEMS,
  PH_R_513_ZONES,
  PH_R_514_ZONES,
  PH_R_515_ZONES,
  PH_R_516_POINTS,
  PH_R_510_MACHINE_TYPES,
  ROLE_LABELS,
  canSignSlot,
  isActivityAssignedToUser,
  isSupervisorUser,
} from '../data/catalog';
import { SignaturePad } from '../components/SignaturePad';
import { StatusBadge } from '../components/StatusBadge';
import { exportOfficialFormExcel } from '../services/exportExcel';
import { exportOfficialFormPdf } from '../services/exportPdf';

interface FormatEditorPageProps {
  code: OfficialFormatCode;
  existing?: OfficialFormRecord;
  sourceActivity?: ActivityRecord;
  currentUser: User;
  users: User[];
  lines: string[];
  equipmentList?: EquipmentItem[];
  sparePartsCatalog?: SparePartItem[];
  metaOverride?: FormatMetaOverride;
  existingCount: number;
  onSave: (record: OfficialFormRecord, syncToPlan519?: boolean) => void;
  onSaveUserSignature: (dataUrl: string) => void;
  onBack: () => void;
}

function compressPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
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
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}

function buildDefaultPayload(code: OfficialFormatCode, user: User): Record<string, any> {
  const today = new Date().toISOString().slice(0, 10);
  switch (code) {
    case 'PH-R-505':
      return {
        tipo: 'PREVENTIVO',
        linea: 'PULPAS',
        prioridad: 'MEDIA' as WorkOrderPriority,
        fechaInicio: today,
        horaInicio: '',
        fechaFin: today,
        horaFin: '',
        horasHombre: '',
        repuestos: [] as SparePartUsage[],
        evidenciasFotos: {} as ActivityPhotos,
        trabajosARealizar: '',
        descripcionTarea: '',
        herramientas: [] as string[],
        observaciones: [{ num: 1, fecha: today, hora: new Date().toTimeString().slice(0, 5), realizadoPor: user.fullName, detalle: '' }],
      };
    case 'PH-R-502':
      return { areaProceso: 'PULPAS', equipos: [] as string[], partes: [] as string[], materiales: [] as string[], observaciones: '' };
    case 'PH-R-503':
      return {
        equipo: '',
        serieEquipo: '',
        fabricante: '',
        motorMarcaModelo: '',
        motorSerie: '',
        potencia: '',
        checklist: PH_R_503_SECTIONS.flatMap((s) => s.items.map((it) => ({ item: it.num, etapa: s.section, descripcion: it.text, estado: 'OK' }))),
      };
    case 'PH-R-516':
      return {
        mes: 'DICIEMBRE 2026',
        registros: PH_R_516_POINTS.map((pt) => ({ equipo: pt.equipment, punto: pt.point, frec: pt.freq, dia: new Date().getDate(), ejecutado: 'NO', observacion: '' })),
        observaciones: '',
      };
    case 'PH-R-509':
      return { evaporadores: [] as string[], partes: [] as string[], materiales: [] as string[], observaciones: '' };
    case 'PH-R-041':
      return {
        turno: 'MAÑANA',
        lecturas: [
          {
            hora: '08:00',
            ...Object.fromEntries(PH_R_041_COLUMNS.map((c) => [c, ''])),
          },
        ],
        observaciones: '',
      };
    case 'PH-R-513':
      return {
        turno: 'DIA',
        tipoMantenimiento: 'Mantenimiento Preventivo',
        zonaSeleccionada: PH_R_513_ZONES[0].zone,
        inspecciones: PH_R_513_ZONES.flatMap((z) =>
          z.equipments.map((eq) => ({ zona: z.zone, equipo: eq, status: 'CONFORME', observacion: '' }))
        ),
      };
    case 'PH-R-508':
      return {
        area: 'EXTRACCION / ENVASADO',
        turno: 'MAÑANA',
        momento: 'INICIO DE PROCESO',
        verificaciones: PH_R_508_ITEMS.map((i) => ({ grupo: i.group, equipo: i.name, medida: i.spec, estado: 'CONFORME', observacion: '' })),
      };
    case 'PH-R-504':
      return {
        semana: 'S52',
        puntos: PH_R_504_GROUPS.flatMap((g) => g.points.map((pt) => ({ servicio: g.service, punto: pt, estado: 'OK', observacion: '' }))),
        observaciones: '',
      };
    case 'PH-R-506':
      return {
        semana: 'S48',
        items: PH_R_506_ITEMS.map((item, idx) => ({ item: idx + 1, trabajo: item, codigo: 'IP', observacion: '' })),
        observaciones: '',
      };
    case 'PH-R-518':
      return {
        semana: 'S48',
        items: PH_R_518_ITEMS.map((item, idx) => ({ item: idx + 1, area: item, codigo: 'M', observacion: '' })),
        observaciones: '',
      };
    case 'PH-R-514':
      return {
        zonas: PH_R_514_ZONES.map((z) => ({ ubicacion: z, material: 'PLÁSTICO DURO / VIDRIO', status: 'CONFORME', observacion: '', accionCorrectiva: '' })),
      };
    case 'PH-R-515':
      return {
        zonaFiltro: PH_R_515_ZONES[0].zone,
        luminarias: PH_R_515_ZONES.flatMap((z) =>
          Array.from({ length: z.to - z.from + 1 }, (_, i) => ({
            numero: z.from + i,
            zona: z.zone,
            estado: 'OK',
            observacion: '',
          }))
        ),
        otrasObservaciones: '',
      };
    case 'PH-R-510':
      return {
        area: 'EXTRACCION',
        movimiento: 'INTERNO',
        autorizadoPor: 'GENARO CASTRO',
        supervisadoPor: 'SSOMA',
        tiposMaquina: [] as string[],
        detalles: [{ hora: '09:00', descripcion: '', cantidad: 1, observaciones: '' }],
      };
    case 'PH-R-511':
      return {
        condicion: 'NEW',
        autorizadoPor: 'GENARO CASTRO',
        cliente: 'AGROMAR INDUSTRIAL S.A.',
        modelo: '',
        serie: '',
        nombreEquipo: '',
        mca: '',
        mop: '',
        voltaje: '440V',
        kw: '',
        hp: '',
      };
    case 'PH-R-512':
      return {
        condicion: 'MANTENIMIENTO',
        area: 'EXTRACCION',
        autorizadoPor: 'GENARO CASTRO',
        cliente: 'AGROMAR INDUSTRIAL S.A.',
        modelo: '',
        serie: '',
        nombreEquipo: '',
        voltaje: '',
        intensidad: '',
        potencia: '',
        balastro: '',
        descripcion: '',
      };
    case 'PH-R-001':
      return {
        tipoEvento: 'Charla diaria',
        tema: '',
        duracion: '15 min',
        lugar: 'Taller de Mantenimiento',
        instructor: user.fullName,
        cargoInstructor: ROLE_LABELS[user.role],
        asistentes: [{ num: 1, area: 'Mantenimiento', dni: '', apellidosNombres: '', asistio: 'SI' }],
      };
  }
}

function calculateManHours(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
  participants: number
): { durationHours: number; manHours: number } | null {
  if (!startDate || !startTime || !endDate || !endTime || participants < 1) return null;
  const start = Date.parse(`${startDate}T${startTime}`);
  const end = Date.parse(`${endDate}T${endTime}`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  const minutes = (end - start) / 60000;
  return {
    durationHours: Math.round((minutes / 60) * 100) / 100,
    manHours: Math.round((minutes * participants / 60) * 100) / 100,
  };
}

function getTimerStartLocal(iso?: string): { date: string; time: string } | null {
  if (!iso) return null;
  const value = new Date(iso);
  if (!Number.isFinite(value.getTime())) return null;
  const pad = (part: number) => String(part).padStart(2, '0');
  return {
    date: `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`,
    time: `${pad(value.getHours())}:${pad(value.getMinutes())}`,
  };
}

function calculateTimerManHours(seconds: number, participants: number): { durationHours: number; manHours: number } | null {
  if (!Number.isFinite(seconds) || seconds < 0 || participants < 1) return null;
  return {
    durationHours: Math.round((seconds / 3600) * 100) / 100,
    manHours: Math.round((seconds * participants / 3600) * 100) / 100,
  };
}

export const FormatEditorPage: React.FC<FormatEditorPageProps> = ({
  code,
  existing,
  sourceActivity,
  currentUser,
  users,
  lines,
  equipmentList = [],
  sparePartsCatalog = [],
  metaOverride,
  existingCount,
  onSave,
  onSaveUserSignature,
  onBack,
}) => {
  const baseMeta = FORMAT_BY_CODE[code];
  const meta = {
    ...baseMeta,
    docOrigin: metaOverride?.docOrigin || baseMeta.docOrigin,
    version: metaOverride?.version || baseMeta.version,
    editionDate: metaOverride?.editionDate || baseMeta.editionDate,
    approvedBy: metaOverride?.approvedBy || baseMeta.approvedBy,
  };
  const today = new Date().toISOString().slice(0, 10);

  const isSup = isSupervisorUser(currentUser);
  const isReadOnly = Boolean(existing) && !isSup;
  const usesActivityTimer = Boolean(sourceActivity && (
    sourceActivity.timerStartedAt || (sourceActivity.timerElapsedSeconds ?? 0) > 0
  ));
  const timerStart = getTimerStartLocal(sourceActivity?.timerStartedAt);

  const mapLineToArea = (raw?: string): string => {
    const up = (raw || '').toUpperCase();
    if (up.includes('NARANJA')) return 'NARANJA';
    if (up.includes('KION')) return 'KION';
    if (up.includes('PIÑA') || up.includes('PINA')) return 'PIÑA';
    if (up.includes('PULPA') || up.includes('MARACUYA') || up.includes('MANGO')) return 'PULPAS';
    return raw || 'PULPAS';
  };

  const [date, setDate] = useState(existing?.date || (usesActivityTimer ? timerStart?.date : '') || sourceActivity?.startDate || (sourceActivity ? today : ''));
  const [line, setLine] = useState(existing?.line || sourceActivity?.line || '');
  const [equipment, setEquipment] = useState(existing?.equipment || sourceActivity?.equipmentName || '');
  const [title, setTitle] = useState(existing?.title || sourceActivity?.activity || meta.shortName);
  const [assignedUserIds, setAssignedUserIds] = useState<string[]>(() => {
    if (existing?.assignedUserIds && existing.assignedUserIds.length > 0) return existing.assignedUserIds;
    if (sourceActivity?.assignedPersonnel && sourceActivity.assignedPersonnel.length > 0) {
      const matched = users
        .filter((u) => u.active && !isSupervisorUser(u) && isActivityAssignedToUser(sourceActivity.assignedPersonnel, u, users))
        .map((u) => u.id);
      if (matched.length > 0) return matched;
    }
    return isSupervisorUser(currentUser) ? [] : [currentUser.id];
  });
  const [payload, setPayload] = useState<Record<string, any>>(() => {
    if (existing?.payload) {
      if (code === 'PH-R-505' && sourceActivity) {
        const curPhotos: ActivityPhotos = existing.payload.evidenciasFotos || {};
        const mergedPhotos: ActivityPhotos = {
          inicio: curPhotos.inicio || sourceActivity.photos?.inicio,
          intermedio: curPhotos.intermedio || sourceActivity.photos?.intermedio,
          final: curPhotos.final || sourceActivity.photos?.final,
        };
        return {
          ...existing.payload,
          prioridad: existing.payload.prioridad || sourceActivity.priority || 'MEDIA',
          fechaInicio: existing.payload.fechaInicio || sourceActivity.startDate || existing.date || today,
          horaInicio: existing.payload.horaInicio ?? sourceActivity.startTime ?? '',
          fechaFin: existing.payload.fechaFin || sourceActivity.endDate || sourceActivity.startDate || existing.date || today,
          horaFin: existing.payload.horaFin ?? sourceActivity.endTime ?? '',
          horasHombre:
            existing.payload.horasHombre !== undefined && existing.payload.horasHombre !== ''
              ? existing.payload.horasHombre
              : sourceActivity.hoursWorked ?? '',
          repuestos:
            Array.isArray(existing.payload.repuestos) && existing.payload.repuestos.length > 0
              ? existing.payload.repuestos
              : Array.isArray(sourceActivity.usedParts)
              ? sourceActivity.usedParts
              : [],
          evidenciasFotos: mergedPhotos,
        };
      }
      return existing.payload;
    }
    const base = buildDefaultPayload(code, currentUser);
    if (!sourceActivity) return base;
    if (code === 'PH-R-505') {
      const isCorr = sourceActivity.maintenanceType === 'CORRECTIVO' || sourceActivity.maintenanceType === 'EMERGENCIA';
      const inferredPriority: WorkOrderPriority =
        sourceActivity.priority ||
        (sourceActivity.status === 'EMERGENCIA' || sourceActivity.maintenanceType === 'EMERGENCIA' ? 'CRITICA' : 'MEDIA');
      return {
        ...base,
        tipo: isCorr ? 'CORRECTIVO' : 'PREVENTIVO',
        linea: mapLineToArea(sourceActivity.line),
        prioridad: inferredPriority,
        fechaInicio: timerStart?.date || sourceActivity.startDate || today,
        horaInicio: usesActivityTimer ? (timerStart?.time || sourceActivity.startTime || '') : '',
        fechaFin: sourceActivity.endDate || sourceActivity.startDate || today,
        horaFin: usesActivityTimer ? (sourceActivity.endTime || '') : '',
        horasHombre: usesActivityTimer && typeof sourceActivity.hoursWorked === 'number' ? sourceActivity.hoursWorked : '',
        repuestos:
          Array.isArray(sourceActivity.usedParts) && sourceActivity.usedParts.length > 0
            ? sourceActivity.usedParts
            : sourceActivity.purchaseService?.trim()
            ? [{ name: sourceActivity.purchaseService.trim(), quantity: 1, unit: 'UND', notes: '' }]
            : [],
        evidenciasFotos: sourceActivity.photos ? { ...sourceActivity.photos } : {},
        trabajosARealizar: sourceActivity.activity,
        descripcionTarea: sourceActivity.observation || '',
      };
    }
    if (code === 'PH-R-502') {
      return {
        ...base,
        areaProceso: mapLineToArea(sourceActivity.line),
        observaciones: `Post-mantenimiento: ${sourceActivity.activity}`,
      };
    }
    return base;
  });
  const [signatures, setSignatures] = useState(existing?.signatures || {});
  const [syncPlan519, setSyncPlan519] = useState(code === 'PH-R-505' && !existing);
  const [savedNotice, setSavedNotice] = useState(false);
  const [lastSavedRecord, setLastSavedRecord] = useState<OfficialFormRecord | null>(null);
  const [validationError, setValidationError] = useState('');
  const [toolSearch, setToolSearch] = useState('');
  const normalizedToolSearch = toolSearch.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const filteredTools = PH_R_505_TOOLS.filter((tool) =>
    tool.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(normalizedToolSearch)
  );
  const calculatedManHours = code === 'PH-R-505' && !isReadOnly
    ? usesActivityTimer && sourceActivity
      ? calculateTimerManHours(sourceActivity.timerElapsedSeconds ?? 0, assignedUserIds.length)
      : calculateManHours(
        payload.fechaInicio,
        payload.horaInicio,
        payload.fechaFin,
        payload.horaFin,
        assignedUserIds.length
      )
    : null;

  const toggleParticipant = (uid: string) => {
    setAssignedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const correlative =
    existing?.correlative || `${code}-${new Date().getFullYear()}-${String(existingCount + 1).padStart(4, '0')}`;

  const computeStatus = (sigs: typeof signatures) => {
    const hasTech = Boolean(sigs.realizado);
    const hasSup = Boolean(sigs.revisado);
    const totalSigned = Object.values(sigs).filter(Boolean).length;
    if (hasTech && hasSup) return 'APROBADO' as const;
    if (totalSigned >= meta.signatureSlots.length && totalSigned > 0) return 'APROBADO' as const;
    if (totalSigned > 0) return 'PENDIENTE_FIRMA' as const;
    return 'BORRADOR' as const;
  };

  const buildRecord = (): OfficialFormRecord => {
    const selectedUsers = users.filter((u) => assignedUserIds.includes(u.id));
    const names = selectedUsers.length > 0 ? selectedUsers.map((u) => u.fullName) : [currentUser.fullName];
    return {
      id: existing?.id || `frm-${code}-${Date.now()}`,
      code,
      correlative,
      date,
      line,
      equipment,
      title: payload.trabajosARealizar || payload.nombreEquipo || payload.tema || title || meta.shortName,
      status: computeStatus(signatures),
      createdById: existing?.createdById || currentUser.id,
      createdByName: existing?.createdByName || currentUser.fullName,
      assignedUserIds,
      assignedUserNames: names,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      payload: calculatedManHours ? { ...payload, horasHombre: calculatedManHours.manHours } : payload,
      signatures,
    };
  };

  const handleSave = () => {
    if (isReadOnly) return;
    if (!date.trim() || !line.trim()) {
      setValidationError('Por favor selecciona la FECHA y la LÍNEA / ÁREA antes de guardar.');
      return;
    }
    const hasRealizadoSlot = meta.signatureSlots.some((s) => s.key === 'realizado');
    if (!isSup && hasRealizadoSlot && !signatures.realizado) {
      setValidationError('Debes confirmar tu firma digital (Realizado por) antes de guardar el formato.');
      return;
    }
    if (hasRealizadoSlot && !existing && !signatures.realizado) {
      setValidationError('Debes confirmar la firma digital del responsable antes de guardar el formato.');
      return;
    }
    setValidationError('');
    const rec = buildRecord();
    onSave(rec, syncPlan519);
    onBack();
  };

  const toggleArrayVal = (field: string, value: string) => {
    const arr: string[] = Array.isArray(payload[field]) ? payload[field] : [];
    const next = arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
    setPayload({ ...payload, [field]: next });
  };

  const handleSignatureSave = (
    slotKey: keyof typeof signatures,
    label: string,
    dataUrl: string,
    saveAsDefault?: boolean
  ) => {
    setSignatures((prev) => ({
      ...prev,
      [slotKey]: {
        name: currentUser.fullName,
        roleLabel: label,
        dataUrl,
        signedAt: new Date().toISOString(),
      },
    }));
    if (saveAsDefault) {
      onSaveUserSignature(dataUrl);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <button
            onClick={onBack}
            className="mt-0.5 rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-agromar-700 px-2 py-0.5 text-xs font-extrabold text-white">
                {meta.code}
              </span>
              <span className="text-xs font-bold text-slate-500">
                {correlative}{code === 'PH-R-505' && !existing ? ' (provisional)' : ''}
              </span>
              <StatusBadge status={computeStatus(signatures)} />
            </div>
            <h2 className="mt-1 text-base font-extrabold text-slate-900">{meta.name}</h2>
            <p className="text-[11px] text-slate-500">
              Doc. Origen: {meta.docOrigin} • Edición {meta.version} • Aprobado por: {meta.approvedBy}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {isSup && (
            <button
              onClick={() => exportOfficialFormExcel(buildRecord(), metaOverride, users)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </button>
          )}
          <button
            onClick={() => exportOfficialFormPdf(isReadOnly && existing ? existing : buildRecord(), metaOverride)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            <FileText className="h-4 w-4" /> {isReadOnly ? 'Descargar PDF' : 'PDF'}
          </button>
          {!isReadOnly && (
            <button
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-700 px-4 py-2 text-xs font-bold text-white shadow hover:bg-agromar-800"
            >
              <Save className="h-4 w-4" /> Guardar y Cerrar
            </button>
          )}
        </div>
      </div>

      {isReadOnly && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-900">
          Formato guardado (solo lectura). Puedes revisarlo y descargar el PDF; los datos ya no se pueden editar.
        </div>
      )}

      {validationError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
          ⚠️ {validationError}
        </div>
      )}

      {/* Common Header Fields */}
      <fieldset disabled={isReadOnly} className="space-y-5 disabled:opacity-90">
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Fecha *</label>
          <input
            type="date"
            value={date}
            readOnly={code === 'PH-R-505' && usesActivityTimer}
            onChange={(e) => {
              setValidationError('');
              setDate(e.target.value);
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm read-only:bg-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Línea / Área *</label>
          <select
            value={line}
            onChange={(e) => {
              setValidationError('');
              setLine(e.target.value);
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">-- Seleccionar línea / área --</option>
            {lines.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
        </div>
        {code === 'PH-R-513' ? (
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Tipo de Mantenimiento</label>
            <select
              value={payload.tipoMantenimiento || 'Mantenimiento Preventivo'}
              onChange={(e) => setPayload({ ...payload, tipoMantenimiento: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
            >
              <option value="Mantenimiento Preventivo">Mantenimiento Preventivo</option>
              <option value="Mantenimiento Correctivo">Mantenimiento Correctivo</option>
              <option value="Mantenimiento Predictivo">Mantenimiento Predictivo</option>
            </select>
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Equipo Principal</label>
            <input
              type="text"
              list="ot-equipment-master-list"
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              placeholder="Buscar del maestro o escribir equipo..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <datalist id="ot-equipment-master-list">
              {equipmentList.map((eq) => (
                <option key={eq.id} value={`${eq.code} - ${eq.name}`}>
                  {eq.line} • {eq.zone}
                </option>
              ))}
            </datalist>
          </div>
        )}
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">Referencia / Título</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-4 border-t border-slate-100 pt-3">
          <label className="mb-1.5 block text-[11px] font-bold uppercase text-slate-600">
            Técnicos Participantes ({assignedUserIds.length} seleccionados — aparecerá en el panel de todos los marcados)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {users
              .filter((u) => u.active && !isSupervisorUser(u))
              .map((u) => {
                const selected = assignedUserIds.includes(u.id);
                return (
                  <button
                    type="button"
                    key={u.id}
                    onClick={() => toggleParticipant(u.id)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                      selected
                        ? 'border-agromar-600 bg-agromar-700 text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {selected && <Check className="h-3 w-3" />} {u.fullName}
                  </button>
                );
              })}
          </div>
        </div>
      </div>

      {/* FORMAT-SPECIFIC FORM BODY */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {/* === PH-R-505 === */}
        {code === 'PH-R-505' && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Tipo de Mantenimiento</label>
                <div className="flex gap-2">
                  {['PREVENTIVO', 'CORRECTIVO'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPayload({ ...payload, tipo: t })}
                      className={`flex-1 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                        payload.tipo === t
                          ? t === 'PREVENTIVO'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Prioridad de OT</label>
                <div className="grid grid-cols-4 gap-1">
                  {([
                    { key: 'BAJA', label: 'Baja', active: 'border-slate-600 bg-slate-600 text-white' },
                    { key: 'MEDIA', label: 'Media', active: 'border-blue-600 bg-blue-600 text-white' },
                    { key: 'ALTA', label: 'Alta', active: 'border-amber-500 bg-amber-500 text-white' },
                    { key: 'CRITICA', label: 'Crítica', active: 'border-red-600 bg-red-600 text-white' },
                  ] as const).map((pr) => (
                    <button
                      key={pr.key}
                      type="button"
                      onClick={() => setPayload({ ...payload, prioridad: pr.key })}
                      className={`rounded-lg border py-2 text-[11px] font-extrabold transition ${
                        (payload.prioridad || 'MEDIA') === pr.key
                          ? pr.active
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Línea Oficial (PH-R-505)</label>
                <div className="flex flex-wrap gap-1.5">
                  {['PULPAS', 'NARANJA', 'KION', 'PIÑA', 'PLANTA'].map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setPayload({ ...payload, linea: l })}
                      className={`rounded-lg border px-3 py-2 text-xs font-bold ${
                        payload.linea === l ? 'border-agromar-700 bg-agromar-700 text-white' : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Fecha/Hora Inicio y Fin + Horas Hombre */}
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase text-slate-600">
                  <Clock className="h-3.5 w-3.5 text-agromar-700" /> Inicio (Fecha y Hora)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={payload.fechaInicio || ''}
                    readOnly={usesActivityTimer}
                    onChange={(e) => setPayload({ ...payload, fechaInicio: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs read-only:bg-slate-100"
                  />
                  <input
                    type="time"
                    value={payload.horaInicio || ''}
                    readOnly={usesActivityTimer}
                    onChange={(e) => setPayload({ ...payload, horaInicio: e.target.value })}
                    className="w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs read-only:bg-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase text-slate-600">
                  <Clock className="h-3.5 w-3.5 text-emerald-700" /> Finalización (Fecha y Hora)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={payload.fechaFin || ''}
                    readOnly={usesActivityTimer}
                    onChange={(e) => setPayload({ ...payload, fechaFin: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs read-only:bg-slate-100"
                  />
                  <input
                    type="time"
                    value={payload.horaFin || ''}
                    readOnly={usesActivityTimer}
                    onChange={(e) => setPayload({ ...payload, horaFin: e.target.value })}
                    className="w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs read-only:bg-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">
                  Horas Hombre (H-H)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={calculatedManHours?.manHours ?? payload.horasHombre ?? ''}
                  readOnly={calculatedManHours !== null}
                  onChange={(e) =>
                    setPayload({
                      ...payload,
                      horasHombre: e.target.value === '' ? '' : Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  placeholder="Ej: 3.5"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold"
                />
                {calculatedManHours && (
                  <p className="mt-1 text-[10px] font-semibold text-emerald-700">
                    {assignedUserIds.length} técnico(s) × {calculatedManHours.durationHours} h = {calculatedManHours.manHours} H-H
                  </p>
                )}
              </div>
              <p className="text-[10px] text-slate-500 sm:col-span-3">
                {usesActivityTimer
                  ? 'Fechas, horas y tiempo trabajado tomados del cronómetro; las pausas no se suman.'
                  : 'Ingresa las horas de inicio y fin; las H-H se calculan según los técnicos participantes.'}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Trabajos a Realizar</label>
              <input
                type="text"
                value={payload.trabajosARealizar || ''}
                onChange={(e) => setPayload({ ...payload, trabajosARealizar: e.target.value })}
                placeholder="Resumen del trabajo ejecutado..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Descripción Detallada de la Tarea</label>
              <textarea
                rows={4}
                value={payload.descripcionTarea || ''}
                onChange={(e) => setPayload({ ...payload, descripcionTarea: e.target.value })}
                placeholder="Detalla el diagnóstico, repuestos cambiados y pruebas finales..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase text-slate-700">
                Herramientas e Insumos Utilizados ({(payload.herramientas || []).length} marcados)
              </label>
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={toolSearch}
                  onChange={(e) => setToolSearch(e.target.value)}
                  placeholder="Buscar herramienta o insumo..."
                  aria-label="Buscar herramienta o insumo"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-agromar-500 focus:ring-2 focus:ring-agromar-100"
                />
              </div>
              <div className="grid max-h-72 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-2 lg:grid-cols-3">
                {filteredTools.map((tool) => {
                  const checked = (payload.herramientas || []).includes(tool);
                  return (
                    <button
                      type="button"
                      key={tool}
                      onClick={() => toggleArrayVal('herramientas', tool)}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-semibold transition ${
                        checked ? 'border-agromar-600 bg-agromar-50 text-agromar-900' : 'border-slate-100 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? 'border-agromar-700 bg-agromar-700 text-white' : 'border-slate-300'}`}>
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate">{tool}</span>
                    </button>
                  );
                })}
                {filteredTools.length === 0 && (
                  <p className="col-span-full py-4 text-center text-xs text-slate-500">
                    No se encontraron herramientas o insumos.
                  </p>
                )}
              </div>
            </div>

            {/* Repuestos Utilizados */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                  <Package className="h-3.5 w-3.5 text-agromar-700" /> Repuestos Utilizados ({(payload.repuestos || []).length})
                </label>
                {!isReadOnly && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sparePartsCatalog.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const selected = sparePartsCatalog.find((s) => s.id === e.target.value);
                          if (!selected) return;
                          setPayload({
                            ...payload,
                            repuestos: [
                              ...(payload.repuestos || []),
                              {
                                sparePartId: selected.id,
                                nisiraCode: selected.nisiraCode,
                                name: `${selected.nisiraCode} - ${selected.name}`,
                                quantity: 1,
                                unit: selected.unit || 'UND',
                                unitCost: selected.unitCost,
                                date: date || today,
                                recordedBy: currentUser.fullName,
                                notes: '',
                              },
                            ],
                          });
                          e.target.value = '';
                        }}
                        className="max-w-[230px] rounded-lg border border-blue-300 bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-900"
                      >
                        <option value="">+ Elegir de NISIRA ({sparePartsCatalog.length})...</option>
                        {sparePartsCatalog.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            [{sp.nisiraCode}] {sp.name} (Stock: {sp.stock} {sp.unit})
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setPayload({
                          ...payload,
                          repuestos: [...(payload.repuestos || []), { name: '', quantity: 1, unit: 'UND', notes: '' }],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-agromar-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-agromar-800"
                    >
                      <Plus className="h-3.5 w-3.5" /> Agregar Manual
                    </button>
                  </div>
                )}
              </div>
              {(payload.repuestos || []).length === 0 ? (
                <p className="text-xs italic text-slate-400">Sin repuestos registrados.</p>
              ) : (
                <div className="space-y-2">
                  {(payload.repuestos as SparePartUsage[]).map((sp, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-1.5">
                      <input
                        type="text"
                        value={sp.name}
                        onChange={(e) => {
                          const next = [...(payload.repuestos || [])];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setPayload({ ...payload, repuestos: next });
                        }}
                        placeholder="Nombre o código del repuesto..."
                        className="col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={sp.quantity}
                        onChange={(e) => {
                          const next = [...(payload.repuestos || [])];
                          next[idx] = { ...next[idx], quantity: Math.max(0, Number(e.target.value) || 0) };
                          setPayload({ ...payload, repuestos: next });
                        }}
                        placeholder="Cant."
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-bold"
                      />
                      <input
                        type="text"
                        value={sp.unit}
                        onChange={(e) => {
                          const next = [...(payload.repuestos || [])];
                          next[idx] = { ...next[idx], unit: e.target.value };
                          setPayload({ ...payload, repuestos: next });
                        }}
                        placeholder="UND / M / KG"
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs"
                      />
                      <input
                        type="text"
                        value={sp.notes || ''}
                        onChange={(e) => {
                          const next = [...(payload.repuestos || [])];
                          next[idx] = { ...next[idx], notes: e.target.value };
                          setPayload({ ...payload, repuestos: next });
                        }}
                        placeholder="Observación..."
                        className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      />
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = (payload.repuestos || []).filter((_: any, i: number) => i !== idx);
                            setPayload({ ...payload, repuestos: next });
                          }}
                          className="col-span-1 flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                          title="Quitar repuesto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Evidencias Fotográficas (Inicio / Intermedio / Final) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                <Camera className="h-3.5 w-3.5 text-agromar-700" /> Evidencias Fotográficas (Inicio / Intermedio / Final)
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                {([
                  { key: 'inicio', label: 'Inicio (Antes)' },
                  { key: 'intermedio', label: 'Intermedio (Durante)' },
                  { key: 'final', label: 'Final (Después)' },
                ] as const).map((slot) => {
                  const photo = (payload.evidenciasFotos as ActivityPhotos | undefined)?.[slot.key];
                  return (
                    <div key={slot.key} className="flex flex-col rounded-xl border border-slate-200 bg-white p-2.5">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700">{slot.label}</span>
                        {photo && !isReadOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextPhotos = { ...(payload.evidenciasFotos || {}) };
                              delete nextPhotos[slot.key];
                              setPayload({ ...payload, evidenciasFotos: nextPhotos });
                            }}
                            className="text-[10px] font-bold text-rose-600 hover:underline"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                      {photo ? (
                        <div className="space-y-1">
                          <img
                            src={photo.dataUrl}
                            alt={slot.label}
                            className="h-32 w-full rounded-lg border border-slate-200 object-cover"
                          />
                          <p className="truncate text-[10px] text-slate-400">
                            {photo.uploadedBy} • {photo.uploadedAt?.slice(0, 10)}
                          </p>
                        </div>
                      ) : (
                        <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-[11px] text-slate-400">
                          Sin foto
                        </div>
                      )}
                      {!isReadOnly && (
                        <label className="mt-2 inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-agromar-300 bg-agromar-50 px-2.5 py-1.5 text-[11px] font-bold text-agromar-800 hover:bg-agromar-100">
                          <Camera className="h-3.5 w-3.5" /> {photo ? 'Cambiar foto' : 'Subir / Tomar foto'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const dataUrl = await compressPhotoFile(file);
                                setPayload({
                                  ...payload,
                                  evidenciasFotos: {
                                    ...(payload.evidenciasFotos || {}),
                                    [slot.key]: {
                                      dataUrl,
                                      uploadedBy: currentUser.fullName,
                                      uploadedAt: new Date().toISOString(),
                                    },
                                  },
                                });
                              } catch {
                                // ignore invalid image
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Observación Principal</label>
              <input
                type="text"
                value={payload.observaciones?.[0]?.detalle || ''}
                onChange={(e) =>
                  setPayload({
                    ...payload,
                    observaciones: [
                      {
                        num: 1,
                        fecha: date,
                        hora: new Date().toTimeString().slice(0, 5),
                        realizadoPor: currentUser.fullName,
                        detalle: e.target.value,
                      },
                    ],
                  })
                }
                placeholder="Observaciones finales o pendientes..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {!existing && (
              <label className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                <input
                  type="checkbox"
                  checked={syncPlan519}
                  onChange={(e) => setSyncPlan519(e.target.checked)}
                  className="h-4 w-4 accent-agromar-700"
                />
                Registrar automáticamente esta ejecución en la matriz mensual PH-R-519
              </label>
            )}
          </div>
        )}

        {/* === PH-R-502 === */}
        {code === 'PH-R-502' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {['KION', 'PULPAS', 'NARANJA', 'MANDARINA'].map((a) => (
                <button
                  type="button"
                  key={a}
                  onClick={() => setPayload({ ...payload, areaProceso: a })}
                  className={`rounded-xl border px-4 py-2 text-xs font-bold ${
                    payload.areaProceso === a ? 'border-agromar-700 bg-agromar-700 text-white' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
            <div>
              <p className="mb-1.5 text-xs font-bold text-slate-700">Equipos a Limpiar ({(payload.equipos || []).length})</p>
              <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border p-2 sm:grid-cols-2 lg:grid-cols-3">
                {PH_R_502_EQUIPMENTS.map((eq) => {
                  const sel = (payload.equipos || []).includes(eq);
                  return (
                    <button
                      type="button"
                      key={eq}
                      onClick={() => toggleArrayVal('equipos', eq)}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold ${
                        sel ? 'border-agromar-600 bg-agromar-50 text-agromar-900' : 'border-slate-100 text-slate-600'
                      }`}
                    >
                      {sel ? '✓ ' : ''}{eq}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-bold text-slate-700">Partes del Equipo</p>
                <div className="flex flex-wrap gap-1.5">
                  {PH_R_502_PARTS.map((pt) => {
                    const sel = (payload.partes || []).includes(pt);
                    return (
                      <button
                        type="button"
                        key={pt}
                        onClick={() => toggleArrayVal('partes', pt)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          sel ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        {pt}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-bold text-slate-700">Material Utilizado</p>
                <div className="flex flex-wrap gap-1.5">
                  {PH_R_502_MATERIALS.map((m) => {
                    const sel = (payload.materiales || []).includes(m);
                    return (
                      <button
                        type="button"
                        key={m}
                        onClick={() => toggleArrayVal('materiales', m)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          sel ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <textarea
              rows={2}
              value={payload.observaciones || ''}
              onChange={(e) => setPayload({ ...payload, observaciones: e.target.value })}
              placeholder="Observaciones..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        {/* === PH-R-503 === */}
        {code === 'PH-R-503' && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <input placeholder="N° Serie Equipo" value={payload.serieEquipo || ''} onChange={(e) => setPayload({ ...payload, serieEquipo: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
              <input placeholder="Fabricante" value={payload.fabricante || ''} onChange={(e) => setPayload({ ...payload, fabricante: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
              <input placeholder="Motor Marca / Modelo" value={payload.motorMarcaModelo || ''} onChange={(e) => setPayload({ ...payload, motorMarcaModelo: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
              <input placeholder="Serie Motor" value={payload.motorSerie || ''} onChange={(e) => setPayload({ ...payload, motorSerie: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
              <input placeholder="Potencia (HP / kW)" value={payload.potencia || ''} onChange={(e) => setPayload({ ...payload, potencia: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-blue-700 text-white">
                  <tr>
                    <th className="px-2 py-2">#</th>
                    <th className="px-2 py-2">Etapa / Punto a Comprobar</th>
                    <th className="px-2 py-2 text-center">Estado (OK / DL / NO)</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(payload.checklist || []).map((row: any, idx: number) => (
                    <tr key={row.item}>
                      <td className="px-2 py-2 font-bold text-slate-400">{row.item}</td>
                      <td className="px-2 py-2">
                        <span className="block text-[10px] font-bold text-blue-700">{row.etapa}</span>
                        <span className="font-medium text-slate-800">{row.descripcion}</span>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <div className="inline-flex gap-1">
                          {['OK', 'DL', 'NO'].map((st) => (
                            <button
                              type="button"
                              key={st}
                              onClick={() => {
                                const next = [...payload.checklist];
                                next[idx] = { ...next[idx], estado: st };
                                setPayload({ ...payload, checklist: next });
                              }}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                                row.estado === st
                                  ? st === 'OK'
                                    ? 'bg-emerald-600 text-white'
                                    : st === 'DL'
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-red-600 text-white'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* === PH-R-509 === */}
        {code === 'PH-R-509' && (
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-xs font-bold text-slate-700">Evaporadores a Limpiar</p>
              <div className="flex flex-wrap gap-2">
                {PH_R_509_EVAPORATORS.map((ev) => (
                  <button
                    type="button"
                    key={ev}
                    onClick={() => toggleArrayVal('evaporadores', ev)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                      (payload.evaporadores || []).includes(ev) ? 'border-agromar-700 bg-agromar-700 text-white' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    {ev}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-bold text-slate-700">Partes del Evaporador</p>
                <div className="flex flex-wrap gap-1.5">
                  {PH_R_509_PARTS.map((pt) => (
                    <button
                      type="button"
                      key={pt}
                      onClick={() => toggleArrayVal('partes', pt)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        (payload.partes || []).includes(pt) ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200'
                      }`}
                    >
                      {pt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-bold text-slate-700">Materiales e Insumos</p>
                <div className="flex flex-wrap gap-1.5">
                  {PH_R_509_MATERIALS.map((m) => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => toggleArrayVal('materiales', m)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        (payload.materiales || []).includes(m) ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-slate-200'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <textarea
              rows={2}
              value={payload.observaciones || ''}
              onChange={(e) => setPayload({ ...payload, observaciones: e.target.value })}
              placeholder="Observaciones..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        {/* === PH-R-516 === */}
        {code === 'PH-R-516' && (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-700">Mes:</label>
              <input
                value={payload.mes || ''}
                onChange={(e) => setPayload({ ...payload, mes: e.target.value })}
                className="rounded-lg border px-3 py-1.5 text-xs font-bold"
              />
            </div>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-800 text-white">
                  <tr>
                    <th className="px-2 py-2">Equipo</th>
                    <th className="px-2 py-2">Punto de Lubricación</th>
                    <th className="px-2 py-2 text-center">Frec.</th>
                    <th className="px-2 py-2 text-center">Ejecutado</th>
                    <th className="px-2 py-2">Obs.</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(payload.registros || []).map((row: any, idx: number) => (
                    <tr key={idx}>
                      <td className="px-2 py-2 font-bold text-slate-800">{row.equipo}</td>
                      <td className="px-2 py-2 text-slate-600">{row.punto}</td>
                      <td className="px-2 py-2 text-center font-bold text-blue-700">{row.frec}</td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...payload.registros];
                            next[idx] = { ...next[idx], ejecutado: next[idx].ejecutado === 'SI' ? 'NO' : 'SI' };
                            setPayload({ ...payload, registros: next });
                          }}
                          className={`rounded-lg px-3 py-1 text-xs font-bold ${
                            row.ejecutado === 'SI' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {row.ejecutado}
                        </button>
                      </td>
                      <td className="px-2 py-1">
                        <input
                          value={row.observacion || ''}
                          onChange={(e) => {
                            const next = [...payload.registros];
                            next[idx] = { ...next[idx], observacion: e.target.value };
                            setPayload({ ...payload, registros: next });
                          }}
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* === PH-R-041 === */}
        {code === 'PH-R-041' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold">Turno:</span>
                {['MAÑANA', 'TARDE', 'NOCHE'].map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setPayload({ ...payload, turno: t })}
                    className={`rounded-lg px-3 py-1 text-xs font-bold ${
                      payload.turno === t ? 'bg-agromar-700 text-white' : 'bg-slate-100'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setPayload({
                    ...payload,
                    lecturas: [
                      ...(payload.lecturas || []),
                      { hora: new Date().toTimeString().slice(0, 5), ...Object.fromEntries(PH_R_041_COLUMNS.map((c) => [c, ''])) },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Agregar Hora
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="px-2 py-2">HORA</th>
                    {PH_R_041_COLUMNS.map((c) => (
                      <th key={c} className="min-w-[80px] px-2 py-2">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(payload.lecturas || []).map((row: any, rIdx: number) => (
                    <tr key={rIdx}>
                      <td className="p-1">
                        <input
                          type="time"
                          value={row.hora || ''}
                          onChange={(e) => {
                            const next = [...payload.lecturas];
                            next[rIdx] = { ...next[rIdx], hora: e.target.value };
                            setPayload({ ...payload, lecturas: next });
                          }}
                          className="rounded border px-1 py-1 text-xs"
                        />
                      </td>
                      {PH_R_041_COLUMNS.map((c) => (
                        <td key={c} className="p-1">
                          <input
                            type="text"
                            placeholder="°C"
                            value={row[c] || ''}
                            onChange={(e) => {
                              const next = [...payload.lecturas];
                              next[rIdx] = { ...next[rIdx], [c]: e.target.value };
                              setPayload({ ...payload, lecturas: next });
                            }}
                            className="w-16 rounded border px-1.5 py-1 text-xs"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Observaciones PH-R-041 (#, Fecha, Hora, Realizado por, Detalle) */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase text-slate-700">Observaciones</p>
                <button
                  type="button"
                  onClick={() => {
                    const list = Array.isArray(payload.observaciones) ? payload.observaciones : [];
                    setPayload({
                      ...payload,
                      observaciones: [
                        ...list,
                        {
                          num: list.length + 1,
                          fecha: date || today,
                          hora: new Date().toTimeString().slice(0, 5),
                          realizadoPor: currentUser.fullName,
                          detalle: '',
                        },
                      ],
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" /> Agregar Observación
                </button>
              </div>
              {Array.isArray(payload.observaciones) && payload.observaciones.length > 0 ? (
                <div className="space-y-2">
                  {payload.observaciones.map((obs: any, idx: number) => (
                    <div key={idx} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2 sm:grid-cols-12">
                      <input
                        type="date"
                        value={obs.fecha || ''}
                        onChange={(e) => {
                          const next = [...payload.observaciones];
                          next[idx] = { ...next[idx], fecha: e.target.value };
                          setPayload({ ...payload, observaciones: next });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-2"
                      />
                      <input
                        type="time"
                        value={obs.hora || ''}
                        onChange={(e) => {
                          const next = [...payload.observaciones];
                          next[idx] = { ...next[idx], hora: e.target.value };
                          setPayload({ ...payload, observaciones: next });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-2"
                      />
                      <input
                        type="text"
                        placeholder="Realizado por"
                        value={obs.realizadoPor || ''}
                        onChange={(e) => {
                          const next = [...payload.observaciones];
                          next[idx] = { ...next[idx], realizadoPor: e.target.value };
                          setPayload({ ...payload, observaciones: next });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-3"
                      />
                      <div className="flex items-center gap-1 sm:col-span-5">
                        <input
                          type="text"
                          placeholder="Detalle de la observación..."
                          value={obs.detalle || ''}
                          onChange={(e) => {
                            const next = [...payload.observaciones];
                            next[idx] = { ...next[idx], detalle: e.target.value };
                            setPayload({ ...payload, observaciones: next });
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = payload.observaciones
                              .filter((_: any, i: number) => i !== idx)
                              .map((o: any, i: number) => ({ ...o, num: i + 1 }));
                            setPayload({ ...payload, observaciones: next });
                          }}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Eliminar observación"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] italic text-slate-400">
                  Sin observaciones registradas. Pulsa <strong>+ Agregar Observación</strong> si necesitas anotar alguna incidencia.
                </p>
              )}
            </div>
          </div>
        )}

        {/* === PH-R-513 === */}
        {code === 'PH-R-513' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">Turno:</span>
              {['DIA', 'NOCHE', 'MAÑANA', 'TARDE'].map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setPayload({ ...payload, turno: t })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    payload.turno === t ? 'bg-agromar-700 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PH_R_513_ZONES.map((z) => (
                <button
                  type="button"
                  key={z.zone}
                  onClick={() => setPayload({ ...payload, zonaSeleccionada: z.zone })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    payload.zonaSeleccionada === z.zone ? 'bg-agromar-700 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {z.zone}
                </button>
              ))}
            </div>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-800 text-white">
                  <tr>
                    <th className="px-2 py-2">Equipo</th>
                    <th className="px-2 py-2 text-center">Estado</th>
                    <th className="px-2 py-2">Observaciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(payload.inspecciones || [])
                    .map((row: any, idx: number) => ({ row, idx }))
                    .filter(({ row }: any) => row.zona === payload.zonaSeleccionada)
                    .map(({ row, idx }: any) => (
                      <tr key={idx}>
                        <td className="px-2 py-2 font-semibold">{row.equipo}</td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...payload.inspecciones];
                              next[idx] = { ...next[idx], status: row.status === 'CONFORME' ? 'NO CONFORME' : 'CONFORME' };
                              setPayload({ ...payload, inspecciones: next });
                            }}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                              row.status === 'CONFORME' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-600 text-white'
                            }`}
                          >
                            {row.status}
                          </button>
                        </td>
                        <td className="px-2 py-1">
                          <input
                            value={row.observacion || ''}
                            onChange={(e) => {
                              const next = [...payload.inspecciones];
                              next[idx] = { ...next[idx], observacion: e.target.value };
                              setPayload({ ...payload, inspecciones: next });
                            }}
                            className="w-full rounded border px-2 py-1 text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* === PH-R-508 === */}
        {code === 'PH-R-508' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Turno:</span>
                {['MAÑANA', 'TARDE', 'NOCHE'].map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setPayload({ ...payload, turno: t })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      payload.turno === t ? 'bg-agromar-700 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {['INICIO DE PROCESO', 'FIN DE PROCESO'].map((m) => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setPayload({ ...payload, momento: m })}
                    className={`rounded-xl px-4 py-2 text-xs font-bold ${
                      payload.momento === m ? 'bg-agromar-700 text-white' : 'bg-slate-100'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800 text-white">
                <tr>
                  <th className="px-2 py-2">Grupo</th>
                  <th className="px-2 py-2">Malla / Filtro</th>
                  <th className="px-2 py-2">Medida</th>
                  <th className="px-2 py-2 text-center">Estado</th>
                  <th className="px-2 py-2">Obs.</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(payload.verificaciones || []).map((row: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-2 py-2 font-bold text-slate-500">{row.grupo}</td>
                    <td className="px-2 py-2 font-semibold">{row.equipo}</td>
                    <td className="px-2 py-2 font-bold text-blue-700">{row.medida}</td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...payload.verificaciones];
                          next[idx] = { ...next[idx], estado: row.estado === 'CONFORME' ? 'NO CONFORME' : 'CONFORME' };
                          setPayload({ ...payload, verificaciones: next });
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          row.estado === 'CONFORME' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-600 text-white'
                        }`}
                      >
                        {row.estado}
                      </button>
                    </td>
                    <td className="px-2 py-1">
                      <input
                        value={row.observacion || ''}
                        onChange={(e) => {
                          const next = [...payload.verificaciones];
                          next[idx] = { ...next[idx], observacion: e.target.value };
                          setPayload({ ...payload, verificaciones: next });
                        }}
                        className="w-full rounded border px-2 py-1 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* === PH-R-504 === */}
        {code === 'PH-R-504' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold">Semana:</span>
              <input value={payload.semana || ''} onChange={(e) => setPayload({ ...payload, semana: e.target.value })} className="w-24 rounded-lg border px-2 py-1 text-xs font-bold" />
            </div>
            <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-800 text-white">
                  <tr>
                    <th className="px-2 py-2">Servicio</th>
                    <th className="px-2 py-2">Punto de Inspección</th>
                    <th className="px-2 py-2 text-center">Estado</th>
                    <th className="px-2 py-2">Obs.</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(payload.puntos || []).map((row: any, idx: number) => (
                    <tr key={idx}>
                      <td className="px-2 py-2 font-bold text-slate-500">{row.servicio}</td>
                      <td className="px-2 py-2 font-semibold">{row.punto}</td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...payload.puntos];
                            next[idx] = { ...next[idx], estado: row.estado === 'OK' ? 'OBSERVADO' : 'OK' };
                            setPayload({ ...payload, puntos: next });
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                            row.estado === 'OK' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-500 text-white'
                          }`}
                        >
                          {row.estado}
                        </button>
                      </td>
                      <td className="px-2 py-1">
                        <input
                          value={row.observacion || ''}
                          onChange={(e) => {
                            const next = [...payload.puntos];
                            next[idx] = { ...next[idx], observacion: e.target.value };
                            setPayload({ ...payload, puntos: next });
                          }}
                          className="w-full rounded border px-2 py-1 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* === PH-R-506 & PH-R-518 === */}
        {(code === 'PH-R-506' || code === 'PH-R-518') && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold">Semana:</span>
              <input value={payload.semana || ''} onChange={(e) => setPayload({ ...payload, semana: e.target.value })} className="w-24 rounded-lg border px-2 py-1 font-bold" />
              <span className="text-slate-500">
                Leyenda: {code === 'PH-R-506' ? 'P=Pintado, R=Reparado, IP=Inspección, I=Instalaciones, IG=Irrigación' : 'P=Pintado, R=Reparado, M=Mantenimiento, I=Instalaciones'}
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800 text-white">
                <tr>
                  <th className="px-2 py-2">#</th>
                  <th className="px-2 py-2">Área / Elemento</th>
                  <th className="px-2 py-2 text-center">Código</th>
                  <th className="px-2 py-2">Observación</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(payload.items || []).map((row: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-2 py-2 font-bold text-slate-400">{row.item}</td>
                    <td className="px-2 py-2 font-semibold">{row.trabajo || row.area}</td>
                    <td className="px-2 py-2 text-center">
                      <select
                        value={row.codigo}
                        onChange={(e) => {
                          const next = [...payload.items];
                          next[idx] = { ...next[idx], codigo: e.target.value };
                          setPayload({ ...payload, items: next });
                        }}
                        className="rounded border px-2 py-1 font-bold"
                      >
                        {(code === 'PH-R-506' ? ['IP', 'P', 'R', 'I', 'IG', 'OK'] : ['M', 'P', 'R', 'I', 'OK']).map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1">
                      <input
                        value={row.observacion || ''}
                        onChange={(e) => {
                          const next = [...payload.items];
                          next[idx] = { ...next[idx], observacion: e.target.value };
                          setPayload({ ...payload, items: next });
                        }}
                        className="w-full rounded border px-2 py-1 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* === PH-R-514 === */}
        {code === 'PH-R-514' && (
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-800 text-white">
                <tr>
                  <th className="px-2 py-2">Ubicación</th>
                  <th className="px-2 py-2 text-center">Status</th>
                  <th className="px-2 py-2">Observación</th>
                  <th className="px-2 py-2">Acción Correctiva</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(payload.zonas || []).map((row: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-2 py-2 font-semibold">{row.ubicacion}</td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...payload.zonas];
                          next[idx] = { ...next[idx], status: row.status === 'CONFORME' ? 'NO CONFORME' : 'CONFORME' };
                          setPayload({ ...payload, zonas: next });
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          row.status === 'CONFORME' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-600 text-white'
                        }`}
                      >
                        {row.status}
                      </button>
                    </td>
                    <td className="px-2 py-1">
                      <input
                        value={row.observacion || ''}
                        onChange={(e) => {
                          const next = [...payload.zonas];
                          next[idx] = { ...next[idx], observacion: e.target.value };
                          setPayload({ ...payload, zonas: next });
                        }}
                        className="w-full rounded border px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1">
                      <input
                        value={row.accionCorrectiva || ''}
                        onChange={(e) => {
                          const next = [...payload.zonas];
                          next[idx] = { ...next[idx], accionCorrectiva: e.target.value };
                          setPayload({ ...payload, zonas: next });
                        }}
                        className="w-full rounded border px-2 py-1 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* === PH-R-515 === */}
        {code === 'PH-R-515' && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Filtrar por Zona (448 luminarias totales)</label>
              <select
                value={payload.zonaFiltro}
                onChange={(e) => setPayload({ ...payload, zonaFiltro: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                {PH_R_515_ZONES.map((z) => (
                  <option key={z.zone} value={z.zone}>
                    {z.zone} (#{z.from} – #{z.to})
                  </option>
                ))}
              </select>
            </div>
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-800 text-white">
                  <tr>
                    <th className="px-2 py-2">#</th>
                    <th className="px-2 py-2">Estado</th>
                    <th className="px-2 py-2">Observación</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(payload.luminarias || [])
                    .map((row: any, idx: number) => ({ row, idx }))
                    .filter(({ row }: any) => row.zona === payload.zonaFiltro)
                    .map(({ row, idx }: any) => (
                      <tr key={row.numero}>
                        <td className="px-2 py-2 font-extrabold text-agromar-800">#{row.numero}</td>
                        <td className="px-2 py-1">
                          <select
                            value={row.estado}
                            onChange={(e) => {
                              const next = [...payload.luminarias];
                              next[idx] = { ...next[idx], estado: e.target.value };
                              setPayload({ ...payload, luminarias: next });
                            }}
                            className={`rounded-lg border px-2 py-1 text-xs font-bold ${
                              row.estado === 'OK' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {['OK', 'FALTA PANT', 'FALTA 1', 'FALTA 2', 'QUEM 1', 'QUEM 2'].map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1">
                          <input
                            value={row.observacion || ''}
                            onChange={(e) => {
                              const next = [...payload.luminarias];
                              next[idx] = { ...next[idx], observacion: e.target.value };
                              setPayload({ ...payload, luminarias: next });
                            }}
                            className="w-full rounded border px-2 py-1 text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* === PH-R-510 === */}
        {code === 'PH-R-510' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {['INTERNO', 'EXTERNO'].map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setPayload({ ...payload, movimiento: m })}
                  className={`rounded-xl px-4 py-2 text-xs font-bold ${
                    payload.movimiento === m ? 'bg-agromar-700 text-white' : 'bg-slate-100'
                  }`}
                >
                  MOVIMIENTO {m}
                </button>
              ))}
            </div>
            <div>
              <p className="mb-1.5 text-xs font-bold text-slate-700">Tipo de Máquina</p>
              <div className="flex flex-wrap gap-1.5">
                {PH_R_510_MACHINE_TYPES.map((mt) => (
                  <button
                    type="button"
                    key={mt}
                    onClick={() => toggleArrayVal('tiposMaquina', mt)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      (payload.tiposMaquina || []).includes(mt) ? 'border-agromar-700 bg-agromar-50 text-agromar-900' : 'border-slate-200'
                    }`}
                  >
                    {mt}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              {(payload.detalles || []).map((d: any, idx: number) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-4">
                  <input type="time" value={d.hora} onChange={(e) => { const n = [...payload.detalles]; n[idx].hora = e.target.value; setPayload({ ...payload, detalles: n }); }} className="rounded-lg border px-2 py-1.5 text-xs" />
                  <input placeholder="Descripción del movimiento" value={d.descripcion} onChange={(e) => { const n = [...payload.detalles]; n[idx].descripcion = e.target.value; setPayload({ ...payload, detalles: n }); }} className="rounded-lg border px-2 py-1.5 text-xs sm:col-span-2" />
                  <input type="number" min={1} value={d.cantidad} onChange={(e) => { const n = [...payload.detalles]; n[idx].cantidad = Number(e.target.value); setPayload({ ...payload, detalles: n }); }} className="rounded-lg border px-2 py-1.5 text-xs" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* === PH-R-511 & PH-R-512 === */}
        {(code === 'PH-R-511' || code === 'PH-R-512') && (
          <div className="grid gap-3 sm:grid-cols-3">
            <select value={payload.condicion} onChange={(e) => setPayload({ ...payload, condicion: e.target.value })} className="rounded-xl border px-3 py-2 text-xs font-bold">
              <option value="NUEVO">NUEVO</option>
              <option value="USADO">SEGUNDO USO / USADO</option>
              {code === 'PH-R-512' && <option value="MANTENIMIENTO">MANTENIMIENTO</option>}
            </select>
            <input placeholder="Nombre del Equipo" value={payload.nombreEquipo || ''} onChange={(e) => setPayload({ ...payload, nombreEquipo: e.target.value })} className="rounded-xl border px-3 py-2 text-xs sm:col-span-2" />
            <input placeholder="Modelo #" value={payload.modelo || ''} onChange={(e) => setPayload({ ...payload, modelo: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            <input placeholder="Serie #" value={payload.serie || ''} onChange={(e) => setPayload({ ...payload, serie: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            <input placeholder="Voltaje (ej: 440V)" value={payload.voltaje || ''} onChange={(e) => setPayload({ ...payload, voltaje: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            <input placeholder="Potencia (HP / kW)" value={payload.potencia || payload.hp || ''} onChange={(e) => setPayload({ ...payload, potencia: e.target.value, hp: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            <input placeholder="Amperaje / MCA" value={payload.intensidad || payload.mca || ''} onChange={(e) => setPayload({ ...payload, intensidad: e.target.value, mca: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            <input placeholder="MOP / Otros datos" value={payload.mop || payload.balastro || ''} onChange={(e) => setPayload({ ...payload, mop: e.target.value, balastro: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            {code === 'PH-R-512' && (
              <textarea rows={3} placeholder="Descripción técnica..." value={payload.descripcion || ''} onChange={(e) => setPayload({ ...payload, descripcion: e.target.value })} className="rounded-xl border px-3 py-2 text-xs sm:col-span-3" />
            )}
          </div>
        )}

        {/* === PH-R-001 === */}
        {code === 'PH-R-001' && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <select value={payload.tipoEvento} onChange={(e) => setPayload({ ...payload, tipoEvento: e.target.value })} className="rounded-xl border px-3 py-2 text-xs font-bold">
                {['Charla diaria', 'Reunión', 'Capacitación interna', 'Capacitación externa', 'Inducción', 'Simulacro', 'Auditoría'].map((ev) => (
                  <option key={ev} value={ev}>{ev}</option>
                ))}
              </select>
              <input placeholder="Tema" value={payload.tema || ''} onChange={(e) => setPayload({ ...payload, tema: e.target.value })} className="rounded-xl border px-3 py-2 text-xs sm:col-span-2" />
              <input placeholder="Instructor" value={payload.instructor || ''} onChange={(e) => setPayload({ ...payload, instructor: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
              <input placeholder="Duración" value={payload.duracion || ''} onChange={(e) => setPayload({ ...payload, duracion: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
              <input placeholder="Lugar" value={payload.lugar || ''} onChange={(e) => setPayload({ ...payload, lugar: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700">Lista de Asistentes</p>
                <button
                  type="button"
                  onClick={() =>
                    setPayload({
                      ...payload,
                      asistentes: [
                        ...(payload.asistentes || []),
                        { num: (payload.asistentes?.length || 0) + 1, area: 'Mantenimiento', dni: '', apellidosNombres: '', asistio: 'SI' },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-agromar-700 px-3 py-1 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Agregar Asistente
                </button>
              </div>
              {(payload.asistentes || []).map((as: any, idx: number) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-12">
                  <input placeholder="Área" value={as.area} onChange={(e) => { const n = [...payload.asistentes]; n[idx].area = e.target.value; setPayload({ ...payload, asistentes: n }); }} className="rounded-lg border px-2 py-1.5 text-xs sm:col-span-3" />
                  <input placeholder="DNI" value={as.dni} onChange={(e) => { const n = [...payload.asistentes]; n[idx].dni = e.target.value; setPayload({ ...payload, asistentes: n }); }} className="rounded-lg border px-2 py-1.5 text-xs sm:col-span-2" />
                  <input placeholder="Apellidos y Nombres" value={as.apellidosNombres} onChange={(e) => { const n = [...payload.asistentes]; n[idx].apellidosNombres = e.target.value; setPayload({ ...payload, asistentes: n }); }} className="rounded-lg border px-2 py-1.5 text-xs sm:col-span-6" />
                  <button type="button" onClick={() => setPayload({ ...payload, asistentes: payload.asistentes.filter((_: any, i: number) => i !== idx) })} className="flex items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-50 sm:col-span-1">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Digital Signatures Panel */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">Firmas Digitales (Celular / Mouse)</h3>
          <p className="text-xs text-slate-500">
            Las firmas confirmadas aquí se incrustarán automáticamente al descargar el documento.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {meta.signatureSlots.map((slot) => {
            const sig = signatures[slot.key];
            const allowed = !isReadOnly && canSignSlot(slot.key, currentUser);
            return (
              <SignaturePad
                key={slot.key}
                label={slot.label}
                signerName={
                  sig?.name ||
                  (allowed ? `Firmará como: ${currentUser.fullName}` : 'Reservado para rol autorizado')
                }
                existingDataUrl={sig?.dataUrl}
                signedAt={sig?.signedAt}
                savedUserSignature={currentUser.savedSignature}
                disabled={!allowed}
                onSave={(dataUrl, saveAsDefault) => handleSignatureSave(slot.key, slot.label, dataUrl, saveAsDefault)}
              />
            );
          })}
        </div>
      </div>
      </fieldset>
    </div>
  );
};
