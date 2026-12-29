import type ExcelJS from 'exceljs';
import type { SparePartItem } from '../types';

const text = (value: ExcelJS.CellValue): string => {
  if (value == null) return '';
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text.trim();
    if ('result' in value && value.result != null) return String(value.result).trim();
    if ('richText' in value && Array.isArray(value.richText)) return value.richText.map((part) => part.text).join('').trim();
  }
  return String(value).trim();
};

const keyText = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const normalized = (value?: string): string => keyText(value || '');

const numberValue = (value: ExcelJS.CellValue): number | undefined => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  const raw = text(value).replace(/\s/g, '');
  if (!raw) return undefined;
  const num = Number(raw.includes(',') && raw.includes('.') ? raw.replace(/,/g, '') : raw.replace(',', '.'));
  return Number.isFinite(num) ? num : undefined;
};

const itemKey = (item: Pick<SparePartItem, 'nisiraCode' | 'warehouseId' | 'warehouseLocation' | 'storageLocation'>): string =>
  `${normalized(item.nisiraCode)}|${item.warehouseId ? `ID:${normalized(item.warehouseId)}` : `NAME:${normalized(item.warehouseLocation)}`}|${normalized(item.storageLocation)}`;

export function parseSparesWorksheet(ws: ExcelJS.Worksheet, existing: SparePartItem[]): {
  items: SparePartItem[];
  added: number;
  updated: number;
  skipped: number;
  warehouses: number;
} {
  let headerIndex = -1;
  let headers = new Map<string, number>();
  for (let r = 1; r <= Math.min(ws.rowCount, 20); r++) {
    const candidate = new Map<string, number>();
    const row = ws.getRow(r);
    for (let c = 1; c <= row.cellCount; c++) {
      const header = keyText(text(row.getCell(c).value));
      if (header) candidate.set(header, c);
    }
    if ((candidate.has('IDPRODUCTO') || candidate.has('CODNISIRA') || candidate.has('CODIGO')) &&
        (candidate.has('PRDDSC') || candidate.has('DESCRIPCION') || candidate.has('NOMBRE'))) {
      headerIndex = r;
      headers = candidate;
      break;
    }
  }
  if (headerIndex < 0) throw new Error('No se encontraron las columnas de código y descripción de NISIRA');

  const col = (...names: string[]): number => names.map((name) => headers.get(keyText(name)) || 0).find(Boolean) || 0;
  const codeCol = col('IDPRODUCTO', 'COD_NISIRA', 'CODIGO');
  const nameCol = col('PRD_DSC', 'DESCRIPCION', 'NOMBRE');
  const stockCol = col('STOCK', 'SALDO', 'CANTIDAD', 'EXISTENCIA');
  if (!stockCol) throw new Error('No se encontró la columna STOCK');
  const catCol = col('DSC_GRUPO', 'CATEGORIA', 'GRUPO');
  const subcatCol = col('DSC_SUBGRUPO', 'SUBCATEGORIA');
  const brandCol = col('MARCA');
  const unitCol = col('IDMEDIDA', 'UNIDAD', 'UND');
  const minCol = col('STOCK_MIN', 'MINIMO');
  const warehouseIdCol = col('IDALMACEN');
  const warehouseCol = col('ALMACEN');
  const locationCol = col('IDUBICACION', 'UBICACION');
  const costCol = col('PROMEDIOMOF', 'COSTO_UNIT', 'COSTO', 'PRECIO');
  const imported = new Map<string, Omit<SparePartItem, 'id' | 'active'>>();
  let skipped = 0;
  const warehouses = new Set<string>();

  for (let r = headerIndex + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const get = (column: number) => column ? text(row.getCell(column).value) : '';
    const code = get(codeCol).toUpperCase();
    const name = get(nameCol).toUpperCase();
    const stock = numberValue(row.getCell(stockCol).value);
    if (!code || !name || stock === undefined) { skipped++; continue; }

    const warehouseId = get(warehouseIdCol).toUpperCase() || undefined;
    const warehouseLocation = get(warehouseCol || locationCol).toUpperCase() || undefined;
    const storageLocation = warehouseCol ? get(locationCol).toUpperCase() || undefined : undefined;
    const unitCost = costCol ? numberValue(row.getCell(costCol).value) : undefined;
    const minStock = minCol ? numberValue(row.getCell(minCol).value) : undefined;
    const item: Omit<SparePartItem, 'id' | 'active'> = {
      nisiraCode: code,
      name,
      category: get(catCol).toUpperCase() || 'REPUESTOS',
      subcategory: get(subcatCol).toUpperCase() || undefined,
      brand: get(brandCol).toUpperCase() || undefined,
      unit: get(unitCol).toUpperCase() || 'UND',
      stock,
      minStock: minStock !== undefined ? Math.max(0, minStock) : undefined,
      warehouseId,
      warehouseLocation,
      storageLocation,
      unitCost: unitCost !== undefined && unitCost > 0 ? unitCost : undefined,
      updatedAt: new Date().toISOString(),
    };
    if (warehouseId || warehouseLocation) warehouses.add(warehouseId || warehouseLocation || '');
    const key = itemKey(item);
    const previous = imported.get(key);
    imported.set(key, previous ? { ...item, stock: previous.stock + stock } : item);
  }
  if (imported.size === 0) throw new Error('No se encontraron repuestos válidos para importar');

  const items = [...existing];
  const byKey = new Map(items.map((item, index) => [itemKey(item), index]));
  let added = 0;
  let updated = 0;
  for (const [key, item] of imported) {
    const existingIndex = byKey.get(key);
    if (existingIndex !== undefined) {
      const previous = items[existingIndex];
      items[existingIndex] = {
        ...previous,
        ...item,
        brand: item.brand ?? previous.brand,
        subcategory: item.subcategory ?? previous.subcategory,
        warehouseLocation: item.warehouseLocation ?? previous.warehouseLocation,
        storageLocation: item.storageLocation ?? previous.storageLocation,
        minStock: item.minStock ?? previous.minStock,
        unitCost: item.unitCost ?? previous.unitCost,
      };
      updated++;
    } else {
      const id = `sp-imp-${Date.now()}-${added}-${Math.random().toString(36).slice(2, 7)}`;
      byKey.set(key, items.length);
      items.push({ id, active: true, ...item });
      added++;
    }
  }
  return { items, added, updated, skipped, warehouses: warehouses.size };
}
