import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ActivityRecord, FormatMetaOverride, OfficialFormRecord, Plan519Item } from '../types';
import { FORMAT_BY_CODE, PH_R_505_TOOLS } from '../data/catalog';
import { AGROMAR_LOGO_DATA_URL } from '../data/agromarLogo';

const MONTHS_ES = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
];

function drawAgromarHeader(
  doc: jsPDF,
  title: string,
  code: string,
  docOrigin: string,
  version: string,
  editionDate: string,
  approvedBy: string
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const usable = pageWidth - margin * 2;

  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.35);
  doc.rect(margin, 10, usable, 20);

  // Left brand box with real Agromar Industrial PNG logo
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, 10, 44, 20, 'FD');
  try {
    doc.addImage(AGROMAR_LOGO_DATA_URL, 'PNG', margin + 3, 11.5, 38, 14);
  } catch {
    doc.setTextColor(21, 128, 61);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('AGROMAR', margin + 22, 19, { align: 'center' });
  }
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('PLANTA HUACHO', margin + 22, 28.5, { align: 'center' });

  // Center title
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const splitTitle = doc.splitTextToSize(title, usable - 104);
  doc.text(splitTitle, margin + 44 + (usable - 104) / 2, 18, { align: 'center' });

  // Right metadata box
  const rx = margin + usable - 60;
  doc.line(rx, 10, rx, 30);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Código: ${code}`, rx + 2, 14.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Doc. Origen: ${docOrigin}`, rx + 2, 19);
  doc.text(`Edición: ${version} | ${editionDate}`, rx + 2, 23.5);
  doc.text(`Aprob.: ${approvedBy}`, rx + 2, 28);
}

export function exportActivitiesPdf(activities: ActivityRecord[], monthLabel: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  drawAgromarHeader(
    doc,
    `PROGRAMA DE ACTIVIDADES DE MANTENIMIENTO - ${monthLabel}`,
    'CONTROL-MTTO',
    'PH-M-005',
    '01',
    new Date().toLocaleDateString('es-PE'),
    'Supervisor Mtto'
  );

  autoTable(doc, {
    startY: 34,
    head: [['N°', 'Actividad a Realizar', 'Inicio', 'Línea', 'Fin', 'Personal Asignado', 'Observación', '% Avance', 'Estado']],
    body: activities.map((a, i) => [
      i + 1,
      a.activity,
      a.startDate,
      a.line,
      a.endDate,
      a.assignedPersonnel.join(' / '),
      a.observation || '-',
      `${typeof a.progress === 'number' ? a.progress : a.status === 'TERMINADO' ? 100 : 0}%`,
      a.status,
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 70 },
      3: { textColor: [185, 28, 28], fontStyle: 'bold' },
      8: { fontStyle: 'bold', halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 8) {
        const val = String(data.cell.raw);
        if (val === 'TERMINADO') data.cell.styles.fillColor = [220, 252, 231];
        else if (val === 'PROCESO') data.cell.styles.fillColor = [254, 240, 138];
        else if (val === 'EMERGENCIA') {
          data.cell.styles.fillColor = [220, 38, 38];
          data.cell.styles.textColor = [255, 255, 255];
        } else if (val === 'PENDIENTE') data.cell.styles.fillColor = [233, 213, 255];
      }
    },
  });

  doc.save(`Programa_Actividades_Agromar_${monthLabel}.pdf`);
}

export function exportPlan519Pdf(
  items: Plan519Item[],
  year: number,
  month: number,
  metaOverride?: FormatMetaOverride
) {
  const monthName = MONTHS_ES[month - 1] || 'MES';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  drawAgromarHeader(
    doc,
    `PLAN DE MANTENIMIENTO PLANTA HUACHO - ${monthName} ${year}`,
    'PH-R-519',
    metaOverride?.docOrigin || 'PH-M-005',
    metaOverride?.version || '00',
    metaOverride?.editionDate || '01/11/2025',
    metaOverride?.approvedBy || 'Genaro Castro'
  );

  autoTable(doc, {
    startY: 34,
    head: [['Item', 'Actividad', 'Línea', 'Días Preventivo', 'Días Correctivo', 'Prev.', 'Corr.', 'Total', '%']],
    body: items.map((it, i) => {
      const p = it.preventiveDays.length;
      const c = it.correctiveDays.length;
      const tot = p + c;
      const pct = it.plannedCount > 0 ? Math.min(100, Math.round((tot / it.plannedCount) * 100)) : 100;
      return [
        i + 1,
        it.activity,
        it.line,
        it.preventiveDays.join(', ') || '-',
        it.correctiveDays.join(', ') || '-',
        p,
        c,
        tot,
        `${pct}%`,
      ];
    }),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [21, 128, 61], textColor: 255 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 105 },
      2: { cellWidth: 28, textColor: [185, 28, 28], fontStyle: 'bold' },
      3: { cellWidth: 32, textColor: [21, 128, 61], fontStyle: 'bold' },
      4: { cellWidth: 32, textColor: [0, 112, 192], fontStyle: 'bold' },
      5: { halign: 'center' },
      6: { halign: 'center' },
      7: { halign: 'center', fontStyle: 'bold' },
      8: { halign: 'center', fillColor: [220, 252, 231], fontStyle: 'bold' },
    },
  });

  doc.save(`PH-R-519_Plan_Mantenimiento_${monthName}_${year}.pdf`);
}

export function exportOfficialFormPdf(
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
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const headerTitle =
    record.code === 'PH-R-513'
      ? `${meta.name}\n${record.payload?.tipoMantenimiento || 'Mantenimiento Preventivo'}`
      : meta.name;

  drawAgromarHeader(
    doc,
    headerTitle,
    meta.code,
    meta.docOrigin,
    meta.version,
    meta.editionDate,
    meta.approvedBy
  );

  // Meta strip
  autoTable(doc, {
    startY: 33,
    body: [
      ['Correlativo:', record.correlative, 'Fecha:', record.date],
      record.code === 'PH-R-513'
        ? ['Línea / Área:', record.line || '-', 'Tipo Mtto:', record.payload?.tipoMantenimiento || 'Mantenimiento Preventivo']
        : ['Línea / Área:', record.line || (record.code === 'PH-R-502' && record.payload?.areaProceso) || '-', 'Equipo:', record.equipment || '-'],
      [
        'Técnicos:',
        record.assignedUserNames && record.assignedUserNames.length > 0
          ? record.assignedUserNames.join(' / ')
          : record.createdByName,
        'Estado:',
        record.status,
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 30 },
      2: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 25 },
    },
  });

  let y = (doc as any).lastAutoTable.finalY + 5;
  const p = record.payload || {};

  if (record.code === 'PH-R-505') {
    const prioridadLabel = p.prioridad === 'CRITICA' ? 'CRÍTICA' : p.prioridad || 'MEDIA';
    const inicioStr = [p.fechaInicio || record.date || '-', p.horaInicio].filter(Boolean).join(' ');
    const finStr = [p.fechaFin || '-', p.horaFin].filter(Boolean).join(' ');
    const hhStr = p.horasHombre !== undefined && p.horasHombre !== '' ? `${p.horasHombre} h` : '-';

    autoTable(doc, {
      startY: y,
      head: [['DATOS DE LA ORDEN DE MANTENIMIENTO (OT)']],
      body: [
        [`Tipo: ${p.tipo || 'PREVENTIVO'}   |   Prioridad: ${prioridadLabel}   |   Línea: ${record.line || p.linea || '-'}`],
        [`Inicio: ${inicioStr}   |   Finalización: ${finStr}   |   Horas Hombre: ${hhStr}`],
        [`Trabajos a realizar: ${p.trabajosARealizar || record.title}`],
        [`Descripción: ${p.descripcionTarea || '-'}`],
      ],
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: { fillColor: [21, 128, 61], textColor: 255 },
    });
    y = (doc as any).lastAutoTable.finalY + 4;

    const repuestos: any[] = Array.isArray(p.repuestos)
      ? p.repuestos.filter((r: any) => String(r?.name || '').trim())
      : [];
    if (repuestos.length > 0) {
      autoTable(doc, {
        startY: y,
        head: [['#', 'Repuesto Utilizado', 'Cant.', 'Unidad', 'Observación']],
        body: repuestos.map((r: any, i: number) => [
          i + 1,
          r.name || '',
          r.quantity ?? '',
          r.unit || 'UND',
          r.notes || '',
        ]),
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [180, 83, 9], textColor: 255 },
        columnStyles: { 0: { halign: 'center', cellWidth: 10 }, 2: { halign: 'center', cellWidth: 16 }, 3: { halign: 'center', cellWidth: 18 } },
      });
      y = (doc as any).lastAutoTable.finalY + 4;
    }

    const selected: string[] = Array.isArray(p.herramientas) ? p.herramientas : [];
    const rows: string[][] = [];
    const toolsForOrder = [...new Set([...PH_R_505_TOOLS, ...selected])];
    for (let i = 0; i < toolsForOrder.length; i += 3) {
      const t1 = toolsForOrder[i] || '';
      const t2 = toolsForOrder[i + 1] || '';
      const t3 = toolsForOrder[i + 2] || '';
      rows.push([
        t1, selected.includes(t1) ? 'X' : '',
        t2, selected.includes(t2) ? 'X' : '',
        t3, selected.includes(t3) ? 'X' : '',
      ]);
    }
    autoTable(doc, {
      startY: y,
      head: [['Herramienta/Insumo', 'X', 'Herramienta/Insumo', 'X', 'Herramienta/Insumo', 'X']],
      body: rows,
      styles: { fontSize: 6.5, cellPadding: 1.2 },
      headStyles: { fillColor: [30, 58, 138], textColor: 255 },
      columnStyles: { 1: { halign: 'center', fontStyle: 'bold' }, 3: { halign: 'center', fontStyle: 'bold' }, 5: { halign: 'center', fontStyle: 'bold' } },
    });
    y = (doc as any).lastAutoTable.finalY + 4;

    if (Array.isArray(p.observaciones) && p.observaciones.length > 0) {
      autoTable(doc, {
        startY: y,
        head: [['#', 'Fecha', 'Hora', 'Realizado por', 'Detalle / Observación']],
        body: p.observaciones.map((o: any, i: number) => [i + 1, o.fecha || '', o.hora || '', o.realizadoPor || '', o.detalle || '']),
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [71, 85, 105], textColor: 255 },
      });
      y = (doc as any).lastAutoTable.finalY + 6;
    }

    const photoSlots = [
      { key: 'inicio', label: 'Inicio (Antes)' },
      { key: 'intermedio', label: 'Intermedio (Durante)' },
      { key: 'final', label: 'Final (Después)' },
    ].filter((s) => Boolean(p.evidenciasFotos?.[s.key]?.dataUrl));

    if (photoSlots.length > 0) {
      if (y > 225) {
        doc.addPage();
        y = 16;
      }
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.text('EVIDENCIAS FOTOGRÁFICAS', 14, y);
      y += 3;
      const boxW = 58;
      const boxH = 40;
      const gap = 4;
      photoSlots.forEach((slot, idx) => {
        const photo = p.evidenciasFotos[slot.key];
        const x = 14 + idx * (boxW + gap);
        doc.setDrawColor(148, 163, 184);
        doc.rect(x, y, boxW, boxH + 8);
        try {
          const fmt = String(photo.dataUrl).includes('image/png') ? 'PNG' : 'JPEG';
          doc.addImage(photo.dataUrl, fmt, x + 1, y + 1, boxW - 2, boxH - 2);
        } catch {
          // ignore broken image
        }
        doc.setFontSize(7);
        doc.setFont('helvetica', 'bold');
        doc.text(slot.label, x + boxW / 2, y + boxH + 4.5, { align: 'center' });
      });
      y += boxH + 14;
    }
  } else if (record.code === 'PH-R-513') {
    const inspList: any[] = Array.isArray(p.inspecciones) ? p.inspecciones : [];
    autoTable(doc, {
      startY: y,
      head: [['UBICACIÓN', 'EQUIPO', 'CONFORME', 'NO CONFORME', 'OBSERVACIONES']],
      body: inspList.map((it) => {
        const isConf = String(it.status || 'CONFORME').toUpperCase() === 'CONFORME';
        return [it.zona || '', it.equipo || '', isConf ? 'C' : '', isConf ? '' : 'NC', it.observacion || ''];
      }),
      styles: { fontSize: 7, cellPadding: 1.5, lineColor: [51, 65, 85], lineWidth: 0.2 },
      headStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center' },
      columnStyles: {
        0: { cellWidth: 38, fontStyle: 'bold' },
        1: { cellWidth: 62 },
        2: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 22, halign: 'center', fontStyle: 'bold', textColor: [220, 38, 38] },
        4: { cellWidth: 'auto' },
      },
      didDrawCell: (data) => {
        if (
          data.section === 'body' &&
          (data.column.index === 2 || data.column.index === 3 || data.column.index === 4) &&
          !String(data.cell.raw || '').trim()
        ) {
          doc.setDrawColor(51, 65, 85);
          doc.setLineWidth(0.2);
          doc.line(
            data.cell.x,
            data.cell.y,
            data.cell.x + data.cell.width,
            data.cell.y + data.cell.height
          );
        }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 5;
  } else {
    const hiddenKeys = new Set(['zonaSeleccionada', 'zonaFiltro', 'tipoMantenimiento']);
    if (record.code === 'PH-R-502') hiddenKeys.add('areaProceso');
    Object.entries(p)
      .filter(([k]) => !hiddenKeys.has(k))
      .forEach(([key, val]) => {
      if (Array.isArray(val) && val.length > 0) {
        if (typeof val[0] === 'string') {
          autoTable(doc, {
            startY: y,
            head: [[key.toUpperCase().replace(/_/g, ' ')]],
            body: [[val.join(', ')]],
            styles: { fontSize: 8, cellPadding: 2 },
            headStyles: { fillColor: [21, 128, 61], textColor: 255 },
          });
        } else if (typeof val[0] === 'object') {
          const cols = Object.keys(val[0]).slice(0, 8);
          autoTable(doc, {
            startY: y,
            head: [cols.map((c) => c.toUpperCase())],
            body: val.map((item: any) => cols.map((c) => (item[c] === undefined || item[c] === null ? '' : String(item[c])))),
            styles: { fontSize: 7, cellPadding: 1.5 },
            headStyles: { fillColor: [30, 58, 138], textColor: 255 },
          });
        }
        y = (doc as any).lastAutoTable.finalY + 4;
      } else if (val !== undefined && val !== null && val !== '' && !Array.isArray(val)) {
        autoTable(doc, {
          startY: y,
          body: [[key.toUpperCase().replace(/_/g, ' '), String(val)]],
          theme: 'grid',
          styles: { fontSize: 8, cellPadding: 2 },
          columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 50 } },
        });
        y = (doc as any).lastAutoTable.finalY + 2;
      }
    });
  }

  // Digital Signatures Box
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y > pageHeight - 48) {
    doc.addPage();
    y = 20;
  }

  const slots = meta.signatureSlots;
  const margin = 12;
  const usable = doc.internal.pageSize.getWidth() - margin * 2;
  const boxW = usable / Math.max(1, slots.length);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('FIRMAS DIGITALES DE CONFORMIDAD', margin, y);
  y += 3;

  slots.forEach((slot, idx) => {
    const x = margin + idx * boxW;
    doc.setDrawColor(100, 116, 139);
    doc.rect(x, y, boxW - 2, 32);

    const sig = record.signatures?.[slot.key];
    if (sig?.dataUrl && sig.dataUrl.startsWith('data:image/')) {
      try {
        doc.addImage(sig.dataUrl, 'PNG', x + 4, y + 2, boxW - 10, 17);
      } catch {
        // ignore invalid image
      }
    }
    doc.setFontSize(7);
    doc.setFont('helvetica', 'bold');
    doc.text(slot.label, x + (boxW - 2) / 2, y + 23, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(sig ? `${sig.name}` : '(Pendiente)', x + (boxW - 2) / 2, y + 27, { align: 'center' });
  });

  doc.save(`${record.correlative || record.code}_${record.date}.pdf`);
}

export function exportActivityPhotosPdf(activity: ActivityRecord) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawAgromarHeader(
    doc,
    'EVIDENCIA FOTOGRÁFICA DE MANTENIMIENTO',
    'PH-MTTO-FOTO',
    'PH-P-509',
    '01',
    new Date().toISOString().slice(0, 10),
    'Supervisor de Mantenimiento'
  );

  autoTable(doc, {
    startY: 33,
    body: [
      ['Actividad:', activity.activity],
      ['Línea / Área:', `${activity.line || '-'}   |   Estado: ${activity.status} (${activity.progress ?? (activity.status === 'TERMINADO' ? 100 : 0)}%)`],
      ['Fechas:', `Inicio: ${activity.startDate || '-'}   |   Fin: ${activity.endDate || '-'}`],
      ['Personal:', (activity.assignedPersonnel || []).join(' / ') || '-'],
    ],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 28 },
    },
  });

  let y = (doc as any).lastAutoTable.finalY + 6;
  const slots: { key: 'inicio' | 'intermedio' | 'final'; title: string }[] = [
    { key: 'inicio', title: '1. FOTO INICIO DEL TRABAJO' },
    { key: 'intermedio', title: '2. FOTO INTERMEDIO / PROCESO' },
    { key: 'final', title: '3. FOTO FINAL / TERMINADO' },
  ];

  const boxW = 186;
  const boxH = 66;
  const x = 12;

  slots.forEach((slot) => {
    const pageH = doc.internal.pageSize.getHeight();
    if (y + boxH + 10 > pageH) {
      doc.addPage();
      y = 16;
    }

    doc.setFillColor(241, 245, 249);
    doc.rect(x, y, boxW, 7, 'F');
    doc.setDrawColor(148, 163, 184);
    doc.rect(x, y, boxW, boxH + 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(slot.title, x + 3, y + 4.8);

    const item = activity.photos?.[slot.key];
    if (item?.dataUrl && item.dataUrl.startsWith('data:image/')) {
      try {
        const format = item.dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(item.dataUrl, format, x + 38, y + 9, 110, boxH - 4, undefined, 'FAST');
      } catch {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.text('(No se pudo renderizar la imagen)', x + boxW / 2, y + 38, { align: 'center' });
      }
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text('Sin foto registrada', x + boxW / 2, y + 38, { align: 'center' });
    }

    y += boxH + 11;
  });

  const safeName = (activity.line || 'tarea').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Evidencia_${safeName}_${activity.startDate || 'fotos'}.pdf`);
}
