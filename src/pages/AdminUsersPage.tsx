import React, { useState } from 'react';
import { Plus, Trash2, Users, Cpu, Eye, EyeOff, Pencil, Check, X, Layers, FileText } from 'lucide-react';
import { EquipmentItem, FormatMetaOverride, User, UserRole } from '../types';
import { OFFICIAL_FORMATS, ROLE_LABELS } from '../data/catalog';

const ALL_CONTROLLED_FORMATS = [
  ...OFFICIAL_FORMATS.map((f) => ({
    code: f.code as string,
    shortName: f.shortName,
    docOrigin: f.docOrigin,
    version: f.version,
    editionDate: f.editionDate,
    approvedBy: f.approvedBy,
  })),
  {
    code: 'PH-R-519',
    shortName: 'Plan de Mantenimiento Planta Huacho',
    docOrigin: 'PH-M-005',
    version: '00',
    editionDate: '01/11/2025',
    approvedBy: 'Genaro Castro',
  },
];

interface AdminUsersPageProps {
  users: User[];
  equipment: EquipmentItem[];
  lines: string[];
  formatOverrides: Record<string, FormatMetaOverride>;
  onSaveUsers: (next: User[]) => void;
  onSaveEquipment: (next: EquipmentItem[]) => void;
  onSaveLines: (next: string[]) => void;
  onRenameLine: (oldName: string, newName: string) => void;
  onSaveFormatOverrides: (next: Record<string, FormatMetaOverride>) => void;
}

export const AdminUsersPage: React.FC<AdminUsersPageProps> = ({
  users,
  equipment,
  lines,
  formatOverrides,
  onSaveUsers,
  onSaveEquipment,
  onSaveLines,
  onRenameLine,
  onSaveFormatOverrides,
}) => {
  const [tab, setTab] = useState<'users' | 'equipment' | 'lines' | 'formats'>('users');
  const [editingFmtCode, setEditingFmtCode] = useState<string | null>(null);
  const [editFmtForm, setEditFmtForm] = useState<FormatMetaOverride>({
    docOrigin: '',
    version: '',
    editionDate: '',
    approvedBy: '',
  });
  const [newLineName, setNewLineName] = useState('');
  const [lineError, setLineError] = useState('');
  const [editingLine, setEditingLine] = useState<string | null>(null);
  const [editLineValue, setEditLineValue] = useState('');
  const [lineSuccess, setLineSuccess] = useState('');
  const [newUser, setNewUser] = useState({
    fullName: '',
    username: '',
    password: '',
    role: 'MECANICO' as UserRole,
    specialty: '',
  });
  const [showNewPass, setShowNewPass] = useState(false);
  const [userError, setUserError] = useState('');
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    username: '',
    password: '',
    role: 'MECANICO' as UserRole,
    specialty: '',
  });

  const [newEq, setNewEq] = useState({
    code: '',
    name: '',
    line: lines[0] || 'MARACUYA1',
    zone: 'EXTRACCION',
    powerHp: '',
    criticality: 'ALTA' as EquipmentItem['criticality'],
  });
  const [editingEqId, setEditingEqId] = useState<string | null>(null);
  const [editEqForm, setEditEqForm] = useState({
    code: '',
    name: '',
    line: lines[0] || 'MARACUYA1',
    powerHp: '',
    criticality: 'ALTA' as EquipmentItem['criticality'],
  });

  const normalizedNewUsername = newUser.username.trim().toLowerCase().replace(/\s+/g, '');
  const isNewUsernameTaken =
    normalizedNewUsername.length > 0 &&
    users.some((u) => u.username.trim().toLowerCase() === normalizedNewUsername);

  const addUser = (e: React.FormEvent) => {
    e.preventDefault();
    setUserError('');
    if (!newUser.fullName.trim() || !normalizedNewUsername || !newUser.password.trim()) return;
    if (isNewUsernameTaken) {
      setUserError(`El usuario login "${normalizedNewUsername}" ya existe. Cada persona debe tener un login único.`);
      return;
    }
    onSaveUsers([
      ...users,
      {
        id: `u-${Date.now()}`,
        fullName: newUser.fullName.trim(),
        username: normalizedNewUsername,
        password: newUser.password.trim(),
        role: newUser.role,
        specialty: newUser.specialty.trim() || ROLE_LABELS[newUser.role],
        active: true,
      },
    ]);
    setNewUser({ fullName: '', username: '', password: '', role: 'MECANICO', specialty: '' });
  };

  const startEdit = (u: User) => {
    setUserError('');
    setEditingId(u.id);
    setEditForm({
      fullName: u.fullName,
      username: u.username,
      password: u.password || '123',
      role: u.role,
      specialty: u.specialty || '',
    });
  };

  const saveEdit = (id: string) => {
    setUserError('');
    const normEditUser = editForm.username.trim().toLowerCase().replace(/\s+/g, '');
    if (!editForm.fullName.trim() || !normEditUser || !editForm.password.trim()) return;
    const duplicate = users.some(
      (u) => u.id !== id && u.username.trim().toLowerCase() === normEditUser
    );
    if (duplicate) {
      setUserError(`El usuario login "${normEditUser}" ya pertenece a otro usuario. Elige un login distinto.`);
      return;
    }
    onSaveUsers(
      users.map((u) =>
        u.id === id
          ? {
              ...u,
              fullName: editForm.fullName.trim(),
              username: normEditUser,
              password: editForm.password.trim(),
              role: editForm.role,
              specialty: editForm.specialty.trim() || ROLE_LABELS[editForm.role],
            }
          : u
      )
    );
    setEditingId(null);
  };

  const toggleShowPass = (id: string) => {
    setVisiblePasswords((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const addEquipment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEq.name.trim()) return;
    onSaveEquipment([
      ...equipment,
      {
        id: `eq-${Date.now()}`,
        code: newEq.code.trim() || `EQ-${equipment.length + 1}`,
        name: newEq.name.trim().toUpperCase(),
        line: newEq.line,
        zone: newEq.zone,
        powerHp: newEq.powerHp,
        criticality: newEq.criticality,
        active: true,
      },
    ]);
    setNewEq({ code: '', name: '', line: lines[0] || 'PLANTA', zone: 'EXTRACCION', powerHp: '', criticality: 'ALTA' });
  };

  const startEditEq = (eq: EquipmentItem) => {
    setEditingEqId(eq.id);
    setEditEqForm({
      code: eq.code,
      name: eq.name,
      line: eq.line,
      powerHp: eq.powerHp || '',
      criticality: eq.criticality,
    });
  };

  const saveEditEq = (id: string) => {
    if (!editEqForm.name.trim()) return;
    onSaveEquipment(
      equipment.map((eq) =>
        eq.id === id
          ? {
              ...eq,
              code: editEqForm.code.trim().toUpperCase() || eq.code,
              name: editEqForm.name.trim().toUpperCase(),
              line: editEqForm.line,
              powerHp: editEqForm.powerHp.trim(),
              criticality: editEqForm.criticality,
            }
          : eq
      )
    );
    setEditingEqId(null);
  };

  const addLine = (e: React.FormEvent) => {
    e.preventDefault();
    setLineError('');
    const clean = newLineName.trim().toUpperCase();
    if (!clean) return;
    if (lines.some((l) => l.toUpperCase() === clean)) {
      setLineError(`La línea "${clean}" ya existe.`);
      return;
    }
    onSaveLines([...lines, clean]);
    setNewLineName('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Personal, Roles y Equipos</h2>
          <p className="text-xs text-slate-500">Administra técnicos, jefaturas, accesos de celular y activos de planta</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('users')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              tab === 'users' ? 'bg-agromar-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
            }`}
          >
            <Users className="h-4 w-4" /> Personal ({users.length})
          </button>
          <button
            onClick={() => setTab('equipment')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              tab === 'equipment' ? 'bg-agromar-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
            }`}
          >
            <Cpu className="h-4 w-4" /> Equipos ({equipment.length})
          </button>
          <button
            onClick={() => setTab('lines')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              tab === 'lines' ? 'bg-agromar-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
            }`}
          >
            <Layers className="h-4 w-4" /> Líneas ({lines.length})
          </button>
          <button
            onClick={() => setTab('formats')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
              tab === 'formats' ? 'bg-agromar-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
            }`}
          >
            <FileText className="h-4 w-4" /> Ediciones ({ALL_CONTROLLED_FORMATS.length})
          </button>
        </div>
      </div>

      {tab === 'users' ? (
        <div className="space-y-4">
          <form onSubmit={addUser} autoComplete="off" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-6">
            <input
              name="new_staff_fullname"
              autoComplete="off"
              placeholder="Nombre completo *"
              value={newUser.fullName}
              onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
              className="rounded-xl border px-3 py-2 text-xs sm:col-span-2"
              required
            />
            <input
              name="new_staff_login_field"
              autoComplete="off"
              readOnly
              onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
              placeholder="Usuario login *"
              value={newUser.username}
              onChange={(e) => {
                setUserError('');
                setNewUser({ ...newUser, username: e.target.value.replace(/\s+/g, '') });
              }}
              className={`rounded-xl border px-3 py-2 text-xs ${
                isNewUsernameTaken ? 'border-rose-500 bg-rose-50 text-rose-800' : ''
              }`}
              required
            />
            <div className="relative">
              <input
                name="new_staff_secret_field"
                type={showNewPass ? 'text' : 'password'}
                autoComplete="new-password"
                readOnly
                onFocus={(e) => e.currentTarget.removeAttribute('readonly')}
                placeholder="Contraseña *"
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                className="w-full rounded-xl border py-2 pl-3 pr-8 text-xs"
                required
              />
              <button
                type="button"
                onClick={() => setShowNewPass(!showNewPass)}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                title={showNewPass ? 'Ocultar' : 'Mostrar'}
              >
                {showNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
              className="rounded-xl border px-3 py-2 text-xs font-bold"
            >
              {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
            <button
              type="submit"
              disabled={isNewUsernameTaken}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-agromar-700 py-2 text-xs font-bold text-white hover:bg-agromar-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-4 w-4" /> Agregar
            </button>
          </form>

          {(userError || isNewUsernameTaken) && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
              {userError || `El usuario login "${normalizedNewUsername}" ya existe. Cada usuario debe tener un login único.`}
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="px-3 py-3">Nombre</th>
                    <th className="px-3 py-3">Usuario</th>
                    <th className="px-3 py-3">Contraseña</th>
                    <th className="px-3 py-3">Rol / Cargo</th>
                    <th className="px-3 py-3">Especialidad</th>
                    <th className="px-3 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {users.map((u) => {
                    const isEditing = editingId === u.id;
                    const isPassVisible = Boolean(visiblePasswords[u.id]);
                    const passValue = u.password || '123';

                    if (isEditing) {
                      return (
                        <tr key={u.id} className="bg-emerald-50/50">
                          <td className="px-2 py-2">
                            <input
                              value={editForm.fullName}
                              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              value={editForm.username}
                              onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                              className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              value={editForm.password}
                              onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                              className="w-28 rounded-lg border border-agromar-500 bg-white px-2 py-1.5 font-mono text-xs font-bold"
                              placeholder="Nueva clave"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <select
                              value={editForm.role}
                              onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                            >
                              {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <input
                              value={editForm.specialty}
                              onChange={(e) => setEditForm({ ...editForm, specialty: e.target.value })}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                            />
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => saveEdit(u.id)}
                                className="rounded-lg bg-agromar-700 p-1.5 text-white hover:bg-agromar-800"
                                title="Guardar cambios"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setEditingId(null)}
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                                title="Cancelar"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="px-3 py-3 font-bold text-slate-900">{u.fullName}</td>
                        <td className="px-3 py-3 font-mono text-slate-600">{u.username}</td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700">
                            <span>{isPassVisible ? passValue : '••••••'}</span>
                            <button
                              type="button"
                              onClick={() => toggleShowPass(u.id)}
                              className="text-slate-400 hover:text-agromar-700"
                              title={isPassVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            >
                              {isPassVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className="rounded-full bg-agromar-50 px-2.5 py-0.5 text-[11px] font-bold text-agromar-800">
                            {ROLE_LABELS[u.role]}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-slate-600">{u.specialty}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => startEdit(u)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                              title="Editar usuario / contraseña"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {u.username.toLowerCase() !== 'sup_alex' && (
                              <button
                                onClick={() => {
                                  if (confirm(`¿Eliminar al usuario ${u.fullName}?`)) {
                                    onSaveUsers(users.filter((x) => x.id !== u.id));
                                  }
                                }}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Eliminar usuario"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === 'equipment' ? (
        <div className="space-y-4">
          <form onSubmit={addEquipment} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-7">
            <input placeholder="Código (ej: MCY-01)" value={newEq.code} onChange={(e) => setNewEq({ ...newEq, code: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            <input placeholder="Nombre del equipo *" value={newEq.name} onChange={(e) => setNewEq({ ...newEq, name: e.target.value })} className="rounded-xl border px-3 py-2 text-xs sm:col-span-2" required />
            <select value={newEq.line} onChange={(e) => setNewEq({ ...newEq, line: e.target.value })} className="rounded-xl border px-3 py-2 text-xs font-bold">
              {lines.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <input placeholder="Potencia (ej: 15 HP)" value={newEq.powerHp} onChange={(e) => setNewEq({ ...newEq, powerHp: e.target.value })} className="rounded-xl border px-3 py-2 text-xs" />
            <select value={newEq.criticality} onChange={(e) => setNewEq({ ...newEq, criticality: e.target.value as EquipmentItem['criticality'] })} className="rounded-xl border px-3 py-2 text-xs font-bold">
              <option value="ALTA">ALTA</option>
              <option value="MEDIA">MEDIA</option>
              <option value="BAJA">BAJA</option>
            </select>
            <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-xl bg-agromar-700 py-2 text-xs font-bold text-white hover:bg-agromar-800">
              <Plus className="h-4 w-4" /> Agregar
            </button>
          </form>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="px-3 py-3">Código</th>
                    <th className="px-3 py-3">Equipo</th>
                    <th className="px-3 py-3">Línea</th>
                    <th className="px-3 py-3">Potencia</th>
                    <th className="px-3 py-3">Criticidad</th>
                    <th className="px-3 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {equipment.map((eq) => {
                    const isEd = editingEqId === eq.id;
                    if (isEd) {
                      return (
                        <tr key={eq.id} className="bg-emerald-50/50">
                          <td className="px-2 py-2">
                            <input
                              value={editEqForm.code}
                              onChange={(e) => setEditEqForm({ ...editEqForm, code: e.target.value })}
                              className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs font-bold uppercase"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              value={editEqForm.name}
                              onChange={(e) => setEditEqForm({ ...editEqForm, name: e.target.value })}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold uppercase"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <select
                              value={editEqForm.line}
                              onChange={(e) => setEditEqForm({ ...editEqForm, line: e.target.value })}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                            >
                              {lines.map((l) => (
                                <option key={l} value={l}>{l}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <input
                              value={editEqForm.powerHp}
                              onChange={(e) => setEditEqForm({ ...editEqForm, powerHp: e.target.value })}
                              placeholder="15 HP"
                              className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <select
                              value={editEqForm.criticality}
                              onChange={(e) => setEditEqForm({ ...editEqForm, criticality: e.target.value as EquipmentItem['criticality'] })}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                            >
                              <option value="ALTA">ALTA</option>
                              <option value="MEDIA">MEDIA</option>
                              <option value="BAJA">BAJA</option>
                            </select>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => saveEditEq(eq.id)}
                                className="rounded-lg bg-agromar-700 p-1.5 text-white hover:bg-agromar-800"
                                title="Guardar cambios"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setEditingEqId(null)}
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                                title="Cancelar"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={eq.id} className="hover:bg-slate-50">
                        <td className="px-3 py-3 font-mono font-bold text-agromar-800">{eq.code}</td>
                        <td className="px-3 py-3 font-bold text-slate-900">{eq.name}</td>
                        <td className="px-3 py-3 font-bold text-red-700">{eq.line}</td>
                        <td className="px-3 py-3 text-slate-600">{eq.powerHp || '-'}</td>
                        <td className="px-3 py-3 font-bold">{eq.criticality}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => startEditEq(eq)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                              title="Editar equipo"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                if (confirm(`¿Eliminar el equipo ${eq.name}?`)) {
                                  onSaveEquipment(equipment.filter((x) => x.id !== eq.id));
                                }
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Eliminar equipo"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === 'lines' ? (
        <div className="space-y-4">
          <form onSubmit={addLine} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row">
            <input
              placeholder="Nombre de la nueva línea o área (ej: MANGO, PALTA, ENVASADO 2) *"
              value={newLineName}
              onChange={(e) => {
                setLineError('');
                setNewLineName(e.target.value);
              }}
              className="flex-1 rounded-xl border px-3 py-2 text-xs font-semibold uppercase"
              required
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-agromar-700 px-5 py-2 text-xs font-bold text-white hover:bg-agromar-800"
            >
              <Plus className="h-4 w-4" /> Agregar Línea
            </button>
          </form>

          {lineError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700">
              {lineError}
            </div>
          )}

          {lineSuccess && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800">
              {lineSuccess}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="mb-3 text-xs font-bold text-slate-500">
              Puedes editar el nombre de una línea (o fusionarla escribiendo el nombre de otra existente, ej. <strong>MARACUYA → MARACUYA1</strong>) y se actualizará automáticamente en todas tus actividades, equipos y formatos.
            </p>
            <div className="flex flex-wrap gap-2">
              {lines.map((line) => {
                const isEd = editingLine === line;
                if (isEd) {
                  return (
                    <div
                      key={line}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-agromar-500 bg-agromar-50 px-2.5 py-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editLineValue}
                        onChange={(e) => setEditLineValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const target = editLineValue.trim().toUpperCase();
                            if (target && target !== line) {
                              onRenameLine(line, target);
                              setLineSuccess(`✓ "${line}" actualizado a "${target}" en todo el sistema.`);
                              setTimeout(() => setLineSuccess(''), 4000);
                            }
                            setEditingLine(null);
                          } else if (e.key === 'Escape') {
                            setEditingLine(null);
                          }
                        }}
                        className="w-36 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-extrabold uppercase text-red-700"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const target = editLineValue.trim().toUpperCase();
                          if (target && target !== line) {
                            onRenameLine(line, target);
                            setLineSuccess(`✓ "${line}" actualizado a "${target}" en todo el sistema.`);
                            setTimeout(() => setLineSuccess(''), 4000);
                          }
                          setEditingLine(null);
                        }}
                        className="rounded-lg bg-agromar-700 p-1 text-white hover:bg-agromar-800"
                        title="Guardar cambio en todo el sistema"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingLine(null)}
                        className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                        title="Cancelar"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={line}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-extrabold text-red-700"
                  >
                    <span>{line}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLine(line);
                        setEditLineValue(line);
                        setLineError('');
                      }}
                      className="rounded p-0.5 text-slate-400 hover:bg-blue-50 hover:text-blue-700"
                      title={`Editar / fusionar ${line}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`¿Eliminar la línea "${line}"?`)) {
                          onSaveLines(lines.filter((l) => l !== line));
                        }
                      }}
                      className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Eliminar línea"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            Edita aquí el <strong>N° de Edición / Versión</strong>, <strong>Doc. Origen</strong>, <strong>Fecha de Edición</strong> o <strong>Aprobado por</strong> de cualquier formato oficial. Se actualiza al instante en pantalla, Excel y PDF.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800 text-white">
                <tr>
                  <th className="px-3 py-3">Código</th>
                  <th className="px-3 py-3">Formato</th>
                  <th className="px-3 py-3">Doc. Origen</th>
                  <th className="px-3 py-3 text-center">Edición N°</th>
                  <th className="px-3 py-3 text-center">Fecha Edición</th>
                  <th className="px-3 py-3">Aprobado por</th>
                  <th className="px-3 py-3 text-right">Editar</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {ALL_CONTROLLED_FORMATS.map((base) => {
                  const ov = formatOverrides[base.code] || {};
                  const cur = {
                    docOrigin: ov.docOrigin ?? base.docOrigin,
                    version: ov.version ?? base.version,
                    editionDate: ov.editionDate ?? base.editionDate,
                    approvedBy: ov.approvedBy ?? base.approvedBy,
                  };
                  const isEd = editingFmtCode === base.code;

                  if (isEd) {
                    return (
                      <tr key={base.code} className="bg-emerald-50/50">
                        <td className="px-3 py-2 font-extrabold text-agromar-800">{base.code}</td>
                        <td className="px-3 py-2 font-semibold text-slate-700">{base.shortName}</td>
                        <td className="px-2 py-2">
                          <input
                            value={editFmtForm.docOrigin || ''}
                            onChange={(e) => setEditFmtForm({ ...editFmtForm, docOrigin: e.target.value })}
                            className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                          />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <input
                            value={editFmtForm.version || ''}
                            onChange={(e) => setEditFmtForm({ ...editFmtForm, version: e.target.value })}
                            className="w-16 rounded-lg border border-agromar-500 bg-white px-2 py-1 text-center text-xs font-extrabold"
                          />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <input
                            value={editFmtForm.editionDate || ''}
                            onChange={(e) => setEditFmtForm({ ...editFmtForm, editionDate: e.target.value })}
                            placeholder="DD/MM/YYYY"
                            className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            value={editFmtForm.approvedBy || ''}
                            onChange={(e) => setEditFmtForm({ ...editFmtForm, approvedBy: e.target.value })}
                            className="w-36 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => {
                                onSaveFormatOverrides({
                                  ...formatOverrides,
                                  [base.code]: {
                                    docOrigin: (editFmtForm.docOrigin || '').trim() || base.docOrigin,
                                    version: (editFmtForm.version || '').trim() || base.version,
                                    editionDate: (editFmtForm.editionDate || '').trim() || base.editionDate,
                                    approvedBy: (editFmtForm.approvedBy || '').trim() || base.approvedBy,
                                  },
                                });
                                setEditingFmtCode(null);
                              }}
                              className="rounded-lg bg-agromar-700 p-1.5 text-white hover:bg-agromar-800"
                              title="Guardar"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setEditingFmtCode(null)}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                              title="Cancelar"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={base.code} className="hover:bg-slate-50">
                      <td className="px-3 py-3 font-extrabold text-agromar-800">{base.code}</td>
                      <td className="px-3 py-3 font-semibold text-slate-900">{base.shortName}</td>
                      <td className="px-3 py-3 font-mono text-slate-600">{cur.docOrigin}</td>
                      <td className="px-3 py-3 text-center">
                        <span className="rounded-full bg-agromar-50 px-2.5 py-0.5 font-extrabold text-agromar-800">
                          {cur.version}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center text-slate-600">{cur.editionDate}</td>
                      <td className="px-3 py-3 text-slate-700">{cur.approvedBy}</td>
                      <td className="px-3 py-3 text-right">
                        <button
                          onClick={() => {
                            setEditingFmtCode(base.code);
                            setEditFmtForm(cur);
                          }}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                          title={`Editar edición de ${base.code}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
