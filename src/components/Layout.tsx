import React, { useState } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  CalendarClock,
  CalendarRange,
  FileSpreadsheet,
  Activity,
  Layers,
  Package,
  Users,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  PenTool,
} from 'lucide-react';
import { User } from '../types';
import { OFFICIAL_FORMATS, ROLE_LABELS, SUPERVISOR_ROLES, canAccessFormat, isAdminUser } from '../data/catalog';
import { SignaturePad } from './SignaturePad';

export type NavKey =
  | 'dashboard'
  | 'activities'
  | 'preventive'
  | 'plan519'
  | 'ot505'
  | 'formats'
  | 'equipment'
  | 'materials'
  | 'predictive'
  | 'admin';

interface LayoutProps {
  user: User;
  activeNav: NavKey;
  onSelectNav: (nav: NavKey) => void;
  onSaveUserSignature: (dataUrl: string) => void;
  onLogout: () => void;
  syncSource: 'api' | 'local';
  pendingSignaturesCount: number;
  preventiveAlertsCount?: number;
  pendingMaterialRequestsCount?: number;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  user,
  activeNav,
  onSelectNav,
  onSaveUserSignature,
  onLogout,
  syncSource,
  pendingSignaturesCount,
  preventiveAlertsCount = 0,
  pendingMaterialRequestsCount = 0,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sigModalOpen, setSigModalOpen] = useState(false);
  const isSupervisor = SUPERVISOR_ROLES.includes(user.role);
  const isAdmin = isAdminUser(user);

  const navItems: { key: NavKey; label: string; icon: React.ReactNode; badge?: number; badgeColor?: 'amber' | 'red' }[] = [
    { key: 'dashboard', label: 'Panel Principal', icon: <LayoutDashboard className="h-5 w-5" /> },
    {
      key: 'activities',
      label: isSupervisor ? 'Programa Actividades' : 'Mis Actividades',
      icon: <ClipboardList className="h-5 w-5" />,
    },
    ...(isSupervisor
      ? [
          {
            key: 'preventive' as NavKey,
            label: 'Preventivos',
            icon: <CalendarClock className="h-5 w-5" />,
            badge: preventiveAlertsCount > 0 ? preventiveAlertsCount : undefined,
          },
          { key: 'plan519' as NavKey, label: 'Plan PH-R-519', icon: <CalendarRange className="h-5 w-5" /> },
        ]
      : []),
    {
      key: 'formats',
      label: `Formatos Oficiales (${OFFICIAL_FORMATS.filter((f) => canAccessFormat(f.code, user)).length})`,
      icon: <FileSpreadsheet className="h-5 w-5" />,
      badge: isSupervisor && pendingSignaturesCount > 0 ? pendingSignaturesCount : undefined,
    },
    { key: 'equipment', label: 'Líneas y Equipos', icon: <Layers className="h-5 w-5" /> },
    {
      key: 'materials',
      label: 'Materiales y Repuestos',
      icon: <Package className="h-5 w-5" />,
      badge: pendingMaterialRequestsCount > 0 ? pendingMaterialRequestsCount : undefined,
      badgeColor: 'red',
    },
    { key: 'predictive', label: 'Predictivo', icon: <Activity className="h-5 w-5" /> },
    ...(isAdmin
      ? [{ key: 'admin' as NavKey, label: 'Personal y Config.', icon: <Users className="h-5 w-5" /> }]
      : []),
  ];

  const handleNav = (key: NavKey) => {
    onSelectNav(key);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Desktop Sidebar (Sticky so it stays visible while scrolling) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex flex-col items-center border-b border-slate-100 px-4 py-3.5">
          <img src="/agromar-logo.png" alt="Agromar Industrial" className="h-11 object-contain" />
          <p className="mt-1 text-center text-[11px] font-bold tracking-wide text-slate-500">
            Sistema Integral de Gestión de Mantenimiento Industrial - Planta Huacho
          </p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => handleNav(item.key)}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                activeNav === item.key
                  ? 'bg-agromar-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3">
                {item.icon}
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    item.badgeColor === 'red'
                      ? 'bg-rose-600 text-white'
                      : 'bg-amber-400 text-slate-900'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-agromar-800 px-4 py-3 text-white lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white font-black text-agromar-800">
            AG
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight">{user.fullName}</p>
            <p className="truncate text-[11px] text-emerald-200">{ROLE_LABELS[user.role]}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={() => setSigModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1.5 text-xs font-bold text-white hover:bg-agromar-700"
            title="Mi Firma Digital"
          >
            <PenTool className="h-3.5 w-3.5" /> Firma
          </button>
          <button
            onClick={onLogout}
            className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-600"
            title="Cerrar Sesión"
          >
            <LogOut className="h-4 w-4" /> Salir
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-lg p-1.5 hover:bg-agromar-700"
            aria-label="Menú"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="flex h-full w-72 flex-col bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b pb-3">
              <div>
                <p className="font-bold text-agromar-800">AGROMAR INDUSTRIAL</p>
                <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
              </div>
              <button onClick={() => setMobileMenuOpen(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  onClick={() => handleNav(item.key)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-sm font-medium ${
                    activeNav === item.key ? 'bg-agromar-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        item.badgeColor === 'red'
                          ? 'bg-rose-600 text-white'
                          : 'bg-amber-400 text-slate-900'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <button
              onClick={onLogout}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-rose-50 py-2.5 text-sm font-semibold text-rose-700"
            >
              <LogOut className="h-4 w-4" /> Salir
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="min-w-0 flex-1 pb-20 lg:pb-6">
        {/* Desktop Sticky Top Bar */}
        <div className="sticky top-0 z-20 hidden items-center justify-between border-b border-slate-200 bg-white/95 px-6 py-2.5 backdrop-blur lg:flex">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">Conectado como:</span>
            <span className="font-extrabold text-slate-900">{user.fullName}</span>
            <span className="rounded-full bg-agromar-50 px-2.5 py-0.5 text-[11px] font-bold text-agromar-800">
              {ROLE_LABELS[user.role]}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              {syncSource === 'api' ? (
                <>
                  <Wifi className="h-3.5 w-3.5" /> Servidor conectado
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                  <span className="text-amber-700">Modo local</span>
                </>
              )}
            </span>
            <button
              onClick={() => setSigModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-agromar-200 bg-agromar-50 px-3 py-1.5 text-xs font-bold text-agromar-800 transition hover:bg-agromar-100"
            >
              <PenTool className="h-3.5 w-3.5" /> {user.savedSignature ? 'Mi Firma ✓' : 'Guardar Mi Firma'}
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" /> Cerrar Sesión
            </button>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[1720px] p-4 sm:px-6 sm:py-5">{children}</div>
      </main>

      {/* Mobile Bottom Nav Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white py-2 shadow-lg lg:hidden">
        {[
          { key: 'dashboard' as NavKey, label: 'Inicio', icon: <LayoutDashboard className="h-5 w-5" /> },
          { key: 'activities' as NavKey, label: isSupervisor ? 'Tareas' : 'Mis Tareas', icon: <ClipboardList className="h-5 w-5" /> },
          { key: 'formats' as NavKey, label: 'Formatos', icon: <FileSpreadsheet className="h-5 w-5" /> },
          ...(isSupervisor
            ? [{ key: 'plan519' as NavKey, label: 'PH-R-519', icon: <CalendarRange className="h-5 w-5" /> }]
            : [{ key: 'predictive' as NavKey, label: 'Predictivo', icon: <Activity className="h-5 w-5" /> }]),
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => handleNav(item.key)}
            className={`flex flex-col items-center gap-0.5 px-2 text-[11px] font-semibold ${
              activeNav === item.key ? 'text-agromar-700' : 'text-slate-400'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      {/* Saved Signature Profile Modal */}
      {sigModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setSigModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Mi Firma Digital Guardada</h3>
                <p className="text-xs text-slate-500">
                  Guárdala una vez y úsala con 1 clic en cualquier formato oficial.
                </p>
              </div>
              <button
                onClick={() => setSigModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SignaturePad
              label="Firma Predeterminada"
              signerName={user.fullName}
              existingDataUrl={user.savedSignature}
              onSave={(dataUrl) => {
                onSaveUserSignature(dataUrl);
                setSigModalOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
