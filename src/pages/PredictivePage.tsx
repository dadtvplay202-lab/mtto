import { FilterSelect } from '../components/FilterSelect';
import React, { useState } from 'react';
import { Plus, Activity, Trash2 } from 'lucide-react';
import { EquipmentItem, PredictiveReading, User } from '../types';
import { PLANT_LINES, isSupervisorUser } from '../data/catalog';
import { StatusBadge } from '../components/StatusBadge';

interface PredictivePageProps {
  readings: PredictiveReading[];
  equipment: EquipmentItem[];
  lines: string[];
  currentUser: User;
  onSaveReadings: (next: PredictiveReading[]) => void;
}

export const PredictivePage: React.FC<PredictivePageProps> = ({
  readings,
  equipment,
  lines,
  currentUser,
  onSaveReadings,
}) => {
  const isSup = isSupervisorUser(currentUser);
  const visibleReadings = isSup
    ? readings
    : readings.filter((r) => r.technicianName === currentUser.fullName);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    line: 'LINEA PULPAS/CONCENTRADOS 1',
    equipment: equipment[0]?.name || '',
    ampR: '',
    ampS: '',
    ampT: '',
    voltageRS: '440',
    meggerMOhm: '',
    temperatureC: '',
    vibrationMmS: '',
    operatingHours: '',
    condition: 'NORMAL' as PredictiveReading['condition'],
    notes: '',
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.equipment.trim()) return;
    const rec: PredictiveReading = {
      id: `pred-${Date.now()}`,
      date: form.date,
      line: form.line,
      equipment: form.equipment.trim(),
      technicianName: currentUser.fullName,
      ampR: form.ampR ? Number(form.ampR) : undefined,
      ampS: form.ampS ? Number(form.ampS) : undefined,
      ampT: form.ampT ? Number(form.ampT) : undefined,
      voltageRS: form.voltageRS ? Number(form.voltageRS) : undefined,
      meggerMOhm: form.meggerMOhm ? Number(form.meggerMOhm) : undefined,
      temperatureC: form.temperatureC ? Number(form.temperatureC) : undefined,
      vibrationMmS: form.vibrationMmS ? Number(form.vibrationMmS) : undefined,
      operatingHours: form.operatingHours ? Number(form.operatingHours) : undefined,
      condition: form.condition,
      notes: form.notes,
    };
    onSaveReadings([rec, ...readings]);
    setShowForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
            <Activity className="h-5 w-5 text-agromar-700" /> Mantenimiento Predictivo
          </h2>
          <p className="text-xs text-slate-500">
            Monitoreo de amperaje (R-S-T), megado (MΩ), temperatura (°C), vibración (mm/s) y horómetro
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-700 px-4 py-2 text-xs font-bold text-white hover:bg-agromar-800"
        >
          <Plus className="h-4 w-4" /> Nueva Medición
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleAdd} className="grid gap-3 rounded-2xl border border-agromar-200 bg-white p-4 shadow-sm sm:grid-cols-4">
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
          <FilterSelect value={form.line} onChange={(e) => setForm({ ...form, line: e.target.value })} className="rounded-xl border px-3 py-2 text-xs font-bold">
            {lines.map((l) => <option key={l} value={l}>{l}</option>)}
          </FilterSelect>
          <input placeholder="Equipo" value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} className="rounded-xl border px-3 py-2 text-xs sm:col-span-2" required />

          <input type="number" step="0.1" placeholder="Amp R (A)" value={form.ampR} onChange={(e) => setForm({ ...form, ampR: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
          <input type="number" step="0.1" placeholder="Amp S (A)" value={form.ampS} onChange={(e) => setForm({ ...form, ampS: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
          <input type="number" step="0.1" placeholder="Amp T (A)" value={form.ampT} onChange={(e) => setForm({ ...form, ampT: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
          <input type="number" step="1" placeholder="Megado (MΩ)" value={form.meggerMOhm} onChange={(e) => setForm({ ...form, meggerMOhm: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />

          <input type="number" step="0.1" placeholder="Temp (°C)" value={form.temperatureC} onChange={(e) => setForm({ ...form, temperatureC: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
          <input type="number" step="0.1" placeholder="Vibración (mm/s)" value={form.vibrationMmS} onChange={(e) => setForm({ ...form, vibrationMmS: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
          <input type="number" placeholder="Horómetro (h)" value={form.operatingHours} onChange={(e) => setForm({ ...form, operatingHours: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
          <FilterSelect value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as any })} className="rounded-xl border px-3 py-2 text-xs font-bold">
            <option value="NORMAL">NORMAL</option>
            <option value="ALERTA">ALERTA</option>
            <option value="CRITICO">CRITICO</option>
          </FilterSelect>

          <input placeholder="Diagnóstico / Recomendación" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="rounded-xl border px-3 py-2 text-xs sm:col-span-3" />
          <button type="submit" className="rounded-xl bg-agromar-700 py-2 text-xs font-bold text-white hover:bg-agromar-800">
            Guardar Medición
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-800 text-[11px] uppercase text-white">
              <tr>
                <th className="px-3 py-3">Fecha</th>
                <th className="px-3 py-3">Equipo / Línea</th>
                <th className="px-3 py-3">Amperaje R/S/T</th>
                <th className="px-3 py-3">Megado</th>
                <th className="px-3 py-3">Temp / Vib.</th>
                <th className="px-3 py-3">Condición</th>
                <th className="px-3 py-3">Notas</th>
                <th className="px-3 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleReadings.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-3 font-medium">{r.date}</td>
                  <td className="px-3 py-3">
                    <p className="font-bold text-slate-900">{r.equipment}</p>
                    <p className="text-[10px] font-bold text-red-700">{r.line} • {r.technicianName}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px]">
                    {r.ampR ?? '-'} / {r.ampS ?? '-'} / {r.ampT ?? '-'} A
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-blue-700">
                    {r.meggerMOhm !== undefined ? `${r.meggerMOhm} MΩ` : '-'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {r.temperatureC !== undefined ? `${r.temperatureC}°C` : '-'} / {r.vibrationMmS !== undefined ? `${r.vibrationMmS} mm/s` : '-'}
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={r.condition} />
                  </td>
                  <td className="max-w-xs px-3 py-3 text-slate-600">{r.notes}</td>
                  <td className="px-3 py-3 text-right">
                    {isSup && (
                      <button
                        onClick={() => onSaveReadings(readings.filter((x) => x.id !== r.id))}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
