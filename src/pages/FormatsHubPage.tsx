import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Plus,
  Search,
  Eye,
  Trash2,
  X,
  Calendar,
  FolderOpen,
  RotateCcw,
} from 'lucide-react';
import { FormatMetaOverride, OfficialFormRecord, OfficialFormatCode, User } from '../types';
import {
  FORMAT_BY_CODE,
  OFFICIAL_FORMATS,
  canAccessFormat,
  isFormVisibleToUser,
  isSupervisorUser,
} from '../data/catalog';
import { StatusBadge } from '../components/StatusBadge';
import { exportOfficialFormExcel } from '../services/exportExcel';
import { exportOfficialFormPdf } from '../services/exportPdf';

interface FormatsHubPageProps {
  forms: OfficialFormRecord[];
  users?: User[];
  currentUser: User;
  formatOverrides?: Record<string, FormatMetaOverride>;
  onlyCode?: OfficialFormatCode;
  canDelete?: boolean;
  onOpenEditor: (code: OfficialFormatCode, recordId?: string) => void;
  onDeleteForm: (id: string) => void;
}

type DateFilterMode = 'ALL' | 'DAY' | 'MONTH' | 'RANGE';

export const FormatsHubPage: React.FC<FormatsHubPageProps> = ({
  forms,
  users = [],
  currentUser,
  formatOverrides = {},
  onlyCode,
  canDelete = false,
  onOpenEditor,
  onDeleteForm,
}) => {
  const isSup = isSupervisorUser(currentUser);
  const [category, setCategory] = useState<'ALL' | 'OPERACION' | 'INSPECCION_BRC' | 'ACTIVOS_PERSONAL'>('ALL');
  const [search, setSearch] = useState('');

  // Modal window state for "Ver Registros Guardados" (when !onlyCode)
  // null = closed, 'ALL' = all formats, or specific OfficialFormatCode
  const [recordsModalCode, setRecordsModalCode] = useState<OfficialFormatCode | 'ALL' | null>(null);

  // Date & text filters for Saved Records (shared by modal and onlyCode view)
  const [dateMode, setDateMode] = useState<DateFilterMode>('ALL');
  const [filterDay, setFilterDay] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [filterStart, setFilterStart] = useState('');
  const [filterEnd, setFilterEnd] = useState('');
  const [recordsSearch, setRecordsSearch] = useState('');

  const allowedTemplates = OFFICIAL_FORMATS.filter((f) => canAccessFormat(f.code, currentUser));

  const visibleTemplates = allowedTemplates.filter((f) => {
    if (onlyCode && f.code !== onlyCode) return false;
    if (!onlyCode && category !== 'ALL' && f.category !== category) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        f.code.toLowerCase().includes(q) ||
        f.shortName.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const allUserVisibleRecords = useMemo(
    () => forms.filter((r) => isFormVisibleToUser(r, currentUser)),
    [forms, currentUser]
  );

  const resetRecordsFilters = () => {
    setDateMode('ALL');
    setFilterDay('');
    setFilterMonth('');
    setFilterStart('');
    setFilterEnd('');
    setRecordsSearch('');
  };

  const openRecordsWindow = (code: OfficialFormatCode | 'ALL') => {
    resetRecordsFilters();
    setRecordsModalCode(code);
  };

  const activeRecordsCode: OfficialFormatCode | 'ALL' = onlyCode || recordsModalCode || 'ALL';

  const filteredRecords = useMemo(() => {
    return allUserVisibleRecords
      .filter((r) => {
        if (activeRecordsCode !== 'ALL' && r.code !== activeRecordsCode) return false;

        const recDate = (r.date || '').slice(0, 10); // YYYY-MM-DD
        if (dateMode === 'DAY' && filterDay) {
          if (recDate !== filterDay) return false;
        } else if (dateMode === 'MONTH' && filterMonth) {
          if (!recDate.startsWith(filterMonth)) return false;
        } else if (dateMode === 'RANGE') {
          if (filterStart && (!recDate || recDate < filterStart)) return false;
          if (filterEnd && (!recDate || recDate > filterEnd)) return false;
        }

        if (recordsSearch.trim()) {
          const q = recordsSearch.toLowerCase();
          const match =
            r.code.toLowerCase().includes(q) ||
            r.correlative.toLowerCase().includes(q) ||
            r.title.toLowerCase().includes(q) ||
            (r.line || '').toLowerCase().includes(q) ||
            (r.equipment || '').toLowerCase().includes(q) ||
            r.createdByName.toLowerCase().includes(q) ||
            (r.assignedUserNames || []).join(' ').toLowerCase().includes(q);
          if (!match) return false;
        }

        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [
    allUserVisibleRecords,
    activeRecordsCode,
    dateMode,
    filterDay,
    filterMonth,
    filterStart,
    filterEnd,
    recordsSearch,
  ]);

  const hasActiveFilter =
    dateMode !== 'ALL' || Boolean(recordsSearch.trim());

  const renderRecordsFilterBar = () => (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/90 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-agromar-700" /> Filtrar por:
          </span>
          {(
            [
              { id: 'ALL', label: 'Todas las fechas' },
              { id: 'DAY', label: 'Por Día' },
              { id: 'MONTH', label: 'Por Mes' },
              { id: 'RANGE', label: 'Fecha Inicio y Fin' },
            ] as { id: DateFilterMode; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDateMode(tab.id)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                dateMode === tab.id
                  ? 'bg-agromar-700 text-white shadow-sm'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={resetRecordsFilters}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="h-3 w-3" /> Limpiar filtros
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        {dateMode === 'DAY' && (
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Seleccionar Día</label>
            <input
              type="date"
              value={filterDay}
              onChange={(e) => setFilterDay(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            />
          </div>
        )}

        {dateMode === 'MONTH' && (
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Seleccionar Mes</label>
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            />
          </div>
        )}

        {dateMode === 'RANGE' && (
          <>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Fecha Inicio</label>
              <input
                type="date"
                value={filterStart}
                onChange={(e) => setFilterStart(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Fecha Fin</label>
              <input
                type="date"
                value={filterEnd}
                onChange={(e) => setFilterEnd(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              />
            </div>
          </>
        )}

        <div className="min-w-[200px] flex-1">
          <label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Buscar</label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={recordsSearch}
              onChange={(e) => setRecordsSearch(e.target.value)}
              placeholder="Correlativo, técnico, equipo, línea..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  );

  const renderRecordsTable = (records: OfficialFormRecord[]) =>
    records.length === 0 ? (
      <p className="py-10 text-center text-xs text-slate-400">
        No se encontraron registros guardados con los filtros seleccionados.
      </p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-100 text-[11px] uppercase text-slate-600">
            <tr>
              <th className="px-3 py-2.5">Código / Correlativo</th>
              <th className="px-3 py-2.5">Fecha</th>
              <th className="px-3 py-2.5">Título / Equipo</th>
              <th className="px-3 py-2.5">Técnicos Participantes</th>
              <th className="px-3 py-2.5">Estado</th>
              <th className="px-3 py-2.5 text-right">Descargar / Abrir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map((rec) => (
              <tr key={rec.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-3 py-3">
                  <span className="font-extrabold text-agromar-800">{rec.code}</span>
                  <p className="text-[10px] text-slate-400">{rec.correlative}</p>
                </td>
                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-700">{rec.date || '-'}</td>
                <td className="max-w-xs px-3 py-3">
                  <p className="font-semibold text-slate-900">{rec.title}</p>
                  <p className="text-[10px] text-slate-500">
                    {rec.line || ''} {rec.equipment ? `• ${rec.equipment}` : ''}
                  </p>
                </td>
                <td className="px-3 py-3 text-slate-600">
                  {rec.assignedUserNames && rec.assignedUserNames.length > 0
                    ? rec.assignedUserNames.join(' / ')
                    : rec.createdByName}
                </td>
                <td className="px-3 py-3">
                  <StatusBadge status={rec.status} />
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      onClick={() => {
                        setRecordsModalCode(null);
                        onOpenEditor(rec.code, rec.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
                      title={isSup ? 'Abrir / Firmar' : 'Ver registro (Solo lectura)'}
                    >
                      <Eye className="h-3.5 w-3.5" /> {isSup ? 'Abrir' : 'Ver'}
                    </button>
                    {isSup && (
                      <button
                        onClick={() => exportOfficialFormExcel(rec, formatOverrides[rec.code], users)}
                        className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                        title="Descargar Excel (.xlsx)"
                      >
                        <FileSpreadsheet className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      onClick={() => exportOfficialFormPdf(rec, formatOverrides[rec.code])}
                      className="rounded-lg bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                      title="Descargar PDF"
                    >
                      <FileText className="h-4 w-4" />
                    </button>
                    {canDelete && (
                      <button
                        onClick={() => {
                          if (confirm('¿Eliminar este registro?')) onDeleteForm(rec.id);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Eliminar"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            {onlyCode === 'PH-R-505'
              ? 'Órdenes de Mantenimiento (PH-R-505)'
              : 'Formatos Oficiales Agromar (Lista Maestra)'}
          </h2>
          <p className="text-xs text-slate-500">
            {onlyCode === 'PH-R-505'
              ? 'Mantenimiento Preventivo y Correctivo de Equipos de Planta con firma digital'
              : '17 formatos oficiales activos (PH-R-507 descontinuado) con firma digital, Excel y PDF'}
          </p>
        </div>
        {onlyCode ? (
          <button
            onClick={() => onOpenEditor(onlyCode)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-700 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-agromar-800"
          >
            <Plus className="h-4 w-4" /> Nueva Orden {onlyCode}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openRecordsWindow('ALL')}
            className="inline-flex items-center gap-2 rounded-xl border border-agromar-200 bg-agromar-50 px-4 py-2.5 text-xs font-bold text-agromar-800 shadow-sm hover:bg-agromar-100"
          >
            <FolderOpen className="h-4 w-4" /> Ver Todos los Registros ({allUserVisibleRecords.length})
          </button>
        )}
      </div>

      {/* Search & Category Tabs */}
      {!onlyCode && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL', label: `Todos (${allowedTemplates.length})` },
              { id: 'OPERACION', label: `Operación Diaria (${allowedTemplates.filter((f) => f.category === 'OPERACION').length})` },
              { id: 'INSPECCION_BRC', label: `Inspecciones BRC/Frío (${allowedTemplates.filter((f) => f.category === 'INSPECCION_BRC').length})` },
              ...(allowedTemplates.some((f) => f.category === 'ACTIVOS_PERSONAL')
                ? [{ id: 'ACTIVOS_PERSONAL', label: `Activos / Personal (${allowedTemplates.filter((f) => f.category === 'ACTIVOS_PERSONAL').length})` }]
                : []),
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setCategory(tab.id as any)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  category === tab.id
                    ? 'bg-agromar-700 text-white shadow-sm'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar PH-R-505, luminarias..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs"
            />
          </div>
        </div>
      )}

      {/* Template Cards */}
      {!onlyCode && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTemplates.map((tpl) => {
            const count = allUserVisibleRecords.filter((f) => f.code === tpl.code).length;
            return (
              <div
                key={tpl.code}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-agromar-400"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-lg bg-agromar-100 px-2 py-0.5 text-xs font-extrabold text-agromar-800">
                      {tpl.code}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400">
                      v{formatOverrides[tpl.code]?.version || tpl.version} • {tpl.frequency}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{tpl.shortName}</h3>
                  <p className="mt-1 text-xs text-slate-500">{tpl.description}</p>
                </div>
                <div className="mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-2 border-t border-slate-100 pt-3">
                  <span className="text-[11px] font-semibold text-slate-500">{count} registro(s)</span>
                  <div className="flex justify-center">
                    <button
                      onClick={() => onOpenEditor(tpl.code)}
                      className="inline-flex items-center gap-1 rounded-lg bg-agromar-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-agromar-800"
                    >
                      <Plus className="h-3.5 w-3.5" /> Llenar
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => openRecordsWindow(tpl.code)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-agromar-300 hover:bg-agromar-50 hover:text-agromar-800"
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    <span>Ver Registros Guardados</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inline History ONLY when viewing a dedicated single-code page (e.g. OT Mtto PH-R-505) */}
      {onlyCode && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-extrabold text-slate-800">
            Historial de Registros Guardados ({filteredRecords.length})
          </h3>
          {renderRecordsFilterBar()}
          {renderRecordsTable(filteredRecords)}
        </div>
      )}

      {/* Dedicated Window (Modal) for Saved Records */}
      {!onlyCode && recordsModalCode !== null && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-3 pt-4 backdrop-blur-xs sm:p-6 sm:pt-8"
          onClick={() => setRecordsModalCode(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {recordsModalCode !== 'ALL' && (
                    <span className="rounded-lg bg-agromar-700 px-2.5 py-0.5 text-xs font-extrabold text-white">
                      {recordsModalCode}
                    </span>
                  )}
                  <h3 className="truncate text-base font-extrabold text-slate-900">
                    {recordsModalCode === 'ALL'
                      ? 'Todos los Registros Guardados'
                      : `Registros Guardados — ${FORMAT_BY_CODE[recordsModalCode]?.shortName || recordsModalCode}`}
                  </h3>
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700">
                    {filteredRecords.length}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Filtra por día, mes o rango de fecha de inicio y fin para consultar o descargar.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {recordsModalCode !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = recordsModalCode;
                      setRecordsModalCode(null);
                      onOpenEditor(code);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-agromar-700 px-3 py-2 text-xs font-bold text-white hover:bg-agromar-800"
                  >
                    <Plus className="h-3.5 w-3.5" /> Llenar Nuevo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRecordsModalCode(null)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" /> Cerrar
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {renderRecordsFilterBar()}
              {renderRecordsTable(filteredRecords)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
