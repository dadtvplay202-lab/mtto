import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';

export interface SearchableOption {
  value: string;
  label: string;
  searchText?: string;
}

interface SearchableSelectProps {
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  searchPlaceholder: string;
  ariaLabel: string;
}

const normalize = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  options, value, onChange, placeholder, searchPlaceholder, ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
    if (words.length === 0) return options;
    return options.filter((option) => {
      const text = normalize(`${option.label} ${option.searchText || ''}`);
      return words.every((word) => text.includes(word));
    });
  }, [options, query]);

  const choose = (option: SearchableOption) => {
    onChange(option.value);
    setOpen(false);
    setQuery('');
    setHighlighted(0);
    triggerRef.current?.focus();
  };

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => { setOpen((previous) => !previous); setQuery(''); setHighlighted(0); }}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-xs font-bold"
      >
        <span className="min-w-0 truncate">{selected?.label || placeholder}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="relative border-b border-slate-100 p-2">
            <Search className="pointer-events-none absolute left-4 top-4 h-3.5 w-3.5 text-slate-400" />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(event) => { setQuery(event.target.value); setHighlighted(0); }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setOpen(false);
                  triggerRef.current?.focus();
                } else if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  if (filtered.length > 0) setHighlighted((index) => Math.min(index + 1, filtered.length - 1));
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault();
                  setHighlighted((index) => Math.max(0, index - 1));
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  if (filtered[highlighted]) choose(filtered[highlighted]);
                }
              }}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-2 text-xs outline-none focus:border-blue-400"
            />
          </div>
          <div role="listbox" aria-label={ariaLabel} className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-500">Sin resultados</p>
            ) : filtered.map((option, index) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                className={`block w-full px-3 py-2 text-left text-xs hover:bg-blue-50 ${index === highlighted ? 'bg-blue-50' : ''}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
