import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Keep native options, form validation and change handlers, including fields
// that reset their own selection after adding an item.
export function FilterSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const select = useRef<HTMLSelectElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);

  function open(text = '') {
    const el = select.current;
    if (!el || el.matches(':disabled')) return;
    setQuery(text);
    setIndex(0);
    setAnchor(el.getBoundingClientRect());
  }

  function close() {
    setAnchor(null);
    select.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (!anchor) return;
    function dismiss(e: Event) {
      if (!panel.current?.contains(e.target as Node)) setAnchor(null);
    }
    function dismissOnScroll(e: Event) {
      if (!panel.current?.contains(e.target as Node)) setAnchor(null);
    }
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('scroll', dismissOnScroll, true);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('scroll', dismissOnScroll, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [anchor]);

  useLayoutEffect(() => {
    if (anchor) document.getElementById(id + index)?.scrollIntoView({ block: 'nearest' });
  }, [anchor, index, query, id]);

  function choose(option: HTMLOptionElement) {
    const el = select.current;
    if (!el || el.matches(':disabled') || option.disabled) return;
    close();
    if (option.index !== el.selectedIndex) {
      el.selectedIndex = option.index;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  const words = fold(query.trim()).split(/\s+/);
  const items = anchor ? Array.from(select.current!.options).filter(o =>
    !o.hidden && !o.disabled && words.every(word => fold(o.label).includes(word))) : [];
  const above = anchor && window.innerHeight - anchor.bottom < 285 && anchor.top > window.innerHeight - anchor.bottom;
  const width = anchor && Math.min(Math.max(240, anchor.width), window.innerWidth - 16);

  return <>
    <select {...props} ref={select} aria-expanded={!!anchor}
      onPointerDown={e => {
        if (e.button === 0) { e.preventDefault(); open(); }
      }}
      onKeyDown={e => {
        if (e.ctrlKey || e.metaKey || e.key === 'Tab') return;
        if (['Enter', ' ', 'ArrowDown', 'ArrowUp', 'F4'].includes(e.key) || e.key.length === 1) {
          e.preventDefault();
          open(e.key.length === 1 ? e.key.trim() : '');
        }
      }} />
    {anchor && width && createPortal(
      <div ref={panel} className="fixed z-[9999] flex flex-col rounded-xl border border-slate-200 bg-white p-2 text-xs text-slate-800 shadow-xl"
        style={{ width, left: Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8)),
          maxHeight: Math.min(285, (above ? anchor.top : window.innerHeight - anchor.bottom) - 10),
          ...(above ? { bottom: window.innerHeight - anchor.top + 3 } : { top: anchor.bottom + 3 }) }}
        onClick={e => e.stopPropagation()}>
        <input autoFocus type="search" role="combobox" aria-expanded="true" aria-controls={id}
          aria-activedescendant={items[index] ? id + index : undefined}
          aria-label="Buscar opción" placeholder="Buscar..." value={query}
          className="mb-1 w-full rounded-lg border border-agromar-700 px-3 py-2 outline-none"
          onChange={e => { setQuery(e.target.value); setIndex(0); }}
          onKeyDown={e => {
            e.stopPropagation();
            if (e.key === 'Tab') { close(); return; }
            if (!['ArrowDown', 'ArrowUp', 'Escape', 'Enter'].includes(e.key)) return;
            e.preventDefault();
            if (e.key === 'Escape') close();
            if (e.key === 'Enter' && items[index]) choose(items[index]);
            if (e.key.startsWith('Arrow')) setIndex(Math.max(0, Math.min(items.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1))));
          }} />
        <div role="listbox" id={id} className="overflow-y-auto overscroll-contain" onMouseDown={e => e.preventDefault()}>
          {!items.length && <p className="p-2 text-slate-500">Sin resultados</p>}
          {items.map((o, i) => (
            <div role="option" id={id + i} key={o.index} aria-selected={o.selected}
              className={`cursor-pointer rounded-lg px-3 py-2 hover:bg-green-100 ${i === index ? 'bg-green-50' : ''} ${o.selected ? 'font-bold text-agromar-800' : ''}`}
              onClick={() => choose(o)}>{o.label}</div>
          ))}
        </div>
      </div>, document.body)}
  </>;
}
