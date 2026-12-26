import React, { useEffect, useState } from 'react';
import { AppDatabase, OfficialFormRecord, OfficialFormatCode, User } from './types';
import { PLANT_LINES, isAdminUser } from './data/catalog';
import { INITIAL_DB } from './data/seedData';
import { loadDatabase, saveDatabase } from './services/api';
import { Layout, NavKey } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { Plan519Page } from './pages/Plan519Page';
import { FormatsHubPage } from './pages/FormatsHubPage';
import { FormatEditorPage } from './pages/FormatEditorPage';
import { PredictivePage } from './pages/PredictivePage';
import { AdminUsersPage } from './pages/AdminUsersPage';

const SESSION_KEY = 'agromar_mtto_session_user_id';

export default function App() {
  const [db, setDb] = useState<AppDatabase>(INITIAL_DB);
  const [syncSource, setSyncSource] = useState<'api' | 'local'>('local');
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [editorTarget, setEditorTarget] = useState<{ code: OfficialFormatCode; recordId?: string } | null>(null);

  useEffect(() => {
    loadDatabase().then(({ db: loaded, source }) => {
      setDb(loaded);
      setSyncSource(source);
      const savedUid = localStorage.getItem(SESSION_KEY);
      if (savedUid) {
        const found = loaded.users.find((u) => u.id === savedUid && u.active);
        if (found) setCurrentUser(found);
      }
      setLoading(false);
    });
  }, []);

  const persist = async (next: AppDatabase) => {
    setDb(next);
    const src = await saveDatabase(next);
    setSyncSource(src);
  };

  const handleLogin = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem(SESSION_KEY, user.id);
    setActiveNav('dashboard');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem(SESSION_KEY);
    setEditorTarget(null);
  };

  const handleSaveUserSignature = (dataUrl: string) => {
    if (!currentUser) return;
    const updatedUser: User = { ...currentUser, savedSignature: dataUrl };
    setCurrentUser(updatedUser);
    persist({
      ...db,
      users: db.users.map((u) => (u.id === currentUser.id ? updatedUser : u)),
    });
  };

  const handleRenameLine = (oldName: string, newName: string) => {
    const oldUpper = oldName.trim().toUpperCase();
    const newUpper = newName.trim().toUpperCase();
    if (!oldUpper || !newUpper || oldUpper === newUpper) return;

    const currentLines = db.lines && db.lines.length > 0 ? db.lines : PLANT_LINES;
    const nextLines = Array.from(
      new Set(currentLines.map((l) => (l.trim().toUpperCase() === oldUpper ? newUpper : l)))
    );

    const mapLine = (val?: string) =>
      val && val.trim().toUpperCase() === oldUpper ? newUpper : val;

    persist({
      ...db,
      lines: nextLines,
      activities: db.activities.map((a) => ({ ...a, line: mapLine(a.line) || a.line })),
      plan519: db.plan519.map((p) => ({ ...p, line: mapLine(p.line) || p.line })),
      equipment: db.equipment.map((e) => ({ ...e, line: mapLine(e.line) || e.line })),
      forms: db.forms.map((f) => ({ ...f, line: mapLine(f.line) })),
      predictive: db.predictive.map((pr) => ({ ...pr, line: mapLine(pr.line) || pr.line })),
    });
  };

  const handleOpenFormat = (code: OfficialFormatCode, recordId?: string) => {
    setEditorTarget({ code, recordId });
  };

  const handleSaveForm = (record: OfficialFormRecord, syncToPlan519?: boolean) => {
    const exists = db.forms.some((f) => f.id === record.id);
    const nextForms = exists
      ? db.forms.map((f) => (f.id === record.id ? record : f))
      : [record, ...db.forms];

    let nextPlan519 = db.plan519;
    if (syncToPlan519 && record.code === 'PH-R-505') {
      const [yStr, mStr, dStr] = record.date.split('-');
      const day = Number(dStr) || 1;
      const isPrev = (record.payload?.tipo || 'PREVENTIVO') === 'PREVENTIVO';
      nextPlan519 = [
        ...db.plan519,
        {
          id: `p519-sync-${Date.now()}`,
          year: Number(yStr) || 2026,
          month: Number(mStr) || 12,
          activity: `${record.title}${record.equipment ? ` (${record.equipment})` : ''}`,
          line: record.line || 'PLANTA',
          preventiveDays: isPrev ? [day] : [],
          correctiveDays: isPrev ? [] : [day],
          plannedCount: 1,
          sourceWorkOrderId: record.id,
        },
      ];
    }

    persist({ ...db, forms: nextForms, plan519: nextPlan519 });
    setEditorTarget(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-bold text-agromar-800">
        Cargando Agromar Mtto Pro...
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage users={db.users} onLogin={handleLogin} />;
  }

  const pendingSignaturesCount = db.forms.filter((f) => f.status !== 'APROBADO').length;
  const activeLines = db.lines && db.lines.length > 0 ? db.lines : PLANT_LINES;
  const formatOverrides = db.formatOverrides || {};

  return (
    <Layout
      user={currentUser}
      activeNav={activeNav}
      onSelectNav={(nav) => {
        setEditorTarget(null);
        setActiveNav(nav);
      }}
      onSaveUserSignature={handleSaveUserSignature}
      onLogout={handleLogout}
      syncSource={syncSource}
      pendingSignaturesCount={pendingSignaturesCount}
    >
      {editorTarget ? (
        <FormatEditorPage
          code={editorTarget.code}
          existing={db.forms.find((f) => f.id === editorTarget.recordId)}
          currentUser={currentUser}
          users={db.users}
          lines={activeLines}
          metaOverride={formatOverrides[editorTarget.code]}
          existingCount={db.forms.filter((f) => f.code === editorTarget.code).length}
          onSave={handleSaveForm}
          onSaveUserSignature={handleSaveUserSignature}
          onBack={() => setEditorTarget(null)}
        />
      ) : activeNav === 'dashboard' ? (
        <DashboardPage
          db={db}
          user={currentUser}
          onNavigate={setActiveNav}
          onOpenFormat={handleOpenFormat}
        />
      ) : activeNav === 'activities' ? (
        <ActivitiesPage
          activities={db.activities}
          users={db.users}
          lines={activeLines}
          currentUser={currentUser}
          onSaveActivities={(activities) => persist({ ...db, activities })}
        />
      ) : activeNav === 'plan519' ? (
        <Plan519Page
          items={db.plan519}
          lines={activeLines}
          metaOverride={formatOverrides['PH-R-519']}
          onSaveItems={(plan519) => persist({ ...db, plan519 })}
        />
      ) : activeNav === 'ot505' ? (
        <FormatsHubPage
          forms={db.forms}
          currentUser={currentUser}
          formatOverrides={formatOverrides}
          onlyCode="PH-R-505"
          canDelete={isAdminUser(currentUser)}
          onOpenEditor={handleOpenFormat}
          onDeleteForm={(id) => persist({ ...db, forms: db.forms.filter((f) => f.id !== id) })}
        />
      ) : activeNav === 'formats' ? (
        <FormatsHubPage
          forms={db.forms}
          currentUser={currentUser}
          formatOverrides={formatOverrides}
          canDelete={isAdminUser(currentUser)}
          onOpenEditor={handleOpenFormat}
          onDeleteForm={(id) => persist({ ...db, forms: db.forms.filter((f) => f.id !== id) })}
        />
      ) : activeNav === 'predictive' ? (
        <PredictivePage
          readings={db.predictive}
          equipment={db.equipment}
          lines={activeLines}
          currentUser={currentUser}
          onSaveReadings={(predictive) => persist({ ...db, predictive })}
        />
      ) : (
        <AdminUsersPage
          users={db.users}
          equipment={db.equipment}
          lines={activeLines}
          formatOverrides={formatOverrides}
          onSaveUsers={(users) => persist({ ...db, users })}
          onSaveEquipment={(equipment) => persist({ ...db, equipment })}
          onSaveLines={(lines) => persist({ ...db, lines })}
          onRenameLine={handleRenameLine}
          onSaveFormatOverrides={(next) => persist({ ...db, formatOverrides: next })}
        />
      )}
    </Layout>
  );
}
