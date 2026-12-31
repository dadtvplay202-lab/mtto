import { useState } from 'react';
import { Plus, Search } from 'lucide-react';

const clean = (value: string) => value.trim().replace(/\s+/g, ' ');
const key = (value: string) => clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

interface Props {
  title: string;
  itemLabel: string;
  defaults: string[];
  custom?: string[];
  selected: string[];
  readOnly: boolean;
  add: (name: string) => void;
  select: (names: string[]) => void;
  selectedClassName: string;
}

export function CleaningItemPicker502({ title, itemLabel, defaults, custom = [], selected, readOnly, add, select, selectedClassName }: Props) {
  const [query, setQuery] = useState('');
  const name = clean(query);
  const term = key(name);
  const options = [...custom].reverse().concat(defaults, selected)
    .filter((item, index, all) => all.findIndex(candidate => key(candidate) === key(item)) === index);
  const matches = options.filter(item => key(item).includes(term));
  const exists = options.some(item => key(item) === term);

  function create() {
    if (readOnly || !term || exists) return;
    add(name);
    select([...selected, name]);
    setQuery('');
  }

  return <section className="space-y-2">
    <h3 className="text-xs font-bold text-slate-700">{title}</h3>
    {!readOnly && <>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input type="search" value={query} maxLength={120} onChange={event => setQuery(event.target.value)}
            placeholder={`Buscar o escribir ${itemLabel}...`} aria-label={`Buscar ${itemLabel}`}
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs" />
        </div>
        <button type="button" disabled={!term || exists} onClick={create}
          className="rounded-xl bg-agromar-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
          <Plus className="mr-1 inline h-4 w-4" />Agregar y seleccionar
        </button>
      </div>
      {term && exists && <p className="text-xs text-slate-500" aria-live="polite">Ya existe. Selecciónalo en la lista.</p>}
    </>}
    <div className="flex max-h-44 flex-wrap content-start gap-1.5 overflow-y-auto">
      {matches.map(item => {
        const checked = selected.includes(item);
        return <button key={item} type="button" aria-pressed={checked} disabled={readOnly}
          onClick={() => select(checked ? selected.filter(value => value !== item) : [...selected, item])}
          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${checked ? selectedClassName : 'border-slate-200 text-slate-600'}`}>
          {item}
        </button>;
      })}
      {!matches.length && <p className="text-xs text-slate-500">Sin resultados.</p>}
    </div>
  </section>;
}
