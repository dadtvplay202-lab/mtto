import { FilterSelect } from '../components/FilterSelect';
import React, { useState } from 'react';
import { Plus, FileSpreadsheet, FileText, Trash2 } from 'lucide-react';
import { FormatMetaOverride, Plan519Item } from '../types';
import { PLANT_LINES } from '../data/catalog';
import { exportPlan519Excel } from '../services/exportExcel';
import { exportPlan519Pdf } from '../services/exportPdf';

interface Plan519PageProps {
  items: Plan519Item[];
  lines: string[];
  metaOverride?: FormatMetaOverride;
  onSaveItems: (next: Plan519Item[]) => void;
}

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export const Plan519Page: React.FC<Plan519PageProps> = ({ items, lines, metaOverride, onSaveItems }) => {
  const docOrigin = metaOverride?.docOrigin || 'PH-M-005';
  const version = metaOverride?.version || '00';
  const approvedBy = metaOverride?.approvedBy || 'Genaro Castro';
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [newAct, setNewAct] = useState('');
  const [newLine, setNewLine] = useState('MARACUYA');

  const monthItems = items.filter((i) => i.year === year && i.month === month);

  const toggleDay = (id: string, type: 'prev' | 'corr', day: number) => {
    const next = items.map((it) => {
      if (it.id !== id) return it;
      const key = type === 'prev' ? 'preventiveDays' : 'correctiveDays';
      const exists = it[key].includes(day);
      const updated = exists ? it[key].filter((d) => d !== day) : [...it[key], day].sort((a, b) => a - b);
      return {
        ...it,
        [key]: updated,
        plannedCount: Math.max(1, it.preventiveDays.length + it.correctiveDays.length + (exists ? -1 : 1)),
      };
    });
    onSaveItems(next);
  };

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAct.trim()) return;
    const item: Plan519Item = {
      id: `p519-${Date.now()}`,
      year,
      month,
      activity: newAct.trim(),
      line: newLine,
      preventiveDays: [],
      correctiveDays: [],
      plannedCount: 1,
    };
    onSaveItems([...items, item]);
    setNewAct('');
  };

  const removeItem = (id: string) => {
    onSaveItems(items.filter((i) => i.id !== id));
  };

  const sumPrev = monthItems.reduce((s, i) => s + i.preventiveDays.length, 0);
  const sumCorr = monthItems.reduce((s, i) => s + i.correctiveDays.length, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <span className="rounded bg-agromar-100 px-2 py-0.5 text-[11px] font-extrabold text-agromar-800">
            PH-R-519 • Doc. Origen: {docOrigin} • Edición: {version} • Aprobado por: {approvedBy}
          </span>
          <h2 className="mt-1 text-xl font-extrabold text-slate-900">Plan de Mantenimiento Planta Huacho</h2>
          <p className="text-xs text-slate-500">
            Toca cualquier día (1–31) para marcar <strong className="text-emerald-700">Preventivo (verde)</strong> o{' '}
            <strong className="text-blue-700">Correctivo (azul)</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>{m} {year}</option>
            ))}
          </FilterSelect>
          <button
            onClick={() => exportPlan519Excel(monthItems, year, month, metaOverride)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <FileSpreadsheet className="h-4 w-4" /> Excel PH-R-519
          </button>
          <button
            onClick={() => exportPlan519Pdf(monthItems, year, month, metaOverride)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            <FileText className="h-4 w-4" /> PDF
          </button>
        </div>
      </div>

      {/* Add row */}
      <form onSubmit={addItem} className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
        <input
          type="text"
          value={newAct}
          onChange={(e) => setNewAct(e.target.value)}
          placeholder="Agregar actividad al plan mensual PH-R-519..."
          className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <FilterSelect
          value={newLine}
          onChange={(e) => setNewLine(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium"
        >
          {lines.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </FilterSelect>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-agromar-700 px-4 py-2 text-xs font-bold text-white hover:bg-agromar-800"
        >
          <Plus className="h-4 w-4" /> Agregar
        </button>
      </form>

      {/* Matrix Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-amber-300 text-slate-900">
                <th className="border border-slate-300 px-2 py-2">#</th>
                <th className="min-w-[240px] border border-slate-300 px-2 py-2 text-left">ACTIVIDAD</th>
                <th className="border border-slate-300 px-2 py-2">LÍNEA</th>
                <th className="border border-slate-300 px-2 py-2">TIPO</th>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <th key={d} className="w-6 border border-slate-300 px-1 py-1 text-center font-bold">
                    {d}
                  </th>
                ))}
                <th className="border border-slate-300 px-2 py-2">P</th>
                <th className="border border-slate-300 px-2 py-2">C</th>
                <th className="border border-slate-300 px-2 py-2">TOT</th>
                <th className="border border-slate-300 px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {monthItems.map((it, idx) => (
                <React.Fragment key={it.id}>
                  <tr className="bg-white">
                    <td rowSpan={2} className="border border-slate-200 px-2 text-center font-bold text-slate-500">
                      {idx + 1}
                    </td>
                    <td rowSpan={2} className="border border-slate-200 px-2 py-1 font-medium text-slate-800">
                      {it.activity}
                    </td>
                    <td rowSpan={2} className="border border-slate-200 px-2 text-center font-extrabold text-red-700">
                      {it.line}
                    </td>
                    <td className="border border-slate-200 bg-emerald-600 px-2 py-1 text-center font-bold text-white">
                      Preventivo
                    </td>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
                      const active = it.preventiveDays.includes(d);
                      return (
                        <td
                          key={d}
                          onClick={() => toggleDay(it.id, 'prev', d)}
                          className={`cursor-pointer border border-slate-200 text-center font-bold transition ${
                            active ? 'bg-emerald-600 text-white' : 'hover:bg-emerald-50'
                          }`}
                        >
                          {active ? '1' : ''}
                        </td>
                      );
                    })}
                    <td rowSpan={2} className="border border-slate-200 text-center font-bold text-emerald-700">
                      {it.preventiveDays.length}
                    </td>
                    <td rowSpan={2} className="border border-slate-200 text-center font-bold text-blue-700">
                      {it.correctiveDays.length}
                    </td>
                    <td rowSpan={2} className="border border-slate-200 bg-emerald-50 text-center font-extrabold">
                      {it.preventiveDays.length + it.correctiveDays.length}
                    </td>
                    <td rowSpan={2} className="border border-slate-200 px-1 text-center">
                      <button onClick={() => removeItem(it.id)} className="text-slate-400 hover:text-rose-600">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                  <tr className="bg-slate-50/50">
                    <td className="border border-slate-200 bg-amber-300 px-2 py-1 text-center font-bold text-slate-900">
                      Correctivo
                    </td>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
                      const active = it.correctiveDays.includes(d);
                      return (
                        <td
                          key={d}
                          onClick={() => toggleDay(it.id, 'corr', d)}
                          className={`cursor-pointer border border-slate-200 text-center font-bold transition ${
                            active ? 'bg-blue-600 text-white' : 'hover:bg-blue-50'
                          }`}
                        >
                          {active ? '1' : ''}
                        </td>
                      );
                    })}
                  </tr>
                </React.Fragment>
              ))}
              {monthItems.length === 0 && (
                <tr>
                  <td colSpan={39} className="py-8 text-center text-slate-400">
                    No hay registros en {MONTHS[month - 1]} {year}. Agrega una actividad arriba.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-800">
                <td colSpan={35} className="border border-slate-300 px-3 py-2 text-right">
                  TOTALES DE {MONTHS[month - 1].toUpperCase()} {year}:
                </td>
                <td className="border border-slate-300 text-center text-emerald-700">{sumPrev}</td>
                <td className="border border-slate-300 text-center text-blue-700">{sumCorr}</td>
                <td className="border border-slate-300 bg-emerald-200 text-center">{sumPrev + sumCorr}</td>
                <td className="border border-slate-300"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
