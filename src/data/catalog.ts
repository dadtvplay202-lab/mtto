import { OfficialFormMeta, OfficialFormatCode, UserRole } from '../types';

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrador / Supervisor',
  JEFE_PLANTA: 'Jefe de Planta',
  JEFE_PRODUCCION: 'Jefe de Producción',
  JEFE_MTTO: 'Jefe de Mantenimiento',
  SUPERVISOR_MTTO: 'Supervisor de Mantenimiento',
  SUPERVISOR_PROYECTOS: 'Supervisor de Proyectos',
  PLANNER: 'Planner',
  ING_ELECTRONICO: 'Ing. Electrónico',
  INSTRUMENTISTA: 'Instrumentista',
  MECANICO: 'Técnico Mecánico',
  ELECTRICISTA: 'Técnico Electricista',
  ELECTRONICO: 'Técnico Electrónico',
  FRIGORISTA: 'Técnico Frigorista',
  MAQUINISTA: 'Maquinista',
  CALDERISTA: 'Calderista',
  MONTACARGUISTA: 'Montacarguista',
  CALIDAD: 'Aseguramiento de Calidad',
};

export const SUPERVISOR_ROLES: UserRole[] = [
  'ADMIN',
  'JEFE_PLANTA',
  'JEFE_PRODUCCION',
  'JEFE_MTTO',
  'SUPERVISOR_MTTO',
  'SUPERVISOR_PROYECTOS',
  'PLANNER',
  'CALIDAD',
];

export function isAdminUser(user: { role: UserRole; username: string }): boolean {
  return user.role === 'ADMIN' || user.username.toLowerCase() === 'sup_alex';
}

export function isSupervisorUser(user: { role: UserRole; username: string }): boolean {
  return isAdminUser(user) || SUPERVISOR_ROLES.includes(user.role);
}

export const FORMAT_ALLOWED_ROLES: Record<OfficialFormatCode, UserRole[] | 'ALL'> = {
  'PH-R-505': 'ALL',
  'PH-R-502': 'ALL',
  'PH-R-503': ['MECANICO', 'ELECTRICISTA', 'ELECTRONICO', 'ING_ELECTRONICO', 'INSTRUMENTISTA', 'FRIGORISTA'],
  'PH-R-516': ['MECANICO', 'FRIGORISTA', 'CALDERISTA', 'MAQUINISTA'],
  'PH-R-509': ['FRIGORISTA', 'MECANICO'],
  'PH-R-041': ['FRIGORISTA', 'MAQUINISTA', 'CALDERISTA'],
  'PH-R-513': ['MECANICO', 'ELECTRICISTA', 'ELECTRONICO', 'ING_ELECTRONICO', 'INSTRUMENTISTA', 'FRIGORISTA', 'CALDERISTA'],
  'PH-R-508': ['MECANICO', 'MAQUINISTA'],
  'PH-R-504': ['MECANICO', 'ELECTRICISTA', 'ELECTRONICO', 'ING_ELECTRONICO', 'INSTRUMENTISTA', 'FRIGORISTA', 'CALDERISTA'],
  'PH-R-506': ['MECANICO'],
  'PH-R-518': ['MECANICO'],
  'PH-R-514': [], // Solo Supervisores, Jefaturas y Calidad
  'PH-R-515': ['ELECTRICISTA', 'ELECTRONICO', 'ING_ELECTRONICO', 'INSTRUMENTISTA'],
  'PH-R-510': [], // Solo Supervisores y Jefaturas
  'PH-R-511': [], // Solo Supervisores y Jefaturas
  'PH-R-512': [], // Solo Supervisores y Jefaturas
  'PH-R-001': [], // Solo Supervisores y Jefaturas
};

export function getDefaultFormatsForUser(user: {
  role: UserRole;
  username: string;
}): OfficialFormatCode[] {
  if (isSupervisorUser(user)) {
    return OFFICIAL_FORMATS.map((f) => f.code);
  }
  return OFFICIAL_FORMATS.filter((f) => {
    const allowed = FORMAT_ALLOWED_ROLES[f.code];
    return allowed === 'ALL' || allowed.includes(user.role);
  }).map((f) => f.code);
}

export function canAccessFormat(
  code: OfficialFormatCode,
  user: { role: UserRole; username: string; allowedFormats?: OfficialFormatCode[] }
): boolean {
  if (isAdminUser(user)) return true;
  if (Array.isArray(user.allowedFormats)) {
    return user.allowedFormats.includes(code);
  }
  if (isSupervisorUser(user)) return true;
  const allowed = FORMAT_ALLOWED_ROLES[code];
  if (allowed === 'ALL') return true;
  return allowed.includes(user.role);
}

export function isFormVisibleToUser(
  form: { createdById: string; createdByName: string; assignedUserIds?: string[]; assignedUserNames?: string[] },
  user: { id: string; fullName: string; username: string; role: UserRole }
): boolean {
  if (isSupervisorUser(user)) return true;
  if (form.createdById === user.id || form.createdByName === user.fullName) return true;
  if (Array.isArray(form.assignedUserIds) && form.assignedUserIds.includes(user.id)) return true;
  if (Array.isArray(form.assignedUserNames) && form.assignedUserNames.includes(user.fullName)) return true;
  return false;
}

export function canSignSlot(
  slotKey: 'realizado' | 'revisado' | 'calidad' | 'jefeProduccion' | 'gerenteAdmin',
  user: { role: UserRole; username: string }
): boolean {
  if (isAdminUser(user)) return true;
  if (slotKey === 'realizado') return true;
  if (slotKey === 'revisado') {
    return ['SUPERVISOR_MTTO', 'SUPERVISOR_PROYECTOS', 'JEFE_MTTO', 'JEFE_PLANTA'].includes(user.role);
  }
  if (slotKey === 'calidad') {
    return ['CALIDAD', 'JEFE_PLANTA', 'SUPERVISOR_MTTO', 'JEFE_MTTO'].includes(user.role);
  }
  if (slotKey === 'jefeProduccion') {
    return ['JEFE_PRODUCCION', 'JEFE_PLANTA'].includes(user.role);
  }
  if (slotKey === 'gerenteAdmin') {
    return ['JEFE_PLANTA'].includes(user.role);
  }
  return false;
}

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isActivityAssignedToUser(
  assignedPersonnel: string[],
  user: { fullName: string; username: string; role: UserRole },
  allUsers?: { username: string; fullName: string }[]
): boolean {
  if (isSupervisorUser(user)) return true;

  const normUser = normalizeText(user.username);
  const normFull = normalizeText(user.fullName);
  const otherUsernames = new Set(
    (allUsers || [])
      .map((u) => normalizeText(u.username))
      .filter((un) => un && un !== normUser)
  );

  const userTokens = new Set<string>();
  if (normUser.length >= 3) userTokens.add(normUser);

  normFull
    .split(' ')
    .filter((w) => w.length >= 3)
    .forEach((w) => userTokens.add(w));

  return assignedPersonnel.some((person) => {
    const normPerson = normalizeText(person);
    if (!normPerson) return false;

    // 1. Exact username or full name match for this user
    if (normPerson === normUser || normPerson === normFull) return true;

    // 2. If this entry is the exact username of ANOTHER user (e.g. "anthony" vs "palma"), do not match here
    if (otherUsernames.has(normPerson)) return false;

    const personWords = normPerson.split(' ');
    for (const token of userTokens) {
      if (otherUsernames.has(token)) continue;
      if (personWords.includes(token) || normPerson === token) return true;
      // Handle minor typos like "tomy" vs "tommy"
      if (
        token.length >= 4 &&
        personWords.some(
          (pw) => pw.length >= 4 && (pw.startsWith(token.slice(0, 4)) || token.startsWith(pw.slice(0, 4)))
        )
      ) {
        return true;
      }
    }
    return false;
  });
}

export const PLANT_LINES = [
  'LINEA PULPAS/CONCENTRADOS 1',
  'MARACUYA2',
  'NARANJA',
  'LINEA NARANJA 1',
  'NARANJA2',
  'KION',
  'PIÑA',
  'PULPAS',
  'MANDARINA',
  'PLANTA',
  'IQF',
  'IQF FRESA',
  'UNIPEKTIN',
  'ESTANDARIZ',
  'SALA DE CALDERAS',
  'EQUIPOS DE FRIO',
  'COMPOSTAJE',
  'GEOTANQUE',
  'LUCAL',
  'EXTERIORES',
];

export const OFFICIAL_FORMATS: OfficialFormMeta[] = [
  {
    code: 'PH-R-505',
    name: 'FORMATO DE MANTENIMIENTO PREVENTIVO - CORRECTIVO DE EQUIPOS',
    shortName: 'Orden de Mtto Preventivo/Correctivo',
    docOrigin: 'PH-P-501',
    version: '01',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'OPERACION',
    frequency: 'Por trabajo',
    description: 'Orden de trabajo diaria con tipo, línea, descripción, 66 herramientas/insumos y 3 firmas.',
    signatureSlots: [
      { key: 'realizado', label: 'Realizado por (Técnico)' },
      { key: 'revisado', label: 'Revisado por (Supervisor Mtto)' },
      { key: 'calidad', label: 'Rev. Calidad' },
    ],
  },
  {
    code: 'PH-R-502',
    name: 'FORMATO DE LIMPIEZA DE EQUIPOS DESPUÉS DE UN MANTENIMIENTO',
    shortName: 'Limpieza Post-Mantenimiento',
    docOrigin: 'PH-P-506',
    version: '01',
    editionDate: '04/01/2026',
    approvedBy: 'Genaro Castro',
    category: 'OPERACION',
    frequency: 'Después de cada mtto',
    description: 'Verificación de limpieza de equipos, partes intervenidas e insumos utilizados.',
    signatureSlots: [
      { key: 'realizado', label: 'Realizado por' },
      { key: 'revisado', label: 'Verificado por (Supervisor)' },
    ],
  },
  {
    code: 'PH-R-503',
    name: 'PROTOCOLO PUESTA EN FUNCIONAMIENTO DE EQUIPOS',
    shortName: 'Protocolo Puesta en Marcha',
    docOrigin: 'PH-P-509',
    version: '03',
    editionDate: '04/01/2026',
    approvedBy: 'Genaro Castro',
    category: 'OPERACION',
    frequency: 'Por arranque / equipo nuevo',
    description: 'Checklist de 31 puntos (OK / DL / NO): previas, antes de marcha, en vacío y en carga.',
    signatureSlots: [
      { key: 'realizado', label: 'Responsable Técnico' },
      { key: 'revisado', label: 'V°B° Supervisor Mtto' },
    ],
  },
  {
    code: 'PH-R-516',
    name: 'FORMATO DE LUBRICACIÓN PERIÓDICA DE EQUIPOS',
    shortName: 'Lubricación Periódica',
    docOrigin: 'PH-P-501',
    version: '03',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'OPERACION',
    frequency: 'Diaria / Semanal / Semestral',
    description: 'Control mensual (días 01–31) de puntos de lubricación de planta, frío y calderas.',
    signatureSlots: [
      { key: 'realizado', label: 'Técnico Responsable' },
      { key: 'revisado', label: 'Revisado por (Supervisor)' },
    ],
  },
  {
    code: 'PH-R-509',
    name: 'FORMATO DE LIMPIEZA DE LOS EVAPORADORES',
    shortName: 'Limpieza de Evaporadores',
    docOrigin: 'PH-P-507',
    version: '03',
    editionDate: '04/01/2026',
    approvedBy: 'Genaro Castro',
    category: 'OPERACION',
    frequency: 'Mensual',
    description: 'Limpieza de evaporadores en Túnel 1, Cámaras 1–3 y Pre-cámaras 1–2.',
    signatureSlots: [
      { key: 'realizado', label: 'Realizado por (Frigorista)' },
      { key: 'revisado', label: 'Supervisado por' },
    ],
  },
  {
    code: 'PH-R-041',
    name: 'FORMATO DE CONTROL DE TEMPERATURAS',
    shortName: 'Control de Temperaturas (Frío)',
    docOrigin: 'PH-P-004',
    version: '02',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'INSPECCION_BRC',
    frequency: 'Por turno / horario',
    description: 'Registro horario de Pre-cámaras, Cámaras, Túnel, Reefers, Chillers y Torre.',
    signatureSlots: [
      { key: 'realizado', label: 'Realizado por' },
      { key: 'revisado', label: 'Revisado por' },
      { key: 'calidad', label: 'Rev. Calidad' },
    ],
  },
  {
    code: 'PH-R-513',
    name: 'FORMATO INSPECCIÓN SEMANAL DE EQUIPOS',
    shortName: 'Inspección Semanal de Equipos',
    docOrigin: 'PH-P-509',
    version: '02',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'INSPECCION_BRC',
    frequency: 'Semanal',
    description: 'Estado Conforme / No Conforme de todos los equipos por zona de planta.',
    signatureSlots: [
      { key: 'realizado', label: 'VB Técnico de Mantenimiento' },
      { key: 'revisado', label: 'VB Supervisor Mtto' },
      { key: 'calidad', label: 'VB Calidad' },
    ],
  },
  {
    code: 'PH-R-508',
    name: 'FORMATO DE VERIFICACIÓN DE MALLAS Y FILTROS',
    shortName: 'Mallas y Filtros (2x Día)',
    docOrigin: 'PH-M-001',
    version: '02',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'INSPECCION_BRC',
    frequency: '2 veces al día',
    description: 'Verificación al inicio y fin de proceso de mallas (mm/mesh) y filtros de envasado/aceite.',
    signatureSlots: [
      { key: 'realizado', label: 'Realizado por' },
      { key: 'revisado', label: 'Revisado por' },
    ],
  },
  {
    code: 'PH-R-504',
    name: 'FORMATO DE INSPECCIÓN DE SERVICIOS',
    shortName: 'Inspección de Servicios',
    docOrigin: 'PH-P-504',
    version: '01',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'INSPECCION_BRC',
    frequency: 'Semanal (S01–S53)',
    description: 'Pozos de agua, subestación eléctrica, SS.HH., vestuarios, frío y balanza digital.',
    signatureSlots: [
      { key: 'realizado', label: 'Realizado por' },
      { key: 'revisado', label: 'Revisado por' },
    ],
  },
  {
    code: 'PH-R-506',
    name: 'FORMATO DE INSPECCIÓN DE EXTERIORES',
    shortName: 'Inspección de Exteriores',
    docOrigin: 'PH-P-510',
    version: '02',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'INSPECCION_BRC',
    frequency: 'Semanal (S1–S48)',
    description: 'Áreas verdes, drenajes, vías, cañerías, cercos, techos y cisternas (P / R / IP / I / IG).',
    signatureSlots: [
      { key: 'realizado', label: 'Responsable' },
      { key: 'revisado', label: 'Revisado por' },
    ],
  },
  {
    code: 'PH-R-518',
    name: 'FORMATO DE INSPECCIÓN DE INFRAESTRUCTURAS',
    shortName: 'Inspección de Infraestructuras',
    docOrigin: 'PH-P-502',
    version: '00',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'INSPECCION_BRC',
    frequency: 'Semanal (S1–S48)',
    description: 'Paredes, paneles poliuretano, pisos, techos, malla raschel, puertas, luminarias, A/C (P / R / M / I).',
    signatureSlots: [
      { key: 'realizado', label: 'Responsable' },
      { key: 'revisado', label: 'Firma Supervisor' },
    ],
  },
  {
    code: 'PH-R-514',
    name: 'FORMATO INSPECCIÓN DE VIDRIOS Y PLÁSTICOS DUROS',
    shortName: 'Vidrios y Plásticos Duros',
    docOrigin: 'PH-P-503',
    version: '02',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'INSPECCION_BRC',
    frequency: 'Periódica BRC',
    description: 'Inspección BRC de 18 zonas de planta (Conforme / No Conforme + Acción Correctiva).',
    signatureSlots: [
      { key: 'realizado', label: 'Responsable de Inspección' },
      { key: 'revisado', label: 'Revisado por' },
    ],
  },
  {
    code: 'PH-R-515',
    name: 'CONTROL DE LIMPIEZA DE LUMINARIAS',
    shortName: 'Control de Luminarias (1–448)',
    docOrigin: 'PH-P-503',
    version: '02',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'INSPECCION_BRC',
    frequency: 'Periódica BRC',
    description: 'Control de las 448 luminarias por zona (OK, Falta Pant., Falta 1/2, Quem. 1/2).',
    signatureSlots: [
      { key: 'realizado', label: 'Realizado por' },
      { key: 'revisado', label: 'Revisado por' },
    ],
  },
  {
    code: 'PH-R-510',
    name: 'FORMATO DE MOVIMIENTO DE EQUIPOS DENTRO DE PLANTA',
    shortName: 'Movimiento de Equipos',
    docOrigin: 'PH-P-508',
    version: '00',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'ACTIVOS_PERSONAL',
    frequency: 'Por movimiento',
    description: 'Registro de traslado interno/externo de maquinaria, área, cantidad y responsables.',
    signatureSlots: [
      { key: 'realizado', label: 'Encargado de Operación' },
      { key: 'revisado', label: 'Autorizado / Supervisado' },
    ],
  },
  {
    code: 'PH-R-511',
    name: 'FORMATO DE COMPRA DE EQUIPOS NUEVOS / SEGUNDO USO',
    shortName: 'Compra de Equipos',
    docOrigin: 'PH-P-511',
    version: '00',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'ACTIVOS_PERSONAL',
    frequency: 'Por adquisición',
    description: 'Ficha de compra (Nuevo/Usado), MCA, MOP, especificaciones de motor y 4 firmas.',
    signatureSlots: [
      { key: 'jefeProduccion', label: 'Jefe de Producción' },
      { key: 'calidad', label: 'Jefe de Calidad' },
      { key: 'revisado', label: 'Jefe de Mantenimiento' },
      { key: 'gerenteAdmin', label: 'Gerente Administrativo' },
    ],
  },
  {
    code: 'PH-R-512',
    name: 'FORMATO DE SELECCIÓN Y MANTENIMIENTO DE EQUIPOS',
    shortName: 'Selección y Mtto de Equipos',
    docOrigin: 'PH-P-505',
    version: '01',
    editionDate: '01/04/2026',
    approvedBy: 'Genaro Castro',
    category: 'ACTIVOS_PERSONAL',
    frequency: 'Por selección / ingreso',
    description: 'Evaluación técnica de equipo (Nuevo/Usado/Mtto), voltaje, intensidad, potencia y firmas.',
    signatureSlots: [
      { key: 'jefeProduccion', label: 'Jefe de Producción' },
      { key: 'calidad', label: 'Jefe de Calidad' },
      { key: 'revisado', label: 'Jefe de Mantenimiento' },
    ],
  },
  {
    code: 'PH-R-001',
    name: 'REGISTRO DE CONTROL DE ASISTENCIA',
    shortName: 'Control de Asistencia / Charlas',
    docOrigin: 'PH-P-002',
    version: '02',
    editionDate: '15/12/2025',
    approvedBy: 'Genaro Castro',
    category: 'ACTIVOS_PERSONAL',
    frequency: 'Por reunión / charla',
    description: 'Registro de charla diaria, capacitación o inducción con lista de asistentes y firmas.',
    signatureSlots: [
      { key: 'realizado', label: 'Firma del Instructor' },
      { key: 'revisado', label: 'V°B° Supervisor' },
    ],
  },
];

export const FORMAT_BY_CODE: Record<OfficialFormatCode, OfficialFormMeta> = OFFICIAL_FORMATS.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<OfficialFormatCode, OfficialFormMeta>
);

// PH-R-505: Exact 66 tools & supplies from official Excel
export const PH_R_505_TOOLS = [
  'MAQUINA DE SOLDAR TIG', 'ALICATE DE PINZA', 'PEGAMENTO TEROKAL',
  'TRONZADORA', 'JUEGO DE LLAVES mm / pulg', 'PEGAMENTO TUBO PVC',
  'AMOLADORA 4.1/2"', 'JUEGO DE LLAVES HALLEN', 'SILICONA GRIS',
  'AMOLADORA 7.1/2"', 'JUEGO DE LLAVES TORX', 'SILICONA TRANSP SIKA',
  'DISCO DE CORTE 4.1/2" - 7"', 'JUEGO DE DADOS mm / pulg', 'POLIURETANO AyB',
  'CARETA DE ESMERIL', 'JUEGO DE DESTORNILLADORES', 'DUNLOPILLO 1" , 2"',
  'CARETA DE SOLDAR', 'PINZA AMPERIMETRICA', 'CINTA AISLANTE 3M',
  'GUANTES DE CUERO', 'MULTIMETRO DIGITAL', 'CINTILLO PVC "',
  'ALICATE UNIVERSAL', 'MEGOMETRO DIGITAL', 'CINTA TEFLON 1/2" - 3/4"',
  'ALICATE DE CORTE', 'TELUROMETRO', 'TRAPO INDUSTRIAL',
  'PERNO ACERO INOX 1/4"', 'PERNO FIERRO 3/16"', 'TALADRO ELECTRICO 1/2"',
  'PERNO ACERO INOX 5/16"', 'PERNO FIERRO 1/4"', 'SOLDADURA INOX 3/32"',
  'PERNO ACERO INOX 3/8"', 'PERNO FIERRO 5/16"', 'VARILLA DE APORTE 1/16"',
  'HOJA DE SIERRA', 'PERNO FIERRO 3/8"', 'APLICADOR DE SILICONA',
  'PINTURA EPOXICA', 'PINTURA ESMALTE', 'PINTURA ANTICORROSIVO',
  'PINTURA TRAFICO', 'THINER ESTÁNDAR / ACRILICO', 'MASILLA EPOXICA',
  'RODAMIENTOS', 'WINCHA 5 / 8 Metros', 'ESPATULA DE 3"',
  'CABLE UTP', 'CABLE THW 90', 'CABLE NYY',
  'CABLE BARRYFLEX', 'CABLE VULCANIZADO', 'TERMINAL OJAL',
  'MALLA RASCHEL', 'SOLDADURA CELLOCORD 1/8" - 3/32"', 'PERNO AUTO PERFORANTE',
  'RETENES', 'SIERRA COPA METALICA 22mm', 'JUEGO DE MACHOS Pulg',
  'DISCO DESBASTE 4.1/2" / 7"', 'DISCO FLAP 4.1/2"', 'OTROS MATERIALES',
];

// PH-R-502: Exact lists from official Excel
export const PH_R_502_EQUIPMENTS = [
  'MEZZANINE DE ABASTECIMIENTO', 'ELEVADOR DE CANGUILONES N.01', 'LAVADORA DE ESCOBILLAS #1', 'LAVADORA DE ESCOBILLAS #2',
  'MESA DE SELECCION N.01', 'TRANSPORTADOR TERMOMECANICO', 'MAQUINA PULPEADORA', 'MAQUINA PASADORA IFIND',
  'MAQUINA REFINADORA IFIND', 'TRANSPORTADOR HELICOIDAL N.01, N.02, N.03 Y N.04', 'MAQUINA ESTRUJADORA N.01', 'MAQUINA ESTRUJADORA N.02',
  'MAQUINA CENTRIFUGA N.01', 'MAQUINA CENTRIFUGA N.02', 'CONCENTRADOR UNIPEKTIN', 'PASTEURIZADOR SIMINOX',
  'BOMBA DE TRASEGADO DE JUGO CON SEMILLA', 'CONTHERM ALFA LAVAL', 'VOTATOR', 'B.B N.1 TANQUE ESTANDARIZADO',
  'B.B N.2 TANQUE ESTANDARIZADO', 'B.B N.3 TANQUE ESTANDARIZADO', 'B.B N.4 TANQUE ESTANDARIZADO', 'ICE GEN',
  'ENVASADORA ASEPTICA', 'VOLCADOR DE BINES', 'TINA DE DESINFECCION', 'LAVADORA DE ESCOBILLAS N.01 (NARANJA)',
  'ELEVADOR MODULAR N.01', 'TINA DE FLORENTINO', 'CALIBRADOR', 'EXTRACTORA EXZEL',
  'ZARANDA - NARANJA', 'CENTRIFUGA WESTFALIA N.01', 'CENTRIFUGA WESTFALIA N.02', 'MAQUINA PULIDORA',
  'TANQUE DE ALMACENAMIENTO', 'TRANSPORTADOR HELICOIDAL TOLVA - NARANJA', 'FAJA DE SELECCION - KION', 'ELEVADOR N.01 - KION',
  'TINA DE DESINFECCION - KION', 'LAVADORA DE ESCOBILLAS - KION', 'TERMOMECANICO - KION', 'LAVADORA ROTATIVA - KION',
  'PRENSA - KION', 'MOLINO - KION', 'ZARANDA - KION', 'TRANSP. HELICOIDAL - KION', 'DECANTADOR - KION',
];

export const PH_R_502_PARTS = [
  'ESTRUCTURA DE LA MAQUINA', 'SOPORTES DE LA MAQUINA', 'BASE DE MOTORES ELECTRICOS', 'HELICES DE TRANSPORTADOR',
  'GUARDA DE MOTOR', 'GUARDA DE CADENA', 'INTERIOR DE LA MAQUINA', 'BANDA DE PVC',
  'GUARDA DE FAJAS', 'GUARDAS DE MAQUINA', 'ZONA DE ALOJAMIENTO DE CHUMACERAS', 'ZONA DE ALOJAMIENTO DE BOMBA',
];

export const PH_R_502_MATERIALS = [
  'TRAPO INDUSTRIAL', 'DETERGENTE', 'GEL DECAPANTE', 'AGUA', 'GUANTES',
  'ESPONJA VERDE', 'ESCOBAS', 'RECOGEDOR', 'JALADOR DE PVC', 'ESCOBILLA', 'OTROS INSUMOS',
];

// PH-R-503: Exact 31 checklist items grouped by stage
export const PH_R_503_SECTIONS: { section: string; items: { num: number; text: string }[] }[] = [
  {
    section: 'COMPROBACIONES PREVIAS',
    items: [
      { num: 1, text: 'COMPROBAR EL CORRECTO MONTAJE DE LA MAQUINA' },
      { num: 2, text: 'COMPROBAR LA CONEXIÓN ELECTRICA' },
      { num: 3, text: 'COMPROBAR LA CONEXIÓN A TIERRA' },
      { num: 4, text: 'COMPROBAR LA PARTE MECANICA' },
      { num: 5, text: 'COMPROBAR DISPOSITIVOS DE SEGURIDAD (SENSORES, PULSADORES DE EMERGENCIA)' },
      { num: 6, text: 'COMPROBAR LAS PRESIONES DE INICIO' },
      { num: 7, text: 'COMPROBAR LA TEMPERATURA INICIAL' },
      { num: 8, text: 'COMPROBAR LAS RPM DEL MOTOR' },
      { num: 9, text: 'COMPROBAR EL SENTIDO DE GIRO DEL MOTOR ELECTRICO' },
      { num: 10, text: 'COMPROBAR LOS PARAMETROS DE CONTROL DEL EQUIPO (SET POINT)' },
    ],
  },
  {
    section: 'ANTES DE LA PUESTA EN MARCHA',
    items: [
      { num: 12, text: 'VERIFICAR LAS CONEXIONES DEL MOTOR ELECTRICO' },
      { num: 13, text: 'VERIFICAR EL CIRCUITO DE PROTECCION ELECTRICA DEL MOTOR' },
      { num: 14, text: 'VERIFICAR LOS AJUSTES Y TORQUE DE LOS PERNOS DE LOS EQUIPOS' },
      { num: 15, text: 'VERIFICAR LA CONEXIÓN CORRECTA DE LA PUESTA A TIERRA' },
      { num: 16, text: 'VERIFICAR LAS PRESIONES (PSI, BAR, Kpa)' },
      { num: 17, text: 'VERIFICAR LAS TEMPERATURAS (°K, °C, °F)' },
    ],
  },
  {
    section: 'PUESTA EN MARCHA EN VACIO',
    items: [
      { num: 20, text: 'VERIFICAR PRESIONES DE ACEITE, AIRE, VAPOR (PSI, BAR, KPA)' },
      { num: 21, text: 'VERIFICAR PULSADORES DE MARCHA, PARADA, PARO DE EMERGENCIA' },
      { num: 22, text: 'VERIFICAR EL CIRCUITO DE ENCLAVAMIENTO' },
      { num: 23, text: 'VERIFICAR EL VOLTAJE DE FASES (R, S, T + PE)' },
      { num: 24, text: 'VERIFICAR LA CORRIENTE ELECTRICA DE LAS FASES (R, S, T)' },
    ],
  },
  {
    section: 'PUESTA EN MARCHA EN CARGA',
    items: [
      { num: 26, text: 'VERIFICAR SI HAY FUGA DE FLUIDOS EN EL SISTEMA' },
      { num: 27, text: 'VERIFICAR EL CIRCUITO DE ENCLAVAMIENTO' },
      { num: 28, text: 'VERIFICAR TEMPERATURAS (°K, °C, °F)' },
      { num: 29, text: 'VERIFICAR LA CORRIENTE ELECTRICA DE LAS FASES (R, S, T)' },
      { num: 30, text: 'VERIFICAR LAS CUCHILLAS DE CORTE' },
      { num: 31, text: 'VERIFICACION FINAL DE CARRERA' },
    ],
  },
];

// PH-R-509: Evaporators
export const PH_R_509_EVAPORATORS = [
  'EVAPORADORES TUNEL 1',
  'EVAPORADORES CAMARA 1',
  'EVAPORADORES CAMARA 2',
  'EVAPORADORES CAMARA 3',
  'EVAPORADOR PRE CAMARA 1',
  'EVAPORADOR PRE CAMARA 2',
];
export const PH_R_509_PARTS = [
  'ESTRUCTURA DEL EVAPORADOR',
  'DIFUSORES DE AIRE',
  'ASPAS DEL VENTILADOR',
  'INTERIOR DEL EVAPORADOR',
  'BANDEJA RECOLECTORA DE LIQUIDO',
];
export const PH_R_509_MATERIALS = [
  'TRAPO INDUSTRIAL', 'ESPONJA VERDE', 'DETERGENTE', 'AGUA', 'BALDE 50 L', 'ESCOBILLA', 'LENTES', 'GUANTES',
];

// PH-R-041: Cold equipment columns
export const PH_R_041_COLUMNS = [
  'PRE-CÁMARA #1',
  'CÁMARA CONGEL. #1',
  'TÚNEL CONGEL.',
  'REEFER #1',
  'REEFER #2',
  'REEFER #3',
  'CHILLER #1',
  'CHILLER #2',
  'AGUA CHILLER',
  'AGUA TORRE',
  'PRE-CÁMARA #2',
  'CÁMARA CONGEL. #2',
  'CÁMARA CONGEL. #3',
];

// PH-R-508: Meshes & Filters
export const PH_R_508_ITEMS = [
  { group: 'MALLAS', name: 'CENTRIFUGA #1', spec: '19 MM' },
  { group: 'MALLAS', name: 'CENTRIFUGA #2', spec: '19 MM' },
  { group: 'MALLAS', name: 'PULPEADORA (MARACUYA)', spec: '1 MM' },
  { group: 'MALLAS', name: 'PULPEADORA (MANGO)', spec: '1.5 MM' },
  { group: 'MALLAS', name: 'PASADORA IFIND', spec: '1.2 MM' },
  { group: 'MALLAS', name: 'REFINADORA IFIND', spec: '0.5 MM' },
  { group: 'MALLAS', name: 'ZARANDA VIBRATORIA', spec: 'MALLA MESH 150' },
  { group: 'MALLAS', name: 'SISTEMA MOLINO/TAMIZ', spec: 'MALLA MESH 150' },
  { group: 'FILTROS', name: 'FILTRO AREA ENVASADO #1', spec: '1.5 MM' },
  { group: 'FILTROS', name: 'FILTRO AREA ENVASADO #2', spec: '1.5 MM' },
  { group: 'FILTROS', name: 'FILTRO AREA ENVASADO #3', spec: '1.5 MM' },
  { group: 'FILTROS', name: 'FILTRO ICE GEN', spec: '1.5 MM' },
  { group: 'ACEITE NARANJA', name: 'FILTRO TANQUE FLORENTINO', spec: 'VERIF.' },
  { group: 'ACEITE NARANJA', name: 'FILTRO DE EMBUDO', spec: 'VERIF.' },
];

// PH-R-504: Services inspection
export const PH_R_504_GROUPS: { service: string; points: string[] }[] = [
  { service: 'POZOS DE AGUA', points: ['BOMBA DE SUCCION DE POZO', 'TANQUE DE RESERVORIO', 'RADARES DE CONTROL DE NIVEL', 'VALVULAS DE CONTROL', 'TUBERIA DE ABASTECIMIENTO', 'SISTEMA DE CLORINACION AUTOMATICO'] },
  { service: 'TRANSFORMADORES SUB ESTACION ELECTRICA', points: ['BORNES DE MEDIA Y BAJA TENSION', 'NIVELES DE ACEITE', 'FUGAS DE CORRIENTE A TIERRA', 'EMPAQUES DE LOS TRANSFORMADORES'] },
  { service: 'SERVICIOS HIGIENICOS', points: ['FUGAS DE AGUA EN TANQUES DE INODORO', 'FUGAS DE AGUA EN TUBO DE ABASTO', 'ACCESORIOS PARA INODOROS', 'GRIFOS DE LAVADORES DE MANOS', 'ACCESORIOS PARA LAVADORES DE MANOS'] },
  { service: 'VESTUARIOS', points: ['ESTADO DE LOS CASILLEROS', 'ESTADO DE PUERTAS DE CASILLEROS', 'FISURAS EN PUERTAS DE CASILLEROS'] },
  { service: 'EQUIPOS DE FRIO', points: ['ESTRUCTURA METALICA DE LOS EQUIPOS', 'FUNCIONAMIENTO DEL COMPRESOR', 'MOTORES DEL CONDENSADOR', 'FUNCIONAMIENTO DEL EVAPORADOR', 'FUGAS DE GAS EN EL CIRCUITO'] },
  { service: 'BALANZA DIGITAL', points: ['CALIBRACION', 'VERIFICACION DE CELDAS DE CARGA', 'VERIFICACION DE CAJA DE CONEXIONES', 'LIMPIEZA DE ZONA DE CELDAS DE CARGA'] },
];

// PH-R-506: Exteriors inspection
export const PH_R_506_ITEMS = [
  'Areas verdes y jardines', 'Drenajes de evacuación de aguas', 'Vías de circulación externas',
  'Cañerias de agua', 'Iluminación externa', 'Paredes', 'Carpintería metálica',
  'Carpintería en madera', 'Muros y estructuras', 'Techos y cubiertas',
  'Vías de circulación y estacionamiento', 'Cercos perimetrales', 'Cisternas de agua',
];

// PH-R-518: Infrastructure inspection
export const PH_R_518_ITEMS = [
  'Paredes de ladrillo', 'Paredes paneles poliuretano', 'Pisos de ceramicos', 'Piso de cemento',
  'Techos', 'Cobertor Malla raschel', 'Cielo raso', 'Puertas',
  'Iluminarias', 'Insectocutores', 'Aires acondicionados', 'Ventiladores / Extractores',
];

// PH-R-513: Weekly equipment inspection by zone
export const PH_R_513_ZONES: { zone: string; equipments: string[] }[] = [
  {
    zone: 'EXTERIORES DE NAVES DE PROCESO',
    equipments: [
      'COMPRESOR DE CAMARA', 'COMPRESOR DE TUNEL DE CONGELAMIENTO', 'COMPRESOR DE PRE-CÁMARA',
      'CALDERA ECLIPSE', 'CALDERA DISTRAL', 'TANQUE DE GLP', 'TOLVA DE DESECHOS',
      'SUB ESTACION ELECTRICA', 'COMPRESOR ATLAS COPCO', 'COMPRESOR SULLAIR',
      'TANQUES DE ABLANDAMIENTO', 'CHILLER #1', 'CHILLER #2',
      'BOMBA DE AGUA CRUDA #1', 'BOMBA DE AGUA CRUDA #2', 'BOMBA DE AGUA BLANDA #1', 'BOMBA DE AGUA BLANDA #2',
    ],
  },
  {
    zone: 'MARACUYA / MANGO',
    equipments: [
      'LAVADORA ROTATIVA', 'ELEVADOR DE CANGUILONES', 'LAVADORA DE ESCOBILLAS #1', 'LAVADORA DE ESCOBILLAS #2',
      'FAJA DE SELECCIÓN DE MM.PP', 'TRANSPORTADOR TERMOMECANICO', 'MAQUINA PULPEADORA', 'BOMBA DE MÁQUINA PULPEADORA',
      'MAQUINA PASADORA IFIND', 'MAQUINA REFINADORA IFIND', 'BOMBA DE MAQUINA REFINADORA',
      'MAQUINA ESTRUJADORA #1', 'MAQUINA ESTRUJADORA #2', 'MAQUINA CENTRIFUGA #1', 'MAQUINA CENTRIFUGA #2',
      'ELEVADOR DE BANDA MODULAR', 'BOMBA DE TRASEGADO DE JUGO CON SEMILLA', 'SEPARADORA ALFA LAVAL',
      'TRANSPORTADOR HELICOIDAL #1', 'TRANSPORTADOR HELICOIDAL #2', 'TRANSPORTADOR HELICOIDAL #3',
      'TRANSPORTADOR HELICOIDAL #4', 'TRANSPORTADOR HELICOIDAL #5',
    ],
  },
  {
    zone: 'EQUIPOS DE PROCESOS CONCURRENTES',
    equipments: [
      'CONTHERM', 'VOTATOR', 'PASTEURIZADOR SIMINOX', 'HOMOGENEIZADOR',
      'TANQUE DE ALMACENAMIENTO #1', 'TANQUE DE ALMACENAMIENTO #2', 'TANQUE DE ALMACENAMIENTO #3',
      'TANQUE DE ALMACENAMIENTO #4', 'TANQUE DE ALMACENAMIENTO #5', 'CONCENTRADOR UNIPEKTIN', 'EVAPORADOR TASTE', 'ENVASADORA ASEPTICA ELPO',
    ],
  },
  {
    zone: 'LINEA DE KION',
    equipments: [
      'FAJA DE SELECCIÓN', 'TRANSPORTADOR HELICOIDAL', 'LAVADORA ROTATIVA', 'LAVADORA DE ESCOBILLAS',
      'PELADORA DE KION', 'TINA DE DESINFECCION + ELEVADOR', 'TRANSPORTADOR TERMOMECANICO',
      'ELEVADOR DE BANDA MODULAR', 'MOLINO DE MARTILLO', 'PRENSA HIDRAULICA',
      'DECANTER HORIZONTAL', 'ZARANDA VIBRATORIA', 'TANQUE DE ALMACENAMIENTO',
    ],
  },
  {
    zone: 'LINEA DE NARANJA',
    equipments: [
      'VOLCADOR DE BINES 1', 'VOLCADOR DE BINES 2', 'TINA DE DESINFECCION + ELEVADOR', 'LAVADORA DE ESCOBILLAS',
      'ELEVADOR DE BANDA MODULAR', 'SILO PULMON', 'ELEVADOR DE POLINES', 'CALIBRADOR',
      'FAJA SALIDA CALIBRADOR 1', 'FAJA SALIDA CALIBRADOR 2', 'FAJA SALIDA CALIBRADOR 3',
      'EXTRACTORA EXZEL #1', 'EXTRACTORA EXZEL #2', 'EXTRACTORA EXZEL #3',
      'EXTRACTORA EXZEL #4', 'EXTRACTORA EXZEL #5', 'EXTRACTORA EXZEL #6',
      'FAJA INCLINADA 1', 'FAJA RECUPERACION FRUTA', 'FAJA RETORNO SILO PULMON',
      'TRANSP. EMULSION ACUOSA', 'TRANSP. DE PIELES', 'TRANSP. DE DESECHOS',
      'TANQUE ALMACENAMIENTO', 'SISTEMA MOLINO-TAMIZ', 'CENTRIFUGA CONCENTRADORA', 'MAQUINA PULIDORA',
      'SISTEMA FILTROS + BOMBA', 'TANQUE FLORENTINO', 'VOLCADOR HIDRAULICO CAMIONES',
      'ELEVADOR CANGUILONES INOX', 'FAJA TRANSPORTADORA #1', 'FAJA TRANSPORTADORA #2', 'FAJA TRANSPORTADORA #3',
    ],
  },
];

// PH-R-514: Glass and hard plastics zones
export const PH_R_514_ZONES = [
  'Recepción de Materia Prima', 'Almacén de Materia Prima', 'Almacenes de Insumos', 'Almacén Principal',
  'Abastecimiento', 'Extracción', 'Estandarizado', 'Pasteurización', 'Esterilización',
  'Concentración', 'Envasadora', 'Envasado Aséptico', 'Túnel de Congelamiento', 'Pre-Cámara',
  'Cámara de Producto Terminado', 'Almacén Producto Terminado', 'Oficinas Administrativas', 'Otras Áreas',
];

// PH-R-515: Luminaires ranges (all 448 luminaires grouped by zone from official Excel)
export const PH_R_515_ZONES: { zone: string; from: number; to: number }[] = [
  { zone: 'ABASTECIMIENTO (CAMPANA)', from: 1, to: 6 },
  { zone: 'ALMACEN DE MM.PP PROVISIONAL (CAMPANA)', from: 7, to: 11 },
  { zone: 'EXTRACCION', from: 12, to: 32 },
  { zone: 'ESTANDARIZADO', from: 33, to: 60 },
  { zone: 'ENVASADO', from: 61, to: 72 },
  { zone: 'LABORATORIO FISICO-QUIMICO (LED)', from: 73, to: 80 },
  { zone: 'CONCENTRADO', from: 81, to: 93 },
  { zone: 'ALMACEN PP.TT', from: 94, to: 111 },
  { zone: 'ALMACEN PP.TT (CAMPANA)', from: 112, to: 139 },
  { zone: 'TRATAMIENTO DE AGUA', from: 140, to: 157 },
  { zone: 'TOPICO / REUNIONES / OF. ALMACEN', from: 158, to: 163 },
  { zone: 'VESTUARIOS Y SS.HH', from: 164, to: 176 },
  { zone: 'PLANTA DE GNC', from: 177, to: 184 },
  { zone: 'GARITA / SEGURIDAD / LUCHA CONTRA INCENDIOS', from: 185, to: 191 },
  { zone: 'EFLUENTES Y SALA DE SOPLADORES', from: 192, to: 199 },
  { zone: 'ALMACEN BOLSAS / CALDERAS / TALLER / MAT. DIRECTOS', from: 200, to: 211 },
  { zone: 'ALMACEN MM.PP #2 (CAMPANA LED)', from: 212, to: 220 },
  { zone: 'PRE-CAMARA / CAMARA / TUNEL DE CONGELAMIENTO', from: 221, to: 238 },
  { zone: 'OF. BALANZA / ALMACEN TALLER / QUIMICOS / LOGISTICA', from: 239, to: 263 },
  { zone: 'ALMACEN PRINCIPAL MM.PP Y AREA TECHADA', from: 264, to: 288 },
  { zone: 'ILUMINACION EXTERIOR E INTERIOR (REFLECTORES)', from: 289, to: 344 },
  { zone: 'SALA COMPRESORES / SS.HH / COMEDOR / OFICINAS / SUBESTACION', from: 345, to: 388 },
  { zone: 'SEGUNDO PISO (ESCALERA, PASADIZO, AUDITORIO, LABORATORIOS)', from: 389, to: 444 },
  { zone: 'TERCER PISO (AUDITORIO)', from: 445, to: 448 },
];

// PH-R-516: Core lubrication schedule points from official Excel
export const PH_R_516_POINTS: { equipment: string; point: string; freq: 'D' | 'S' | 'M' | 'SEM' }[] = [
  { equipment: 'LAVADORA ROTATIVA', point: 'CHUMACERAS DE PIE', freq: 'S' },
  { equipment: 'LAVADORA ROTATIVA', point: 'PIÑONES Y CADENA DE TRANSMISIÓN', freq: 'S' },
  { equipment: 'LAVADORA ROTATIVA', point: 'MOTOREDUCTOR', freq: 'SEM' },
  { equipment: 'ELEVADOR DE CANGUILONES', point: 'CHUMACERAS / PIÑONES / CADENA', freq: 'S' },
  { equipment: 'LAVADORA DE ESCOBILLAS #1', point: 'CHUMACERAS / PIÑONES / CADENA', freq: 'S' },
  { equipment: 'LAVADORA DE ESCOBILLAS #2', point: 'CHUMACERAS / PIÑONES / CADENA', freq: 'S' },
  { equipment: 'FAJA DE SELECCIÓN DE MM.PP', point: 'CHUMACERAS DE PIE Y PARED / CADENA', freq: 'S' },
  { equipment: 'TRANSPORTADOR TERMOMECÁNICO', point: 'CHUMACERAS / PIÑONES / CADENA', freq: 'S' },
  { equipment: 'MAQUINA PULPEADORA', point: 'CHUMACERAS DE PIE', freq: 'S' },
  { equipment: 'BOMBA DE MAQUINA PULPEADORA', point: 'SELLO MECÁNICO', freq: 'D' },
  { equipment: 'MAQUINA PASADORA IFIND', point: 'SISTEMA ROTATIVO', freq: 'D' },
  { equipment: 'MAQUINA REFINADORA IFIND', point: 'SISTEMA ROTATIVO', freq: 'D' },
  { equipment: 'BOMBA DE MAQUINA REFINADORA', point: 'SELLO MECÁNICO ROTATIVO', freq: 'D' },
  { equipment: 'TRANSPORTADOR HELICOIDAL #1 - #5', point: 'CHUMACERAS / PIÑONES / CADENA', freq: 'S' },
  { equipment: 'MAQUINA ESTRUJADORA #1 y #2', point: 'CHUMACERAS BIPARTIDAS / PIÑONES SINCR.', freq: 'S' },
  { equipment: 'MAQUINA CENTRIFUGA #1 y #2', point: 'CHUMACERAS BIPARTIDAS / CADENA', freq: 'S' },
  { equipment: 'SEPARADORA ALFA LAVAL', point: 'CAJA REDUCTORA', freq: 'SEM' },
  { equipment: 'TANQUES ALMACENAMIENTO #1 - #5', point: 'SELLO MECÁNICO BOMBA TRASEGADO', freq: 'D' },
  { equipment: 'CONTHERM ALFA LAVAL', point: 'CUERPOS #1, #2, #3 RODAM. 6207-2RSH/C3', freq: 'SEM' },
  { equipment: 'VOTATOR', point: 'CAJA REDUCTORA', freq: 'SEM' },
  { equipment: 'PASTEURIZADOR SIMINOX', point: 'MOTOREDUCTORES', freq: 'SEM' },
  { equipment: 'CONCENTRADOR UNIPEKTIN', point: 'SELLOS MECANICOS INOX 22MM', freq: 'D' },
  { equipment: 'CONCENTRADOR UNIPEKTIN', point: 'CAJA REDUCTORA P1, P11 Y P15', freq: 'SEM' },
  { equipment: 'MAQUINA ENVASADORA ELPO', point: 'VALVULAS DE LLENADO', freq: 'SEM' },
  { equipment: 'LINEA KION (PELADORA / MOLINO / PRENSA / DECANTER)', point: 'CHUMACERAS / PIÑONES / CADENA / HIDRAULICA', freq: 'S' },
  { equipment: 'LINEA NARANJA (VOLCADORES / CALIBRADOR / EXZEL)', point: 'CHUMACERAS INOX / CADENAS / BOMBAS', freq: 'S' },
  { equipment: 'CHILLER #1', point: 'SELLO MECANICO BOMBA LOWARA', freq: 'D' },
  { equipment: 'CHILLER #2', point: 'SELLO MECANICO BOMBA INOX 22MM', freq: 'D' },
  { equipment: 'TORRE DE ENFRIAMIENTO DECSA', point: 'CAJA REDUCTORA BOMBAS RECIRCULACION', freq: 'SEM' },
  { equipment: 'CALDERAS - BOMBAS DE AGUA', point: 'CAJA REDUCTORA BOMBAS RECIRCULACION', freq: 'SEM' },
];

export const PH_R_510_MACHINE_TYPES = [
  'PULPEADORA', 'FAJA TRANSP', 'CENTRIFUGA', 'ZARANDA', 'ELEVADOR', 'VOLCADOR',
  'LAVADORA DE ESCOBILLAS', 'ESTRUJADORA', 'LAVADORA ROTATIVA', 'MOTOR ELECTRICO',
  'ELECTROBOMBA', 'MOTORREDUCTOR', 'MONTACARGA', 'MEZZANINE', 'DESINTEGRADOR',
  'VOTATOR (EJE)', 'CONTHERM (EJE)', 'VOLCADOR DE BINES',
];
