import * as z from "zod";
import { serverEnv } from "@/lib/env/server";
import {
  adminSessionExpiredResponse,
  getAdminForApi,
} from "@/modules/admin/access";
import { prepareFormSheet } from "@/modules/form-submissions/sheet-setup";

export const runtime = "nodejs";

const inputSchema = z.object({
  spreadsheetId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{20,}$/),
  sheetName: z.string().trim().min(1).max(100),
  headers: z
    .array(
      z.object({
        column: z.string().regex(/^[A-Z]{1,3}$/),
        label: z.string().trim().min(1).max(120),
      }),
    )
    .min(1)
    .max(20),
  retiredColumns: z.array(z.string().regex(/^[A-Z]{1,3}$/)).max(1000),
  retiredHeaders: z
    .array(
      z.object({
        column: z.string().regex(/^[A-Z]{1,3}$/),
        label: z.string().trim().min(1).max(120),
      }),
    )
    .max(1000)
    .default([]),
  fingerprint: z.string().min(1).max(100000),
});

export async function POST(request: Request) {
  if (
    request.headers.get("origin") !==
    new URL(serverEnv.NEXT_PUBLIC_SITE_URL).origin
  )
    return Response.json({ ok: false }, { status: 403 });
  const input = inputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ ok: false }, { status: 422 });
  if (!(await getAdminForApi())) return adminSessionExpiredResponse();
  const result = await prepareFormSheet(input.data);
  return Response.json(result, {
    status: result.ok ? 200 : 409,
    headers: { "Cache-Control": "no-store" },
  });
}
