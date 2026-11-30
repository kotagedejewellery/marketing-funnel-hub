export type SheetHeader = { column: string; label: string };

export function isSheetSetupCompatible(
  fingerprint: string | undefined,
  current:
    | {
        headers?: SheetHeader[];
        retiredColumns?: string[];
        retiredHeaders?: SheetHeader[];
      }
    | undefined,
) {
  if (
    !fingerprint ||
    !current ||
    !Array.isArray(current.headers) ||
    !Array.isArray(current.retiredColumns)
  )
    return false;
  try {
    const old = JSON.parse(fingerprint) as {
      mappings?: { fieldName: string; column: string }[];
      fields?: { name: string; label: string }[];
    };
    if (!Array.isArray(old.mappings) || !Array.isArray(old.fields))
      return false;
    return old.mappings.every((mapping) => {
      const field = old.fields?.find((item) => item.name === mapping.fieldName);
      if (!field) return false;
      if (current.retiredColumns?.includes(mapping.column))
        return (
          current.retiredHeaders?.some(
            (header) =>
              header.column === mapping.column && header.label === field.label,
          ) ?? false
        );
      return (
        current.headers?.some(
          (header) =>
            header.column === mapping.column && header.label === field.label,
        ) ?? false
      );
    });
  } catch {
    return false;
  }
}

export function sheetColumnOffset(column: string) {
  if (!/^[A-Z]{1,3}$/.test(column)) return -1;
  return (
    [...column].reduce(
      (n, character) => n * 26 + character.charCodeAt(0) - 64,
      0,
    ) - 1
  );
}

function columnName(index: number) {
  let value = index + 1;
  let result = "";
  while (value > 0) {
    value -= 1;
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26);
  }
  return result;
}

export function planSheetHeaders(
  rows: unknown[][],
  fields: SheetHeader[],
  retiredColumns: string[],
  retiredHeaders: SheetHeader[] = [],
):
  | { ok: true; writes: SheetHeader[] }
  | { ok: false; code: "header_conflict" | "retired_label_missing" } {
  const header = rows[0] ?? [];
  const positions = fields.map((field) => sheetColumnOffset(field.column));
  const retired = new Set(retiredColumns.map(sheetColumnOffset));
  const retiredLabels = new Map(
    retiredHeaders.map((item) => [sheetColumnOffset(item.column), item.label]),
  );
  if (
    !fields.length ||
    positions.some((index) => index >= 1000) ||
    positions.some((index) => index < 0 || retired.has(index)) ||
    new Set(positions).size !== positions.length ||
    retired.has(-1) ||
    [...retired].some((index) => index >= 1000) ||
    retiredLabels.size !== retiredHeaders.length ||
    [...retiredLabels].some(([index, label]) => !retired.has(index) || !label)
  )
    return { ok: false, code: "header_conflict" };
  const occupied = (value: unknown) =>
    value !== undefined && value !== null && value !== "";
  if (rows.some((row) => row.some(occupied)) && !header.some(occupied))
    return { ok: false, code: "header_conflict" };
  if (
    header.some(
      (value, index) =>
        occupied(value) &&
        !positions.includes(index) &&
        !retired.has(index) &&
        value !== `Kolom tidak digunakan (${columnName(index)})`,
    )
  )
    return { ok: false, code: "header_conflict" };
  const writes: SheetHeader[] = [];
  for (const index of retired) {
    const expected = retiredLabels.get(index);
    if (expected && occupied(header[index]) && header[index] !== expected)
      return { ok: false, code: "header_conflict" };
    if (!occupied(header[index])) {
      if (rows.slice(1).some((row) => occupied(row[index])))
        return { ok: false, code: "header_conflict" };
      if (!expected) return { ok: false, code: "retired_label_missing" };
      writes.push({ column: columnName(index), label: expected });
    }
  }
  for (const [fieldIndex, field] of fields.entries()) {
    const index = positions[fieldIndex];
    if (occupied(header[index]) && header[index] !== field.label)
      return { ok: false, code: "header_conflict" };
    if (!occupied(header[index])) {
      if (rows.slice(1).some((row) => occupied(row[index])))
        return { ok: false, code: "header_conflict" };
      writes.push(field);
    }
  }
  for (let index = 0; index < Math.max(...positions, ...retired); index += 1) {
    if (
      positions.includes(index) ||
      retired.has(index) ||
      occupied(header[index])
    )
      continue;
    if (rows.slice(1).some((row) => occupied(row[index])))
      return { ok: false, code: "header_conflict" };
    const column = columnName(index);
    writes.push({ column, label: `Kolom tidak digunakan (${column})` });
  }
  return { ok: true, writes };
}
