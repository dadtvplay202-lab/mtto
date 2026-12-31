import { FilterSelect } from '../components/FilterSelect';
import React, { useMemo, useState } from 'react';
import {
  Plus,
  CalendarClock,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Sparkles,
  Pencil,
  Trash2,
  Check,
  X,
  History,
  Search,
  Wrench,
  FileText,
  Activity,
} from 'lucide-react';
import {
  ActivityRecord,
  EquipmentItem,
  OfficialFormRecord,
  PredictiveReading,
  PreventiveFrequency,
  PreventivePlan,
  User,
} from '../types';
import { isSupervisorUser } from '../data/catalog';
import { StatusBadge } from '../components/StatusBadge';
import { SearchableSelect } from '../components/SearchableSelect';

interface PreventivePageProps {
  plans: PreventivePlan[];
  equipment: EquipmentItem[];
  lines: string[];
  users: User[];
  activities: ActivityRecord[];
  forms: OfficialFormRecord[];
  predictive: PredictiveReading[];
  currentUser: User;
  onSavePlans: (next: PreventivePlan[]) => void;
  onAddActivities: (newItems: ActivityRecord[]) => void;
}

const FREQ_LABELS: Record<PreventiveFrequency, string> = {
  DIARIA: 'Diaria',
  SEMANAL: 'Semanal',
  QUINCENAL: 'Quincenal',
  MENSUAL: 'Mensual',
  BIMESTRAL: 'Bimestral',
  TRIMESTRAL: 'Trimestral',
  SEMESTRAL: 'Semestral',
  ANUAL: 'Anual',
};

function getTodayISO(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

function getCurrentMonthYM(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
}

export function advanceDateByFrequency(isoDate: string, freq: PreventiveFrequency): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : getTodayISO();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  switch (freq) {
    case 'DIARIA':
      dt.setDate(dt.getDate() + 1);
      break;
    case 'SEMANAL':
      dt.setDate(dt.getDate() + 7);
      break;
    case 'QUINCENAL':
      dt.setDate(dt.getDate() + 15);
      break;
    case 'MENSUAL':
      dt.setMonth(dt.getMonth() + 1);
      break;
    case 'BIMESTRAL':
      dt.setDate(1);
      dt.setMonth(dt.getMonth() + 2);
      dt.setDate(Math.min(d, new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate()));
      break;
    case 'TRIMESTRAL':
      dt.setMonth(dt.getMonth() + 3);
      break;
    case 'SEMESTRAL':
      dt.setMonth(dt.getMonth() + 6);
      break;
    case 'ANUAL':
      dt.setFullYear(dt.getFullYear() + 1);
      break;
  }
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function diffDays(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00`).getTime();
  const b = new Date(`${toIso}T00:00:00`).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function getWeekFromIso(iso: string): string {
  const day = Number(iso.slice(8, 10)) || 1;
  if (day <= 7) return 'SEMANA N°1';
  if (day <= 14) return 'SEMANA N°2';
  if (day <= 21) return 'SEMANA N°3';
  return 'SEMANA N°4';
}

function buildDupKey(activity: string, line: string, startDate: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  return `${norm(activity)}|${norm(line)}|${startDate.slice(0, 10)}`;
}

function formatShortUser(u: User): string {
  const s = u.username.trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : u.fullName;
}

export function getPlanAlertStatus(plan: PreventivePlan, todayIso: string): {
  status: 'VENCIDO' | 'PROXIMO' | 'AL_DIA';
  daysLeft: number;
} {
  const daysLeft = diffDays(todayIso, plan.nextDueDate || todayIso);
  if (daysLeft < 0) return { status: 'VENCIDO', daysLeft };
  if (daysLeft <= (plan.alertDaysBefore ?? 3)) return { status: 'PROXIMO', daysLeft };
  return { status: 'AL_DIA', daysLeft };
}

export const PreventivePage: React.FC<PreventivePageProps> = ({
  plans,
  equipment,
  lines,
  users,
  activities,
  forms,
  predictive,
  currentUser,
  onSavePlans,
  onAddActivities,
}) => {
  const todayIso = getTodayISO();
  const [tab, setTab] = useState<'plans' | 'history'>('plans');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [alertFilter, setAlertFilter] = useState<'ALL' | 'VENCIDO' | 'PROXIMO' | 'AL_DIA'>('ALL');
  const [freqFilter, setFreqFilter] = useState<string>('ALL');
  const [genMonth, setGenMonth] = useState<string>(getCurrentMonthYM);
  const [bannerMsg, setBannerMsg] = useState('');

  // Equipment life-sheet selection
  const [selectedEquipment, setSelectedEquipment] = useState<string>('');
  const [eqSearch, setEqSearch] = useState('');

  const [form, setForm] = useState({
    equipmentId: '',
    equipmentName: '',
    line: lines[0] || 'LINEA PULPAS/CONCENTRADOS 1',
    taskName: '',
    frequency: 'MENSUAL' as PreventiveFrequency,
    assignedPersonnel: [] as string[],
    estimatedHours: '2',
    nextDueDate: todayIso,
    alertDaysBefore: '3',
    notes: '',
  });

  const activeTechs = useMemo(
    () => users.filter((u) => u.active && !isSupervisorUser(u)),
    [users]
  );
  const catalogOptions = useMemo(
    () => [
      { value: '', label: '-- Elegir o escribir abajo --' },
      ...equipment.map((eq) => ({
        value: eq.id,
        label: `${eq.name} (${eq.line})`,
        searchText: `${eq.code} ${eq.nisiraCode || ''}`,
      })),
    ],
    [equipment]
  );
  const lineOptions = useMemo(
    () => [
      ...(form.line && !lines.includes(form.line) ? [{ value: form.line, label: form.line }] : []),
      ...lines.map((line) => ({ value: line, label: line })),
    ],
    [lines, form.line]
  );

  const stats = useMemo(() => {
    let vencidos = 0;
    let proximos = 0;
    let alDia = 0;
    plans.filter((p) => p.active).forEach((p) => {
      const st = getPlanAlertStatus(p, todayIso).status;
      if (st === 'VENCIDO') vencidos++;
      else if (st === 'PROXIMO') proximos++;
      else alDia++;
    });
    return { total: plans.filter((p) => p.active).length, vencidos, proximos, alDia };
  }, [plans, todayIso]);

  const filteredPlans = useMemo(() => {
    return plans
      .filter((p) => {
        const st = getPlanAlertStatus(p, todayIso).status;
        if (alertFilter !== 'ALL' && st !== alertFilter) return false;
        if (freqFilter !== 'ALL' && p.frequency !== freqFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const hit =
            p.equipmentName.toLowerCase().includes(q) ||
            p.taskName.toLowerCase().includes(q) ||
            p.line.toLowerCase().includes(q) ||
            (p.assignedPersonnel || []).join(' ').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => (a.nextDueDate || '').localeCompare(b.nextDueDate || ''));
  }, [plans, alertFilter, freqFilter, search, todayIso]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      equipmentId: '',
      equipmentName: '',
      line: lines[0] || 'LINEA PULPAS/CONCENTRADOS 1',
      taskName: '',
      frequency: 'MENSUAL',
      assignedPersonnel: [],
      estimatedHours: '2',
      nextDueDate: todayIso,
      alertDaysBefore: '3',
      notes: '',
    });
    setShowForm(true);
  };

  const openEdit = (p: PreventivePlan) => {
    setEditingId(p.id);
    setForm({
      equipmentId: p.equipmentId || '',
      equipmentName: p.equipmentName,
      line: p.line,
      taskName: p.taskName,
      frequency: p.frequency,
      assignedPersonnel: [...(p.assignedPersonnel || [])],
      estimatedHours: p.estimatedHours ? String(p.estimatedHours) : '',
      nextDueDate: p.nextDueDate || todayIso,
      alertDaysBefore: String(p.alertDaysBefore ?? 3),
      notes: p.notes || '',
    });
    setShowForm(true);
  };

  const toggleTech = (shortName: string) => {
    setForm((prev) => ({
      ...prev,
      assignedPersonnel: prev.assignedPersonnel.includes(shortName)
        ? prev.assignedPersonnel.filter((x) => x !== shortName)
        : [...prev.assignedPersonnel, shortName],
    }));
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.equipmentName.trim() || !form.taskName.trim() || !form.nextDueDate) return;

    if (editingId) {
      onSavePlans(
        plans.map((p) =>
          p.id === editingId
            ? {
                ...p,
                equipmentId: form.equipmentId || undefined,
                equipmentName: form.equipmentName.trim().toUpperCase(),
                line: form.line,
                taskName: form.taskName.trim(),
                frequency: form.frequency,
                assignedPersonnel: form.assignedPersonnel,
                estimatedHours: form.estimatedHours ? Math.max(0, Number(form.estimatedHours) || 0) : undefined,
                nextDueDate: form.nextDueDate,
                alertDaysBefore: Math.max(0, Number(form.alertDaysBefore) || 0),
                notes: form.notes.trim() || undefined,
              }
            : p
        )
      );
    } else {
      const next: PreventivePlan = {
        id: `pm-${Date.now()}`,
        equipmentId: form.equipmentId || undefined,
        equipmentName: form.equipmentName.trim().toUpperCase(),
        line: form.line,
        taskName: form.taskName.trim(),
        frequency: form.frequency,
        assignedPersonnel: form.assignedPersonnel,
        estimatedHours: form.estimatedHours ? Math.max(0, Number(form.estimatedHours) || 0) : undefined,
        nextDueDate: form.nextDueDate,
        alertDaysBefore: Math.max(0, Number(form.alertDaysBefore) || 0),
        active: true,
        notes: form.notes.trim() || undefined,
      };
      onSavePlans([next, ...plans]);
    }
    setShowForm(false);
    setEditingId(null);
  };

  const handleGenerateOneNow = (plan: PreventivePlan) => {
    const existingKeys = new Set(activities.map((a) => buildDupKey(a.activity, a.line, a.startDate || '')));
    const title = `[PM] ${plan.equipmentName}: ${plan.taskName}`;
    const targetDate = plan.nextDueDate || todayIso;
    const key = buildDupKey(title, plan.line, targetDate);
    if (existingKeys.has(key)) {
      setBannerMsg(`ℹ️ Ya existe una actividad programada para "${plan.equipmentName}" el ${targetDate}.`);
      setTimeout(() => setBannerMsg(''), 4500);
      return;
    }
    const newAct: ActivityRecord = {
      id: `act-pm-${Date.now()}`,
      month: targetDate.slice(0, 7),
      week: getWeekFromIso(targetDate),
      activity: title,
      startDate: targetDate,
      endDate: targetDate,
      line: plan.line,
      equipmentName: plan.equipmentName,
      assignedPersonnel: plan.assignedPersonnel.length > 0 ? plan.assignedPersonnel : [currentUser.fullName],
      observation: `Generado de Plan Preventivo (${FREQ_LABELS[plan.frequency]})`,
      purchaseService: '',
      purchaseStatus: 'NO APLICA',
      status: 'PROGRAMADO',
      maintenanceType: 'PREVENTIVO',
      createdBy: currentUser.fullName,
      createdAt: new Date().toISOString(),
    };
    onAddActivities([newAct]);
    setBannerMsg(`✓ Actividad preventiva generada en Programa de Actividades para el ${targetDate}.`);
    setTimeout(() => setBannerMsg(''), 5000);
  };

  const handleMarkExecuted = (plan: PreventivePlan) => {
    const nextDue = advanceDateByFrequency(todayIso, plan.frequency);
    onSavePlans(
      plans.map((p) =>
        p.id === plan.id
          ? { ...p, lastDoneDate: todayIso, nextDueDate: nextDue }
          : p
      )
    );
    setBannerMsg(`✓ Preventivo de ${plan.equipmentName} marcado como ejecutado hoy. Próximo vencimiento: ${nextDue}.`);
    setTimeout(() => setBannerMsg(''), 5000);
  };

  const handleGenerateMonthActivities = () => {
    if (!/^\d{4}-\d{2}$/.test(genMonth)) return;
    const [yStr, mStr] = genMonth.split('-');
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const monthStart = `${genMonth}-01`;
    const monthEnd = `${genMonth}-${String(daysInMonth).padStart(2, '0')}`;

    const existingKeys = new Set(activities.map((a) => buildDupKey(a.activity, a.line, a.startDate || '')));
    const generated: ActivityRecord[] = [];
    let skipped = 0;

    plans
      .filter((p) => p.active)
      .forEach((plan) => {
        const datesToCreate: string[] = [];
        const baseDue = plan.nextDueDate || monthStart;

        if (plan.frequency === 'DIARIA') {
          // Lunes a Sábado del mes seleccionado
          for (let d = 1; d <= daysInMonth; d++) {
            const dt = new Date(year, monthIdx, d);
            if (dt.getDay() === 0) continue; // omitir domingo
            datesToCreate.push(`${genMonth}-${String(d).padStart(2, '0')}`);
          }
        } else if (plan.frequency === 'SEMANAL' || plan.frequency === 'QUINCENAL') {
          const step = plan.frequency === 'SEMANAL' ? 7 : 15;
          // Anchor from baseDue or day 1 of month
          let cursor = new Date(`${baseDue}T00:00:00`);
          const startDt = new Date(`${monthStart}T00:00:00`);
          const endDt = new Date(`${monthEnd}T00:00:00`);
          while (cursor > startDt) {
            cursor.setDate(cursor.getDate() - step);
          }
          while (cursor <= endDt) {
            if (cursor >= startDt) {
              const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
              datesToCreate.push(iso);
            }
            cursor.setDate(cursor.getDate() + step);
          }
        } else {
          // MENSUAL, BIMESTRAL, TRIMESTRAL, SEMESTRAL, ANUAL
          if (baseDue.slice(0, 7) === genMonth) {
            datesToCreate.push(baseDue);
          } else if (plan.frequency === 'MENSUAL') {
            const targetDay = Math.min(Number(baseDue.slice(8, 10)) || 1, daysInMonth);
            datesToCreate.push(`${genMonth}-${String(targetDay).padStart(2, '0')}`);
          } else {
            // Check if advancing from baseDue lands in genMonth
            let probe = baseDue;
            for (let k = 0; k < 12 && probe <= monthEnd; k++) {
              if (probe.slice(0, 7) === genMonth) {
                datesToCreate.push(probe);
                break;
              }
              probe = advanceDateByFrequency(probe, plan.frequency);
            }
          }
        }

        const title = `[PM] ${plan.equipmentName}: ${plan.taskName}`;
        datesToCreate.forEach((iso, idx) => {
          const key = buildDupKey(title, plan.line, iso);
          if (existingKeys.has(key)) {
            skipped++;
            return;
          }
          existingKeys.add(key);
          generated.push({
            id: `act-pm-${plan.id}-${iso}-${idx}-${Date.now()}`,
            month: genMonth,
            week: getWeekFromIso(iso),
            activity: title,
            startDate: iso,
            endDate: iso,
            line: plan.line,
            equipmentName: plan.equipmentName,
            assignedPersonnel: plan.assignedPersonnel.length > 0 ? plan.assignedPersonnel : [currentUser.fullName],
            observation: `Plan Preventivo (${FREQ_LABELS[plan.frequency]})`,
            purchaseService: '',
            purchaseStatus: 'NO APLICA',
            status: 'PROGRAMADO',
            maintenanceType: 'PREVENTIVO',
            createdBy: currentUser.fullName,
            createdAt: new Date().toISOString(),
          });
        });
      });

    if (generated.length === 0) {
      setBannerMsg(
        skipped > 0
          ? `✓ Todas las actividades preventivas de ${genMonth} ya estaban generadas (${skipped} ya existentes).`
          : `ℹ️ No hay planes preventivos programados para ${genMonth}. Agrega al menos un plan primero.`
      );
      setTimeout(() => setBannerMsg(''), 5500);
      return;
    }

    onAddActivities(generated);
    setBannerMsg(
      `✓ Se generaron ${generated.length} actividad(es) preventiva(s) en Programa de Actividades para ${genMonth}` +
        (skipped > 0 ? ` (${skipped} ya existían y se omitieron).` : '.')
    );
    setTimeout(() => setBannerMsg(''), 6000);
  };

  // === EQUIPMENT LIFE SHEET (HOJA DE VIDA) ===
  const allEquipmentNames = useMemo(() => {
    const map = new Map<string, { name: string; line: string; code?: string }>();
    equipment.forEach((eq) => {
      const key = eq.name.trim().toUpperCase();
      if (key) map.set(key, { name: key, line: eq.line, code: eq.code });
    });
    plans.forEach((p) => {
      const key = p.equipmentName.trim().toUpperCase();
      if (key && !map.has(key)) map.set(key, { name: key, line: p.line });
    });
    activities.forEach((a) => {
      const key = (a.equipmentName || '').trim().toUpperCase();
      if (key && !map.has(key)) map.set(key, { name: key, line: a.line });
    });
    forms.forEach((f) => {
      const key = (f.equipment || '').trim().toUpperCase();
      if (key && !map.has(key)) map.set(key, { name: key, line: f.line || '' });
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [equipment, plans, activities, forms]);

  const filteredEquipmentList = useMemo(() => {
    if (!eqSearch.trim()) return allEquipmentNames;
    const q = eqSearch.toLowerCase();
    return allEquipmentNames.filter(
      (e) => e.name.toLowerCase().includes(q) || e.line.toLowerCase().includes(q) || (e.code || '').toLowerCase().includes(q)
    );
  }, [allEquipmentNames, eqSearch]);

  const activeEqName = selectedEquipment || filteredEquipmentList[0]?.name || '';

  const eqHistory = useMemo(() => {
    if (!activeEqName) return { acts: [], frms: [], preds: [], plans: [], totalHours: 0, totalDowntime: 0 };
    const needle = activeEqName.toLowerCase();
    const acts = activities
      .filter(
        (a) =>
          (a.equipmentName || '').toLowerCase().includes(needle) ||
          a.activity.toLowerCase().includes(needle)
      )
      .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    const frms = forms
      .filter(
        (f) =>
          (f.equipment || '').toLowerCase().includes(needle) ||
          f.title.toLowerCase().includes(needle)
      )
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const preds = predictive
      .filter((pr) => pr.equipment.toLowerCase().includes(needle))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const eqPlans = plans.filter((p) => p.equipmentName.toLowerCase() === needle);
    const totalHours = Math.round(acts.reduce((s, a) => s + (a.hoursWorked || 0), 0) * 10) / 10;
    const totalDowntime = acts.reduce((s, a) => s + (a.downtimeMinutes || 0), 0);
    return { acts, frms, preds, plans: eqPlans, totalHours, totalDowntime };
  }, [activeEqName, activities, forms, predictive, plans]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Mantenimiento Preventivo Automático y Hoja de Vida
          </h2>
          <p className="text-xs text-slate-500">
            Planes preventivos recurrentes por equipo, generación automática de actividades del mes, alertas de vencimiento e historial completo
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('plans')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              tab === 'plans' ? 'bg-agromar-700 text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
            }`}
          >
            <CalendarClock className="h-4 w-4" /> Planes Preventivos ({plans.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              tab === 'history' ? 'bg-agromar-700 text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
            }`}
          >
            <History className="h-4 w-4" /> Hoja de Vida por Equipo ({allEquipmentNames.length})
          </button>
        </div>
      </div>

      {bannerMsg && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
          {bannerMsg}
        </div>
      )}

      {tab === 'plans' ? (
        <div className="space-y-4">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setAlertFilter('ALL')}
              className={`rounded-2xl border bg-white p-3.5 text-left shadow-sm transition ${
                alertFilter === 'ALL' ? 'border-agromar-500 ring-1 ring-agromar-500' : 'border-slate-200'
              }`}
            >
              <span className="text-[11px] font-bold uppercase text-slate-500">Planes Activos</span>
              <p className="mt-1 text-2xl font-black text-slate-900">{stats.total}</p>
            </button>
            <button
              type="button"
              onClick={() => setAlertFilter('VENCIDO')}
              className={`rounded-2xl border bg-white p-3.5 text-left shadow-sm transition ${
                alertFilter === 'VENCIDO' ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between text-rose-600">
                <span className="text-[11px] font-bold uppercase">Vencidos</span>
                <AlertTriangle className="h-4 w-4" />
              </div>
              <p className="mt-1 text-2xl font-black text-rose-700">{stats.vencidos}</p>
            </button>
            <button
              type="button"
              onClick={() => setAlertFilter('PROXIMO')}
              className={`rounded-2xl border bg-white p-3.5 text-left shadow-sm transition ${
                alertFilter === 'PROXIMO' ? 'border-amber-500 ring-1 ring-amber-500' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between text-amber-600">
                <span className="text-[11px] font-bold uppercase">Próximos a Vencer</span>
                <Clock className="h-4 w-4" />
              </div>
              <p className="mt-1 text-2xl font-black text-amber-700">{stats.proximos}</p>
            </button>
            <button
              type="button"
              onClick={() => setAlertFilter('AL_DIA')}
              className={`rounded-2xl border bg-white p-3.5 text-left shadow-sm transition ${
                alertFilter === 'AL_DIA' ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between text-emerald-600">
                <span className="text-[11px] font-bold uppercase">Al Día</span>
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <p className="mt-1 text-2xl font-black text-emerald-700">{stats.alDia}</p>
            </button>
          </div>

          {/* Action Bar: Generate Month + Filters + New Plan */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar equipo, tarea, técnico..."
                  className="w-56 rounded-xl border border-slate-200 py-1.5 pl-8 pr-2 text-xs"
                />
              </div>
              <FilterSelect
                value={freqFilter}
                onChange={(e) => setFreqFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="ALL">Todas las frecuencias</option>
                {(Object.keys(FREQ_LABELS) as PreventiveFrequency[]).map((f) => (
                  <option key={f} value={f}>{FREQ_LABELS[f]}</option>
                ))}
              </FilterSelect>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-2.5 py-1">
                <input
                  type="month"
                  value={genMonth}
                  onChange={(e) => setGenMonth(e.target.value)}
                  className="bg-transparent text-xs font-bold text-blue-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleGenerateMonthActivities}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                  title="Crea automáticamente en Programa de Actividades todas las preventivas que tocan este mes"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Generar Mes
                </button>
              </div>
              <button
                type="button"
                onClick={openNew}
                className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-700 px-4 py-2 text-xs font-bold text-white hover:bg-agromar-800"
              >
                <Plus className="h-4 w-4" /> Nuevo Plan Preventivo
              </button>
            </div>
          </div>

          {/* Add / Edit Form */}
          {showForm && (
            <form
              onSubmit={handleSavePlan}
              className="space-y-4 rounded-2xl border border-agromar-300 bg-white p-4 shadow-md"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-agromar-800">
                  {editingId ? 'Editar Plan Preventivo' : 'Nuevo Plan Preventivo por Equipo'}
                </h3>
                <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">EQUIPO DEL CATÁLOGO</label>
                  <SearchableSelect
                    options={catalogOptions}
                    value={form.equipmentId}
                    onChange={(equipmentId) => {
                      const eq = equipment.find((item) => item.id === equipmentId);
                      setForm((previous) => ({
                        ...previous,
                        equipmentId,
                        equipmentName: eq ? eq.name : previous.equipmentName,
                        line: eq ? eq.line : previous.line,
                      }));
                    }}
                    placeholder="-- Elegir o escribir abajo --"
                    searchPlaceholder="Buscar equipo o código..."
                    ariaLabel="Equipo del catálogo"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">NOMBRE DEL EQUIPO *</label>
                  <input
                    required
                    value={form.equipmentName}
                    onChange={(e) => setForm({ ...form, equipmentName: e.target.value })}
                    placeholder="Ej: VOTATOR, CALDERA ECLIPSE..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold uppercase"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">LÍNEA / ÁREA *</label>
                  <SearchableSelect
                    options={lineOptions}
                    value={form.line}
                    onChange={(line) => setForm((previous) => ({ ...previous, line }))}
                    placeholder="Elegir línea / área"
                    searchPlaceholder="Buscar línea o área..."
                    ariaLabel="Línea o área"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">FRECUENCIA *</label>
                  <FilterSelect
                    value={form.frequency}
                    onChange={(e) => setForm({ ...form, frequency: e.target.value as PreventiveFrequency })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  >
                    {(Object.keys(FREQ_LABELS) as PreventiveFrequency[]).map((f) => (
                      <option key={f} value={f}>{FREQ_LABELS[f]}</option>
                    ))}
                  </FilterSelect>
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="mb-1 block text-xs font-bold text-slate-600">TAREA PREVENTIVA A REALIZAR *</label>
                  <input
                    required
                    value={form.taskName}
                    onChange={(e) => setForm({ ...form, taskName: e.target.value })}
                    placeholder="Ej: Cambio de sellos mecánicos, revisión de rodamientos y ajuste de fajas"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">PRÓXIMO VENCIMIENTO *</label>
                  <input
                    type="date"
                    required
                    value={form.nextDueDate}
                    onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">ALERTAR DÍAS ANTES</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={form.alertDaysBefore}
                    onChange={(e) => setForm({ ...form, alertDaysBefore: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">HORAS ESTIMADAS (HH)</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={form.estimatedHours}
                    onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })}
                    placeholder="Ej: 2.5"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">NOTAS / REPUESTOS</label>
                  <input
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Ej: Grasa grado alimenticio H1"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="mb-1.5 block text-xs font-bold text-slate-600">
                    TÉCNICOS RESPONSABLES ({form.assignedPersonnel.length})
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {activeTechs.map((u) => {
                      const short = formatShortUser(u);
                      const sel = form.assignedPersonnel.includes(short);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => toggleTech(short)}
                          title={u.fullName}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition ${
                            sel
                              ? 'border-agromar-700 bg-agromar-700 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {sel && <Check className="h-3 w-3" />} {short}
                        </button>
                      );
                    })}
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
                  {editingId ? 'Guardar Cambios' : 'Guardar Plan Preventivo'}
                </button>
              </div>
            </form>
          )}

          {/* Plans Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 text-[11px] uppercase text-white">
                  <tr>
                    <th className="px-3 py-3">Equipo / Línea</th>
                    <th className="px-3 py-3">Tarea Preventiva</th>
                    <th className="px-3 py-3 text-center">Frecuencia</th>
                    <th className="px-3 py-3">Técnicos</th>
                    <th className="px-3 py-3 text-center">Último / Próximo</th>
                    <th className="px-3 py-3 text-center">Estado Vencimiento</th>
                    <th className="px-3 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPlans.map((p) => {
                    const { status, daysLeft } = getPlanAlertStatus(p, todayIso);
                    const badge =
                      status === 'VENCIDO'
                        ? { cls: 'bg-rose-100 text-rose-800 border-rose-200', txt: `🔴 Vencido hace ${Math.abs(daysLeft)}d` }
                        : status === 'PROXIMO'
                        ? {
                            cls: 'bg-amber-100 text-amber-900 border-amber-200',
                            txt: daysLeft === 0 ? '🟡 Vence HOY' : `🟡 Vence en ${daysLeft}d`,
                          }
                        : { cls: 'bg-emerald-100 text-emerald-800 border-emerald-200', txt: `🟢 En ${daysLeft} días` };
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEquipment(p.equipmentName);
                              setTab('history');
                            }}
                            className="text-left font-extrabold text-agromar-800 hover:underline"
                            title="Ver Hoja de Vida de este equipo"
                          >
                            {p.equipmentName}
                          </button>
                          <p className="text-[10px] font-bold text-red-700">{p.line}</p>
                        </td>
                        <td className="max-w-xs px-3 py-3">
                          <p className="font-semibold text-slate-900">{p.taskName}</p>
                          {p.notes && <p className="text-[10px] text-slate-500">{p.notes}</p>}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <span className="rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-extrabold text-blue-800">
                            {FREQ_LABELS[p.frequency]}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-slate-700">
                          {p.assignedPersonnel.length > 0 ? p.assignedPersonnel.join(' / ') : 'Sin asignar'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-center">
                          <p className="font-extrabold text-slate-900">{p.nextDueDate}</p>
                          <p className="text-[10px] text-slate-400">
                            Últ.: {p.lastDoneDate || '—'}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-center">
                          <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${badge.cls}`}>
                            {badge.txt}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleGenerateOneNow(p)}
                              className="rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-800 hover:bg-blue-100"
                              title="Crear actividad en Programa de Actividades para la fecha de vencimiento"
                            >
                              + Programar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkExecuted(p)}
                              className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                              title="Marcar ejecutado hoy y avanzar al siguiente ciclo"
                            >
                              ✓ Hecho
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                              title="Editar plan"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`¿Eliminar el plan preventivo de ${p.equipmentName}?`)) {
                                  onSavePlans(plans.filter((x) => x.id !== p.id));
                                }
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Eliminar plan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredPlans.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs text-slate-400">
                        Aún no tienes planes preventivos registrados. Pulsa <strong>+ Nuevo Plan Preventivo</strong> para crear tu primer plan recurrente por equipo.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* === TAB 2: HOJA DE VIDA / HISTORIAL POR EQUIPO === */
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left Equipment Directory */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm lg:col-span-4">
            <div className="relative mb-3">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={eqSearch}
                onChange={(e) => setEqSearch(e.target.value)}
                placeholder="Buscar equipo o línea..."
                className="w-full rounded-xl border border-slate-200 py-1.5 pl-8 pr-2 text-xs"
              />
            </div>
            <div className="max-h-[540px] space-y-1 overflow-y-auto pr-1">
              {filteredEquipmentList.map((eq) => (
                <button
                  key={eq.name}
                  type="button"
                  onClick={() => setSelectedEquipment(eq.name)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    activeEqName === eq.name
                      ? 'bg-agromar-700 font-extrabold text-white shadow-sm'
                      : 'bg-slate-50 font-semibold text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{eq.name}</span>
                  <span
                    className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      activeEqName === eq.name ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                    }`}
                  >
                    {eq.line || 'PLANTA'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Right Equipment History Details */}
          <div className="space-y-4 lg:col-span-8">
            {activeEqName ? (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="rounded bg-agromar-100 px-2 py-0.5 text-[10px] font-extrabold text-agromar-800">
                        HOJA DE VIDA DEL EQUIPO
                      </span>
                      <h3 className="mt-1 text-lg font-black text-slate-900">{activeEqName}</h3>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-xl bg-slate-100 px-3 py-1.5 font-bold text-slate-700">
                        Actividades: <strong>{eqHistory.acts.length}</strong>
                      </span>
                      <span className="rounded-xl bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800">
                        Horas: <strong>{eqHistory.totalHours} h</strong>
                      </span>
                      <span className="rounded-xl bg-rose-50 px-3 py-1.5 font-bold text-rose-800">
                        Paradas: <strong>{eqHistory.totalDowntime} min</strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Activities History */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-700">
                    <Wrench className="h-4 w-4 text-agromar-700" /> Historial de Mantenimientos ({eqHistory.acts.length})
                  </h4>
                  {eqHistory.acts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      Sin mantenimientos registrados aún para este equipo.
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {eqHistory.acts.map((a) => (
                        <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                          <div>
                            <p className="font-bold text-slate-900">{a.activity}</p>
                            <p className="text-[11px] text-slate-500">
                              {a.startDate || '-'} • {a.assignedPersonnel.join(' / ')}
                              {a.hoursWorked ? ` • ${a.hoursWorked}h` : ''}
                              {a.downtimeMinutes ? ` • 🔴 Parada ${a.downtimeMinutes}m` : ''}
                            </p>
                          </div>
                          <StatusBadge status={a.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Official Forms & Predictive */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-700">
                      <FileText className="h-4 w-4 text-blue-700" /> Formatos Oficiales ({eqHistory.frms.length})
                    </h4>
                    {eqHistory.frms.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">Sin formatos vinculados.</p>
                    ) : (
                      <div className="max-h-48 space-y-1.5 overflow-y-auto">
                        {eqHistory.frms.map((f) => (
                          <div key={f.id} className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                            <span className="font-extrabold text-agromar-800">{f.code}</span> • {f.date}
                            <p className="truncate font-semibold text-slate-700">{f.title}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-700">
                      <Activity className="h-4 w-4 text-amber-600" /> Lecturas Predictivas ({eqHistory.preds.length})
                    </h4>
                    {eqHistory.preds.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">Sin lecturas predictivas.</p>
                    ) : (
                      <div className="max-h-48 space-y-1.5 overflow-y-auto">
                        {eqHistory.preds.map((pr) => (
                          <div key={pr.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                            <div>
                              <span className="font-bold text-slate-800">{pr.date}</span>
                              <p className="text-slate-500">
                                {pr.temperatureC ? `${pr.temperatureC}°C ` : ''}
                                {pr.vibrationMmS ? `${pr.vibrationMmS} mm/s` : ''}
                              </p>
                            </div>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                                pr.condition === 'CRITICO'
                                  ? 'bg-rose-100 text-rose-800'
                                  : pr.condition === 'ALERTA'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {pr.condition}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
                Selecciona un equipo de la izquierda para ver su Hoja de Vida completa.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
