import ExcelJS from 'exceljs';
import { ActivityRecord, FormatMetaOverride, OfficialFormRecord, Plan519Item } from '../types';
import { FORMAT_BY_CODE, PH_R_505_TOOLS } from '../data/catalog';
import { AGROMAR_LOGO_DATA_URL } from '../data/agromarLogo';

const MONTHS_ES = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
];

function downloadBuffer(buffer: ArrayBuffer, filename: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const darkBorder: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF334155' } },
  left: { style: 'thin', color: { argb: 'FF334155' } },
  bottom: { style: 'thin', color: { argb: 'FF334155' } },
  right: { style: 'thin', color: { argb: 'FF334155' } },
};

export async function exportActivitiesExcel(
  activities: ActivityRecord[],
  monthLabel: string,
  weekLabel = 'SEMANA N°4'
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(monthLabel.slice(0, 28) || 'PROGRAMA', {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  // Row 1: Exact green banner (#92D050)
  ws.mergeCells('A1:J1');
  ws.getCell('A1').value = monthLabel;
  ws.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF0F172A' } };
  ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF92D050' } };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 24;

  // Row 2: Exact blue week banner (#2E75B6)
  ws.mergeCells('A2:J2');
  ws.getCell('A2').value = weekLabel;
  ws.getCell('A2').font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
  ws.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E75B6' } };
  ws.getCell('A2').alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(2).height = 20;

  // Row 3: Exact dark blue headers (#305496)
  const headers = [
    'N°', 'ACTIVIDAD A REALIZAR', 'FECHA INICIO', 'LÍNEA', 'FECHA FIN',
    'PERSONAL ASIGNADO', 'OBSERVACION', 'ESTADO COMPRA/SERVICIO', '% AVANCE', 'ESTADO DE TAREA',
  ];
  const headerRow = ws.getRow(3);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF305496' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = darkBorder;
  });

  const statusColors: Record<string, { bg: string; fg: string }> = {
    TERMINADO: { bg: 'FFE2F0D9', fg: 'FF166534' },
    PROCESO: { bg: 'FFFFFF00', fg: 'FF0F172A' },
    PENDIENTE: { bg: 'FFE9D5FF', fg: 'FF581C87' },
    EMERGENCIA: { bg: 'FFCC4125', fg: 'FFFFFFFF' },
    PROGRAMADO: { bg: 'FF9BC2E6', fg: 'FF1E3A8A' },
  };

  activities.forEach((act, idx) => {
    const pct = typeof act.progress === 'number' ? act.progress : act.status === 'TERMINADO' ? 100 : 0;
    const r = ws.addRow([
      idx + 1,
      act.activity,
      act.startDate,
      act.line,
      act.endDate,
      act.assignedPersonnel.join(' / '),
      act.observation || '',
      act.purchaseStatus === 'NO APLICA' ? '' : act.purchaseStatus,
      `${pct}%`,
      act.status,
    ]);
    r.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      cell.alignment = {
        vertical: 'middle',
        wrapText: true,
        horizontal: colNumber === 1 || colNumber === 3 || colNumber === 5 || colNumber >= 8 ? 'center' : 'left',
      };
      cell.font = { size: 10 };
      if (colNumber === 4) {
        cell.font = { size: 10, bold: true, color: { argb: 'FFB91C1C' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      }
      if (colNumber === 9) {
        cell.font = { size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
      }
      if (colNumber === 10) {
        const sc = statusColors[act.status] || { bg: 'FFF1F5F9', fg: 'FF0F172A' };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: sc.bg } };
        cell.font = { size: 10, bold: true, color: { argb: sc.fg } };
      }
    });
  });

  // Side Summary Table in Columns L-M (matching user's Excel!)
  const statuses = ['TERMINADO', 'PROCESO', 'PENDIENTE', 'EMERGENCIA', 'PROGRAMADO'] as const;
  const lastRow = Math.max(4, activities.length + 3);
  ws.getCell('L4').value = 'ESTADO';
  ws.getCell('M4').value = 'CANTIDAD';
  ws.getCell('L4').font = { bold: true };
  ws.getCell('M4').font = { bold: true };
  ws.getCell('L4').border = darkBorder;
  ws.getCell('M4').border = darkBorder;

  statuses.forEach((st, i) => {
    const rIdx = 5 + i;
    ws.getCell(`L${rIdx}`).value = st;
    ws.getCell(`M${rIdx}`).value = { formula: `COUNTIF(J$4:J$${lastRow},L${rIdx})`, result: activities.filter((a) => a.status === st).length };
    ws.getCell(`L${rIdx}`).border = thinBorder;
    ws.getCell(`M${rIdx}`).border = thinBorder;
  });
  ws.getCell('L10').value = 'TOTAL';
  ws.getCell('M10').value = { formula: 'SUM(M5:M9)', result: activities.length };
  ws.getCell('L10').font = { bold: true };
  ws.getCell('M10').font = { bold: true };
  ws.getCell('L10').border = darkBorder;
  ws.getCell('M10').border = darkBorder;

  ws.columns = [
    { width: 6 }, { width: 52 }, { width: 13 }, { width: 15 }, { width: 13 },
    { width: 24 }, { width: 24 }, { width: 18 }, { width: 11 }, { width: 16 },
    { width: 3 }, { width: 16 }, { width: 12 },
  ];

  const buf = await wb.xlsx.writeBuffer();
  downloadBuffer(buf, `Programa_Actividades_Agromar_${monthLabel.replace(/\s+/g, '_')}.xlsx`);
}

export async function exportPlan519Excel(
  items: Plan519Item[],
  year: number,
  month: number,
  metaOverride?: FormatMetaOverride
) {
  const wb = new ExcelJS.Workbook();
  const monthName = MONTHS_ES[month - 1] || 'MES';
  const ws = wb.addWorksheet(`${monthName} ${year}`, {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  // Official PH-R-519 Header
  ws.mergeCells('A1:C2');
  ws.getCell('A1').value = '';
  try {
    const logoId = wb.addImage({ base64: AGROMAR_LOGO_DATA_URL, extension: 'png' });
    ws.addImage(logoId, { tl: { col: 0.15, row: 0.1 }, ext: { width: 135, height: 42 } });
  } catch {
    ws.getCell('A1').value = 'AGROMAR INDUSTRIAL S.A.';
  }

  ws.mergeCells('D1:P1');
  ws.getCell('D1').value = `Código: PH-R-519  |  Doc. Origen: ${metaOverride?.docOrigin || 'PH-M-005'}  |  Edición No.: ${metaOverride?.version || '0'}`;
  ws.getCell('D1').font = { bold: true, size: 10 };
  ws.getCell('D1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('D2:P2');
  ws.getCell('D2').value = `PLAN DE MANTENIMIENTO PLANTA HUACHO - ${monthName} ${year}`;
  ws.getCell('D2').font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
  ws.getCell('D2').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('Q1:AI1');
  ws.getCell('Q1').value = `Fecha de edición: ${metaOverride?.editionDate || '01/11/2025'}`;
  ws.getCell('Q1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('Q2:AI2');
  ws.getCell('Q2').value = `Aprobado por: ${metaOverride?.approvedBy || 'Genaro Castro'}`;
  ws.getCell('Q2').font = { bold: true };
  ws.getCell('Q2').alignment = { horizontal: 'center', vertical: 'middle' };

  ['A1', 'D1', 'D2', 'Q1', 'Q2'].forEach((ref) => {
    ws.getCell(ref).border = darkBorder;
  });

  // Table Headers (Rows 4 & 5)
  ws.mergeCells('A4:A5'); ws.getCell('A4').value = 'ITEM';
  ws.mergeCells('B4:B5'); ws.getCell('B4').value = 'ACTIVIDAD';
  ws.mergeCells('C4:C5'); ws.getCell('C4').value = 'LINEA / OTROS';
  ws.getCell('D4').value = 'MES';
  ws.getCell('D5').value = 'DIA';
  ws.mergeCells('E4:AI4'); ws.getCell('E4').value = `${monthName} DEL ${year}`;

  for (let d = 1; d <= 31; d++) {
    ws.getCell(5, 4 + d).value = d;
  }

  ws.mergeCells('AJ4:AJ5'); ws.getCell('AJ4').value = 'PREV.';
  ws.mergeCells('AK4:AK5'); ws.getCell('AK4').value = 'CORR.';
  ws.mergeCells('AL4:AL5'); ws.getCell('AL4').value = 'TOTAL';
  ws.mergeCells('AM4:AM5'); ws.getCell('AM4').value = '% REALIZ.';

  for (let r = 4; r <= 5; r++) {
    const row = ws.getRow(r);
    row.height = 20;
    for (let c = 1; c <= 39; c++) {
      const cell = row.getCell(c);
      cell.font = { bold: true, size: 9 };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = darkBorder;
      if (c <= 4 || c >= 36) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
      } else if (r === 4) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC000' } };
      } else {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      }
    }
  }

  let currentRow = 6;
  let sumPrev = 0;
  let sumCorr = 0;

  items.forEach((it, idx) => {
    const prevCount = it.preventiveDays.length;
    const corrCount = it.correctiveDays.length;
    const totalDone = prevCount + corrCount;
    const pct = it.plannedCount > 0 ? Math.min(100, Math.round((totalDone / it.plannedCount) * 100)) : 100;
    sumPrev += prevCount;
    sumCorr += corrCount;

    const r1 = ws.getRow(currentRow);
    const r2 = ws.getRow(currentRow + 1);
    r1.height = 18;
    r2.height = 18;

    ws.mergeCells(currentRow, 1, currentRow + 1, 1);
    ws.getCell(currentRow, 1).value = idx + 1;
    ws.mergeCells(currentRow, 2, currentRow + 1, 2);
    ws.getCell(currentRow, 2).value = it.activity;
    ws.mergeCells(currentRow, 3, currentRow + 1, 3);
    ws.getCell(currentRow, 3).value = it.line;

    ws.getCell(currentRow, 4).value = 'Preventivo';
    ws.getCell(currentRow, 4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00B050' } };
    ws.getCell(currentRow, 4).font = { bold: true, size: 8, color: { argb: 'FFFFFFFF' } };

    ws.getCell(currentRow + 1, 4).value = 'Correctivo';
    ws.getCell(currentRow + 1, 4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC000' } };
    ws.getCell(currentRow + 1, 4).font = { bold: true, size: 8, color: { argb: 'FF0F172A' } };

    for (let d = 1; d <= 31; d++) {
      const cPrev = ws.getCell(currentRow, 4 + d);
      const cCorr = ws.getCell(currentRow + 1, 4 + d);
      if (it.preventiveDays.includes(d)) {
        cPrev.value = 1;
        cPrev.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00B050' } };
        cPrev.font = { bold: true, size: 8, color: { argb: 'FFFFFFFF' } };
      }
      if (it.correctiveDays.includes(d)) {
        cCorr.value = 1;
        cCorr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
        cCorr.font = { bold: true, size: 8, color: { argb: 'FFFFFFFF' } };
      }
      cPrev.alignment = { horizontal: 'center', vertical: 'middle' };
      cCorr.alignment = { horizontal: 'center', vertical: 'middle' };
      cPrev.border = thinBorder;
      cCorr.border = thinBorder;
    }

    ws.mergeCells(currentRow, 36, currentRow + 1, 36);
    ws.getCell(currentRow, 36).value = prevCount;
    ws.mergeCells(currentRow, 37, currentRow + 1, 37);
    ws.getCell(currentRow, 37).value = corrCount;
    ws.mergeCells(currentRow, 38, currentRow + 1, 38);
    ws.getCell(currentRow, 38).value = totalDone;
    ws.mergeCells(currentRow, 39, currentRow + 1, 39);
    ws.getCell(currentRow, 39).value = `${pct}%`;
    ws.getCell(currentRow, 39).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF92D050' } };

    for (const col of [1, 2, 3, 36, 37, 38, 39]) {
      const cell = ws.getCell(currentRow, col);
      cell.border = thinBorder;
      ws.getCell(currentRow + 1, col).border = thinBorder;
      cell.alignment = { vertical: 'middle', horizontal: col === 2 ? 'left' : 'center', wrapText: true };
      cell.font = { size: 9, bold: col === 3 || col >= 36, color: col === 3 ? { argb: 'FFB91C1C' } : undefined };
    }
    ws.getCell(currentRow, 4).border = thinBorder;
    ws.getCell(currentRow + 1, 4).border = thinBorder;

    currentRow += 2;
  });

  // Footer totals
  const foot = ws.getRow(currentRow + 1);
  foot.getCell(2).value = 'TOTALES DEL MES';
  foot.getCell(2).font = { bold: true };
  foot.getCell(36).value = sumPrev;
  foot.getCell(37).value = sumCorr;
  foot.getCell(38).value = sumPrev + sumCorr;
  foot.getCell(39).value = items.length > 0 ? '100%' : '0%';
  for (const col of [2, 36, 37, 38, 39]) {
    foot.getCell(col).font = { bold: true, size: 10 };
    foot.getCell(col).border = darkBorder;
    foot.getCell(col).alignment = { horizontal: 'center', vertical: 'middle' };
  }

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 48;
  ws.getColumn(3).width = 16;
  ws.getColumn(4).width = 11;
  for (let c = 5; c <= 35; c++) ws.getColumn(c).width = 3.2;
  ws.getColumn(36).width = 8;
  ws.getColumn(37).width = 8;
  ws.getColumn(38).width = 8;
  ws.getColumn(39).width = 10;

  const buf = await wb.xlsx.writeBuffer();
  downloadBuffer(buf, `PH-R-519_Plan_Mantenimiento_${monthName}_${year}.xlsx`);
}

export async function exportOfficialFormExcel(
  record: OfficialFormRecord,
  metaOverride?: FormatMetaOverride
) {
  const baseMeta = FORMAT_BY_CODE[record.code];
  const meta = {
    ...baseMeta,
    docOrigin: metaOverride?.docOrigin || baseMeta.docOrigin,
    version: metaOverride?.version || baseMeta.version,
    editionDate: metaOverride?.editionDate || baseMeta.editionDate,
    approvedBy: metaOverride?.approvedBy || baseMeta.approvedBy,
  };
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(record.code, {
    pageSetup: { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  // === DEDICATED EXACT 1:1 LAYOUT FOR PH-R-513 ===
  if (record.code === 'PH-R-513') {
    const p = record.payload || {};
    const thickBox: Partial<ExcelJS.Borders> = {
      top: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'medium', color: { argb: 'FF0F172A' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      right: { style: 'medium', color: { argb: 'FF0F172A' } },
    };

    // Rows 1-4: Official Header (5 columns: A..E)
    ws.mergeCells('A1:A3');
    ws.getCell('A1').value = '';
    try {
      const logoId = wb.addImage({ base64: AGROMAR_LOGO_DATA_URL, extension: 'png' });
      ws.addImage(logoId, { tl: { col: 0.12, row: 0.12 }, ext: { width: 145, height: 46 } });
    } catch {
      ws.getCell('A1').value = 'agromar\nIndustrial';
    }

    ws.mergeCells('B1:B3');
    ws.getCell('B1').value = 'Código:';
    ws.getCell('B1').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell('B1').font = { size: 9, bold: true };

    ws.mergeCells('C1:C3');
    ws.getCell('C1').value = meta.code;
    ws.getCell('C1').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell('C1').font = { size: 10, bold: true };

    ws.mergeCells('D1:D3');
    ws.getCell('D1').value = 'Fecha de edición:';
    ws.getCell('D1').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell('D1').font = { size: 9, bold: true };

    ws.mergeCells('E1:E3');
    ws.getCell('E1').value = meta.editionDate;
    ws.getCell('E1').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell('E1').font = { size: 9, bold: true };

    ws.getCell('A4').value = `Doc. Origen: ${meta.docOrigin}`;
    ws.getCell('B4').value = 'Edición No.';
    ws.getCell('C4').value = meta.version;
    ws.getCell('D4').value = 'Aprobado por:';
    ws.getCell('E4').value = meta.approvedBy;

    for (let r = 1; r <= 4; r++) {
      ws.getRow(r).height = r === 4 ? 18 : 14;
      for (let c = 1; c <= 5; c++) {
        const cell = ws.getCell(r, c);
        cell.border = darkBorder;
        if (r === 4) {
          cell.font = { size: 9, bold: c === 1 || c === 3 || c === 5 };
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        }
      }
    }

    // Rows 6-9: Title Banner matching printed PH-R-513
    ws.getRow(5).height = 6;
    ws.mergeCells('A6:D7');
    ws.getCell('A6').value = 'INSPECCION SEMANAL DE EQUIPOS';
    ws.getCell('A6').font = { bold: true, size: 11 };
    ws.getCell('A6').alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells('A8:D9');
    ws.getCell('A8').value = p.tipoMantenimiento || 'Mantenimiento Preventivo';
    ws.getCell('A8').font = { bold: true, size: 10 };
    ws.getCell('A8').alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells('E6:E9');
    ws.getCell('E6').value = record.line || 'Area de Mantenimiento de Producción';
    ws.getCell('E6').font = { bold: true, size: 9 };
    ws.getCell('E6').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    for (let r = 6; r <= 9; r++) {
      ws.getRow(r).height = 15;
      for (let c = 1; c <= 5; c++) {
        ws.getCell(r, c).border = darkBorder;
      }
    }

    // Rows 11 & 13: FECHA / TURNO / RESPONSABLE
    ws.getRow(10).height = 6;
    ws.getRow(11).height = 18;
    ws.getCell('A11').value = 'FECHA :';
    ws.getCell('A11').font = { bold: true, size: 9 };
    ws.getCell('A11').alignment = { horizontal: 'right', vertical: 'middle' };
    ws.getCell('B11').value = record.date;
    ws.getCell('B11').font = { bold: true, size: 9 };
    ws.getCell('B11').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell('B11').border = darkBorder;

    ws.getCell('D11').value = 'TURNO :';
    ws.getCell('D11').font = { bold: true, size: 9 };
    ws.getCell('D11').alignment = { horizontal: 'right', vertical: 'middle' };
    ws.getCell('E11').value = p.turno || 'DIA';
    ws.getCell('E11').font = { bold: true, size: 9 };
    ws.getCell('E11').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell('E11').border = darkBorder;

    ws.getRow(12).height = 5;
    ws.getRow(13).height = 18;
    ws.mergeCells('A13:B13');
    ws.getCell('A13').value = 'RESPONSABLE DE INSPECCION :';
    ws.getCell('A13').font = { bold: true, size: 9 };
    ws.getCell('A13').alignment = { horizontal: 'right', vertical: 'middle' };

    ws.mergeCells('C13:E13');
    const respNames =
      record.assignedUserNames && record.assignedUserNames.length > 0
        ? record.assignedUserNames.join(' / ')
        : record.createdByName;
    ws.getCell('C13').value = respNames;
    ws.getCell('C13').font = { bold: true, size: 9 };
    ws.getCell('C13').alignment = { horizontal: 'center', vertical: 'middle' };
    for (let c = 3; c <= 5; c++) ws.getCell(13, c).border = darkBorder;

    // Rows 15-16: Table Headers
    ws.getRow(14).height = 6;
    ws.mergeCells('A15:A16'); ws.getCell('A15').value = 'UBICACIÓN';
    ws.mergeCells('B15:B16'); ws.getCell('B15').value = 'EQUIPO';
    ws.mergeCells('C15:D15'); ws.getCell('C15').value = 'STATUS';
    ws.getCell('C16').value = 'CONFORME';
    ws.getCell('D16').value = 'NO CONFORME';
    ws.mergeCells('E15:E16'); ws.getCell('E15').value = 'OBSERVACIONES';

    for (let r = 15; r <= 16; r++) {
      ws.getRow(r).height = 16;
      for (let c = 1; c <= 5; c++) {
        const cell = ws.getCell(r, c);
        cell.font = { bold: true, size: 8.5 };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        cell.border = darkBorder;
      }
    }

    // Data rows with vertically merged UBICACIÓN zones & C / NC columns
    const inspList: any[] = Array.isArray(p.inspecciones) ? p.inspecciones : [];
    let rowIdx = 17;
    let zoneStart = 17;

    const darkBorderDiag: Partial<ExcelJS.Borders> = {
      ...darkBorder,
      diagonal: { up: false, down: true, style: 'thin', color: { argb: 'FF334155' } },
    };

    inspList.forEach((item, idx) => {
      const r = ws.getRow(rowIdx);
      r.height = 15;
      const isConf = String(item.status || 'CONFORME').toUpperCase() === 'CONFORME';
      const obsText = String(item.observacion || '').trim();

      ws.getCell(rowIdx, 1).value = item.zona || '';
      ws.getCell(rowIdx, 2).value = item.equipo || '';
      ws.getCell(rowIdx, 3).value = isConf ? 'C' : '';
      ws.getCell(rowIdx, 4).value = isConf ? '' : 'NC';
      ws.getCell(rowIdx, 5).value = obsText;

      for (let c = 1; c <= 5; c++) {
        const cell = ws.getCell(rowIdx, c);
        const needsDiagonal =
          (c === 3 && !isConf) ||
          (c === 4 && isConf) ||
          (c === 5 && !obsText);
        cell.border = needsDiagonal ? darkBorderDiag : darkBorder;
        cell.font = {
          size: 8.5,
          bold: c === 1 || c === 3 || c === 4,
          color: c === 4 && !isConf ? { argb: 'FFDC2626' } : undefined,
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: c === 2 || c === 5 ? 'left' : 'center',
          wrapText: c === 1 || c === 5,
        };
      }

      const nextZone = inspList[idx + 1]?.zona;
      if (nextZone !== item.zona) {
        if (rowIdx > zoneStart) {
          ws.mergeCells(zoneStart, 1, rowIdx, 1);
        }
        zoneStart = rowIdx + 1;
      }
      rowIdx++;
    });

    // Legend
    ws.getCell(rowIdx, 1).value = 'CONFORME :';
    ws.getCell(rowIdx, 2).value = 'C';
    ws.getCell(rowIdx, 1).font = { bold: true, size: 8.5 };
    ws.getCell(rowIdx, 2).font = { bold: true, size: 8.5 };
    ws.getCell(rowIdx + 1, 1).value = 'NO CONFORME :';
    ws.getCell(rowIdx + 1, 2).value = 'NC';
    ws.getCell(rowIdx + 1, 1).font = { bold: true, size: 8.5 };
    ws.getCell(rowIdx + 1, 2).font = { bold: true, size: 8.5 };

    // Signatures Footer (VB Tecnico, VB Supervisor, VB Calidad)
    const sigRow = rowIdx + 3;
    ws.getRow(sigRow).height = 54;
    ws.getRow(sigRow + 1).height = 24;

    const sigSlots: { key: 'realizado' | 'revisado' | 'calidad'; label: string; c1: number; c2: number }[] = [
      { key: 'realizado', label: 'VB Técnico de Mantenimiento', c1: 1, c2: 2 },
      { key: 'revisado', label: 'VB Supervisor Mtto', c1: 3, c2: 4 },
      { key: 'calidad', label: 'VB Calidad', c1: 5, c2: 5 },
    ];

    sigSlots.forEach((slot) => {
      if (slot.c2 > slot.c1) {
        ws.mergeCells(sigRow, slot.c1, sigRow, slot.c2);
        ws.mergeCells(sigRow + 1, slot.c1, sigRow + 1, slot.c2);
      }
      const sig = record.signatures?.[slot.key];
      const boxCell = ws.getCell(sigRow, slot.c1);
      boxCell.border = thickBox;
      const lblCell = ws.getCell(sigRow + 1, slot.c1);
      lblCell.border = darkBorder;
      lblCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      lblCell.font = { bold: true, size: 8 };
      lblCell.value = sig ? `${slot.label}\n${sig.name}` : slot.label;

      if (sig?.dataUrl && sig.dataUrl.startsWith('data:image/png;base64,')) {
        try {
          const imgId = wb.addImage({ base64: sig.dataUrl, extension: 'png' });
          ws.addImage(imgId, {
            tl: { col: slot.c1 - 1 + 0.15, row: sigRow - 1 + 0.1 },
            ext: { width: 125, height: 45 },
          });
        } catch {
          boxCell.value = `[Firmado: ${sig.name}]`;
        }
      }
    });

    ws.columns = [
      { width: 24 }, // A: UBICACIÓN
      { width: 38 }, // B: EQUIPO
      { width: 12 }, // C: CONFORME
      { width: 14 }, // D: NO CONFORME
      { width: 30 }, // E: OBSERVACIONES
    ];

    const buf = await wb.xlsx.writeBuffer();
    downloadBuffer(buf, `${record.correlative || record.code}_${record.date}.xlsx`);
    return;
  }

  // Official Agromar Header (Rows 1-3)
  ws.mergeCells('A1:B3');
  ws.getCell('A1').value = '';
  try {
    const logoId = wb.addImage({ base64: AGROMAR_LOGO_DATA_URL, extension: 'png' });
    ws.addImage(logoId, { tl: { col: 0.15, row: 0.15 }, ext: { width: 148, height: 48 } });
  } catch {
    ws.getCell('A1').value = 'AGROMAR INDUSTRIAL S.A.\nPLANTA HUACHO';
  }

  ws.mergeCells('C1:F3');
  ws.getCell('C1').value = meta.name;
  ws.getCell('C1').font = { bold: true, size: 11, color: { argb: 'FF0F172A' } };
  ws.getCell('C1').alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

  ws.mergeCells('G1:H1'); ws.getCell('G1').value = `Código: ${meta.code}`;
  ws.mergeCells('G2:H2'); ws.getCell('G2').value = `Edición: ${meta.version} | Fecha: ${meta.editionDate}`;
  ws.mergeCells('G3:H3'); ws.getCell('G3').value = `Doc. Origen: ${meta.docOrigin} | Aprob.: ${meta.approvedBy}`;

  for (let r = 1; r <= 3; r++) {
    ws.getRow(r).height = 18;
    for (let c = 1; c <= 8; c++) {
      const cell = ws.getCell(r, c);
      cell.border = darkBorder;
      if (c >= 7) {
        cell.font = { size: 9, bold: r === 1 };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    }
  }

  // Metadata banner
  ws.addRow([]);
  const metaRow = ws.addRow([
    'CORRELATIVO:', record.correlative,
    'FECHA:', record.date,
    'LÍNEA / ÁREA:', record.line || '-',
    'ESTADO:', record.status,
  ]);
  metaRow.eachCell((cell, col) => {
    cell.border = thinBorder;
    cell.font = { size: 9, bold: col % 2 === 1 };
    if (col % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  });

  const techRow = ws.addRow([
    'TÉCNICOS:',
    record.assignedUserNames && record.assignedUserNames.length > 0
      ? record.assignedUserNames.join(' / ')
      : record.createdByName,
  ]);
  ws.mergeCells(techRow.number, 2, techRow.number, 8);
  techRow.getCell(1).font = { size: 9, bold: true };
  techRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  techRow.getCell(2).font = { size: 9 };
  techRow.eachCell((c) => (c.border = thinBorder));

  ws.addRow([]);

  // Format-specific body
  const p = record.payload || {};

  if (record.code === 'PH-R-505') {
    const addSectionTitle = (txt: string) => {
      const r = ws.addRow([txt]);
      ws.mergeCells(r.number, 1, r.number, 8);
      r.getCell(1).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF15803D' } };
      r.height = 20;
    };

    addSectionTitle(`TIPO: ${p.tipo || 'PREVENTIVO'}   |   EQUIPO: ${record.equipment || '-'}   |   LÍNEA: ${p.linea || record.line || '-'}`);
    const rTrab = ws.addRow(['TRABAJOS A REALIZAR:', p.trabajosARealizar || record.title]);
    ws.mergeCells(rTrab.number, 2, rTrab.number, 8);
    rTrab.getCell(1).font = { bold: true, size: 9 };
    rTrab.eachCell((c) => (c.border = thinBorder));

    const rDesc = ws.addRow(['DESCRIPCIÓN DE TAREA:', p.descripcionTarea || '']);
    ws.mergeCells(rDesc.number, 2, rDesc.number, 8);
    rDesc.height = 48;
    rDesc.getCell(1).font = { bold: true, size: 9 };
    rDesc.getCell(2).alignment = { wrapText: true, vertical: 'top' };
    rDesc.eachCell((c) => (c.border = thinBorder));

    ws.addRow([]);
    addSectionTitle('HERRAMIENTAS E INSUMOS UTILIZADOS (MARCADOS CON X)');
    const selected: string[] = Array.isArray(p.herramientas) ? p.herramientas : [];
    for (let i = 0; i < PH_R_505_TOOLS.length; i += 3) {
      const t1 = PH_R_505_TOOLS[i] || '';
      const t2 = PH_R_505_TOOLS[i + 1] || '';
      const t3 = PH_R_505_TOOLS[i + 2] || '';
      const row = ws.addRow([
        t1, selected.includes(t1) ? 'X' : '',
        t2, selected.includes(t2) ? 'X' : '',
        '', t3, selected.includes(t3) ? 'X' : '', '',
      ]);
      row.eachCell((c, col) => {
        c.font = { size: 8, bold: col === 2 || col === 4 || col === 7 };
        c.border = thinBorder;
        if (col === 2 || col === 4 || col === 7) c.alignment = { horizontal: 'center' };
      });
    }

    if (Array.isArray(p.observaciones) && p.observaciones.length > 0) {
      ws.addRow([]);
      addSectionTitle('OBSERVACIONES');
      const oh = ws.addRow(['#', 'FECHA', 'HORA', 'REALIZADO POR', 'DETALLE']);
      ws.mergeCells(oh.number, 5, oh.number, 8);
      oh.font = { bold: true, size: 9 };
      p.observaciones.forEach((o: any, i: number) => {
        const or = ws.addRow([i + 1, o.fecha || '', o.hora || '', o.realizadoPor || '', o.detalle || '']);
        ws.mergeCells(or.number, 5, or.number, 8);
        or.eachCell((c) => {
          c.border = thinBorder;
          c.font = { size: 9 };
        });
      });
    }
  } else {
    // Generic structured export for all other 16 official formats (skip UI-only filter keys)
    const hiddenKeys = new Set(['zonaSeleccionada', 'zonaFiltro', 'tipoMantenimiento']);
    const entries = Object.entries(p).filter(([k]) => !hiddenKeys.has(k));
    entries.forEach(([key, val]) => {
      if (Array.isArray(val)) {
        const sec = ws.addRow([key.toUpperCase().replace(/_/g, ' ')]);
        ws.mergeCells(sec.number, 1, sec.number, 8);
        sec.getCell(1).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9 };
        sec.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };

        if (val.length === 0) {
          ws.addRow(['(Sin registros)']);
        } else if (typeof val[0] === 'string') {
          const r = ws.addRow([val.join(', ')]);
          ws.mergeCells(r.number, 1, r.number, 8);
          r.getCell(1).alignment = { wrapText: true };
          r.getCell(1).border = thinBorder;
        } else if (typeof val[0] === 'object') {
          const cols = Object.keys(val[0]).slice(0, 8);
          const hr = ws.addRow(cols.map((c) => c.toUpperCase()));
          hr.eachCell((c) => {
            c.font = { bold: true, size: 8 };
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
            c.border = thinBorder;
          });
          val.forEach((item: any) => {
            const dr = ws.addRow(cols.map((c) => (item[c] === undefined || item[c] === null ? '' : String(item[c]))));
            dr.eachCell((c) => {
              c.font = { size: 8 };
              c.border = thinBorder;
              c.alignment = { wrapText: true, vertical: 'middle' };
            });
          });
        }
        ws.addRow([]);
      } else if (val !== undefined && val !== null && val !== '') {
        const r = ws.addRow([key.toUpperCase().replace(/_/g, ' '), String(val)]);
        ws.mergeCells(r.number, 2, r.number, 8);
        r.getCell(1).font = { bold: true, size: 9 };
        r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        r.eachCell((c) => {
          c.border = thinBorder;
          c.alignment = { wrapText: true, vertical: 'middle' };
        });
      }
    });
  }

  // Digital Signatures Section with Embedded PNG Images!
  ws.addRow([]);
  const sigHeader = ws.addRow(['FIRMAS DIGITALES DE CONFORMIDAD']);
  ws.mergeCells(sigHeader.number, 1, sigHeader.number, 8);
  sigHeader.getCell(1).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  sigHeader.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };

  const sigRowIdx = sigHeader.number + 1;
  ws.getRow(sigRowIdx).height = 58;
  const labelRowIdx = sigRowIdx + 1;
  ws.getRow(labelRowIdx).height = 28;

  const slots = meta.signatureSlots.slice(0, 4);
  const colSpan = Math.floor(8 / Math.max(1, slots.length));

  slots.forEach((slot, idx) => {
    const startCol = idx * colSpan + 1;
    const endCol = idx === slots.length - 1 ? 8 : startCol + colSpan - 1;
    ws.mergeCells(sigRowIdx, startCol, sigRowIdx, endCol);
    ws.mergeCells(labelRowIdx, startCol, labelRowIdx, endCol);

    const sig = record.signatures?.[slot.key];
    const boxCell = ws.getCell(sigRowIdx, startCol);
    boxCell.border = darkBorder;

    const lblCell = ws.getCell(labelRowIdx, startCol);
    lblCell.border = darkBorder;
    lblCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    lblCell.font = { size: 8, bold: true };
    lblCell.value = sig
      ? `${slot.label}\n${sig.name}`
      : `${slot.label}\n(Pendiente de firma)`;

    if (sig?.dataUrl && sig.dataUrl.startsWith('data:image/png;base64,')) {
      try {
        const imgId = wb.addImage({
          base64: sig.dataUrl,
          extension: 'png',
        });
        ws.addImage(imgId, {
          tl: { col: startCol - 1 + 0.15, row: sigRowIdx - 1 + 0.1 },
          ext: { width: 130, height: 48 },
        });
      } catch {
        boxCell.value = `[Firmado por ${sig.name}]`;
      }
    }
  });

  ws.columns = [
    { width: 22 }, { width: 14 }, { width: 22 }, { width: 12 },
    { width: 14 }, { width: 22 }, { width: 12 }, { width: 14 },
  ];

  const buf = await wb.xlsx.writeBuffer();
  downloadBuffer(buf, `${record.correlative || record.code}_${record.date}.xlsx`);
}
