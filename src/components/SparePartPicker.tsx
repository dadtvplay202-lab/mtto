import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { SparePartItem } from '../types';

interface SparePartPickerProps {
  items: SparePartItem[];
  onSelect: (item: SparePartItem) => void;
  className?: string;
}

const normalize = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const SparePartPicker: React.FC<SparePartPickerProps> = ({ items, onSelect, className = '' }) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const matches = useMemo(() => {
    const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return items.filter((item) => {
      const searchable = normalize([
        item.nisiraCode, item.name, item.category, item.subcategory,
        item.warehouseId, item.warehouseLocation, item.storageLocation,
      ].filter(Boolean).join(' '));
      return words.every((word) => searchable.includes(word));
    });
  }, [items, query]);

  const choose = (item: SparePartItem) => {
    onSelect(item);
    setQuery('');
    setOpen(false);
  };

  return (
    <div className={`relative min-w-[220px] flex-1 ${className}`} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-blue-500" />
      <input
        type="search"
        value={query}
        onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'Enter' && query.trim()) {
            event.preventDefault();
            if (matches.length === 1) choose(matches[0]);
          }
        }}
        placeholder={`Buscar repuesto por código, nombre o almacén (${items.length})`}
        aria-label="Buscar repuesto del catálogo NISIRA"
        className="w-full rounded-xl border border-blue-300 bg-blue-50 py-2 pl-9 pr-3 text-xs font-bold text-blue-900 placeholder:font-normal"
      />
      {open && query.trim() && (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
          {matches.length === 0 ? (
            <p className="px-3 py-3 text-xs text-slate-500">No se encontraron repuestos.</p>
          ) : (
            <>
              <p className="sticky top-0 border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-semibold text-slate-500">
                {matches.length} resultado(s){matches.length > 30 ? ' · Mostrando 30; escribe más para precisar' : ''}
              </p>
              {matches.slice(0, 30).map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => choose(item)}
                  className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-blue-50 focus:bg-blue-50 focus:outline-none"
                >
                  <span className="font-bold text-blue-900">[{item.nisiraCode}] {item.name}</span>
                  <span className="block text-[11px] text-slate-500">
                    {item.warehouseId ? `${item.warehouseId} · ` : ''}{item.warehouseLocation || 'Sin almacén'} · Stock: {item.stock} {item.unit}
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
};
