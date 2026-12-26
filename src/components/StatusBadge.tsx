import React from 'react';

const STYLES: Record<string, string> = {
  TERMINADO: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  PROCESO: 'bg-amber-100 text-amber-800 border-amber-200',
  PENDIENTE: 'bg-purple-100 text-purple-900 border-purple-300',
  EMERGENCIA: 'bg-red-600 text-white border-red-700',
  PROGRAMADO: 'bg-blue-100 text-blue-800 border-blue-200',
  BORRADOR: 'bg-slate-100 text-slate-700 border-slate-200',
  PENDIENTE_FIRMA: 'bg-amber-100 text-amber-800 border-amber-300',
  APROBADO: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  OBSERVADO: 'bg-rose-100 text-rose-800 border-rose-300',
  NORMAL: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  ALERTA: 'bg-amber-100 text-amber-800 border-amber-200',
  CRITICO: 'bg-red-600 text-white border-red-700',
};

export function getStatusBadgeClass(status: string): string {
  return STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
}

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cls = getStatusBadgeClass(status);
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${cls}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
};
