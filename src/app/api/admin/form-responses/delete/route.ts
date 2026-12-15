import * as z from "zod";

import { serverEnv } from "@/lib/env/server";
import {
  adminSessionExpiredResponse,
  getAdminForApi,
} from "@/modules/admin/access";
import {
  deleteFormResponses,
  formResponseDeleteLimit,
} from "@/modules/form-submissions/management";

export const runtime = "nodejs";

const bodySchema = z.object({
  ids: z.array(z.uuid()).min(1).max(formResponseDeleteLimit),
});

export async function POST(request: Request) {
  const expectedOrigin = new URL(serverEnv.NEXT_PUBLIC_SITE_URL).origin;
  if (request.headers.get("origin") !== expectedOrigin)
    return Response.json({ ok: false }, { status: 403 });
  if (!(await getAdminForApi())) return adminSessionExpiredResponse();
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ ok: false }, { status: 422 });

  const result = await deleteFormResponses(body.data.ids);
  return Response.json(result, {
    status: result.ok ? 200 : 409,
    headers: { "Cache-Control": "no-store" },
  });
}
