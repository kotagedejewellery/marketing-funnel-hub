import * as z from "zod";

import { serverEnv } from "@/lib/env/server";
import {
  adminSessionExpiredResponse,
  getAdminForApi,
} from "@/modules/admin/access";
import { searchFormResponsesByContact } from "@/modules/form-submissions/management";

export const runtime = "nodejs";

const bodySchema = z.object({ contact: z.string().trim().min(3).max(160) });

export async function POST(request: Request) {
  if (
    request.headers.get("origin") !==
    new URL(serverEnv.NEXT_PUBLIC_SITE_URL).origin
  )
    return Response.json({ ok: false }, { status: 403 });
  if (!(await getAdminForApi())) return adminSessionExpiredResponse();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const input = bodySchema.safeParse(body);
  if (!input.success) return Response.json({ ok: false }, { status: 422 });
  return Response.json(
    { ok: true, rows: await searchFormResponsesByContact(input.data.contact) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
