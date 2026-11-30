import "server-only";

import { createSign } from "node:crypto";

import { serverEnv } from "@/lib/env/server";

type FieldMapping = { fieldName: string; column: string };
type FormValues = Record<string, string | boolean>;

export type GoogleSheetsDestination = {
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  sheetName: string;
  fieldMappings: FieldMapping[];
};

export type GoogleSheetsConnectionResult =
  | { ok: true; sheets: { title: string; columnCount: number }[] }
  | { ok: false; code: GoogleSheetsDeliveryErrorCode };

type DeliveryInput = GoogleSheetsDestination & { values: FormValues };
export type GoogleSheetsDeliveryErrorCode =
  | "configuration"
  | "authentication"
  | "spreadsheet_access_denied"
  | "sheets_api_disabled"
  | "spreadsheet_not_found"
  | "sheet_range_invalid"
  | "sheet_setup_unavailable"
  | "rate_limited"
  | "provider_unavailable"
  | "delivery"
  | "unknown";

type DeliveryResult =
  | { ok: true }
  | {
      ok: false;
      code: GoogleSheetsDeliveryErrorCode;
    };

type AccessToken = { value: string; expiresAt: number };

let accessToken: AccessToken | null = null;

export function spreadsheetId(
  destination: Pick<
    GoogleSheetsDestination,
    "spreadsheetId" | "spreadsheetUrl"
  >,
) {
  if (/^[A-Za-z0-9_-]{20,}$/.test(destination.spreadsheetId ?? ""))
    return destination.spreadsheetId ?? null;
  if (!destination.spreadsheetUrl) return null;
  try {
    const url = new URL(destination.spreadsheetUrl);
    const match = url.pathname.match(
      /^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/,
    );
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

function columnIndex(column: string) {
  return [...column].reduce(
    (index, character) => index * 26 + character.charCodeAt(0) - 64,
    0,
  );
}

function spreadsheetCell(value: string | boolean | undefined) {
  if (typeof value === "boolean") return value;
  const text = value ?? "";
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function sheetRange(sheetName: string, lastColumn: string) {
  return `'${sheetName.replaceAll("'", "''")}'!A:${lastColumn}`;
}

function errorReason(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const error = "error" in body ? body.error : null;
  if (!error || typeof error !== "object") return null;
  for (const key of ["details", "errors"]) {
    const details = (error as Record<string, unknown>)[key];
    if (!Array.isArray(details)) continue;
    for (const detail of details) {
      if (
        detail &&
        typeof detail === "object" &&
        "reason" in detail &&
        typeof detail.reason === "string"
      )
        return detail.reason;
    }
  }
  return null;
}

function googleSheetsFailureCode(
  response: Response,
  body: unknown,
): GoogleSheetsDeliveryErrorCode {
  if (response.status === 400) return "sheet_range_invalid";
  if (response.status === 401) return "authentication";
  if (response.status === 403)
    return ["SERVICE_DISABLED", "accessNotConfigured"].includes(
      errorReason(body) ?? "",
    )
      ? "sheets_api_disabled"
      : "spreadsheet_access_denied";
  if (response.status === 404) return "spreadsheet_not_found";
  if (response.status === 429) return "rate_limited";
  if (response.status >= 500) return "provider_unavailable";
  return "delivery";
}

function serviceAccountAssertion(email: string, privateKey: string) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  return `${unsigned}.${signer.sign(privateKey.replace(/\\n/g, "\n"), "base64url")}`;
}

async function googleAccessToken(): Promise<AccessToken | null> {
  if (accessToken && accessToken.expiresAt > Date.now() + 60_000)
    return accessToken;
  const email = serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL;
  const privateKey = serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_PRIVATE_KEY;
  if (!email || !privateKey) return null;
  let assertion: string;
  try {
    assertion = serviceAccountAssertion(email, privateKey);
  } catch {
    return null;
  }
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    const result = (await response.json()) as {
      access_token?: unknown;
      expires_in?: unknown;
    };
    if (!response.ok || typeof result.access_token !== "string") return null;
    accessToken = {
      value: result.access_token,
      expiresAt:
        Date.now() +
        (typeof result.expires_in === "number" ? result.expires_in : 3600) *
          1000,
    };
    return accessToken;
  } catch {
    return null;
  }
}

export async function inspectGoogleSheetsDestination(
  destination: Pick<
    GoogleSheetsDestination,
    "spreadsheetId" | "spreadsheetUrl"
  >,
): Promise<GoogleSheetsConnectionResult> {
  const id = spreadsheetId(destination);
  if (!id) return { ok: false, code: "configuration" };
  const token = await googleAccessToken();
  if (!token) return { ok: false, code: "authentication" };

  try {
    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets.properties(title%2CsheetType%2CgridProperties.columnCount)`,
      {
        headers: { Authorization: `Bearer ${token.value}` },
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      },
    );
    const body = (await response.json().catch(() => null)) as {
      sheets?: { properties?: Record<string, unknown> }[];
    } | null;
    if (!response.ok)
      return { ok: false, code: googleSheetsFailureCode(response, body) };
    const sheets = (body?.sheets ?? []).flatMap((sheet) => {
      const properties = sheet.properties;
      const title = properties?.title;
      const sheetType = properties?.sheetType;
      const gridProperties = properties?.gridProperties;
      const columnCount =
        gridProperties && typeof gridProperties === "object"
          ? (gridProperties as Record<string, unknown>).columnCount
          : null;
      return typeof title === "string" &&
        sheetType === "GRID" &&
        typeof columnCount === "number" &&
        Number.isSafeInteger(columnCount) &&
        columnCount > 0
        ? [{ title, columnCount }]
        : [];
    });
    if (sheets.length === 0) return { ok: false, code: "configuration" };
    return { ok: true, sheets };
  } catch {
    return { ok: false, code: "unknown" };
  }
}

type SheetValuesResult =
  | { ok: true; rows: unknown[][] }
  | { ok: false; code: GoogleSheetsDeliveryErrorCode | "sheet_too_large" };

export async function readGoogleSheetRows(
  id: string,
  sheetName: string,
  rangeSuffix?: string,
): Promise<SheetValuesResult> {
  const token = await googleAccessToken();
  if (!token) return { ok: false, code: "authentication" };
  try {
    const range = encodeURIComponent(
      `'${sheetName.replaceAll("'", "''")}'${rangeSuffix ? `!${rangeSuffix}` : ""}`,
    );
    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${range}?valueRenderOption=FORMULA`,
      {
        headers: { Authorization: `Bearer ${token.value}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok)
      return {
        ok: false,
        code: googleSheetsFailureCode(
          response,
          await response.json().catch(() => null),
        ),
      };
    const reader = response.body?.getReader();
    if (!reader) return { ok: false, code: "unknown" };
    const parts: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.length;
      if (total > 2_000_000) {
        await reader.cancel();
        return { ok: false, code: "sheet_too_large" };
      }
      parts.push(part.value);
    }
    const body = JSON.parse(Buffer.concat(parts).toString("utf8")) as {
      values?: unknown;
    };
    if (
      body.values !== undefined &&
      (!Array.isArray(body.values) ||
        body.values.some((row) => !Array.isArray(row)))
    )
      return { ok: false, code: "unknown" };
    return { ok: true, rows: (body.values ?? []) as unknown[][] };
  } catch {
    return { ok: false, code: "unknown" };
  }
}

export async function checkGoogleSheetColumnsEmpty(
  id: string,
  sheetName: string,
  columns: string[],
): Promise<{ ok: true } | { ok: false; code: string }> {
  const inspection = await inspectGoogleSheetsDestination({
    spreadsheetId: id,
  });
  if (!inspection.ok) return inspection;
  const sheet = inspection.sheets.find((item) => item.title === sheetName);
  if (!sheet) return { ok: false, code: "sheet_range_invalid" };
  const existing = columns.filter(
    (column) => columnIndex(column) <= sheet.columnCount,
  );
  const token = await googleAccessToken();
  if (!token) return { ok: false, code: "authentication" };
  for (let offset = 0; offset < existing.length; offset += 20) {
    const params = new URLSearchParams({ valueRenderOption: "FORMULA" });
    for (const column of existing.slice(offset, offset + 20))
      params.append(
        "ranges",
        `'${sheetName.replaceAll("'", "''")}'!${column}2:${column}`,
      );
    try {
      const response = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchGet?${params}`,
        {
          headers: { Authorization: `Bearer ${token.value}` },
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!response.ok)
        return {
          ok: false,
          code: googleSheetsFailureCode(
            response,
            await response.json().catch(() => null),
          ),
        };
      const reader = response.body?.getReader();
      if (!reader) return { ok: false, code: "unknown" };
      const parts: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        total += part.value.length;
        if (total > 2_000_000) {
          await reader.cancel();
          return { ok: false, code: "header_conflict" };
        }
        parts.push(part.value);
      }
      const result = JSON.parse(Buffer.concat(parts).toString("utf8")) as {
        valueRanges?: { values?: unknown }[];
      };
      if (
        !Array.isArray(result.valueRanges) ||
        result.valueRanges.length !== existing.slice(offset, offset + 20).length
      )
        return { ok: false, code: "unknown" };
      for (const range of result.valueRanges) {
        if (
          range.values !== undefined &&
          (!Array.isArray(range.values) ||
            range.values.some((row) => !Array.isArray(row)))
        )
          return { ok: false, code: "unknown" };
        if (
          (range.values as unknown[][] | undefined)?.some((row) =>
            row.some(
              (value) => value !== "" && value !== null && value !== undefined,
            ),
          )
        )
          return { ok: false, code: "header_conflict" };
      }
    } catch {
      return { ok: false, code: "unknown" };
    }
  }
  return { ok: true };
}

export async function writeGoogleSheetHeaders(
  id: string,
  sheetName: string,
  headers: { column: string; label: string }[],
): Promise<boolean> {
  const token = await googleAccessToken();
  if (!token) return false;
  try {
    const metadata = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets.properties(sheetId,title,sheetType,gridProperties.columnCount)`,
      {
        headers: { Authorization: `Bearer ${token.value}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!metadata.ok) return false;
    const data = (await metadata.json()) as {
      sheets?: {
        properties?: {
          title?: unknown;
          sheetId?: unknown;
          sheetType?: unknown;
          gridProperties?: { columnCount?: unknown };
        };
      }[];
    };
    const sheet = data.sheets?.find(
      ({ properties }) =>
        properties?.title === sheetName && properties.sheetType === "GRID",
    )?.properties;
    if (
      !sheet ||
      typeof sheet.sheetId !== "number" ||
      !Number.isInteger(sheet.sheetId) ||
      typeof sheet.gridProperties?.columnCount !== "number" ||
      !Number.isInteger(sheet.gridProperties.columnCount)
    )
      return false;
    const maxColumn = Math.max(
      ...headers.map(({ column }) => columnIndex(column)),
    );
    if (!Number.isInteger(maxColumn) || maxColumn < 1 || maxColumn > 18278)
      return false;
    const requests: object[] = [];
    if (maxColumn > sheet.gridProperties.columnCount)
      requests.push({
        appendDimension: {
          sheetId: sheet.sheetId,
          dimension: "COLUMNS",
          length: maxColumn - sheet.gridProperties.columnCount,
        },
      });
    requests.push(
      ...headers.map(({ column, label }) => ({
        updateCells: {
          start: {
            sheetId: sheet.sheetId,
            rowIndex: 0,
            columnIndex: columnIndex(column) - 1,
          },
          rows: [{ values: [{ userEnteredValue: { stringValue: label } }] }],
          fields: "userEnteredValue",
        },
      })),
    );
    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${id}:batchUpdate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token.value}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ requests }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}

export async function appendGoogleSheetsResponse(
  input: DeliveryInput,
): Promise<DeliveryResult> {
  const id = spreadsheetId(input);
  if (!id) return { ok: false, code: "configuration" };
  const token = await googleAccessToken();
  if (!token) return { ok: false, code: "authentication" };
  const mappings = input.fieldMappings.map((mapping) => ({
    ...mapping,
    index: columnIndex(mapping.column),
  }));
  const maxIndex = Math.max(...mappings.map((mapping) => mapping.index));
  if (!Number.isSafeInteger(maxIndex) || maxIndex < 1)
    return { ok: false, code: "configuration" };
  const row: Array<string | boolean> = Array.from(
    { length: maxIndex },
    () => "",
  );
  for (const mapping of mappings)
    row[mapping.index - 1] = spreadsheetCell(input.values[mapping.fieldName]);

  try {
    const range = encodeURIComponent(
      sheetRange(
        input.sheetName,
        mappings.find((mapping) => mapping.index === maxIndex)?.column ?? "A",
      ),
    );
    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token.value}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ majorDimension: "ROWS", values: [row] }),
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      },
    );
    if (response.ok) return { ok: true };
    if (response.status >= 500) return { ok: false, code: "unknown" };
    return {
      ok: false,
      code: googleSheetsFailureCode(
        response,
        await response.json().catch(() => null),
      ),
    };
  } catch {
    return { ok: false, code: "unknown" };
  }
}
