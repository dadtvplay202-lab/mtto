import { FilterSelect } from '../components/FilterSelect';
import React, { useMemo, useState } from 'react';
import {
  Wrench,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileSignature,
  Activity,
  Timer,
  CalendarClock,
  ShieldCheck,
  Layers,
  DollarSign,
  TrendingUp,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { AppDatabase, OfficialFormatCode, User } from '../types';
import { ROLE_LABELS, isActivityAssignedToUser, isFormVisibleToUser, isSupervisorUser } from '../data/catalog';
import { StatusBadge, getStatusBadgeClass } from '../components/StatusBadge';
import { NavKey } from '../components/Layout';
import { getPlanAlertStatus } from './PreventivePage';

interface DashboardPageProps {
  db: AppDatabase;
  user: User;
  onNavigate: (nav: NavKey) => void;
  onOpenFormat: (code: OfficialFormatCode, recordId?: string) => void;
}

const PIE_COLORS: Record<string, string> = {
  TERMINADO: '#16a34a',
  PROCESO: '#eab308',
  PENDIENTE: '#9333ea',
  EMERGENCIA: '#dc2626',
  PROGRAMADO: '#2563eb',
};

const MONTHS_SHORT_ES: Record<string, string> = {
  '01': 'ENE', '02': 'FEB', '03': 'MAR', '04': 'ABR',
  '05': 'MAY', '06': 'JUN', '07': 'JUL', '08': 'AGO',
  '09': 'SET', '10': 'OCT', '11': 'NOV', '12': 'DIC',
};

function getCurrentYM(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getCurrentYear(): string {
  return String(new Date().getFullYear());
}

function getWeekOfDay(dateStr?: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const d = Number(dateStr.slice(8, 10));
  if (d <= 7) return 'S1';
  if (d <= 14) return 'S2';
  if (d <= 21) return 'S3';
  return 'S4';
}

function getCurrentWeekCode(): string {
  const d = new Date().getDate();
  if (d <= 7) return 'S1';
  if (d <= 14) return 'S2';
  if (d <= 21) return 'S3';
  return 'S4';
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  db,
  user,
  onNavigate,
  onOpenFormat,
}) => {
  const isSup = isSupervisorUser(user);
  const [compMode, setCompMode] = useState<'WEEK' | 'MONTH' | 'YEAR'>('MONTH');
  const [compYear, setCompYear] = useState<string>(getCurrentYear);
  const [compMonth, setCompMonth] = useState<string>(getCurrentYM);
  const [compWeek, setCompWeek] = useState<string>(getCurrentWeekCode);
  const [monthlyChartMetric, setMonthlyChartMetric] = useState<'compliance' | 'volume' | 'hours_cost'>('compliance');
  const [costGroupMode, setCostGroupMode] = useState<'line' | 'equipment'>('line');

  const scopedActivities = useMemo(
    () =>
      isSup
        ? db.activities
        : db.activities.filter((a) => isActivityAssignedToUser(a.assignedPersonnel, user, db.users)),
    [db.activities, db.users, isSup, user]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>([getCurrentYM()]);
    scopedActivities.forEach((a) => {
      const m = (a.month || (a.startDate ? a.startDate.slice(0, 7) : '')).slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
    });
    return Array.from(set).sort().reverse();
  }, [scopedActivities]);

  const availableYears = useMemo(() => {
    const set = new Set<string>([getCurrentYear()]);
    availableMonths.forEach((ym) => set.add(ym.slice(0, 4)));
    return Array.from(set).sort().reverse();
  }, [availableMonths]);

  const complianceActivities = useMemo(() => {
    return scopedActivities.filter((a) => {
      const actMonth = (a.month || (a.startDate ? a.startDate.slice(0, 7) : '')).slice(0, 7);
      if (compMode === 'YEAR') {
        return actMonth.startsWith(compYear);
      }
      if (compMode === 'MONTH') {
        return actMonth === compMonth;
      }
      // WEEK
      if (actMonth !== compMonth) return false;
      return getWeekOfDay(a.startDate || a.endDate) === compWeek;
    });
  }, [scopedActivities, compMode, compYear, compMonth, compWeek]);

  const scopedForms = isSup
    ? db.forms
    : db.forms.filter((f) => isFormVisibleToUser(f, user));

  const scopedPredictive = isSup
    ? db.predictive
    : db.predictive.filter((p) => p.technicianName === user.fullName);

  const totalAct = complianceActivities.length;
  const doneAct = complianceActivities.filter((a) => a.status === 'TERMINADO').length;
  const emergAct = scopedActivities.filter((a) => a.status === 'EMERGENCIA').length;
  const pendingSigs = scopedForms.filter((f) => f.status === 'PENDIENTE_FIRMA' || !f.signatures.revisado);
  const predAlerts = scopedPredictive.filter((p) => p.condition !== 'NORMAL').length;

  // Actividades atrasadas: no terminadas cuya fecha límite (endDate o startDate) ya pasó
  const todayIso = (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  })();
  const overdueAct = scopedActivities.filter((a) => {
    if (a.status === 'TERMINADO') return false;
    const due = (a.endDate || a.startDate || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(due) && due < todayIso;
  }).length;

  // Backlog total acumulado (trabajos pendientes / en proceso / programados / emergencia sin terminar)
  const backlogAct = scopedActivities.filter((a) => a.status !== 'TERMINADO').length;

  // Cumplimiento Preventivo (%) en el periodo seleccionado
  const prevPeriodActs = complianceActivities.filter((a) => a.maintenanceType === 'PREVENTIVO');
  const prevPeriodDone = prevPeriodActs.filter((a) => a.status === 'TERMINADO').length;
  const prevCompliancePct = prevPeriodActs.length > 0 ? Math.round((prevPeriodDone / prevPeriodActs.length) * 100) : 0;

  // Alertas de Mantenimiento Preventivo Automático (vencidos y próximos a vencer)
  const preventiveAlerts = useMemo(() => {
    const activePlans = (db.preventivePlans || []).filter((p) => p.active);
    let overdue = 0;
    let upcoming = 0;
    activePlans.forEach((p) => {
      const st = getPlanAlertStatus(p, todayIso).status;
      if (st === 'VENCIDO') overdue += 1;
      else if (st === 'PROXIMO') upcoming += 1;
    });
    return { overdue, upcoming, total: overdue + upcoming };
  }, [db.preventivePlans, todayIso]);

  // Horas hombre trabajadas en el periodo seleccionado
  const totalHoursWorked = Math.round(
    complianceActivities.reduce((sum, a) => sum + (Number(a.hoursWorked) || 0), 0) * 10
  ) / 10;
  const tasksWithHours = complianceActivities.filter((a) => (Number(a.hoursWorked) || 0) > 0).length;

  // Distribución de trabajos por especialidad (basado en el rol de los técnicos asignados)
  const specialtyData = useMemo(() => {
    const counts = new Map<string, number>();
    const shortLabel = (roleLabel: string) =>
      roleLabel
        .replace(/^Técnico\s+/i, '')
        .replace(/^Supervisor de\s+/i, 'Sup. ')
        .replace(/^Jefe de\s+/i, 'Jefe ');

    complianceActivities.forEach((a) => {
      const assigned = a.assignedPersonnel || [];
      const matchedRoles = new Set<string>();
      db.users.forEach((u) => {
        if (!isSupervisorUser(u) && isActivityAssignedToUser(assigned, u, db.users)) {
          matchedRoles.add(shortLabel(ROLE_LABELS[u.role] || u.role));
        }
      });
      if (matchedRoles.size === 0) {
        matchedRoles.add('General / Mtto');
      }
      matchedRoles.forEach((r) => {
        counts.set(r, (counts.get(r) || 0) + 1);
      });
    });

    return Array.from(counts.entries())
      .map(([name, cantidad]) => ({ name, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [complianceActivities, db.users]);

  // Carga de trabajo por técnico (para ver saturación de un vistazo)
  const techWorkload = useMemo(() => {
    if (!isSup) return [];
    const activeTechs = db.users.filter((u) => u.active && !isSupervisorUser(u));
    return activeTechs
      .map((u) => {
        const myPeriodActs = complianceActivities.filter((a) =>
          isActivityAssignedToUser(a.assignedPersonnel, u, db.users)
        );
        const myAllActive = db.activities.filter(
          (a) => a.status !== 'TERMINADO' && isActivityAssignedToUser(a.assignedPersonnel, u, db.users)
        );
        const done = myPeriodActs.filter((a) => a.status === 'TERMINADO').length;
        const activeCount = myAllActive.length;
        const hours = Math.round(
          myPeriodActs.reduce((sum, a) => sum + (Number(a.hoursWorked) || 0), 0) * 10
        ) / 10;
        const shortName = u.username.charAt(0).toUpperCase() + u.username.slice(1).toLowerCase();
        const level: 'NORMAL' | 'CARGADO' | 'SATURADO' =
          activeCount >= 5 ? 'SATURADO' : activeCount >= 3 ? 'CARGADO' : 'NORMAL';
        return {
          id: u.id,
          name: shortName,
          fullName: u.fullName,
          role: (ROLE_LABELS[u.role] || u.role).replace(/^Técnico\s+/i, ''),
          activeCount,
          done,
          totalPeriod: myPeriodActs.length,
          hours,
          level,
        };
      })
      .sort((a, b) => b.activeCount - a.activeCount || b.hours - a.hours);
  }, [isSup, db.users, db.activities, complianceActivities]);

  // MTTR y MTBF por Equipo / Línea (basado en correctivos, emergencias y paradas de producción)
  const reliabilityStats = useMemo(() => {
    if (!isSup) return [];
    const groups = new Map<string, { failures: number; totalMin: number; dates: number[] }>();
    db.activities.forEach((a) => {
      const isFailure =
        a.maintenanceType === 'CORRECTIVO' ||
        a.maintenanceType === 'EMERGENCIA' ||
        a.status === 'EMERGENCIA' ||
        Boolean(a.stoppedProduction);
      if (!isFailure) return;
      const key = (a.equipmentName && a.equipmentName.trim().toUpperCase()) || (a.line || 'PLANTA').toUpperCase();
      const cur = groups.get(key) || { failures: 0, totalMin: 0, dates: [] };
      cur.failures += 1;
      const mins =
        (a.downtimeMinutes && a.downtimeMinutes > 0
          ? a.downtimeMinutes
          : a.hoursWorked && a.hoursWorked > 0
          ? Math.round(a.hoursWorked * 60)
          : 0);
      cur.totalMin += mins;
      const dStr = (a.startDate || a.endDate || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
        const ts = new Date(`${dStr}T00:00:00`).getTime();
        if (!isNaN(ts)) cur.dates.push(ts);
      }
      groups.set(key, cur);
    });

    return Array.from(groups.entries())
      .map(([equipment, g]) => {
        const mttrMin = g.failures > 0 && g.totalMin > 0 ? Math.round(g.totalMin / g.failures) : 0;
        const sortedDates = [...g.dates].sort((a, b) => a - b);
        let mtbfDays: number | null = null;
        if (sortedDates.length >= 2) {
          const spanDays = (sortedDates[sortedDates.length - 1] - sortedDates[0]) / (1000 * 60 * 60 * 24);
          mtbfDays = Math.max(0.5, Math.round((spanDays / (sortedDates.length - 1)) * 10) / 10);
        }
        // Disponibilidad operativa: MTBF / (MTBF + MTTR) o sobre ventana de 30 días (43,200 min) si solo hay 1 falla
        let availabilityPct = 100;
        if (mtbfDays !== null && mttrMin > 0) {
          const mtbfMin = mtbfDays * 1440;
          availabilityPct = Math.round((mtbfMin / (mtbfMin + mttrMin)) * 1000) / 10;
        } else if (g.totalMin > 0) {
          const monthMin = 30 * 1440;
          availabilityPct = Math.max(0, Math.round(((monthMin - g.totalMin) / monthMin) * 1000) / 10);
        }
        return {
          equipment,
          failures: g.failures,
          totalMin: g.totalMin,
          mttrMin,
          mtbfDays,
          availabilityPct,
        };
      })
      .sort((a, b) => b.totalMin - a.totalMin || b.failures - a.failures)
      .slice(0, 8);
  }, [isSup, db.activities]);

  const globalAvailabilityPct = useMemo(() => {
    if (reliabilityStats.length === 0) return 100;
    const avg = reliabilityStats.reduce((s, r) => s + r.availabilityPct, 0) / reliabilityStats.length;
    return Math.round(avg * 10) / 10;
  }, [reliabilityStats]);

  // Costos de Mantenimiento (repuestos consumidos en Actividades y OTs PH-R-505, sin duplicar)
  const maintenanceCosts = useMemo(() => {
    const spareCatalog = db.spareParts || [];
    const lookupCost = (p: any): number => {
      if (typeof p?.unitCost === 'number' && p.unitCost > 0) return p.unitCost;
      const hit = spareCatalog.find(
        (s) =>
          (p?.sparePartId && s.id === p.sparePartId) ||
          (p?.nisiraCode && s.nisiraCode.trim().toLowerCase() === String(p.nisiraCode).trim().toLowerCase())
      );
      return hit?.unitCost || 0;
    };

    const byLine = new Map<string, number>();
    const byEquip = new Map<string, number>();
    const byMonth = new Map<string, number>();
    let total = 0;

    const addEntry = (ym: string, lineName: string, eqName: string, cost: number) => {
      if (cost <= 0) return;
      total += cost;
      const lKey = (lineName || 'PLANTA').toUpperCase();
      const eKey = (eqName || lKey).toUpperCase();
      byLine.set(lKey, Math.round(((byLine.get(lKey) || 0) + cost) * 100) / 100);
      byEquip.set(eKey, Math.round(((byEquip.get(eKey) || 0) + cost) * 100) / 100);
      if (/^\d{4}-\d{2}$/.test(ym)) {
        byMonth.set(ym, Math.round(((byMonth.get(ym) || 0) + cost) * 100) / 100);
      }
    };

    db.activities.forEach((a) => {
      const parts = Array.isArray(a.usedParts) ? a.usedParts : [];
      const ym = (a.month || (a.endDate || a.startDate || '').slice(0, 7)).slice(0, 7);
      parts.forEach((p) => {
        const c = (Number(p.quantity) || 0) * lookupCost(p);
        addEntry((p.date || '').slice(0, 7) || ym, a.line || 'PLANTA', a.equipmentName || a.line || 'PLANTA', c);
      });
    });

    db.forms.forEach((f) => {
      if (f.code !== 'PH-R-505') return;
      const linkedAct = db.activities.find((a) => a.linked505Id === f.id);
      if (linkedAct && Array.isArray(linkedAct.usedParts) && linkedAct.usedParts.length > 0) return;
      const parts = Array.isArray(f.payload?.repuestos) ? f.payload.repuestos : [];
      const ym = (f.date || '').slice(0, 7);
      parts.forEach((p: any) => {
        const c = (Number(p.quantity) || 0) * lookupCost(p);
        addEntry((p.date || '').slice(0, 7) || ym, f.line || f.payload?.linea || 'PLANTA', f.equipment || f.line || 'PLANTA', c);
      });
    });

    return {
      total: Math.round(total * 100) / 100,
      byLine: Array.from(byLine.entries())
        .map(([name, costo]) => ({ name, costo }))
        .sort((a, b) => b.costo - a.costo)
        .slice(0, 8),
      byEquip: Array.from(byEquip.entries())
        .map(([name, costo]) => ({ name, costo }))
        .sort((a, b) => b.costo - a.costo)
        .slice(0, 8),
      byMonth,
    };
  }, [db.activities, db.forms, db.spareParts]);

  // Evolución mensual (comparativo de desempeño mes a mes)
  const monthlyPerformance = useMemo(() => {
    const months = [...availableMonths].sort().slice(-12);
    return months.map((ym) => {
      const mActs = scopedActivities.filter(
        (a) => (a.month || (a.startDate ? a.startDate.slice(0, 7) : '')).slice(0, 7) === ym
      );
      const total = mActs.length;
      const done = mActs.filter((a) => a.status === 'TERMINADO').length;
      const prevs = mActs.filter((a) => a.maintenanceType === 'PREVENTIVO');
      const prevDone = prevs.filter((a) => a.status === 'TERMINADO').length;
      const corrs = mActs.filter((a) => a.maintenanceType === 'CORRECTIVO' || a.maintenanceType === 'EMERGENCIA' || a.status === 'EMERGENCIA').length;
      const hours = Math.round(mActs.reduce((s, a) => s + (Number(a.hoursWorked) || 0), 0) * 10) / 10;
      const label = `${MONTHS_SHORT_ES[ym.slice(5, 7)] || ym.slice(5, 7)} ${ym.slice(2, 4)}`;
      return {
        ym,
        label,
        cumplimiento: total > 0 ? Math.round((done / total) * 100) : 0,
        prevCumplimiento: prevs.length > 0 ? Math.round((prevDone / prevs.length) * 100) : 0,
        preventivos: prevs.length,
        correctivos: corrs,
        horasHombre: hours,
        costo: maintenanceCosts.byMonth.get(ym) || 0,
      };
    });
  }, [availableMonths, scopedActivities, maintenanceCosts.byMonth]);

  const pieData = (['TERMINADO', 'PROCESO', 'PENDIENTE', 'EMERGENCIA', 'PROGRAMADO'] as const)
    .map((st) => ({
      name: st,
      value: complianceActivities.filter((a) => a.status === st).length,
    }))
    .filter((d) => d.value > 0);

  const compLabel =
    compMode === 'YEAR'
      ? `Año ${compYear}`
      : compMode === 'MONTH'
      ? `${MONTHS_SHORT_ES[compMonth.slice(5, 7)] || compMonth.slice(5, 7)} ${compMonth.slice(0, 4)}`
      : `${compWeek} • ${MONTHS_SHORT_ES[compMonth.slice(5, 7)] || compMonth.slice(5, 7)} ${compMonth.slice(0, 4)}`;

  const prevTotal = isSup
    ? db.plan519.reduce((sum, i) => sum + i.preventiveDays.length, 0)
    : scopedActivities.filter((a) => a.maintenanceType === 'PREVENTIVO').length;
  const corrTotal = isSup
    ? db.plan519.reduce((sum, i) => sum + i.correctiveDays.length, 0)
    : scopedActivities.filter((a) => a.maintenanceType === 'CORRECTIVO' || a.status === 'EMERGENCIA').length;
  const barData = [
    { name: 'Preventivo', cantidad: prevTotal },
    { name: 'Correctivo', cantidad: corrTotal },
    { name: 'Predictivo', cantidad: scopedPredictive.length },
  ];

  return (
    <div className="space-y-6">
      {/* Preventive Alerts Banner */}
      {isSup && preventiveAlerts.total > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('preventive')}
          className={`flex w-full flex-col items-start justify-between gap-2 rounded-2xl border p-4 text-left shadow-sm transition sm:flex-row sm:items-center ${
            preventiveAlerts.overdue > 0
              ? 'border-rose-300 bg-rose-50 hover:bg-rose-100/70'
              : 'border-amber-300 bg-amber-50 hover:bg-amber-100/70'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                preventiveAlerts.overdue > 0 ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
              }`}
            >
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <p
                className={`text-sm font-extrabold ${
                  preventiveAlerts.overdue > 0 ? 'text-rose-900' : 'text-amber-900'
                }`}
              >
                Alerta de Mantenimiento Preventivo:{' '}
                {preventiveAlerts.overdue > 0 && `${preventiveAlerts.overdue} vencido(s)`}
                {preventiveAlerts.overdue > 0 && preventiveAlerts.upcoming > 0 && ' • '}
                {preventiveAlerts.upcoming > 0 && `${preventiveAlerts.upcoming} próximo(s) a vencer`}
              </p>
              <p className="text-xs text-slate-600">
                Haz clic para revisar fechas de vencimiento, generar las actividades del mes o registrar su cumplimiento.
              </p>
            </div>
          </div>
          <span
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold text-white ${
              preventiveAlerts.overdue > 0 ? 'bg-rose-600' : 'bg-amber-600'
            }`}
          >
            Ir a Preventivos →
          </span>
        </button>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-emerald-600">
            <span className="text-xs font-bold uppercase text-slate-500">Cumplimiento</span>
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'WEEK', label: 'Semana' },
                { id: 'MONTH', label: 'Mes' },
                { id: 'YEAR', label: 'Año' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setCompMode(m.id)}
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                  compMode === m.id
                    ? 'bg-agromar-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
            {compMode === 'YEAR' ? (
              <FilterSelect
                value={compYear}
                onChange={(e) => setCompYear(e.target.value)}
                className="ml-0.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-700"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </FilterSelect>
            ) : (
              <FilterSelect
                value={compMonth}
                onChange={(e) => setCompMonth(e.target.value)}
                className="ml-0.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-700"
              >
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {MONTHS_SHORT_ES[ym.slice(5, 7)] || ym.slice(5, 7)} {ym.slice(0, 4)}
                  </option>
                ))}
              </FilterSelect>
            )}
            {compMode === 'WEEK' && (
              <FilterSelect
                value={compWeek}
                onChange={(e) => setCompWeek(e.target.value)}
                className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-700"
              >
                <option value="S1">S1</option>
                <option value="S2">S2</option>
                <option value="S3">S3</option>
                <option value="S4">S4</option>
              </FilterSelect>
            )}
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {totalAct > 0 ? Math.round((doneAct / totalAct) * 100) : 0}%
          </p>
          <p className="text-xs text-slate-500">
            {doneAct} de {totalAct} tareas terminadas
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('activities')}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-orange-300 hover:bg-orange-50/30"
          title="Ver actividades atrasadas (fecha vencida sin terminar)"
        >
          <div className="flex items-center justify-between text-orange-600">
            <span className="text-xs font-bold uppercase text-slate-500">Atrasadas</span>
            <Clock className="h-5 w-5" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{overdueAct}</p>
          <p className="text-xs text-slate-500">Tareas con fecha vencida</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('activities')}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/30"
          title="Horas hombre registradas en el periodo seleccionado"
        >
          <div className="flex items-center justify-between text-teal-600">
            <span className="text-xs font-bold uppercase text-slate-500">Horas Hombre</span>
            <Timer className="h-5 w-5" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{totalHoursWorked} h</p>
          <p className="text-xs text-slate-500">
            {tasksWithHours > 0 ? `${tasksWithHours} tarea(s) • ${compLabel}` : `Registra H-H en Avance`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('formats')}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-amber-300 hover:bg-amber-50/30"
          title="Ir a Formatos Oficiales por firmar"
        >
          <div className="flex items-center justify-between text-amber-600">
            <span className="text-xs font-bold uppercase text-slate-500">Por Firmar</span>
            <FileSignature className="h-5 w-5" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{pendingSigs.length}</p>
          <p className="text-xs text-slate-500">Formatos esperando firma</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('activities')}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-red-300 hover:bg-red-50/30"
          title="Ir a Programa de Actividades para ver emergencias"
        >
          <div className="flex items-center justify-between text-red-600">
            <span className="text-xs font-bold uppercase text-slate-500">Emergencias</span>
            <AlertTriangle className="h-5 w-5" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{emergAct}</p>
          <p className="text-xs text-slate-500">Correctivos urgentes activos</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('predictive')}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-300 hover:bg-blue-50/30"
          title="Ir a Predictivo"
        >
          <div className="flex items-center justify-between text-blue-600">
            <span className="text-xs font-bold uppercase text-slate-500">Alertas Pred.</span>
            <Activity className="h-5 w-5" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{predAlerts}</p>
          <p className="text-xs text-slate-500">Equipos en alerta / crítico</p>
        </button>
      </div>

      {/* Management KPI Strip (Cumplimiento Preventivo, Backlog, Disponibilidad, Costo Mtto) */}
      {isSup && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
          <button
            type="button"
            onClick={() => onNavigate('preventive')}
            className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 text-left shadow-sm transition hover:border-emerald-400"
          >
            <div className="flex items-center justify-between text-emerald-700">
              <span className="text-xs font-bold uppercase text-slate-600">Cumpl. Preventivo</span>
              <CalendarClock className="h-5 w-5" />
            </div>
            <p className="mt-2 text-2xl font-black text-emerald-900">{prevCompliancePct}%</p>
            <p className="text-xs text-slate-500">
              {prevPeriodDone} de {prevPeriodActs.length} preventivos ({compLabel})
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('activities')}
            className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 text-left shadow-sm transition hover:border-purple-400"
          >
            <div className="flex items-center justify-between text-purple-700">
              <span className="text-xs font-bold uppercase text-slate-600">Backlog Acumulado</span>
              <Layers className="h-5 w-5" />
            </div>
            <p className="mt-2 text-2xl font-black text-purple-950">{backlogAct}</p>
            <p className="text-xs text-slate-500">
              Trabajos pendientes ({overdueAct} atrasadas)
            </p>
          </button>

          <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 shadow-sm">
            <div className="flex items-center justify-between text-blue-700">
              <span className="text-xs font-bold uppercase text-slate-600">Disponibilidad Equipos</span>
              <ShieldCheck className="h-5 w-5" />
            </div>
            <p className="mt-2 text-2xl font-black text-blue-950">{globalAvailabilityPct}%</p>
            <p className="text-xs text-slate-500">
              Operatividad promedio (MTBF / MTTR)
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('equipment')}
            className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 text-left shadow-sm transition hover:border-amber-400"
          >
            <div className="flex items-center justify-between text-amber-700">
              <span className="text-xs font-bold uppercase text-slate-600">Costo Mantenimiento</span>
              <DollarSign className="h-5 w-5" />
            </div>
            <p className="mt-2 text-2xl font-black text-amber-950">S/ {maintenanceCosts.total.toFixed(2)}</p>
            <p className="text-xs text-slate-500">
              Repuestos consumidos (ver por equipo/línea)
            </p>
          </button>
        </div>
      )}

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-2 text-sm font-bold text-slate-800">
            Estado de Actividades ({compLabel})
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={78} label>
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={PIE_COLORS[entry.name] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-2 text-sm font-bold text-slate-800">
            Trabajos por Especialidad ({compLabel})
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={specialtyData} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="cantidad" name="Trabajos" fill="#2563eb" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-2 text-sm font-bold text-slate-800">Preventivos vs Correctivos (PH-R-519)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="cantidad" fill="#15803d" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Monthly Comparison & Maintenance Cost Breakdown (Supervisors) */}
      {isSup && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Evolución Mensual */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                  <TrendingUp className="h-4 w-4 text-agromar-700" /> Comparativo de Desempeño Mensual
                </h3>
                <p className="text-[11px] text-slate-500">Evolución mes a mes del área de mantenimiento</p>
              </div>
              <div className="flex gap-1">
                {([
                  { id: 'compliance', label: '% Cumpl.' },
                  { id: 'volume', label: 'Prev/Corr' },
                  { id: 'hours_cost', label: 'H-H / S/' },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMonthlyChartMetric(m.id)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                      monthlyChartMetric === m.id
                        ? 'bg-agromar-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                {monthlyChartMetric === 'compliance' ? (
                  <LineChart data={monthlyPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="cumplimiento" name="Cumpl. Programa %" stroke="#15803d" strokeWidth={2.5} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="prevCumplimiento" name="Cumpl. Preventivo %" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                ) : monthlyChartMetric === 'volume' ? (
                  <BarChart data={monthlyPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="preventivos" name="Preventivos" fill="#16a34a" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="correctivos" name="Correctivos / Emerg." fill="#dc2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                ) : (
                  <BarChart data={monthlyPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="horasHombre" name="Horas Hombre (h)" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="costo" name="Costo Repuestos (S/)" fill="#d97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* Costo de Mantenimiento por Línea / Equipo */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                  <DollarSign className="h-4 w-4 text-amber-600" /> Costo de Mantenimiento (Repuestos S/)
                </h3>
                <p className="text-[11px] text-slate-500">Gastos acumulados por línea y por equipo</p>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setCostGroupMode('line')}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                    costGroupMode === 'line' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Por Línea
                </button>
                <button
                  type="button"
                  onClick={() => setCostGroupMode('equipment')}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                    costGroupMode === 'equipment' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Por Equipo
                </button>
              </div>
            </div>
            {(costGroupMode === 'line' ? maintenanceCosts.byLine : maintenanceCosts.byEquip).length === 0 ? (
              <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                Aún no hay costos de repuestos registrados. Cuando agregues repuestos con costo unitario en Actividades o OTs aparecerá el comparativo aquí.
              </div>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={costGroupMode === 'line' ? maintenanceCosts.byLine : maintenanceCosts.byEquip}
                    layout="vertical"
                    margin={{ left: 10, right: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v: any) => [`S/ ${Number(v).toFixed(2)}`, 'Costo']} />
                    <Bar dataKey="costo" name="Costo (S/)" fill="#d97706" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Supervisor Workload & MTTR / MTBF Panels */}
      {isSup && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Carga de Trabajo por Técnico (Semáforo) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Carga de Trabajo por Técnico ({compLabel})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Semáforo de tareas activas pendientes + Horas-Hombre registradas
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold">
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">🟢 Normal</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">🟡 Cargado</span>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800">🔴 Saturado</span>
              </div>
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {techWorkload.map((t) => {
                const maxBar = Math.max(6, ...techWorkload.map((x) => x.activeCount));
                const barPct = Math.min(100, Math.round((t.activeCount / maxBar) * 100));
                const barColor =
                  t.level === 'SATURADO'
                    ? 'bg-rose-500'
                    : t.level === 'CARGADO'
                    ? 'bg-amber-400'
                    : 'bg-emerald-500';
                const badgeClass =
                  t.level === 'SATURADO'
                    ? 'bg-rose-100 text-rose-800'
                    : t.level === 'CARGADO'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800';
                return (
                  <div key={t.id} className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-extrabold text-slate-900">{t.name}</span>{' '}
                        <span className="text-[10px] text-slate-500">({t.role})</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="text-[11px] font-bold text-teal-700">{t.hours}h</span>
                        <span className="text-[10px] text-slate-500">• {t.done} term.</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badgeClass}`}>
                          {t.activeCount} activas
                        </span>
                      </div>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${barPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* MTTR y MTBF por Equipo / Línea */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3">
              <h3 className="text-sm font-extrabold text-slate-900">
                Confiabilidad: MTTR y MTBF por Equipo / Línea
              </h3>
              <p className="text-[11px] text-slate-500">
                Calculado automáticamente de correctivos, emergencias y paradas de producción
              </p>
            </div>
            {reliabilityStats.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
                Aún no hay correctivos ni paradas de producción registradas. Al marcar <strong>SÍ detuvo producción</strong> en una tarea aparecerán aquí el <strong>MTTR</strong> y <strong>MTBF</strong>.
              </div>
            ) : (
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-[10px] uppercase text-slate-600">
                    <tr>
                      <th className="px-2.5 py-2">Equipo / Línea</th>
                      <th className="px-2 py-2 text-center">Fallas</th>
                      <th className="px-2 py-2 text-center">Parada Total</th>
                      <th className="px-2 py-2 text-center" title="Tiempo Promedio de Reparación">MTTR</th>
                      <th className="px-2 py-2 text-center" title="Tiempo Promedio Entre Fallas">MTBF</th>
                      <th className="px-2 py-2 text-center" title="Disponibilidad Operativa">Disp.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reliabilityStats.map((r) => (
                      <tr key={r.equipment} className="hover:bg-slate-50">
                        <td className="px-2.5 py-2 font-extrabold text-slate-800">{r.equipment}</td>
                        <td className="px-2 py-2 text-center">
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 font-extrabold text-rose-700">
                            {r.failures}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center font-semibold text-slate-700">
                          {r.totalMin > 0
                            ? r.totalMin >= 60
                              ? `${Math.round((r.totalMin / 60) * 10) / 10} h`
                              : `${r.totalMin} min`
                            : '—'}
                        </td>
                        <td className="px-2 py-2 text-center font-extrabold text-amber-800">
                          {r.mttrMin > 0
                            ? r.mttrMin >= 60
                              ? `${Math.round((r.mttrMin / 60) * 10) / 10} h`
                              : `${r.mttrMin} min`
                            : '—'}
                        </td>
                        <td className="px-2 py-2 text-center font-extrabold text-blue-800">
                          {r.mtbfDays !== null ? `${r.mtbfDays} días` : '1 evento'}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              r.availabilityPct >= 95
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.availabilityPct >= 85
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {r.availabilityPct}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Technician Assigned Tasks Panel */}
      {!isSup && (() => {
        const pendingTechActivities = scopedActivities.filter((a) => a.status !== 'TERMINADO');
        return (
        <div className="rounded-2xl border border-agromar-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-agromar-800">
                Mis Actividades Pendientes ({pendingTechActivities.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Mostrando únicamente tus trabajos por cumplir ({user.fullName})
              </p>
            </div>
            <button
              onClick={() => onNavigate('activities')}
              className="text-xs font-bold text-agromar-700 hover:underline"
            >
              Ver todas
            </button>
          </div>
          {pendingTechActivities.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No tienes actividades pendientes por cumplir.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingTechActivities.slice(0, 8).map((a) => (
                <div key={a.id} className="flex flex-col justify-between gap-2 py-2.5 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-xs font-bold text-slate-900">{a.activity}</p>
                    <p className="text-[11px] text-slate-500">
                      <span className="font-bold text-red-700">{a.line}</span> • {a.startDate || 'Sin fecha'} •{' '}
                      {a.assignedPersonnel.join(' / ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${getStatusBadgeClass(a.status)}`}>
                      {typeof a.progress === 'number' ? a.progress : 0}%
                    </span>
                    <StatusBadge status={a.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        );
      })()}

      {/* Pending Signatures Queue */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Clock className="h-4 w-4 text-amber-500" />{' '}
            {isSup ? 'Bandeja de Formatos Recientes / Pendientes de Firma' : 'Mis Formatos Recientes'}
          </h3>
          <button
            onClick={() => onNavigate('formats')}
            className="text-xs font-bold text-agromar-700 hover:underline"
          >
            Ver todos
          </button>
        </div>
        {scopedForms.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">No hay registros creados todavía.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {scopedForms.slice(0, 6).map((f) => (
              <div
                key={f.id}
                onClick={() => onOpenFormat(f.code, f.id)}
                className="flex cursor-pointer flex-col justify-between gap-2 py-3 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:px-2"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-agromar-50 text-agromar-700">
                    <Wrench className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      <span className="text-agromar-700">{f.code}</span> • {f.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {f.correlative} • {f.date} • Por: {f.createdByName}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={f.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
