import React, { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { PH_R_502_EQUIPMENTS } from '../data/catalog';

const clean = (text: string) => text.trim().replace(/\s+/g, ' ');
const key = (text: string) => clean(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

interface Props {
  custom?: string[];
  selected: string[];
  readOnly: boolean;
  add: (name: string) => void;
  select: (names: string[]) => void;
}

export function CleaningEquipment502({ custom = [], selected, readOnly, add, select }: Props) {
  const [query, setQuery] = useState('');
  const name = clean(query);
  const term = key(name);
  const options = [...new Set([...custom].reverse().concat(PH_R_502_EQUIPMENTS, selected))];
  const matches = options.filter(item => key(item).includes(term));
  const exists = options.some(item => key(item) === term);

  function create() {
    if (readOnly || !term || exists) return;
    add(name);
    select([...selected, name]);
    setQuery('');
  }

  return <section className="space-y-2">
    <h3 className="text-xs font-bold text-slate-700">Equipos a limpiar ({selected.length})</h3>
    {!readOnly && <>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input type="search" value={query} maxLength={120} onChange={e => setQuery(e.target.value)}
            placeholder="Buscar o escribir el nombre del equipo..." aria-label="Buscar equipo a limpiar"
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs" />
        </div>
        <button type="button" disabled={!term || exists} onClick={create}
          className="rounded-xl bg-agromar-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
          <Plus className="mr-1 inline h-4 w-4" />Agregar y seleccionar
        </button>
      </div>
      <p className="text-xs text-slate-500" aria-live="polite">
        {exists ? 'El equipo ya existe. Selecciónalo en la lista.' :
          'Si falta un equipo, escribe su nombre completo y agrégalo a la lista de limpieza del PH-R-502.'}
      </p>
    </>}
    <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border p-2 sm:grid-cols-2 lg:grid-cols-3">
      {matches.map(item => {
        const checked = selected.includes(item);
        return <button key={item} type="button" aria-pressed={checked} disabled={readOnly}
          onClick={() => select(checked ? selected.filter(n => n !== item) : [...selected, item])}
          className={`break-words rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-semibold ${checked ? 'border-agromar-600 bg-agromar-50 text-agromar-900' : 'border-slate-100 text-slate-600'}`}>
          {checked && '✓ '}{item}
        </button>;
      })}
      {!matches.length && <p className="col-span-full p-3 text-center text-xs text-slate-500">No se encontraron equipos.</p>}
    </div>
  </section>;
}
