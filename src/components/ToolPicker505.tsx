import React, { useState } from 'react';
import { Check, Pencil, Plus, Search } from 'lucide-react';
import { PH_R_505_TOOLS } from '../data/catalog';
import type { Tool505 } from '../types';

const initial: Tool505[] = PH_R_505_TOOLS.map(name => ({ name, active: true }));
const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
const key = (s: string) => clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const primary = 'rounded-lg bg-agromar-700 px-3 py-2 text-xs font-bold text-white hover:bg-agromar-800';
const secondary = 'rounded-lg border bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50';

interface Props {
  catalog?: Tool505[];
  selected: string[];
  admin: boolean;
  readOnly: boolean;
  save: (items: Tool505[]) => void;
  select: (names: string[]) => void;
}

export function ToolPicker505({ catalog = initial, selected, admin, readOnly, save, select }: Props) {
  const [query, setQuery] = useState('');
  const [manage, setManage] = useState(false);
  const [draft, setDraft] = useState<Tool505>();
  const [original, setOriginal] = useState('');
  const [error, setError] = useState('');
  const editing = admin && manage && !readOnly;
  // Saved orders retain their original labels even after catalog changes.
  const historical = selected.filter(name => !catalog.some(t => t.name === name))
    .map((name): Tool505 => ({ name, active: false }));
  const visible = (editing ? catalog : [...catalog, ...historical])
    .filter(t => (editing || t.active || selected.includes(t.name)) && key(t.name).includes(key(query)));

  function start(item?: Tool505) {
    setError('');
    setOriginal(item?.name || '');
    setDraft(item || { name: clean(query), active: true, category: 'Herramienta' });
  }

  function submit() {
    if (!draft || readOnly || (original && !editing)) return;
    const name = clean(draft.name);
    if (!name) return setError('Escribe el nombre.');
    const duplicate = catalog.find(t => t.name !== original && key(t.name) === key(name));
    if (duplicate) return setError(duplicate.active
      ? 'Ya existe en el catálogo: ' + duplicate.name
      : 'Este elemento está inactivo. Un administrador puede reactivarlo.');
    const item = { ...draft, name };
    if (original) {
      save(catalog.map(t => t.name === original ? item : t));
      if (selected.includes(original)) select([...new Set(selected.map(n => n === original ? name : n))]);
    } else {
      save([item, ...catalog]);
      select([...new Set([...selected, name])]);
      setManage(false);
    }
    setDraft(undefined);
    setQuery(name);
  }

  return <section className="space-y-2">
    <h3 className="text-xs font-bold uppercase text-slate-700">Herramientas e insumos utilizados ({selected.length} marcados)</h3>
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[180px] flex-1">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input type="search" value={query} onChange={e => setQuery(e.target.value)}
          aria-label="Buscar herramienta o insumo" placeholder="Buscar herramienta o insumo..."
          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs" />
      </div>
      {!readOnly && !draft && <>
        <button type="button" className={primary} onClick={() => start()}><Plus className="mr-1 inline h-4 w-4" />Agregar nuevo</button>
        {admin && <button type="button" className={secondary} onClick={() => { setManage(!manage); setQuery(''); }}>
          {editing ? 'Volver a la OT' : 'Administrar catálogo'}
        </button>}
      </>}
    </div>
    {draft && <div className="rounded-xl border bg-slate-50 p-3 text-xs">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[180px] flex-1 font-bold">Nombre
          <input autoFocus maxLength={80} value={draft.name} className="mt-1 block w-full rounded-lg border p-2 font-normal"
            onChange={e => { setDraft({ ...draft, name: e.target.value }); setError(''); }}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); submit(); }
              if (e.key === 'Escape') setDraft(undefined);
            }} />
        </label>
        <fieldset className="flex gap-1">
          <legend className="mb-1 font-bold">Categoría</legend>
          {(['Herramienta', 'Insumo'] as const).map(category =>
            <button key={category} type="button" aria-pressed={draft.category === category}
              className={draft.category === category ? primary : secondary}
              onClick={() => setDraft({ ...draft, category })}>{category}</button>)}
        </fieldset>
        <button type="button" className={primary} onClick={submit}>{original ? 'Guardar cambios' : 'Guardar y seleccionar'}</button>
        <button type="button" className={secondary} onClick={() => setDraft(undefined)}>Cancelar</button>
      </div>
      {error && <p role="alert" className="mt-2 font-bold text-rose-700">{error}</p>}
    </div>}
    {editing && <p className="text-xs text-slate-600">Los cambios se guardan en el catálogo general. Las órdenes anteriores conservan los nombres registrados.</p>}
    <div className={`grid max-h-72 gap-1.5 overflow-y-auto rounded-xl border p-2 ${editing ? 'md:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
      {visible.map(t => {
        const checked = selected.includes(t.name);
        const label = <span className="min-w-0 flex-1 break-words">{t.name}
          {t.category && <small className="ml-2 text-slate-500">{t.category}</small>}
          {!t.active && <small className="ml-2 text-amber-800">{editing ? 'Inactivo' : 'Fuera de catálogo'}</small>}
        </span>;
        return editing ? <div key={t.name} className="flex items-center gap-2 rounded-lg border p-2 text-xs">
          {label}
          <button type="button" disabled={!!draft} aria-label={'Editar ' + t.name} onClick={() => start(t)}><Pencil className="h-4 w-4" /></button>
          <button type="button" disabled={!!draft} className={secondary}
            onClick={() => save(catalog.map(row => row === t ? { ...row, active: !row.active } : row))}>
            {t.active ? 'Desactivar' : 'Reactivar'}
          </button>
        </div> : <button type="button" key={t.name} aria-pressed={checked} disabled={readOnly}
          onClick={() => select(checked ? selected.filter(n => n !== t.name) : [...selected, t.name])}
          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-semibold ${checked ? 'border-agromar-600 bg-agromar-50 text-agromar-900' : 'border-slate-100 bg-white text-slate-600 hover:bg-slate-50'}`}>
          <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? 'bg-agromar-700 text-white' : 'border-slate-300'}`}>
            {checked && <Check className="h-3 w-3" />}
          </span>{label}
        </button>;
      })}
      {!visible.length && <p className="col-span-full py-4 text-center text-xs text-slate-500">No se encontraron herramientas o insumos.</p>}
    </div>
  </section>;
}
