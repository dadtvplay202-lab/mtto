import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityRecord, AppDatabase, MaterialRequest, OfficialFormRecord, OfficialFormatCode, Plan519Item, SparePartItem, SparePartUsage, User } from './types';
import { PLANT_LINES, isAdminUser } from './data/catalog';
import { INITIAL_DB } from './data/seedData';
import { loadDatabase, saveDatabase } from './services/api';
import { dedupeLineNames, renameLegacyLine } from './services/renameLegacyLine';
import { Layout, NavKey } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { Plan519Page } from './pages/Plan519Page';
import { PreventivePage, advanceDateByFrequency, getPlanAlertStatus } from './pages/PreventivePage';
import { EquipmentMasterPage } from './pages/EquipmentMasterPage';
import { FormatsHubPage } from './pages/FormatsHubPage';
import { FormatEditorPage } from './pages/FormatEditorPage';
import { PredictivePage } from './pages/PredictivePage';
import { AdminUsersPage } from './pages/AdminUsersPage';

const SESSION_KEY = 'agromar_mtto_session_user_id';

function getCurrentMonthYM(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function applyMonthEndRollover(db: AppDatabase): { db: AppDatabase; changed: boolean } {
  const currentYM = getCurrentMonthYM();
  let changed = false;
  const nextActivities = (db.activities || []).map((a) => {
    const actMonth = (a.month || (a.startDate ? a.startDate.slice(0, 7) : '')).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(actMonth) || actMonth >= currentYM) return a;

    // 1) PROGRAMADO de un mes ya finalizado -> pasa a PENDIENTE, sin fecha inicio/fin, al mes actual
    if (a.status === 'PROGRAMADO') {
      changed = true;
      return {
        ...a,
        status: 'PENDIENTE' as const,
        startDate: '',
        endDate: '',
        month: currentYM,
      };
    }

    // 2) PENDIENTE de un mes ya finalizado -> pasa al mes siguiente/actual
    if (a.status === 'PENDIENTE') {
      changed = true;
      return {
        ...a,
        month: currentYM,
      };
    }

    // TERMINADO, PROCESO y EMERGENCIA no se tocan
    return a;
  });

  if (!changed) return { db, changed: false };
  return { db: { ...db, activities: nextActivities }, changed: true };
}

export default function App() {
  const [db, setDb] = useState<AppDatabase>(INITIAL_DB);
  const dbRef = useRef<AppDatabase>(INITIAL_DB);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const [syncSource, setSyncSource] = useState<'api' | 'local'>('local');
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [editorTarget, setEditorTarget] = useState<{
    code: OfficialFormatCode;
    recordId?: string;
    sourceActivity?: ActivityRecord;
  } | null>(null);

  const applyOtNumbers = (numbers: Record<string, string>) => {
    const current = dbRef.current;
    const forms = current.forms.map(f => f.code === 'PH-R-505' && numbers[f.id]
      ? { ...f, correlative: numbers[f.id] } : f);
    dbRef.current = { ...current, forms };
    setDb(dbRef.current);
  };

  useEffect(() => {
    loadDatabase().then(async ({ db: loaded, source }) => {
      const { db: renamed, changed: lineChanged } = renameLegacyLine(loaded);
      const { db: rolled, changed: rolloverChanged } = applyMonthEndRollover(renamed);
      dbRef.current = rolled;
      setDb(rolled);
      if (lineChanged || rolloverChanged) {
        const savedSrc = await saveDatabase(rolled, applyOtNumbers);
        setSyncSource(savedSrc);
      } else {
        setSyncSource(source);
      }
      const savedUid = localStorage.getItem(SESSION_KEY);
      if (savedUid) {
        const found = rolled.users.find((u) => u.id === savedUid && u.active);
        if (found) setCurrentUser(found);
      }
      setLoading(false);
    });
  }, []);

  const persist = async (nextOrUpdater: AppDatabase | ((prev: AppDatabase) => AppDatabase)) => {
    const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(dbRef.current) : nextOrUpdater;
    dbRef.current = next;
    setDb(next);
    saveChainRef.current = saveChainRef.current.then(async () => {
      const src = await saveDatabase(next, applyOtNumbers);
      setSyncSource(src);
    });
    await saveChainRef.current;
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
    const nextLines = dedupeLineNames(currentLines.map((l) => (l.trim().toUpperCase() === oldUpper ? newUpper : l)));

    const mapLine = (val?: string) =>
      val && val.trim().toUpperCase() === oldUpper ? newUpper : val;

    persist((prevDb) => ({
      ...prevDb,
      lines: nextLines,
      activities: prevDb.activities.map((a) => ({ ...a, line: mapLine(a.line) || a.line })),
      plan519: prevDb.plan519.map((p) => ({ ...p, line: mapLine(p.line) || p.line })),
      equipment: prevDb.equipment.map((e) => ({ ...e, line: mapLine(e.line) || e.line })),
      forms: prevDb.forms.map((f) => ({ ...f, line: mapLine(f.line) })),
      predictive: prevDb.predictive.map((pr) => ({ ...pr, line: mapLine(pr.line) || pr.line })),
      preventivePlans: (prevDb.preventivePlans || []).map((pl) => ({ ...pl, line: mapLine(pl.line) || pl.line })),
    }));
  };

  const handleOpenFormat = (code: OfficialFormatCode, recordId?: string) => {
    setEditorTarget({ code, recordId });
  };

  const handleOpenFormatFromActivity = (activity: ActivityRecord, code: 'PH-R-505' | 'PH-R-502') => {
    if (activity.status !== 'TERMINADO') return;
    const existingId = code === 'PH-R-505' ? activity.linked505Id : activity.linked502Id;
    if (existingId && db.forms.some((f) => f.id === existingId)) {
      setEditorTarget({ code, recordId: existingId, sourceActivity: activity });
    } else {
      setEditorTarget({ code, sourceActivity: activity });
    }
  };

  const deductStockForParts = (
    parts: SparePartUsage[] | undefined,
    catalog: SparePartItem[],
    todayIso: string,
    recordedBy: string
  ): { nextParts: SparePartUsage[]; nextCatalog: SparePartItem[]; changed: boolean } => {
    if (!Array.isArray(parts) || parts.length === 0) {
      return { nextParts: parts || [], nextCatalog: catalog, changed: false };
    }
    let changed = false;
    const nextCatalog = catalog.map((s) => ({ ...s }));
    const nextParts = parts.map((p) => {
      if (p.stockDeducted || !p.quantity || p.quantity <= 0) return p;
      const matchingCodes = p.nisiraCode
        ? nextCatalog.map((s, i) => s.nisiraCode.trim().toLowerCase() === p.nisiraCode?.trim().toLowerCase() ? i : -1).filter((i) => i >= 0)
        : [];
      const idx = p.sparePartId
        ? nextCatalog.findIndex((s) => s.id === p.sparePartId)
        : matchingCodes.length === 1 ? matchingCodes[0] : -1;
      // Un código presente en varios almacenes requiere elegir el registro concreto.
      if (idx < 0) return p;
      let unitCost = p.unitCost;
      let sparePartId = p.sparePartId;
      if (idx >= 0) {
        nextCatalog[idx] = {
          ...nextCatalog[idx],
          stock: Math.max(0, Math.round((nextCatalog[idx].stock - p.quantity) * 100) / 100),
          updatedAt: new Date().toISOString(),
        };
        if (unitCost === undefined && nextCatalog[idx].unitCost !== undefined) {
          unitCost = nextCatalog[idx].unitCost;
        }
        sparePartId = nextCatalog[idx].id;
        changed = true;
      }
      return {
        ...p,
        sparePartId,
        unitCost,
        date: p.date || todayIso,
        recordedBy: p.recordedBy || recordedBy,
        stockDeducted: true,
      };
    });
    return { nextParts, nextCatalog, changed };
  };

  const handleSaveActivitiesWithPlanSync = (nextActivities: ActivityRecord[]) => {
    persist((prevDb) => {
      const prevById = new Map(prevDb.activities.map((a) => [a.id, a]));
      let nextPlan519: Plan519Item[] = [...prevDb.plan519];
      let nextPreventivePlans = [...(prevDb.preventivePlans || [])];
      let nextSpareParts = [...(prevDb.spareParts || [])];
      const normStr = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
      const todayIso = new Date().toISOString().slice(0, 10);

      const processedActivities = nextActivities.map((act) => {
        if (!act.usedParts || !act.usedParts.some((p) => !p.stockDeducted && p.quantity > 0)) return act;
        const res = deductStockForParts(act.usedParts, nextSpareParts, todayIso, currentUser?.fullName || '');
        nextSpareParts = res.nextCatalog;
        return { ...act, usedParts: res.nextParts };
      });

      processedActivities.forEach((act) => {
        const prev = prevById.get(act.id);
        const justFinished = act.status === 'TERMINADO' && prev?.status !== 'TERMINADO';
        if (!justFinished) return;

        const execDate = (act.endDate || act.startDate || todayIso).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(execDate)) return;

        // Auto-actualizar fecha de vencimiento de cualquier plan preventivo coincidente
        const actNorm = normStr(act.activity);
        const actLineNorm = normStr(act.line || '');
        nextPreventivePlans = nextPreventivePlans.map((plan) => {
          if (!plan.active) return plan;
          const planTaskNorm = normStr(plan.taskName);
          const planEqNorm = normStr(plan.equipmentName);
          const planLineNorm = normStr(plan.line || '');
          const matchesPlan =
            (planLineNorm === actLineNorm || !planLineNorm) &&
            (actNorm.includes(planTaskNorm) ||
              (planEqNorm.length >= 3 && actNorm.includes(planEqNorm) && act.maintenanceType === 'PREVENTIVO'));
          if (!matchesPlan) return plan;
          return {
            ...plan,
            lastDoneDate: execDate,
            nextDueDate: advanceDateByFrequency(execDate, plan.frequency),
          };
        });
        const [yStr, mStr, dStr] = execDate.split('-');
        const year = Number(yStr);
        const month = Number(mStr);
        const day = Number(dStr);
        if (!year || !month || !day) return;

        const isCorr = act.maintenanceType === 'CORRECTIVO' || act.maintenanceType === 'EMERGENCIA';
        const idx = nextPlan519.findIndex(
          (p) =>
            p.year === year &&
            p.month === month &&
            (p.sourceWorkOrderId === act.id ||
              (normStr(p.activity) === normStr(act.activity) && normStr(p.line) === normStr(act.line)))
        );

        if (idx >= 0) {
          const cur = nextPlan519[idx];
          const prevDays = isCorr
            ? cur.preventiveDays
            : Array.from(new Set([...cur.preventiveDays, day])).sort((a, b) => a - b);
          const corrDays = isCorr
            ? Array.from(new Set([...cur.correctiveDays, day])).sort((a, b) => a - b)
            : cur.correctiveDays;
          nextPlan519[idx] = {
            ...cur,
            preventiveDays: prevDays,
            correctiveDays: corrDays,
            plannedCount: Math.max(cur.plannedCount, prevDays.length + corrDays.length),
          };
        } else {
          nextPlan519.push({
            id: `p519-act-${act.id}-${Date.now()}`,
            year,
            month,
            activity: act.activity,
            line: act.line || 'PLANTA',
            preventiveDays: isCorr ? [] : [day],
            correctiveDays: isCorr ? [day] : [],
            plannedCount: 1,
            sourceWorkOrderId: act.id,
          });
        }
      });

      return { ...prevDb, activities: processedActivities, plan519: nextPlan519, preventivePlans: nextPreventivePlans, spareParts: nextSpareParts };
    });
  };

  const handleSaveForm = (record: OfficialFormRecord, syncToPlan519?: boolean) => {
    let finalRecord = record;
    let nextSpareParts = [...(db.spareParts || [])];
    if (record.code === 'PH-R-505' && Array.isArray(record.payload?.repuestos)) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const res = deductStockForParts(
        record.payload.repuestos,
        nextSpareParts,
        record.date || todayIso,
        currentUser?.fullName || record.createdByName
      );
      nextSpareParts = res.nextCatalog;
      finalRecord = {
        ...record,
        payload: { ...record.payload, repuestos: res.nextParts },
      };
    }

    const exists = db.forms.some((f) => f.id === finalRecord.id);
    const nextForms = exists
      ? db.forms.map((f) => (f.id === finalRecord.id ? finalRecord : f))
      : [finalRecord, ...db.forms];

    const srcActId = editorTarget?.sourceActivity?.id;
    const nextActivities = srcActId
      ? db.activities.map((a) => {
          if (a.id !== srcActId) return a;
          if (finalRecord.code === 'PH-R-505') {
            const p = finalRecord.payload || {};
            const otHours = Number(p.horasHombre);
            const mergedPhotos = p.evidenciasFotos
              ? {
                  inicio: p.evidenciasFotos.inicio || a.photos?.inicio,
                  intermedio: p.evidenciasFotos.intermedio || a.photos?.intermedio,
                  final: p.evidenciasFotos.final || a.photos?.final,
                }
              : a.photos;
            return {
              ...a,
              linked505Id: finalRecord.id,
              linkedFormId: finalRecord.id,
              priority: p.prioridad || a.priority,
              equipmentName: finalRecord.equipment?.trim() || a.equipmentName,
              startTime: p.horaInicio || a.startTime,
              endTime: p.horaFin || a.endTime,
              hoursWorked: !Number.isNaN(otHours) && otHours > 0 ? otHours : a.hoursWorked,
              photos: mergedPhotos,
              usedParts: Array.isArray(p.repuestos) ? p.repuestos : a.usedParts,
            };
          }
          if (finalRecord.code === 'PH-R-502') return { ...a, linked502Id: finalRecord.id };
          return a;
        })
      : db.activities;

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

    persist({ ...db, forms: nextForms, activities: nextActivities, plan519: nextPlan519, spareParts: nextSpareParts });
    setEditorTarget(null);
  };

  const handleCreateMaterialRequest = (req: MaterialRequest) => {
    persist((prevDb) => ({ ...prevDb, materialRequests: [req, ...(prevDb.materialRequests || [])] }));
  };

  const handleTransferEquipmentHistory = (
    sourceEq: { id: string; code: string; nisiraCode?: string; name: string; line: string },
    targetEq: { id: string; code: string; nisiraCode?: string; name: string; line: string },
    deleteSource: boolean
  ) => {
    const normStr = (s?: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const matchesSrc = (candidateName?: string, candidateLine?: string): boolean => {
      const eqName = normStr(sourceEq.name);
      const eqCode = normStr(sourceEq.code);
      const eqNisira = normStr(sourceEq.nisiraCode);
      const text = normStr(candidateName);
      if (!text) return false;
      if (eqCode && eqCode.length >= 3 && text.includes(eqCode)) return true;
      if (eqNisira && eqNisira.length >= 3 && text.includes(eqNisira)) return true;
      if (eqName && eqName.length >= 4 && (text.includes(eqName) || eqName.includes(text))) {
        if (!candidateLine || !sourceEq.line) return true;
        return normStr(candidateLine) === normStr(sourceEq.line) || text.includes(eqName);
      }
      return false;
    };

    persist((prevDb) => ({
      ...prevDb,
      activities: prevDb.activities.map((a) =>
        matchesSrc(a.equipmentName || a.activity, a.line)
          ? { ...a, equipmentName: targetEq.name, line: targetEq.line }
          : a
      ),
      forms: prevDb.forms.map((f) =>
        matchesSrc(f.equipment || f.title, f.line)
          ? { ...f, equipment: targetEq.name, line: targetEq.line }
          : f
      ),
      preventivePlans: (prevDb.preventivePlans || []).map((pl) =>
        pl.equipmentId === sourceEq.id || matchesSrc(pl.equipmentName, pl.line)
          ? { ...pl, equipmentId: targetEq.id, equipmentName: targetEq.name, line: targetEq.line }
          : pl
      ),
      predictive: prevDb.predictive.map((pr) =>
        matchesSrc(pr.equipment, pr.line)
          ? { ...pr, equipment: targetEq.name, line: targetEq.line }
          : pr
      ),
      materialRequests: (prevDb.materialRequests || []).map((mr) =>
        matchesSrc(mr.equipmentName, mr.line)
          ? { ...mr, equipmentName: targetEq.name, line: targetEq.line }
          : mr
      ),
      equipment: deleteSource
        ? prevDb.equipment.filter((e) => e.id !== sourceEq.id)
        : prevDb.equipment,
    }));
  };

  const activeLines = useMemo(
    () => dedupeLineNames(db.lines && db.lines.length > 0 ? db.lines : PLANT_LINES),
    [db.lines]
  );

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
  const pendingMaterialRequestsCount = (db.materialRequests || []).filter((r) => r.status === 'PENDIENTE').length;
  const nowLocal = new Date();
  const todayLocalIso = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
  const preventiveAlertsCount = (db.preventivePlans || []).filter(
    (p) => p.active && getPlanAlertStatus(p, todayLocalIso).status !== 'AL_DIA'
  ).length;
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
      preventiveAlertsCount={preventiveAlertsCount}
      pendingMaterialRequestsCount={pendingMaterialRequestsCount}
    >
      {editorTarget ? (
        <FormatEditorPage
          tools505={db.tools505}
          cleaningEquipment502={db.cleaningEquipment502}
          cleaningParts502={db.cleaningParts502}
          cleaningMaterials502={db.cleaningMaterials502}
          onAddCleaningEquipment={name => persist(prev => ({
            ...prev, cleaningEquipment502: [...(prev.cleaningEquipment502 || []), name],
          }))}
          onAddCleaningPart={name => persist(prev => ({
            ...prev, cleaningParts502: [...(prev.cleaningParts502 || []), name],
          }))}
          onAddCleaningMaterial={name => persist(prev => ({
            ...prev, cleaningMaterials502: [...(prev.cleaningMaterials502 || []), name],
          }))}
          onToolsChange={tools505 => persist(prev => ({ ...prev, tools505 }))}
          code={editorTarget.code}
          existing={db.forms.find((f) => f.id === editorTarget.recordId)}
          sourceActivity={editorTarget.sourceActivity}
          currentUser={currentUser}
          users={db.users}
          lines={activeLines}
          equipmentList={db.equipment}
          sparePartsCatalog={db.spareParts || []}
          metaOverride={formatOverrides[editorTarget.code]}
          existingCount={editorTarget.code === 'PH-R-505'
            ? db.forms.reduce((max, f) => {
                const prefix = 'PH-R-505-' + new Date().getFullYear() + '-';
                return f.code === 'PH-R-505' && f.correlative?.startsWith(prefix)
                  ? Math.max(max, Number(f.correlative.slice(prefix.length)) || 0) : max;
              }, 0)
            : db.forms.filter((f) => f.code === editorTarget.code).length}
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
          forms={db.forms}
          activities={db.activities}
          users={db.users}
          lines={activeLines}
          equipment={db.equipment}
          spareParts={db.spareParts || []}
          currentUser={currentUser}
          whatsappConfig={db.whatsappConfig}
          onSaveActivities={handleSaveActivitiesWithPlanSync}
          onSaveWhatsAppConfig={(whatsappConfig) => persist({ ...db, whatsappConfig })}
          onOpenActivityFormat={handleOpenFormatFromActivity}
          onCreateMaterialRequest={handleCreateMaterialRequest}
        />
      ) : activeNav === 'preventive' ? (
        <PreventivePage
          plans={db.preventivePlans || []}
          equipment={db.equipment}
          lines={activeLines}
          users={db.users}
          activities={db.activities}
          forms={db.forms}
          predictive={db.predictive}
          currentUser={currentUser}
          onSavePlans={(preventivePlans) => persist({ ...db, preventivePlans })}
          onAddActivities={(newActs) => persist({ ...db, activities: [...newActs, ...db.activities] })}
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
          users={db.users}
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
          users={db.users}
          currentUser={currentUser}
          formatOverrides={formatOverrides}
          canDelete={isAdminUser(currentUser)}
          onOpenEditor={handleOpenFormat}
          onDeleteForm={(id) => persist({ ...db, forms: db.forms.filter((f) => f.id !== id) })}
        />
      ) : activeNav === 'equipment' ? (
        <EquipmentMasterPage
          section="equipment"
          equipment={db.equipment}
          equipmentCategories={db.equipmentCategories || []}
          spareParts={db.spareParts || []}
          materialRequests={db.materialRequests || []}
          lines={activeLines}
          activities={db.activities}
          forms={db.forms}
          preventivePlans={db.preventivePlans || []}
          predictive={db.predictive}
          currentUser={currentUser}
          onSaveEquipment={(equipment) => persist((prev) => ({ ...prev, equipment }))}
          onSaveEquipmentCategories={(equipmentCategories) => persist((prev) => ({ ...prev, equipmentCategories }))}
          onSaveSpareParts={(spareParts) => persist((prev) => ({ ...prev, spareParts }))}
          onSaveMaterialRequests={(materialRequests) => persist((prev) => ({ ...prev, materialRequests }))}
          onSaveLines={(lines) => persist((prev) => ({ ...prev, lines }))}
          onRenameLine={handleRenameLine}
          onTransferEquipmentHistory={handleTransferEquipmentHistory}
          onOpenFormat={handleOpenFormat}
        />
      ) : activeNav === 'materials' ? (
        <EquipmentMasterPage
          section="materials"
          equipment={db.equipment}
          equipmentCategories={db.equipmentCategories || []}
          spareParts={db.spareParts || []}
          materialRequests={db.materialRequests || []}
          lines={activeLines}
          activities={db.activities}
          forms={db.forms}
          preventivePlans={db.preventivePlans || []}
          predictive={db.predictive}
          currentUser={currentUser}
          users={db.users}
          whatsappConfig={db.whatsappConfig}
          onSaveEquipment={(equipment) => persist((prev) => ({ ...prev, equipment }))}
          onSaveEquipmentCategories={(equipmentCategories) => persist((prev) => ({ ...prev, equipmentCategories }))}
          onSaveSpareParts={(spareParts) => persist((prev) => ({ ...prev, spareParts }))}
          onSaveMaterialRequests={(materialRequests) => persist((prev) => ({ ...prev, materialRequests }))}
          onOpenFormat={handleOpenFormat}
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
