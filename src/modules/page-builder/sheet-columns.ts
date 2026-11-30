type Mapping = { fieldName: string; column: string };
type RetiredMapping = Mapping & { label?: string };

export function sheetSetupFingerprint(
  formId: string,
  spreadsheetId: string,
  sheetName: string,
  mappings: Mapping[],
  fields: { name: string; label: string }[],
  retired: RetiredMapping[] = [],
) {
  return JSON.stringify({
    formId,
    spreadsheetId: spreadsheetId.trim(),
    sheetName: sheetName.trim(),
    mappings: mappings
      .map(({ fieldName, column }) => ({
        fieldName: fieldName.trim(),
        column: column.trim().toUpperCase(),
      }))
      .sort((a, b) => a.fieldName.localeCompare(b.fieldName)),
    fields: fields
      .map(({ name, label }) => ({ name, label: label.trim() }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    retired: retired
      .map(({ fieldName, column, label }) => ({
        fieldName: fieldName.trim(),
        column: column.trim().toUpperCase(),
        ...(label ? { label: label.trim() } : {}),
      }))
      .sort((a, b) => a.fieldName.localeCompare(b.fieldName)),
  });
}

function columnIndex(column: string) {
  return [...column].reduce(
    (value, character) => value * 26 + character.charCodeAt(0) - 64,
    0,
  );
}

function columnName(index: number) {
  let name = "";
  while (index > 0) {
    index -= 1;
    name = String.fromCharCode(65 + (index % 26)) + name;
    index = Math.floor(index / 26);
  }
  return name;
}

export function reconcileSheetColumns(
  fields: { name: string }[],
  current: Mapping[] = [],
  retired: RetiredMapping[] = [],
  previousFields: { name: string; label: string }[] = [],
) {
  const names = new Set(fields.map((field) => field.name));
  const retiredMappings = [
    ...retired,
    ...current
      .filter(
        (mapping) =>
          !names.has(mapping.fieldName) && /^[A-Z]{1,3}$/.test(mapping.column),
      )
      .map((mapping) => {
        const label = previousFields
          .find((field) => field.name === mapping.fieldName)
          ?.label.trim();
        return { ...mapping, ...(label ? { label } : {}) };
      }),
  ];
  const existing = new Map(
    current
      .filter((mapping) => names.has(mapping.fieldName))
      .map((mapping) => [mapping.fieldName, mapping.column]),
  );
  let lastColumn = Math.max(
    0,
    ...current.map((mapping) => columnIndex(mapping.column)),
    ...retiredMappings.map((mapping) => columnIndex(mapping.column)),
  );
  const fieldMappings = fields.map((field) => ({
    fieldName: field.name,
    column: existing.get(field.name) || columnName(++lastColumn),
  }));
  return { fieldMappings, retiredMappings };
}
