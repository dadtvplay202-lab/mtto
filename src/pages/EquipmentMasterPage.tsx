import { FilterSelect } from '../components/FilterSelect';
import { apiUrl } from '../services/apiUrl';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import ExcelJS from 'exceljs';
import {
  Cpu,
  Package,
  Plus,
  Search,
  Upload,
  Download,
  FileSpreadsheet,
  Pencil,
  Trash2,
  X,
  Eye,
  Camera,
  ExternalLink,
  AlertTriangle,
  History,
  Wrench,
  Activity,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  Layers,
  Check,
} from 'lucide-react';
import {
  ActivityRecord,
  EquipmentCategory,
  EquipmentCategoryItem,
  EquipmentItem,
  MaterialRequest,
  MaterialRequestItem,
  MaterialRequestStatus,
  OfficialFormRecord,
  PredictiveReading,
  PreventivePlan,
  SparePartItem,
  SparePartUsage,
  User,
  WhatsAppNotifyConfig,
  WorkOrderPriority,
} from '../types';
import { isSupervisorUser } from '../data/catalog';
import { parseSparesWorksheet } from '../services/parseSparesExcel';
import { SparePartPicker } from '../components/SparePartPicker';
import { UnitOfMeasureInput } from '../components/UnitOfMeasureInput';
import { SearchableSelect } from '../components/SearchableSelect';

interface EquipmentMasterPageProps {
  section?: 'equipment' | 'materials';
  equipment: EquipmentItem[];
  equipmentCategories: EquipmentCategoryItem[];
  spareParts: SparePartItem[];
  materialRequests: MaterialRequest[];
  lines: string[];
  activities: ActivityRecord[];
  forms: OfficialFormRecord[];
  preventivePlans: PreventivePlan[];
  predictive: PredictiveReading[];
  currentUser: User;
  users?: User[];
  whatsappConfig?: WhatsAppNotifyConfig;
  onSaveEquipment: (next: EquipmentItem[]) => void;
  onSaveEquipmentCategories: (next: EquipmentCategoryItem[]) => void;
  onSaveSpareParts: (next: SparePartItem[]) => void;
  onSaveMaterialRequests: (next: MaterialRequest[]) => void;
  onSaveLines?: (next: string[]) => void;
  onRenameLine?: (oldName: string, newName: string) => void;
  onTransferEquipmentHistory?: (sourceEq: EquipmentItem, targetEq: EquipmentItem, deleteSource: boolean) => void;
  onOpenFormat?: (code: OfficialFormRecord['code'], recordId?: string) => void;
}

export const EQUIPMENT_CATEGORIES: { key: EquipmentCategory; label: string }[] = [
  { key: 'EVAPORADOR', label: 'Evaporador TASTE / Concentrador' },
  { key: 'PASTEURIZADOR', label: 'Pasteurizador' },
  { key: 'CENTRIFUGA', label: 'Centrífuga / Decanter' },
  { key: 'EXTRACTORA', label: 'Extractora / Pulpeadora' },
  { key: 'BOMBA', label: 'Bomba (Centrífuga / Positiva)' },
  { key: 'MOTOR_ELECTRICO', label: 'Motor Eléctrico' },
  { key: 'COMPRESOR', label: 'Compresor / Frío' },
  { key: 'TABLERO_ELECTRICO', label: 'Tablero Eléctrico' },
  { key: 'CALDERO', label: 'Caldero / Vapor' },
  { key: 'INTERCAMBIADOR', label: 'Intercambiador / Votator' },
  { key: 'FAJA_TRANSP', label: 'Faja / Elevador / Transportador' },
  { key: 'OTRO', label: 'Otro Equipo' },
];

function inferCategory(text: string): EquipmentCategory {
  const up = text.toUpperCase();
  if (up.includes('EVAPORADOR') || up.includes('TASTE')) return 'EVAPORADOR';
  if (up.includes('PASTEURIZ')) return 'PASTEURIZADOR';
  if (up.includes('CENTRIFUG') || up.includes('DECANTER')) return 'CENTRIFUGA';
  if (up.includes('EXTRACT') || up.includes('PULPEAD') || up.includes('FINISHER') || up.includes('TAMIZ')) return 'EXTRACTORA';
  if (up.includes('BOMBA')) return 'BOMBA';
  if (up.includes('MOTOR')) return 'MOTOR_ELECTRICO';
  if (up.includes('COMPRESOR') || up.includes('CHILLER') || up.includes('TUNEL')) return 'COMPRESOR';
  if (up.includes('TABLERO') || up.includes('VARIADOR') || up.includes('SUBEST')) return 'TABLERO_ELECTRICO';
  if (up.includes('CALDER')) return 'CALDERO';
  if (up.includes('VOTATOR') || up.includes('INTERCAMB') || up.includes('ENFRIAD')) return 'INTERCAMBIADOR';
  if (up.includes('FAJA') || up.includes('ELEVADOR') || up.includes('TRANSP')) return 'FAJA_TRANSP';
  return 'OTRO';
}

function norm(s?: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function cellStr(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if ('text' in val && typeof (val as any).text === 'string') return (val as any).text.trim();
    if ('result' in val && (val as any).result !== undefined) return String((val as any).result).trim();
    if ('richText' in val && Array.isArray((val as any).richText)) {
      return (val as any).richText.map((r: any) => r.text || '').join('').trim();
    }
  }
  return String(val).trim();
}

function compressPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 800;
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No canvas'));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = () => reject(new Error('Imagen no válida'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('No se pudo leer'));
    reader.readAsDataURL(file);
  });
}

function downloadWorkbook(wb: ExcelJS.Workbook, fileName: string) {
  wb.xlsx.writeBuffer().then((buf) => {
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  });
}

function matchesEquipment(eq: EquipmentItem, candidateName?: string, candidateLine?: string): boolean {
  const eqName = norm(eq.name);
  const eqCode = norm(eq.code);
  const eqNisira = norm(eq.nisiraCode);
  const text = norm(candidateName);
  if (!text) return false;
  if (eqCode && eqCode.length >= 3 && text.includes(eqCode)) return true;
  if (eqNisira && eqNisira.length >= 3 && text.includes(eqNisira)) return true;
  if (eqName && eqName.length >= 4 && (text.includes(eqName) || eqName.includes(text))) {
    if (!candidateLine || !eq.line) return true;
    return norm(candidateLine) === norm(eq.line) || text.includes(eqName);
  }
  return false;
}

export const EquipmentMasterPage: React.FC<EquipmentMasterPageProps> = ({
  section = 'equipment',
  equipment,
  equipmentCategories,
  spareParts,
  materialRequests,
  lines,
  activities,
  forms,
  preventivePlans,
  predictive,
  currentUser,
  users = [],
  whatsappConfig,
  onSaveEquipment,
  onSaveEquipmentCategories,
  onSaveSpareParts,
  onSaveMaterialRequests,
  onSaveLines,
  onRenameLine,
  onTransferEquipmentHistory,
  onOpenFormat,
}) => {
  const isSup = isSupervisorUser(currentUser);
  const [transferTargetId, setTransferTargetId] = useState<string>('');
  const [transferSearch, setTransferSearch] = useState<string>('');
  const [transferDeleteSource, setTransferDeleteSource] = useState(false);
  const [tab, setTab] = useState<'lines' | 'equipment' | 'spares' | 'requests' | 'history'>(
    section === 'materials' ? 'spares' : 'equipment'
  );
  useEffect(() => {
    setTab(section === 'materials' ? 'spares' : 'equipment');
    setImportNotice('');
  }, [section]);

  // Lines management state
  const [newLineName, setNewLineName] = useState('');
  const [lineError, setLineError] = useState('');
  const [editingLine, setEditingLine] = useState<string | null>(null);
  const [editLineValue, setEditLineValue] = useState('');

  // Material requests state
  const [reqStatusFilter, setReqStatusFilter] = useState<string>('ALL');
  const [showReqForm, setShowReqForm] = useState(false);
  const [reqForm, setReqForm] = useState({
    line: lines[0] || 'PLANTA',
    equipmentName: '',
    priority: 'MEDIA' as WorkOrderPriority,
    notes: '',
    items: [] as MaterialRequestItem[],
  });

  // Consumption history search
  const [histSearch, setHistSearch] = useState('');

  // Equipment filters & modals
  const [eqSearch, setEqSearch] = useState('');
  const [eqCatFilter, setEqCatFilter] = useState<string>('ALL');
  const [eqLineFilter, setEqLineFilter] = useState<string>('ALL');
  const [eqCritFilter, setEqCritFilter] = useState<string>('ALL');
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [showEqForm, setShowEqForm] = useState(false);
  const [editingEqId, setEditingEqId] = useState<string | null>(null);
  const [detailEqId, setDetailEqId] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string>('');
  const eqFileRef = useRef<HTMLInputElement>(null);

  const emptyEqForm = {
    code: '',
    nisiraCode: '',
    name: '',
    category: 'BOMBA' as EquipmentCategory,
    subcategory: '',
    line: lines[0] || 'PLANTA',
    zone: '',
    location: '',
    brand: '',
    model: '',
    serialNumber: '',
    powerHp: '',
    quantity: '1',
    installedPowerKw: '',
    demandFactor: '',
    simultaneityFactor: '',
    maxDemandKw: '',
    voltage: '',
    amperage: '',
    rpm: '',
    year: '',
    criticality: 'ALTA' as EquipmentItem['criticality'],
    techSheetNotes: '',
    techSheetUrl: '',
    photoDataUrl: '',
  };
  const [eqForm, setEqForm] = useState(emptyEqForm);
  const categoryList = useMemo(() => {
    const byKey = new Map<string, EquipmentCategoryItem>();
    [...EQUIPMENT_CATEGORIES, ...equipmentCategories].forEach((category) => {
      byKey.set(category.key, category);
    });
    equipment.forEach((item) => {
      if (item.category && !byKey.has(item.category)) {
        byKey.set(item.category, { key: item.category, label: item.category.replace(/_/g, ' ') });
      }
    });
    return Array.from(byKey.values());
  }, [equipmentCategories, equipment]);
  const categoryOptions = useMemo(
    () => categoryList.map((category) => ({ value: category.key, label: category.label, searchText: category.key })),
    [categoryList]
  );
  const categoryLabelMap = useMemo(
    () => Object.fromEntries(categoryList.map((category) => [category.key, category.label])),
    [categoryList]
  );
  const equipmentLineOptions = useMemo(
    () => [
      ...(eqForm.line && !lines.includes(eqForm.line) ? [{ value: eqForm.line, label: eqForm.line }] : []),
      ...lines.map((line) => ({ value: line, label: line })),
    ],
    [lines, eqForm.line]
  );

  // Spare parts filters & form
  const [spSearch, setSpSearch] = useState('');
  const [spCatFilter, setSpCatFilter] = useState<string>('ALL');
  const [spWarehouseFilter, setSpWarehouseFilter] = useState<string>('ALL');
  const [spPage, setSpPage] = useState(1);
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [showSpForm, setShowSpForm] = useState(false);
  const [editingSpId, setEditingSpId] = useState<string | null>(null);
  const spFileRef = useRef<HTMLInputElement>(null);

  const emptySpForm = {
    nisiraCode: '',
    name: '',
    category: 'REPUESTOS',
    subcategory: '',
    unit: 'UND',
    stock: '0',
    minStock: '1',
    warehouseLocation: '',
    warehouseId: '',
    storageLocation: '',
    unitCost: '',
    brand: '',
  };
  const [spForm, setSpForm] = useState(emptySpForm);

  // Pre-compute intervention counts per equipment
  const eqStatsMap = useMemo(() => {
    const map = new Map<string, { acts: ActivityRecord[]; ots: OfficialFormRecord[]; prevs: PreventivePlan[]; preds: PredictiveReading[] }>();
    equipment.forEach((eq) => {
      const eqActs = activities.filter(
        (a) => matchesEquipment(eq, a.equipmentName, a.line) || matchesEquipment(eq, a.activity, a.line)
      );
      const eqOts = forms.filter(
        (f) => matchesEquipment(eq, f.equipment, f.line) || matchesEquipment(eq, f.title, f.line)
      );
      const eqPrevs = preventivePlans.filter(
        (p) => p.equipmentId === eq.id || matchesEquipment(eq, p.equipmentName, p.line)
      );
      const eqPreds = predictive.filter((r) => matchesEquipment(eq, r.equipment, r.line));
      map.set(eq.id, { acts: eqActs, ots: eqOts, prevs: eqPrevs, preds: eqPreds });
    });
    return map;
  }, [equipment, activities, forms, preventivePlans, predictive]);

  const filteredEquipment = useMemo(() => {
    const q = norm(eqSearch);
    return equipment.filter((eq) => {
      const cat = eq.category || inferCategory(eq.name);
      if (eqCatFilter !== 'ALL' && cat !== eqCatFilter) return false;
      if (eqLineFilter !== 'ALL' && eq.line !== eqLineFilter) return false;
      if (eqCritFilter !== 'ALL' && eq.criticality !== eqCritFilter) return false;
      if (!q) return true;
      return (
        norm(eq.code).includes(q) ||
        norm(eq.nisiraCode).includes(q) ||
        norm(eq.name).includes(q) ||
        norm(eq.subcategory).includes(q) ||
        norm(eq.brand).includes(q) ||
        norm(eq.model).includes(q) ||
        norm(eq.serialNumber).includes(q) ||
        norm(eq.line).includes(q) ||
        norm(eq.zone).includes(q) ||
        norm(eq.location).includes(q)
      );
    });
  }, [equipment, eqSearch, eqCatFilter, eqLineFilter, eqCritFilter]);

  const spareCategories = useMemo(() => {
    const set = new Set<string>();
    spareParts.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return Array.from(set).sort();
  }, [spareParts]);

  const spareWarehouses = useMemo(() => {
    const map = new Map<string, string>();
    spareParts.forEach((sp) => {
      const id = sp.warehouseId?.trim();
      const name = sp.warehouseLocation?.trim();
      if (id || name) map.set(id ? `id:${id}` : `name:${name}`, [id, name].filter(Boolean).join(' - '));
    });
    return Array.from(map, ([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [spareParts]);

  const filteredSpares = useMemo(() => {
    const q = norm(spSearch);
    return spareParts.filter((sp) => {
      if (spCatFilter !== 'ALL' && (sp.category || '') !== spCatFilter) return false;
      const warehouseKey = sp.warehouseId ? `id:${sp.warehouseId.trim()}` : `name:${sp.warehouseLocation?.trim() || ''}`;
      if (spWarehouseFilter !== 'ALL' && warehouseKey !== spWarehouseFilter) return false;
      if (onlyLowStock && sp.stock > (sp.minStock ?? 0)) return false;
      if (!q) return true;
      return (
        norm(sp.nisiraCode).includes(q) ||
        norm(sp.name).includes(q) ||
        norm(sp.category).includes(q) ||
        norm(sp.subcategory).includes(q) ||
        norm(sp.brand).includes(q) ||
        norm(sp.warehouseId).includes(q) ||
        norm(sp.storageLocation).includes(q) ||
        norm(sp.warehouseLocation).includes(q)
      );
    });
  }, [spareParts, spSearch, spCatFilter, spWarehouseFilter, onlyLowStock]);
  const spPageCount = Math.max(1, Math.ceil(filteredSpares.length / 100));
  const visibleSpPage = Math.min(spPage, spPageCount);
  const pagedSpares = filteredSpares.slice((visibleSpPage - 1) * 100, visibleSpPage * 100);

  // Equipment CRUD
  const handleAddEquipmentCategory = () => {
    const label = newCategoryName.trim().replace(/\s+/g, ' ');
    const key = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!key) {
      setCategoryError('Escribe un nombre para la categoría.');
      return;
    }
    const existing = categoryList.find((category) =>
      category.key === key || norm(category.label) === norm(label)
    );
    if (existing) {
      setEqForm((previous) => ({ ...previous, category: existing.key }));
    } else {
      onSaveEquipmentCategories([...equipmentCategories, { key, label }]);
      setEqForm((previous) => ({ ...previous, category: key }));
    }
    setNewCategoryName('');
    setCategoryError('');
    setAddingCategory(false);
  };

  const openNewEquipment = () => {
    setEditingEqId(null);
    setAddingCategory(false);
    setNewCategoryName('');
    setCategoryError('');
    setEqForm({
      ...emptyEqForm,
      code: `EQ-${String(equipment.length + 1).padStart(3, '0')}`,
      line: lines[0] || 'PLANTA',
    });
    setShowEqForm(true);
  };

  const openEditEquipment = (eq: EquipmentItem) => {
    setEditingEqId(eq.id);
    setAddingCategory(false);
    setNewCategoryName('');
    setCategoryError('');
    setEqForm({
      code: eq.code || '',
      nisiraCode: eq.nisiraCode || '',
      name: eq.name || '',
      category: eq.category || inferCategory(eq.name),
      subcategory: eq.subcategory || '',
      line: eq.line || lines[0] || 'PLANTA',
      zone: eq.zone || '',
      location: eq.location || '',
      brand: eq.brand || '',
      model: eq.model || '',
      serialNumber: eq.serialNumber || '',
      powerHp: eq.powerHp || '',
      quantity: String(eq.quantity ?? (eq.techSheetNotes?.match(/Cantidad:\s*(\d+)/i)?.[1] || '1')),
      installedPowerKw: eq.installedPowerKw !== undefined ? String(eq.installedPowerKw) : '',
      demandFactor: eq.demandFactor !== undefined ? String(eq.demandFactor) : '',
      simultaneityFactor: eq.simultaneityFactor !== undefined ? String(eq.simultaneityFactor) : '',
      maxDemandKw: eq.maxDemandKw !== undefined ? String(eq.maxDemandKw) : '',
      voltage: eq.voltage || '',
      amperage: eq.amperage || '',
      rpm: eq.rpm || '',
      year: eq.year || '',
      criticality: eq.criticality || 'MEDIA',
      techSheetNotes: eq.techSheetNotes || '',
      techSheetUrl: eq.techSheetUrl || '',
      photoDataUrl: eq.photoDataUrl || '',
    });
    setShowEqForm(true);
  };

  const handleSaveEqForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eqForm.name.trim()) return;
    const itemData: Omit<EquipmentItem, 'id' | 'active'> = {
      code: (eqForm.code.trim() || `EQ-${equipment.length + 1}`).toUpperCase(),
      nisiraCode: eqForm.nisiraCode.trim().toUpperCase() || undefined,
      name: eqForm.name.trim().toUpperCase(),
      category: eqForm.category,
      subcategory: eqForm.subcategory.trim().toUpperCase() || undefined,
      line: eqForm.line,
      zone: eqForm.zone.trim().toUpperCase() || eqForm.line,
      location: eqForm.location.trim() || undefined,
      brand: eqForm.brand.trim() || undefined,
      model: eqForm.model.trim() || undefined,
      serialNumber: eqForm.serialNumber.trim() || undefined,
      powerHp: eqForm.powerHp.trim() || undefined,
      quantity: eqForm.quantity.trim() ? Math.max(1, Math.round(Number(eqForm.quantity) || 1)) : 1,
      installedPowerKw: eqForm.installedPowerKw.trim() ? Math.max(0, Number(eqForm.installedPowerKw) || 0) : undefined,
      demandFactor: eqForm.demandFactor.trim() ? Math.max(0, Number(eqForm.demandFactor) || 0) : undefined,
      simultaneityFactor: eqForm.simultaneityFactor.trim() ? Math.max(0, Number(eqForm.simultaneityFactor) || 0) : undefined,
      maxDemandKw: eqForm.maxDemandKw.trim() ? Math.max(0, Number(eqForm.maxDemandKw) || 0) : undefined,
      voltage: eqForm.voltage.trim() || undefined,
      amperage: eqForm.amperage.trim() || undefined,
      rpm: eqForm.rpm.trim() || undefined,
      year: eqForm.year.trim() || undefined,
      criticality: eqForm.criticality,
      techSheetNotes: eqForm.techSheetNotes.trim() || undefined,
      techSheetUrl: eqForm.techSheetUrl.trim() || undefined,
      photoDataUrl: eqForm.photoDataUrl || undefined,
    };

    if (editingEqId) {
      onSaveEquipment(equipment.map((x) => (x.id === editingEqId ? { ...x, ...itemData } : x)));
    } else {
      onSaveEquipment([{ id: `eq-${Date.now()}`, active: true, ...itemData }, ...equipment]);
    }
    setShowEqForm(false);
    setEditingEqId(null);
  };

  // Spare parts CRUD
  const openNewSpare = () => {
    setEditingSpId(null);
    setSpForm({
      ...emptySpForm,
      nisiraCode: `REP-${String(spareParts.length + 1).padStart(4, '0')}`,
    });
    setShowSpForm(true);
  };

  const openEditSpare = (sp: SparePartItem) => {
    setEditingSpId(sp.id);
    setSpForm({
      nisiraCode: sp.nisiraCode || '',
      name: sp.name || '',
      category: sp.category || 'REPUESTOS',
      subcategory: sp.subcategory || '',
      unit: sp.unit || 'UND',
      stock: String(sp.stock ?? 0),
      minStock: String(sp.minStock ?? 0),
      warehouseLocation: sp.warehouseLocation || '',
      warehouseId: sp.warehouseId || '',
      storageLocation: sp.storageLocation || '',
      unitCost: sp.unitCost !== undefined ? String(sp.unitCost) : '',
      brand: sp.brand || '',
    });
    setShowSpForm(true);
  };

  const handleSaveSpForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!spForm.name.trim()) return;
    const data: Omit<SparePartItem, 'id' | 'active'> = {
      nisiraCode: (spForm.nisiraCode.trim() || `REP-${spareParts.length + 1}`).toUpperCase(),
      name: spForm.name.trim().toUpperCase(),
      category: spForm.category.trim().toUpperCase() || 'REPUESTOS',
      subcategory: spForm.subcategory.trim().toUpperCase() || undefined,
      unit: spForm.unit.trim().toUpperCase() || 'UND',
      stock: Math.max(0, Number(spForm.stock) || 0),
      minStock: Math.max(0, Number(spForm.minStock) || 0),
      warehouseLocation: spForm.warehouseLocation.trim().toUpperCase() || undefined,
      warehouseId: spForm.warehouseId.trim().toUpperCase() || undefined,
      storageLocation: spForm.storageLocation.trim().toUpperCase() || undefined,
      unitCost: spForm.unitCost !== '' ? Math.max(0, Number(spForm.unitCost) || 0) : undefined,
      brand: spForm.brand.trim().toUpperCase() || undefined,
      updatedAt: new Date().toISOString(),
    };
    if (editingSpId) {
      onSaveSpareParts(spareParts.map((x) => (x.id === editingSpId ? { ...x, ...data } : x)));
    } else {
      onSaveSpareParts([{ id: `sp-${Date.now()}`, active: true, ...data }, ...spareParts]);
    }
    setShowSpForm(false);
    setEditingSpId(null);
  };

  // Excel Template & Export for Equipment
  const downloadEquipmentTemplate = () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Equipos_NISIRA');
    ws.addRow([
      'CODIGO',
      'COD_NISIRA',
      'EQUIPO',
      'CATEGORIA',
      'LINEA',
      'UBICACION',
      'MARCA',
      'MODELO',
      'SERIE',
      'POTENCIA',
      'VOLTAJE',
      'AMPERAJE',
      'CRITICIDAD',
      'FICHA_TECNICA',
      'SUBCATEGORIA',
    ]);
    ws.addRow([
      'EVAP-TASTE-01',
      'ACT-00125',
      'EVAPORADOR TASTE #1',
      'EVAPORADOR',
      'PULPAS',
      'ZONA DE EVAPORACIÓN',
      'JBT',
      'TASTE 25000',
      'SN-2021-8842',
      '75 HP',
      '440V',
      '96A',
      'ALTA',
      '4 efectos, limpieza CIP cada 24h',
      '',
    ]);
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c) => { c.width = 20; });
    downloadWorkbook(wb, 'Plantilla_Maestro_Equipos_NISIRA.xlsx');
  };

  const exportEquipmentExcel = () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Maestro_Equipos');
    ws.addRow([
      'CODIGO', 'COD_NISIRA', 'EQUIPO', 'CATEGORIA', 'LINEA', 'UBICACION',
      'MARCA', 'MODELO', 'SERIE', 'POTENCIA', 'VOLTAJE', 'AMPERAJE', 'RPM', 'AÑO', 'CRITICIDAD', 'FICHA_TECNICA', 'SUBCATEGORIA',
    ]);
    equipment.forEach((eq) => {
      ws.addRow([
        eq.code,
        eq.nisiraCode || '',
        eq.name,
        categoryLabelMap[eq.category || inferCategory(eq.name)] || '',
        eq.line,
        eq.location || eq.zone || '',
        eq.brand || '',
        eq.model || '',
        eq.serialNumber || '',
        eq.powerHp || '',
        eq.voltage || '',
        eq.amperage || '',
        eq.rpm || '',
        eq.year || '',
        eq.criticality,
        eq.techSheetNotes || '',
        eq.subcategory || '',
      ]);
    });
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c) => { c.width = 18; });
    downloadWorkbook(wb, `Maestro_Equipos_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImportEquipmentExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets[0];
      if (!ws) throw new Error('Hoja vacía');

      // Find header row (first row with >= 2 non-empty cells)
      let headerRowIdx = 1;
      for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
        const vals = (ws.getRow(r).values as any[]).filter((v) => cellStr(v)).map((v) => norm(cellStr(v)));
        if (vals.some((v) => v.includes('equipo') || v.includes('descrip') || v.includes('nombre') || v.includes('codigo'))) {
          headerRowIdx = r;
          break;
        }
      }

      const headerRow = ws.getRow(headerRowIdx);
      const colIdx = (patterns: string[]): number => {
        for (let c = 1; c <= headerRow.cellCount; c++) {
          const h = norm(cellStr(headerRow.getCell(c).value));
          if (patterns.some((p) => h.includes(p))) return c;
        }
        return -1;
      };

      const cItem = colIdx(['item', 'nro', 'n°']);
      const cQty = colIdx(['cantidad', 'cant']);
      const cUnitKw = colIdx(['carga unitaria', 'potencia unitaria', 'unitaria kw']);
      const cTotalKw = colIdx(['potencia instalada', 'total kw']);
      const cFd = colIdx(['f.d', 'factor de demanda', 'f d']);
      const cFs = colIdx(['simultane', 'f.s']);
      const cMd = colIdx(['maxima demanda', 'm.d']);
      const cNameCheck = colIdx(['descrip']);
      const isCuadroCarga = cItem > 0 && cNameCheck > 0 && (cQty > 0 || cUnitKw > 0 || cTotalKw > 0);

      const cellNum = (val: any): number => {
        if (val === null || val === undefined || val === '') return 0;
        if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
        if (typeof val === 'object' && val !== null && 'result' in val) {
          const r = Number(val.result);
          return Number.isFinite(r) ? r : 0;
        }
        const n = Number(String(val).replace(',', '.').replace(/[^\d.-]/g, ''));
        return Number.isFinite(n) ? n : 0;
      };

      if (isCuadroCarga) {
        const nextList = [...equipment];
        const nextLines = [...lines];
        const lineCounters = new Map<string, number>();
        let currentLine = lines[0] || 'PLANTA';
        let currentVoltage = '';
        let addedEq = 0;
        let updatedEq = 0;
        let addedLines = 0;

        const cleanLineLabel = (raw: string) => {
          const s = raw.replace(/\s+/g, ' ').trim().toUpperCase();
          return s.replace(/^LINEA\s+DE\s+/, 'LINEA ').replace(/\(\s*\d+V\s*\)/g, '').replace(/\s+/g, ' ').trim();
        };

        const linePrefix = (ln: string) => {
          const clean = ln.replace(/^LINEA\s+/i, '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
          return (clean.slice(0, 3) || 'EQP').padEnd(3, 'X');
        };

        for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
          const row = ws.getRow(r);
          const colItemVal = cellStr(row.getCell(cItem).value);
          const rawDesc = cellStr(row.getCell(cNameCheck).value).replace(/\s+/g, ' ').trim();
          if (!rawDesc || rawDesc.length < 2) continue;

          const upperDesc = rawDesc.toUpperCase();
          if (upperDesc.startsWith('TOTAL ') || upperDesc.startsWith('SUBTOTAL')) continue;

          const qtyVal = cQty > 0 ? cellStr(row.getCell(cQty).value) : '';

          // Fila de encabezado de línea / sección (sin número de item y sin cantidad)
          const isNumericItem = /^\d+$/.test(colItemVal.trim());
          if (!isNumericItem && !qtyVal) {
            const voltMatch = upperDesc.match(/(\d{3}\s*V)/);
            currentVoltage = voltMatch ? voltMatch[1].replace(/\s+/g, '') : '';
            const normalizedLine = cleanLineLabel(rawDesc);
            const matchedLine = nextLines.find((l) => norm(l) === norm(normalizedLine));
            if (matchedLine) {
              currentLine = matchedLine;
            } else {
              nextLines.push(normalizedLine);
              currentLine = normalizedLine;
              addedLines++;
            }
            continue;
          }

          if (!isNumericItem) continue;

          const qty = Math.max(1, Math.round(cellNum(cQty > 0 ? row.getCell(cQty).value : 1)) || 1);
          const unitKwVal = cUnitKw > 0 ? cellNum(row.getCell(cUnitKw).value) : 0;
          const rawInstalled = cTotalKw > 0 ? cellNum(row.getCell(cTotalKw).value) : 0;
          const installedPowerKw = rawInstalled > 0 ? Math.round(rawInstalled * 100) / 100 : (unitKwVal > 0 ? Math.round(qty * unitKwVal * 100) / 100 : undefined);
          const demandFactor = cFd > 0 ? (cellNum(row.getCell(cFd).value) || undefined) : undefined;
          const simultaneityFactor = cFs > 0 ? (cellNum(row.getCell(cFs).value) || undefined) : undefined;
          const rawMd = cMd > 0 ? cellNum(row.getCell(cMd).value) : 0;
          const calcMd =
            rawMd > 0
              ? Math.round(rawMd * 100) / 100
              : installedPowerKw && demandFactor && simultaneityFactor
              ? Math.round(installedPowerKw * demandFactor * simultaneityFactor * 100) / 100
              : undefined;
          const name = upperDesc;
          const isOutOfService = name.includes('FUERA DE SERVICIO');
          const cat = inferCategory(name);
          const criticality: EquipmentItem['criticality'] =
            unitKwVal >= 15 ? 'ALTA' : unitKwVal >= 3 ? 'MEDIA' : 'BAJA';
          const powerHp = unitKwVal > 0 ? `${unitKwVal} kW` : undefined;
          const notesParts: string[] = [];
          if (qty > 1) notesParts.push(`Cantidad: ${qty}`);
          if (installedPowerKw) notesParts.push(`Pot. Inst.: ${installedPowerKw} kW`);
          if (demandFactor !== undefined) notesParts.push(`F.D: ${demandFactor}`);
          if (simultaneityFactor !== undefined) notesParts.push(`F.S: ${simultaneityFactor}`);
          if (calcMd !== undefined) notesParts.push(`M.D: ${calcMd} kW`);
          if (isOutOfService) notesParts.push('FUERA DE SERVICIO');
          const techSheetNotes = notesParts.length > 0 ? notesParts.join(' • ') : undefined;

          const existingIdx = nextList.findIndex(
            (x) => norm(x.name) === norm(name) && norm(x.line) === norm(currentLine)
          );

          if (existingIdx >= 0) {
            nextList[existingIdx] = {
              ...nextList[existingIdx],
              category: cat,
              quantity: qty,
              powerHp: powerHp || nextList[existingIdx].powerHp,
              installedPowerKw: installedPowerKw ?? nextList[existingIdx].installedPowerKw,
              demandFactor: demandFactor ?? nextList[existingIdx].demandFactor,
              simultaneityFactor: simultaneityFactor ?? nextList[existingIdx].simultaneityFactor,
              maxDemandKw: calcMd ?? nextList[existingIdx].maxDemandKw,
              voltage: currentVoltage || nextList[existingIdx].voltage,
              criticality,
              active: !isOutOfService,
              techSheetNotes: techSheetNotes || nextList[existingIdx].techSheetNotes,
            };
            updatedEq++;
          } else {
            const pfx = linePrefix(currentLine);
            const nextNum = (lineCounters.get(pfx) || nextList.filter((e) => e.code.startsWith(`${pfx}-`)).length) + 1;
            lineCounters.set(pfx, nextNum);
            const code = `${pfx}-${String(nextNum).padStart(3, '0')}`;
            nextList.push({
              id: `eq-cc-${Date.now()}-${r}`,
              code,
              name,
              category: cat,
              line: currentLine,
              zone: currentLine,
              quantity: qty,
              powerHp,
              installedPowerKw,
              demandFactor,
              simultaneityFactor,
              maxDemandKw: calcMd,
              voltage: currentVoltage || undefined,
              criticality,
              active: !isOutOfService,
              techSheetNotes,
            });
            addedEq++;
          }
        }

        if (addedLines > 0 && onSaveLines) {
          onSaveLines(nextLines);
        }
        onSaveEquipment(nextList);
        setImportNotice(
          `✓ Cuadro de Carga importado: ${addedLines} línea(s) nueva(s), ${addedEq} equipo(s) agregado(s), ${updatedEq} actualizado(s).`
        );
        e.target.value = '';
        return;
      }

      const cCode = colIdx(['codigo', 'cod_eq', 'cod. interno', 'idactivo']);
      const cNisira = colIdx(['nisira', 'activo', 'consumidor', 'idconsumidor']);
      const cName = colIdx(['equipo', 'descrip', 'nombre', 'maquina']);
      const cCat = colIdx(['categ', 'tipo', 'clase', 'familia']);
      const cSubcategory = colIdx(['subcateg']);
      const cLine = colIdx(['linea', 'area', 'planta', 'seccion']);
      const cLoc = colIdx(['ubicac', 'zona', 'lugar']);
      const cBrand = colIdx(['marca', 'fabricante']);
      const cModel = colIdx(['modelo']);
      const cSerial = colIdx(['serie', 'serial', 'n° serie']);
      const cPower = colIdx(['potenc', 'hp', 'kw']);
      const cVolt = colIdx(['volt', 'tension']);
      const cAmp = colIdx(['amper', 'corriente']);
      const cCrit = colIdx(['critic']);
      const cNotes = colIdx(['ficha', 'especif', 'observ', 'nota']);

      const nextList = [...equipment];
      let added = 0;
      let updated = 0;

      for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const name = (cName > 0 ? cellStr(row.getCell(cName).value) : cellStr(row.getCell(2).value)).toUpperCase();
        if (!name || name.length < 2) continue;

        const rawCode = (cCode > 0 ? cellStr(row.getCell(cCode).value) : '').toUpperCase();
        const rawNisira = (cNisira > 0 ? cellStr(row.getCell(cNisira).value) : '').toUpperCase();
        const code = rawCode || rawNisira || `EQ-${String(nextList.length + 1).padStart(3, '0')}`;
        const rawCat = cCat > 0 ? cellStr(row.getCell(cCat).value) : '';
        const cat = categoryList.find((category) =>
          norm(category.key) === norm(rawCat) || norm(category.label) === norm(rawCat)
        )?.key || inferCategory(`${rawCat} ${name}`);
        const rawLine = (cLine > 0 ? cellStr(row.getCell(cLine).value) : '').toUpperCase();
        const line = lines.find((l) => norm(l) === norm(rawLine)) || rawLine || lines[0] || 'PLANTA';
        const loc = cLoc > 0 ? cellStr(row.getCell(cLoc).value) : '';
        const rawCrit = (cCrit > 0 ? cellStr(row.getCell(cCrit).value) : '').toUpperCase();
        const criticality: EquipmentItem['criticality'] = rawCrit.includes('BAJ')
          ? 'BAJA'
          : rawCrit.includes('MED')
          ? 'MEDIA'
          : 'ALTA';

        const existingIdx = nextList.findIndex(
          (x) =>
            (rawNisira && norm(x.nisiraCode) === norm(rawNisira)) ||
            (rawCode && norm(x.code) === norm(rawCode)) ||
            norm(x.name) === norm(name)
        );

        const parsed: Omit<EquipmentItem, 'id' | 'active'> = {
          code,
          nisiraCode: rawNisira || undefined,
          name,
          category: cat,
          subcategory: (cSubcategory > 0 ? cellStr(row.getCell(cSubcategory).value) : '').toUpperCase() || undefined,
          line,
          zone: loc.toUpperCase() || line,
          location: loc || undefined,
          brand: (cBrand > 0 ? cellStr(row.getCell(cBrand).value) : '') || undefined,
          model: (cModel > 0 ? cellStr(row.getCell(cModel).value) : '') || undefined,
          serialNumber: (cSerial > 0 ? cellStr(row.getCell(cSerial).value) : '') || undefined,
          powerHp: (cPower > 0 ? cellStr(row.getCell(cPower).value) : '') || undefined,
          voltage: (cVolt > 0 ? cellStr(row.getCell(cVolt).value) : '') || undefined,
          amperage: (cAmp > 0 ? cellStr(row.getCell(cAmp).value) : '') || undefined,
          criticality,
          techSheetNotes: (cNotes > 0 ? cellStr(row.getCell(cNotes).value) : '') || undefined,
        };

        if (existingIdx >= 0) {
          nextList[existingIdx] = {
            ...nextList[existingIdx],
            ...parsed,
            subcategory: parsed.subcategory ?? nextList[existingIdx].subcategory,
          };
          updated++;
        } else {
          nextList.push({ id: `eq-imp-${Date.now()}-${r}`, active: true, ...parsed });
          added++;
        }
      }

      onSaveEquipment(nextList);
      setImportNotice(`Importación de Equipos completada: ${added} nuevos, ${updated} actualizados.`);
    } catch (err: any) {
      setImportNotice(`Error al importar Excel: ${err?.message || 'Archivo no válido'}`);
    }
    e.target.value = '';
  };

  // Excel Template, Export & Import for Spare Parts (NISIRA)
  const downloadSparesTemplate = () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Repuestos_NISIRA');
    ws.addRow(['COD_NISIRA', 'DESCRIPCION', 'CATEGORIA', 'SUBCATEGORIA', 'MARCA', 'UNIDAD', 'STOCK', 'STOCK_MIN', 'IDALMACEN', 'ALMACEN', 'UBICACION', 'COSTO_UNIT']);
    ws.addRow(['10045012', 'RODAMIENTO RIGIDO DE BOLAS 6308-2RS', 'RODAMIENTOS', '', 'SKF', 'UND', 12, 4, '010', 'ALMACEN REPUESTOS', 'ESTANTE A-03', 48.5]);
    ws.addRow(['10048920', 'SELLO MECANICO 35MM VITON/SIC', 'SELLOS', '', 'JOHN CRANE', 'UND', 3, 2, '010', 'ALMACEN REPUESTOS', 'ESTANTE B-01', 210.0]);
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c) => { c.width = 20; });
    downloadWorkbook(wb, 'Plantilla_Repuestos_NISIRA.xlsx');
  };

  const exportSparesExcel = () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Repuestos_NISIRA');
    ws.addRow(['COD_NISIRA', 'DESCRIPCION', 'CATEGORIA', 'SUBCATEGORIA', 'MARCA', 'UNIDAD', 'STOCK', 'STOCK_MIN', 'IDALMACEN', 'ALMACEN', 'UBICACION', 'COSTO_UNIT']);
    spareParts.forEach((sp) => {
      ws.addRow([
        sp.nisiraCode,
        sp.name,
        sp.category || '',
        sp.subcategory || '',
        sp.brand || '',
        sp.unit,
        sp.stock,
        sp.minStock ?? 0,
        sp.warehouseId || '',
        sp.warehouseLocation || '',
        sp.storageLocation || '',
        sp.unitCost ?? '',
      ]);
    });
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c) => { c.width = 18; });
    downloadWorkbook(wb, `Repuestos_Almacen_NISIRA_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImportSparesExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets[0];
      if (!ws) throw new Error('Hoja vacía');

      const result = parseSparesWorksheet(ws, spareParts);
      onSaveSpareParts(result.items);
      setImportNotice(`Importación NISIRA completada: ${result.added} nuevos, ${result.updated} actualizados, ${result.warehouses} almacenes, ${result.skipped} filas omitidas.`);
    } catch (err: any) {
      setImportNotice(`Error al importar Excel: ${err?.message || 'Archivo no válido'}`);
    }
    e.target.value = '';
  };

  const detailEq = detailEqId ? equipment.find((e) => e.id === detailEqId) || null : null;
  const detailStats = detailEq ? eqStatsMap.get(detailEq.id) : null;

  const lowStockCount = spareParts.filter((s) => s.stock <= (s.minStock ?? 0)).length;
  const pendingReqCount = materialRequests.filter((r) => r.status === 'PENDIENTE' || r.status === 'EN_COMPRA').length;

  // Unified Spare Parts Consumption History (deduplicating activities linked to a PH-R-505)
  const consumptionHistory = useMemo(() => {
    interface ConsumptionRow {
      id: string;
      date: string;
      sourceType: 'OT' | 'ACTIVIDAD';
      sourceLabel: string;
      line: string;
      equipmentName: string;
      nisiraCode: string;
      partName: string;
      quantity: number;
      unit: string;
      unitCost: number;
      totalCost: number;
      recordedBy: string;
    }
    const rows: ConsumptionRow[] = [];
    const lookupCatalogCost = (p: SparePartUsage): number => {
      if (typeof p.unitCost === 'number' && p.unitCost > 0) return p.unitCost;
      const hit = p.sparePartId
        ? spareParts.find((s) => s.id === p.sparePartId)
        : (() => {
            const matches = spareParts.filter((s) => p.nisiraCode && norm(s.nisiraCode) === norm(p.nisiraCode));
            return matches.length === 1 ? matches[0] : undefined;
          })();
      return hit?.unitCost || 0;
    };

    const linked505Ids = new Set<string>();
    activities.forEach((a) => {
      if (a.linked505Id) linked505Ids.add(a.linked505Id);
      const parts = Array.isArray(a.usedParts) ? a.usedParts : [];
      parts.forEach((p, idx) => {
        if (!p.name?.trim() || !p.quantity) return;
        const unitCost = lookupCatalogCost(p);
        rows.push({
          id: `act-${a.id}-${idx}`,
          date: p.date || a.endDate || a.startDate || '',
          sourceType: 'ACTIVIDAD',
          sourceLabel: a.activity,
          line: a.line || '',
          equipmentName: a.equipmentName || a.line || 'SIN EQUIPO',
          nisiraCode: p.nisiraCode || '-',
          partName: p.name,
          quantity: p.quantity,
          unit: p.unit || 'UND',
          unitCost,
          totalCost: Math.round(p.quantity * unitCost * 100) / 100,
          recordedBy: p.recordedBy || a.assignedPersonnel.join(', ') || '-',
        });
      });
    });

    forms.forEach((f) => {
      if (f.code !== 'PH-R-505') return;
      // Avoid double counting if already counted via linked activity's usedParts
      const linkedAct = activities.find((a) => a.linked505Id === f.id);
      if (linkedAct && Array.isArray(linkedAct.usedParts) && linkedAct.usedParts.length > 0) return;
      const parts: SparePartUsage[] = Array.isArray(f.payload?.repuestos) ? f.payload.repuestos : [];
      parts.forEach((p, idx) => {
        if (!p.name?.trim() || !p.quantity) return;
        const unitCost = lookupCatalogCost(p);
        rows.push({
          id: `ot-${f.id}-${idx}`,
          date: p.date || f.date || '',
          sourceType: 'OT',
          sourceLabel: `${f.correlative} • ${f.title}`,
          line: f.line || f.payload?.linea || '',
          equipmentName: f.equipment || f.line || 'SIN EQUIPO',
          nisiraCode: p.nisiraCode || '-',
          partName: p.name,
          quantity: p.quantity,
          unit: p.unit || 'UND',
          unitCost,
          totalCost: Math.round(p.quantity * unitCost * 100) / 100,
          recordedBy: p.recordedBy || f.createdByName || '-',
        });
      });
    });

    return rows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [activities, forms, spareParts]);

  const costByEquipment = useMemo(() => {
    const groups = new Map<string, { equipmentName: string; line: string; events: number; totalQty: number; totalCost: number }>();
    consumptionHistory.forEach((r) => {
      const key = norm(r.equipmentName) || 'sin equipo';
      const cur = groups.get(key) || {
        equipmentName: r.equipmentName,
        line: r.line,
        events: 0,
        totalQty: 0,
        totalCost: 0,
      };
      cur.events += 1;
      cur.totalQty = Math.round((cur.totalQty + r.quantity) * 100) / 100;
      cur.totalCost = Math.round((cur.totalCost + r.totalCost) * 100) / 100;
      groups.set(key, cur);
    });
    return Array.from(groups.values()).sort((a, b) => b.totalCost - a.totalCost || b.events - a.events);
  }, [consumptionHistory]);

  const filteredHistory = useMemo(() => {
    const q = norm(histSearch);
    if (!q) return consumptionHistory;
    return consumptionHistory.filter(
      (r) =>
        norm(r.equipmentName).includes(q) ||
        norm(r.partName).includes(q) ||
        norm(r.nisiraCode).includes(q) ||
        norm(r.sourceLabel).includes(q) ||
        norm(r.recordedBy).includes(q)
    );
  }, [consumptionHistory, histSearch]);

  const filteredRequests = useMemo(() => {
    return materialRequests.filter((r) => reqStatusFilter === 'ALL' || r.status === reqStatusFilter);
  }, [materialRequests, reqStatusFilter]);

  const handleSaveMaterialReqForm = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = reqForm.items.filter((it) => it.name.trim() && it.quantity > 0);
    if (validItems.length === 0) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const newReq: MaterialRequest = {
      id: `sol-${Date.now()}`,
      code: `SOL-${new Date().getFullYear()}-${String(materialRequests.length + 1).padStart(4, '0')}`,
      date: todayIso,
      requestedBy: currentUser.fullName,
      line: reqForm.line,
      equipmentName: reqForm.equipmentName.trim() || undefined,
      priority: reqForm.priority,
      status: 'PENDIENTE',
      items: validItems,
      notes: reqForm.notes.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };
    onSaveMaterialRequests([newReq, ...materialRequests]);
    setShowReqForm(false);
    setReqForm({ line: lines[0] || 'PLANTA', equipmentName: '', priority: 'MEDIA', notes: '', items: [] });
  };

  const exportHistoryExcel = () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Historial_Consumo');
    ws.addRow(['FECHA', 'ORIGEN', 'ACTIVIDAD / OT', 'LINEA', 'EQUIPO', 'COD_NISIRA', 'REPUESTO', 'CANTIDAD', 'UNIDAD', 'COSTO_UNIT', 'COSTO_TOTAL', 'RESPONSABLE']);
    consumptionHistory.forEach((r) => {
      ws.addRow([r.date, r.sourceType, r.sourceLabel, r.line, r.equipmentName, r.nisiraCode, r.partName, r.quantity, r.unit, r.unitCost, r.totalCost, r.recordedBy]);
    });
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c) => { c.width = 18; });
    downloadWorkbook(wb, `Historial_Consumo_Repuestos_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const detailEqPartsCost = useMemo(() => {
    if (!detailEq) return 0;
    return consumptionHistory
      .filter((r) => matchesEquipment(detailEq, r.equipmentName, r.line))
      .reduce((s, r) => s + r.totalCost, 0);
  }, [detailEq, consumptionHistory]);

  return (
    <div className="space-y-4">
      {/* Header & Tabs */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">
            {section === 'materials'
              ? 'Materiales y Repuestos (NISIRA)'
              : 'Líneas y Equipos de Planta'}
          </h2>
          <p className="text-xs text-slate-500">
            {section === 'materials'
              ? 'Catálogo de repuestos importable desde Excel NISIRA, solicitudes de almacén e historial de consumo y costos.'
              : 'Administra las líneas de producción (Línea Pulpas/Concentrados 1, Línea Naranja 1, etc.), equipos, ficha técnica e historial automático.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {section === 'equipment' ? (
            <>
              <button
                type="button"
                onClick={() => { setTab('equipment'); setImportNotice(''); }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  tab === 'equipment'
                    ? 'bg-agromar-700 text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Cpu className="h-4 w-4" /> Equipos ({equipment.length})
              </button>
              <button
                type="button"
                onClick={() => { setTab('lines'); setImportNotice(''); }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  tab === 'lines'
                    ? 'bg-agromar-700 text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Layers className="h-4 w-4" /> Líneas ({lines.length})
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => { setTab('spares'); setImportNotice(''); }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  tab === 'spares'
                    ? 'bg-agromar-700 text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Package className="h-4 w-4" /> Repuestos ({spareParts.length})
                {lowStockCount > 0 && (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-900">
                    {lowStockCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => { setTab('requests'); setImportNotice(''); }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  tab === 'requests'
                    ? 'bg-agromar-700 text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ClipboardCheck className="h-4 w-4" /> Solicitudes ({materialRequests.length})
                {pendingReqCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                    {pendingReqCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => { setTab('history'); setImportNotice(''); }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  tab === 'history'
                    ? 'bg-agromar-700 text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <DollarSign className="h-4 w-4" /> Consumo y Costos ({consumptionHistory.length})
              </button>
            </>
          )}
        </div>
      </div>

      {importNotice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
          <span>{importNotice}</span>
          <button type="button" onClick={() => setImportNotice('')} className="text-emerald-700 hover:text-emerald-950">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ===================== TAB 0: LÍNEAS DE PLANTA ===================== */}
      {tab === 'lines' && (
        <div className="space-y-4">
          {isSup && onSaveLines && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLineError('');
                const clean = newLineName.trim().toUpperCase();
                if (!clean) return;
                if (lines.some((l) => l.trim().toUpperCase() === clean)) {
                  setLineError(`La línea "${clean}" ya existe.`);
                  return;
                }
                onSaveLines([...lines, clean]);
                setNewLineName('');
                setImportNotice(`✓ Línea "${clean}" agregada.`);
                setTimeout(() => setImportNotice(''), 4000);
              }}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input
                value={newLineName}
                onChange={(e) => {
                  setLineError('');
                  setNewLineName(e.target.value);
                }}
                placeholder="Nombre de la nueva línea (ej: MARACUYA2, MANGO, CALDEROS...)"
                className="min-w-[260px] flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold uppercase"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-agromar-700 px-4 py-2 text-xs font-bold text-white hover:bg-agromar-800"
              >
                <Plus className="h-4 w-4" /> Agregar Línea
              </button>
              {lineError && <p className="w-full text-xs font-bold text-rose-600">{lineError}</p>}
            </form>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">#</th>
                  <th className="px-4 py-3 font-bold">Línea / Área</th>
                  <th className="px-4 py-3 font-bold">Equipos Asociados</th>
                  <th className="px-4 py-3 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((lineName, idx) => {
                  const eqCount = equipment.filter(
                    (eq) => (eq.line || '').trim().toUpperCase() === lineName.trim().toUpperCase()
                  ).length;
                  const isEditing = editingLine === lineName;
                  return (
                    <tr key={lineName} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-slate-400 font-semibold">{idx + 1}</td>
                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              value={editLineValue}
                              onChange={(e) => setEditLineValue(e.target.value)}
                              className="rounded-lg border border-agromar-400 px-2.5 py-1 text-xs font-bold uppercase"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const clean = editLineValue.trim().toUpperCase();
                                if (!clean) return;
                                if (onRenameLine) onRenameLine(lineName, clean);
                                else if (onSaveLines) {
                                  onSaveLines(lines.map((l) => (l === lineName ? clean : l)));
                                }
                                setEditingLine(null);
                                setImportNotice(`✓ Línea "${lineName}" actualizada a "${clean}" en todo el sistema.`);
                                setTimeout(() => setImportNotice(''), 5000);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3.5 w-3.5" /> Guardar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingLine(null)}
                              className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <span className="font-extrabold text-rose-700">{lineName}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEqLineFilter(lineName);
                            setTab('equipment');
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-agromar-50 px-2.5 py-0.5 text-[11px] font-bold text-agromar-800 hover:bg-agromar-100"
                        >
                          <Cpu className="h-3 w-3" /> {eqCount} equipo(s) →
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {isSup && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLine(lineName);
                                setEditLineValue(lineName);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-agromar-700"
                              title="Editar / Renombrar línea en todo el sistema"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {onSaveLines && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (!window.confirm(`¿Eliminar la línea "${lineName}" del catálogo?`)) return;
                                  onSaveLines(lines.filter((l) => l !== lineName));
                                }}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                title="Eliminar línea"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== TAB 1: MAESTRO DE EQUIPOS ===================== */}
      {tab === 'equipment' && (
        <div className="space-y-4">
          {/* Action & Filter Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={eqSearch}
                  onChange={(e) => setEqSearch(e.target.value)}
                  placeholder="Buscar por código, NISIRA, nombre, marca, modelo o serie..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {isSup && (
                  <>
                    <button
                      type="button"
                      onClick={openNewEquipment}
                      className="inline-flex items-center gap-1 rounded-xl bg-agromar-700 px-3 py-2 text-xs font-bold text-white hover:bg-agromar-800"
                    >
                      <Plus className="h-4 w-4" /> Nuevo Equipo
                    </button>
                    <button
                      type="button"
                      onClick={() => eqFileRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-xl border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100"
                      title="Importa Excel NISIRA o Cuadro de Carga por líneas"
                    >
                      <Upload className="h-3.5 w-3.5" /> Importar Excel
                    </button>
                    <input
                      ref={eqFileRef}
                      type="file"
                      accept=".xlsx,.xls"
                      className="hidden"
                      onChange={handleImportEquipmentExcel}
                    />
                    <button
                      type="button"
                      onClick={downloadEquipmentTemplate}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      title="Descargar plantilla Excel para llenar o adaptar reporte NISIRA"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" /> Plantilla
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={exportEquipmentExcel}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <Download className="h-3.5 w-3.5" /> Exportar
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <FilterSelect
                value={eqCatFilter}
                onChange={(e) => setEqCatFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="ALL">Todas las categorías</option>
                {categoryList.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </FilterSelect>
              <FilterSelect
                value={eqLineFilter}
                onChange={(e) => setEqLineFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="ALL">Todas las líneas</option>
                {lines.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </FilterSelect>
              <FilterSelect
                value={eqCritFilter}
                onChange={(e) => setEqCritFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="ALL">Todas las criticidades</option>
                <option value="ALTA">Criticidad ALTA</option>
                <option value="MEDIA">Criticidad MEDIA</option>
                <option value="BAJA">Criticidad BAJA</option>
              </FilterSelect>
              <span className="ml-auto self-center text-xs font-bold text-slate-500">
                Mostrando {filteredEquipment.length} de {equipment.length} equipos
              </span>
            </div>
          </div>

          {/* Equipment Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="px-3 py-3">Código / NISIRA</th>
                    <th className="px-3 py-3">Equipo / Categoría</th>
                    <th className="px-3 py-3">Ubicación (Línea / Zona)</th>
                    <th className="px-3 py-3 text-center">Cant.</th>
                    <th className="px-3 py-3">Marca / Modelo / Serie</th>
                    <th className="px-3 py-3">Potencia / Carga (kW)</th>
                    <th className="px-3 py-3 text-center">Criticidad</th>
                    <th className="px-3 py-3 text-center">Historial</th>
                    <th className="px-3 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEquipment.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">
                        No hay equipos que coincidan con los filtros.
                      </td>
                    </tr>
                  ) : (
                    filteredEquipment.map((eq) => {
                      const st = eqStatsMap.get(eq.id);
                      const totalInt = (st?.acts.length || 0) + (st?.ots.length || 0);
                      const catKey = eq.category || inferCategory(eq.name);
                      return (
                        <tr key={eq.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-extrabold text-slate-900">{eq.code}</div>
                            {eq.nisiraCode && (
                              <div className="text-[10px] font-bold text-blue-700">NISIRA: {eq.nisiraCode}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-bold text-slate-900">{eq.name}</div>
                            <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {categoryLabelMap[catKey] || catKey}
                            </span>
                            {eq.subcategory && <div className="text-[10px] text-slate-500">{eq.subcategory}</div>}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-extrabold text-red-700">{eq.line}</div>
                            <div className="text-[11px] text-slate-500">{eq.location || eq.zone || '-'}</div>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            {(() => {
                              const noteQtyMatch = eq.techSheetNotes?.match(/Cantidad:\s*(\d+)/i);
                              const displayQty = eq.quantity ?? (noteQtyMatch ? Number(noteQtyMatch[1]) : 1);
                              return (
                                <span className={`inline-flex min-w-[28px] items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                                  displayQty > 1 ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-600'
                                }`}>
                                  {displayQty}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="px-3 py-2.5 text-[11px] text-slate-700">
                            <div>{[eq.brand, eq.model].filter(Boolean).join(' • ') || '-'}</div>
                            {eq.serialNumber && <div className="font-mono text-[10px] text-slate-400">S/N: {eq.serialNumber}</div>}
                          </td>
                          <td className="px-3 py-2.5 text-[11px] text-slate-600">
                            <div className="font-bold text-slate-800">
                              {[eq.powerHp, eq.voltage, eq.amperage].filter(Boolean).join(' / ') || '-'}
                            </div>
                            {(eq.installedPowerKw !== undefined || eq.maxDemandKw !== undefined || eq.demandFactor !== undefined) && (
                              <div className="mt-0.5 text-[10px] text-slate-500">
                                {[
                                  eq.installedPowerKw !== undefined ? `Inst: ${eq.installedPowerKw} kW` : '',
                                  eq.demandFactor !== undefined ? `FD: ${eq.demandFactor}` : '',
                                  eq.simultaneityFactor !== undefined ? `FS: ${eq.simultaneityFactor}` : '',
                                  eq.maxDemandKw !== undefined ? `MD: ${eq.maxDemandKw} kW` : '',
                                ].filter(Boolean).join(' • ')}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                eq.criticality === 'ALTA'
                                  ? 'bg-red-100 text-red-800'
                                  : eq.criticality === 'MEDIA'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {eq.criticality}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => setDetailEqId(eq.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-agromar-300 bg-agromar-50 px-2.5 py-1 text-[11px] font-extrabold text-agromar-800 hover:bg-agromar-100"
                            >
                              <Eye className="h-3.5 w-3.5" /> Hoja ({totalInt})
                            </button>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              {isSup && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditEquipment(eq)}
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                                    title="Editar equipo"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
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
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 2: REPUESTOS Y MATERIALES (NISIRA) ===================== */}
      {tab === 'spares' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={spSearch}
                  onChange={(e) => { setSpSearch(e.target.value); setSpPage(1); }}
                  placeholder="Buscar por código NISIRA, descripción, marca o ubicación..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {isSup && (
                  <>
                    <button
                      type="button"
                      onClick={openNewSpare}
                      className="inline-flex items-center gap-1 rounded-xl bg-agromar-700 px-3 py-2 text-xs font-bold text-white hover:bg-agromar-800"
                    >
                      <Plus className="h-4 w-4" /> Nuevo Repuesto
                    </button>
                    <button
                      type="button"
                      onClick={() => spFileRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-xl border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100"
                      title="Importa Excel NISIRA o Cuadro de Carga por líneas"
                    >
                      <Upload className="h-3.5 w-3.5" /> Importar Excel
                    </button>
                    <input
                      ref={spFileRef}
                      type="file"
                      accept=".xlsx,.xls"
                      className="hidden"
                      onChange={handleImportSparesExcel}
                    />
                    <button
                      type="button"
                      onClick={downloadSparesTemplate}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" /> Plantilla
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={exportSparesExcel}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <Download className="h-3.5 w-3.5" /> Exportar
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect
                value={spCatFilter}
                onChange={(e) => { setSpCatFilter(e.target.value); setSpPage(1); }}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="ALL">Todas las categorías</option>
                {spareCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </FilterSelect>
              <FilterSelect
                value={spWarehouseFilter}
                onChange={(e) => { setSpWarehouseFilter(e.target.value); setSpPage(1); }}
                className="max-w-72 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                <option value="ALL">Todos los almacenes</option>
                {spareWarehouses.map(({ key, label }) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </FilterSelect>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">
                <input
                  type="checkbox"
                  checked={onlyLowStock}
                  onChange={(e) => { setOnlyLowStock(e.target.checked); setSpPage(1); }}
                  className="h-3.5 w-3.5 accent-amber-600"
                />
                Solo stock bajo / agotado ({lowStockCount})
              </label>
              <span className="ml-auto text-xs font-bold text-slate-500">
                Mostrando {filteredSpares.length} de {spareParts.length} ítems
              </span>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="px-3 py-3">Cód. NISIRA</th>
                    <th className="px-3 py-3">Descripción del Repuesto / Material</th>
                    <th className="px-3 py-3">Categoría / Marca</th>
                    <th className="px-3 py-3 text-center">Unidad</th>
                    <th className="px-3 py-3 text-center">Stock</th>
                    <th className="px-3 py-3">Ubicación Almacén</th>
                    <th className="px-3 py-3 text-right">Costo Ref.</th>
                    {isSup && <th className="px-3 py-3 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSpares.length === 0 ? (
                    <tr>
                      <td colSpan={isSup ? 8 : 7} className="px-4 py-8 text-center text-xs text-slate-400">
                        Sin repuestos registrados. Usa <strong>Importar Excel (NISIRA)</strong> o <strong>Nuevo Repuesto</strong> para cargar tu catálogo.
                      </td>
                    </tr>
                  ) : (
                    pagedSpares.map((sp) => {
                      const isZero = sp.stock <= 0;
                      const isLow = !isZero && sp.minStock !== undefined && sp.stock <= sp.minStock;
                      return (
                        <tr key={sp.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-mono font-extrabold text-blue-800">{sp.nisiraCode}</td>
                          <td className="px-3 py-2.5 font-bold text-slate-900">{sp.name}</td>
                          <td className="px-3 py-2.5 text-[11px] text-slate-600">
                            <div>{sp.category || '-'}</div>
                            {sp.subcategory && <div className="text-[10px] text-slate-400">{sp.subcategory}</div>}
                            {sp.brand && <div className="text-[10px] text-slate-400">{sp.brand}</div>}
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-slate-700">{sp.unit}</td>
                          <td className="px-3 py-2.5 text-center">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                                isZero
                                  ? 'bg-red-100 text-red-800'
                                  : isLow
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {(isZero || isLow) && <AlertTriangle className="h-3 w-3" />}
                              {sp.stock}
                            </span>
                            {sp.minStock !== undefined && sp.minStock > 0 && (
                              <div className="text-[9px] text-slate-400">Mín: {sp.minStock}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-[11px] text-slate-600">
                            {sp.warehouseId && <div className="font-bold text-slate-700">{sp.warehouseId}</div>}
                            <div>{sp.warehouseLocation || '-'}</div>
                            {sp.storageLocation && <div className="text-slate-400">Ubicación: {sp.storageLocation}</div>}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-slate-700">
                            {sp.unitCost !== undefined ? `S/ ${sp.unitCost.toFixed(2)}` : '-'}
                          </td>
                          {isSup && (
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditSpare(sp)}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirm(`¿Eliminar el repuesto ${sp.name}?`)) {
                                      onSaveSpareParts(spareParts.filter((x) => x.id !== sp.id));
                                    }
                                  }}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {spPageCount > 1 && (
              <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600">
                <button type="button" disabled={visibleSpPage === 1} onClick={() => setSpPage(visibleSpPage - 1)} className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40">Anterior</button>
                Página {visibleSpPage} de {spPageCount}
                <button type="button" disabled={visibleSpPage === spPageCount} onClick={() => setSpPage(visibleSpPage + 1)} className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40">Siguiente</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== TAB 3: SOLICITUDES DE MATERIALES ===================== */}
      {tab === 'requests' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect
                value={reqStatusFilter}
                onChange={(e) => setReqStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
              >
                <option value="ALL">Todos los estados ({materialRequests.length})</option>
                <option value="PENDIENTE">PENDIENTE</option>
                <option value="APROBADO">APROBADO</option>
                <option value="EN_COMPRA">EN COMPRA</option>
                <option value="ENTREGADO">ENTREGADO</option>
                <option value="RECHAZADO">RECHAZADO</option>
              </FilterSelect>
            </div>
            <button
              type="button"
              onClick={() => setShowReqForm(true)}
              className="inline-flex items-center gap-1 rounded-xl bg-agromar-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-agromar-800"
            >
              <Plus className="h-4 w-4" /> Nueva Solicitud de Material
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="px-3 py-3">Código / Fecha</th>
                    <th className="px-3 py-3">Solicitante / Equipo</th>
                    <th className="px-3 py-3">Materiales Solicitados</th>
                    <th className="px-3 py-3 text-center">Prioridad</th>
                    <th className="px-3 py-3 text-center">Estado</th>
                    {isSup && <th className="px-3 py-3 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRequests.length === 0 ? (
                    <tr>
                      <td colSpan={isSup ? 6 : 5} className="px-4 py-8 text-center text-xs text-slate-400">
                        No hay solicitudes de materiales registradas.
                      </td>
                    </tr>
                  ) : (
                    filteredRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <div className="font-mono font-extrabold text-slate-900">{req.code}</div>
                          <div className="text-[10px] text-slate-500">{req.date}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-slate-900">{req.requestedBy}</div>
                          <div className="text-[11px] text-slate-500">
                            <span className="font-bold text-red-700">{req.line || '-'}</span>
                            {req.equipmentName ? ` • ${req.equipmentName}` : ''}
                          </div>
                          {req.activityTitle && (
                            <div className="text-[10px] italic text-slate-400">Act: {req.activityTitle}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <ul className="space-y-0.5 text-[11px] text-slate-700">
                            {req.items.map((it, i) => (
                              <li key={i}>
                                <strong>{it.quantity} {it.unit}</strong> — {it.name}
                              </li>
                            ))}
                          </ul>
                          {req.notes && <p className="mt-1 text-[10px] text-slate-400">{req.notes}</p>}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              req.priority === 'CRITICA'
                                ? 'bg-red-100 text-red-800'
                                : req.priority === 'ALTA'
                                ? 'bg-amber-100 text-amber-800'
                                : req.priority === 'MEDIA'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {req.priority === 'CRITICA' ? 'CRÍTICA' : req.priority}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {isSup ? (
                            <FilterSelect
                              value={req.status}
                              onChange={(e) => {
                                const nextStatus = e.target.value as MaterialRequestStatus;
                                const updatedReq: MaterialRequest = {
                                  ...req,
                                  status: nextStatus,
                                  approvedBy: currentUser.fullName,
                                  updatedAt: new Date().toISOString(),
                                };
                                onSaveMaterialRequests(
                                  materialRequests.map((x) => (x.id === req.id ? updatedReq : x))
                                );

                                // Si el supervisor cambia el estado a APROBADO, notificar por WhatsApp a todos los asignados a la tarea
                                if (nextStatus === 'APROBADO' && req.status !== 'APROBADO' && whatsappConfig?.provider !== 'manual') {
                                  const linkedAct = req.activityId
                                    ? activities.find((a) => a.id === req.activityId)
                                    : undefined;
                                  const assignedPersonnel =
                                    linkedAct && linkedAct.assignedPersonnel.length > 0
                                      ? linkedAct.assignedPersonnel
                                      : req.requestedBy
                                      ? [req.requestedBy]
                                      : [];

                                  fetch(apiUrl('/api/mtto-whatsapp-cron.php'), {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      action: 'notify_material_approved',
                                      request: updatedReq,
                                      assignedPersonnel,
                                      users,
                                      whatsappConfig,
                                    }),
                                  })
                                    .then((r) => r.json())
                                    .then((data) => {
                                      if (data?.ok) {
                                        const sentNames = Array.isArray(data.details)
                                          ? data.details.filter((d: any) => d.status === 'enviado').map((d: any) => d.user)
                                          : [];
                                        const msgParts: string[] = [];
                                        if (sentNames.length > 0) msgParts.push(`WhatsApp enviado a: ${sentNames.join(', ')}`);
                                        else if (data.sent > 0) msgParts.push(`WhatsApp enviado a ${data.sent} persona(s)`);
                                        if (data.skippedNoPhone > 0) msgParts.push(`${data.skippedNoPhone} sin celular`);
                                        if (Array.isArray(data.errors) && data.errors.length > 0) {
                                          msgParts.push(`Errores: ${data.errors.join('; ')}`);
                                        }
                                        setImportNotice(
                                          `✓ Solicitud ${req.code} aprobada${msgParts.length ? ` — ${msgParts.join(' | ')}` : ''}`
                                        );
                                      } else if (data?.error) {
                                        setImportNotice(`✓ Solicitud ${req.code} aprobada. WhatsApp: ${data.error}`);
                                      }
                                      setTimeout(() => setImportNotice(''), 8000);
                                    })
                                    .catch(() => {
                                      // Silencioso en modo local sin PHP
                                    });
                                }
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-extrabold text-slate-800"
                            >
                              <option value="PENDIENTE">PENDIENTE</option>
                              <option value="APROBADO">APROBADO</option>
                              <option value="EN_COMPRA">EN COMPRA</option>
                              <option value="ENTREGADO">ENTREGADO</option>
                              <option value="RECHAZADO">RECHAZADO</option>
                            </FilterSelect>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-700">
                              {req.status}
                            </span>
                          )}
                        </td>
                        {isSup && (
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`¿Eliminar la solicitud ${req.code}?`)) {
                                  onSaveMaterialRequests(materialRequests.filter((x) => x.id !== req.id));
                                }
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 4: HISTORIAL DE CONSUMO Y COSTOS POR EQUIPO ===================== */}
      {tab === 'history' && (
        <div className="space-y-4">
          {/* Cost per equipment summary */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Costo de Repuestos por Equipo</h3>
                <p className="text-[11px] text-slate-500">
                  Consolidado automático de todos los repuestos consumidos en Actividades y OTs (PH-R-505).
                </p>
              </div>
              <div className="rounded-xl bg-agromar-50 px-3 py-1.5 text-xs font-extrabold text-agromar-800">
                Total Acumulado: S/ {consumptionHistory.reduce((s, r) => s + r.totalCost, 0).toFixed(2)}
              </div>
            </div>
            {costByEquipment.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">
                Aún no hay consumos de repuestos registrados en Actividades u OTs.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {costByEquipment.map((item, i) => (
                  <div key={i} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-xs font-extrabold text-slate-900">{item.equipmentName}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.line || '-'} • {item.events} reg. • {item.totalQty} und.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-black text-emerald-900">
                      S/ {item.totalCost.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Detailed Consumption History Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={histSearch}
                  onChange={(e) => setHistSearch(e.target.value)}
                  placeholder="Filtrar historial por equipo, repuesto, código NISIRA o técnico..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={exportHistoryExcel}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Download className="h-3.5 w-3.5" /> Exportar Historial Excel
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="px-3 py-2.5">Fecha</th>
                    <th className="px-3 py-2.5">Origen (Actividad / OT)</th>
                    <th className="px-3 py-2.5">Equipo</th>
                    <th className="px-3 py-2.5">Repuesto / Cód. NISIRA</th>
                    <th className="px-3 py-2.5 text-center">Cant.</th>
                    <th className="px-3 py-2.5 text-right">Costo Total</th>
                    <th className="px-3 py-2.5">Responsable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                        Sin registros de consumo.
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-3 py-2 text-slate-600">{r.date || '-'}</td>
                        <td className="px-3 py-2">
                          <span className={`mr-1 rounded px-1.5 py-0.5 text-[9px] font-extrabold ${r.sourceType === 'OT' ? 'bg-agromar-100 text-agromar-800' : 'bg-blue-100 text-blue-800'}`}>
                            {r.sourceType}
                          </span>
                          <span className="font-semibold text-slate-800">{r.sourceLabel}</span>
                        </td>
                        <td className="px-3 py-2 font-bold text-slate-800">{r.equipmentName}</td>
                        <td className="px-3 py-2">
                          <div className="font-bold text-slate-900">{r.partName}</div>
                          {r.nisiraCode !== '-' && <div className="font-mono text-[10px] text-blue-700">NISIRA: {r.nisiraCode}</div>}
                        </td>
                        <td className="px-3 py-2 text-center font-extrabold text-slate-900">
                          {r.quantity} {r.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-800">
                          {r.totalCost > 0 ? `S/ ${r.totalCost.toFixed(2)}` : '-'}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">{r.recordedBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL: NUEVA SOLICITUD DE MATERIALES ===================== */}
      {showReqForm && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-3 pt-8 backdrop-blur-xs"
          onClick={() => setShowReqForm(false)}
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">Nueva Solicitud de Materiales</h3>
              <button type="button" onClick={() => setShowReqForm(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMaterialReqForm} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">LÍNEA / ÁREA</label>
                  <FilterSelect
                    value={reqForm.line}
                    onChange={(e) => setReqForm({ ...reqForm, line: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  >
                    {lines.map((l) => <option key={l} value={l}>{l}</option>)}
                  </FilterSelect>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">EQUIPO</label>
                  <input
                    list="req-eq-list"
                    value={reqForm.equipmentName}
                    onChange={(e) => setReqForm({ ...reqForm, equipmentName: e.target.value })}
                    placeholder="Seleccionar o escribir equipo..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <datalist id="req-eq-list">
                    {equipment.map((eq) => <option key={eq.id} value={`${eq.code} - ${eq.name}`} />)}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">PRIORIDAD</label>
                  <FilterSelect
                    value={reqForm.priority}
                    onChange={(e) => setReqForm({ ...reqForm, priority: e.target.value as WorkOrderPriority })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  >
                    <option value="BAJA">BAJA</option>
                    <option value="MEDIA">MEDIA</option>
                    <option value="ALTA">ALTA</option>
                    <option value="CRITICA">CRÍTICA</option>
                  </FilterSelect>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">Ítems solicitados ({reqForm.items.length})</span>
                  <div className="flex flex-wrap gap-1.5">
                    {spareParts.length > 0 && (
                      <SparePartPicker
                        items={spareParts}
                        onSelect={(sel) => {
                          setReqForm((prev) => ({
                            ...prev,
                            items: [...prev.items, { sparePartId: sel.id, nisiraCode: sel.nisiraCode, name: `${sel.nisiraCode} - ${sel.name}`, quantity: 1, unit: sel.unit || 'UND', estimatedCost: sel.unitCost }],
                          }));
                        }}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setReqForm((prev) => ({ ...prev, items: [...prev.items, { name: '', quantity: 1, unit: 'UND' }] }))}
                      className="rounded-lg bg-agromar-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-agromar-800"
                    >
                      + Ítem Manual
                    </button>
                  </div>
                </div>
                {reqForm.items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5">
                    <input
                      value={it.name}
                      onChange={(e) => {
                        const next = [...reqForm.items];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setReqForm({ ...reqForm, items: next });
                      }}
                      placeholder="Descripción del material/repuesto..."
                      className="col-span-7 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={it.quantity}
                      onChange={(e) => {
                        const next = [...reqForm.items];
                        next[idx] = { ...next[idx], quantity: Math.max(0, Number(e.target.value) || 0) };
                        setReqForm({ ...reqForm, items: next });
                      }}
                      className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-xs font-bold"
                    />
                    <UnitOfMeasureInput
                      value={it.unit}
                      spareParts={spareParts}
                      onChange={(unit) => {
                        const next = [...reqForm.items];
                        next[idx] = { ...next[idx], unit };
                        setReqForm({ ...reqForm, items: next });
                      }}
                      className="col-span-2"
                    />
                    <button
                      type="button"
                      onClick={() => setReqForm({ ...reqForm, items: reqForm.items.filter((_, i) => i !== idx) })}
                      className="col-span-1 flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">JUSTIFICACIÓN / OBSERVACIÓN</label>
                <input
                  value={reqForm.notes}
                  onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
                  placeholder="Ej: Falla en rodamiento de bomba de descarga..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button type="button" onClick={() => setShowReqForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">
                  Cancelar
                </button>
                <button type="submit" className="rounded-xl bg-agromar-700 px-5 py-2 text-xs font-bold text-white hover:bg-agromar-800">
                  Enviar Solicitud
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: CREAR / EDITAR EQUIPO ===================== */}
      {showEqForm && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-3 pt-6 backdrop-blur-xs"
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingEqId ? 'Editar Equipo del Maestro' : 'Registrar Nuevo Equipo'}
              </h3>
              <button type="button" onClick={() => setShowEqForm(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEqForm} className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">CÓDIGO INTERNO *</label>
                <input
                  required
                  value={eqForm.code}
                  onChange={(e) => setEqForm({ ...eqForm, code: e.target.value })}
                  placeholder="Ej: EVAP-TASTE-01"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-blue-700">CÓDIGO NISIRA (ACTIVO)</label>
                <input
                  value={eqForm.nisiraCode}
                  onChange={(e) => setEqForm({ ...eqForm, nisiraCode: e.target.value })}
                  placeholder="Ej: ACT-00125"
                  className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 font-mono text-xs uppercase"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-600">CATEGORÍA</label>
                  {isSup && (
                    <button
                      type="button"
                      onClick={() => { setAddingCategory((previous) => !previous); setCategoryError(''); }}
                      className="text-[11px] font-bold text-agromar-700 hover:underline"
                    >
                      + Agregar categoría
                    </button>
                  )}
                </div>
                <SearchableSelect
                  options={categoryOptions}
                  value={eqForm.category}
                  onChange={(category) => setEqForm((previous) => ({ ...previous, category: category as EquipmentCategory }))}
                  placeholder="Elegir categoría"
                  searchPlaceholder="Buscar categoría..."
                  ariaLabel="Categoría del equipo"
                />
                {addingCategory && (
                  <div className="mt-2 flex gap-1.5">
                    <input
                      autoFocus
                      value={newCategoryName}
                      maxLength={70}
                      onChange={(event) => { setNewCategoryName(event.target.value); setCategoryError(''); }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') { event.preventDefault(); handleAddEquipmentCategory(); }
                        if (event.key === 'Escape') setAddingCategory(false);
                      }}
                      placeholder="Nueva categoría"
                      aria-label="Nombre de la nueva categoría"
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    />
                    <button type="button" onClick={handleAddEquipmentCategory} className="rounded-lg bg-agromar-700 px-2.5 py-1.5 text-xs font-bold text-white">
                      Guardar
                    </button>
                  </div>
                )}
                {categoryError && <p className="mt-1 text-[11px] text-rose-700">{categoryError}</p>}
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-bold text-slate-600">NOMBRE DEL EQUIPO *</label>
                <input
                  required
                  value={eqForm.name}
                  onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })}
                  placeholder="Ej: EVAPORADOR TASTE #1"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">SUBCATEGORÍA</label>
                <input
                  value={eqForm.subcategory}
                  onChange={(e) => setEqForm({ ...eqForm, subcategory: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">CRITICIDAD</label>
                <FilterSelect
                  value={eqForm.criticality}
                  onChange={(e) => setEqForm({ ...eqForm, criticality: e.target.value as EquipmentItem['criticality'] })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                >
                  <option value="ALTA">🔴 ALTA</option>
                  <option value="MEDIA">🟠 MEDIA</option>
                  <option value="BAJA">🟢 BAJA</option>
                </FilterSelect>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">LÍNEA / ÁREA</label>
                <SearchableSelect
                  options={equipmentLineOptions}
                  value={eqForm.line}
                  onChange={(line) => setEqForm((previous) => ({ ...previous, line }))}
                  placeholder="Elegir línea / área"
                  searchPlaceholder="Buscar línea o área..."
                  ariaLabel="Línea o área del equipo"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-bold text-slate-600">UBICACIÓN / ZONA EXACTA</label>
                <input
                  value={eqForm.location}
                  onChange={(e) => setEqForm({ ...eqForm, location: e.target.value })}
                  placeholder="Ej: Sala de Procesos - Nivel 2, Sala de Compresores..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">MARCA</label>
                <input
                  value={eqForm.brand}
                  onChange={(e) => setEqForm({ ...eqForm, brand: e.target.value })}
                  placeholder="Ej: JBT, Alfa Laval, WEG..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">MODELO</label>
                <input
                  value={eqForm.model}
                  onChange={(e) => setEqForm({ ...eqForm, model: e.target.value })}
                  placeholder="Ej: W22 Plus / TASTE 25000"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">N° DE SERIE</label>
                <input
                  value={eqForm.serialNumber}
                  onChange={(e) => setEqForm({ ...eqForm, serialNumber: e.target.value })}
                  placeholder="Ej: SN-2024-9941"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">POTENCIA (HP / kW)</label>
                <input
                  value={eqForm.powerHp}
                  onChange={(e) => setEqForm({ ...eqForm, powerHp: e.target.value })}
                  placeholder="Ej: 25 HP"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">CANTIDAD</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={eqForm.quantity}
                  onChange={(e) => setEqForm({ ...eqForm, quantity: e.target.value })}
                  placeholder="1"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">POT. INSTALADA (kW)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={eqForm.installedPowerKw}
                  onChange={(e) => setEqForm({ ...eqForm, installedPowerKw: e.target.value })}
                  placeholder="Ej: 11.58"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">F.D / F.S / M.D (kW)</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={eqForm.demandFactor}
                    onChange={(e) => setEqForm({ ...eqForm, demandFactor: e.target.value })}
                    placeholder="FD"
                    title="Factor de Demanda (F.D)"
                    className="w-1/3 rounded-xl border border-slate-300 px-2 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={eqForm.simultaneityFactor}
                    onChange={(e) => setEqForm({ ...eqForm, simultaneityFactor: e.target.value })}
                    placeholder="FS"
                    title="Factor de Simultaneidad (F.S)"
                    className="w-1/3 rounded-xl border border-slate-300 px-2 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={eqForm.maxDemandKw}
                    onChange={(e) => setEqForm({ ...eqForm, maxDemandKw: e.target.value })}
                    placeholder="MD"
                    title="Máxima Demanda (kW)"
                    className="w-1/3 rounded-xl border border-slate-300 px-2 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">VOLTAJE / AMPERAJE</label>
                <div className="flex gap-1.5">
                  <input
                    value={eqForm.voltage}
                    onChange={(e) => setEqForm({ ...eqForm, voltage: e.target.value })}
                    placeholder="440V"
                    className="w-1/2 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                  <input
                    value={eqForm.amperage}
                    onChange={(e) => setEqForm({ ...eqForm, amperage: e.target.value })}
                    placeholder="32A"
                    className="w-1/2 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">RPM / AÑO</label>
                <div className="flex gap-1.5">
                  <input
                    value={eqForm.rpm}
                    onChange={(e) => setEqForm({ ...eqForm, rpm: e.target.value })}
                    placeholder="1750 RPM"
                    className="w-1/2 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                  <input
                    value={eqForm.year}
                    onChange={(e) => setEqForm({ ...eqForm, year: e.target.value })}
                    placeholder="2022"
                    className="w-1/2 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-bold text-slate-600">ENLACE FICHA TÉCNICA / MANUAL (DRIVE / URL)</label>
                <input
                  value={eqForm.techSheetUrl}
                  onChange={(e) => setEqForm({ ...eqForm, techSheetUrl: e.target.value })}
                  placeholder="https://drive.google.com/..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">FOTO DEL EQUIPO</label>
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-agromar-300 bg-agromar-50 px-3 py-2 text-xs font-bold text-agromar-800 hover:bg-agromar-100">
                  <Camera className="h-4 w-4" /> {eqForm.photoDataUrl ? 'Cambiar foto ✓' : 'Subir foto'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const dataUrl = await compressPhotoFile(f);
                        setEqForm((prev) => ({ ...prev, photoDataUrl: dataUrl }));
                      } catch {
                        // ignore
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-bold text-slate-600">FICHA TÉCNICA / ESPECIFICACIONES CLAVE</label>
                <textarea
                  rows={3}
                  value={eqForm.techSheetNotes}
                  onChange={(e) => setEqForm({ ...eqForm, techSheetNotes: e.target.value })}
                  placeholder="Rodamientos, sellos, lubricante recomendado, capacidad, presión de trabajo..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-3 flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowEqForm(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-agromar-700 px-5 py-2 text-xs font-bold text-white hover:bg-agromar-800"
                >
                  {editingEqId ? 'Guardar Cambios' : 'Registrar Equipo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: CREAR / EDITAR REPUESTO ===================== */}
      {showSpForm && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-3 pt-8 backdrop-blur-xs"
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingSpId ? 'Editar Repuesto / Material' : 'Registrar Repuesto (NISIRA)'}
              </h3>
              <button type="button" onClick={() => setShowSpForm(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSpForm} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-blue-700">CÓDIGO NISIRA *</label>
                <input
                  required
                  value={spForm.nisiraCode}
                  onChange={(e) => setSpForm({ ...spForm, nisiraCode: e.target.value })}
                  placeholder="Ej: 10045012"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">CATEGORÍA</label>
                <input
                  value={spForm.category}
                  onChange={(e) => setSpForm({ ...spForm, category: e.target.value })}
                  placeholder="RODAMIENTOS / SELLOS / ELÉCTRICO..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-bold text-slate-600">DESCRIPCIÓN DEL REPUESTO / MATERIAL *</label>
                <input
                  required
                  value={spForm.name}
                  onChange={(e) => setSpForm({ ...spForm, name: e.target.value })}
                  placeholder="Ej: RODAMIENTO 6308-2RS SKF"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">MARCA</label>
                <input
                  value={spForm.brand}
                  onChange={(e) => setSpForm({ ...spForm, brand: e.target.value })}
                  placeholder="SKF / FAG / SIEMENS..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">UNIDAD DE MEDIDA</label>
                <UnitOfMeasureInput
                  value={spForm.unit}
                  spareParts={spareParts}
                  onChange={(unit) => setSpForm({ ...spForm, unit })}
                  className="w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">STOCK ACTUAL</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={spForm.stock}
                  onChange={(e) => setSpForm({ ...spForm, stock: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">STOCK MÍNIMO (ALERTA)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={spForm.minStock}
                  onChange={(e) => setSpForm({ ...spForm, minStock: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">ALMACÉN</label>
                <input
                  value={spForm.warehouseLocation}
                  onChange={(e) => setSpForm({ ...spForm, warehouseLocation: e.target.value })}
                  placeholder="Ej: ALMACÉN DE REPUESTOS"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">ID ALMACÉN NISIRA</label>
                <input
                  value={spForm.warehouseId}
                  onChange={(e) => setSpForm({ ...spForm, warehouseId: e.target.value })}
                  placeholder="Ej: 010"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">UBICACIÓN DENTRO DEL ALMACÉN</label>
                <input
                  value={spForm.storageLocation}
                  onChange={(e) => setSpForm({ ...spForm, storageLocation: e.target.value })}
                  placeholder="Ej: ESTANTE A-03"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">COSTO UNITARIO (S/)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={spForm.unitCost}
                  onChange={(e) => setSpForm({ ...spForm, unitCost: e.target.value })}
                  placeholder="Opcional"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowSpForm(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-agromar-700 px-5 py-2 text-xs font-bold text-white hover:bg-agromar-800"
                >
                  {editingSpId ? 'Guardar Cambios' : 'Agregar Repuesto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: HOJA DE VIDA E HISTORIAL DEL EQUIPO ===================== */}
      {detailEq && detailStats && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-3 pt-6 backdrop-blur-xs"
          onClick={() => setDetailEqId(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-extrabold text-white">
                    {detailEq.code}
                  </span>
                  {detailEq.nisiraCode && (
                    <span className="rounded bg-blue-100 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-800">
                      NISIRA: {detailEq.nisiraCode}
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      detailEq.criticality === 'ALTA'
                        ? 'bg-red-100 text-red-800'
                        : detailEq.criticality === 'MEDIA'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    CRITICIDAD {detailEq.criticality}
                  </span>
                </div>
                <h3 className="mt-1 text-lg font-extrabold text-slate-900">{detailEq.name}</h3>
                <p className="text-xs text-slate-500">
                  {categoryLabelMap[detailEq.category || inferCategory(detailEq.name)] || detailEq.category} •{' '}
                  <strong className="text-red-700">{detailEq.line}</strong>
                  {detailEq.location || detailEq.zone ? ` • ${detailEq.location || detailEq.zone}` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setDetailEqId(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            {isSup && onTransferEquipmentHistory && (
              <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs">
                <span className="font-extrabold text-indigo-900">⇄ Transferir Hoja de Vida a:</span>
                <div className="relative min-w-[260px] flex-1">
                  <input
                    type="text"
                    value={transferSearch}
                    onChange={(e) => {
                      setTransferSearch(e.target.value);
                      if (transferTargetId) setTransferTargetId('');
                    }}
                    placeholder="Buscar equipo destino por código, nombre o línea..."
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-slate-800 ${
                      transferTargetId
                        ? 'border-emerald-500 bg-emerald-50'
                        : 'border-indigo-300 bg-white'
                    }`}
                  />
                  {!transferTargetId && transferSearch.trim().length > 0 && (() => {
                    const q = norm(transferSearch);
                    const matches = equipment
                      .filter(
                        (e) =>
                          e.id !== detailEq.id &&
                          (norm(e.code).includes(q) ||
                            norm(e.name).includes(q) ||
                            norm(e.line).includes(q))
                      )
                      .slice(0, 12);
                    return (
                      <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                        {matches.length === 0 ? (
                          <div className="px-3 py-2 text-[11px] text-slate-400">
                            No se encontraron equipos que coincidan.
                          </div>
                        ) : (
                          matches.map((e) => (
                            <button
                              key={e.id}
                              type="button"
                              onClick={() => {
                                setTransferTargetId(e.id);
                                setTransferSearch(`${e.code} • ${e.name} (${e.line})`);
                              }}
                              className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-indigo-50"
                            >
                              <span className="font-bold text-slate-800">
                                <span className="mr-1.5 font-mono text-indigo-700">{e.code}</span>
                                {e.name}
                              </span>
                              <span className="ml-2 shrink-0 text-[10px] font-bold text-rose-700">
                                {e.line}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    );
                  })()}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={transferDeleteSource}
                    onChange={(e) => setTransferDeleteSource(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Eliminar "{detailEq.name}"
                </label>
                <button
                  type="button"
                  disabled={!transferTargetId}
                  onClick={() => {
                    const target = equipment.find((e) => e.id === transferTargetId);
                    if (!target) return;
                    if (!window.confirm(`¿Transferir todo el historial (actividades, formatos, preventivos, predictivo y solicitudes) de "${detailEq.name}" a "${target.name}"?${transferDeleteSource ? `\n\nAdemás se eliminará "${detailEq.name}".` : ''}`)) return;
                    onTransferEquipmentHistory(detailEq, target, transferDeleteSource);
                    setTransferTargetId('');
                    setTransferSearch('');
                    setTransferDeleteSource(false);
                    setDetailEqId(null);
                    setImportNotice(`✓ Hoja de vida transferida de "${detailEq.name}" a "${target.name}".`);
                    setTimeout(() => setImportNotice(''), 6000);
                  }}
                  className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-40"
                >
                  Transferir
                </button>
              </div>
            )}

            {/* Technical Sheet Summary */}
            <div className="mb-4 grid gap-4 sm:grid-cols-3">
              {detailEq.photoDataUrl ? (
                <img
                  src={detailEq.photoDataUrl}
                  alt={detailEq.name}
                  className="h-40 w-full rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-400">
                  <Cpu className="mb-1 h-8 w-8 text-slate-300" />
                  Sin foto del equipo
                </div>
              )}
              <div className="sm:col-span-2 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-3">
                <div><span className="text-[10px] font-bold uppercase text-slate-400">Marca</span><p className="font-bold text-slate-800">{detailEq.brand || '-'}</p></div>
                <div><span className="text-[10px] font-bold uppercase text-slate-400">Modelo</span><p className="font-bold text-slate-800">{detailEq.model || '-'}</p></div>
                <div><span className="text-[10px] font-bold uppercase text-slate-400">N° Serie</span><p className="font-mono font-bold text-slate-800">{detailEq.serialNumber || '-'}</p></div>
                <div><span className="text-[10px] font-bold uppercase text-slate-400">Potencia Unit.</span><p className="font-bold text-slate-800">{detailEq.powerHp || '-'}</p></div>
                <div><span className="text-[10px] font-bold uppercase text-slate-400">Cantidad</span><p className="font-bold text-slate-800">{detailEq.quantity ?? (detailEq.techSheetNotes?.match(/Cantidad:\s*(\d+)/i)?.[1] || 1)}</p></div>
                <div><span className="text-[10px] font-bold uppercase text-slate-400">Pot. Instalada</span><p className="font-bold text-slate-800">{detailEq.installedPowerKw !== undefined ? `${detailEq.installedPowerKw} kW` : '-'}</p></div>
                <div><span className="text-[10px] font-bold uppercase text-slate-400">F.D / F.S / M.D</span><p className="font-bold text-slate-800">{[detailEq.demandFactor !== undefined ? `FD ${detailEq.demandFactor}` : '', detailEq.simultaneityFactor !== undefined ? `FS ${detailEq.simultaneityFactor}` : '', detailEq.maxDemandKw !== undefined ? `MD ${detailEq.maxDemandKw} kW` : ''].filter(Boolean).join(' • ') || '-'}</p></div>
                <div><span className="text-[10px] font-bold uppercase text-slate-400">Voltaje / Amp.</span><p className="font-bold text-slate-800">{[detailEq.voltage, detailEq.amperage].filter(Boolean).join(' / ') || '-'}</p></div>
                <div><span className="text-[10px] font-bold uppercase text-slate-400">RPM / Año</span><p className="font-bold text-slate-800">{[detailEq.rpm, detailEq.year].filter(Boolean).join(' / ') || '-'}</p></div>
                <div className="col-span-2 sm:col-span-3 border-t border-slate-200 pt-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Ficha Técnica / Especificaciones</span>
                  <p className="mt-0.5 text-slate-700">{detailEq.techSheetNotes || 'Sin especificaciones registradas.'}</p>
                  {detailEq.techSheetUrl && (
                    <a
                      href={detailEq.techSheetUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-agromar-700 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Abrir manual / ficha técnica
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* KPI Mini Strip */}
            <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-center">
                <p className="text-[10px] font-bold uppercase text-slate-400">Actividades</p>
                <p className="text-lg font-black text-slate-900">{detailStats.acts.length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-center">
                <p className="text-[10px] font-bold uppercase text-slate-400">OTs / Formatos</p>
                <p className="text-lg font-black text-agromar-700">{detailStats.ots.length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-center">
                <p className="text-[10px] font-bold uppercase text-slate-400">Planes Prev.</p>
                <p className="text-lg font-black text-blue-700">{detailStats.prevs.length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-center">
                <p className="text-[10px] font-bold uppercase text-slate-400">Horas Hombre</p>
                <p className="text-lg font-black text-amber-700">
                  {Math.round(detailStats.acts.reduce((s, a) => s + (a.hoursWorked || 0), 0) * 10) / 10} h
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-center">
                <p className="text-[10px] font-bold uppercase text-emerald-700">Costo Repuestos</p>
                <p className="text-lg font-black text-emerald-900">S/ {detailEqPartsCost.toFixed(2)}</p>
              </div>
            </div>

            {/* Intervention History */}
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              <div>
                <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-700">
                  <History className="h-4 w-4 text-agromar-700" /> Historial de Intervenciones (OTs y Actividades)
                </h4>
                {detailStats.ots.length === 0 && detailStats.acts.length === 0 ? (
                  <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-400">
                    Aún no hay OTs ni actividades vinculadas a este equipo.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {detailStats.ots.map((f) => (
                      <div key={f.id} className="flex items-center justify-between gap-2 p-2.5 text-xs hover:bg-slate-50">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <Wrench className="h-3.5 w-3.5 text-agromar-700" />
                            <span className="font-mono font-extrabold text-agromar-800">{f.correlative}</span>
                            <span className="text-slate-400">• {f.date}</span>
                          </div>
                          <p className="font-semibold text-slate-800">{f.title}</p>
                          {Array.isArray(f.payload?.repuestos) && f.payload.repuestos.length > 0 && (
                            <p className="text-[10px] text-amber-800">
                              Repuestos: {f.payload.repuestos.map((r: any) => `${r.name} (${r.quantity} ${r.unit})`).join(', ')}
                            </p>
                          )}
                        </div>
                        {onOpenFormat && (
                          <button
                            type="button"
                            onClick={() => {
                              setDetailEqId(null);
                              onOpenFormat(f.code, f.id);
                            }}
                            className="shrink-0 rounded-lg border border-agromar-300 bg-agromar-50 px-2.5 py-1 text-[11px] font-bold text-agromar-800 hover:bg-agromar-100"
                          >
                            Abrir OT
                          </button>
                        )}
                      </div>
                    ))}
                    {detailStats.acts.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 p-2.5 text-xs">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 text-slate-500" />
                            <span className="font-bold text-slate-800">{a.activity}</span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {a.startDate || '-'} {a.startTime || ''} → {a.endDate || '-'} {a.endTime || ''} •{' '}
                            {a.assignedPersonnel.join(', ')}
                            {a.hoursWorked ? ` • ${a.hoursWorked}h` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                          {a.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detailStats.prevs.length > 0 && (
                <div>
                  <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-700">
                    <CalendarClock className="h-4 w-4 text-blue-700" /> Planes Preventivos Activos ({detailStats.prevs.length})
                  </h4>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {detailStats.prevs.map((p) => (
                      <div key={p.id} className="flex items-center justify-between p-2.5 text-xs">
                        <div>
                          <p className="font-bold text-slate-800">{p.taskName}</p>
                          <p className="text-[11px] text-slate-500">Frecuencia: {p.frequency} • Próximo: {p.nextDueDate}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {detailStats.preds.length > 0 && (
                <div>
                  <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-700">
                    <Activity className="h-4 w-4 text-rose-600" /> Lecturas Predictivas ({detailStats.preds.length})
                  </h4>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {detailStats.preds.slice(0, 5).map((r) => (
                      <div key={r.id} className="flex items-center justify-between p-2.5 text-xs">
                        <span>{r.date} • Temp: {r.temperatureC ?? '-'}°C • Vib: {r.vibrationMmS ?? '-'} mm/s • {r.notes}</span>
                        <span className="font-extrabold text-slate-700">{r.condition}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
