import { FilterSelect } from '../components/FilterSelect';
import React, { useMemo, useState } from 'react';
import type { SparePartItem } from '../types';

interface UnitOfMeasureInputProps {
  value: string;
  onChange: (unit: string) => void;
  spareParts: SparePartItem[];
  disabled?: boolean;
  className?: string;
}

const COMMON_UNITS = [
  'UND', 'KG', 'KGR', 'G', 'L', 'LTR', 'ML', 'M', 'MTR', 'M2', 'M3',
  'CAJ', 'PAQ', 'PAR', 'JGO', 'JGS', 'KIT', 'ROL', 'BOL', 'GAL', 'PZA',
];

export const UnitOfMeasureInput: React.FC<UnitOfMeasureInputProps> = ({
  value, onChange, spareParts, disabled = false, className = '',
}) => {
  const [custom, setCustom] = useState(false);
  const units = useMemo(() => {
    const all = new Set(COMMON_UNITS);
    spareParts.forEach((part) => {
      const unit = part.unit?.trim().toUpperCase();
      if (unit) all.add(unit);
    });
    return ['UND', ...Array.from(all).filter((unit) => unit !== 'UND').sort()];
  }, [spareParts]);
  const current = value.trim().toUpperCase();
  const isCustom = custom || (!!current && !units.includes(current));

  if (isCustom) {
    return (
      <div className={`flex min-w-0 gap-1 ${className}`}>
        <input
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          placeholder="Unidad"
          aria-label="Otra unidad de medida"
          className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs"
        />
        {!disabled && (
          <button type="button" onClick={() => { setCustom(false); onChange('UND'); }} className="rounded-lg border border-slate-300 px-1.5 text-[10px] text-blue-700" title="Volver a la lista de unidades">
            Lista
          </button>
        )}
      </div>
    );
  }

  return (
    <FilterSelect
      disabled={disabled}
      value={current || 'UND'}
      onChange={(event) => {
        if (event.target.value === '__OTHER__') {
          setCustom(true);
          onChange('');
        } else {
          onChange(event.target.value);
        }
      }}
      aria-label="Unidad de medida"
      className={`min-w-0 rounded-lg border border-slate-300 bg-white px-1 py-1.5 text-center text-xs ${className}`}
    >
      {units.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
      <option value="__OTHER__">Otra unidad...</option>
    </FilterSelect>
  );
};
