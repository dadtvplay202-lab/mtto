import type { AppDatabase } from '../types';

export const RENAMED_LINE = 'LINEA PULPAS/CONCENTRADOS 1';
export const RENAMED_ORANGE_LINE = 'LINEA NARANJA 1';
const LINE_RENAMES: [RegExp, string][] = [
  [/\bMARACUYA1\b/gi, RENAMED_LINE],
  [/\bNARANJA1\b/gi, RENAMED_ORANGE_LINE],
];
const IDENTIFIER_FIELD = /(^id$|id$|^code$|code$|url$|dataurl$|password$|key$)/i;

export function dedupeLineNames(lines: string[]): string[] {
  const seen = new Set<string>();
  return lines.filter((line) => {
    const key = line.trim().replace(/\s+/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Renames saved line labels, including text inside older format payloads. */
export function renameLegacyLine(db: AppDatabase): { db: AppDatabase; changed: boolean } {
  let changed = false;

  const visit = (value: unknown, field = ''): unknown => {
    if (typeof value === 'string') {
      if (IDENTIFIER_FIELD.test(field)) return value;
      const renamed = LINE_RENAMES.reduce((text, [oldLine, newLine]) => text.replace(oldLine, newLine), value);
      if (renamed !== value) changed = true;
      return renamed;
    }
    if (Array.isArray(value)) {
      const items = value.map((entry) => visit(entry, field));
      return items.some((entry, index) => entry !== value[index]) ? items : value;
    }
    if (value && typeof value === 'object') {
      const source = value as Record<string, unknown>;
      let next: Record<string, unknown> | undefined;
      for (const [key, entry] of Object.entries(source)) {
        const renamed = visit(entry, key);
        if (renamed !== entry) {
          next ??= { ...source };
          next[key] = renamed;
        }
      }
      return next || source;
    }
    return value;
  };

  const next = visit(db) as AppDatabase;
  if (next.lines) {
    const uniqueLines = dedupeLineNames(next.lines);
    if (uniqueLines.length !== next.lines.length) {
      return { db: { ...next, lines: uniqueLines }, changed: true };
    }
  }
  return { db: next, changed };
}
