import React, { useState } from 'react';
import { Lock, User as UserIcon, Eye, EyeOff } from 'lucide-react';
import { User } from '../types';

interface LoginPageProps {
  users: User[];
  onLogin: (user: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ users, onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = users.find(
      (u) =>
        u.active &&
        u.username.toLowerCase() === username.trim().toLowerCase() &&
        (u.password || '123') === password
    );
    if (!found) {
      setError('Usuario o contraseña incorrectos.');
      return;
    }
    setError('');
    onLogin(found);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-agromar-900 via-agromar-800 to-slate-900 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="mb-6 text-center">
          <img
            src="/agromar-logo.png"
            alt="Agromar Industrial S.A."
            className="mx-auto mb-3 h-16 object-contain"
          />
          <p className="text-sm font-bold text-agromar-700">Sistema de Gestión de Mantenimiento</p>
          <p className="text-xs text-slate-500">Planta Huacho • Formatos Oficiales &amp; Firma Digital</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Usuario</label>
            <div className="relative">
              <UserIcon className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm focus:border-agromar-600 focus:outline-none focus:ring-2 focus:ring-agromar-100"
                placeholder="Ingresa tu usuario"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-slate-600">Contraseña</label>
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type={showPass ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-10 text-sm focus:border-agromar-600 focus:outline-none focus:ring-2 focus:ring-agromar-100"
                placeholder="Ingresa tu contraseña"
                required
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                tabIndex={-1}
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}

          <button
            type="submit"
            className="w-full rounded-xl bg-agromar-700 py-3 text-sm font-bold text-white shadow-md transition hover:bg-agromar-800"
          >
            Ingresar al Sistema
          </button>
        </form>

        <p className="mt-6 text-center text-[11px] text-slate-400">
          Acceso restringido al personal autorizado de Mantenimiento – Planta Huacho
        </p>
      </div>
    </div>
  );
};
