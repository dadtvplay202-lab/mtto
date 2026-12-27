import React from 'react';
import {
  Wrench,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileSignature,
  Plus,
  Activity,
  FileSpreadsheet,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { AppDatabase, OfficialFormatCode, User } from '../types';
import { canAccessFormat, isActivityAssignedToUser, isFormVisibleToUser, isSupervisorUser } from '../data/catalog';
import { StatusBadge, getStatusBadgeClass } from '../components/StatusBadge';
import { NavKey } from '../components/Layout';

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

export const DashboardPage: React.FC<DashboardPageProps> = ({
  db,
  user,
  onNavigate,
  onOpenFormat,
}) => {
  const isSup = isSupervisorUser(user);
  const scopedActivities = isSup
    ? db.activities
    : db.activities.filter((a) => isActivityAssignedToUser(a.assignedPersonnel, user, db.users));
  const scopedForms = isSup
    ? db.forms
    : db.forms.filter((f) => isFormVisibleToUser(f, user));

  const scopedPredictive = isSup
    ? db.predictive
    : db.predictive.filter((p) => p.technicianName === user.fullName);

  const totalAct = scopedActivities.length;
  const doneAct = scopedActivities.filter((a) => a.status === 'TERMINADO').length;
  const emergAct = scopedActivities.filter((a) => a.status === 'EMERGENCIA').length;
  const pendingSigs = scopedForms.filter((f) => f.status === 'PENDIENTE_FIRMA' || !f.signatures.revisado);
  const predAlerts = scopedPredictive.filter((p) => p.condition !== 'NORMAL').length;

  const pieData = (['TERMINADO', 'PROCESO', 'PENDIENTE', 'EMERGENCIA', 'PROGRAMADO'] as const)
    .map((st) => ({
      name: st,
      value: scopedActivities.filter((a) => a.status === st).length,
    }))
    .filter((d) => d.value > 0);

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
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-agromar-800 to-agromar-700 p-5 text-white shadow-md sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
            Agromar Industrial S.A. • Planta Huacho
          </p>
          <h2 className="mt-1 text-xl font-extrabold sm:text-2xl">
            Hola, {user.fullName}
          </h2>
          <p className="text-xs text-emerald-100 sm:text-sm">
            Control de Preventivos, Correctivos, Predictivos y 17 Formatos Oficiales con Firma Digital
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('ot505')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-agromar-800 shadow hover:bg-emerald-50"
          >
            <Plus className="h-4 w-4" /> Nueva OT (PH-R-505)
          </button>
          <button
            onClick={() => onNavigate('formats')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-900/50 px-4 py-2.5 text-xs font-bold text-white ring-1 ring-white/25 hover:bg-agromar-900"
          >
            <FileSpreadsheet className="h-4 w-4" /> Ver Formatos
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-emerald-600">
            <span className="text-xs font-bold uppercase text-slate-500">Cumplimiento</span>
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {totalAct > 0 ? Math.round((doneAct / totalAct) * 100) : 0}%
          </p>
          <p className="text-xs text-slate-500">
            {doneAct} de {totalAct} tareas terminadas
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-amber-600">
            <span className="text-xs font-bold uppercase text-slate-500">Por Firmar</span>
            <FileSignature className="h-5 w-5" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{pendingSigs.length}</p>
          <p className="text-xs text-slate-500">Formatos esperando firma</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-red-600">
            <span className="text-xs font-bold uppercase text-slate-500">Emergencias</span>
            <AlertTriangle className="h-5 w-5" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{emergAct}</p>
          <p className="text-xs text-slate-500">Correctivos urgentes activos</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-blue-600">
            <span className="text-xs font-bold uppercase text-slate-500">Alertas Pred.</span>
            <Activity className="h-5 w-5" />
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{predAlerts}</p>
          <p className="text-xs text-slate-500">Equipos en alerta / crítico</p>
        </div>
      </div>

      {/* Quick Mobile Actions for Technicians */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-bold text-slate-800">Accesos Rápidos de Campo (Celular)</h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { code: 'PH-R-505' as OfficialFormatCode, title: 'Orden Mtto', sub: 'PH-R-505' },
            { code: 'PH-R-502' as OfficialFormatCode, title: 'Limpieza Post-Mtto', sub: 'PH-R-502' },
            { code: 'PH-R-503' as OfficialFormatCode, title: 'Puesta en Marcha', sub: 'PH-R-503' },
            { code: 'PH-R-516' as OfficialFormatCode, title: 'Lubricación', sub: 'PH-R-516' },
            { code: 'PH-R-509' as OfficialFormatCode, title: 'Evaporadores', sub: 'PH-R-509' },
            { code: 'PH-R-041' as OfficialFormatCode, title: 'Temperaturas', sub: 'PH-R-041' },
            { code: 'PH-R-515' as OfficialFormatCode, title: 'Luminarias', sub: 'PH-R-515' },
          ]
            .filter((btn) => canAccessFormat(btn.code, user))
            .map((btn) => (
            <button
              key={btn.code}
              onClick={() => onOpenFormat(btn.code)}
              className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-agromar-500 hover:bg-agromar-50"
            >
              <span className="rounded bg-agromar-100 px-1.5 py-0.5 text-[10px] font-extrabold text-agromar-800">
                {btn.sub}
              </span>
              <span className="mt-1.5 text-xs font-bold text-slate-800">{btn.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-2 text-sm font-bold text-slate-800">Estado de Actividades (Programa Mensual)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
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
          <h3 className="mb-2 text-sm font-bold text-slate-800">Trabajos Preventivos vs Correctivos (PH-R-519)</h3>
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

      {/* Technician Assigned Tasks Panel */}
      {!isSup && (
        <div className="rounded-2xl border border-agromar-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-agromar-800">
                Mis Actividades Asignadas ({scopedActivities.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Mostrando únicamente los trabajos donde figura tu nombre ({user.fullName})
              </p>
            </div>
            <button
              onClick={() => onNavigate('activities')}
              className="text-xs font-bold text-agromar-700 hover:underline"
            >
              Ver todas
            </button>
          </div>
          {scopedActivities.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No tienes actividades asignadas actualmente.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {scopedActivities.slice(0, 8).map((a) => (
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
                      {typeof a.progress === 'number' ? a.progress : a.status === 'TERMINADO' ? 100 : 0}%
                    </span>
                    <StatusBadge status={a.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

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
